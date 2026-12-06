import { sanitizeRichHtml } from './htmlSanitizer'

export type ExportFormat = 'docx' | 'pdf' | 'epub' | 'md'

export type ExportPresetId =
  | 'docs_editing'
  | 'shunn_manuscript'
  | 'kdp_paperback'
  | 'ebook_store'
  | 'markdown_clean'

export type TrimSizeId =
  | 'letter'
  | 'legal'
  | 'executive'
  | 'tabloid'
  | 'a3'
  | 'a4'
  | 'a5'
  | 'a6'
  | 'b5'
  | 'b6'
  | '6x9'
  | '5.5x8.5'
  | '5.25x8'
  | '5x8'
  | '4.25x6.87'
  | '6.14x9.21'
  | '7x10'
  | '8.5x8.5'
  | 'custom'
export type TrimSizeCategory = 'document' | 'book' | 'custom'
export type SceneBreakStyle = 'asterisks' | 'hash' | 'ornament' | 'blank'
export type ParagraphIndentStyle = 'indented' | 'spaced'
export type MarkdownExportMode = 'single' | 'folder'
export type ExportTextAlign = 'left' | 'justify'

export interface TrimSizeSpec {
  id: TrimSizeId
  category: TrimSizeCategory
  label: string
  shortLabel: string
  widthIn: number
  heightIn: number
  recommendedMarginIn: number
  recommendedGutterIn: number
}

