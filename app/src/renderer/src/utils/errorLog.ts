export interface CapturedErrorEntry {
  timestamp: string
  source: 'error' | 'unhandledrejection'
  message: string
}

const MAX_CAPTURED_ERRORS = 25
const recentErrors: CapturedErrorEntry[] = []
let installed = false

export function redactErrorText(input: string): string {
  return String(input || '')
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\bAIza[0-9A-Za-z_-]{12,}\b/g, '[REDACTED_API_KEY]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED_TOKEN]')
    .replace(/((?:api_?key|secret|token|password)\s*[:=]\s*['"]?)[^\s,'"&]+/gi, '$1[REDACTED]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
}

function recordError(source: CapturedErrorEntry['source'], rawMessage: string) {
  const cleaned = redactErrorText(rawMessage).slice(0, 320).trim()
  if (!cleaned) return
  recentErrors.push({
    timestamp: new Date().toISOString(),
    source,
    message: cleaned,
  })
  if (recentErrors.length > MAX_CAPTURED_ERRORS) {
    recentErrors.splice(0, recentErrors.length - MAX_CAPTURED_ERRORS)
  }
}

export function installErrorLogCapture(): void {
  if (installed || typeof window === 'undefined') return
  installed = true

  window.addEventListener('error', (event) => {
    const loc = event.filename ? ` (${event.filename.split(/[\\/]/).pop()}:${event.lineno})` : ''
    recordError('error', `${event.message || 'Unknown error'}${loc}`)
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason instanceof Error
      ? event.reason.message
      : typeof event.reason === 'string'
        ? event.reason
        : 'Unhandled promise rejection'
    recordError('unhandledrejection', reason)
  })
}

export function getRecentErrors(): readonly CapturedErrorEntry[] {
  return recentErrors
}

export function clearRecentErrors(): void {
  recentErrors.length = 0
}
