import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  LineRuleType,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  convertInchesToTwip,
} from 'docx'
import { DomUtils, parseDocument } from 'htmlparser2'
import {
  buildRunningHeader,
  cleanManuscriptHTML,
  countWordsFromHtml,
  formatRoundedWordCount,
  getSceneBreakText,
  resolveTrimSizeSpec,
  type ExportBookOptions,
  type ParagraphIndentStyle,
  type SceneBreakStyle,
} from '../../shared/publishingExport'

type ParsedDoc = ReturnType<typeof parseDocument>
type DomNode = ParsedDoc['children'][number]

interface InlineMarks {
  bold?: boolean
  italics?: boolean
  underline?: boolean
  strike?: boolean
  code?: boolean
}

function isElementNode(node: DomNode) {
  return DomUtils.isTag(node)
}

function isTextNode(node: DomNode) {
  return DomUtils.isText(node)
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
}

function normalizeInlineText(text: string): string {
  return decodeHtmlEntities(text).replace(/\s+/g, ' ')
}

function parseAlignmentAttr(style?: string): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  if (!style) return undefined
  const match = style.match(/text-align\s*:\s*(left|center|right|justify)/i)
  if (!match) return undefined
  switch (match[1].toLowerCase()) {
    case 'center':
      return AlignmentType.CENTER
    case 'right':
      return AlignmentType.RIGHT
    case 'justify':
      return AlignmentType.BOTH
    default:
      return AlignmentType.LEFT
  }
}

function collectInlineRuns(nodes: DomNode[], marks: InlineMarks = {}): TextRun[] {
  const runs: TextRun[] = []
  for (const node of nodes) {
    if (isTextNode(node)) {
      const value = normalizeInlineText(node.data)
      if (!value) continue
      runs.push(
        new TextRun({
          text: value,
          bold: marks.bold,
          italics: marks.italics,
          underline: marks.underline ? {} : undefined,
          strike: marks.strike,
          font: marks.code ? 'Courier New' : undefined,
        })
      )
      continue
    }

    if (!isElementNode(node)) continue
    const tag = node.name.toLowerCase()
    if (tag === 'br') {
      runs.push(new TextRun({ break: 1 }))
      continue
    }

    const nextMarks: InlineMarks = { ...marks }
    if (tag === 'strong' || tag === 'b') nextMarks.bold = true
    if (tag === 'em' || tag === 'i') nextMarks.italics = true
    if (tag === 'u') nextMarks.underline = true
    if (tag === 's' || tag === 'del' || tag === 'strike') nextMarks.strike = true
    if (tag === 'code') nextMarks.code = true

    if (Array.isArray(node.children) && node.children.length > 0) {
      runs.push(...collectInlineRuns(node.children, nextMarks))
    }
  }
  return runs
}

function extractPlainText(nodes: DomNode[]): string {
  return nodes
    .map((node) => {
      if (isTextNode(node)) return normalizeInlineText(node.data)
      if (isElementNode(node) && Array.isArray(node.children)) {
        return node.name.toLowerCase() === 'br' ? '\n' : extractPlainText(node.children)
      }
      return ''
    })
    .join('')
    .trim()
}

function trimEdgeSpaces(runs: TextRun[]): TextRun[] {
  return runs
}

