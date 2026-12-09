import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useOpenBookTab } from '../../hooks/useOpenBookTab'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import {
  Library, Bot, Settings, LogOut, ChevronLeft, PanelLeft,
  Search, X, Download, Upload, Trash2, Bug, MoreHorizontal, ChevronsUpDown
} from 'lucide-react'
import { StoryEntityBadge, StoryEntityIcon } from '../ui/StoryIcons'
import { useUserStore } from '../../stores/userStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAIPreferencesStore } from '../../stores/aiPreferencesStore'
import { authService } from '../../services/authService'
import { syncNow } from '../../services/syncService'
import { flushEditorSaves } from '../../hooks/useEditorSave'
import { useToastStore } from '../../stores/toastStore'
import { cn } from '../../utils'
import Modal from '../ui/Modal'
import FeedbackModal from '../ui/FeedbackModal'
import { Button } from '../ui/primitives'
import ExportModal from '../export/ExportModal'
import ImportModal from '../import/ImportModal'
import ClearStoryContentModal from '../import/ClearStoryContentModal'
import ChapterTree from '../chapters/ChapterTree'
import EntityTree from '../world/EntityTree'
import SidebarTimeline from '../world/SidebarTimeline'
import { DragDropContext, DropResult } from '@hello-pangea/dnd'

