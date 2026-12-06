import {
  cleanManuscriptHTML,
  escapeHtml,
  type ParagraphIndentStyle,
  type SceneBreakStyle,
  type TrimSizeSpec,
} from '../../../../shared/publishingExport'

export type PreviewPageKind =
  | 'cover'
  | 'title'
  | 'copyright'
  | 'dedication'
  | 'toc'
  | 'chapter'
  | 'about-author'

export interface PreviewTocEntry {
  id: string
  title: string
  startPage: number
}

export interface PreviewPage {
  pageNumber: number
  kind: PreviewPageKind
  sectionLabel: string
  showRunningHeader: boolean
  showPageNumber: boolean
  isFirstChapterPage?: boolean
  chapterHeading?: string
  blocks?: string[]
  tocEntries?: PreviewTocEntry[]
  tocPageIndex?: number
  showEndMark?: boolean
}

export interface PaginatePreviewInput {
  format: 'pdf' | 'docx'
  isManuscript: boolean
  trimSpec: TrimSizeSpec
  marginIn: number
  gutterIn: number
  fontFamily: string
  fontSizePt: number
  lineSpacing: number
  paragraphStyle: ParagraphIndentStyle
  sceneBreakStyle: SceneBreakStyle
  includeCover: boolean
  hasCoverImage: boolean
  includeTitlePage: boolean
  copyrightNotice: string
  dedication: string
  includeToc: boolean
  includeEndMark: boolean
  aboutAuthor: string
  chapters: Array<{ id: string; title: string; content: string }>
}

const PX_PER_IN = 96
const BLOCK_TAG_REGEX =
  /<(p|h1|h2|h3|h4|h5|h6|blockquote|ul|ol|div|hr)\b[^>]*?(?:\/>|>[\s\S]*?<\/\1>)/gi

function stripTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim()
}