function convertHtmlToDocxParagraphs(
  cleanedHtml: string,
  options: {
    defaultAlignment: (typeof AlignmentType)[keyof typeof AlignmentType]
    paragraphStyle: ParagraphIndentStyle
    sceneBreakStyle: SceneBreakStyle
    lineTwips: number
    fontSizeHalfPts: number
  }
): Paragraph[] {
  const doc = parseDocument(cleanedHtml || '')
  const paragraphs: Paragraph[] = []
  let flushNextParagraph = true

  const makeBodyParagraph = (
    runs: TextRun[],
    alignment: (typeof AlignmentType)[keyof typeof AlignmentType]
  ): Paragraph => {
    const isFlush = flushNextParagraph || options.paragraphStyle === 'spaced'
    flushNextParagraph = false
    return new Paragraph({
      style: 'Normal',
      alignment,
      indent: isFlush ? { firstLine: 0 } : { firstLine: convertInchesToTwip(0.5) },
      spacing:
        options.paragraphStyle === 'spaced'
          ? { after: 160, line: options.lineTwips, lineRule: LineRuleType.AUTO }
          : { after: 0, line: options.lineTwips, lineRule: LineRuleType.AUTO },
      children: trimEdgeSpaces(runs),
    })
  }

  const processNode = (node: DomNode) => {
    if (isTextNode(node)) {
      const text = normalizeInlineText(node.data).trim()
      if (text) {
        paragraphs.push(makeBodyParagraph([new TextRun(text)], options.defaultAlignment))
      }
      return
    }

    if (!isElementNode(node)) return
    const tag = node.name.toLowerCase()
    const className = node.attribs?.class || ''
    const children = Array.isArray(node.children) ? node.children : []

    if (tag === 'hr' || className.includes('scene-break')) {
      const marker = getSceneBreakText(options.sceneBreakStyle)
      paragraphs.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          indent: { firstLine: 0 },
          spacing: { before: 240, after: 240, line: options.lineTwips, lineRule: LineRuleType.AUTO },
          children: marker ? [new TextRun(marker)] : [],
        })
      )
      flushNextParagraph = true
      return
    }

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      const text = extractPlainText(children)
      if (!text) return
      const heading =
        tag === 'h1' || tag === 'h2' ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3
      paragraphs.push(
        new Paragraph({
          heading,
          indent: { firstLine: 0 },
          keepNext: true,
          spacing: { before: 320, after: 160, line: options.lineTwips, lineRule: LineRuleType.AUTO },
          children: collectInlineRuns(children),
        })
      )
      flushNextParagraph = true
      return
    }

    if (tag === 'blockquote') {
      const blockRuns = collectInlineRuns(children, { italics: true })
      if (blockRuns.length > 0) {
        paragraphs.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            indent: { left: convertInchesToTwip(0.5), right: convertInchesToTwip(0.35), firstLine: 0 },
            spacing: { before: 160, after: 160, line: options.lineTwips, lineRule: LineRuleType.AUTO },
            children: blockRuns,
          })
        )
        flushNextParagraph = true
      }
      return
    }

    if (tag === 'ul' || tag === 'ol') {
      const ordered = tag === 'ol'
      let itemIndex = 1
      for (const child of children) {
        if (!isElementNode(child) || child.name.toLowerCase() !== 'li') continue
        const runs = collectInlineRuns(child.children || [])
        const prefix = ordered ? `${itemIndex}. ` : '• '
        itemIndex += 1
        paragraphs.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            indent: { left: convertInchesToTwip(0.5), hanging: convertInchesToTwip(0.25) },
            spacing: { after: 100, line: options.lineTwips, lineRule: LineRuleType.AUTO },
            children: [new TextRun(prefix), ...runs],
          })
        )
      }
      flushNextParagraph = true
      return
    }

    if (tag === 'div' || tag === 'section' || tag === 'article') {
      if (children.some((c) => isElementNode(c) && ['p', 'div', 'h1', 'h2', 'h3', 'blockquote', 'ul', 'ol'].includes(c.name.toLowerCase()))) {
        for (const child of children) processNode(child)
        return
      }
    }

    const runs = collectInlineRuns(children)
    if (runs.length === 0) return
    const explicitAlign = parseAlignmentAttr(node.attribs?.style)
    paragraphs.push(makeBodyParagraph(runs, explicitAlign ?? options.defaultAlignment))
  }

  for (const child of doc.children) {
    processNode(child)
  }

  if (paragraphs.length === 0) {
    paragraphs.push(
      new Paragraph({
        style: 'Normal',
        indent: { firstLine: 0 },
        children: [new TextRun({ text: '', size: options.fontSizeHalfPts })],
      })
    )
  }

  return paragraphs
}

export interface BuildDocxInput {
  title: string
  subtitle?: string
  authorName: string
  publisher?: string
  description?: string
  chapters: Array<{ title: string; content: string }>
  options: ExportBookOptions
}

