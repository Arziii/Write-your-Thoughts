import { IpcMain, dialog, BrowserWindow, session, shell } from 'electron'
import { join } from 'path'
import { writeFileSync } from 'fs'
import { mkdir, mkdtemp, open, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { dbGet, dbAll } from '../database/init'
import TurndownService from 'turndown'
import Epub from 'epub-gen-memory'
import {
  buildRunningHeader,
  cleanManuscriptHTML,
  countWordsFromHtml,
  escapeHtml,
  formatRoundedWordCount,
  getSceneBreakText,
  resolveTrimSizeSpec,
  sanitizeFileName,
  slugifyHeading,
  type ExportBookOptions,
  type ExportBookResult,
  type SceneBreakStyle,
} from '../../shared/publishingExport'
import { sanitizeCssFontFamily } from '../../shared/htmlSanitizer'
import { isSafeRemoteCoverUrl } from '../../shared/security'
import { buildDocxBuffer } from './exportDocx'

function getAllowedImageExtension(mime: string): string {
  const lower = mime.toLowerCase()
  if (lower.includes('png')) return 'png'
  if (lower.includes('webp')) return 'webp'
  if (lower.includes('gif')) return 'gif'
  return 'jpg'
}

function formatMultilineHtml(text: string): string {
  return text
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .map((block) => `<p class="front-para">${escapeHtml(block.trim()).replace(/\r?\n/g, '<br />')}</p>`)
    .join('\n')
}

export function registerExportHandlers(ipcMain: IpcMain): void {
  const destinations = new Map<number, { token: string; directory: string }>()
  const exportedPaths = new Map<number, Set<string>>()

  const rememberExportedPath = (sender: Electron.WebContents, filePath: string) => {
    const id = sender.id
    let set = exportedPaths.get(id)
    if (!set) {
      set = new Set<string>()
      exportedPaths.set(id, set)
      sender.once('destroyed', () => exportedPaths.delete(id))
    }
    set.add(filePath)
  }

  ipcMain.handle('export:openFile', async (event, filePath: string) => {
    const allowed = exportedPaths.get(event.sender.id)
    if (!allowed || !allowed.has(filePath)) {
      return { success: false, error: 'Only files exported in this session can be opened.' }
    }
    const err = await shell.openPath(filePath)
    return err ? { success: false, error: err } : { success: true }
  })

  ipcMain.handle('export:showInFolder', async (event, filePath: string) => {
    const allowed = exportedPaths.get(event.sender.id)
    if (!allowed || !allowed.has(filePath)) {
      return { success: false, error: 'Only files exported in this session can be revealed.' }
    }
    shell.showItemInFolder(filePath)
    return { success: true }
  })

  ipcMain.handle('export:audiobookFolder', async (event) => {
    const options = {
      title: 'Choose an audiobook export folder',
      properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[],
    }
    const window = BrowserWindow.fromWebContents(event.sender)
    const selection = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options))
    if (selection.canceled || !selection.filePaths[0] || event.sender.isDestroyed()) return null
    const destination = { token: randomUUID(), directory: selection.filePaths[0] }
    const senderId = event.sender.id
    if (!destinations.has(senderId)) event.sender.once('destroyed', () => destinations.delete(senderId))
    destinations.set(senderId, destination)
    return destination
  })

  ipcMain.handle('export:audiobookChapter', async (event, token: string, title: string, clips: ArrayBuffer[]) => {
    const destination = destinations.get(event.sender.id)
    if (!destination || token !== destination.token) throw new Error('Choose an audiobook export folder first.')
    // Every Kokoro clip uses the same 44-byte PCM header. Retain one header and append the sample data.
    const parts = clips.map((clip) => Buffer.from(clip))
    const first = parts[0]
    if (
      !first ||
      parts.some(
        (part) =>
          part.length <= 44 ||
          part.toString('ascii', 0, 4) !== 'RIFF' ||
          part.toString('ascii', 36, 40) !== 'data' ||
          !part.subarray(8, 40).equals(first.subarray(8, 40))
      )
    ) {
      throw new Error('Kokoro returned incompatible audio clips.')
    }
    const length = parts.reduce((sum, part) => sum + part.length - 44, 0)
    if (length > 0xffffffff - 36) throw new Error('This chapter is too large for a WAV file.')
    const header = Buffer.from(first.subarray(0, 44))
    header.writeUInt32LE(36 + length, 4)
    header.writeUInt32LE(length, 40)
    const name = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 110).replace(/[. ]+$/, '') || 'Chapter'
    for (let suffix = 1; ; suffix++) {
      const path = join(destination.directory, `${name}${suffix === 1 ? '' : ` (${suffix})`}.wav`)
      const file = await open(path, 'wx').catch((error) => {
        if (error.code !== 'EEXIST') throw error
        return null
      })
      if (!file) continue
      try {
        await file.writeFile(header)
        for (const part of parts) await file.writeFile(part.subarray(44))
      } catch (error) {
        await file.close()
        await unlink(path)
        throw error
      }
      await file.close()
      return path
    }
  })

  ipcMain.handle(
    'export:book',
    async (
      event,
      data: ExportBookOptions & { bookId: string }
    ): Promise<ExportBookResult> => {
      try {
        const book = dbGet('SELECT * FROM books WHERE id = ?', [data.bookId])
        if (!book) throw new Error('Book not found')

        const allChapters = dbAll(
          'SELECT * FROM chapters WHERE book_id = ? ORDER BY chapter_order ASC',
          [data.bookId]
        ) as Array<{ id: string; title: string; content: string }>

        const selectedSet =
          Array.isArray(data.chapterIds) && data.chapterIds.length > 0
            ? new Set(data.chapterIds)
            : null

        const chapters = selectedSet
          ? allChapters.filter((chap) => selectedSet.has(chap.id))
          : allChapters

        if (chapters.length === 0) {
          throw new Error('Select at least one chapter to export.')
        }

        const title = String(book.title || 'Untitled').trim() || 'Untitled'
        const subtitle = data.subtitle?.trim() || ''
        const authorName =
          data.authorName?.trim() || String(book.author_name || '').trim() || 'Unknown Author'
        const publisher = data.publisher?.trim() || authorName
        const language = data.language?.trim() || 'en'
        const sceneBreakStyle: SceneBreakStyle = data.sceneBreakStyle ?? 'asterisks'
        const includeTitlePage = data.includeTitlePage !== false
        const includeToc = data.includeToc ?? true
        const includeCover = data.includeCover !== false
        const includeEndMark = data.includeEndMark ?? data.preset === 'shunn_manuscript'
        const fontFamily = data.fontFamily || 'Georgia'
        const fontSize = Math.max(8, Math.min(24, Number(data.fontSize) || 12))
        const lineSpacing = Math.max(1, Math.min(3, Number(data.lineSpacing) || 1.5))
        const margin = Math.max(0.4, Math.min(2.5, Number(data.margin) || 1))
        const gutter = Math.max(0, Math.min(1, Number(data.gutter ?? 0)))

        const wordCount = chapters.reduce(
          (sum, chap) => sum + countWordsFromHtml(chap.content || ''),
          0
        )

        const ownerWindow = BrowserWindow.fromWebContents(event.sender)

        if (data.format === 'md' && data.markdownMode === 'folder') {
          const openOpts = {
            title: 'Choose destination folder for chapter Markdown files',
            properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[],
          }
          const folderSelection = await (ownerWindow
            ? dialog.showOpenDialog(ownerWindow, openOpts)
            : dialog.showOpenDialog(openOpts))

          if (folderSelection.canceled || !folderSelection.filePaths[0]) {
            return { success: false, canceled: true }
          }

          const outDir = join(folderSelection.filePaths[0], `${sanitizeFileName(title)}_markdown`)
          await mkdir(outDir, { recursive: true })

          const turndownService = createMarkdownConverter(sceneBreakStyle)
          if (data.includeFrontmatter !== false) {
            const frontParts: string[] = [
              '---',
              `title: "${title.replace(/"/g, '\\"')}"`,
              subtitle ? `subtitle: "${subtitle.replace(/"/g, '\\"')}"` : '',
              `author: "${authorName.replace(/"/g, '\\"')}"`,
              publisher ? `publisher: "${publisher.replace(/"/g, '\\"')}"` : '',
              `language: "${language}"`,
              `word_count: ${wordCount}`,
              '---',
              '',
              `# ${title}`,
              subtitle ? `*${subtitle}*` : '',
              `*by ${authorName}*`,
            ].filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
            if (data.copyrightNotice?.trim()) {
              frontParts.push('', '## Copyright', '', data.copyrightNotice.trim())
            }
            if (data.dedication?.trim()) {
              frontParts.push('', '## Dedication', '', `*${data.dedication.trim()}*`)
            }
            await writeFile(join(outDir, '00-front-matter.md'), frontParts.join('\n').trim() + '\n', 'utf8')
          }

          for (let i = 0; i < chapters.length; i++) {
            const chap = chapters[i]
            const cleaned = cleanManuscriptHTML(chap.content || '', chap.title, sceneBreakStyle)
            const body = turndownService.turndown(cleaned).trim()
            const prefix = String(i + 1).padStart(2, '0')
            const fileName = `${prefix}-${sanitizeFileName(chap.title, `chapter_${i + 1}`)}.md`
            await writeFile(join(outDir, fileName), `# ${chap.title}\n\n${body}\n`, 'utf8')
          }

          if (data.aboutAuthor?.trim()) {
            await writeFile(
              join(outDir, '99-about-author.md'),
              `# About the Author\n\n${data.aboutAuthor.trim()}\n`,
              'utf8'
            )
          }

          rememberExportedPath(event.sender, outDir)
          return {
            success: true,
            filePath: outDir,
            wordCount,
            chapterCount: chapters.length,
          }
        }

        const defaultBase = sanitizeFileName(title)
        const defaultPath = `${defaultBase}.${data.format}`
        let filters: { name: string; extensions: string[] }[] = []
        if (data.format === 'pdf') filters = [{ name: 'PDF Document', extensions: ['pdf'] }]
        if (data.format === 'docx') filters = [{ name: 'Word / Google Docs Document', extensions: ['docx'] }]
        if (data.format === 'epub') filters = [{ name: 'EPUB eBook', extensions: ['epub'] }]
        if (data.format === 'md') filters = [{ name: 'Markdown File', extensions: ['md'] }]

        const saveOpts = {
          title: `Export ${data.format.toUpperCase()}`,
          defaultPath,
          filters,
        }
        const { canceled, filePath } = await (ownerWindow
          ? dialog.showSaveDialog(ownerWindow, saveOpts)
          : dialog.showSaveDialog(saveOpts))

        if (canceled || !filePath) return { success: false, canceled: true }

        if (data.format === 'md') {
          const turndownService = createMarkdownConverter(sceneBreakStyle)
          const sections: string[] = []

          if (data.includeFrontmatter !== false) {
            const yaml = [
              '---',
              `title: "${title.replace(/"/g, '\\"')}"`,
              subtitle ? `subtitle: "${subtitle.replace(/"/g, '\\"')}"` : null,
              `author: "${authorName.replace(/"/g, '\\"')}"`,
              publisher ? `publisher: "${publisher.replace(/"/g, '\\"')}"` : null,
              `language: "${language}"`,
              `word_count: ${wordCount}`,
              '---',
            ].filter(Boolean)
            sections.push(yaml.join('\n'))
          }

          if (includeTitlePage) {
            const titleLines = [`# ${title}`]
            if (subtitle) titleLines.push(`*${subtitle}*`)
            titleLines.push(`by ${authorName}`)
            sections.push(titleLines.join('\n\n'))
          }

          if (data.copyrightNotice?.trim()) {
            sections.push(data.copyrightNotice.trim())
          }

          if (data.dedication?.trim()) {
            sections.push(`*${data.dedication.trim()}*`)
          }

          if (includeToc && chapters.length > 0) {
            const tocLines = chapters.map(
              (chap) => `- [${chap.title}](#${slugifyHeading(chap.title)})`
            )
            sections.push(`## Table of Contents\n\n${tocLines.join('\n')}`)
          }

          for (const chap of chapters) {
            const cleaned = cleanManuscriptHTML(chap.content || '', chap.title, sceneBreakStyle)
            const mdBody = turndownService.turndown(cleaned).trim()
            sections.push(`# ${chap.title}\n\n${mdBody}`)
          }

          if (includeEndMark) {
            sections.push('###')
          }

          if (data.aboutAuthor?.trim()) {
            sections.push(`## About the Author\n\n${data.aboutAuthor.trim()}`)
          }

          writeFileSync(filePath, sections.filter(Boolean).join('\n\n---\n\n') + '\n', 'utf-8')
        } else if (data.format === 'docx') {
          const buffer = await buildDocxBuffer({
            title,
            subtitle,
            authorName,
            publisher,
            description: (book.description as string) || '',
            chapters,
            options: data,
          })
          writeFileSync(filePath, buffer)
        } else if (data.format === 'epub') {
          const tempWorkDir = await mkdtemp(join(tmpdir(), 'wyt-epub-'))
          try {
            let coverOption: string | undefined
            const rawCover = includeCover ? String(book.cover_image || '').trim() : ''
            if (rawCover.startsWith('data:image/')) {
              const dataMatch = rawCover.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/)
              if (dataMatch) {
                const ext = getAllowedImageExtension(dataMatch[1])
                const coverFile = join(tempWorkDir, `cover.${ext}`)
                await writeFile(coverFile, Buffer.from(dataMatch[2], 'base64'))
                coverOption = pathToFileURL(coverFile).href
              }
            } else if (isSafeRemoteCoverUrl(rawCover)) {
              coverOption = rawCover
            }

            const epubChapters: Array<{
              title: string
              content: string
              excludeFromToc?: boolean
              beforeToc?: boolean
            }> = []

            if (includeTitlePage) {
              epubChapters.push({
                title: title,
                beforeToc: true,
                excludeFromToc: true,
                content: `
                  <div class="title-page">
                    <h1 class="book-title">${escapeHtml(title)}</h1>
                    ${subtitle ? `<p class="book-subtitle">${escapeHtml(subtitle)}</p>` : ''}
                    <p class="book-author">${escapeHtml(authorName)}</p>
                    ${publisher ? `<p class="book-publisher">${escapeHtml(publisher)}</p>` : ''}
                  </div>
                `,
              })
            }

            if (data.copyrightNotice?.trim()) {
              epubChapters.push({
                title: 'Copyright',
                beforeToc: true,
                excludeFromToc: true,
                content: `<div class="front-matter copyright">${formatMultilineHtml(data.copyrightNotice)}</div>`,
              })
            }

            if (data.dedication?.trim()) {
              epubChapters.push({
                title: 'Dedication',
                beforeToc: true,
                excludeFromToc: true,
                content: `<div class="front-matter dedication">${formatMultilineHtml(data.dedication)}</div>`,
              })
            }

            for (const chap of chapters) {
              epubChapters.push({
                title: chap.title,
                content: cleanManuscriptHTML(chap.content || '', chap.title, sceneBreakStyle),
              })
            }

            const includeEndMark = data.includeEndMark ?? (data.preset === 'shunn_manuscript')
            if (includeEndMark && epubChapters.length > 0) {
              const lastIdx = epubChapters.length - 1
              epubChapters[lastIdx] = {
                ...epubChapters[lastIdx],
                content: `${epubChapters[lastIdx].content}\n<p class="end-mark" style="text-align:center;margin-top:2em;text-indent:0;">###</p>`,
              }
            }

            if (data.aboutAuthor?.trim()) {
              epubChapters.push({
                title: 'About the Author',
                content: `<div class="back-matter">${formatMultilineHtml(data.aboutAuthor)}</div>`,
              })
            }

            const isIndented = (data.paragraphStyle ?? 'indented') === 'indented'
            const isJustified = data.textAlign === 'justify'

            // Reflowable e-reader CSS: keep base size at 1em so Kindle/Kobo/Apple Books reader font sliders work natively.
            const epubCss = `
              body { line-height: ${lineSpacing}; font-size: 1em; text-align: ${isJustified ? 'justify' : 'left'}; }
              p { ${isIndented ? 'text-indent: 1.4em; margin: 0;' : 'text-indent: 0; margin: 0 0 0.75em 0;'} }
              h1, h2, h3 { text-align: center; font-weight: normal; margin-top: 1.6em; margin-bottom: 1.2em; page-break-after: avoid; }
              h1 { font-size: 1.65em; letter-spacing: 0.04em; }
              h2 { font-size: 1.25em; }
              h3 { font-size: 1.1em; font-style: italic; }
              p:first-of-type, h1 + p, h2 + p, h3 + p, .scene-break + p { text-indent: 0; }
              .scene-break { text-align: center; margin: 1.6em 0; text-indent: 0; letter-spacing: 0.15em; }
              blockquote { margin: 1.2em 1.8em; font-style: italic; text-indent: 0; }
              .title-page { text-align: center; margin-top: 22vh; }
              .book-title { font-size: 2.2em; margin-bottom: 0.35em; letter-spacing: 0.03em; }
              .book-subtitle { font-size: 1.15em; font-style: italic; margin-bottom: 1.5em; text-indent: 0; }
              .book-author { font-size: 1.2em; margin-top: 1.5em; text-indent: 0; }
              .book-publisher { font-size: 0.9em; margin-top: 4em; opacity: 0.75; text-indent: 0; }
              .front-matter.dedication { margin-top: 25vh; text-align: center; font-style: italic; }
              .front-matter.copyright p, .front-para { text-indent: 0; margin: 0 0 0.75em 0; }
            `

            const buffer = await Epub(
              {
                title,
                author: authorName,
                publisher,
                description: (book.description as string) || subtitle || '',
                lang: language,
                cover: coverOption,
                tocTitle: 'Table of Contents',
                tocInTOC: includeToc,
                numberChaptersInTOC: false,
                prependChapterTitles: true,
                version: 3,
                ignoreFailedDownloads: true,
                css: epubCss,
              },
              epubChapters
            )
            writeFileSync(filePath, buffer)
          } finally {
            await rm(tempWorkDir, { recursive: true, force: true }).catch(() => {})
          }
        } else if (data.format === 'pdf') {
          await exportPDF({
            title,
            subtitle,
            authorName,
            publisher,
            coverImage: includeCover ? String(book.cover_image || '') : '',
            chapters,
            filePath,
            options: {
              ...data,
              fontFamily,
              fontSize,
              lineSpacing,
              margin,
              gutter,
              sceneBreakStyle,
              includeTitlePage,
              includeToc,
              includeEndMark,
            },
          })
        }

        rememberExportedPath(event.sender, filePath)
        return {
          success: true,
          filePath,
          wordCount,
          chapterCount: chapters.length,
        }
      } catch (err: any) {
        console.error('[Export Error]', err)
        return { success: false, error: err?.message || 'Export failed' }
      }
    }
  )
}

