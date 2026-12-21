import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAIPreferencesStore } from '../../stores/aiPreferencesStore'
import { useToastStore } from '../../stores/toastStore'
import { cn, formatWordCount } from '../../utils'
import EditorTabs from '../../components/editor/EditorTabs'
import RichEditor from '../../components/editor/RichEditor'
import CharacterManager from '../../components/world/CharacterManager'
import LocationManager from '../../components/world/LocationManager'
import ReferencePageEditor from '../../components/world/ReferencePageEditor'
import NoteEditor from '../../components/world/NoteEditor'
import { isReferenceKind } from '../../../../shared/referencePages'
import CommentSidebar from '../../components/editor/CommentSidebar'
import AIPanel from '../../components/ai/AIPanel'
import ExportModal from '../../components/export/ExportModal'
import ResizeHandle from '../../components/ui/ResizeHandle'
import { ThemeFrameOverlay, ThemeMiniFlourish } from '../../components/ui/ThemeFrameOverlay'
import type { Chapter, RightInspectorTab } from '../../types'
import { BookOpen, Download, Loader2, Map as MapIcon, MessageSquare, Plus, Shield, Sparkles } from 'lucide-react'

const BookMaps = lazy(() => import('../../components/world/map-editor/BookMaps'))
const StoryWikiView = lazy(() => import('../../components/world/StoryWikiView'))
const CalendarView = lazy(() => import('../../components/world/CalendarView'))
const VerseTimelineView = lazy(() => import('../../components/world/VerseTimelineView'))
const StoryIntelligenceView = lazy(() => import('../../components/world/StoryIntelligenceView'))
const GlobalRelationshipManager = lazy(() => import('../../components/world/GlobalRelationshipManager'))
const ContinuityPanel = lazy(() => import('../../components/editor/ContinuityPanel'))

function PanelLoadingFallback() {
  return (
    <div className="flex h-full items-center justify-center bg-surface-950 p-6">
      <div className="h-5 w-5 rounded-full border-2 border-[hsl(var(--brand-green))] border-t-transparent animate-spin" />
    </div>
  )
}

const INSPECTOR_STORAGE_KEY = 'wyt-inspector-width'
const DEFAULT_INSPECTOR_WIDTH = 336
const MIN_INSPECTOR_WIDTH = 270
const MAX_INSPECTOR_WIDTH = 540

function clampInspectorWidth(width: number) {
  return Math.max(MIN_INSPECTOR_WIDTH, Math.min(MAX_INSPECTOR_WIDTH, Math.round(width)))
}

function readStoredInspectorWidth(): number {
  try {
    const saved = Number(localStorage.getItem(INSPECTOR_STORAGE_KEY))
    return Number.isFinite(saved) && saved >= MIN_INSPECTOR_WIDTH ? clampInspectorWidth(saved) : DEFAULT_INSPECTOR_WIDTH
  } catch {
    return DEFAULT_INSPECTOR_WIDTH
  }
}

const inspectorTools: ReadonlyArray<{ id: RightInspectorTab; title: string; icon: typeof Sparkles; chapterOnly?: boolean }> = [
  { id: 'comments', title: 'Comments', icon: MessageSquare },
  { id: 'ai', title: 'AI Assistant', icon: Sparkles },
  { id: 'continuity', title: 'Continuity Engine', icon: Shield, chapterOnly: true },
]

