import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Archive,
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Flame,
  Library,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Target,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react'
import { useUserStore } from '../../stores/userStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useThemeStore } from '../../stores/themeStore'
import { useToastStore } from '../../stores/toastStore'
import { cn } from '../../utils'
import Modal from '../../components/ui/Modal'
import ImportModal from '../../components/import/ImportModal'
import { ThemeFrameOverlay, ThemeMiniFlourish } from '../../components/ui/ThemeFrameOverlay'
import { Button, Input, Textarea } from '../../components/ui/primitives'
import ShelfRow from '../../components/dashboard/ShelfRow'
import BookInspectDrawer from '../../components/dashboard/BookInspectDrawer'
import {
  SHELF_THEME_ORDER,
  SHELF_THEMES,
  addCustomShelf,
  deleteCustomShelf,
  loadShelfState,
  moveBookBetweenShelves,
  reconcileShelfState,
  renameCustomShelf,
  resolveShelfTheme,
  saveShelfState,
  type BookCoverStyleId,
  type DashboardShelfState,
  type ShelfThemeId,
  type ShelfViewMode,
} from '../../components/dashboard/shelfTypes'
import type { Book } from '../../types'
import { uploadImage, deleteImage } from '../../services/storageService'
import { DASHBOARD_COVER_EVENT, getDashboardCover } from '../../services/dashboardBackground'
import { createSampleWorld } from '../../services/sampleWorld'
import './Dashboard.css'

