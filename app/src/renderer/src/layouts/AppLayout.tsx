import { useEffect, useState } from 'react'
import { Outlet, useMatch, useNavigate } from 'react-router-dom'
import TitleBar from '../components/ui/TitleBar'
import { useWorkspaceStore } from '../stores/workspaceStore'
import Sidebar from '../components/layout/Sidebar'
import SearchModal from '../components/ui/SearchModal'
import ResizeHandle from '../components/ui/ResizeHandle'
import { cn } from '../utils'
import { useUserStore } from '../stores/userStore'
import { useUpdaterStore } from '../stores/updaterStore'
import { useToastStore } from '../stores/toastStore'
import { useTutorial } from '../hooks/useTutorial'
import { useOpenBookTab } from '../hooks/useOpenBookTab'
import StudioTutorial from '../components/tutorial/StudioTutorial'
import type { TutorialAction } from '../../../shared/tutorial'

const SIDEBAR_STORAGE_KEY = 'wyt-sidebar-width'
const COMPACT_RAIL_WIDTH = 60
const DEFAULT_SIDEBAR_WIDTH = 240
const MIN_SIDEBAR_WIDTH = 200
const MAX_SIDEBAR_WIDTH = 420

function clampSidebarWidth(width: number) {
  return Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, Math.round(width)))
}

function readStoredSidebarWidth(): number {
  try {
    const saved = Number(localStorage.getItem(SIDEBAR_STORAGE_KEY))
    return Number.isFinite(saved) && saved >= MIN_SIDEBAR_WIDTH ? clampSidebarWidth(saved) : DEFAULT_SIDEBAR_WIDTH
  } catch {
    return DEFAULT_SIDEBAR_WIDTH
  }
}