export const TRIM_SIZES: Record<TrimSizeId, TrimSizeSpec> = {
  // Standard Microsoft Word & ISO Document Sizes
  letter: {
    id: 'letter',
    category: 'document',
    label: 'Letter (8.5" × 11")',
    shortLabel: '8.5" × 11" Letter',
    widthIn: 8.5,
    heightIn: 11,
    recommendedMarginIn: 1,
    recommendedGutterIn: 0,
  },
  legal: {
    id: 'legal',
    category: 'document',
    label: 'Legal (8.5" × 14")',
    shortLabel: '8.5" × 14" Legal',
    widthIn: 8.5,
    heightIn: 14,
    recommendedMarginIn: 1,
    recommendedGutterIn: 0,
  },
  executive: {
    id: 'executive',
    category: 'document',
    label: 'Executive (7.25" × 10.5")',
    shortLabel: '7.25" × 10.5"',
    widthIn: 7.25,
    heightIn: 10.5,
    recommendedMarginIn: 0.85,
    recommendedGutterIn: 0,
  },
  tabloid: {
    id: 'tabloid',
    category: 'document',
    label: 'Tabloid / Ledger (11" × 17")',
    shortLabel: '11" × 17" Tabloid',
    widthIn: 11,
    heightIn: 17,
    recommendedMarginIn: 1,
    recommendedGutterIn: 0,
  },
  a3: {
    id: 'a3',
    category: 'document',
    label: 'A3 (297 × 420 mm)',
    shortLabel: 'A3',
    widthIn: 11.69,
    heightIn: 16.54,
    recommendedMarginIn: 1,
    recommendedGutterIn: 0,
  },
  a4: {
    id: 'a4',
    category: 'document',
    label: 'A4 (210 × 297 mm)',
    shortLabel: 'A4',
    widthIn: 8.27,
    heightIn: 11.69,
    recommendedMarginIn: 1,
    recommendedGutterIn: 0,
  },
  a5: {
    id: 'a5',
    category: 'document',
    label: 'A5 (148 × 210 mm)',
    shortLabel: 'A5',
    widthIn: 5.83,
    heightIn: 8.27,
    recommendedMarginIn: 0.7,
    recommendedGutterIn: 0.2,
  },
  a6: {
    id: 'a6',
    category: 'document',
    label: 'A6 (105 × 148 mm)',
    shortLabel: 'A6',
    widthIn: 4.13,
    heightIn: 5.83,
    recommendedMarginIn: 0.5,
    recommendedGutterIn: 0.15,
  },
  b5: {
    id: 'b5',
    category: 'document',
    label: 'B5 (176 × 250 mm)',
    shortLabel: 'B5',
    widthIn: 6.93,
    heightIn: 9.84,
    recommendedMarginIn: 0.8,
    recommendedGutterIn: 0.2,
  },
  b6: {
    id: 'b6',
    category: 'document',
    label: 'B6 (125 × 176 mm)',
    shortLabel: 'B6',
    widthIn: 4.92,
    heightIn: 6.93,
    recommendedMarginIn: 0.6,
    recommendedGutterIn: 0.18,
  },
  // Print Book Trims (KDP / Trade Paperback)
  '6x9': {
    id: '6x9',
    category: 'book',
    label: '6" × 9" Trade Paperback (KDP)',
    shortLabel: '6" × 9" Trade',
    widthIn: 6,
    heightIn: 9,
    recommendedMarginIn: 0.75,
    recommendedGutterIn: 0.25,
  },
  '5.5x8.5': {
    id: '5.5x8.5',
    category: 'book',
    label: '5.5" × 8.5" Digest / Statement',
    shortLabel: '5.5" × 8.5"',
    widthIn: 5.5,
    heightIn: 8.5,
    recommendedMarginIn: 0.65,
    recommendedGutterIn: 0.25,
  },
  '5.25x8': {
    id: '5.25x8',
    category: 'book',
    label: '5.25" × 8" Trade Fiction',
    shortLabel: '5.25" × 8"',
    widthIn: 5.25,
    heightIn: 8,
    recommendedMarginIn: 0.65,
    recommendedGutterIn: 0.22,
  },
  '5x8': {
    id: '5x8',
    category: 'book',
    label: '5" × 8" Compact Fiction',
    shortLabel: '5" × 8"',
    widthIn: 5,
    heightIn: 8,
    recommendedMarginIn: 0.6,
    recommendedGutterIn: 0.2,
  },
  '4.25x6.87': {
    id: '4.25x6.87',
    category: 'book',
    label: '4.25" × 6.87" Mass Market Paperback',
    shortLabel: '4.25" × 6.87"',
    widthIn: 4.25,
    heightIn: 6.87,
    recommendedMarginIn: 0.5,
    recommendedGutterIn: 0.18,
  },
  '6.14x9.21': {
    id: '6.14x9.21',
    category: 'book',
    label: '6.14" × 9.21" Royal Paperback',
    shortLabel: '6.14" × 9.21" Royal',
    widthIn: 6.14,
    heightIn: 9.21,
    recommendedMarginIn: 0.75,
    recommendedGutterIn: 0.25,
  },
  '7x10': {
    id: '7x10',
    category: 'book',
    label: '7" × 10" Illustrated / Textbook',
    shortLabel: '7" × 10"',
    widthIn: 7,
    heightIn: 10,
    recommendedMarginIn: 0.8,
    recommendedGutterIn: 0.25,
  },
  '8.5x8.5': {
    id: '8.5x8.5',
    category: 'book',
    label: '8.5" × 8.5" Square Book',
    shortLabel: '8.5" × 8.5" Square',
    widthIn: 8.5,
    heightIn: 8.5,
    recommendedMarginIn: 0.75,
    recommendedGutterIn: 0.25,
  },
  custom: {
    id: 'custom',
    category: 'custom',
    label: 'Custom Page Size…',
    shortLabel: 'Custom',
    widthIn: 6,
    heightIn: 9,
    recommendedMarginIn: 0.75,
    recommendedGutterIn: 0.2,
  },
}

export const DOCUMENT_TRIM_IDS: TrimSizeId[] = [
  'letter',
  'legal',
  'executive',
  'tabloid',
  'a3',
  'a4',
  'a5',
  'a6',
  'b5',
  'b6',
]

export const BOOK_TRIM_IDS: TrimSizeId[] = [
  '6x9',
  '5.5x8.5',
  '5.25x8',
  '5x8',
  '4.25x6.87',
  '6.14x9.21',
  '7x10',
  '8.5x8.5',
]

export function clampCustomDimensionIn(value: number | undefined, fallback: number): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.max(3, Math.min(20, Math.round(n * 100) / 100))
}

export function resolveTrimSizeSpec(
  trimSize?: TrimSizeId,
  customWidthIn?: number,
  customHeightIn?: number,
  fallbackId: Exclude<TrimSizeId, 'custom'> = '6x9'
): TrimSizeSpec {
  const key = trimSize && TRIM_SIZES[trimSize] ? trimSize : fallbackId
  if (key === 'custom') {
    const widthIn = clampCustomDimensionIn(customWidthIn, 6)
    const heightIn = clampCustomDimensionIn(customHeightIn, 9)
    return {
      ...TRIM_SIZES.custom,
      widthIn,
      heightIn,
      shortLabel: `${widthIn}" × ${heightIn}"`,
    }
  }
  return TRIM_SIZES[key]
}

