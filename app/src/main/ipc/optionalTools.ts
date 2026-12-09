import { app, shell, type IpcMain, type WebContents } from 'electron'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { access, mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { DEFAULT_IMAGE_SERVER } from '../../shared/chatStudio'
import { isLoopbackAIUrl } from '../../shared/localAI'
import {
  formatDownloadBytes,
  isValidOllamaModelTag,
  KOKORO_MODEL_NAME,
  KOKORO_RELEASE_SHA256,
  KOKORO_RELEASE_URL,
  KOKORO_REQUIRED_FILES,
  parseOllamaPullProgressLine,
  type ComfyUIStatus,
  type OllamaModelInfo,
  type OptionalToolActionResult,
  type OptionalToolDownloadProgress,
} from '../../shared/optionalTools'
import { getUserKokoroDir, isSherpaRuntimeInstalled, resetKokoroEngine, resolveKokoroModelDir } from './kokoro'
import { inspectManagedComfyUI } from './studioImageServer'

const activeJobs = new Map<string, AbortController>()

function jobKey(sender: WebContents, jobId: string): string {
  return `${sender.id}:${jobId}`
}

function sendProgress(sender: WebContents, payload: OptionalToolDownloadProgress): void {
  if (!sender.isDestroyed()) {
    sender.send('optionalTools:progress', payload)
  }
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof Error && (error.name === 'AbortError' || error.message.toLowerCase().includes('aborted'))) ||
    false
  )
}

function normalizeOllamaOrigin(baseUrl?: string): string {
  const candidate = (baseUrl || 'http://localhost:11434').trim()
  if (!isLoopbackAIUrl(candidate)) {
    throw new Error('Ollama address must use localhost or 127.0.0.1.')
  }
  return new URL(candidate).origin
}

async function downloadFileStreaming(options: {
  url: string
  destPath: string
  signal: AbortSignal
  computeSha256?: boolean
  onProgress: (completed: number, total?: number) => void
}): Promise<string | undefined> {
  let parsedUrl: URL
  try {
    parsedUrl = new URL(options.url)
  } catch {
    throw new Error('Invalid download URL.')
  }
  if (parsedUrl.protocol !== 'https:') {
    throw new Error('Only HTTPS downloads are permitted.')
  }

  const response = await fetch(options.url, {
    redirect: 'follow',
    signal: options.signal,
  })
  if (response.url) {
    let finalUrl: URL
    try {
      finalUrl = new URL(response.url)
    } catch {
      throw new Error('Download redirected to an invalid URL.')
    }
    if (finalUrl.protocol !== 'https:') {
      throw new Error('Download redirected to a non-HTTPS URL.')
    }
  }
  if (!response.ok || !response.body) {
    throw new Error(`Download failed with HTTP ${response.status}.`)
  }

  const contentLengthHeader = response.headers.get('content-length')
  const totalBytes = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : NaN
  const total = Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes : undefined

  const hash = options.computeSha256 ? createHash('sha256') : null
  const out = createWriteStream(options.destPath)
  const reader = response.body.getReader()
  let completed = 0
  let lastEmit = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value || value.byteLength === 0) continue

      const buf = Buffer.from(value)
      hash?.update(buf)
      completed += buf.byteLength

      if (!out.write(buf)) {
        await new Promise<void>((resolve, reject) => {
          const onDrain = () => {
            out.off('error', onError)
            resolve()
          }
          const onError = (err: Error) => {
            out.off('drain', onDrain)
            reject(err)
          }
          out.once('drain', onDrain)
          out.once('error', onError)
        })
      }

      const now = Date.now()
      if (now - lastEmit >= 120) {
        lastEmit = now
        options.onProgress(completed, total)
      }
    }

    await new Promise<void>((resolve, reject) => {
      out.once('finish', () => resolve())
      out.once('error', (err) => reject(err))
      out.end()
    })

    options.onProgress(completed, total)
    return hash ? hash.digest('hex') : undefined
  } catch (error) {
    out.destroy()
    await rm(options.destPath, { force: true }).catch(() => {})
    throw error
  } finally {
    reader.releaseLock()
  }
}

