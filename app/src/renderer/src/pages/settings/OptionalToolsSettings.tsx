import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Package,
  Play,
  RefreshCw,
  Terminal,
  Trash2,
  Volume2,
  X,
} from 'lucide-react'
import {
  formatDownloadBytes,
  isValidOllamaModelTag,
  type ComfyUIStatus,
  type OllamaModelInfo,
  type OptionalToolDownloadProgress,
} from '../../../../shared/optionalTools'
import { getKokoroApi } from '../../services/readAloud'
import { isKokoroReady, kokoroStatusMessage, type KokoroStatus } from '../../../../shared/kokoro'
import { useToastStore } from '../../stores/toastStore'
import { Button, Input, SectionCard } from '../../components/ui/primitives'
import { cn } from '../../utils'

type ToolId = 'ollama' | 'lmstudio' | 'comfyui' | 'kokoro'
type StatusKind = 'idle' | 'checking' | 'ready' | 'missing'

interface ToolStatus {
  kind: StatusKind
  detail: string
}

const initialStatuses: Record<ToolId, ToolStatus> = {
  ollama: { kind: 'idle', detail: 'Not checked' },
  lmstudio: { kind: 'idle', detail: 'Not checked' },
  comfyui: { kind: 'idle', detail: 'Not checked' },
  kokoro: { kind: 'idle', detail: 'Not checked' },
}

const RECOMMENDED_OLLAMA_MODELS: ReadonlyArray<{
  tag: string
  label: string
  note: string
}> = [
  {
    tag: 'llama3.2:3b',
    label: 'Llama 3.2 3B',
    note: '~2.0 GB · Fast on 8 GB RAM laptops',
  },
  {
    tag: 'llama3.1:8b',
    label: 'Llama 3.1 8B',
    note: '~4.7 GB · Best balance for story brainstorming',
  },
  {
    tag: 'mistral:7b',
    label: 'Mistral 7B',
    note: '~4.1 GB · Strong creative prose style',
  },
]

export function CopyCommand({
  command,
  label,
}: {
  command: string
  label?: string
}) {
  const { addToast } = useToastStore()
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command)
      setCopied(true)
      addToast('Copied to clipboard', 'success')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      addToast('Could not copy automatically — copy the command manually.', 'info')
    }
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-1.5">
      <div className="flex min-w-0 items-center gap-2">
        {label && (
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-surface-500">
            {label}
          </span>
        )}
        <code className="selectable truncate font-mono text-xs text-surface-100">{command}</code>
      </div>
      <button
        type="button"
        onClick={() => void handleCopy()}
        title="Copy to clipboard"
        aria-label={`Copy ${command}`}
        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2 py-1 text-[11px] font-medium text-surface-300 transition-colors hover:bg-surface-850 hover:text-surface-100"
      >
        {copied ? (
          <>
            <Check className="h-3 w-3 text-[hsl(var(--brand-green))]" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3 w-3" />
            <span>Copy</span>
          </>
        )}
      </button>
    </div>
  )
}

function StatusPill({ status }: { status: ToolStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        status.kind === 'ready' &&
          'border-[hsl(var(--brand-green)/0.35)] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]',
        status.kind === 'missing' &&
          'border-surface-700 bg-surface-850 text-surface-400',
        status.kind === 'checking' &&
          'border-[hsl(var(--studio-edge))] bg-surface-900 text-surface-300',
        status.kind === 'idle' &&
          'border-[hsl(var(--studio-edge))] bg-surface-900 text-surface-400'
      )}
    >
      {status.kind === 'checking' && <Loader2 className="h-3 w-3 animate-spin" />}
      {status.detail}
    </span>
  )
}

function DownloadProgressBar({
  progress,
  onCancel,
}: {
  progress: OptionalToolDownloadProgress
  onCancel: () => void
}) {
  const isIndeterminate = progress.percent === undefined
  return (
    <div className="space-y-2 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950 p-3">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="min-w-0 flex-1 truncate font-medium text-surface-200">
          {progress.statusText}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          {progress.percent !== undefined && (
            <span className="font-bold tabular-nums text-[hsl(var(--brand-green))]">
              {progress.percent}%
            </span>
          )}
          <button
            type="button"
            onClick={onCancel}
            title="Cancel download"
            aria-label="Cancel download"
            className="inline-flex items-center gap-1 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2 py-0.5 text-[11px] font-medium text-surface-300 transition-colors hover:bg-danger-500/10 hover:text-danger-500"
          >
            <X className="h-3 w-3" />
            Cancel
          </button>
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-850">
        <div
          className={cn(
            'h-full rounded-full bg-[hsl(var(--brand-green))] transition-all duration-150',
            isIndeterminate && 'w-1/2 animate-pulse'
          )}
          style={isIndeterminate ? undefined : { width: `${progress.percent}%` }}
        />
      </div>
    </div>
  )
}