export type PublisherFontCategory = 'standard' | 'editorial' | 'sans'

export interface PublisherFontOption {
  id: string
  name: string
  category: PublisherFontCategory
  isPublishingStandard: boolean
}

export const PUBLISHER_FONTS: readonly PublisherFontOption[] = [
  // Publishing Standards (Highlighted / Recommended)
  { id: 'Garamond', name: 'Garamond (Trade Paperback Standard)', category: 'standard', isPublishingStandard: true },
  { id: 'Times New Roman', name: 'Times New Roman (Manuscript Submission Standard)', category: 'standard', isPublishingStandard: true },
  { id: 'Georgia', name: 'Georgia (Print and Screen Fiction Standard)', category: 'standard', isPublishingStandard: true },
  { id: 'Palatino Linotype', name: 'Palatino (Literary Print Standard)', category: 'standard', isPublishingStandard: true },
  { id: 'Baskerville', name: 'Baskerville (Classic Novel Standard)', category: 'standard', isPublishingStandard: true },
  { id: 'Courier New', name: 'Courier New (Classic Typewriter Manuscript)', category: 'standard', isPublishingStandard: true },
  // Editorial & Literary Serif
  { id: 'Lora', name: 'Lora (Contemporary Fiction Serif)', category: 'editorial', isPublishingStandard: false },
  { id: 'Crimson Pro', name: 'Crimson Pro (Editorial Book Serif)', category: 'editorial', isPublishingStandard: false },
  { id: 'Cormorant Garamond', name: 'Cormorant Garamond (Classic Literary Serif)', category: 'editorial', isPublishingStandard: false },
  { id: 'Playfair Display', name: 'Playfair Display (Editorial Display Serif)', category: 'editorial', isPublishingStandard: false },
  { id: 'Cambria', name: 'Cambria (Modern Document Serif)', category: 'editorial', isPublishingStandard: false },
  { id: 'Book Antiqua', name: 'Book Antiqua (Traditional Print Serif)', category: 'editorial', isPublishingStandard: false },
  // Clean Sans-Serif & Modern
  { id: 'Inter', name: 'Inter (Modern Clean Sans)', category: 'sans', isPublishingStandard: false },
  { id: 'DM Sans', name: 'DM Sans (Editorial Sans)', category: 'sans', isPublishingStandard: false },
  { id: 'Calibri', name: 'Calibri (Microsoft Word Default)', category: 'sans', isPublishingStandard: false },
  { id: 'Arial', name: 'Arial (Universal Sans-Serif)', category: 'sans', isPublishingStandard: false },
  { id: 'Helvetica', name: 'Helvetica (Clean Swiss Sans)', category: 'sans', isPublishingStandard: false },
  { id: 'Trebuchet MS', name: 'Trebuchet MS (Humanist Sans)', category: 'sans', isPublishingStandard: false },
  { id: 'Verdana', name: 'Verdana (High-Legibility Sans)', category: 'sans', isPublishingStandard: false },
] as const

export function isPublishingStandardFont(fontId: string): boolean {
  return PUBLISHER_FONTS.some((f) => f.id === fontId && f.isPublishingStandard)
}

export interface ExportBookOptions {
  format: ExportFormat
  preset?: ExportPresetId
  authorName?: string
  subtitle?: string
  publisher?: string
  language?: string
  copyrightNotice?: string
  dedication?: string
  aboutAuthor?: string
  contactInfo?: string
  runningHeaderText?: string
  includeTitlePage?: boolean
  includeToc?: boolean
  includeCover?: boolean
  includeEndMark?: boolean
  chapterIds?: string[]
  trimSize?: TrimSizeId
  customWidthIn?: number
  customHeightIn?: number
  fontFamily?: string
  fontSize?: number
  lineSpacing?: number
  margin?: number
  gutter?: number
  textAlign?: ExportTextAlign
  paragraphStyle?: ParagraphIndentStyle
  sceneBreakStyle?: SceneBreakStyle
  markdownMode?: MarkdownExportMode
  includeFrontmatter?: boolean
}

export interface ExportBookResult {
  success: boolean
  canceled?: boolean
  filePath?: string
  error?: string
  wordCount?: number
  chapterCount?: number
}