export async function buildDocxBuffer(input: BuildDocxInput): Promise<Buffer> {
  const { title, subtitle, authorName, publisher, description, chapters, options } = input
  const isManuscript = options.preset === 'shunn_manuscript'
  const trimSpec = resolveTrimSizeSpec(
    options.trimSize,
    options.customWidthIn,
    options.customHeightIn,
    'letter'
  )
  const fontFamily = options.fontFamily || (isManuscript ? 'Times New Roman' : 'Georgia')
  const fontSizePt = Math.max(8, Math.min(24, Number(options.fontSize) || 12))
  const fontSizeHalfPts = Math.round(fontSizePt * 2)
  const lineSpacing = Math.max(1, Math.min(3, Number(options.lineSpacing) || (isManuscript ? 2 : 1.5)))
  const lineTwips = Math.round(lineSpacing * 240)
  const marginIn = Math.max(0.4, Math.min(2.5, Number(options.margin) || trimSpec.recommendedMarginIn))
  const gutterIn = Math.max(0, Math.min(1, Number(options.gutter ?? 0)))
  const paragraphStyle: ParagraphIndentStyle =
    options.paragraphStyle ?? (isManuscript ? 'indented' : 'spaced')
  const sceneBreakStyle: SceneBreakStyle =
    options.sceneBreakStyle ?? (isManuscript ? 'hash' : 'asterisks')
  const defaultAlignment =
    options.textAlign === 'justify' ? AlignmentType.BOTH : AlignmentType.LEFT
  const includeTitlePage = options.includeTitlePage !== false
  const includeToc = Boolean(options.includeToc)
  const includeEndMark = options.includeEndMark ?? isManuscript

  const totalWords = chapters.reduce(
    (sum, chapter) => sum + countWordsFromHtml(chapter.content || ''),
    0
  )

  const runningHeader = (
    options.runningHeaderText?.trim() ||
    buildRunningHeader(authorName, title, isManuscript)
  ).slice(0, 80)

  const children: Array<Paragraph | Table> = []
  let needsPageBreakForNextSection = false

  if (includeTitlePage) {
    if (isManuscript) {
      const contactLines = (options.contactInfo?.trim() || authorName)
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)

      const noBorder = {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      }

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            ...noBorder,
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 60, type: WidthType.PERCENTAGE },
                  borders: noBorder,
                  children: contactLines.map(
                    (line) =>
                      new Paragraph({
                        indent: { firstLine: 0 },
                        spacing: { after: 0, line: 240, lineRule: LineRuleType.AUTO },
                        children: [new TextRun(line)],
                      })
                  ),
                }),
                new TableCell({
                  width: { size: 40, type: WidthType.PERCENTAGE },
                  borders: noBorder,
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      indent: { firstLine: 0 },
                      spacing: { after: 0, line: 240, lineRule: LineRuleType.AUTO },
                      children: [new TextRun(formatRoundedWordCount(totalWords))],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      )

      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          indent: { firstLine: 0 },
          spacing: { before: convertInchesToTwip(2.6), after: 200, line: lineTwips, lineRule: LineRuleType.AUTO },
          children: [new TextRun({ text: title.toUpperCase(), bold: false })],
        })
      )
      if (subtitle?.trim()) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            indent: { firstLine: 0 },
            spacing: { after: 240, line: lineTwips, lineRule: LineRuleType.AUTO },
            children: [new TextRun({ text: subtitle.trim(), italics: true })],
          })
        )
      }
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          indent: { firstLine: 0 },
          spacing: { after: 200, line: lineTwips, lineRule: LineRuleType.AUTO },
          children: [new TextRun(`by ${authorName}`)],
        })
      )
    } else {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          indent: { firstLine: 0 },
          spacing: {
            before: convertInchesToTwip(2.2),
            after: 240,
            line: 280,
            lineRule: LineRuleType.AUTO,
          },
          children: [
            new TextRun({
              text: title,
              size: Math.min(72, Math.round(fontSizePt * 2 * 2.2)),
              bold: false,
            }),
          ],
        })
      )
      if (subtitle?.trim()) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            indent: { firstLine: 0 },
            spacing: { after: 320, line: 280, lineRule: LineRuleType.AUTO },
            children: [
              new TextRun({
                text: subtitle.trim(),
                size: Math.round(fontSizePt * 2 * 1.25),
                italics: true,
              }),
            ],
          })
        )
      }
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          indent: { firstLine: 0 },
          spacing: { before: 240, after: 480, line: 280, lineRule: LineRuleType.AUTO },
          children: [
            new TextRun({
              text: authorName,
              size: Math.round(fontSizePt * 2 * 1.35),
              italics: true,
            }),
          ],
        })
      )
      if (publisher?.trim()) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            indent: { firstLine: 0 },
            spacing: { before: convertInchesToTwip(1.5), after: 0 },
            children: [
              new TextRun({
                text: publisher.trim(),
                size: Math.max(18, fontSizeHalfPts - 2),
              }),
            ],
          })
        )
      }
    }
    needsPageBreakForNextSection = true
  }

  if (options.copyrightNotice?.trim()) {
    const lines = options.copyrightNotice
      .trim()
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    lines.forEach((line, idx) => {
      children.push(
        new Paragraph({
          pageBreakBefore: idx === 0 && needsPageBreakForNextSection,
          alignment: AlignmentType.LEFT,
          indent: { firstLine: 0 },
          spacing: {
            before: idx === 0 ? convertInchesToTwip(1.2) : 0,
            after: 120,
            line: 260,
            lineRule: LineRuleType.AUTO,
          },
          children: [new TextRun({ text: line, size: Math.max(18, fontSizeHalfPts - 2) })],
        })
      )
    })
    needsPageBreakForNextSection = true
  }

  if (options.dedication?.trim()) {
    children.push(
      new Paragraph({
        pageBreakBefore: needsPageBreakForNextSection,
        alignment: AlignmentType.CENTER,
        indent: { firstLine: 0 },
        spacing: {
          before: convertInchesToTwip(2.2),
          after: 240,
          line: lineTwips,
          lineRule: LineRuleType.AUTO,
        },
        children: [new TextRun({ text: options.dedication.trim(), italics: true })],
      })
    )
    needsPageBreakForNextSection = true
  }

  if (includeToc && chapters.length > 0) {
    children.push(
      new Paragraph({
        pageBreakBefore: needsPageBreakForNextSection,
        alignment: AlignmentType.CENTER,
        indent: { firstLine: 0 },
        keepNext: true,
        spacing: { before: 480, after: 360, line: lineTwips, lineRule: LineRuleType.AUTO },
        children: [
          new TextRun({
            text: 'TABLE OF CONTENTS',
            bold: !isManuscript,
            size: fontSizeHalfPts + (isManuscript ? 0 : 6),
          }),
        ],
      })
    )
    chapters.forEach((chapter, idx) => {
      children.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          indent: { firstLine: 0 },
          spacing: { after: 120, line: 280, lineRule: LineRuleType.AUTO },
          children: [new TextRun(`${idx + 1}.  ${chapter.title}`)],
        })
      )
    })
    needsPageBreakForNextSection = true
  }

  chapters.forEach((chapter, index) => {
    const cleaned = cleanManuscriptHTML(chapter.content || '', chapter.title, sceneBreakStyle)
    const shouldBreak = index > 0 || needsPageBreakForNextSection
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: shouldBreak,
        keepNext: true,
        alignment: AlignmentType.CENTER,
        indent: { firstLine: 0 },
        spacing: {
          before: isManuscript ? convertInchesToTwip(1.6) : convertInchesToTwip(1.0),
          after: 420,
          line: lineTwips,
          lineRule: LineRuleType.AUTO,
        },
        children: [new TextRun(isManuscript ? chapter.title.toUpperCase() : chapter.title)],
      })
    )
    needsPageBreakForNextSection = true
    children.push(
      ...convertHtmlToDocxParagraphs(cleaned, {
        defaultAlignment,
        paragraphStyle,
        sceneBreakStyle,
        lineTwips,
        fontSizeHalfPts,
      })
    )
  })

  if (includeEndMark) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        indent: { firstLine: 0 },
        spacing: { before: 480, after: 240, line: lineTwips, lineRule: LineRuleType.AUTO },
        children: [new TextRun('###')],
      })
    )
  }

  if (options.aboutAuthor?.trim()) {
    children.push(
      new Paragraph({
        pageBreakBefore: true,
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        indent: { firstLine: 0 },
        keepNext: true,
        spacing: { before: convertInchesToTwip(0.8), after: 320, line: lineTwips, lineRule: LineRuleType.AUTO },
        children: [new TextRun('About the Author')],
      })
    )
    for (const para of options.aboutAuthor.trim().split(/\r?\n\s*\r?\n/)) {
      const cleanPara = para.trim()
      if (!cleanPara) continue
      children.push(
        new Paragraph({
          style: 'Normal',
          alignment: defaultAlignment,
          indent: { firstLine: 0 },
          spacing: { after: 160, line: lineTwips, lineRule: LineRuleType.AUTO },
          children: [new TextRun(cleanPara)],
        })
      )
    }
  }

  const headerParagraph = new Paragraph({
    alignment: isManuscript ? AlignmentType.RIGHT : AlignmentType.CENTER,
    indent: { firstLine: 0 },
    children: isManuscript
      ? [
          new TextRun({ text: `${runningHeader} / `, font: fontFamily, size: fontSizeHalfPts }),
          new TextRun({ children: [PageNumber.CURRENT], font: fontFamily, size: fontSizeHalfPts }),
        ]
      : [
          new TextRun({
            text: runningHeader,
            font: fontFamily,
            size: Math.max(16, fontSizeHalfPts - 4),
            italics: true,
          }),
        ],
  })

  const footerParagraph = new Paragraph({
    alignment: AlignmentType.CENTER,
    indent: { firstLine: 0 },
    children: isManuscript
      ? []
      : [
          new TextRun({
            children: [PageNumber.CURRENT],
            font: fontFamily,
            size: Math.max(18, fontSizeHalfPts - 2),
          }),
        ],
  })

  const document = new Document({
    title,
    creator: authorName,
    description: description || subtitle || '',
    styles: {
      default: {
        document: {
          run: {
            font: fontFamily,
            size: fontSizeHalfPts,
          },
          paragraph: {
            spacing: { line: lineTwips, lineRule: LineRuleType.AUTO },
          },
        },
        heading1: {
          run: {
            font: fontFamily,
            size: isManuscript ? fontSizeHalfPts : fontSizeHalfPts + 8,
            bold: !isManuscript,
          },
          paragraph: {
            alignment: AlignmentType.CENTER,
            spacing: { before: 480, after: 360, line: lineTwips, lineRule: LineRuleType.AUTO },
          },
        },
        heading2: {
          run: {
            font: fontFamily,
            size: isManuscript ? fontSizeHalfPts : fontSizeHalfPts + 4,
            bold: true,
          },
          paragraph: {
            spacing: { before: 320, after: 160, line: lineTwips, lineRule: LineRuleType.AUTO },
          },
        },
        heading3: {
          run: {
            font: fontFamily,
            size: isManuscript ? fontSizeHalfPts : fontSizeHalfPts + 2,
            bold: true,
            italics: true,
          },
          paragraph: {
            spacing: { before: 240, after: 120, line: lineTwips, lineRule: LineRuleType.AUTO },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          titlePage: includeTitlePage,
          page: {
            size: {
              width: convertInchesToTwip(trimSpec.widthIn),
              height: convertInchesToTwip(trimSpec.heightIn),
            },
            margin: {
              top: convertInchesToTwip(marginIn),
              right: convertInchesToTwip(marginIn),
              bottom: convertInchesToTwip(marginIn),
              left: convertInchesToTwip(marginIn),
              gutter: convertInchesToTwip(gutterIn),
              header: convertInchesToTwip(0.5),
              footer: convertInchesToTwip(0.5),
            },
          },
        },
        headers: {
          first: new Header({ children: [] }),
          default: new Header({ children: [headerParagraph] }),
        },
        footers: {
          first: new Footer({ children: [] }),
          default: new Footer({ children: isManuscript ? [] : [footerParagraph] }),
        },
        children,
      },
    ],
  })

  return Packer.toBuffer(document)
}
