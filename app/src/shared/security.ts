/**
 * Shared security helpers for URL validation, SSRF protection, and Electron CSP generation.
 */

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:'])

export function isAllowedExternalUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false
  const trimmed = rawUrl.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    return ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)
  } catch {
    return false
  }
}

function isPrivateIpv4(host: string): boolean {
  const parts = host.split('.')
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) return false
  const nums = parts.map((p) => Number(p))
  if (nums.some((n) => n < 0 || n > 255)) return true
  const [a, b] = nums
  if (a === 0) return true // 0.0.0.0/8
  if (a === 10) return true // 10.0.0.0/8
  if (a === 127) return true // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true // 172.16.0.0/12
  if (a === 192 && b === 168) return true // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true // 100.64.0.0/10 CGNAT
  return false
}

export function isPrivateOrLocalHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
  if (!normalized) return true
  if (
    normalized === 'localhost' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.internal')
  ) {
    return true
  }

  // IPv6 loopback / unspecified / unique-local / link-local / IPv4-mapped
  if (normalized.includes(':')) {
    if (normalized === '::1' || normalized === '::' || normalized === '0:0:0:0:0:0:0:1') return true
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(normalized)) return true
    if (/^fe[89ab][0-9a-f]:/i.test(normalized)) return true
    const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)
    if (mapped) return isPrivateIpv4(mapped[1])
    return true
  }

  // Reject bare integer / hex / octal IP tricks (e.g. 2130706433, 0x7f000001, 0177.0.0.1)
  if (/^\d+$/.test(normalized) || /^0x[0-9a-f]+$/i.test(normalized)) return true
  if (normalized.split('.').every((seg) => /^0[0-7]+$|^0x[0-9a-f]+$|^\d+$/i.test(seg))) {
    if (normalized.split('.').some((seg) => /^0\d+|^0x/i.test(seg))) return true
    return isPrivateIpv4(normalized)
  }

  return false
}

/**
 * Validates remote book cover URLs used in EPUB/PDF export to prevent SSRF against localhost/LAN/metadata endpoints.
 */
export function isSafeRemoteCoverUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false
  const trimmed = rawUrl.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') return false
    if (parsed.username || parsed.password) return false
    if (isPrivateOrLocalHost(parsed.hostname)) return false
    return true
  } catch {
    return false
  }
}

function buildRendererCspDirectives(isDev: boolean): string[] {
  const scriptSrc = isDev
    ? "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'"
    : "script-src 'self' 'wasm-unsafe-eval'"
  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https: file:",
    "font-src 'self' data: file:",
    "media-src 'self' blob: data:",
    "worker-src 'self' blob:",
    "connect-src 'self' data: blob: https: http://127.0.0.1:* http://localhost:* ws://localhost:* ws://127.0.0.1:* wss:",
    "object-src 'none'",
    "base-uri 'self'",
  ]
}

export function buildRendererCsp(isDev: boolean): string {
  return [...buildRendererCspDirectives(isDev), "frame-ancestors 'none'"].join('; ')
}

/**
 * Meta-tag CSP for file:// packaged renderer loads (Chromium ignores webRequest CSP headers on file://
 * and ignores frame-ancestors inside <meta> tags).
 */
export function buildRendererMetaCsp(isDev: boolean): string {
  return buildRendererCspDirectives(isDev).join('; ')
}