export interface PublishingPresetSpec {
  id: ExportPresetId
  label: string
  subtitle: string
  badge: string
  format: ExportFormat
  trimSize: TrimSizeId
  fontFamily: string
  fontSize: number
  lineSpacing: number
  margin: number
  gutter: number
  textAlign: ExportTextAlign
  paragraphStyle: ParagraphIndentStyle
  sceneBreakStyle: SceneBreakStyle
  includeTitlePage: boolean
  includeToc: boolean
  includeCover: boolean
  includeEndMark: boolean
  markdownMode: MarkdownExportMode
  includeFrontmatter: boolean
}

export const PUBLISHING_PRESETS: Record<ExportPresetId, PublishingPresetSpec> = {
  docs_editing: {
    id: 'docs_editing',
    label: 'Docs & Editing',
    subtitle: 'Styled DOCX for Google Docs, Word & beta readers',
    badge: 'DOCX',
    format: 'docx',
    trimSize: 'letter',
    fontFamily: 'Georgia',
    fontSize: 12,
    lineSpacing: 1.5,
    margin: 1,
    gutter: 0,
    textAlign: 'left',
    paragraphStyle: 'spaced',
    sceneBreakStyle: 'asterisks',
    includeTitlePage: true,
    includeToc: true,
    includeCover: false,
    includeEndMark: false,
    markdownMode: 'single',
    includeFrontmatter: true,
  },
  shunn_manuscript: {
    id: 'shunn_manuscript',
    label: 'Standard Manuscript',
    subtitle: 'Industry Shunn submission format for agents & editors',
    badge: 'DOCX',
    format: 'docx',
    trimSize: 'letter',
    fontFamily: 'Times New Roman',
    fontSize: 12,
    lineSpacing: 2,
    margin: 1,
    gutter: 0,
    textAlign: 'left',
    paragraphStyle: 'indented',
    sceneBreakStyle: 'hash',
    includeTitlePage: true,
    includeToc: false,
    includeCover: false,
    includeEndMark: true,
    markdownMode: 'single',
    includeFrontmatter: true,
  },
  kdp_paperback: {
    id: 'kdp_paperback',
    label: 'Print Book / KDP',
    subtitle: '6" × 9" typeset interior with mirrored gutter margins',
    badge: 'PDF',
    format: 'pdf',
    trimSize: '6x9',
    fontFamily: 'Garamond',
    fontSize: 11,
    lineSpacing: 1.4,
    margin: 0.75,
    gutter: 0.25,
    textAlign: 'justify',
    paragraphStyle: 'indented',
    sceneBreakStyle: 'ornament',
    includeTitlePage: true,
    includeToc: true,
    includeCover: false,
    includeEndMark: false,
    markdownMode: 'single',
    includeFrontmatter: true,
  },
  ebook_store: {
    id: 'ebook_store',
    label: 'eBook Store Ready',
    subtitle: 'Reflowable EPUB 3 with cover, TOC & front matter',
    badge: 'EPUB',
    format: 'epub',
    trimSize: '6x9',
    fontFamily: 'Georgia',
    fontSize: 11,
    lineSpacing: 1.5,
    margin: 0.75,
    gutter: 0,
    textAlign: 'left',
    paragraphStyle: 'indented',
    sceneBreakStyle: 'asterisks',
    includeTitlePage: true,
    includeToc: true,
    includeCover: true,
    includeEndMark: false,
    markdownMode: 'single',
    includeFrontmatter: true,
  },
  markdown_clean: {
    id: 'markdown_clean',
    label: 'Clean Markdown',
    subtitle: 'Portable plain text for Obsidian, Scrivener or Pandoc',
    badge: 'MD',
    format: 'md',
    trimSize: 'letter',
    fontFamily: 'Times New Roman',
    fontSize: 12,
    lineSpacing: 1.5,
    margin: 1,
    gutter: 0,
    textAlign: 'left',
    paragraphStyle: 'spaced',
    sceneBreakStyle: 'asterisks',
    includeTitlePage: true,
    includeToc: true,
    includeCover: false,
    includeEndMark: false,
    markdownMode: 'single',
    includeFrontmatter: true,
  },
}

const SCENE_BREAK_MARKERS: Record<SceneBreakStyle, string> = {
  asterisks: '* * *',
  hash: '#',
  ornament: '— ◆ —',
  blank: '',
}

export function getSceneBreakText(style: SceneBreakStyle = 'asterisks'): string {
  return SCENE_BREAK_MARKERS[style] ?? '* * *'
}

