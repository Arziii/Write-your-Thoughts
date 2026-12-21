import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileDown,
  FileText,
  FolderOpen,
  Headphones,
  Loader2,
  Minus,
  Plus,
  SlidersHorizontal,
} from 'lucide-react'
import Modal from '../ui/Modal'
import AudiobookExport from './AudiobookExport'
import { paginateExportPreview, type PreviewPage } from './exportPaginator'
import { useUserStore } from '../../stores/userStore'
import { useToastStore } from '../../stores/toastStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { flushEditorSaves } from '../../hooks/useEditorSave'
import type { Book, Chapter } from '../../types'
import { cn } from '../../utils'
import { sanitizeRichHtml } from '../../../../shared/htmlSanitizer'
import {
  BOOK_TRIM_IDS,
  DOCUMENT_TRIM_IDS,
  PUBLISHER_FONTS,
  PUBLISHING_PRESETS,
  TRIM_SIZES,
  buildRunningHeader,
  clampCustomDimensionIn,
  cleanManuscriptHTML,
  countWordsFromHtml,
  formatRoundedWordCount,
  getSceneBreakText,
  isPublishingStandardFont,
  resolveTrimSizeSpec,
  sanitizeFileName,
  slugifyHeading,
  type ExportBookOptions,
  type ExportFormat,
  type ExportPresetId,
  type ExportTextAlign,
  type MarkdownExportMode,
  type ParagraphIndentStyle,
  type SceneBreakStyle,
  type TrimSizeId,
} from '../../../../shared/publishingExport'

interface ExportModalProps {
  book: Book
  isOpen: boolean
  onClose: () => void
}

type LeftTab = 'layout' | 'metadata' | 'chapters'

interface StoredBookExportPrefs {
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
}

function prefsStorageKey(bookId: string): string {
  return `wyt_export_prefs_${bookId}`
}

function loadExportPrefs(bookId: string): StoredBookExportPrefs {
  try {
    const raw = localStorage.getItem(prefsStorageKey(bookId))
    if (!raw) return {}
    return JSON.parse(raw) as StoredBookExportPrefs
  } catch {
    return {}
  }
}

function saveExportPrefs(bookId: string, prefs: StoredBookExportPrefs): void {
  try {
    localStorage.setItem(prefsStorageKey(bookId), JSON.stringify(prefs))
  } catch {
    // Ignore quota or storage restrictions.
  }
}

export default function ExportModal({ book, isOpen, onClose }: ExportModalProps) {
  if (!isOpen || !book) return null
  return <ExportModalContent book={book} isOpen={isOpen} onClose={onClose} />
}