export default function EditorView() {
  const navigate = useNavigate()
  const aiEnabled = useAIPreferencesStore((state) => state.aiEnabled)
  const addToast = useToastStore((state) => state.addToast)
  const activeTabId = useWorkspaceStore((state) => state.activeTabId)
  const activeChapter = useWorkspaceStore((state) => state.activeChapter)
  const tabs = useWorkspaceStore((state) => state.tabs)
  const chapters = useWorkspaceStore((state) => state.chapters)
  const currentBook = useWorkspaceStore((state) => state.currentBook)
  const addChapter = useWorkspaceStore((state) => state.addChapter)
  const openTab = useWorkspaceStore((state) => state.openTab)
  const toggleRightPanel = useWorkspaceStore((state) => state.toggleRightPanel)
  const setActiveRightPanel = useWorkspaceStore((state) => state.setActiveRightPanel)
  const setPanelWidths = useWorkspaceStore((state) => state.setPanelWidths)
  const panelState = useWorkspaceStore((state) => state.panelState)
  const focusMode = useWorkspaceStore((state) => state.focusMode)
  const mapEditorFocused = useWorkspaceStore((state) => state.mapEditorFocused)
  const [wordCount, setWordCount] = useState(activeChapter?.word_count ?? 0)
  const [isExportOpen, setIsExportOpen] = useState(false)
  const [isCreatingChapter, setIsCreatingChapter] = useState(false)
  const creatingChapterRef = useRef(false)
  const [inspectorWidth, setInspectorWidth] = useState<number>(() =>
    panelState.inspectorWidth ? clampInspectorWidth(panelState.inspectorWidth) : readStoredInspectorWidth()
  )
  const [resizing, setResizing] = useState(false)

  useEffect(() => {
    if (panelState.inspectorWidth && !resizing) {
      setInspectorWidth(clampInspectorWidth(panelState.inspectorWidth))
    }
  }, [panelState.inspectorWidth, resizing])

  // Sync wordcount
  useEffect(() => {
    if (activeTabId && tabs.find(t => t.id === activeTabId)?.type === 'chapter') {
      setWordCount(activeChapter?.word_count ?? 0)
    } else {
      setWordCount(0)
    }
  }, [activeTabId, activeChapter?.id])

  useEffect(() => {
    const openComments = () => setActiveRightPanel('comments')
    const openAIPolish = () => {
      if (useAIPreferencesStore.getState().aiEnabled) setActiveRightPanel('ai')
    }
    const openExport = () => {
      if (useWorkspaceStore.getState().currentBook) setIsExportOpen(true)
    }
    window.addEventListener('open-comment-sidebar', openComments)
    window.addEventListener('open-ai-polish', openAIPolish)
    window.addEventListener('open-book-export', openExport)
    return () => {
      window.removeEventListener('open-comment-sidebar', openComments)
      window.removeEventListener('open-ai-polish', openAIPolish)
      window.removeEventListener('open-book-export', openExport)
    }
  }, [setActiveRightPanel])

  const activeRightPanel: RightInspectorTab | null =
    panelState.activeRightPanel !== undefined
      ? panelState.activeRightPanel
      : (panelState.aiPanelOpen ? 'ai' : null)

  function closePanel() {
    if (activeRightPanel) document.getElementById(`editor-toggle-${activeRightPanel}`)?.focus()
    setActiveRightPanel(null)
  }

  const commitInspectorWidth = (width: number) => {
    const clamped = clampInspectorWidth(width)
    try { localStorage.setItem(INSPECTOR_STORAGE_KEY, String(clamped)) } catch {}
    setPanelWidths({ inspectorWidth: clamped })
  }

  const handleCreateChapterFromEmptyState = async (firstOnly: boolean) => {
    if (!currentBook || creatingChapterRef.current) return
    const latestChapters = useWorkspaceStore.getState().chapters
    if (firstOnly && latestChapters.length > 0) {
      openTab(latestChapters[0].id, 'chapter', latestChapters[0].title)
      return
    }
    creatingChapterRef.current = true
    setIsCreatingChapter(true)
    try {
      const nextIndex = latestChapters.length + 1
      const created = (await window.api.chapters.create({
        bookId: currentBook.id,
        title: `Chapter ${nextIndex}`,
      })) as Chapter
      addChapter(created)
      openTab(created.id, 'chapter', created.title)
    } catch (err) {
      console.error('Failed to create chapter:', err)
      addToast('Could not create chapter. Please try again.', 'error')
    } finally {
      creatingChapterRef.current = false
      setIsCreatingChapter(false)
    }
  }

  if (!activeTabId) {
    const hasChapters = chapters.length > 0
    return (
      <div className="theme-stage relative flex-1 flex items-center justify-center bg-[hsl(var(--studio-desk))] text-center px-8">
        <ThemeFrameOverlay variant="viewport" />
        <div className="relative z-10 max-w-md rounded-2xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-7 shadow-sm">
          <BookOpen className="w-11 h-11 text-[hsl(var(--brand-green))] mx-auto mb-3.5" aria-hidden="true" />
          <h2
            className="text-lg font-bold text-surface-100"
            style={{ fontFamily: 'var(--theme-font-heading)' }}
          >
            {hasChapters
              ? 'No tab open'
              : currentBook
                ? `Begin "${currentBook.title}"`
                : 'Start writing'}
          </h2>
          <ThemeMiniFlourish className="theme-mini-flourish-center my-2.5" />
          <p className="text-surface-400 text-xs leading-relaxed">
            {hasChapters
              ? 'Reopen a chapter below, or select any Story Studio or Story Bible record from the sidebar.'
              : 'Create your first chapter to start drafting immediately, or jump into your Story Wiki and Fantasy Maps.'}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {hasChapters ? (
              <>
                <button
                  id="workspace-open-first-chapter"
                  type="button"
                  onClick={() => openTab(chapters[0].id, 'chapter', chapters[0].title)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(var(--brand-green))] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:text-surface-950"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Open {chapters[0].title}
                </button>
                <button
                  type="button"
                  disabled={isCreatingChapter}
                  onClick={() => void handleCreateChapterFromEmptyState(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900 px-3.5 py-2 text-xs font-medium text-surface-200 transition-colors hover:bg-surface-850 disabled:opacity-50"
                >
                  {isCreatingChapter ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  New Chapter
                </button>
              </>
            ) : (
              <>
                <button
                  id="workspace-create-first-chapter"
                  type="button"
                  disabled={isCreatingChapter}
                  onClick={() => void handleCreateChapterFromEmptyState(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(var(--brand-green))] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:text-surface-950"
                >
                  {isCreatingChapter ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  {isCreatingChapter ? 'Creating Chapter 1…' : 'Create First Chapter'}
                </button>
                {currentBook && (
                  <>
                    <button
                      type="button"
                      onClick={() => openTab(`wiki-${currentBook.id}`, 'wiki', 'Wiki')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900 px-3 py-2 text-xs font-medium text-surface-200 transition-colors hover:bg-surface-850"
                    >
                      Story Wiki
                    </button>
                    <button
                      type="button"
                      onClick={() => openTab(`maps-${currentBook.id}`, 'maps', 'Maps')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900 px-3 py-2 text-xs font-medium text-surface-200 transition-colors hover:bg-surface-850"
                    >
                      <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      Maps
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  const activeTab = tabs.find(t => t.id === activeTabId)
  if (!activeTab) return null
  const isMaps = activeTab.type === 'maps'
  const isWiki = activeTab.type === 'wiki'
  const isNote = activeTab.type === 'note'
  const isProfile = activeTab.type === 'character' || activeTab.type === 'location'
  const isChapterActive = activeTab.type === 'chapter' && Boolean(activeChapter)
  const isVerseTimeline = activeTab.type === 'verse_timeline'
  const commentSubjectId = activeTab.type === 'chapter' && activeChapter ? activeChapter.id : activeTab.entityId || activeTab.id

  const visibleRightPanel: RightInspectorTab | null =
    !activeRightPanel || isMaps || mapEditorFocused || focusMode
      ? null
      : activeRightPanel === 'comments'
        ? 'comments'
        : !aiEnabled
          ? null
          : activeRightPanel === 'ai'
            ? 'ai'
            : activeRightPanel === 'continuity' && isChapterActive
              ? 'continuity'
              : null

  const visibleInspectorTools = aiEnabled
    ? inspectorTools
    : inspectorTools.filter((tool) => tool.id === 'comments')

  return (
    <div className="flex flex-col h-full" style={{ fontFamily: 'var(--theme-font-ui)' }}>
      {/* Chapter tabs */}
      {!mapEditorFocused && !focusMode && <EditorTabs />}

      {/* Non-chapter / reference header (chapter, timeline, wiki, note, & maps tabs render their own chrome) */}
      {!mapEditorFocused && !focusMode && !isChapterActive && !isVerseTimeline && !isMaps && !isWiki && !isNote && (
        <div className="theme-page-header flex shrink-0 items-center gap-3 border-b border-[hsl(var(--studio-edge))] bg-surface-950 px-4 py-2">
          <div className="min-w-0 flex-1">
            {currentBook && <p className="mb-0.5 truncate text-xs font-medium text-surface-400">{currentBook.title}</p>}
            {!isProfile && (
              <h2
                title={activeTab.title}
                className="truncate text-base font-bold leading-tight text-surface-50"
                style={{ fontFamily: 'var(--theme-font-heading)' }}
              >
                {activeTab.title}
              </h2>
            )}
          </div>

          {!isMaps && !isProfile && activeTab.type !== 'relationship_manager' && (
            <span className="shrink-0 whitespace-nowrap rounded-md bg-[hsl(var(--brand-green-bg))] px-2.5 py-1 text-xs font-medium tabular-nums text-[hsl(var(--brand-green))]">
              {formatWordCount(wordCount)}
            </span>
          )}

          {currentBook && !isMaps && (
            <button
              type="button"
              onClick={() => setIsExportOpen(true)}
              title="Export book (PDF, DOCX, EPUB, Markdown, Audiobook)"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2.5 py-1 text-xs font-medium text-surface-200 transition-colors hover:bg-surface-850"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export</span>
            </button>
          )}
        </div>
      )}

      {/* Dynamic Content Area */}
      <div className="flex-1 overflow-hidden relative flex bg-surface-950 min-h-0">
        <div className="flex-1 overflow-hidden relative min-w-0">
          <Suspense fallback={<PanelLoadingFallback />}>
            {activeTab.type === 'chapter' && activeChapter && (
              <RichEditor
                key={`chapter-${activeChapter.id}`}
                chapterId={activeChapter.id}
                initialContent={activeChapter.content}
                onContentChange={(_html, wc) => setWordCount(wc)}
                onExport={currentBook ? () => setIsExportOpen(true) : undefined}
              />
            )}
            {activeTab.type === 'character' && <CharacterManager key={`char-${activeTab.entityId}`} entityId={activeTab.entityId} />}
            {activeTab.type === 'location' && <LocationManager key={`loc-${activeTab.entityId}`} entityId={activeTab.entityId} />}
            {isMaps && currentBook && <BookMaps key={currentBook.id} bookId={currentBook.id} />}
            {isWiki && currentBook && <StoryWikiView key={`wiki-${currentBook.id}`} />}
            {isNote && (
              <NoteEditor key={`note-${activeTab.entityId}`} entityId={activeTab.entityId} onWordCountChange={setWordCount} />
            )}
            {isReferenceKind(activeTab.type) && activeTab.type !== 'wiki' && activeTab.type !== 'note' && (
              <ReferencePageEditor key={`${activeTab.type}-${activeTab.entityId}`}
                kind={activeTab.type} entityId={activeTab.entityId} onWordCountChange={setWordCount} />
            )}
            {activeTab.type === 'timeline' && <CalendarView key={`calendar-${activeTab.entityId}`} />}
            {activeTab.type === 'story_intelligence' && (
              aiEnabled ? (
                <StoryIntelligenceView key={`story_intel-${activeTab.entityId}`} />
              ) : (
                <div className="flex h-full items-center justify-center p-8 text-center">
                  <div className="max-w-md rounded-2xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-6 shadow-sm">
                    <Sparkles className="mx-auto mb-3 h-7 w-7 text-surface-400" />
                    <h3 className="font-serif text-lg font-bold text-surface-100">Story Intelligence Is Disabled</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-surface-400">
                      AI-Free Mode is active. Write Your Thoughts works completely without AI — your chapters, worldbuilding, timelines, relationships, maps, and exports remain 100% active.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/settings', { state: { category: 'ai' } })}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900 px-3.5 py-2 text-xs font-semibold text-surface-200 transition-colors hover:bg-surface-850"
                    >
                      Review AI Settings
                    </button>
                  </div>
                </div>
              )
            )}
            {activeTab.type === 'relationship_manager' && <GlobalRelationshipManager key={`rel_mgr-${activeTab.id}`} />}
            {activeTab.type === 'verse_timeline' && <VerseTimelineView key={`verse_timeline-${activeTab.id}`} />}
          </Suspense>
        </div>

        {/* Unified Resizable Right Inspector */}
        {visibleRightPanel && (
          <>
            <ResizeHandle
              aria-label="Resize inspector"
              onResize={delta => {
                setResizing(true)
                setInspectorWidth(current => clampInspectorWidth(current - delta))
              }}
              onResizeEnd={() => {
                setResizing(false)
                setInspectorWidth(current => {
                  commitInspectorWidth(current)
                  return current
                })
              }}
              onReset={() => {
                setInspectorWidth(DEFAULT_INSPECTOR_WIDTH)
                commitInspectorWidth(DEFAULT_INSPECTOR_WIDTH)
              }}
            />
            <div
              style={{ width: inspectorWidth }}
              className={cn(
                'h-full min-h-0 shrink-0 overflow-hidden border-l border-[hsl(var(--studio-edge))]',
                !resizing && 'panel-transition'
              )}
            >
              {visibleRightPanel === 'ai' && <AIPanel />}
              {visibleRightPanel === 'comments' && (
                <CommentSidebar
                  key={commentSubjectId}
                  chapterId={commentSubjectId}
                  isOpen
                  onClose={closePanel}
                  onResolve={async (id) => {
                    await window.api.comments.resolve(id)
                    window.dispatchEvent(new CustomEvent('refresh-comments'))
                    window.dispatchEvent(new CustomEvent('comment-removed', { detail: { id } }))
                  }}
                  onDelete={async (id) => {
                    await window.api.comments.delete(id)
                    window.dispatchEvent(new CustomEvent('refresh-comments'))
                    window.dispatchEvent(new CustomEvent('comment-removed', { detail: { id } }))
                  }}
                />
              )}
              <Suspense fallback={<PanelLoadingFallback />}>
                {visibleRightPanel === 'continuity' && activeChapter && <ContinuityPanel key={activeChapter.id} chapterId={activeChapter.id} onClose={closePanel} />}
              </Suspense>
            </div>
          </>
        )}

        {!isMaps && !mapEditorFocused && !focusMode && (
          <nav aria-label="Inspector tools" className="theme-sidebar theme-sidebar-right flex w-11 shrink-0 flex-col items-center gap-2 border-l border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-header))] py-3">
            {visibleInspectorTools.map(({ id, title, icon: Icon, chapterOnly }, index) => {
              const disabled = Boolean(chapterOnly && !isChapterActive)
              const expanded = !disabled && activeRightPanel === id
              return (
                <div key={id} className="flex flex-col items-center">
                  {aiEnabled && index === 1 && <div className="my-1.5 h-px w-6 bg-[hsl(var(--studio-edge))]" />}
                  <button
                    type="button"
                    id={`editor-toggle-${id}`}
                    disabled={disabled}
                    aria-label={title}
                    aria-expanded={expanded}
                    aria-controls={expanded ? `${id}-panel` : undefined}
                    title={disabled ? `${title} (chapters only)` : title}
                    onClick={() => toggleRightPanel(id)}
                    className={cn(
                      'rounded-lg p-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--brand-green))] disabled:cursor-not-allowed disabled:opacity-40',
                      expanded
                        ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                        : 'text-surface-400 hover:bg-surface-850 hover:text-surface-100'
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )
            })}
          </nav>
        )}
      </div>

      {currentBook && (
        <ExportModal
          isOpen={isExportOpen}
          onClose={() => setIsExportOpen(false)}
          book={currentBook}
        />
      )}
    </div>
  )
}