function todayKey() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export default function Dashboard() {
  const { user, localUser, isGuest } = useUserStore()
  const {
    activeThemeId: activeWorkspaceThemeId,
    mode: workspaceThemeMode,
    customThemes,
    previewTheme,
    previewMode,
    syncBookshelfTheme,
    setSyncBookshelfTheme,
  } = useThemeStore()
  const { books, setBooks, addBook, updateBook, removeBook } = useWorkspaceStore()
  const { addToast } = useToastStore()
  const navigate = useNavigate()
  const bookCoverInputRef = useRef<HTMLInputElement>(null)
  const pendingBookCoverIdRef = useRef<string | null>(null)

  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [dashboardCover, setDashboardCover] = useState<string>(() =>
    getDashboardCover(user?.id, user?.user_metadata?.dashboard_cover)
  )
  const [title, setTitle] = useState('')
  const [newBookAuthor, setNewBookAuthor] = useState('')
  const [genre, setGenre] = useState('')
  const [description, setDescription] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [isCreatingSample, setIsCreatingSample] = useState(false)

  // Bookcase state (persisted locally per user)
  const [shelfState, setShelfState] = useState<DashboardShelfState>(() =>
    loadShelfState(user?.id, books)
  )
  const loadedUserIdRef = useRef<string | undefined>(user?.id)
  const [searchQuery, setSearchQuery] = useState('')
  const [isAddingShelf, setIsAddingShelf] = useState(false)
  const [newShelfName, setNewShelfName] = useState('')
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null)
  const [draggedBookId, setDraggedBookId] = useState<string | null>(null)
  const [showShelfMenu, setShowShelfMenu] = useState(false)
  const shelfMenuRef = useRef<HTMLDivElement>(null)
  const [booksLoaded, setBooksLoaded] = useState(() => books.length > 0)

  useEffect(() => {
    const userId = user?.id
    if (!userId) return
    let active = true
    window.api.books
      .getAll(userId)
      .then((fetched: unknown) => {
        if (!active) return
        const nextBooks = (fetched as Book[]) ?? []
        setBooks(nextBooks)
        setShelfState(loadShelfState(userId, nextBooks))
      })
      .catch((err: unknown) => {
        console.error('Failed to load dashboard books:', err)
      })
      .finally(() => {
        if (active) setBooksLoaded(true)
      })
    return () => {
      active = false
    }
  }, [user?.id, setBooks])

  useEffect(() => {
    if (!showShelfMenu) return
    const handleOutside = (e: MouseEvent) => {
      if (shelfMenuRef.current && !shelfMenuRef.current.contains(e.target as Node)) {
        setShowShelfMenu(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowShelfMenu(false)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [showShelfMenu])

  useEffect(() => {
    if (loadedUserIdRef.current !== user?.id) {
      loadedUserIdRef.current = user?.id
      setShelfState(loadShelfState(user?.id, books))
    }
  }, [user?.id, books])

  useEffect(() => {
    if (!booksLoaded) return
    setShelfState((prev) => reconcileShelfState(prev, books))
  }, [books, booksLoaded])

  useEffect(() => {
    if (!booksLoaded) return
    saveShelfState(user?.id, shelfState)
  }, [user?.id, shelfState, booksLoaded])

  // Daily Goal Stats with calendar rollover check
  const [dailyGoal, setDailyGoal] = useState(
    () => parseInt(localStorage.getItem('dailyGoal') || '1000', 10) || 1000
  )
  const [editingGoal, setEditingGoal] = useState(false)
  const [goalDraft, setGoalDraft] = useState(String(dailyGoal))
  const [dailyProgress] = useState(() => {
    const lastDate = localStorage.getItem('wyt-daily-date')
    if (lastDate && lastDate !== todayKey()) return 0
    return parseInt(localStorage.getItem('dailyProgress') || '0', 10) || 0
  })
  const [streak] = useState(() => parseInt(localStorage.getItem('streak') || '0', 10) || 0)

  const bookMap = useMemo(() => new Map(books.map((book) => [book.id, book])), [books])
  const selectedBook = selectedBookId ? bookMap.get(selectedBookId) ?? null : null
  const activeWorkspaceTheme = useMemo(
    () =>
      previewTheme ??
      useThemeStore.getState().getAllThemes().find((t) => t.id === activeWorkspaceThemeId) ??
      null,
    [previewTheme, activeWorkspaceThemeId, customThemes]
  )
  const effectiveWorkspaceMode = previewMode ?? workspaceThemeMode
  const activeTheme = useMemo(
    () => resolveShelfTheme(shelfState.theme, { isDarkMode: effectiveWorkspaceMode === 'dark' }),
    [shelfState.theme, effectiveWorkspaceMode]
  )

  useEffect(() => {
    if (!booksLoaded || !syncBookshelfTheme) return
    if (shelfState.theme !== 'global') {
      setShelfState((prev) => ({ ...prev, theme: 'global' }))
    }
  }, [booksLoaded, syncBookshelfTheme, shelfState.theme])
  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredShelves = useMemo(() => {
    return shelfState.shelves.map((shelf) => {
      const allShelfBooks = shelf.bookIds
        .map((id) => bookMap.get(id))
        .filter((book): book is Book => Boolean(book))
      if (!normalizedQuery) {
        return {
          shelf,
          books: allShelfBooks,
          totalBooks: allShelfBooks.length,
        }
      }
      const matching = allShelfBooks.filter((book) => {
        return (
          book.title.toLowerCase().includes(normalizedQuery) ||
          (book.genre || '').toLowerCase().includes(normalizedQuery) ||
          (book.description || '').toLowerCase().includes(normalizedQuery)
        )
      })
      return {
        shelf,
        books: matching,
        totalBooks: allShelfBooks.length,
      }
    })
  }, [shelfState.shelves, bookMap, normalizedQuery])

  const totalMatchingBooks = useMemo(
    () => filteredShelves.reduce((sum, entry) => sum + entry.books.length, 0),
    [filteredShelves]
  )

  const selectedBookShelfId = useMemo(() => {
    if (!selectedBookId) return shelfState.shelves[0]?.id || 'library'
    return (
      shelfState.shelves.find((s) => s.bookIds.includes(selectedBookId))?.id ||
      shelfState.shelves[0]?.id ||
      'library'
    )
  }, [selectedBookId, shelfState.shelves])

  const openBook = (book: Book) => {
    navigate(`/book/${book.id}`)
  }

  const saveGoal = () => {
    const parsed = Math.max(100, Math.min(20000, parseInt(goalDraft, 10) || 1000))
    setDailyGoal(parsed)
    setGoalDraft(String(parsed))
    localStorage.setItem('dailyGoal', String(parsed))
    setEditingGoal(false)
  }

  const handleCreate = async () => {
    if (!user || !title.trim()) return
    setIsCreating(true)
    try {
      const book = (await window.api.books.create({
        userId: user.id,
        title: title.trim(),
        authorName: newBookAuthor.trim(),
        genre,
        description,
      })) as Book
      addBook(book)
      addToast(`"${title}" created!`, 'success')
      setIsCreateOpen(false)
      setTitle('')
      setNewBookAuthor('')
      setGenre('')
      setDescription('')
      try {
        const firstChapter = (await window.api.chapters.create({
          bookId: book.id,
          title: 'Chapter 1',
        })) as { id: string }
        navigate(`/book/${book.id}/chapter/${firstChapter.id}`)
      } catch {
        openBook(book)
      }
    } catch {
      addToast('Failed to create book', 'error')
    } finally {
      setIsCreating(false)
    }
  }

  const handleCreateSampleWorld = async () => {
    if (!user || isCreatingSample) return
    setIsCreatingSample(true)
    try {
      const sampleBook = await createSampleWorld(user.id)
      addBook(sampleBook)
      addToast(`Sample world "${sampleBook.title}" ready to explore!`, 'success')
      openBook(sampleBook)
    } catch (err) {
      console.error('Failed to create sample world:', err)
      addToast('Could not generate the sample world.', 'error')
    } finally {
      setIsCreatingSample(false)
    }
  }

  useEffect(() => {
    setDashboardCover(getDashboardCover(user?.id, user?.user_metadata?.dashboard_cover))
    const handleCoverChange = () => {
      const current = useUserStore.getState().user
      setDashboardCover(getDashboardCover(current?.id, current?.user_metadata?.dashboard_cover))
    }
    window.addEventListener(DASHBOARD_COVER_EVENT, handleCoverChange)
    return () => window.removeEventListener(DASHBOARD_COVER_EVENT, handleCoverChange)
  }, [user?.id, user?.user_metadata?.dashboard_cover])

  const triggerBookCoverUpload = (book: Book) => {
    pendingBookCoverIdRef.current = book.id
    bookCoverInputRef.current?.click()
  }

  const handleBookCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    const bookId = pendingBookCoverIdRef.current
    pendingBookCoverIdRef.current = null
    if (!file || !bookId) return
    if (file.size > 5 * 1024 * 1024) {
      addToast('Image must be under 5MB', 'error')
      e.target.value = ''
      return
    }
    try {
      const url = await uploadImage(file, 'books', bookId)
      const updatedBook = await window.api.books.update({ id: bookId, coverImage: url })
      updateBook(updatedBook as Book)
      addToast('Book cover updated', 'success')
    } catch (err: any) {
      addToast(err.message || 'Failed to update cover', 'error')
    } finally {
      e.target.value = ''
    }
  }

  const handleBookCoverDelete = async (bookId: string) => {
    try {
      await deleteImage('books', bookId, 'unknown').catch(() => {})
      const updatedBook = await window.api.books.update({ id: bookId, coverImage: '' })
      updateBook(updatedBook as Book)
      addToast('Book cover removed', 'success')
    } catch (err: any) {
      addToast(err.message || 'Failed to remove cover', 'error')
    }
  }

  // Shelf customization handlers
  const handleThemeChange = (themeId: ShelfThemeId) => {
    setShelfState((prev) => ({ ...prev, theme: themeId }))
    if (themeId === 'global' && !syncBookshelfTheme) {
      setSyncBookshelfTheme(true)
    } else if (themeId !== 'global' && syncBookshelfTheme) {
      setSyncBookshelfTheme(false)
    }
  }

  const handleViewModeChange = (viewMode: ShelfViewMode) => {
    setShelfState((prev) => ({ ...prev, viewMode }))
  }

  const handleAddShelf = () => {
    const trimmed = newShelfName.trim()
    if (!trimmed) return
    setShelfState((prev) => addCustomShelf(prev, trimmed))
    setNewShelfName('')
    setIsAddingShelf(false)
    addToast(`Shelf "${trimmed}" added`, 'success')
  }

  const handleRenameShelf = (shelfId: string, nextName: string) => {
    setShelfState((prev) => renameCustomShelf(prev, shelfId, nextName))
  }

  const handleDeleteShelf = (shelfId: string) => {
    const target = shelfState.shelves.find((s) => s.id === shelfId)
    if (!target || shelfState.shelves.length <= 1) return
    setShelfState((prev) => deleteCustomShelf(prev, shelfId))
    addToast(
      target.bookIds.length > 0
        ? `Removed "${target.name}" and moved books to your main shelf`
        : `Removed "${target.name}"`,
      'info'
    )
  }

  const handleMoveBook = (bookId: string, targetShelfId: string, targetIndex?: number) => {
    setShelfState((prev) => moveBookBetweenShelves(prev, bookId, targetShelfId, targetIndex))
  }

  const handleSelectCoverStyle = (bookId: string, styleId: BookCoverStyleId) => {
    setShelfState((prev) => ({
      ...prev,
      bookStyles: {
        ...prev.bookStyles,
        [bookId]: styleId,
      },
    }))
  }

  const handleUpdateBook = async (patch: {
    id: string
    title: string
    authorName: string
    genre: string
    status: Book['status']
    description: string
  }) => {
    const updated = (await window.api.books.update(patch)) as Book
    if (updated) {
      updateBook(updated)
      addToast(`Saved details for "${updated.title}"`, 'success')
    }
  }

  const handleDeleteBook = async (target: Book) => {
    await window.api.books.delete(target.id)
    removeBook(target.id)
    setSelectedBookId(null)
    addToast(`Moved "${target.title}" to Recycle Bin`, 'info', 7000, {
      label: 'Undo',
      onClick: async () => {
        try {
          const restored = await window.api.books.restore(target.id)
          if (!restored || !user?.id) return
          const refreshed = (await window.api.books.getAll(user.id)) as Book[]
          setBooks(refreshed || [])
          addToast(`Restored "${target.title}"`, 'success')
          if (!isGuest && navigator.onLine) {
            import('../../services/syncService').then(({ syncService }) => {
              syncService.processSyncQueue().catch((e) => console.error('Cloud sync after undo failed', e))
            })
          }
        } catch {
          addToast(`Could not restore "${target.title}"`, 'error')
        }
      },
    })
  }

  const goalPct = Math.round((dailyProgress / dailyGoal) * 100)

  const hasCustomCover = Boolean(dashboardCover)

  return (
    <div className="theme-stage relative flex flex-1 flex-col overflow-hidden bg-[hsl(var(--studio-desk))]">
      <ThemeFrameOverlay variant="viewport" />
      <div
        className={cn(
          'relative z-10 flex-1 overflow-y-auto',
          !hasCustomCover && 'theme-dashboard-backdrop'
        )}
        style={
          hasCustomCover
            ? {
                backgroundImage: `linear-gradient(hsl(var(--studio-desk) / 0.34), hsl(var(--studio-desk) / 0.34)), url("${dashboardCover}")`,
                backgroundSize: 'cover, cover',
                backgroundPosition: 'center, center',
                backgroundAttachment: 'scroll, fixed',
              }
            : undefined
        }
      >
        <input
          ref={bookCoverInputRef}
          type="file"
          className="hidden"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleBookCoverFileChange}
        />

        {/* Main Content */}
        <div className="theme-dashboard-content relative z-10 mx-auto max-w-[1160px] space-y-3 px-6 pb-32 pt-3 sm:px-8">
        {/* Compact Top Studio Bar */}
        <header className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.95)] px-4 py-2.5 shadow-sm backdrop-blur-md">
          <ThemeFrameOverlay variant="card" />
          {/* Author Greeting */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/settings', { state: { category: 'profile' } })}
              title="Edit profile & background in Settings"
              aria-label="Edit profile picture in Settings"
              className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] shadow-sm transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--brand-green))]"
            >
              {localUser?.avatar_url ? (
                <img src={localUser.avatar_url} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                <UserIcon className="h-5 w-5 text-[hsl(var(--brand-green))]" />
              )}
            </button>

            <div className="min-w-0">
              <h1 className="truncate font-serif text-lg font-bold leading-tight text-surface-50 sm:text-xl">
                Welcome back, {user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Writer'}
              </h1>
              <ThemeMiniFlourish className="mt-1" />
              <p className="text-xs text-surface-400">
                {books.length} {books.length === 1 ? 'story' : 'stories'} across {shelfState.shelves.length}{' '}
                {shelfState.shelves.length === 1 ? 'shelf' : 'shelves'}
              </p>
            </div>
          </div>

          {/* Compact Streak & Daily Goal */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-full border border-warning-400/30 bg-warning-500/10 px-3 py-1">
              <Flame className="h-3.5 w-3.5 text-warning-500" />
              <span className="text-xs font-semibold tabular-nums text-warning-400">
                {streak}d Streak
              </span>
            </div>

            <div className="flex items-center gap-2.5 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.45)] px-3 py-1.5">
              <Target className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--brand-green))]" />
              <div className="min-w-[132px]">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold tabular-nums text-surface-100">
                    {dailyProgress.toLocaleString()}{' '}
                    <span className="font-normal text-surface-400">
                      / {dailyGoal.toLocaleString()}w
                    </span>
                  </span>
                  {editingGoal ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={100}
                        max={20000}
                        step={100}
                        value={goalDraft}
                        onChange={(e) => setGoalDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveGoal()
                          if (e.key === 'Escape') setEditingGoal(false)
                        }}
                        aria-label="Daily word goal"
                        className="w-16 rounded border border-[hsl(var(--studio-edge))] bg-surface-950 px-1.5 py-0.5 text-[11px] text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={saveGoal}
                        aria-label="Save goal"
                        className="rounded p-0.5 text-[hsl(var(--brand-green))] hover:bg-surface-850"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setGoalDraft(String(dailyGoal))
                        setEditingGoal(true)
                      }}
                      title="Edit daily word goal"
                      className="inline-flex items-center gap-1 font-bold tabular-nums text-[hsl(var(--brand-green))] hover:underline"
                    >
                      {goalPct}%
                      <Pencil className="h-2.5 w-2.5 opacity-75" />
                    </button>
                  )}
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-850">
                  <div
                    className="h-full rounded-full bg-[hsl(var(--brand-green))] transition-all duration-500 ease-out"
                    style={{ width: `${Math.min(goalPct, 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Primary Library Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              id="dashboard-local-backups"
              variant="secondary"
              size="sm"
              onClick={() => navigate('/settings', { state: { category: 'backups' } })}
              title="Export or restore a portable .wyt workspace backup"
            >
              <Archive className="h-3.5 w-3.5" />
              Backups
            </Button>
            <Button
              id="dashboard-import-book"
              variant="secondary"
              size="sm"
              onClick={() => setIsImportOpen(true)}
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </Button>
            {books.length < 3 && (
              <Button
                id="dashboard-sample-world"
                variant="secondary"
                size="sm"
                onClick={() => void handleCreateSampleWorld()}
                disabled={isCreatingSample}
              >
                {isCreatingSample ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Compass className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" />
                )}
                {isCreatingSample ? 'Creating…' : 'Sample World'}
              </Button>
            )}
            <Button
              id="dashboard-create-book"
              variant="primary"
              size="sm"
              onClick={() => setIsCreateOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              New Story
            </Button>
          </div>
        </header>

        {/* Full Interactive Bookcase */}
        <div
          className="bookshelf-frame relative z-20 rounded-2xl border p-2.5 sm:p-3 transition-all duration-200"
          style={activeTheme.frameStyle}
        >
          <div
            data-global-shelf={shelfState.theme === 'global' ? 'true' : undefined}
            className={cn(
              'bookshelf-backwall relative space-y-4 rounded-xl px-4 py-3.5 sm:px-5 sm:py-4 overflow-visible',
              shelfState.theme === 'slate' && 'backdrop-blur-md'
            )}
            style={activeTheme.backwallStyle}
          >
            {shelfState.theme === 'global' && (
              <ThemeFrameOverlay variant="viewport" className="bookshelf-theme-frame" />
            )}

            {/* Integrated Bookcase Controls (Filter, + New Shelf, View & Theme Menu) */}
            <div
              className={cn(
                'relative flex flex-wrap items-center justify-between gap-2.5 border-b border-[hsl(var(--studio-edge)/0.45)] pb-3',
                showShelfMenu ? 'z-50' : 'z-20'
              )}
            >
              {/* Left: Filter & Add Shelf */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-surface-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter shelves by title or genre…"
                    aria-label="Filter books on shelves"
                    className="h-8 w-52 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] pl-8 pr-7 text-xs text-surface-100 placeholder:text-surface-500 focus:border-[hsl(var(--brand-green))] focus:outline-none sm:w-64"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-surface-500 hover:text-surface-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {isAddingShelf ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newShelfName}
                      onChange={(e) => setNewShelfName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddShelf()
                        if (e.key === 'Escape') {
                          setIsAddingShelf(false)
                          setNewShelfName('')
                        }
                      }}
                      placeholder="Shelf name…"
                      aria-label="New shelf name"
                      autoFocus
                      className="h-8 w-40 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                    />
                    <Button
                      variant="primary"
                      size="xs"
                      onClick={handleAddShelf}
                      disabled={!newShelfName.trim()}
                    >
                      Add
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setIsAddingShelf(false)
                        setNewShelfName('')
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => setIsAddingShelf(true)}>
                    <Plus className="h-3.5 w-3.5" />
                    New Shelf
                  </Button>
                )}
              </div>

              {/* Right: 3-Dots Bookcase Display & Theme Menu */}
              <div className="flex items-center">
                <div ref={shelfMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setShowShelfMenu((prev) => !prev)}
                    aria-label="Bookcase options"
                    aria-haspopup="menu"
                    aria-expanded={showShelfMenu}
                    title={`Display: ${shelfState.viewMode === 'covers' ? 'Covers' : 'Spines'} • Theme: ${activeTheme.label}`}
                    className={cn(
                      'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-300 transition-colors hover:bg-surface-850 hover:text-surface-100',
                      showShelfMenu && 'border-[hsl(var(--brand-green))] text-[hsl(var(--brand-green))]'
                    )}
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>

                  {showShelfMenu && (
                    <div
                      role="menu"
                      aria-label="Bookcase options"
                      className="absolute right-0 top-[calc(100%+6px)] z-50 w-56 overflow-hidden rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1.5 shadow-xl"
                    >
                      <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-surface-400">
                        Display Mode
                      </div>
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={shelfState.viewMode === 'covers'}
                        onClick={() => {
                          handleViewModeChange('covers')
                          setShowShelfMenu(false)
                        }}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors',
                          shelfState.viewMode === 'covers'
                            ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                            : 'text-surface-200 hover:bg-surface-850'
                        )}
                      >
                        <BookOpen className="h-3.5 w-3.5 shrink-0" />
                        <span className="flex-1">Covers</span>
                        {shelfState.viewMode === 'covers' && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={shelfState.viewMode === 'spines'}
                        onClick={() => {
                          handleViewModeChange('spines')
                          setShowShelfMenu(false)
                        }}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors',
                          shelfState.viewMode === 'spines'
                            ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                            : 'text-surface-200 hover:bg-surface-850'
                        )}
                      >
                        <Library className="h-3.5 w-3.5 shrink-0" />
                        <span className="flex-1">Spines</span>
                        {shelfState.viewMode === 'spines' && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>

                      <div className="my-1 border-t border-[hsl(var(--studio-edge))]" />

                      <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-surface-400">
                        Shelf Theme
                      </div>
                      {SHELF_THEME_ORDER.map((themeId, idx) => {
                        const cfg = SHELF_THEMES[themeId]
                        const active = shelfState.theme === themeId
                        const isGlobal = themeId === 'global'
                        return (
                          <div key={themeId}>
                            <button
                              type="button"
                              role="menuitemradio"
                              aria-checked={active}
                              onClick={() => {
                                handleThemeChange(themeId)
                                setShowShelfMenu(false)
                              }}
                              className={cn(
                                'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors',
                                active
                                  ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                                  : 'text-surface-200 hover:bg-surface-850'
                              )}
                            >
                              <span
                                aria-hidden="true"
                                className="h-3.5 w-3.5 shrink-0 rounded-full border"
                                style={{ background: cfg.swatch, borderColor: cfg.swatchBorder }}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate">{cfg.label}</span>
                                {isGlobal && activeWorkspaceTheme && (
                                  <span className="block truncate text-[10px] font-normal text-surface-400">
                                    {activeWorkspaceTheme.name} · {effectiveWorkspaceMode === 'dark' ? 'Dark' : 'Light'}
                                  </span>
                                )}
                              </span>
                              {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                            </button>
                            {idx === 0 && (
                              <div className="my-1 border-t border-[hsl(var(--studio-edge))]" />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
            {books.length === 0 ? (
              /* Inviting Starter Bookcase Shelf */
              <div className="space-y-6">
                <div className="px-2">
                  <h2 className={cn('font-serif text-lg font-bold', activeTheme.headerTextClass)}>
                    Your First Shelf Awaits
                  </h2>
                  <p className={cn('mt-0.5 text-xs', activeTheme.headerMutedClass)}>
                    Start a new manuscript, import an existing draft, or explore a pre-built coastal fantasy world.
                  </p>
                </div>

                <div className="relative">
                  <div className="grid grid-cols-1 gap-4 px-2 pb-1 md:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setIsCreateOpen(true)}
                      className="flex items-center gap-4 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--brand-green-bg))] p-5 text-left shadow-md transition-transform duration-150 hover:-translate-y-1"
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--brand-green))] text-white dark:text-surface-950">
                        <Plus className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-lg font-bold text-surface-50">
                          Start Your First Story
                        </p>
                        <p className="text-xs text-surface-400">
                          Create a book to draft chapters, lore, and maps.
                        </p>
                      </div>
                      <ChevronRight className="h-5 w-5 shrink-0 text-[hsl(var(--brand-green))]" />
                    </button>

                    <button
                      type="button"
                      disabled={isCreatingSample}
                      onClick={() => void handleCreateSampleWorld()}
                      className="flex items-center gap-4 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-5 text-left shadow-md transition-transform duration-150 hover:-translate-y-1 disabled:opacity-60"
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]">
                        {isCreatingSample ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <Compass className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-lg font-bold text-surface-100">
                          {isCreatingSample
                            ? 'Creating “The Lanterns of Oakhaven”…'
                            : 'Explore Sample World'}
                        </p>
                        <p className="text-xs text-surface-400">
                          Pre-built chapters, characters, relationships, and a parchment map.
                        </p>
                      </div>
                      <ChevronRight className="h-5 w-5 shrink-0 text-surface-400" />
                    </button>
                  </div>

                  {/* Physical Shelf Plank below starter cards */}
                  <div aria-hidden="true">
                    <div
                      className="h-3 w-full rounded-t-[2px] border-t"
                      style={activeTheme.plankTopStyle}
                    />
                    <div
                      className="h-3.5 w-full rounded-b-[3px] border-b border-t"
                      style={activeTheme.plankEdgeStyle}
                    />
                    <div className="mx-1 h-3.5" style={activeTheme.plankShadowStyle} />
                  </div>
                </div>
              </div>
            ) : (
              <>
                {normalizedQuery && totalMatchingBooks === 0 && (
                  <div
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-4 py-3',
                      activeTheme.dividerClass
                    )}
                  >
                    <p className={cn('text-xs font-medium', activeTheme.headerMutedClass)}>
                      No books matched &ldquo;{searchQuery.trim()}&rdquo;.
                    </p>
                    <Button variant="secondary" size="xs" onClick={() => setSearchQuery('')}>
                      Clear Filter
                    </Button>
                  </div>
                )}

                {filteredShelves.map(({ shelf, books: shelfBooks, totalBooks }) => (
                  <ShelfRow
                    key={shelf.id}
                    shelf={shelf}
                    books={shelfBooks}
                    totalBooksOnShelf={totalBooks}
                    viewMode={shelfState.viewMode}
                    theme={activeTheme}
                    bookStyles={shelfState.bookStyles}
                    selectedBookId={selectedBookId}
                    draggedBookId={draggedBookId}
                    canDelete={shelfState.shelves.length > 1}
                    isFiltering={Boolean(normalizedQuery)}
                    onSelectBook={(book) => setSelectedBookId(book.id)}
                    onOpenBook={openBook}
                    onUploadCover={triggerBookCoverUpload}
                    onRenameShelf={handleRenameShelf}
                    onDeleteShelf={handleDeleteShelf}
                    onMoveBook={handleMoveBook}
                    onStartDrag={(bookId) => setDraggedBookId(bookId)}
                    onEndDrag={() => setDraggedBookId(null)}
                    onCreateBook={() => setIsCreateOpen(true)}
                  />
                ))}

                <p className={cn('px-2 text-center text-[11px]', activeTheme.headerMutedClass)}>
                  Click any volume to customize its finish or shelf • Double-click to open • Drag books to reorder or move between shelves
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Inspect & Customize Volume Drawer */}
      <BookInspectDrawer
        book={selectedBook}
        shelves={shelfState.shelves}
        currentShelfId={selectedBookShelfId}
        customStyles={shelfState.bookStyles}
        onClose={() => setSelectedBookId(null)}
        onOpenBook={openBook}
        onUploadCover={triggerBookCoverUpload}
        onRemoveCover={handleBookCoverDelete}
        onSelectCoverStyle={handleSelectCoverStyle}
        onMoveToShelf={(bookId, targetShelfId) => handleMoveBook(bookId, targetShelfId)}
        onUpdateBook={handleUpdateBook}
        onDeleteBook={handleDeleteBook}
      />

      {/* Create Book Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="New Book">
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-surface-200">Title *</label>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="My Novel"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && title.trim() && handleCreate()}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-surface-200">Author Name</label>
            <Input
              type="text"
              value={newBookAuthor}
              onChange={(e) => setNewBookAuthor(e.target.value)}
              placeholder="Your name or pen name"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-surface-200">Genre</label>
            <Input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="Fantasy, Sci-Fi, Romance…"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-surface-200">
              Description
            </label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A brief summary…"
              rows={3}
              className="resize-none"
            />
          </div>
          <div className="flex gap-3 pt-1">
            <Button
              variant="secondary"
              size="md"
              className="flex-1"
              onClick={() => setIsCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              id="dashboard-create-book-submit"
              variant="primary"
              size="md"
              className="flex-1"
              onClick={handleCreate}
              disabled={!title.trim() || isCreating}
            >
              {isCreating ? 'Creating…' : 'Create Book'}
            </Button>
          </div>
        </div>
      </Modal>

      <ImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImportComplete={(res) => {
          navigate(`/book/${res.bookId}`)
        }}
      />
      </div>
    </div>
  )
}