async function extractTarArchive(
  archivePath: string,
  destDir: string,
  signal: AbortSignal
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const command = process.platform === 'win32' ? 'tar.exe' : 'tar'
    const child = spawn(command, ['-xf', archivePath, '-C', destDir], {
      windowsHide: true,
    })

    let stderr = ''
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })

    const onAbort = () => {
      child.kill()
      reject(new DOMException('Extraction aborted', 'AbortError'))
    }
    if (signal.aborted) {
      onAbort()
      return
    }
    signal.addEventListener('abort', onAbort, { once: true })

    child.once('error', (err) => {
      signal.removeEventListener('abort', onAbort)
      reject(err)
    })

    child.once('close', (code) => {
      signal.removeEventListener('abort', onAbort)
      if (code === 0) {
        resolve()
      } else {
        reject(new Error(stderr.trim() || `Archive extraction failed with exit code ${code ?? 'unknown'}.`))
      }
    })
  })
}

export function registerOptionalToolHandlers(ipcMain: IpcMain): void {
  ipcMain.handle(
    'optionalTools:comfyuiStatus',
    async (_event, baseUrl?: string): Promise<ComfyUIStatus> => {
      const candidate = (baseUrl || DEFAULT_IMAGE_SERVER).trim()
      if (!isLoopbackAIUrl(candidate)) {
        throw new Error('ComfyUI address must use localhost or 127.0.0.1.')
      }
      const origin = new URL(candidate).origin
      const managed = inspectManagedComfyUI()

      try {
        const response = await fetch(`${origin}/models/checkpoints`, {
          redirect: 'error',
          signal: AbortSignal.timeout(3000),
        })
        if (response.ok) {
          const raw: unknown = await response.json().catch(() => null)
          const checkpoints = Array.isArray(raw)
            ? raw.filter((name): name is string => typeof name === 'string' && Boolean(name.trim()))
            : managed.checkpoints
          return {
            running: true,
            installed: true,
            installPath: managed.installPath,
            checkpoints,
          }
        }
      } catch {
        // Check /system_stats fallback or return passive managed status below.
      }

      try {
        const statsResponse = await fetch(`${origin}/system_stats`, {
          redirect: 'error',
          signal: AbortSignal.timeout(2000),
        })
        if (statsResponse.ok) {
          return {
            running: true,
            installed: true,
            installPath: managed.installPath,
            checkpoints: managed.checkpoints,
          }
        }
      } catch {
        // Server is not currently listening.
      }

      return {
        running: false,
        installed: managed.installed,
        installPath: managed.installPath,
        checkpoints: managed.checkpoints,
      }
    }
  )

  ipcMain.handle('optionalTools:cancel', (event, jobId: string) => {
    if (typeof jobId !== 'string') return
    activeJobs.get(jobKey(event.sender, jobId))?.abort()
  })

  ipcMain.handle(
    'optionalTools:ollamaListModels',
    async (_event, baseUrl?: string): Promise<{ running: boolean; models: OllamaModelInfo[] }> => {
      try {
        const origin = normalizeOllamaOrigin(baseUrl)
        const response = await fetch(`${origin}/api/tags`, {
          redirect: 'error',
          signal: AbortSignal.timeout(4000),
        })
        if (!response.ok) {
          return { running: false, models: [] }
        }
        const payload = (await response.json()) as {
          models?: Array<{ name?: unknown; model?: unknown; size?: unknown; modified_at?: unknown }>
        }
        const models: OllamaModelInfo[] = Array.isArray(payload.models)
          ? payload.models
              .map((entry): OllamaModelInfo | null => {
                const name =
                  typeof entry.name === 'string'
                    ? entry.name
                    : typeof entry.model === 'string'
                      ? entry.model
                      : ''
                if (!name) return null
                return {
                  name,
                  size: typeof entry.size === 'number' && Number.isFinite(entry.size) ? entry.size : 0,
                  modifiedAt: typeof entry.modified_at === 'string' ? entry.modified_at : undefined,
                }
              })
              .filter((item): item is OllamaModelInfo => item !== null)
          : []
        return { running: true, models }
      } catch {
        return { running: false, models: [] }
      }
    }
  )

  ipcMain.handle(
    'optionalTools:ollamaPullModel',
    async (
      event,
      { model, baseUrl }: { model: string; baseUrl?: string }
    ): Promise<OptionalToolActionResult> => {
      const trimmed = typeof model === 'string' ? model.trim() : ''
      if (!isValidOllamaModelTag(trimmed)) {
        return { success: false, error: 'Enter a valid Ollama model name (for example, llama3.2:3b).' }
      }

      const jobId = `ollama-model:${trimmed}`
      const key = jobKey(event.sender, jobId)
      if (activeJobs.has(key)) {
        return { success: false, error: `${trimmed} is already downloading.` }
      }

      const controller = new AbortController()
      activeJobs.set(key, controller)
      const abortOnDestroy = () => controller.abort()
      event.sender.once('destroyed', abortOnDestroy)

      try {
        const origin = normalizeOllamaOrigin(baseUrl)
        sendProgress(event.sender, {
          id: jobId,
          stage: 'starting',
          statusText: `Connecting to Ollama for ${trimmed}…`,
        })

        const response = await fetch(`${origin}/api/pull`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: trimmed, stream: true }),
          redirect: 'error',
          signal: controller.signal,
        })

        if (!response.ok || !response.body) {
          const text = await response.text().catch(() => '')
          throw new Error(text || `Ollama returned HTTP ${response.status}.`)
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let lastEmit = 0

        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() ?? ''

            for (const line of lines) {
              const parsed = parseOllamaPullProgressLine(line)
              if (!parsed) continue
              if (parsed.error) throw new Error(parsed.error)

              const now = Date.now()
              const isTerminalStatus = parsed.status === 'success'
              if (isTerminalStatus || now - lastEmit >= 100) {
                lastEmit = now
                const progressDetail =
                  parsed.completed !== undefined && parsed.total !== undefined
                    ? `${parsed.status} (${formatDownloadBytes(parsed.completed)} / ${formatDownloadBytes(parsed.total)})`
                    : parsed.status
                sendProgress(event.sender, {
                  id: jobId,
                  stage: parsed.percent !== undefined ? 'downloading' : 'starting',
                  percent: parsed.percent,
                  completed: parsed.completed,
                  total: parsed.total,
                  statusText: progressDetail,
                })
              }
            }
          }

          if (buffer.trim()) {
            const trailing = parseOllamaPullProgressLine(buffer)
            if (trailing?.error) throw new Error(trailing.error)
          }
        } finally {
          reader.releaseLock()
        }

        sendProgress(event.sender, {
          id: jobId,
          stage: 'done',
          percent: 100,
          statusText: `${trimmed} is ready.`,
        })
        return { success: true, model: trimmed }
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error)) {
          sendProgress(event.sender, {
            id: jobId,
            stage: 'canceled',
            statusText: `Canceled ${trimmed} download.`,
          })
          return { success: false, canceled: true }
        }
        const message = error instanceof Error ? error.message : 'Could not download Ollama model.'
        sendProgress(event.sender, {
          id: jobId,
          stage: 'error',
          statusText: message,
        })
        return { success: false, error: message }
      } finally {
        activeJobs.delete(key)
        event.sender.removeListener('destroyed', abortOnDestroy)
      }
    }
  )

  ipcMain.handle(
    'optionalTools:ollamaDeleteModel',
    async (
      _event,
      { model, baseUrl }: { model: string; baseUrl?: string }
    ): Promise<OptionalToolActionResult> => {
      const trimmed = typeof model === 'string' ? model.trim() : ''
      if (!isValidOllamaModelTag(trimmed)) {
        return { success: false, error: 'Invalid model name.' }
      }
      try {
        const origin = normalizeOllamaOrigin(baseUrl)
        const response = await fetch(`${origin}/api/delete`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: trimmed }),
          redirect: 'error',
          signal: AbortSignal.timeout(10_000),
        })
        if (!response.ok) {
          const text = await response.text().catch(() => '')
          return { success: false, error: text || `Ollama returned HTTP ${response.status}.` }
        }
        return { success: true, model: trimmed }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Could not delete model from Ollama.',
        }
      }
    }
  )

  ipcMain.handle(
    'optionalTools:downloadOllamaInstaller',
    async (): Promise<OptionalToolActionResult> => {
      // Never auto-download and execute an unverified .exe; hand off to Ollama's official download page.
      await shell.openExternal('https://ollama.com/download')
      return { success: true }
    }
  )

  ipcMain.handle(
    'optionalTools:downloadKokoro',
    async (event): Promise<OptionalToolActionResult> => {
      if (!isSherpaRuntimeInstalled()) {
        return { success: false, error: 'This build does not include the optional Kokoro runtime. Downloading voice files alone cannot enable WAV export. Use System Voices for read aloud.' }
      }
      const jobId = 'kokoro'
      const key = jobKey(event.sender, jobId)
      if (activeJobs.has(key)) {
        return { success: false, error: 'Kokoro voice pack is already downloading.' }
      }

      const controller = new AbortController()
      activeJobs.set(key, controller)
      const abortOnDestroy = () => controller.abort()
      event.sender.once('destroyed', abortOnDestroy)

      const userDir = getUserKokoroDir()
      const voicesRoot = dirname(userDir)
      let staging = ''

      try {
        await mkdir(voicesRoot, { recursive: true })
        staging = await mkdtemp(join(voicesRoot, 'download-'))
        const archivePath = join(staging, `${KOKORO_MODEL_NAME}.tar.bz2`)

        sendProgress(event.sender, {
          id: jobId,
          stage: 'starting',
          statusText: 'Connecting to Kokoro voice release…',
        })

        const digest = await downloadFileStreaming({
          url: KOKORO_RELEASE_URL,
          destPath: archivePath,
          signal: controller.signal,
          computeSha256: true,
          onProgress: (completed, total) => {
            const percent = total ? Math.max(0, Math.min(100, Math.round((completed / total) * 100))) : undefined
            sendProgress(event.sender, {
              id: jobId,
              stage: 'downloading',
              percent,
              completed,
              total,
              statusText: total
                ? `Downloading Kokoro voice pack (${formatDownloadBytes(completed)} / ${formatDownloadBytes(total)})`
                : `Downloading Kokoro voice pack (${formatDownloadBytes(completed)})`,
            })
          },
        })

        controller.signal.throwIfAborted()

        sendProgress(event.sender, {
          id: jobId,
          stage: 'verifying',
          statusText: 'Verifying SHA-256 checksum…',
        })

        if (digest !== KOKORO_RELEASE_SHA256) {
          throw new Error('Kokoro download checksum did not match the verified release.')
        }

        sendProgress(event.sender, {
          id: jobId,
          stage: 'extracting',
          statusText: 'Unpacking Kokoro voice files…',
        })

        await extractTarArchive(archivePath, staging, controller.signal)
        const extractedDir = join(staging, KOKORO_MODEL_NAME)
        await Promise.all(KOKORO_REQUIRED_FILES.map((file) => access(join(extractedDir, file))))

        await rm(userDir, { recursive: true, force: true })
        await rename(extractedDir, userDir)
        resetKokoroEngine()

        sendProgress(event.sender, {
          id: jobId,
          stage: 'done',
          percent: 100,
          statusText: 'Kokoro voice files downloaded.',
        })

        return { success: true, filePath: userDir }
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error)) {
          sendProgress(event.sender, {
            id: jobId,
            stage: 'canceled',
            statusText: 'Canceled Kokoro voice download.',
          })
          return { success: false, canceled: true }
        }
        const message = error instanceof Error ? error.message : 'Failed to install Kokoro voices.'
        sendProgress(event.sender, {
          id: jobId,
          stage: 'error',
          statusText: message,
        })
        return { success: false, error: message }
      } finally {
        if (staging) {
          await rm(staging, { recursive: true, force: true }).catch(() => {})
        }
        activeJobs.delete(key)
        event.sender.removeListener('destroyed', abortOnDestroy)
      }
    }
  )

  ipcMain.handle(
    'optionalTools:removeKokoro',
    async (): Promise<OptionalToolActionResult> => {
      try {
        await rm(getUserKokoroDir(), { recursive: true, force: true })
        resetKokoroEngine()
        return {
          success: true,
          stillBundled: Boolean(resolveKokoroModelDir()),
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Could not remove Kokoro voices.',
        }
      }
    }
  )
}
