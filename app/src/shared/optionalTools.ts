export const KOKORO_MODEL_NAME = 'kokoro-multi-lang-v1_0'
export const KOKORO_RELEASE_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2'
export const KOKORO_RELEASE_SHA256 =
  '60703707bc05ccd48d60e1eb723f38b07d6e474795a0b6a588d7220400e0f7a4'
export const KOKORO_REQUIRED_FILES = [
  'model.onnx',
  'voices.bin',
  'tokens.txt',
  'espeak-ng-data',
  'lexicon-us-en.txt',
  'lexicon-zh.txt',
] as const

export const OLLAMA_WINDOWS_INSTALLER_URL =
  'https://ollama.com/download/OllamaSetup.exe'

export type OptionalToolProgressStage =
  | 'starting'
  | 'downloading'
  | 'verifying'
  | 'extracting'
  | 'done'
  | 'error'
  | 'canceled'

export interface OptionalToolDownloadProgress {
  id: string
  stage: OptionalToolProgressStage
  percent?: number
  completed?: number
  total?: number
  statusText: string
}

export interface OllamaModelInfo {
  name: string
  size: number
  modifiedAt?: string
}

export interface ComfyUIStatus {
  running: boolean
  installed: boolean
  installPath?: string
  checkpoints: string[]
}

export interface OptionalToolActionResult {
  success: boolean
  canceled?: boolean
  error?: string
  filePath?: string
  model?: string
  stillBundled?: boolean
}

const OLLAMA_TAG_PATTERN =
  /^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+){0,2}(?::[a-zA-Z0-9._-]+)?$/

export function isValidOllamaModelTag(tag: string): boolean {
  const trimmed = tag.trim()
  if (!trimmed || trimmed.length > 120) return false
  if (trimmed.includes('..')) return false
  return OLLAMA_TAG_PATTERN.test(trimmed)
}

export function formatDownloadBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  const decimals = index >= 2 ? 1 : 0
  return `${value.toFixed(decimals)} ${units[index]}`
}

export function parseOllamaPullProgressLine(line: string): {
  status: string
  completed?: number
  total?: number
  percent?: number
  error?: string
} | null {
  const trimmed = line.trim()
  if (!trimmed) return null
  try {
    const parsed = JSON.parse(trimmed) as {
      status?: unknown
      completed?: unknown
      total?: unknown
      error?: unknown
    }
    if (typeof parsed.error === 'string' && parsed.error) {
      return { status: 'error', error: parsed.error }
    }
    const status = typeof parsed.status === 'string' ? parsed.status : 'working'
    const completed = typeof parsed.completed === 'number' && Number.isFinite(parsed.completed)
      ? parsed.completed
      : undefined
    const total = typeof parsed.total === 'number' && Number.isFinite(parsed.total) && parsed.total > 0
      ? parsed.total
      : undefined
    const percent = completed !== undefined && total !== undefined
      ? Math.max(0, Math.min(100, Math.round((completed / total) * 100)))
      : undefined
    return { status, completed, total, percent }
  } catch {
    return null
  }
}
