import { Parser } from 'htmlparser2'
import { isSafeRemoteCoverUrl } from './security'

const ALLOWED_TAGS = new Set([
  'p',
  'div',
  'span',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'mark',
  'sub',
  'sup',
  'blockquote',
  'ul',
  'ol',
  'li',
  'code',
  'pre',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'figure',
  'figcaption',
])

const VOID_TAGS = new Set(['br', 'hr', 'img'])

const DROP_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'template',
  'noscript',
])

const ALLOWED_STYLE_PROPERTIES = new Set([
  'text-align',
  'text-indent',
  'font-style',
  'font-weight',
  'text-decoration',
  'color',
  'background-color',
  'margin-left',
  'padding-left',
])

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/i

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function sanitizeInlineStyle(raw: string): string {
  const safeParts: string[] = []
  for (const decl of raw.split(';')) {
    const colon = decl.indexOf(':')
    if (colon <= 0) continue
    const prop = decl.slice(0, colon).trim().toLowerCase()
    const val = decl.slice(colon + 1).trim()
    if (!ALLOWED_STYLE_PROPERTIES.has(prop)) continue
    if (!val || /url\s*\(|expression\s*\(|javascript:|@import|[{}\\]/i.test(val)) continue
    if (!/^[a-zA-Z0-9#%.,()\s-]+$/.test(val)) continue
    safeParts.push(`${prop}: ${val}`)
  }
  return safeParts.join('; ')
}

function isSafeLinkHref(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('#')) return /^#[a-zA-Z0-9_-]+$/.test(trimmed)
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:'
  } catch {
    return false
  }
}

function isSafeImageSrc(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) return true
  return isSafeRemoteCoverUrl(trimmed)
}

/**
 * Sanitizes rich manuscript / preview HTML using an allowlist parser (htmlparser2).
 * Strips scripts, iframes, SVGs, event handlers, javascript: URIs, and unsafe styles
 * while preserving Tiptap / manuscript formatting tags.
 */
export function sanitizeRichHtml(input: string): string {
  if (!input || typeof input !== 'string') return ''

  const out: string[] = []
  const openStack: string[] = []
  let dropDepth = 0

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        const tag = name.toLowerCase()
        if (dropDepth > 0) {
          if (DROP_CONTENT_TAGS.has(tag)) dropDepth++
          return
        }
        if (DROP_CONTENT_TAGS.has(tag)) {
          dropDepth++
          return
        }
        if (!ALLOWED_TAGS.has(tag)) {
          return
        }

        const safeAttrs: string[] = []
        let hasExternalHref = false

        for (const [rawKey, rawVal] of Object.entries(attribs || {})) {
          const key = rawKey.toLowerCase()
          const val = String(rawVal ?? '')
          if (key.startsWith('on')) continue

          if (key === 'class') {
            const cleanClass = val
              .split(/\s+/)
              .filter((c) => /^[a-zA-Z0-9_-]+$/.test(c))
              .join(' ')
            if (cleanClass) safeAttrs.push(`class="${escapeAttr(cleanClass)}"`)
          } else if (key === 'data-scene-break') {
            if (/^[a-zA-Z0-9_-]+$/.test(val)) {
              safeAttrs.push(`data-scene-break="${escapeAttr(val)}"`)
            }
          } else if (key === 'dir') {
            if (val === 'ltr' || val === 'rtl' || val === 'auto') {
              safeAttrs.push(`dir="${val}"`)
            }
          } else if (key === 'style') {
            const cleanStyle = sanitizeInlineStyle(val)
            if (cleanStyle) safeAttrs.push(`style="${escapeAttr(cleanStyle)}"`)
          } else if (tag === 'a' && key === 'href') {
            if (isSafeLinkHref(val)) {
              safeAttrs.push(`href="${escapeAttr(val.trim())}"`)
              if (/^https?:\/\//i.test(val.trim())) hasExternalHref = true
            }
          } else if ((tag === 'a' || tag === 'img') && key === 'title') {
            safeAttrs.push(`title="${escapeAttr(val)}"`)
          } else if (tag === 'img' && key === 'src') {
            if (isSafeImageSrc(val)) {
              safeAttrs.push(`src="${escapeAttr(val.trim())}"`)
            }
          } else if (tag === 'img' && key === 'alt') {
            safeAttrs.push(`alt="${escapeAttr(val)}"`)
          } else if (tag === 'img' && (key === 'width' || key === 'height')) {
            if (/^\d{1,4}$/.test(val.trim())) {
              safeAttrs.push(`${key}="${val.trim()}"`)
            }
          } else if ((tag === 'td' || tag === 'th') && (key === 'colspan' || key === 'rowspan')) {
            if (/^\d{1,2}$/.test(val.trim())) {
              safeAttrs.push(`${key}="${val.trim()}"`)
            }
          }
        }

        if (tag === 'a' && hasExternalHref) {
          safeAttrs.push('rel="noopener noreferrer"')
        }

        const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : ''
        if (VOID_TAGS.has(tag)) {
          out.push(`<${tag}${attrStr} />`)
        } else {
          out.push(`<${tag}${attrStr}>`)
          openStack.push(tag)
        }
      },
      ontext(text) {
        if (dropDepth > 0) return
        out.push(escapeText(text))
      },
      onclosetag(name) {
        const tag = name.toLowerCase()
        if (DROP_CONTENT_TAGS.has(tag)) {
          if (dropDepth > 0) dropDepth--
          return
        }
        if (dropDepth > 0 || !ALLOWED_TAGS.has(tag) || VOID_TAGS.has(tag)) {
          return
        }
        const idx = openStack.lastIndexOf(tag)
        if (idx === -1) return
        while (openStack.length > idx) {
          const closing = openStack.pop()!
          out.push(`</${closing}>`)
        }
      },
    },
    { decodeEntities: true }
  )

  parser.write(input)
  parser.end()

  while (openStack.length > 0) {
    out.push(`</${openStack.pop()!}>`)
  }

  return out.join('')
}

/**
 * Sanitizes a font-family string before embedding it in CSS declarations.
 */
export function sanitizeCssFontFamily(fontFamily: string): string {
  const cleaned = String(fontFamily || '')
    .replace(/[^a-zA-Z0-9 ,_-]/g, '')
    .trim()
  return cleaned || 'Georgia'
}