function createMarkdownConverter(sceneBreakStyle: SceneBreakStyle): TurndownService {
  const turndownService = new TurndownService({
    headingStyle: 'atx',
    hr: getSceneBreakText(sceneBreakStyle) || '---',
    bulletListMarker: '-',
  })
  turndownService.addRule('sceneBreak', {
    filter: (node) => {
      const el = node as unknown as {
        nodeName?: string
        getAttribute?: (name: string) => string | null
      }
      return (
        el.nodeName === 'DIV' &&
        (el.getAttribute?.('class')?.includes('scene-break') ?? false)
      )
    },
    replacement: () => {
      const marker = getSceneBreakText(sceneBreakStyle)
      return `\n\n${marker || '---'}\n\n`
    },
  })
  return turndownService
}

async function exportPDF(input: {
  title: string
  subtitle: string
  authorName: string
  publisher: string
  coverImage: string
  chapters: Array<{ id: string; title: string; content: string }>
  filePath: string
  options: ExportBookOptions
}): Promise<void> {
  const { title, subtitle, authorName, publisher, coverImage, chapters, filePath, options } = input
  const isManuscript = options.preset === 'shunn_manuscript'
  const trimSpec = resolveTrimSizeSpec(
    options.trimSize,
    options.customWidthIn,
    options.customHeightIn,
    '6x9'
  )
  const fontFamily = sanitizeCssFontFamily(options.fontFamily || (isManuscript ? 'Times New Roman' : 'Garamond'))
  const fontSize = Math.max(8, Math.min(24, Number(options.fontSize) || 11))
  const lineSpacing = Math.max(1, Math.min(3, Number(options.lineSpacing) || 1.4))
  const margin = Math.max(0.4, Math.min(2.5, Number(options.margin) || trimSpec.recommendedMarginIn))
  const gutter = Math.max(0, Math.min(1, Number(options.gutter ?? trimSpec.recommendedGutterIn)))
  const paragraphStyle = options.paragraphStyle ?? 'indented'
  const sceneBreakStyle = options.sceneBreakStyle ?? 'ornament'
  const textAlign = options.textAlign === 'justify' ? 'justify' : 'left'
  const includeTitlePage = options.includeTitlePage !== false
  const includeToc = Boolean(options.includeToc)
  const includeEndMark = options.includeEndMark ?? isManuscript

  const totalWords = chapters.reduce((sum, c) => sum + countWordsFromHtml(c.content || ''), 0)
  const runningHeader = escapeHtml(
    options.runningHeaderText?.trim() || buildRunningHeader(authorName, title, isManuscript)
  )

  const tempDir = await mkdtemp(join(tmpdir(), 'wyt-pdf-'))
  const htmlPath = join(tempDir, 'manuscript.html')
  let win: BrowserWindow | null = null

  try {
    const css = `
      @page {
        size: ${trimSpec.widthIn}in ${trimSpec.heightIn}in;
        margin: ${margin}in ${margin}in ${margin}in ${margin + gutter}in;
      }
      @page :left {
        margin: ${margin}in ${margin + gutter}in ${margin}in ${margin}in;
      }
      @page :right {
        margin: ${margin}in ${margin}in ${margin}in ${margin + gutter}in;
      }
      @page :first {
        margin: ${margin}in ${margin}in ${margin}in ${margin}in;
      }
      * {
        box-sizing: border-box;
      }
      body {
        font-family: "${escapeHtml(fontFamily)}", Georgia, serif;
        font-size: ${fontSize}pt;
        line-height: ${lineSpacing};
        color: #111111;
        background: #ffffff;
        margin: 0;
        padding: 0;
        widows: 2;
        orphans: 2;
      }
      p {
        text-align: ${textAlign};
        ${paragraphStyle === 'indented' ? 'margin: 0; text-indent: 0.35in;' : 'margin: 0 0 0.7em 0; text-indent: 0;'}
      }
      .chapter-body > p:first-of-type,
      .chapter-heading + p,
      h2 + p,
      h3 + p,
      .scene-break + p {
        text-indent: 0;
      }
      .scene-break {
        text-align: center;
        margin: 1.5em 0;
        text-indent: 0;
        letter-spacing: 0.16em;
        page-break-inside: avoid;
      }
      blockquote {
        margin: 1.2em 1.6em;
        font-style: italic;
        text-indent: 0;
      }
      ul, ol {
        margin: 0.8em 0;
        padding-left: 1.8em;
      }
      li {
        margin-bottom: 0.35em;
      }
      h1.chapter-heading {
        font-family: "${escapeHtml(fontFamily)}", Georgia, serif;
        font-size: ${isManuscript ? fontSize : fontSize + 6}pt;
        font-weight: ${isManuscript ? 'normal' : 'bold'};
        text-align: center;
        text-transform: ${isManuscript ? 'uppercase' : 'none'};
        letter-spacing: ${isManuscript ? '0.06em' : '0.02em'};
        margin: 0 0 2em 0;
        padding-top: ${isManuscript ? '1.4in' : '1.1in'};
        page-break-before: always;
        break-before: page;
        page-break-after: avoid;
        break-after: avoid;
      }
      .chapter-container.no-break-before h1.chapter-heading {
        page-break-before: auto;
        break-before: auto;
      }
      .chapter-body h2,
      .chapter-body h3 {
        font-family: "${escapeHtml(fontFamily)}", Georgia, serif;
        text-align: left;
        margin: 1.4em 0 0.6em 0;
        page-break-after: avoid;
        break-after: avoid;
      }
      .chapter-body h2 {
        font-size: ${fontSize + 3}pt;
        font-weight: bold;
      }
      .chapter-body h3 {
        font-size: ${fontSize + 1}pt;
        font-weight: bold;
        font-style: italic;
      }
      img {
        max-width: 100%;
        height: auto;
        display: block;
        margin: 1em auto;
      }
      a {
        color: #111111;
        text-decoration: none;
      }
      @page cover {
        size: ${trimSpec.widthIn}in ${trimSpec.heightIn}in;
        margin: 0;
      }
      .cover-page {
        page: cover;
        width: ${trimSpec.widthIn}in;
        height: ${trimSpec.heightIn}in;
        margin: 0;
        padding: 0;
        overflow: hidden;
        page-break-after: always;
        break-after: page;
      }
      .cover-page img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
        margin: 0;
      }
      .title-page {
        min-height: ${Math.max(4, trimSpec.heightIn - margin * 2 - 0.1)}in;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        page-break-after: always;
        break-after: page;
      }
      .shunn-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        font-size: ${fontSize}pt;
        line-height: 1.35;
      }
      .shunn-top p, .front-para {
        text-indent: 0;
        margin: 0;
      }
      .title-center {
        margin: auto 0;
        text-align: center;
      }
      .book-title {
        font-size: ${isManuscript ? fontSize : Math.min(36, fontSize + 18)}pt;
        font-weight: normal;
        text-transform: ${isManuscript ? 'uppercase' : 'none'};
        margin-bottom: 0.45em;
        line-height: 1.2;
      }
      .book-subtitle {
        font-size: ${isManuscript ? fontSize : fontSize + 3}pt;
        font-style: italic;
        margin-bottom: 1.2em;
      }
      .author-name {
        font-size: ${isManuscript ? fontSize : fontSize + 3}pt;
        font-style: ${isManuscript ? 'normal' : 'italic'};
      }
      .publisher-imprint {
        text-align: center;
        font-size: ${Math.max(8, fontSize - 2)}pt;
        letter-spacing: 0.05em;
        color: #444444;
      }
      .front-page {
        page-break-after: always;
        break-after: page;
      }
      .front-page.copyright {
        padding-top: 2.2in;
        font-size: ${Math.max(8.5, fontSize - 1.5)}pt;
      }
      .front-page.copyright .front-para {
        margin-bottom: 0.65em;
      }
      .front-page.dedication {
        padding-top: 2.4in;
        text-align: center;
        font-style: italic;
      }
      .front-page.dedication .front-para {
        text-align: center;
        margin-bottom: 0.65em;
      }
      .toc-heading {
        font-size: ${fontSize + 4}pt;
        text-align: center;
        margin: 0.6in 0 1.5em 0;
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }
      .toc-item {
        text-indent: 0;
        display: flex;
        justify-content: space-between;
        gap: 0.5em;
        margin-bottom: 0.45em;
        border-bottom: 1px dotted #cccccc;
        padding-bottom: 0.15em;
      }
      .end-mark {
        text-align: center;
        text-indent: 0;
        margin-top: 2.4em;
      }
      .about-author {
        page-break-before: always;
        break-before: page;
        padding-top: 1in;
      }
      .about-author h2 {
        text-align: center;
        font-size: ${fontSize + 4}pt;
        margin-bottom: 1.2em;
      }
      .about-author .front-para {
        margin-bottom: 0.7em;
      }
    `

    const parts: string[] = []
    let hasPrecedingSection = false

    if (
      coverImage &&
      (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(coverImage) || isSafeRemoteCoverUrl(coverImage))
    ) {
      parts.push(`<div class="cover-page"><img src="${escapeHtml(coverImage)}" alt="${escapeHtml(title)}" /></div>`)
      hasPrecedingSection = true
    }

    if (includeTitlePage) {
      const topRow = isManuscript
        ? `<div class="shunn-top">
            <div>${escapeHtml(options.contactInfo?.trim() || authorName).replace(/\r?\n/g, '<br />')}</div>
            <div>${escapeHtml(formatRoundedWordCount(totalWords))}</div>
          </div>`
        : '<div></div>'
      const imprintRow = !isManuscript && publisher
        ? `<div class="publisher-imprint">${escapeHtml(publisher)}</div>`
        : '<div></div>'

      parts.push(`
        <div class="title-page">
          ${topRow}
          <div class="title-center">
            <div class="book-title">${escapeHtml(title)}</div>
            ${subtitle ? `<div class="book-subtitle">${escapeHtml(subtitle)}</div>` : ''}
            <div class="author-name">${isManuscript ? `by ${escapeHtml(authorName)}` : escapeHtml(authorName)}</div>
          </div>
          ${imprintRow}
        </div>
      `)
      hasPrecedingSection = true
    }

    if (options.copyrightNotice?.trim()) {
      parts.push(`<div class="front-page copyright">${formatMultilineHtml(options.copyrightNotice)}</div>`)
      hasPrecedingSection = true
    }

    if (options.dedication?.trim()) {
      parts.push(`<div class="front-page dedication">${formatMultilineHtml(options.dedication)}</div>`)
      hasPrecedingSection = true
    }

    if (includeToc) {
      const tocLinks = chapters
        .map(
          (chap, idx) =>
            `<p class="toc-item"><a href="#chapter-${idx}"><span>${escapeHtml(chap.title)}</span></a><span>${idx + 1}</span></p>`
        )
        .join('\n')
      parts.push(`<div class="front-page"><div class="toc-heading">Table of Contents</div>${tocLinks}</div>`)
      hasPrecedingSection = true
    }

    chapters.forEach((chap, idx) => {
      const cleanedContent = cleanManuscriptHTML(chap.content || '', chap.title, sceneBreakStyle)
      const containerClass =
        idx === 0 && !hasPrecedingSection ? 'chapter-container no-break-before' : 'chapter-container'
      parts.push(`
        <div class="${containerClass}">
          <h1 id="chapter-${idx}" class="chapter-heading">${escapeHtml(chap.title)}</h1>
          <div class="chapter-body">${cleanedContent}</div>
        </div>
      `)
    })

    if (includeEndMark) {
      parts.push(`<p class="end-mark">###</p>`)
    }

    if (options.aboutAuthor?.trim()) {
      parts.push(`<div class="about-author"><h2>About the Author</h2>${formatMultilineHtml(options.aboutAuthor)}</div>`)
    }

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https:; font-src data: file:;" />
  <title>${escapeHtml(title)}</title>
  <style>${css}</style>
</head>
<body>
  ${parts.join('\n')}
</body>
</html>`

    await writeFile(htmlPath, html, 'utf8')

    const allowedRemoteCoverUrl =
      coverImage && isSafeRemoteCoverUrl(coverImage) ? coverImage : null
    const pdfSession = session.fromPartition(`pdf-export-${randomUUID()}`, { cache: false })
    pdfSession.webRequest.onBeforeRequest((details, callback) => {
      const allowed =
        details.url === pathToFileURL(htmlPath).href ||
        details.url.startsWith('data:image/') ||
        (allowedRemoteCoverUrl !== null && details.url === allowedRemoteCoverUrl)
      callback({ cancel: !allowed })
    })

    try {
      win = new BrowserWindow({
        show: false,
        webPreferences: {
          session: pdfSession,
          sandbox: true,
          nodeIntegration: false,
          contextIsolation: true,
          javascript: false,
        },
      })

      await win.loadURL(pathToFileURL(htmlPath).href)

      const headerTemplate = isManuscript
        ? `<div style="font-family: '${escapeHtml(fontFamily)}', serif; font-size: ${Math.max(8, fontSize - 1)}pt; color: #222222; width: 100%; text-align: right; padding-right: ${margin}in;">${runningHeader} / <span class="pageNumber"></span></div>`
        : `<div style="font-family: '${escapeHtml(fontFamily)}', Georgia, serif; font-size: 8.5pt; color: #555555; width: 100%; text-align: center; font-style: italic;">${runningHeader}</div>`

      const footerTemplate = isManuscript
        ? '<div></div>'
        : `<div style="font-family: '${escapeHtml(fontFamily)}', Georgia, serif; font-size: 9pt; color: #333333; width: 100%; text-align: center;"><span class="pageNumber"></span></div>`

      const pdfBuffer = await win.webContents.printToPDF({
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate,
        footerTemplate,
        pageSize: {
          width: trimSpec.widthIn,
          height: trimSpec.heightIn,
        },
        preferCSSPageSize: true,
      })

      writeFileSync(filePath, pdfBuffer)
    } finally {
      pdfSession.webRequest.onBeforeRequest(null)
    }
  } finally {
    if (win && !win.isDestroyed()) {
      win.close()
    }
    await rm(tempDir, { recursive: true, force: true }).catch(() => {})
  }
}