function ExportModalContent({ book, isOpen, onClose }: ExportModalProps & { book: Book }) {
  const localUser = useUserStore((state) => state.localUser)
  const addToast = useToastStore((state) => state.addToast)
  const drafts = useWorkspaceStore((state) => state.drafts)

  const defaultAuthor =
    book.author_name?.trim() ||
    localUser?.display_name?.trim() ||
    localUser?.username?.trim() ||
    'Unknown Author'

  const [leftTab, setLeftTab] = useState<LeftTab>('layout')
  const [preset, setPreset] = useState<ExportPresetId>('docs_editing')
  const [format, setFormat] = useState<ExportFormat>(PUBLISHING_PRESETS.docs_editing.format)
  const [trimSize, setTrimSize] = useState<TrimSizeId>(PUBLISHING_PRESETS.docs_editing.trimSize)
  const [customWidthIn, setCustomWidthIn] = useState<number>(6)
  const [customHeightIn, setCustomHeightIn] = useState<number>(9)
  const [customUnit, setCustomUnit] = useState<'in' | 'mm'>('in')
  const [previewZoom, setPreviewZoom] = useState<number>(0.68)
  const [currentPreviewPage, setCurrentPreviewPage] = useState<number>(1)
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({})
  const [fontFamily, setFontFamily] = useState<string>(PUBLISHING_PRESETS.docs_editing.fontFamily)
  const [fontSize, setFontSize] = useState<number>(PUBLISHING_PRESETS.docs_editing.fontSize)
  const [lineSpacing, setLineSpacing] = useState<number>(PUBLISHING_PRESETS.docs_editing.lineSpacing)
  const [margin, setMargin] = useState<number>(PUBLISHING_PRESETS.docs_editing.margin)
  const [gutter, setGutter] = useState<number>(PUBLISHING_PRESETS.docs_editing.gutter)
  const [textAlign, setTextAlign] = useState<ExportTextAlign>(PUBLISHING_PRESETS.docs_editing.textAlign)
  const [paragraphStyle, setParagraphStyle] = useState<ParagraphIndentStyle>(
    PUBLISHING_PRESETS.docs_editing.paragraphStyle
  )
  const [sceneBreakStyle, setSceneBreakStyle] = useState<SceneBreakStyle>(
    PUBLISHING_PRESETS.docs_editing.sceneBreakStyle
  )
  const [includeTitlePage, setIncludeTitlePage] = useState<boolean>(
    PUBLISHING_PRESETS.docs_editing.includeTitlePage
  )
  const [includeToc, setIncludeToc] = useState<boolean>(PUBLISHING_PRESETS.docs_editing.includeToc)
  const [includeCover, setIncludeCover] = useState<boolean>(
    PUBLISHING_PRESETS.docs_editing.includeCover
  )
  const [includeEndMark, setIncludeEndMark] = useState<boolean>(
    PUBLISHING_PRESETS.docs_editing.includeEndMark
  )
  const [markdownMode, setMarkdownMode] = useState<MarkdownExportMode>(
    PUBLISHING_PRESETS.docs_editing.markdownMode
  )
  const [includeFrontmatter, setIncludeFrontmatter] = useState<boolean>(
    PUBLISHING_PRESETS.docs_editing.includeFrontmatter
  )

  const [authorName, setAuthorName] = useState<string>(defaultAuthor)
  const [subtitle, setSubtitle] = useState<string>('')
  const [publisher, setPublisher] = useState<string>('')
  const [language, setLanguage] = useState<string>('en')
  const [copyrightNotice, setCopyrightNotice] = useState<string>('')
  const [dedication, setDedication] = useState<string>('')
  const [aboutAuthor, setAboutAuthor] = useState<string>('')
  const [contactInfo, setContactInfo] = useState<string>('')
  const [runningHeaderText, setRunningHeaderText] = useState<string>('')

  const [audiobook, setAudiobook] = useState(false)
  const [audiobookBusy, setAudiobookBusy] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([])
  const [lastExported, setLastExported] = useState<{
    filePath: string
    format: ExportFormat
    wordCount: number
    chapterCount: number
  } | null>(null)

  const applyPreset = (id: ExportPresetId) => {
    const spec = PUBLISHING_PRESETS[id]
    setPreset(id)
    setFormat(spec.format)
    setTrimSize(spec.trimSize)
    setFontFamily(spec.fontFamily)
    setFontSize(spec.fontSize)
    setLineSpacing(spec.lineSpacing)
    setMargin(spec.margin)
    setGutter(spec.gutter)
    setTextAlign(spec.textAlign)
    setParagraphStyle(spec.paragraphStyle)
    setSceneBreakStyle(spec.sceneBreakStyle)
    setIncludeTitlePage(spec.includeTitlePage)
    setIncludeToc(spec.includeToc)
    setIncludeCover(spec.includeCover)
    setIncludeEndMark(spec.includeEndMark)
    setMarkdownMode(spec.markdownMode)
    setIncludeFrontmatter(spec.includeFrontmatter)
  }

  useEffect(() => {
    if (!isOpen || !book) return
    setAudiobook(false)
    setLastExported(null)

    const saved = loadExportPrefs(book.id)
    if (saved.preset && PUBLISHING_PRESETS[saved.preset]) {
      applyPreset(saved.preset)
    } else {
      applyPreset('docs_editing')
    }
    setAuthorName(saved.authorName?.trim() || defaultAuthor)
    setSubtitle(saved.subtitle || '')
    setPublisher(saved.publisher || '')
    setLanguage(saved.language || 'en')
    setCopyrightNotice(saved.copyrightNotice || '')
    setDedication(saved.dedication || '')
    setAboutAuthor(saved.aboutAuthor || '')
    setContactInfo(saved.contactInfo || '')
    setRunningHeaderText(saved.runningHeaderText || '')

    let active = true
    ;(async () => {
      try {
        await flushEditorSaves()
      } catch {
        // Proceed with SQLite + live drafts overlay if flush encounters a transient error
      }
      if (!active) return
      const chaps: any = await window.api.chapters.getByBook(book.id)
      if (!active) return
      const list = Array.isArray(chaps) ? chaps : []
      setChapters(list)
      setSelectedChapterIds(list.map((c: any) => c.id))
    })()
    return () => {
      active = false
    }
  }, [isOpen, book.id, defaultAuthor])

  useEffect(() => {
    if (!isOpen || !book) return
    saveExportPrefs(book.id, {
      preset,
      authorName,
      subtitle,
      publisher,
      language,
      copyrightNotice,
      dedication,
      aboutAuthor,
      contactInfo,
      runningHeaderText,
    })
  }, [
    isOpen,
    book.id,
    preset,
    authorName,
    subtitle,
    publisher,
    language,
    copyrightNotice,
    dedication,
    aboutAuthor,
    contactInfo,
    runningHeaderText,
  ])

  const effectiveChapters = useMemo(
    () =>
      chapters.map((chap) => {
        const draft = drafts[chap.id]
        const draftContent = typeof draft === 'string' ? draft : draft?.content
        if (typeof draftContent === 'string') {
          return { ...chap, content: draftContent }
        }
        return chap
      }),
    [chapters, drafts]
  )

  const selectedSet = useMemo(() => new Set(selectedChapterIds), [selectedChapterIds])
  const activeChapters = useMemo(
    () => effectiveChapters.filter((chap) => selectedSet.has(chap.id)),
    [effectiveChapters, selectedSet]
  )

  const chapterWordCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const chap of chapters) {
      map.set(chap.id, countWordsFromHtml(chap.content || ''))
    }
    return map
  }, [chapters])

  const totalSelectedWords = useMemo(
    () => activeChapters.reduce((sum, chap) => sum + (chapterWordCounts.get(chap.id) ?? 0), 0),
    [activeChapters, chapterWordCounts]
  )

  const effectiveAuthor = authorName.trim() || defaultAuthor
  const isManuscript = preset === 'shunn_manuscript'
  const activeTrimSpec = useMemo(
    () =>
      resolveTrimSizeSpec(
        trimSize,
        customWidthIn,
        customHeightIn,
        format === 'pdf' ? '6x9' : 'letter'
      ),
    [trimSize, customWidthIn, customHeightIn, format]
  )
  const previewRunningHeader =
    runningHeaderText.trim() || buildRunningHeader(effectiveAuthor, book.title, isManuscript)

  const isPagedFormat = format === 'pdf' || format === 'docx'
  const previewPages: PreviewPage[] = useMemo(() => {
    if (!isPagedFormat) return []
    return paginateExportPreview({
      format,
      isManuscript,
      trimSpec: activeTrimSpec,
      marginIn: margin,
      gutterIn: gutter,
      fontFamily,
      fontSizePt: fontSize,
      lineSpacing,
      paragraphStyle,
      sceneBreakStyle,
      includeCover,
      hasCoverImage: Boolean(book.cover_image),
      includeTitlePage,
      copyrightNotice,
      dedication,
      includeToc,
      includeEndMark,
      aboutAuthor,
      chapters: activeChapters.map((c) => ({
        id: c.id,
        title: c.title,
        content: c.content || '',
      })),
    })
  }, [
    isPagedFormat,
    format,
    isManuscript,
    activeTrimSpec,
    margin,
    gutter,
    fontFamily,
    fontSize,
    lineSpacing,
    paragraphStyle,
    sceneBreakStyle,
    includeCover,
    book.cover_image,
    includeTitlePage,
    copyrightNotice,
    dedication,
    includeToc,
    includeEndMark,
    aboutAuthor,
    activeChapters,
  ])

  useEffect(() => {
    if (previewPages.length > 0 && currentPreviewPage > previewPages.length) {
      setCurrentPreviewPage(previewPages.length)
    }
  }, [previewPages.length, currentPreviewPage])

  const jumpToPreviewPage = (pageNum: number) => {
    const clamped = Math.max(1, Math.min(previewPages.length || 1, pageNum))
    setCurrentPreviewPage(clamped)
    const el = pageRefs.current[clamped]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const handleTrimChange = (nextTrim: TrimSizeId) => {
    setTrimSize(nextTrim)
    const spec = TRIM_SIZES[nextTrim]
    if (spec) {
      setMargin(spec.recommendedMarginIn)
      setGutter(spec.recommendedGutterIn)
    }
  }

  const toggleChapter = (id: string) => {
    setSelectedChapterIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleExport = async () => {
    if (activeChapters.length === 0) {
      addToast('Select at least one chapter to export.', 'error')
      return
    }
    setIsExporting(true)
    try {
      const flushed = await flushEditorSaves()
      if (!flushed) {
        addToast('Could not save your latest chapter edits before exporting. Please save and try again.', 'error')
        return
      }
      const options: ExportBookOptions = {
        format,
        preset,
        authorName: effectiveAuthor,
        subtitle: subtitle.trim() || undefined,
        publisher: publisher.trim() || undefined,
        language: language.trim() || 'en',
        copyrightNotice: copyrightNotice.trim() || undefined,
        dedication: dedication.trim() || undefined,
        aboutAuthor: aboutAuthor.trim() || undefined,
        contactInfo: contactInfo.trim() || undefined,
        runningHeaderText: runningHeaderText.trim() || undefined,
        includeTitlePage,
        includeToc,
        includeCover,
        includeEndMark,
        chapterIds: activeChapters.map((c) => c.id),
        trimSize,
        customWidthIn: trimSize === 'custom' ? clampCustomDimensionIn(customWidthIn, 6) : undefined,
        customHeightIn: trimSize === 'custom' ? clampCustomDimensionIn(customHeightIn, 9) : undefined,
        fontFamily,
        fontSize,
        lineSpacing,
        margin,
        gutter,
        textAlign,
        paragraphStyle,
        sceneBreakStyle,
        markdownMode,
        includeFrontmatter,
      }

      const result = await window.api.export.book(book.id, effectiveAuthor, options)

      if (result.success && result.filePath) {
        setLastExported({
          filePath: result.filePath,
          format,
          wordCount: result.wordCount ?? totalSelectedWords,
          chapterCount: result.chapterCount ?? activeChapters.length,
        })
        addToast('Book exported cleanly and ready for publishing or editing.', 'success')
      } else if (!result.canceled) {
        addToast(result.error || 'Export failed', 'error')
      }
    } catch (err: any) {
      addToast(err.message || 'Export failed', 'error')
    } finally {
      setIsExporting(false)
    }
  }

  const handleOpenExported = async () => {
    if (!lastExported) return
    const res = await window.api.export.openFile(lastExported.filePath)
    if (!res.success && res.error) {
      addToast(res.error, 'error')
    }
  }

  const handleRevealExported = async () => {
    if (!lastExported) return
    const res = await window.api.export.showInFolder(lastExported.filePath)
    if (!res.success && res.error) {
      addToast(res.error, 'error')
    }
  }

  if (audiobook) {
    return (
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        closeDisabled={audiobookBusy}
        title="Export Audiobook"
        size="lg"
      >
        {isOpen && (
          <AudiobookExport
            chapters={chapters}
            onClose={() => setAudiobook(false)}
            onBusyChange={setAudiobookBusy}
          />
        )}
      </Modal>
    )
  }

  const paperAspectWidthPx =
    format === 'pdf' || format === 'docx'
      ? Math.round(720 * (activeTrimSpec.widthIn / 8.5))
      : 640

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Publishing Studio - Export" size="full">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-6 min-h-0">
        {/* Left Column: Presets, Controls & Actions */}
        <div className="flex flex-col h-full min-h-0">
          {/* Publishing Presets Strip */}
          <div className="space-y-2 pb-3 border-b border-[hsl(var(--studio-edge))] shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-surface-400">
                Publishing Presets
              </span>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setAudiobook(true)}
                title="Requires the optional Kokoro runtime and voice pack; System Voices support read aloud only"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900 px-2.5 py-1 text-xs font-medium text-surface-200 transition-colors hover:bg-surface-850 disabled:opacity-50"
              >
                <Headphones className="w-3.5 h-3.5 text-[hsl(var(--brand-green))]" />
                Audiobook WAV
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.values(PUBLISHING_PRESETS) as Array<(typeof PUBLISHING_PRESETS)[ExportPresetId]>).map(
                (item) => {
                  const selected = preset === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applyPreset(item.id)}
                      className={cn(
                        'rounded-xl border px-2.5 py-2 text-left transition-all',
                        item.id === 'markdown_clean' && 'col-span-2',
                        selected
                          ? 'border-[hsl(var(--brand-green)/0.5)] bg-[hsl(var(--brand-green-bg))] text-surface-50 shadow-sm'
                          : 'border-[hsl(var(--studio-edge))] bg-surface-900 text-surface-300 hover:bg-surface-850'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{item.label}</span>
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider',
                            selected
                              ? 'bg-[hsl(var(--brand-green))] text-[hsl(var(--brand-green-fg))]'
                              : 'bg-surface-800 text-surface-400'
                          )}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[10px] text-surface-400">
                        {item.subtitle}
                      </p>
                    </button>
                  )
                }
              )}
            </div>
          </div>

          {/* Left Section Tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-900 p-1 mt-3 border border-[hsl(var(--studio-edge))] shrink-0">
            <button
              type="button"
              onClick={() => setLeftTab('layout')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors',
                leftTab === 'layout'
                  ? 'bg-[hsl(var(--studio-paper))] text-surface-50 shadow-sm'
                  : 'text-surface-400 hover:text-surface-200'
              )}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Layout
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('metadata')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors',
                leftTab === 'metadata'
                  ? 'bg-[hsl(var(--studio-paper))] text-surface-50 shadow-sm'
                  : 'text-surface-400 hover:text-surface-200'
              )}
            >
              <FileText className="w-3.5 h-3.5" />
              Book Info
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('chapters')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors',
                leftTab === 'chapters'
                  ? 'bg-[hsl(var(--studio-paper))] text-surface-50 shadow-sm'
                  : 'text-surface-400 hover:text-surface-200'
              )}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Chapters ({activeChapters.length})
            </button>
          </div>

          {/* Scrollable Settings Body */}
          <div className="flex-1 overflow-y-auto pr-2 py-4 space-y-4 custom-scrollbar min-h-0">
            {leftTab === 'layout' && (
              <>
                {format !== 'md' ? (
                  <>
                    {(format === 'pdf' || format === 'docx') && (
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-surface-300">
                          Trim / Page Size
                        </label>
                        <select
                          value={trimSize}
                          onChange={(e) => handleTrimChange(e.target.value as TrimSizeId)}
                          className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-2 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                        >
                          <optgroup label="Document Sizes (Word & ISO)">
                            {DOCUMENT_TRIM_IDS.map((id) => {
                              const spec = TRIM_SIZES[id]
                              return (
                                <option key={spec.id} value={spec.id}>
                                  {spec.label}
                                </option>
                              )
                            })}
                          </optgroup>
                          <optgroup label="Print Book Trims (KDP & Trade)">
                            {BOOK_TRIM_IDS.map((id) => {
                              const spec = TRIM_SIZES[id]
                              return (
                                <option key={spec.id} value={spec.id}>
                                  {spec.label}
                                </option>
                              )
                            })}
                          </optgroup>
                          <optgroup label="Custom">
                            <option value="custom">{TRIM_SIZES.custom.label}</option>
                          </optgroup>
                        </select>

                        {trimSize === 'custom' && (
                          <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900 p-2.5 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-medium text-surface-300">
                                Custom Dimensions
                              </span>
                              <div className="inline-flex rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950 p-0.5 text-[10px]">
                                <button
                                  type="button"
                                  onClick={() => setCustomUnit('in')}
                                  className={cn(
                                    'rounded px-1.5 py-0.5 font-medium transition-colors',
                                    customUnit === 'in'
                                      ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                                      : 'text-surface-400'
                                  )}
                                >
                                  in
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCustomUnit('mm')}
                                  className={cn(
                                    'rounded px-1.5 py-0.5 font-medium transition-colors',
                                    customUnit === 'mm'
                                      ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                                      : 'text-surface-400'
                                  )}
                                >
                                  mm
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1">
                                <label className="text-[10px] text-surface-400">
                                  Width ({customUnit})
                                </label>
                                <input
                                  type="number"
                                  min={customUnit === 'mm' ? 76 : 3}
                                  max={customUnit === 'mm' ? 508 : 20}
                                  step={customUnit === 'mm' ? 1 : 0.1}
                                  value={
                                    customUnit === 'mm'
                                      ? Math.round(customWidthIn * 25.4)
                                      : customWidthIn
                                  }
                                  onChange={(e) => {
                                    const raw = Number(e.target.value)
                                    if (!Number.isFinite(raw)) return
                                    setCustomWidthIn(
                                      clampCustomDimensionIn(
                                        customUnit === 'mm' ? raw / 25.4 : raw,
                                        6
                                      )
                                    )
                                  }}
                                  className="w-full rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950 px-2 py-1 text-xs text-surface-100"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] text-surface-400">
                                  Height ({customUnit})
                                </label>
                                <input
                                  type="number"
                                  min={customUnit === 'mm' ? 76 : 3}
                                  max={customUnit === 'mm' ? 508 : 20}
                                  step={customUnit === 'mm' ? 1 : 0.1}
                                  value={
                                    customUnit === 'mm'
                                      ? Math.round(customHeightIn * 25.4)
                                      : customHeightIn
                                  }
                                  onChange={(e) => {
                                    const raw = Number(e.target.value)
                                    if (!Number.isFinite(raw)) return
                                    setCustomHeightIn(
                                      clampCustomDimensionIn(
                                        customUnit === 'mm' ? raw / 25.4 : raw,
                                        9
                                      )
                                    )
                                  }}
                                  className="w-full rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950 px-2 py-1 text-xs text-surface-100"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="space-y-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-900 p-3.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs text-surface-400">Font Family</label>
                          {isPublishingStandardFont(fontFamily) && (
                            <span className="rounded-full border border-[hsl(var(--brand-green)/0.35)] bg-[hsl(var(--brand-green-bg))] px-2 py-0.5 text-[10px] font-semibold text-[hsl(var(--brand-green))]">
                              Publishing Standard
                            </span>
                          )}
                        </div>
                        <select
                          value={fontFamily}
                          onChange={(e) => setFontFamily(e.target.value)}
                          className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-2 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                        >
                          <optgroup label="Publishing Standards (Recommended)">
                            {PUBLISHER_FONTS.filter((f) => f.category === 'standard').map((font) => (
                              <option key={font.id} value={font.id}>
                                {font.name}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Editorial & Literary Serif">
                            {PUBLISHER_FONTS.filter((f) => f.category === 'editorial').map((font) => (
                              <option key={font.id} value={font.id}>
                                {font.name}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Clean Sans-Serif & Modern">
                            {PUBLISHER_FONTS.filter((f) => f.category === 'sans').map((font) => (
                              <option key={font.id} value={font.id}>
                                {font.name}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                        {format === 'epub' && (
                          <p className="text-[10px] text-surface-500">
                            EPUB exports keep relative sizing (1em) so Kindle and Kobo font sliders always work.
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs text-surface-400">Font Size (pt)</label>
                          <input
                            type="number"
                            min={8}
                            max={20}
                            step={0.5}
                            value={fontSize}
                            onChange={(e) => setFontSize(Number(e.target.value) || 12)}
                            className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-surface-400">Line Spacing</label>
                          <select
                            value={lineSpacing}
                            onChange={(e) => setLineSpacing(Number(e.target.value))}
                            className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                          >
                            <option value={1}>Single (1.0)</option>
                            <option value={1.15}>Compact (1.15)</option>
                            <option value={1.4}>Book Print (1.4)</option>
                            <option value={1.5}>Standard (1.5)</option>
                            <option value={2}>Double - Manuscript (2.0)</option>
                          </select>
                        </div>
                      </div>

                      {format !== 'epub' && (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs text-surface-400">Outer Margins (in)</label>
                            <input
                              type="number"
                              min={0.4}
                              max={2}
                              step={0.05}
                              value={margin}
                              onChange={(e) => setMargin(Number(e.target.value) || 0.75)}
                              className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-surface-400">Binding Gutter (in)</label>
                            <input
                              type="number"
                              min={0}
                              max={0.75}
                              step={0.05}
                              value={gutter}
                              onChange={(e) => setGutter(Math.max(0, Number(e.target.value) || 0))}
                              className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                            />
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs text-surface-400">Paragraph Style</label>
                          <select
                            value={paragraphStyle}
                            onChange={(e) =>
                              setParagraphStyle(e.target.value as ParagraphIndentStyle)
                            }
                            className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                          >
                            <option value="indented">Book Indent (0.5")</option>
                            <option value="spaced">Block Spacing (Docs)</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-surface-400">Alignment</label>
                          <select
                            value={textAlign}
                            onChange={(e) => setTextAlign(e.target.value as ExportTextAlign)}
                            className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                          >
                            <option value="left">Left / Ragged Right</option>
                            <option value="justify">Justified (Print)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-900 p-3.5">
                    <div className="space-y-1.5">
                      <label className="text-xs text-surface-400">Markdown Structure</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setMarkdownMode('single')}
                          className={cn(
                            'rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors',
                            markdownMode === 'single'
                              ? 'border-[hsl(var(--brand-green)/0.5)] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                              : 'border-[hsl(var(--studio-edge))] bg-surface-950 text-surface-400'
                          )}
                        >
                          Single .md File
                        </button>
                        <button
                          type="button"
                          onClick={() => setMarkdownMode('folder')}
                          className={cn(
                            'rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors',
                            markdownMode === 'folder'
                              ? 'border-[hsl(var(--brand-green)/0.5)] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                              : 'border-[hsl(var(--studio-edge))] bg-surface-950 text-surface-400'
                          )}
                        >
                          Folder per Chapter
                        </button>
                      </div>
                    </div>
                    <label className="flex items-center gap-2.5 cursor-pointer text-xs text-surface-200">
                      <input
                        type="checkbox"
                        checked={includeFrontmatter}
                        onChange={(e) => setIncludeFrontmatter(e.target.checked)}
                        className="rounded border-surface-600 accent-[hsl(var(--brand-green))]"
                      />
                      Include YAML metadata frontmatter
                    </label>
                  </div>
                )}

                {/* Scene Break & Matter Toggles */}
                <div className="space-y-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-900 p-3.5">
                  <div className="space-y-1">
                    <label className="text-xs text-surface-400">Scene Break Style</label>
                    <select
                      value={sceneBreakStyle}
                      onChange={(e) => setSceneBreakStyle(e.target.value as SceneBreakStyle)}
                      className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                    >
                      <option value="asterisks">* * * (Classic Novel)</option>
                      <option value="hash"># (Standard Manuscript)</option>
                      <option value="ornament">Ornamental Divider (Print)</option>
                      <option value="blank">Blank Space Only</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-surface-200">
                      <input
                        type="checkbox"
                        checked={includeTitlePage}
                        onChange={(e) => setIncludeTitlePage(e.target.checked)}
                        className="rounded border-surface-600 accent-[hsl(var(--brand-green))]"
                      />
                      Title Page
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-surface-200">
                      <input
                        type="checkbox"
                        checked={includeToc}
                        onChange={(e) => setIncludeToc(e.target.checked)}
                        className="rounded border-surface-600 accent-[hsl(var(--brand-green))]"
                      />
                      Table of Contents
                    </label>
                    {(format === 'epub' || format === 'pdf') && Boolean(book.cover_image) && (
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-surface-200">
                        <input
                          type="checkbox"
                          checked={includeCover}
                          onChange={(e) => setIncludeCover(e.target.checked)}
                          className="rounded border-surface-600 accent-[hsl(var(--brand-green))]"
                        />
                        Embed Book Cover
                      </label>
                    )}
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-surface-200">
                      <input
                        type="checkbox"
                        checked={includeEndMark}
                        onChange={(e) => setIncludeEndMark(e.target.checked)}
                        className="rounded border-surface-600 accent-[hsl(var(--brand-green))]"
                      />
                      End Mark (###)
                    </label>
                  </div>
                </div>
              </>
            )}

            {leftTab === 'metadata' && (
              <div className="space-y-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-900 p-3.5">
                <div className="space-y-1">
                  <label className="text-xs text-surface-400">Author / Pen Name</label>
                  <input
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder={defaultAuthor}
                    className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-surface-400">Subtitle (Optional)</label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="e.g. Book One of the..."
                    className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2 space-y-1">
                    <label className="text-xs text-surface-400">Imprint / Publisher</label>
                    <input
                      type="text"
                      value={publisher}
                      onChange={(e) => setPublisher(e.target.value)}
                      placeholder="Optional imprint or pen name"
                      className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-surface-400">Language</label>
                    <input
                      type="text"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      placeholder="en"
                      className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-surface-400">Copyright Page (Optional)</label>
                    <button
                      type="button"
                      onClick={() =>
                        setCopyrightNotice(
                          `Copyright © ${new Date().getFullYear()} ${effectiveAuthor}\nAll rights reserved. No part of this book may be reproduced in any form without written permission from the author.`
                        )
                      }
                      className="text-[11px] font-medium text-[hsl(var(--brand-green))] hover:underline"
                    >
                      Fill template
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={copyrightNotice}
                    onChange={(e) => setCopyrightNotice(e.target.value)}
                    placeholder="Copyright © Year Author Name..."
                    className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-surface-400">Dedication (Optional)</label>
                  <input
                    type="text"
                    value={dedication}
                    onChange={(e) => setDedication(e.target.value)}
                    placeholder="For..."
                    className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-surface-400">About the Author (Optional)</label>
                  <textarea
                    rows={3}
                    value={aboutAuthor}
                    onChange={(e) => setAboutAuthor(e.target.value)}
                    placeholder="Short bio placed at the end of the book..."
                    className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-surface-400">
                    Manuscript Contact Info (Top-Left of Shunn Title Page)
                  </label>
                  <textarea
                    rows={2}
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder={`${effectiveAuthor}\nemail@example.com`}
                    className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-surface-400">Running Header Override</label>
                  <input
                    type="text"
                    value={runningHeaderText}
                    onChange={(e) => setRunningHeaderText(e.target.value)}
                    placeholder={buildRunningHeader(effectiveAuthor, book.title, isManuscript)}
                    className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 px-3 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {leftTab === 'chapters' && (
              <div className="space-y-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-900 p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-surface-300 font-medium">
                    {activeChapters.length} of {chapters.length} selected ·{' '}
                    {totalSelectedWords.toLocaleString('en-US')} words
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedChapterIds(chapters.map((c) => c.id))}
                      className="text-[hsl(var(--brand-green))] hover:underline"
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedChapterIds([])}
                      className="text-surface-400 hover:underline"
                    >
                      None
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
                  {chapters.length === 0 ? (
                    <p className="text-xs italic text-surface-500">No chapters found in this book.</p>
                  ) : (
                    chapters.map((chap, idx) => {
                      const checked = selectedSet.has(chap.id)
                      const wc = chapterWordCounts.get(chap.id) ?? 0
                      return (
                        <label
                          key={chap.id}
                          className={cn(
                            'flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors',
                            checked
                              ? 'border-[hsl(var(--brand-green)/0.35)] bg-surface-950 text-surface-100'
                              : 'border-[hsl(var(--studio-edge))] bg-surface-950/40 text-surface-500'
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleChapter(chap.id)}
                              className="rounded border-surface-600 accent-[hsl(var(--brand-green))]"
                            />
                            <span className="truncate font-medium">
                              {idx + 1}. {chap.title}
                            </span>
                          </div>
                          <span className="shrink-0 tabular-nums text-[11px] text-surface-400">
                            {wc.toLocaleString('en-US')}w
                          </span>
                        </label>
                      )
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Post-Export Handoff Banner */}
          {lastExported && (
            <div className="mb-3 rounded-xl border border-[hsl(var(--brand-green)/0.4)] bg-[hsl(var(--brand-green-bg))] p-3 space-y-2 shrink-0">
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[hsl(var(--brand-green))] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-surface-100">
                    Exported {lastExported.chapterCount}{' '}
                    {lastExported.chapterCount === 1 ? 'chapter' : 'chapters'} (
                    {lastExported.wordCount.toLocaleString('en-US')} words)
                  </div>
                  <div className="truncate font-mono text-[11px] text-surface-400">
                    {lastExported.filePath}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleOpenExported()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(var(--brand-green))] px-2.5 py-1 text-xs font-medium text-[hsl(var(--brand-green-fg))] hover:brightness-110"
                >
                  <ExternalLink className="w-3 h-3" />
                  Open File
                </button>
                <button
                  type="button"
                  onClick={() => void handleRevealExported()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2.5 py-1 text-xs font-medium text-surface-200 hover:bg-surface-850"
                >
                  <FolderOpen className="w-3 h-3" />
                  Show in Folder
                </button>
              </div>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex gap-3 pt-3 border-t border-[hsl(var(--studio-edge))] mt-auto shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg bg-surface-850 py-2.5 text-sm font-medium text-surface-300 transition-colors hover:bg-surface-800"
            >
              {lastExported ? 'Done' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={isExporting || activeChapters.length === 0}
              className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-[hsl(var(--brand-green))] py-2.5 text-sm font-medium text-[hsl(var(--brand-green-fg))] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isExporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              {isExporting
                ? 'Preparing...'
                : format === 'md' && markdownMode === 'folder'
                  ? 'Export Markdown Folder'
                  : `Export ${format.toUpperCase()}`}
            </button>
          </div>
        </div>

        {/* Right Column: Live Publishing Preview */}
        <div className="flex flex-col h-full min-h-0 overflow-hidden rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[hsl(var(--studio-edge))] bg-surface-950 px-4 py-2.5 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-surface-300">
                Publishing Preview
              </span>
              <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-surface-900 px-2 py-0.5 text-[10px] font-medium text-surface-400">
                {PUBLISHING_PRESETS[preset].label}
              </span>
              {isPagedFormat && (
                <span className="text-[11px] text-surface-500">
                  {activeTrimSpec.shortLabel}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {isPagedFormat && previewPages.length > 0 && (
                <>
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900 px-1 py-0.5 text-[11px] text-surface-300">
                    <button
                      type="button"
                      onClick={() => jumpToPreviewPage(currentPreviewPage - 1)}
                      disabled={currentPreviewPage <= 1}
                      aria-label="Previous preview page"
                      className="rounded p-0.5 hover:bg-surface-800 disabled:opacity-35"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-1.5 tabular-nums font-medium">
                      Page {currentPreviewPage} / {previewPages.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => jumpToPreviewPage(currentPreviewPage + 1)}
                      disabled={currentPreviewPage >= previewPages.length}
                      aria-label="Next preview page"
                      className="rounded p-0.5 hover:bg-surface-800 disabled:opacity-35"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="inline-flex items-center gap-1 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900 px-1 py-0.5 text-[11px] text-surface-300">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.max(0.4, Math.round((z - 0.1) * 100) / 100))}
                      aria-label="Zoom out preview"
                      className="rounded p-0.5 hover:bg-surface-800"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(0.68)}
                      title="Reset zoom"
                      className="px-1 tabular-nums text-[10px] font-medium hover:text-surface-100"
                    >
                      {Math.round(previewZoom * 100)}%
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.min(1.15, Math.round((z + 0.1) * 100) / 100))}
                      aria-label="Zoom in preview"
                      className="rounded p-0.5 hover:bg-surface-800"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </>
              )}

              <span className="text-[11px] text-surface-400 tabular-nums">
                {activeChapters.length}{' '}
                {activeChapters.length === 1 ? 'chapter' : 'chapters'},{' '}
                {formatRoundedWordCount(totalSelectedWords)}
              </span>
            </div>
          </div>

          <div className="relative flex-1 overflow-auto bg-surface-950/60 p-6 flex justify-center items-start custom-scrollbar">
            {format === 'md' ? (
              <div className="w-full max-w-3xl rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950 p-6 text-left font-mono text-xs text-surface-300 whitespace-pre-wrap leading-relaxed">
                {markdownMode === 'folder' && (
                  <div className="mb-4 rounded-lg border border-[hsl(var(--brand-green)/0.3)] bg-[hsl(var(--brand-green-bg))] px-3 py-2 text-[11px] text-surface-200">
                    Folder preview: writes{' '}
                    <code>{sanitizeFileName(book.title)}_markdown/00-front-matter.md</code> and{' '}
                    <code>01-...md</code>..<code>{String(activeChapters.length).padStart(2, '0')}-...md</code>
                  </div>
                )}
                {includeFrontmatter &&
                  `---\ntitle: "${book.title}"\n${subtitle ? `subtitle: "${subtitle}"\n` : ''}author: "${effectiveAuthor}"\n${publisher ? `publisher: "${publisher}"\n` : ''}language: "${language}"\nword_count: ${totalSelectedWords}\n---\n\n`}
                {includeTitlePage &&
                  `# ${book.title}\n${subtitle ? `*${subtitle}*\n` : ''}by ${effectiveAuthor}\n\n---\n\n`}
                {copyrightNotice.trim() && `${copyrightNotice.trim()}\n\n---\n\n`}
                {dedication.trim() && `*${dedication.trim()}*\n\n---\n\n`}
                {includeToc &&
                  activeChapters.length > 0 &&
                  `## Table of Contents\n\n${activeChapters
                    .map((c) => `- [${c.title}](#${slugifyHeading(c.title)})`)
                    .join('\n')}\n\n---\n\n`}
                {activeChapters.length === 0
                  ? 'Select chapters in the Chapters tab to preview Markdown output.'
                  : activeChapters
                      .map(
                        (c) =>
                          `# ${c.title}\n\n${cleanManuscriptHTML(c.content || '', c.title, sceneBreakStyle)
                            .replace(/<div class="scene-break"[^>]*>.*?<\/div>/gi, `\n\n${getSceneBreakText(sceneBreakStyle) || '---'}\n\n`)
                            .replace(/<[^>]+>/g, '')}\n`
                      )
                      .join('\n---\n\n')}
              </div>
            ) : isPagedFormat ? (
              <div className="flex flex-col items-center gap-7 pb-8">
                {previewPages.map((page) => {
                  const rawWidthPx = Math.round(activeTrimSpec.widthIn * 96)
                  const rawHeightPx = Math.round(activeTrimSpec.heightIn * 96)
                  const scaledWidthPx = Math.round(rawWidthPx * previewZoom)
                  const scaledHeightPx = Math.round(rawHeightPx * previewZoom)
                  const isCoverPage = page.kind === 'cover'
                  const isOddPage = page.pageNumber % 2 === 1
                  const padLeftIn = isCoverPage ? 0 : isOddPage ? margin + gutter : margin
                  const padRightIn = isCoverPage ? 0 : isOddPage ? margin : margin + gutter

                  return (
                    <div
                      key={`${page.kind}-${page.pageNumber}`}
                      ref={(el) => {
                        pageRefs.current[page.pageNumber] = el
                      }}
                      onClick={() => setCurrentPreviewPage(page.pageNumber)}
                      className="flex flex-col items-center gap-2"
                    >
                      <div
                        className={cn(
                          'relative overflow-hidden rounded-[2px] shadow-xl shadow-black/25 ring-1 transition-shadow',
                          currentPreviewPage === page.pageNumber
                            ? 'ring-[hsl(var(--brand-green)/0.75)]'
                            : 'ring-black/10'
                        )}
                        style={{
                          width: `${scaledWidthPx}px`,
                          height: `${scaledHeightPx}px`,
                        }}
                      >
                        <div
                          className={cn(
                            'export-preview-container bg-white text-black flex flex-col justify-between overflow-hidden',
                            paragraphStyle === 'indented' ? 'preview-indented' : 'preview-spaced'
                          )}
                          style={{
                            width: `${rawWidthPx}px`,
                            height: `${rawHeightPx}px`,
                            transform: `scale(${previewZoom})`,
                            transformOrigin: 'top left',
                            fontFamily,
                            fontSize: `${fontSize}pt`,
                            lineHeight: lineSpacing,
                            paddingTop: isCoverPage ? 0 : `${margin}in`,
                            paddingBottom: isCoverPage ? 0 : `${Math.max(0.35, margin * 0.8)}in`,
                            paddingLeft: `${padLeftIn}in`,
                            paddingRight: `${padRightIn}in`,
                            textAlign,
                          }}
                        >
                          {/* Running Header */}
                          {!isCoverPage && page.showRunningHeader ? (
                            <div
                              className={cn(
                                'shrink-0 pb-2 text-[9pt] text-gray-500',
                                isManuscript ? 'text-right' : 'text-center italic'
                              )}
                            >
                              {isManuscript
                                ? `${previewRunningHeader} / ${page.pageNumber}`
                                : previewRunningHeader}
                            </div>
                          ) : (
                            <div className="h-0 shrink-0" />
                          )}

                          {/* Page Body */}
                          <div className="min-h-0 flex-1 overflow-hidden">
                            {isCoverPage && book.cover_image && (
                              <img
                                src={book.cover_image}
                                alt={book.title}
                                className="block h-full w-full object-cover"
                              />
                            )}

                            {page.kind === 'title' && (
                              <div className="flex h-full flex-col justify-between">
                                {isManuscript ? (
                                  <div className="flex items-start justify-between text-[11pt] leading-snug">
                                    <div className="whitespace-pre-line">
                                      {contactInfo.trim() || effectiveAuthor}
                                    </div>
                                    <div>{formatRoundedWordCount(totalSelectedWords)}</div>
                                  </div>
                                ) : (
                                  <div />
                                )}

                                <div className="my-auto text-center">
                                  <h1
                                    style={{
                                      fontSize: isManuscript ? `${fontSize}pt` : `${fontSize + 14}pt`,
                                      fontWeight: 'normal',
                                      textTransform: isManuscript ? 'uppercase' : 'none',
                                      lineHeight: 1.2,
                                      marginBottom: '0.5em',
                                    }}
                                  >
                                    {book.title}
                                  </h1>
                                  {subtitle.trim() && (
                                    <p
                                      style={{
                                        fontStyle: 'italic',
                                        fontSize: isManuscript ? `${fontSize}pt` : `${fontSize + 3}pt`,
                                        marginBottom: '1em',
                                      }}
                                    >
                                      {subtitle.trim()}
                                    </p>
                                  )}
                                  <p
                                    style={{
                                      fontStyle: isManuscript ? 'normal' : 'italic',
                                      fontSize: isManuscript ? `${fontSize}pt` : `${fontSize + 3}pt`,
                                    }}
                                  >
                                    {isManuscript ? `by ${effectiveAuthor}` : effectiveAuthor}
                                  </p>
                                </div>

                                <div className="text-center">
                                  {!isManuscript && publisher.trim() && (
                                    <p className="text-xs uppercase tracking-widest text-gray-500">
                                      {publisher.trim()}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}

                            {page.kind === 'copyright' && (
                              <div className="flex h-full flex-col justify-end text-left text-[9.5pt] leading-relaxed text-gray-700 whitespace-pre-line">
                                {copyrightNotice.trim()}
                              </div>
                            )}

                            {page.kind === 'dedication' && (
                              <div className="flex h-full items-center justify-center px-6 text-center italic">
                                <p className="whitespace-pre-line">{dedication.trim()}</p>
                              </div>
                            )}

                            {page.kind === 'toc' && page.tocEntries && (
                              <div className="pt-4">
                                {page.tocPageIndex === 0 && (
                                  <h2
                                    style={{
                                      fontSize: `${fontSize + 4}pt`,
                                      fontWeight: 'bold',
                                      textAlign: 'center',
                                      marginBottom: '1.4em',
                                      textTransform: 'uppercase',
                                    }}
                                  >
                                    Table of Contents
                                  </h2>
                                )}
                                <div className="space-y-0.5">
                                  {page.tocEntries.map((entry) => (
                                    <button
                                      key={entry.id}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        jumpToPreviewPage(entry.startPage)
                                      }}
                                      className="flex w-full items-baseline justify-between gap-3 border-b border-dotted border-gray-300 py-1 text-left transition-colors hover:bg-amber-50/70"
                                    >
                                      <span className="truncate">{entry.title}</span>
                                      <span className="shrink-0 tabular-nums text-gray-500">
                                        {entry.startPage}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {page.kind === 'chapter' && (
                              <div>
                                {page.isFirstChapterPage && page.chapterHeading && (
                                  <h2
                                    style={{
                                      marginTop: isManuscript ? '1.3in' : '0.8in',
                                      fontSize: isManuscript ? `${fontSize}pt` : `${fontSize + 6}pt`,
                                      fontWeight: isManuscript ? 'normal' : 'bold',
                                      textAlign: 'center',
                                      marginBottom: '1.4em',
                                      textTransform: isManuscript ? 'uppercase' : 'none',
                                    }}
                                  >
                                    {page.chapterHeading}
                                  </h2>
                                )}
                                {page.blocks && page.blocks.length > 0 && (
                                  <div
                                    className="preview-content"
                                    dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(page.blocks.join('\n')) }}
                                  />
                                )}
                                {page.showEndMark && (
                                  <div className="mt-8 text-center">###</div>
                                )}
                              </div>
                            )}

                            {page.kind === 'about-author' && (
                              <div className="pt-8">
                                <h2
                                  style={{
                                    fontSize: `${fontSize + 4}pt`,
                                    fontWeight: 'bold',
                                    textAlign: 'center',
                                    marginBottom: '1.2em',
                                  }}
                                >
                                  About the Author
                                </h2>
                                <p className="whitespace-pre-line">{aboutAuthor.trim()}</p>
                              </div>
                            )}
                          </div>

                          {/* Page Number Footer */}
                          {page.showPageNumber && !isManuscript ? (
                            <div className="shrink-0 pt-2 text-center text-[9pt] tabular-nums text-gray-500">
                              {page.pageNumber}
                            </div>
                          ) : (
                            <div className="h-0 shrink-0" />
                          )}
                        </div>
                      </div>

                      <span className="text-[10px] font-medium text-surface-400 tabular-nums">
                        Page {page.pageNumber} - {page.sectionLabel}
                      </span>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div
                className={cn(
                  'bg-white shadow-xl shadow-black/20 w-full shrink-0 text-black export-preview-container transition-all',
                  paragraphStyle === 'indented' ? 'preview-indented' : 'preview-spaced'
                )}
                style={{
                  maxWidth: `${paperAspectWidthPx}px`,
                  fontFamily,
                  fontSize: `${fontSize}pt`,
                  lineHeight: lineSpacing,
                  padding: `${format === 'epub' ? 0.65 : margin}in ${format === 'epub' ? 0.65 : margin}in ${format === 'epub' ? 0.65 : margin}in ${format === 'epub' ? 0.65 : margin + gutter}in`,
                  minHeight: '920px',
                  textAlign,
                }}
              >
                {format !== 'epub' && (
                  <div
                    className={cn(
                      'mb-8 text-[9pt] text-gray-500 border-b border-gray-100 pb-2',
                      isManuscript ? 'text-right' : 'text-center italic'
                    )}
                  >
                    {isManuscript ? `${previewRunningHeader} / 1` : previewRunningHeader}
                  </div>
                )}

                {(format === 'epub' || format === 'pdf') &&
                  includeCover &&
                  book.cover_image && (
                    <div className="mb-12 flex justify-center border-b border-gray-200 pb-10">
                      <img
                        src={book.cover_image}
                        alt={book.title}
                        className="max-h-72 rounded shadow-md object-contain"
                      />
                    </div>
                  )}

                {includeTitlePage && (
                  <div className="mb-14 border-b border-gray-200 pb-12">
                    {isManuscript && (
                      <div className="mb-20 flex justify-between items-start text-[11pt] leading-snug">
                        <div className="whitespace-pre-line">
                          {contactInfo.trim() || effectiveAuthor}
                        </div>
                        <div>{formatRoundedWordCount(totalSelectedWords)}</div>
                      </div>
                    )}
                    <div className="text-center my-8">
                      <h1
                        style={{
                          fontSize: isManuscript ? `${fontSize}pt` : `${fontSize + 14}pt`,
                          fontWeight: 'normal',
                          textTransform: isManuscript ? 'uppercase' : 'none',
                          lineHeight: 1.2,
                          marginBottom: '0.5em',
                        }}
                      >
                        {book.title}
                      </h1>
                      {subtitle.trim() && (
                        <p
                          style={{
                            fontStyle: 'italic',
                            fontSize: isManuscript ? `${fontSize}pt` : `${fontSize + 3}pt`,
                            marginBottom: '1em',
                          }}
                        >
                          {subtitle.trim()}
                        </p>
                      )}
                      <p
                        style={{
                          fontStyle: isManuscript ? 'normal' : 'italic',
                          fontSize: isManuscript ? `${fontSize}pt` : `${fontSize + 3}pt`,
                        }}
                      >
                        {isManuscript ? `by ${effectiveAuthor}` : effectiveAuthor}
                      </p>
                      {!isManuscript && publisher.trim() && (
                        <p className="mt-10 text-xs uppercase tracking-widest text-gray-500">
                          {publisher.trim()}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {copyrightNotice.trim() && (
                  <div className="mb-10 border-b border-gray-200 pb-8 text-[9.5pt] text-gray-700 whitespace-pre-line">
                    {copyrightNotice.trim()}
                  </div>
                )}

                {dedication.trim() && (
                  <div className="mb-10 border-b border-gray-200 pb-8 text-center italic">
                    {dedication.trim()}
                  </div>
                )}

                {includeToc && activeChapters.length > 0 && (
                  <div className="mb-14 border-b border-gray-200 pb-10">
                    <h2
                      style={{
                        fontSize: `${fontSize + 4}pt`,
                        fontWeight: 'bold',
                        textAlign: 'center',
                        marginBottom: '1.5em',
                        textTransform: 'uppercase',
                      }}
                    >
                      Table of Contents
                    </h2>
                    {activeChapters.map((c, i) => (
                      <div
                        key={c.id}
                        className="flex justify-between border-b border-dotted border-gray-300 py-1 text-left"
                      >
                        <span>{c.title}</span>
                        <span className="text-gray-500">{i + 1}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-14">
                  {activeChapters.length === 0 ? (
                    <p className="text-center italic text-gray-500">
                      Select at least one chapter to preview.
                    </p>
                  ) : (
                    activeChapters.map((chap) => (
                      <div key={chap.id}>
                        <h2
                          style={{
                            fontSize: isManuscript ? `${fontSize}pt` : `${fontSize + 6}pt`,
                            fontWeight: isManuscript ? 'normal' : 'bold',
                            textAlign: 'center',
                            marginBottom: '1.5em',
                            textTransform: isManuscript ? 'uppercase' : 'none',
                          }}
                        >
                          {chap.title}
                        </h2>
                        <div
                          className="preview-content"
                          dangerouslySetInnerHTML={{
                            __html: cleanManuscriptHTML(
                              chap.content || '<p><em>Empty chapter</em></p>',
                              chap.title,
                              sceneBreakStyle
                            ),
                          }}
                        />
                      </div>
                    ))
                  )}
                </div>

                {includeEndMark && activeChapters.length > 0 && (
                  <div className="mt-12 text-center">###</div>
                )}

                {aboutAuthor.trim() && (
                  <div className="mt-14 border-t border-gray-200 pt-10">
                    <h2
                      style={{
                        fontSize: `${fontSize + 4}pt`,
                        fontWeight: 'bold',
                        textAlign: 'center',
                        marginBottom: '1em',
                      }}
                    >
                      About the Author
                    </h2>
                    <p className="whitespace-pre-line">{aboutAuthor.trim()}</p>
                  </div>
                )}
              </div>
            )}

            <style>{`
              .export-preview-container.preview-indented .preview-content p {
                margin: 0;
                text-indent: 0.45in;
              }
              .export-preview-container.preview-indented .preview-content p:first-of-type,
              .export-preview-container.preview-indented .preview-content h2 + p,
              .export-preview-container.preview-indented .preview-content h3 + p,
              .export-preview-container.preview-indented .preview-content .scene-break + p {
                text-indent: 0;
              }
              .export-preview-container.preview-spaced .preview-content p {
                margin: 0 0 0.7em 0;
                text-indent: 0;
              }
              .export-preview-container .preview-content h2,
              .export-preview-container .preview-content h3 {
                text-align: left;
                font-weight: bold;
                margin: 1.2em 0 0.5em 0;
              }
              .export-preview-container .preview-content .scene-break {
                text-align: center;
                margin: 1.5em 0;
                text-indent: 0;
                letter-spacing: 0.16em;
              }
              .export-preview-container .preview-content blockquote {
                margin: 1.2em 1.8em;
                font-style: italic;
                text-indent: 0;
              }
            `}</style>
          </div>
        </div>
      </div>
    </Modal>
  )
}