function parseModelCount(body: string): number {
  try {
    const parsed = JSON.parse(body) as { data?: unknown[]; models?: unknown[] }
    if (Array.isArray(parsed?.data)) return parsed.data.length
    if (Array.isArray(parsed?.models)) return parsed.models.length
  } catch {
    // Non-JSON or empty body
  }
  return 0
}

export default function OptionalToolsSettings() {
  const { addToast } = useToastStore()
  const [statuses, setStatuses] = useState<Record<ToolId, ToolStatus>>(initialStatuses)
  const [checkingAll, setCheckingAll] = useState(false)
  const [ollamaModels, setOllamaModels] = useState<OllamaModelInfo[]>([])
  const [customModelTag, setCustomModelTag] = useState('')
  const [deletingModel, setDeletingModel] = useState<string | null>(null)
  const [removingKokoro, setRemovingKokoro] = useState(false)
  const [kokoroStatus, setKokoroStatus] = useState<KokoroStatus | null>(null)
  const [showManualOllama, setShowManualOllama] = useState(false)
  const [downloads, setDownloads] = useState<Record<string, OptionalToolDownloadProgress>>({})
  const [comfyStatus, setComfyStatus] = useState<ComfyUIStatus | null>(null)
  const [startingComfy, setStartingComfy] = useState(false)

  const installedOllamaSet = useMemo(
    () => new Set(ollamaModels.map((model) => model.name.toLowerCase())),
    [ollamaModels]
  )

  const checkTool = useCallback(async (id: ToolId, options?: { userInitiated?: boolean }) => {
    const startedAt = performance.now()
    const waitMinimumFeedback = async () => {
      if (!options?.userInitiated) return
      const elapsed = performance.now() - startedAt
      const remaining = 450 - elapsed
      if (remaining > 0) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, remaining))
      }
    }

    setStatuses((prev) => ({
      ...prev,
      [id]: { kind: 'checking', detail: 'Checking…' },
    }))

    if (id === 'ollama') {
      if (window.api.isMock) {
        await waitMinimumFeedback()
        setOllamaModels([])
        setStatuses((prev) => ({
          ...prev,
          ollama: { kind: 'missing', detail: 'Desktop app required' },
        }))
        return
      }
      try {
        const res = await window.api.optionalTools.ollamaListModels()
        await waitMinimumFeedback()
        if (res.running) {
          setOllamaModels(res.models)
          const count = res.models.length
          setStatuses((prev) => ({
            ...prev,
            ollama: {
              kind: 'ready',
              detail:
                count > 0
                  ? `Running (${count} ${count === 1 ? 'model' : 'models'})`
                  : 'Running (no models installed)',
            },
          }))
          return
        }
        setOllamaModels([])
        setStatuses((prev) => ({
          ...prev,
          ollama: { kind: 'missing', detail: 'Not detected on :11434' },
        }))
      } catch (err) {
        await waitMinimumFeedback()
        const message = err instanceof Error ? err.message : ''
        setOllamaModels([])
        setStatuses((prev) => ({
          ...prev,
          ollama: {
            kind: 'missing',
            detail: message.includes('No handler registered')
              ? 'Restart desktop app to connect'
              : 'Not detected on :11434',
          },
        }))
      }
      return
    }

    if (id === 'lmstudio') {
      if (window.api.isMock) {
        await waitMinimumFeedback()
        setStatuses((prev) => ({
          ...prev,
          lmstudio: { kind: 'missing', detail: 'Desktop app required' },
        }))
        return
      }
      try {
        const res = await window.api.localAI.request({
          baseUrl: 'http://localhost:1234/v1',
          headers: {},
          timeout: 4000,
        })
        await waitMinimumFeedback()
        if (res.status >= 200 && res.status < 300) {
          const count = parseModelCount(res.body)
          setStatuses((prev) => ({
            ...prev,
            lmstudio: {
              kind: 'ready',
              detail: count > 0 ? `Running (${count} loaded)` : 'Server running (load a model)',
            },
          }))
          return
        }
        setStatuses((prev) => ({
          ...prev,
          lmstudio: { kind: 'missing', detail: `Not ready (HTTP ${res.status})` },
        }))
      } catch {
        await waitMinimumFeedback()
        setStatuses((prev) => ({
          ...prev,
          lmstudio: { kind: 'missing', detail: 'Not detected on :1234' },
        }))
      }
      return
    }

    if (id === 'comfyui') {
      if (window.api.isMock) {
        await waitMinimumFeedback()
        setComfyStatus(null)
        setStatuses((prev) => ({
          ...prev,
          comfyui: { kind: 'missing', detail: 'Desktop app required' },
        }))
        return
      }
      try {
        const res = await window.api.optionalTools.comfyuiStatus()
        await waitMinimumFeedback()
        setComfyStatus(res)
        if (res.running) {
          const count = res.checkpoints.length
          setStatuses((prev) => ({
            ...prev,
            comfyui: {
              kind: 'ready',
              detail:
                count > 0
                  ? `Running (${count} ${count === 1 ? 'model' : 'models'})`
                  : 'Running on :8188',
            },
          }))
          return
        }
        if (res.installed) {
          const count = res.checkpoints.length
          setStatuses((prev) => ({
            ...prev,
            comfyui: {
              kind: 'ready',
              detail:
                count > 0
                  ? `Installed · Starts on demand (${count} ${count === 1 ? 'model' : 'models'})`
                  : 'Installed · Starts on demand',
            },
          }))
          return
        }
        setStatuses((prev) => ({
          ...prev,
          comfyui: { kind: 'missing', detail: 'Not detected on :8188' },
        }))
      } catch (err) {
        await waitMinimumFeedback()
        const message = err instanceof Error ? err.message : ''
        setComfyStatus(null)
        setStatuses((prev) => ({
          ...prev,
          comfyui: {
            kind: 'missing',
            detail: message.includes('No handler registered')
              ? 'Restart desktop app to connect'
              : 'Not detected on :8188',
          },
        }))
      }
      return
    }

    try {
      const status = await getKokoroApi().status()
      await waitMinimumFeedback()
      setKokoroStatus(status)
      setStatuses((prev) => ({
        ...prev,
        kokoro: isKokoroReady(status)
          ? { kind: 'ready', detail: 'Runtime and voices installed' }
          : { kind: 'missing', detail: status.runtimeInstalled ? 'Voice pack missing' : 'Runtime not included' },
      }))
    } catch {
      await waitMinimumFeedback()
      setKokoroStatus(null)
      setStatuses((prev) => ({
        ...prev,
        kokoro: { kind: 'missing', detail: 'Could not check — restart desktop app' },
      }))
    }
  }, [])

  const handleCheckAll = useCallback(
    async (userInitiated = false) => {
      setCheckingAll(true)
      try {
        await Promise.all([
          checkTool('ollama', { userInitiated }),
          checkTool('lmstudio', { userInitiated }),
          checkTool('comfyui', { userInitiated }),
          checkTool('kokoro', { userInitiated }),
        ])
      } finally {
        setCheckingAll(false)
      }
    },
    [checkTool]
  )

  useEffect(() => {
    void handleCheckAll(false)
  }, [handleCheckAll])

  useEffect(() => {
    return window.api.optionalTools.onProgress((progress: OptionalToolDownloadProgress) => {
      if (
        progress.stage === 'done' ||
        progress.stage === 'error' ||
        progress.stage === 'canceled'
      ) {
        setDownloads((prev) => {
          const next = { ...prev }
          delete next[progress.id]
          return next
        })
        if (progress.stage === 'done') {
          if (progress.id.startsWith('ollama-model:')) void checkTool('ollama')
          if (progress.id === 'kokoro') void checkTool('kokoro')
        }
        return
      }
      setDownloads((prev) => ({ ...prev, [progress.id]: progress }))
    })
  }, [checkTool])

  const pullOllamaModel = async (tag: string) => {
    const trimmed = tag.trim()
    if (!isValidOllamaModelTag(trimmed)) {
      addToast('Enter a valid Ollama model tag (e.g. llama3.2:3b).', 'error')
      return
    }
    const jobId = `ollama-model:${trimmed}`
    setDownloads((prev) => ({
      ...prev,
      [jobId]: {
        id: jobId,
        stage: 'starting',
        statusText: `Preparing ${trimmed}…`,
      },
    }))
    const res = await window.api.optionalTools.ollamaPullModel({ model: trimmed })
    setDownloads((prev) => {
      const next = { ...prev }
      delete next[jobId]
      return next
    })
    if (res.success) {
      addToast(`${trimmed} downloaded and ready in Ollama.`, 'success')
      setCustomModelTag('')
      await checkTool('ollama')
    } else if (res.canceled) {
      addToast(`Canceled ${trimmed} download.`, 'info')
    } else {
      addToast(res.error || `Could not download ${trimmed}.`, 'error')
    }
  }

  const handleDeleteOllamaModel = async (tag: string) => {
    setDeletingModel(tag)
    try {
      const res = await window.api.optionalTools.ollamaDeleteModel({ model: tag })
      if (res.success) {
        addToast(`Removed ${tag} from Ollama.`, 'info')
        await checkTool('ollama')
      } else {
        addToast(res.error || `Could not remove ${tag}.`, 'error')
      }
    } finally {
      setDeletingModel(null)
    }
  }

  const handleDownloadOllamaInstaller = async () => {
    const res = await window.api.optionalTools.downloadOllamaInstaller()
    if (res.success) {
      addToast('Opened ollama.com/download in your browser. Install Ollama, then click Check Status.', 'success')
    } else {
      addToast(res.error || 'Could not open Ollama download page.', 'error')
    }
  }

  const handleDownloadKokoro = async () => {
    if (!kokoroStatus?.runtimeInstalled) {
      addToast('This build needs the optional Kokoro runtime before voice files can be used. System Voices remain available for read aloud.', 'info')
      return
    }
    const jobId = 'kokoro'
    setDownloads((prev) => ({
      ...prev,
      [jobId]: {
        id: jobId,
        stage: 'starting',
        statusText: 'Starting Kokoro offline voice download…',
      },
    }))
    const res = await window.api.optionalTools.downloadKokoro()
    setDownloads((prev) => {
      const next = { ...prev }
      delete next[jobId]
      return next
    })
    if (res.success) {
      addToast('Kokoro voice files downloaded. Checking availability…', 'success')
      await checkTool('kokoro')
    } else if (res.canceled) {
      addToast('Canceled Kokoro voice download.', 'info')
    } else {
      addToast(res.error || 'Could not download Kokoro voices.', 'error')
    }
  }

  const handleRemoveKokoro = async () => {
    setRemovingKokoro(true)
    try {
      const res = await window.api.optionalTools.removeKokoro()
      if (res.success) {
        addToast(
          res.stillBundled
            ? 'Removed downloaded Kokoro voice files. Bundled files remain; check status for runtime availability.'
            : 'Removed downloaded Kokoro voices.',
          'info'
        )
        await checkTool('kokoro')
      } else {
        addToast(res.error || 'Could not remove Kokoro voices.', 'error')
      }
    } finally {
      setRemovingKokoro(false)
    }
  }

  const handleStartComfyUI = async () => {
    if (window.api.isMock) return
    setStartingComfy(true)
    try {
      const checkpoints = await window.api.studioImages.models('http://127.0.0.1:8188')
      addToast(
        checkpoints.length > 0
          ? `ComfyUI started and detected ${checkpoints.length} ${checkpoints.length === 1 ? 'checkpoint' : 'checkpoints'}.`
          : 'ComfyUI started on 127.0.0.1:8188.',
        'success'
      )
      await checkTool('comfyui')
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Could not start ComfyUI.',
        'error'
      )
    } finally {
      setStartingComfy(false)
    }
  }

  const activeOllamaPulls = Object.values(downloads).filter((d) =>
    d.id.startsWith('ollama-model:')
  )
  const installerProgress = downloads['ollama-installer']
  const kokoroProgress = downloads['kokoro']
  const isOllamaRunning = statuses.ollama.kind === 'ready'

  return (
    <div className="space-y-5">
      <SectionCard
        title="Optional Tools & Local Dependencies"
        description="Write Your Thoughts works 100% standalone. Nothing below is required for drafting, worldbuilding, Fantasy Maps, or exporting."
        icon={Package}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleCheckAll(true)}
            disabled={checkingAll}
          >
            {checkingAll ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {checkingAll ? 'Checking…' : 'Check All Statuses'}
          </Button>
        }
      >
        <p className="text-xs leading-relaxed text-surface-300">
          Install optional local models and voices directly from here when you want private offline AI or neural voice narration—everything runs on your own computer.
        </p>
      </SectionCard>

      {/* 1. Ollama + In-App Model & Installer Manager */}
      <SectionCard
        title="Ollama"
        description="Optional · Offline local LLM server for private brainstorming and prose tools."
        icon={Terminal}
        action={
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-surface-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-surface-400">
              Optional
            </span>
            <StatusPill status={statuses.ollama} />
          </div>
        }
      >
        <div className="space-y-4">
          {!isOllamaRunning ? (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-surface-300">
                Ollama is not detected running on this computer yet. Download and run the official installer, then click <strong>Check Status</strong> to pull AI models right inside this screen.
              </p>

              {installerProgress ? (
                <DownloadProgressBar
                  progress={installerProgress}
                  onCancel={() => void window.api.optionalTools.cancel('ollama-installer')}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void handleDownloadOllamaInstaller()}
                    disabled={window.api.isMock}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Get Ollama from ollama.com
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void checkTool('ollama', { userInitiated: true })}
                    disabled={statuses.ollama.kind === 'checking'}
                  >
                    {statuses.ollama.kind === 'checking' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {statuses.ollama.kind === 'checking' ? 'Checking…' : 'Check Status'}
                  </Button>
                  <a
                    href="https://ollama.com/download"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-[hsl(var(--brand-green))] hover:underline"
                  >
                    ollama.com
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Installed Models */}
              {ollamaModels.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-surface-400">
                    Installed Models
                  </p>
                  <div className="divide-y divide-[hsl(var(--studio-edge))] overflow-hidden rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950">
                    {ollamaModels.map((model) => (
                      <div
                        key={model.name}
                        className="flex items-center justify-between gap-3 px-3.5 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-semibold text-surface-100">
                            {model.name}
                          </p>
                          {model.size > 0 && (
                            <p className="text-[11px] text-surface-400">
                              {formatDownloadBytes(model.size)}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteOllamaModel(model.name)}
                          disabled={deletingModel === model.name}
                          title={`Delete ${model.name}`}
                          aria-label={`Delete ${model.name}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-surface-400 transition-colors hover:bg-danger-500/10 hover:text-danger-500 disabled:opacity-50"
                        >
                          {deletingModel === model.name ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Pull Progress Bars */}
              {activeOllamaPulls.length > 0 && (
                <div className="space-y-2">
                  {activeOllamaPulls.map((progress) => (
                    <DownloadProgressBar
                      key={progress.id}
                      progress={progress}
                      onCancel={() => void window.api.optionalTools.cancel(progress.id)}
                    />
                  ))}
                </div>
              )}

              {/* 1-Click Recommended Writer Models */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-surface-400">
                  Recommended Writer Models
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {RECOMMENDED_OLLAMA_MODELS.map(({ tag, label, note }) => {
                    const installed =
                      installedOllamaSet.has(tag.toLowerCase()) ||
                      installedOllamaSet.has(`${tag.toLowerCase()}:latest`)
                    const downloading = Boolean(downloads[`ollama-model:${tag}`])
                    return (
                      <div
                        key={tag}
                        className="flex flex-col justify-between gap-2.5 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950 p-3"
                      >
                        <div>
                          <p className="text-xs font-bold text-surface-100">{label}</p>
                          <p className="font-mono text-[11px] text-surface-400">{tag}</p>
                          <p className="mt-1 text-[11px] leading-snug text-surface-400">{note}</p>
                        </div>
                        <Button
                          variant={installed ? 'secondary' : 'primary'}
                          size="xs"
                          disabled={installed || downloading}
                          onClick={() => void pullOllamaModel(tag)}
                          className="w-full"
                        >
                          {downloading ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Downloading…
                            </>
                          ) : installed ? (
                            <>
                              <Check className="h-3 w-3 text-[hsl(var(--brand-green))]" />
                              Installed
                            </>
                          ) : (
                            <>
                              <Download className="h-3 w-3" />
                              Download
                            </>
                          )}
                        </Button>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Pull Any Custom Ollama Tag */}
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="text"
                  value={customModelTag}
                  onChange={(e) => setCustomModelTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customModelTag.trim()) {
                      void pullOllamaModel(customModelTag)
                    }
                  }}
                  placeholder="Pull any Ollama model tag (e.g. gemma2:9b)…"
                  aria-label="Custom Ollama model tag"
                  className="h-8 flex-1 font-mono text-xs"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void pullOllamaModel(customModelTag)}
                  disabled={!customModelTag.trim() || Boolean(downloads[`ollama-model:${customModelTag.trim()}`])}
                >
                  <Download className="h-3.5 w-3.5" />
                  Pull Model
                </Button>
              </div>
            </div>
          )}

          {/* Collapsible Manual Commands */}
          <div className="border-t border-[hsl(var(--studio-edge))] pt-3">
            <button
              type="button"
              onClick={() => setShowManualOllama((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-surface-400 transition-colors hover:text-surface-100"
            >
              {showManualOllama ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              Manual terminal commands &amp; server URL
            </button>
            {showManualOllama && (
              <div className="mt-2.5 space-y-2">
                <CopyCommand label="8B Model" command="ollama pull llama3.1:8b" />
                <CopyCommand label="Lighter" command="ollama pull llama3.2:3b" />
                <CopyCommand label="Serve" command="ollama serve" />
                <CopyCommand label="Base URL" command="http://localhost:11434/v1" />
              </div>
            )}
          </div>
        </div>
      </SectionCard>

      {/* 2. Kokoro Offline Voices (1-Click In-App Downloader) */}
      <SectionCard
        title="Kokoro Offline Voices"
        description="Optional · Neural studio voices for offline Read Aloud and WAV audiobook export (~330 MB)."
        icon={Volume2}
        action={
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-surface-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-surface-400">
              Optional
            </span>
            <StatusPill status={statuses.kokoro} />
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-surface-300">
            <strong>System Voices</strong> use installed device voices for offline read aloud without a Kokoro download. Neural playback and WAV export require both the optional Kokoro runtime and a voice pack (~330 MB).
          </p>
          <p role="status" className="text-xs leading-relaxed text-surface-300">
            {kokoroStatus ? kokoroStatusMessage(kokoroStatus) : 'Check Status to inspect Kokoro. If the check fails, open or restart the desktop app.'}
          </p>
          {kokoroStatus && !kokoroStatus.runtimeInstalled && (
            <p className="text-xs leading-relaxed text-surface-400">
              The default distribution uses System Voices. Personal source builds can add the optional runtime using the repository’s Setup guide, then restart and check status. The voice-pack download does not install the runtime.
            </p>
          )}

          {kokoroProgress && (
            <DownloadProgressBar
              progress={kokoroProgress}
              onCancel={() => void window.api.optionalTools.cancel('kokoro')}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {!kokoroStatus?.modelInstalled ? (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={Boolean(kokoroProgress) || window.api.isMock || !kokoroStatus?.runtimeInstalled || statuses.kokoro.kind === 'checking'}
                  onClick={() => void handleDownloadKokoro()}
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Kokoro Voices (~330 MB)
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={removingKokoro || Boolean(kokoroProgress) || window.api.isMock}
                  onClick={() => void handleRemoveKokoro()}
                >
                  {removingKokoro ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Remove Downloaded Voices
                </Button>
              )}

              <Button
                variant="secondary"
                size="sm"
                onClick={() => void checkTool('kokoro', { userInitiated: true })}
                disabled={statuses.kokoro.kind === 'checking'}
              >
                {statuses.kokoro.kind === 'checking' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {statuses.kokoro.kind === 'checking' ? 'Checking…' : 'Check Status'}
              </Button>
            </div>

            <a
              href="https://huggingface.co/hexgrad/Kokoro-82M"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[hsl(var(--brand-green))] hover:underline"
            >
              Kokoro-82M Info
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </SectionCard>

      {/* 3. LM Studio (External GUI App + Status Check) */}
      <SectionCard
        title="LM Studio"
        description="Optional · Visual desktop app for browsing and serving GGUF models offline."
        icon={Cpu}
        action={
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-surface-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-surface-400">
              Optional
            </span>
            <StatusPill status={statuses.lmstudio} />
          </div>
        }
      >
        <div className="space-y-3">
          <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-surface-300">
            <li>Download LM Studio and install any GGUF chat model inside its desktop library.</li>
            <li>Open the <strong>Developer / Local Server</strong> tab, select your model, and click <strong>Start Server</strong>.</li>
            <li>In <strong>AI &amp; Models</strong>, choose <strong>LM Studio (Local)</strong> and click <strong>Test Connection</strong>.</li>
          </ol>

          <CopyCommand label="Base URL" command="http://localhost:1234/v1" />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <a
              href="https://lmstudio.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[hsl(var(--brand-green))] hover:underline"
            >
              Download LM Studio
              <ExternalLink className="h-3 w-3" />
            </a>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => void checkTool('lmstudio', { userInitiated: true })}
              disabled={statuses.lmstudio.kind === 'checking'}
            >
              {statuses.lmstudio.kind === 'checking' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              {statuses.lmstudio.kind === 'checking' ? 'Checking…' : 'Check Status'}
            </Button>
          </div>
        </div>
      </SectionCard>

      {/* 4. ComfyUI (External / On-Demand Local Image Runtime + Status Check) */}
      <SectionCard
        title="ComfyUI"
        description="Optional · Local image generator used only for Image Mode inside optional AI Chat Studio."
        icon={ImageIcon}
        action={
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-surface-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-surface-400">
              Optional
            </span>
            <StatusPill status={statuses.comfyui} />
          </div>
        }
      >
        <div className="space-y-3">
          {comfyStatus?.installed || comfyStatus?.running ? (
            <>
              <p className="text-xs leading-relaxed text-surface-300">
                {comfyStatus.running
                  ? 'ComfyUI is currently running and ready for Image Mode inside AI Chat Studio.'
                  : 'Write Your Thoughts detected your local ComfyUI installation and keeps it stopped until Image Mode runs so your GPU memory stays free.'}
              </p>

              {comfyStatus.installPath && (
                <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-2 text-[11px] text-surface-400">
                  <span className="font-semibold uppercase tracking-wider text-surface-500">Install: </span>
                  <code className="selectable break-all font-mono text-surface-200">{comfyStatus.installPath}</code>
                </div>
              )}

              {comfyStatus.checkpoints.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-surface-500">
                    Detected Checkpoints ({comfyStatus.checkpoints.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {comfyStatus.checkpoints.map((ckpt) => (
                      <span
                        key={ckpt}
                        className="inline-flex items-center rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1 font-mono text-xs text-surface-200"
                      >
                        {ckpt}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-surface-400">
                  No <code className="font-mono text-[11px]">.safetensors</code> or{' '}
                  <code className="font-mono text-[11px]">.ckpt</code> files found in{' '}
                  <code className="font-mono text-[11px]">ComfyUI/models/checkpoints/</code> yet.
                </p>
              )}
            </>
          ) : (
            <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-surface-300">
              <li>Install ComfyUI locally for your GPU and add an SDXL <code className="font-mono text-[11px]">.safetensors</code> checkpoint under <code className="font-mono text-[11px]">models/checkpoints/</code>.</li>
              <li>Start ComfyUI on port <code className="font-mono text-[11px]">8188</code> before switching AI Chat Studio to Image Mode.</li>
            </ol>
          )}

          <CopyCommand label="Server" command="http://127.0.0.1:8188" />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {(comfyStatus?.installed || comfyStatus?.running) && !comfyStatus.running && (
                <Button
                  variant="primary"
                  size="xs"
                  onClick={() => void handleStartComfyUI()}
                  disabled={startingComfy || window.api.isMock}
                >
                  {startingComfy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {startingComfy ? 'Starting ComfyUI…' : 'Start & Test ComfyUI'}
                </Button>
              )}
              <Button
                variant="secondary"
                size="xs"
                onClick={() => void checkTool('comfyui', { userInitiated: true })}
                disabled={statuses.comfyui.kind === 'checking'}
              >
                {statuses.comfyui.kind === 'checking' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                {statuses.comfyui.kind === 'checking' ? 'Checking…' : 'Check Status'}
              </Button>
            </div>
            <a
              href="https://github.com/comfyanonymous/ComfyUI"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[hsl(var(--brand-green))] hover:underline"
            >
              Get ComfyUI on GitHub
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </SectionCard>
    </div>
  )
}