export default function Sidebar() {
  const { user, localUser, isGuest, setUser, setLocalUser, setSettings, setGuestBookCount } = useUserStore()
  const aiEnabled = useAIPreferencesStore((state) => state.aiEnabled)
  const {
    currentBook, toggleSidebar, chapters, activeTabId, removeBook,
    characters, addCharacter, updateCharacter, removeCharacter,
    locations, addLocation, updateLocation, removeLocation,
    notes, addNote, updateNote, removeNote,
    codex, addCodex, updateCodex, removeCodex,
    setWikiSelection,
    organizations, addOrganization, updateOrganization, removeOrganization,
    worldRules, addWorldRule, updateWorldRule, removeWorldRule,
    reorderChapters, reorderEntity
  } = useWorkspaceStore()
  const openBookTab = useOpenBookTab()
  const { addToast } = useToastStore()
  const navigate = useNavigate()
  const location = useLocation()
  const { bookId } = useParams()

  const [sidebarTab, setSidebarTab] = useState<'explorer' | 'timeline'>('explorer')
  const [filterQuery, setFilterQuery] = useState('')
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [isExportOpen, setIsExportOpen] = useState(false)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [isClearContentOpen, setIsClearContentOpen] = useState(false)
  const [isDeleteBookOpen, setIsDeleteBookOpen] = useState(false)
  const [isDeletingBook, setIsDeletingBook] = useState(false)
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false)
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [showBookMenu, setShowBookMenu] = useState(false)
  const [bookMenuCoords, setBookMenuCoords] = useState<{ top: number; left: number } | null>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const profilePopoverRef = useRef<HTMLDivElement>(null)
  const bookMenuRef = useRef<HTMLDivElement>(null)
  const bookMenuPopoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showProfileMenu && !showBookMenu) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        showProfileMenu &&
        profileMenuRef.current &&
        !profileMenuRef.current.contains(target) &&
        (!profilePopoverRef.current || !profilePopoverRef.current.contains(target))
      ) {
        setShowProfileMenu(false)
      }
      if (
        showBookMenu &&
        bookMenuRef.current &&
        !bookMenuRef.current.contains(target) &&
        (!bookMenuPopoverRef.current || !bookMenuPopoverRef.current.contains(target))
      ) {
        setShowBookMenu(false)
      }
    }
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowProfileMenu(false)
        setShowBookMenu(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [showProfileMenu, showBookMenu])

  const confirmSignOut = async () => {
    setIsLoggingOut(true)
    try {
      if (!await flushEditorSaves()) {
        setIsLoggingOut(false)
        return
      }
      if (isGuest) {
        authService.exitGuestMode()
        setUser(null)
        setLocalUser(null)
        setSettings(null)
        setGuestBookCount(0)
        setIsLoggingOut(false)
        setShowLogoutConfirm(false)
        navigate('/login')
        return
      }
      await syncNow()
      await authService.signOut()
      window.location.reload()
    } catch {
      addToast('Failed to sign out', 'error')
      setIsLoggingOut(false)
      setShowLogoutConfirm(false)
    }
  }

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return
    if (result.source.droppableId !== result.destination.droppableId) return
    const { source, destination } = result
    if (source.index === destination.index) return
    const type = source.droppableId
    if (type === 'chapters') {
      reorderChapters(source.index, destination.index)
    } else {
      const typeMap: Record<string, { stateKey: any; table: string }> = {
        character: { stateKey: 'characters', table: 'characters' },
        location: { stateKey: 'locations', table: 'locations' },
        organization: { stateKey: 'organizations', table: 'organizations' },
        world_rule: { stateKey: 'worldRules', table: 'world_rules' },
        codex: { stateKey: 'codex', table: 'codex' },
        wiki: { stateKey: 'wiki', table: 'wiki' },
        note: { stateKey: 'notes', table: 'notes' }
      }
      const mapping = typeMap[type]
      if (mapping) reorderEntity(mapping.stateKey, mapping.table, source.index, destination.index)
    }
  }

  const trimmedFilter = filterQuery.trim().toLowerCase()
  const isLibraryActive = !bookId && location.pathname === '/'
  const displayName = user?.user_metadata?.display_name || user?.email || 'Writer'
  const isSettingsActive = location.pathname === '/settings'

  const renderProfileMenu = (positionClass: string) => {
    if (!showProfileMenu) return null
    const menu = (
      <div
        ref={profilePopoverRef}
        role="menu"
        aria-label="Account menu"
        className={cn(
          'z-[120] w-56 overflow-hidden rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1.5 shadow-xl',
          positionClass
        )}
      >
        <div className="border-b border-[hsl(var(--studio-edge))] px-2.5 py-2">
          <p className="truncate text-xs font-semibold text-surface-100">{displayName}</p>
          {user?.email && user.email !== displayName && (
            <p className="truncate text-[11px] text-surface-400">{user.email}</p>
          )}
        </div>

        <div className="py-1">
          <button
            id="nav-settings"
            type="button"
            role="menuitem"
            aria-current={isSettingsActive ? 'page' : undefined}
            onClick={() => {
              setShowProfileMenu(false)
              navigate('/settings')
            }}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors',
              isSettingsActive
                ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))] font-semibold'
                : 'text-surface-200 hover:bg-surface-850'
            )}
          >
            <Settings className="h-3.5 w-3.5 shrink-0" />
            <span>Settings</span>
          </button>
        </div>

        <div className="border-t border-[hsl(var(--studio-edge))] pt-1">
          <button
            id="nav-signout"
            type="button"
            role="menuitem"
            onClick={() => {
              setShowProfileMenu(false)
              setShowLogoutConfirm(true)
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-danger-500 transition-colors hover:bg-danger-500/10"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>{isGuest ? 'Switch / Connect Account' : 'Sign Out'}</span>
          </button>
        </div>
      </div>
    )
    if (positionClass.includes('fixed') && typeof document !== 'undefined') {
      return createPortal(menu, document.body)
    }
    return menu
  }

  if (!currentBook) {
    return (
      <aside
        aria-label="Studio navigation"
        className="theme-sidebar flex h-full w-full flex-col items-center justify-between border-r border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-header))] py-3"
        style={{ fontFamily: 'var(--theme-font-ui)' }}
      >
        <div className="flex w-full flex-col items-center gap-2">
          {/* Top Navigation Rail */}
          <button
            id="nav-dashboard"
            type="button"
            onClick={() => navigate('/')}
            title="Library Shelves"
            aria-label="Library Shelves"
            aria-current={isLibraryActive ? 'page' : undefined}
            className={cn(
              'relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
              isLibraryActive
                ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))] shadow-sm'
                : 'text-surface-400 hover:bg-surface-850 hover:text-surface-100'
            )}
          >
            {isLibraryActive && (
              <span
                aria-hidden="true"
                className="absolute -left-2.5 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[hsl(var(--brand-green))]"
              />
            )}
            <Library className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Bottom Utility Stack */}
        <div className="flex w-full flex-col items-center gap-2">
          <div aria-hidden="true" className="mb-0.5 h-px w-6 bg-[hsl(var(--studio-edge))]" />

          {aiEnabled && (
            <button
              id="nav-ai-chat"
              type="button"
              onClick={() => navigate('/ai-chat')}
              title="AI Chat"
              aria-label="AI Chat"
              aria-current={location.pathname === '/ai-chat' ? 'page' : undefined}
              className={cn(
                'relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
                location.pathname === '/ai-chat'
                  ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))] shadow-sm'
                  : 'text-surface-400 hover:bg-surface-850 hover:text-surface-100'
              )}
            >
              {location.pathname === '/ai-chat' && (
                <span
                  aria-hidden="true"
                  className="absolute -left-2.5 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[hsl(var(--brand-green))]"
                />
              )}
              <Bot className="h-[18px] w-[18px]" />
            </button>
          )}

          <button
            id="nav-feedback"
            type="button"
            onClick={() => setIsFeedbackOpen(true)}
            title="Send Feedback / Report Bug"
            aria-label="Send Feedback / Report Bug"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100"
          >
            <Bug className="h-4 w-4" />
          </button>

          <div ref={profileMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowProfileMenu((prev) => !prev)}
              title={`${displayName} — Settings & Account`}
              aria-label="Account menu"
              aria-haspopup="menu"
              aria-expanded={showProfileMenu}
              className={cn(
                'flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border bg-[hsl(var(--brand-green))] shadow-sm transition-all hover:scale-105',
                showProfileMenu || isSettingsActive
                  ? 'border-[hsl(var(--brand-green))] ring-2 ring-[hsl(var(--brand-green)/0.35)]'
                  : 'border-[hsl(var(--studio-edge))]'
              )}
            >
              {localUser?.avatar_url ? (
                <img src={localUser.avatar_url} alt={displayName} className="h-full w-full object-cover" />
              ) : (
                <span className="text-[11px] font-bold uppercase text-white dark:text-surface-950">
                  {user?.email?.[0] ?? 'U'}
                </span>
              )}
            </button>

            {renderProfileMenu('fixed bottom-3 left-[68px]')}
          </div>
        </div>

        {/* Logout Confirmation Modal */}
        <Modal
          isOpen={showLogoutConfirm}
          onClose={() => !isLoggingOut && setShowLogoutConfirm(false)}
          title={isGuest ? 'Switch or Connect Account' : 'Confirm Logout'}
          size="sm"
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-surface-300">
              {isGuest
                ? 'Your local books stay safely saved on this device. Return to the start screen to switch or connect an optional cloud account?'
                : "Are you sure you want to log out? We'll make sure all your recent changes are safely synced to the cloud first."}
            </p>
            <div className="mt-2 flex justify-end gap-3">
              <Button variant="secondary" size="md" onClick={() => setShowLogoutConfirm(false)} disabled={isLoggingOut}>
                Cancel
              </Button>
              <Button variant={isGuest ? 'primary' : 'danger'} size="md" onClick={confirmSignOut} disabled={isLoggingOut}>
                {isLoggingOut ? (isGuest ? 'Saving…' : 'Syncing…') : isGuest ? 'Switch Account' : 'Log Out'}
              </Button>
            </div>
          </div>
        </Modal>

        <FeedbackModal
          isOpen={isFeedbackOpen}
          onClose={() => setIsFeedbackOpen(false)}
        />
      </aside>
    )
  }

  const totalBookWords = chapters.reduce((sum, ch) => sum + (ch.word_count || 0), 0)
  const isWikiActive = Boolean(currentBook && activeTabId === `wiki-${currentBook.id}`)
  const isMapsActive = Boolean(currentBook && activeTabId === `maps-${currentBook.id}`)
  const isRelationshipsActive = activeTabId === 'relationships'
  const isWorldHistoryActive = activeTabId === 'verse_timeline'
  const isStoryIntelActive = Boolean(currentBook && activeTabId === currentBook.id)

  return (
    <div
      className="theme-sidebar flex h-full w-full flex-col border-r border-[hsl(var(--studio-edge))] bg-surface-900"
      style={{ fontFamily: 'var(--theme-font-ui)' }}
    >
      {/* Header */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[hsl(var(--studio-edge))] bg-surface-900 px-2.5">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-1 text-xs font-semibold text-surface-400 transition-colors hover:text-[hsl(var(--brand-green))]"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          All Books
        </button>
        <div className="flex items-center gap-1">
          <div ref={bookMenuRef} className="relative">
            <button
              type="button"
              onClick={(e) => {
                if (showBookMenu) {
                  setShowBookMenu(false)
                  return
                }
                const rect = e.currentTarget.getBoundingClientRect()
                setBookMenuCoords({
                  top: rect.bottom + 6,
                  left: Math.max(8, Math.min(rect.right - 208, window.innerWidth - 216)),
                })
                setShowBookMenu(true)
              }}
              title="Book actions (Import, Export, Clear)"
              aria-label="Book actions"
              aria-haspopup="menu"
              aria-expanded={showBookMenu}
              className={cn(
                'rounded p-1 transition-colors',
                showBookMenu
                  ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                  : 'text-surface-500 hover:bg-surface-850 hover:text-surface-200'
              )}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {showBookMenu && bookMenuCoords && typeof document !== 'undefined' && createPortal(
              <div
                ref={bookMenuPopoverRef}
                role="menu"
                aria-label="Book actions"
                style={{ top: bookMenuCoords.top, left: bookMenuCoords.left }}
                className="fixed z-[120] w-52 overflow-hidden rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowBookMenu(false)
                    setIsImportOpen(true)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-surface-200 transition-colors hover:bg-surface-850"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0 text-surface-400" />
                  <span>Import Files / Campfire</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowBookMenu(false)
                    setIsExportOpen(true)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-surface-200 transition-colors hover:bg-surface-850"
                >
                  <Download className="h-3.5 w-3.5 shrink-0 text-surface-400" />
                  <span>Export Book</span>
                </button>
                <div className="my-1 border-t border-[hsl(var(--studio-edge))]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowBookMenu(false)
                    setIsClearContentOpen(true)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-danger-500 transition-colors hover:bg-danger-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Clear Story Content</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowBookMenu(false)
                    setIsDeleteBookOpen(true)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-danger-500 transition-colors hover:bg-danger-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Delete Book</span>
                </button>
              </div>,
              document.body
            )}
          </div>
          <button
            id="sidebar-toggle"
            type="button"
            onClick={toggleSidebar}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            className="rounded p-1 text-surface-500 transition-colors hover:bg-surface-850 hover:text-surface-200"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Active Book Context Banner */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-header)/0.65)] px-3 py-2">
        <p className="min-w-0 flex-1 truncate font-serif text-xs font-bold text-surface-100" title={currentBook.title}>
          {currentBook.title}
        </p>
        <span className="shrink-0 rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-surface-400">
          {totalBookWords.toLocaleString()}w
        </span>
      </div>

      {/* Main content */}
      <div className="flex flex-1 flex-col overflow-hidden min-h-0">
            {/* Explorer / Calendar tabs */}
            <div className="flex shrink-0 items-center border-b border-[hsl(var(--studio-edge))]">
              <button
                type="button"
                onClick={() => setSidebarTab('explorer')}
                className={cn(
                  'flex-1 border-b-2 py-2 text-[10px] font-bold uppercase tracking-[0.09em] transition-colors',
                  sidebarTab === 'explorer'
                    ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                    : 'border-transparent text-surface-400 hover:text-surface-200'
                )}
              >
                Explorer
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('timeline')}
                title="Calendar — story days & chapter dates"
                className={cn(
                  'flex-1 border-b-2 py-2 text-[10px] font-bold uppercase tracking-[0.09em] transition-colors',
                  sidebarTab === 'timeline'
                    ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                    : 'border-transparent text-surface-400 hover:text-surface-200'
                )}
              >
                Calendar
              </button>
            </div>

            {/* Pinned Quick Filter */}
            {sidebarTab === 'explorer' && (
              <div className="shrink-0 border-b border-[hsl(var(--studio-edge)/0.6)] px-2.5 py-2">
                <div className="flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2 py-1 focus-within:border-[hsl(var(--brand-green))]">
                  <Search className="h-3 w-3 shrink-0 text-surface-500" aria-hidden="true" />
                  <input
                    type="text"
                    value={filterQuery}
                    onChange={e => setFilterQuery(e.target.value)}
                    placeholder="Filter chapters & lore…"
                    aria-label="Filter chapters and worldbuilding"
                    className="min-w-0 flex-1 bg-transparent text-xs text-surface-100 placeholder:text-surface-500 focus:outline-none"
                  />
                  {filterQuery && (
                    <button
                      type="button"
                      onClick={() => setFilterQuery('')}
                      aria-label="Clear filter"
                      className="rounded p-0.5 text-surface-500 hover:text-surface-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="relative flex-1 overflow-y-auto overflow-x-hidden">
              {sidebarTab === 'explorer' ? (
                <DragDropContext onDragEnd={handleDragEnd}>
                  <div className="pb-4">
                    {/* Zone 1: Manuscript */}
                    <ChapterTree book={currentBook} filterQuery={filterQuery} />

                    {/* Zone 2: Story Studios */}
                    {(!trimmedFilter ||
                      'wiki'.includes(trimmedFilter) ||
                      'encyclopedia'.includes(trimmedFilter) ||
                      'maps'.includes(trimmedFilter) ||
                      'atlas'.includes(trimmedFilter) ||
                      'relationships'.includes(trimmedFilter) ||
                      'world history'.includes(trimmedFilter) ||
                      'timeline record'.includes(trimmedFilter) ||
                      (aiEnabled && 'story intelligence'.includes(trimmedFilter))) && (
                      <div className="mt-3 border-t border-[hsl(var(--studio-edge)/0.7)] px-2.5 pt-2.5">
                        <p className="px-2 pb-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-surface-500">
                          Story Studios
                        </p>
                        <div className="flex flex-col gap-0.5">
                          {(!trimmedFilter || 'wiki'.includes(trimmedFilter) || 'encyclopedia'.includes(trimmedFilter)) && (
                            <button
                              type="button"
                              title="Story Wiki — Unified searchable encyclopedia of all book lore"
                              onClick={() => {
                                if (isWikiActive) setWikiSelection(null)
                                openBookTab(`wiki-${currentBook.id}`, 'wiki', 'Wiki')
                              }}
                              className={cn(
                                'flex w-full items-center gap-2 rounded-md border-l-2 px-2 py-1.5 text-left text-[12.5px] transition-colors',
                                isWikiActive
                                  ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]'
                                  : 'border-transparent font-medium text-surface-300 hover:bg-surface-850 hover:text-surface-100'
                              )}
                            >
                              <StoryEntityIcon kind="wiki" className="h-4 w-4 shrink-0" />
                              <span className="truncate">Wiki</span>
                            </button>
                          )}

                          {(!trimmedFilter || 'maps'.includes(trimmedFilter) || 'atlas'.includes(trimmedFilter)) && (
                            <button
                              type="button"
                              onClick={() => openBookTab(`maps-${currentBook.id}`, 'maps', 'Maps')}
                              className={cn(
                                'flex w-full items-center gap-2 rounded-md border-l-2 px-2 py-1.5 text-left text-[12.5px] transition-colors',
                                isMapsActive
                                  ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]'
                                  : 'border-transparent font-medium text-surface-300 hover:bg-surface-850 hover:text-surface-100'
                              )}
                            >
                              <StoryEntityIcon kind="maps" className="h-4 w-4 shrink-0" />
                              <span className="truncate">Maps</span>
                            </button>
                          )}

                          {(!trimmedFilter || 'relationships'.includes(trimmedFilter)) && (
                            <button
                              type="button"
                              onClick={() => openBookTab('relationships', 'relationship_manager', 'Relationships')}
                              className={cn(
                                'flex w-full items-center gap-2 rounded-md border-l-2 px-2 py-1.5 text-left text-[12.5px] transition-colors',
                                isRelationshipsActive
                                  ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]'
                                  : 'border-transparent font-medium text-surface-300 hover:bg-surface-850 hover:text-surface-100'
                              )}
                            >
                              <StoryEntityIcon kind="relationship_manager" className="h-4 w-4 shrink-0" />
                              <span className="truncate">Relationships</span>
                            </button>
                          )}

                          {(!trimmedFilter || 'world history'.includes(trimmedFilter) || 'timeline record'.includes(trimmedFilter)) && (
                            <button
                              type="button"
                              title="World History — Date Card Timeline"
                              onClick={() => openBookTab('verse_timeline', 'verse_timeline', 'World History')}
                              className={cn(
                                'flex w-full items-center gap-2 rounded-md border-l-2 px-2 py-1.5 text-left text-[12.5px] transition-colors',
                                isWorldHistoryActive
                                  ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]'
                                  : 'border-transparent font-medium text-surface-300 hover:bg-surface-850 hover:text-surface-100'
                              )}
                            >
                              <StoryEntityIcon kind="verse_timeline" className="h-4 w-4 shrink-0" />
                              <span className="truncate">World History</span>
                            </button>
                          )}

                          {aiEnabled && (!trimmedFilter || 'story intelligence'.includes(trimmedFilter)) && (
                            <button
                              type="button"
                              onClick={() => openBookTab(currentBook.id, 'story_intelligence', 'Story Intelligence')}
                              className={cn(
                                'flex w-full items-center gap-2 rounded-md border-l-2 px-2 py-1.5 text-left text-[12.5px] transition-colors',
                                isStoryIntelActive
                                  ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]'
                                  : 'border-transparent font-medium text-surface-300 hover:bg-surface-850 hover:text-surface-100'
                              )}
                            >
                              <StoryEntityIcon kind="story_intelligence" className="h-4 w-4 shrink-0" />
                              <span className="truncate">Story Intelligence</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Zone 3: Story Bible */}
                    <div className="mt-3 border-t border-[hsl(var(--studio-edge)/0.7)] pt-2.5">
                      <p className="px-4 pb-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-surface-500">
                        Story Bible
                      </p>

                      <EntityTree
                        title="Characters" type="character" filterQuery={filterQuery}
                        icon={<StoryEntityBadge kind="character" />}
                        items={characters.map(c => ({ id: c.id, title: c.name }))}
                        emptyMessage="No characters yet."
                        onCreate={async (title) => { const char = await window.api.characters.create({ bookId: currentBook.id, name: title }) as any; addCharacter(char); openBookTab(char.id, 'character', char.name); addToast('Character created', 'success') }}
                        onRename={async (id, title) => { const char = await window.api.characters.update({ id, name: title }); updateCharacter(char as any); addToast('Character renamed', 'success') }}
                        onDelete={async (id) => { await window.api.characters.delete(id); removeCharacter(id); addToast('Character deleted', 'info') }}
                      />

                      <EntityTree
                        title="Locations" type="location" filterQuery={filterQuery}
                        icon={<StoryEntityBadge kind="location" />}
                        items={locations.map(l => ({ id: l.id, title: l.name }))}
                        emptyMessage="No locations yet."
                        onCreate={async (title) => { const loc = await window.api.locations.create({ bookId: currentBook.id, name: title }) as any; addLocation(loc); openBookTab(loc.id, 'location', loc.name); addToast('Location created', 'success') }}
                        onRename={async (id, title) => { const loc = await window.api.locations.update({ id, name: title }); updateLocation(loc as any); addToast('Location renamed', 'success') }}
                        onDelete={async (id) => { await window.api.locations.delete(id); removeLocation(id); addToast('Location deleted', 'info') }}
                      />

                      <EntityTree
                        title="Organizations" type="organization" filterQuery={filterQuery}
                        icon={<StoryEntityBadge kind="organization" />}
                        items={organizations.map(o => ({ id: o.id, title: o.title }))}
                        emptyMessage="No organizations yet." singularTitle="Organization"
                        onCreate={async (title) => { const item = await window.api.organizations.create({ bookId: currentBook.id, title }) as any; addOrganization(item); openBookTab(item.id, 'organization', item.title); addToast('Organization created', 'success') }}
                        onRename={async (id, title) => { const item = await window.api.organizations.update({ id, title }); updateOrganization(item as any); addToast('Organization renamed', 'success') }}
                        onDelete={async (id) => { await window.api.organizations.delete(id); removeOrganization(id); addToast('Organization deleted', 'info') }}
                      />

                      <EntityTree
                        title="World Rules" type="world_rule" filterQuery={filterQuery}
                        icon={<StoryEntityBadge kind="world_rule" />}
                        items={worldRules.map(w => ({ id: w.id, title: w.title }))}
                        emptyMessage="No rules yet." singularTitle="World Rule"
                        onCreate={async (title) => { const item = await window.api.worldRules.create({ bookId: currentBook.id, title }) as any; addWorldRule(item); openBookTab(item.id, 'world_rule', item.title); addToast('Rule created', 'success') }}
                        onRename={async (id, title) => { const item = await window.api.worldRules.update({ id, title }); updateWorldRule(item as any); addToast('Rule renamed', 'success') }}
                        onDelete={async (id) => { await window.api.worldRules.delete(id); removeWorldRule(id); addToast('Rule deleted', 'info') }}
                      />

                      <EntityTree
                        title="Codex" type="codex" filterQuery={filterQuery}
                        icon={<StoryEntityBadge kind="codex" />}
                        items={codex.map(c => ({ id: c.id, title: c.title }))}
                        emptyMessage="No codex entries yet." singularTitle="Codex Entry"
                        onCreate={async (title) => { const item = await window.api.codex.create({ bookId: currentBook.id, title }) as any; addCodex(item); openBookTab(item.id, 'codex', item.title); addToast('Codex entry created', 'success') }}
                        onRename={async (id, title) => { const item = await window.api.codex.update({ id, title }); updateCodex(item as any); addToast('Codex entry renamed', 'success') }}
                        onDelete={async (id) => { await window.api.codex.delete(id); removeCodex(id); addToast('Codex entry deleted', 'info') }}
                      />

                      <EntityTree
                        title="Notes" type="note" filterQuery={filterQuery}
                        icon={<StoryEntityBadge kind="note" />}
                        items={notes.map(n => ({ id: n.id, title: n.title }))}
                        emptyMessage="No notes yet."
                        onCreate={async (title) => { const note = await window.api.notes.create({ bookId: currentBook.id, title }) as any; addNote(note); openBookTab(note.id, 'note', note.title); addToast('Note created', 'success') }}
                        onRename={async (id, title) => { const note = await window.api.notes.update({ id, title }); updateNote(note as any); addToast('Note renamed', 'success') }}
                        onDelete={async (id) => { await window.api.notes.delete(id); removeNote(id); addToast('Note deleted', 'info') }}
                      />
                    </div>
                  </div>
                </DragDropContext>
              ) : (
                <SidebarTimeline />
              )}
            </div>
      </div>

      {/* Compact Editorial Footer Dock */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-header))] px-2.5 py-2">
        <div ref={profileMenuRef} className="relative min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setShowProfileMenu((prev) => !prev)}
            aria-label="Account menu"
            aria-haspopup="menu"
            aria-expanded={showProfileMenu}
            title={`${displayName} — Settings & Account`}
            className={cn(
              'flex w-full min-w-0 items-center gap-2 rounded-lg px-1 py-0.5 text-left transition-colors hover:bg-surface-850',
              showProfileMenu && 'bg-surface-850'
            )}
          >
            <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--brand-green))]">
              {localUser?.avatar_url ? (
                <img src={localUser.avatar_url} alt={displayName} className="h-full w-full object-cover" />
              ) : (
                <span className="text-[10px] font-bold uppercase text-white dark:text-surface-950">
                  {user?.email?.[0] ?? 'U'}
                </span>
              )}
            </div>
            <span className="min-w-0 flex-1 truncate text-xs font-medium text-surface-300">
              {displayName}
            </span>
            <ChevronsUpDown className="h-3 w-3 shrink-0 text-surface-500 opacity-70" aria-hidden="true" />
          </button>

          {renderProfileMenu('fixed bottom-12 left-2.5')}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {aiEnabled && (
            <button
              id="nav-ai-chat"
              type="button"
              aria-label="AI Chat"
              title="AI Chat"
              aria-current={location.pathname === '/ai-chat' ? 'page' : undefined}
              onClick={() => navigate('/ai-chat')}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-md transition-colors',
                location.pathname === '/ai-chat'
                  ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                  : 'text-surface-400 hover:bg-surface-850 hover:text-surface-100'
              )}
            >
              <Bot className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            id="nav-feedback"
            type="button"
            aria-label="Send Feedback / Report Bug"
            title="Send Feedback / Report Bug"
            onClick={() => setIsFeedbackOpen(true)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100"
          >
            <Bug className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Logout Confirmation Modal */}
      <Modal
        isOpen={showLogoutConfirm}
        onClose={() => !isLoggingOut && setShowLogoutConfirm(false)}
        title={isGuest ? 'Switch or Connect Account' : 'Confirm Logout'}
        size="sm"
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-surface-300">
            {isGuest
              ? 'Your local books stay safely saved on this device. Return to the start screen to switch or connect an optional cloud account?'
              : "Are you sure you want to log out? We'll make sure all your recent changes are safely synced to the cloud first."}
          </p>
          <div className="mt-2 flex justify-end gap-3">
            <Button variant="secondary" size="md" onClick={() => setShowLogoutConfirm(false)} disabled={isLoggingOut}>
              Cancel
            </Button>
            <Button variant={isGuest ? 'primary' : 'danger'} size="md" onClick={confirmSignOut} disabled={isLoggingOut}>
              {isLoggingOut ? (isGuest ? 'Saving…' : 'Syncing…') : isGuest ? 'Switch Account' : 'Log Out'}
            </Button>
          </div>
        </div>
      </Modal>

      {currentBook && (
        <ExportModal
          isOpen={isExportOpen}
          onClose={() => setIsExportOpen(false)}
          book={currentBook}
        />
      )}

      <ImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        currentBook={currentBook}
        onImportComplete={(res) => {
          if (res.createdBook) {
            navigate(`/book/${res.createdBook.id}`)
          }
        }}
      />

      <ClearStoryContentModal
        isOpen={isClearContentOpen}
        onClose={() => setIsClearContentOpen(false)}
        book={currentBook}
      />

      {currentBook && (
        <Modal
          isOpen={isDeleteBookOpen}
          onClose={() => !isDeletingBook && setIsDeleteBookOpen(false)}
          title="Move Book to Recycle Bin"
          size="sm"
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-surface-300">
              Move &ldquo;{currentBook.title}&rdquo; to the Recycle Bin? Its chapters, maps, timelines, and Story Bible records will be preserved so you can restore it anytime from Settings → Recycle Bin.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="md" onClick={() => setIsDeleteBookOpen(false)} disabled={isDeletingBook}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="md"
                disabled={isDeletingBook}
                onClick={async () => {
                  setIsDeletingBook(true)
                  const deletedBook = currentBook
                  try {
                    await window.api.books.delete(deletedBook.id)
                    removeBook(deletedBook.id)
                    setIsDeleteBookOpen(false)
                    addToast(`Moved "${deletedBook.title}" to Recycle Bin`, 'info', 7000, {
                      label: 'Undo',
                      onClick: async () => {
                        try {
                          const restored = await window.api.books.restore(deletedBook.id)
                          if (!restored || !user?.id) return
                          const refreshed = (await window.api.books.getAll(user.id)) as any[]
                          useWorkspaceStore.getState().setBooks(refreshed || [])
                          addToast(`Restored "${deletedBook.title}"`, 'success')
                          if (!isGuest && navigator.onLine) {
                            import('../../services/syncService').then(({ syncService }) => {
                              syncService.processSyncQueue().catch((e) => console.error('Cloud sync after undo failed', e))
                            })
                          }
                        } catch {
                          addToast(`Could not restore "${deletedBook.title}"`, 'error')
                        }
                      },
                    })
                    navigate('/')
                  } finally {
                    setIsDeletingBook(false)
                  }
                }}
              >
                {isDeletingBook ? 'Moving…' : 'Move to Recycle Bin'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
      />
    </div>
  )
}