export default function AppLayout() {
  const panelState = useWorkspaceStore(state => state.panelState)
  const focusMode = useWorkspaceStore(state => state.focusMode)
  const mapEditorFocused = useWorkspaceStore(state => state.mapEditorFocused)
  const currentBook = useWorkspaceStore(state => state.currentBook)
  const setPanelWidths = useWorkspaceStore(state => state.setPanelWidths)
  const workspaceRoot = useMatch('/')
  const route = useMatch('/book/:bookId/*')
  const searchableBook = currentBook && (workspaceRoot || route?.params.bookId === currentBook.id)
    ? currentBook
    : null
  const [paletteOpen, setPaletteOpen] = useState(false)
  const owner = useUserStore(state => state.user?.id)
  const updateState = useUpdaterStore(state => state.state)
  const dismissedVersion = useUpdaterStore(state => state.dismissedVersion)
  const downloadUpdate = useUpdaterStore(state => state.downloadUpdate)
  const installUpdate = useUpdaterStore(state => state.installUpdate)
  const openReleases = useUpdaterStore(state => state.openReleases)
  const dismissUpdateBanner = useUpdaterStore(state => state.dismissBanner)
  const addToast = useToastStore(state => state.addToast)
  const tutorial = useTutorial(owner)
  const navigate = useNavigate()
  const openBookTab = useOpenBookTab()
  const [sidebarWidth, setSidebarWidth] = useState<number>(() =>
    panelState.sidebarWidth ? clampSidebarWidth(panelState.sidebarWidth) : readStoredSidebarWidth()
  )
  const [resizing, setResizing] = useState(false)

  useEffect(() => {
    if (panelState.sidebarWidth && !resizing) {
      setSidebarWidth(clampSidebarWidth(panelState.sidebarWidth))
    }
  }, [panelState.sidebarWidth, resizing])

  useEffect(() => {
    if (mapEditorFocused || tutorial.open) return
    const handleSearchShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen(open => !open)
      }
    }
    window.addEventListener('keydown', handleSearchShortcut)
    return () => window.removeEventListener('keydown', handleSearchShortcut)
  }, [mapEditorFocused, tutorial.open])

  useEffect(() => {
    const openGuide = (event: KeyboardEvent) => {
      if (event.key !== 'F1' || !owner || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      event.preventDefault()
      if (document.querySelector('[role="dialog"], dialog[open]')) return
      tutorial.start()
    }
    window.addEventListener('keydown', openGuide)
    return () => window.removeEventListener('keydown', openGuide)
  }, [owner, tutorial.start])

  const tryTutorialStep = (action: TutorialAction) => {
    const workspace = useWorkspaceStore.getState()
    const book = workspace.currentBook
    if (!book && !['library', 'backups'].includes(action)) return
    tutorial.pause()
    workspace.setFocusMode(false)
    workspace.setMapEditorFocused(false)
    if (action === 'library') navigate('/')
    else if (action === 'backups' || action === 'export') navigate('/settings', { state: { category: action === 'backups' ? 'backups' : 'export' } })
    else if (book) {
      if (action === 'writing') {
        const chapter = workspace.activeChapter ?? workspace.chapters[0]
        navigate(chapter ? `/book/${book.id}/chapter/${chapter.id}` : `/book/${book.id}`)
      } else if (action === 'wiki') openBookTab(`wiki-${book.id}`, 'wiki', 'Wiki')
      else if (action === 'maps') openBookTab(`maps-${book.id}`, 'maps', 'Maps')
      else if (action === 'history') openBookTab('verse_timeline', 'verse_timeline', 'World History')
      else if (action === 'calendar') openBookTab(`calendar-${book.id}`, 'timeline', 'Book Chronology')
    }
  }

  useEffect(() => {
    if (mapEditorFocused) setPaletteOpen(false)
  }, [mapEditorFocused])

  const sidebarVisible = panelState.sidebarOpen && !focusMode && !mapEditorFocused
  const isCompactRail = !currentBook
  const resolvedSidebarWidth = sidebarVisible
    ? (isCompactRail ? COMPACT_RAIL_WIDTH : sidebarWidth)
    : 0

  const commitSidebarWidth = (width: number) => {
    const clamped = clampSidebarWidth(width)
    try { localStorage.setItem(SIDEBAR_STORAGE_KEY, String(clamped)) } catch {}
    setPanelWidths({ sidebarWidth: clamped })
  }

  return (
    <div
      data-focus-mode={focusMode ? 'true' : undefined}
      data-map-editor-focused={mapEditorFocused ? 'true' : undefined}
      style={{ fontFamily: 'var(--theme-font-ui)' }}
      className="theme-app-shell relative flex flex-col h-full bg-surface-950 overflow-hidden"
    >
      {/* Custom title bar */}
      <TitleBar onSearch={!mapEditorFocused ? () => setPaletteOpen(true) : undefined} onTutorial={owner ? tutorial.start : undefined} tutorialPaused={tutorial.progress.status === 'in-progress'} />
      {!focusMode && !mapEditorFocused && (updateState.status === 'available' || updateState.status === 'downloaded') && updateState.availableVersion && dismissedVersion !== updateState.availableVersion && (
        <aside aria-label="App update available" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[hsl(var(--brand-green)/0.3)] bg-[hsl(var(--brand-green-bg)/0.75)] px-5 py-2 text-xs text-surface-100">
          <p className="min-w-0">
            {updateState.status === 'downloaded' ? (
              <>Update <strong className="font-semibold text-[hsl(var(--brand-green))]">v{updateState.availableVersion}</strong> is ready to install.</>
            ) : (
              <>A new version (<strong className="font-semibold text-[hsl(var(--brand-green))]">v{updateState.availableVersion}</strong>) is available on GitHub Releases.</>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {updateState.status === 'downloaded' ? (
              <button
                type="button"
                onClick={() => {
                  void installUpdate().then((res) => {
                    if (!res.success && res.error) addToast(res.error, 'error')
                  })
                }}
                className="font-semibold text-[hsl(var(--brand-green))] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
              >
                Restart &amp; Install
              </button>
            ) : updateState.canAutoInstall ? (
              <button
                type="button"
                onClick={() => {
                  void downloadUpdate().then((res) => {
                    if (!res.success && res.error) addToast(res.error, 'error')
                  })
                }}
                className="font-semibold text-[hsl(var(--brand-green))] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
              >
                Download Update
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void openReleases(updateState.downloadUrl || updateState.releaseUrl)}
                className="font-semibold text-[hsl(var(--brand-green))] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
              >
                Download from GitHub
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/settings', { state: { category: 'updates' } })}
              className="text-surface-300 underline-offset-4 hover:text-surface-100 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
            >
              Updates in Settings
            </button>
            <button
              type="button"
              onClick={dismissUpdateBanner}
              className="text-surface-400 hover:text-surface-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
            >
              Dismiss
            </button>
          </div>
        </aside>
      )}
      {owner && workspaceRoot && !tutorial.open && tutorial.progress.status === 'unseen' && (
        <aside aria-label="Getting started" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-5 py-2 text-sm text-surface-200">
          <p>New to the studio? Learn the writing and worldbuilding basics.</p>
          <div className="flex gap-3">
            <button type="button" onClick={tutorial.start} className="font-semibold text-[hsl(var(--brand-green))] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500">Start tutorial</button>
            <button type="button" onClick={tutorial.dismiss} className="text-surface-400 hover:text-surface-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500">Not now</button>
          </div>
        </aside>
      )}
      {window.api.isMock && (
        <p role="status" className="shrink-0 border-b border-[hsl(var(--studio-edge))] bg-surface-850 px-4 py-2 text-sm text-surface-200">
          Browser preview. Open the Write Your Thoughts desktop window to access your saved books.
        </p>
      )}

      {/* Main content area */}
      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* Resizable Sidebar / Compact Studio Rail */}
        <div
          hidden={mapEditorFocused}
          style={{ width: resolvedSidebarWidth }}
          className={cn(
            'overflow-hidden flex-shrink-0',
            !resizing && 'panel-transition',
            !sidebarVisible && 'opacity-0'
          )}
        >
          <Sidebar />
        </div>

        {sidebarVisible && !isCompactRail && (
          <ResizeHandle
            aria-label="Resize sidebar"
            onResize={delta => {
              setResizing(true)
              setSidebarWidth(current => clampSidebarWidth(current + delta))
            }}
            onResizeEnd={() => {
              setResizing(false)
              setSidebarWidth(current => {
                commitSidebarWidth(current)
                return current
              })
            }}
            onReset={() => {
              setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)
              commitSidebarWidth(DEFAULT_SIDEBAR_WIDTH)
            }}
          />
        )}

        {/* Primary workspace area */}
        <main className="flex-1 flex flex-col overflow-hidden min-w-0">
          <Outlet />
        </main>
      </div>

      {!mapEditorFocused && paletteOpen && (
        <SearchModal book={searchableBook} onClose={() => setPaletteOpen(false)} onTutorial={owner ? () => requestAnimationFrame(tutorial.start) : undefined} />
      )}
      <StudioTutorial open={tutorial.open} step={tutorial.progress.step} hasBook={Boolean(currentBook)} onPause={tutorial.pause} onSkip={tutorial.dismiss} onStep={tutorial.goTo} onComplete={tutorial.complete} onTry={tryTutorialStep} />
    </div>
  )
}