export function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function sanitizeFileName(name: string, fallback = 'untitled'): string {
  const cleaned = String(name || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '')
  return (cleaned || fallback).slice(0, 90)
}

export function countWordsFromHtml(html: string): number {
  if (!html) return 0
  const plain = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .trim()
  if (!plain) return 0
  return plain.split(/\s+/).filter(Boolean).length
}

export function formatRoundedWordCount(words: number): string {
  const safe = Math.max(0, Math.round(words))
  if (safe >= 1000) {
    const rounded = Math.round(safe / 100) * 100
    return `About ${rounded.toLocaleString('en-US')} words`
  }
  return `About ${safe.toLocaleString('en-US')} words`
}

export function buildRunningHeader(
  authorName: string,
  title: string,
  isManuscript: boolean
): string {
  const cleanTitle = String(title || 'Untitled').trim()
  const shortTitle =
    cleanTitle.length > 36 ? `${cleanTitle.slice(0, 33).trimEnd()}...` : cleanTitle
  if (!isManuscript) {
    return shortTitle
  }
  const tokens = String(authorName || 'Author')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const surname = (tokens[tokens.length - 1] || 'AUTHOR').toUpperCase()
  return `${surname} / ${shortTitle.toUpperCase()}`
}

export function slugifyHeading(title: string): string {
  const slug = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
  return slug || 'chapter'
}

export function cleanManuscriptHTML(
  html: string,
  chapterTitle: string,
  sceneBreakStyle: SceneBreakStyle = 'asterisks'
): string {
  if (!html) return ''
  let cleaned = html.trim()

  // Strip leading empty paragraphs.
  cleaned = cleaned.replace(/^(<p(?:\s[^>]*)?>(\s|&nbsp;|<br\s*\/?>)*<\/p>\s*)+/gi, '')

  // Strip ONLY a clear duplicated chapter title header at the very start of the chapter.
  // Never match partial substrings on regular body paragraphs (which could delete dialogue like "Storm.").
  const firstBlockMatch = cleaned.match(/^(<(h[1-6]|p|div)(?:\s[^>]*)?>)([\s\S]*?)(<\/\2>)/i)
  if (firstBlockMatch) {
    const tag = firstBlockMatch[2].toLowerCase()
    const innerText = firstBlockMatch[3]
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .trim()
    const normalizedInner = innerText.toLowerCase().replace(/[^a-z0-9]/g, '')
    const normalizedTitle = String(chapterTitle || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')

    const isExactMatch = normalizedTitle.length > 0 && normalizedInner === normalizedTitle
    const isGenericHeading =
      tag.startsWith('h') &&
      /^(chapter|part|prologue|epilogue|interlude)[0-9ivx]*$/i.test(normalizedInner)

    if (innerText.length > 0 && innerText.length < 120 && (isExactMatch || isGenericHeading)) {
      cleaned = cleaned.slice(firstBlockMatch[0].length).trim()
    }
  }

  // Strip any leading empty paragraphs exposed after removing a duplicate title.
  cleaned = cleaned.replace(/^(<p(?:\s[^>]*)?>(\s|&nbsp;|<br\s*\/?>)*<\/p>\s*)+/gi, '')

  const marker = escapeHtml(getSceneBreakText(sceneBreakStyle))
  const breakHtml = `<div class="scene-break" data-scene-break="${sceneBreakStyle}">${marker || '&nbsp;'}</div>`

  // Convert intentional multi-blank-line pauses into scene breaks instead of silently deleting them.
  cleaned = cleaned.replace(
    /(<p(?:\s[^>]*)?>(\s|&nbsp;|<br\s*\/?>)*<\/p>\s*){2,}/gi,
    `${breakHtml}\n`
  )

  // Convert single empty paragraphs to nothing so normal prose rhythm remains clean.
  cleaned = cleaned.replace(/<p(?:\s[^>]*)?>(\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, '')

  // Convert explicit <hr> tags and text scene break markers (* * *, ***, ---, #) into clean scene-break blocks.
  cleaned = cleaned.replace(/<hr\b[^>]*\/?>/gi, breakHtml)
  cleaned = cleaned.replace(
    /<p[^>]*>\s*(?:<[^>]+>\s*)*(\*\s*\*\s*\*|\*{3,}|-{3,}|#{1,3})\s*(?:<\/[^>]+>\s*)*<\/p>/gi,
    breakHtml
  )

  return sanitizeRichHtml(cleaned.trim())
}