function splitHtmlIntoBlocks(cleanedHtml: string): string[] {
  if (!cleanedHtml.trim()) return []
  const matches = cleanedHtml.match(BLOCK_TAG_REGEX)
  if (matches && matches.length > 0) {
    return matches.map((m) => m.trim()).filter(Boolean)
  }
  const plain = stripTags(cleanedHtml)
  if (!plain) return []
  return plain
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p.trim())}</p>`)
    .filter(Boolean)
}

function estimateBlockHeightPx(
  blockHtml: string,
  usableWidthPx: number,
  fontPx: number,
  lineHeightPx: number,
  charWidthFactor: number,
  paragraphStyle: ParagraphIndentStyle
): number {
  const lower = blockHtml.toLowerCase()
  if (lower.includes('class="scene-break"') || lower.startsWith('<hr')) {
    return Math.round(lineHeightPx * 2.1)
  }

  const plain = stripTags(blockHtml)
  if (!plain) return Math.round(lineHeightPx * 0.6)

  const isHeading = /^<h[1-6]\b/i.test(blockHtml)
  const isQuote = /^<blockquote\b/i.test(blockHtml)
  const effectiveFontPx = isHeading ? fontPx * 1.25 : fontPx
  const effectiveLinePx = isHeading ? effectiveFontPx * 1.35 : lineHeightPx
  const effectiveWidthPx = isQuote ? Math.max(120, usableWidthPx - 40) : usableWidthPx
  const avgCharPx = effectiveFontPx * charWidthFactor
  const charsPerLine = Math.max(16, Math.floor(effectiveWidthPx / Math.max(4, avgCharPx)))

  // Account for explicit line breaks and first-line indent
  const indentChars = !isHeading && !isQuote && paragraphStyle === 'indented' ? 5 : 0
  const segments = plain.split('\n')
  let totalLines = 0
  for (let i = 0; i < segments.length; i++) {
    const segLen = segments[i].length + (i === 0 ? indentChars : 0)
    totalLines += Math.max(1, Math.ceil(segLen / charsPerLine))
  }

  const verticalGap = isHeading
    ? effectiveLinePx * 0.9
    : paragraphStyle === 'spaced'
      ? fontPx * 0.85
      : fontPx * 0.12

  return Math.ceil(totalLines * effectiveLinePx + verticalGap)
}

function splitLongParagraphBlock(
  blockHtml: string,
  maxLines: number,
  charsPerLine: number
): string[] {
  if (!/^<p\b/i.test(blockHtml)) return [blockHtml]
  const plain = stripTags(blockHtml)
  const maxChars = Math.max(80, Math.floor(maxLines * charsPerLine * 0.92))
  if (plain.length <= maxChars) return [blockHtml]

  const words = plain.split(/\s+/)
  const chunks: string[] = []
  let current = ''
  for (const word of words) {
    if (current.length + word.length + 1 > maxChars && current.length > 0) {
      chunks.push(`<p>${escapeHtml(current)}</p>`)
      current = word
    } else {
      current = current ? `${current} ${word}` : word
    }
  }
  if (current) chunks.push(`<p>${escapeHtml(current)}</p>`)
  return chunks.length > 0 ? chunks : [blockHtml]
}

export function paginateExportPreview(input: PaginatePreviewInput): PreviewPage[] {
  const {
    format,
    isManuscript,
    trimSpec,
    marginIn,
    gutterIn,
    fontFamily,
    fontSizePt,
    lineSpacing,
    paragraphStyle,
    sceneBreakStyle,
    includeCover,
    hasCoverImage,
    includeTitlePage,
    copyrightNotice,
    dedication,
    includeToc,
    includeEndMark,
    aboutAuthor,
    chapters,
  } = input

  const fontPx = (Math.max(8, Math.min(24, fontSizePt)) * PX_PER_IN) / 72
  const lineHeightPx = fontPx * Math.max(1, Math.min(3, lineSpacing))
  const isMono = /courier|mono/i.test(fontFamily)
  const charWidthFactor = isMono ? 0.6 : 0.49

  const pageWidthPx = trimSpec.widthIn * PX_PER_IN
  const pageHeightPx = trimSpec.heightIn * PX_PER_IN
  const usableWidthPx = Math.max(180, pageWidthPx - (marginIn * 2 + gutterIn) * PX_PER_IN)
  const headerFooterReservePx = 46
  const usableHeightPx = Math.max(180, pageHeightPx - marginIn * 2 * PX_PER_IN - headerFooterReservePx)
  const charsPerLine = Math.max(16, Math.floor(usableWidthPx / Math.max(4, fontPx * charWidthFactor)))

  const pages: PreviewPage[] = []

  // 1. Cover page (PDF only when cover image exists)
  if (format === 'pdf' && includeCover && hasCoverImage) {
    pages.push({
      pageNumber: 0,
      kind: 'cover',
      sectionLabel: 'Cover',
      showRunningHeader: false,
      showPageNumber: false,
    })
  }

  // 2. Title page
  if (includeTitlePage) {
    pages.push({
      pageNumber: 0,
      kind: 'title',
      sectionLabel: 'Title Page',
      showRunningHeader: false,
      showPageNumber: false,
    })
  }

  // 3. Copyright page
  if (copyrightNotice.trim()) {
    pages.push({
      pageNumber: 0,
      kind: 'copyright',
      sectionLabel: 'Copyright',
      showRunningHeader: false,
      showPageNumber: false,
    })
  }

  // 4. Dedication page
  if (dedication.trim()) {
    pages.push({
      pageNumber: 0,
      kind: 'dedication',
      sectionLabel: 'Dedication',
      showRunningHeader: false,
      showPageNumber: false,
    })
  }

  // 5. Table of Contents pages (chunked to fit printable page height)
  const tocPageIndices: number[] = []
  if (includeToc && chapters.length > 0) {
    const tocRowHeightPx = Math.max(24, Math.ceil(fontPx * 1.95))
    const tocHeadingHeightPx = Math.ceil(fontPx * 3.4)
    const firstPageRows = Math.max(1, Math.floor((usableHeightPx - tocHeadingHeightPx) / tocRowHeightPx))
    const nextPageRows = Math.max(1, Math.floor(usableHeightPx / tocRowHeightPx))

    let cursor = 0
    let tocIdx = 0
    while (cursor < chapters.length) {
      const cap = tocIdx === 0 ? firstPageRows : nextPageRows
      const slice = chapters.slice(cursor, cursor + cap)
      tocPageIndices.push(pages.length)
      pages.push({
        pageNumber: 0,
        kind: 'toc',
        sectionLabel: tocIdx === 0 ? 'Table of Contents' : `Table of Contents (${tocIdx + 1})`,
        showRunningHeader: false,
        showPageNumber: true,
        tocPageIndex: tocIdx,
        tocEntries: slice.map((c) => ({ id: c.id, title: c.title, startPage: 0 })),
      })
      cursor += cap
      tocIdx += 1
    }
  }

  // 6. Chapter pages (each chapter starts on a fresh page)
  const chapterStartPages = new Map<string, number>()
  const chapterOpeningDropPx = isManuscript
    ? Math.min(usableHeightPx * 0.28, fontPx * 6)
    : Math.min(usableHeightPx * 0.22, fontPx * 5.2)

  chapters.forEach((chapter, chapterIdx) => {
    const startPageIndex = pages.length
    chapterStartPages.set(chapter.id, startPageIndex + 1)

    const cleaned = cleanManuscriptHTML(chapter.content || '', chapter.title, sceneBreakStyle)
    const rawBlocks = splitHtmlIntoBlocks(cleaned)

    const chapterHeadingHeightPx = Math.ceil(
      chapterOpeningDropPx + (isManuscript ? fontPx * 2.4 : (fontPx + 6) * 2.2)
    )

    let currentBlocks: string[] = []
    let usedHeight = chapterHeadingHeightPx
    let isFirst = true

    const flushChapterPage = () => {
      pages.push({
        pageNumber: 0,
        kind: 'chapter',
        sectionLabel: chapter.title || `Chapter ${chapterIdx + 1}`,
        showRunningHeader: !isFirst,
        showPageNumber: true,
        isFirstChapterPage: isFirst,
        chapterHeading: isFirst ? chapter.title : undefined,
        blocks: currentBlocks,
      })
      currentBlocks = []
      usedHeight = 0
      isFirst = false
    }

    if (rawBlocks.length === 0) {
      flushChapterPage()
    } else {
      for (const rawBlock of rawBlocks) {
        const availableFullPageLines = Math.max(4, Math.floor(usableHeightPx / lineHeightPx))
        const subBlocks = splitLongParagraphBlock(rawBlock, availableFullPageLines, charsPerLine)

        for (const block of subBlocks) {
          const h = estimateBlockHeightPx(
            block,
            usableWidthPx,
            fontPx,
            lineHeightPx,
            charWidthFactor,
            paragraphStyle
          )
          if (usedHeight + h > usableHeightPx && (currentBlocks.length > 0 || isFirst)) {
            if (currentBlocks.length > 0) {
              flushChapterPage()
            }
          }
          currentBlocks.push(block)
          usedHeight += h
        }
      }
      if (currentBlocks.length > 0) {
        flushChapterPage()
      }
    }

    // Mark end-of-manuscript marker on last page of final chapter
    if (includeEndMark && chapterIdx === chapters.length - 1 && pages.length > 0) {
      pages[pages.length - 1].showEndMark = true
    }
  })

  // 7. About the Author back-matter page
  if (aboutAuthor.trim()) {
    pages.push({
      pageNumber: 0,
      kind: 'about-author',
      sectionLabel: 'About the Author',
      showRunningHeader: false,
      showPageNumber: true,
    })
  }

  // Fallback empty page if user deselected everything
  if (pages.length === 0) {
    pages.push({
      pageNumber: 1,
      kind: 'chapter',
      sectionLabel: 'Empty Preview',
      showRunningHeader: false,
      showPageNumber: false,
      blocks: ['<p>Select chapters or front matter options to preview your pages.</p>'],
    })
  }

  // Assign 1-based page numbers & backfill accurate chapter start pages into TOC
  pages.forEach((p, idx) => {
    p.pageNumber = idx + 1
  })
  for (const tocIdx of tocPageIndices) {
    const tocPage = pages[tocIdx]
    if (tocPage.tocEntries) {
      tocPage.tocEntries = tocPage.tocEntries.map((entry) => ({
        ...entry,
        startPage: chapterStartPages.get(entry.id) ?? 1,
      }))
    }
  }

  return pages
}
