import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  Edit3,
  Link2,
  Plus,
  Search,
  SortAsc,
  Clock,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useUserStore } from '../../stores/userStore'
import { useToastStore } from '../../stores/toastStore'
import { sanitizeRichHtml } from '../../../../shared/htmlSanitizer'
import type { ReferenceDetails } from '../../../../shared/referencePages'
import { STORY_ENTITY_ACCENT, StoryEntityIcon } from '../ui/StoryIcons'
import { ThemeFrameOverlay, ThemeMiniFlourish } from '../ui/ThemeFrameOverlay'
import Modal from '../ui/Modal'
import { Button, ConfirmModal, Input } from '../ui/primitives'
import { cn } from '../../utils'
import CharacterManager from './CharacterManager'
import LocationManager from './LocationManager'
import ReferencePageEditor from './ReferencePageEditor'
import type { ReferenceTarget } from './ReferenceCards'
import {
  WIKI_CATEGORY_ORDER,
  buildStoryWikiEntries,
  countStoryWikiByCategory,
  filterStoryWikiEntries,
  isWikiCategoryKind,
  type WikiCardEntry,
  type WikiCategoryFilter,
  type WikiCategoryKind,
  type WikiSortOrder,
} from './storyWikiModel'

interface WikiNavTarget {
  kind: WikiCategoryKind
  id: string
}

export default function StoryWikiView() {
  const {
    currentBook,
    chapters,
    characters,
    locations,
    organizations,
    worldRules,
    codex,
    wiki,
    notes,
    addWiki,
    removeWiki,
    openTab,
    wikiSelection,
    setWikiSelection,
  } = useWorkspaceStore()
  const settings = useUserStore((s) => s.settings)
  const { addToast } = useToastStore()

  const [detailsByKey, setDetailsByKey] = useState<Record<string, ReferenceDetails>>({})
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<WikiCategoryFilter>('all')
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [sortOrder, setSortOrder] = useState<WikiSortOrder>('updated')

  const [historyStack, setHistoryStack] = useState<WikiNavTarget[]>([])
  const [editMode, setEditMode] = useState(false)

  // New Wiki Article creation modal
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [creating, setCreating] = useState(false)

  // Permanent delete confirmation for custom Wiki articles
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<WikiCardEntry | null>(null)
  const [deleting, setDeleting] = useState(false)

  const bookId = currentBook?.id || ''

  const loadReferenceDetails = useCallback(async () => {
    if (!bookId || window.api.isMock) {
      setDetailsByKey({})
      return
    }
    try {
      const rows = (await window.api.referencePages.loadByBook(bookId)) as Array<{
        kind: string
        entity_id: string
        details: ReferenceDetails
      }>
      const next: Record<string, ReferenceDetails> = {}
      if (Array.isArray(rows)) {
        for (const row of rows) {
          if (row?.kind && row?.entity_id && row.details) {
            next[`${row.kind}:${row.entity_id}`] = row.details
          }
        }
      }
      setDetailsByKey(next)
    } catch (err) {
      console.error('Failed to load Wiki reference details:', err)
    }
  }, [bookId])

  useEffect(() => {
    void loadReferenceDetails()
  }, [loadReferenceDetails, wiki.length, organizations.length, worldRules.length, codex.length])

  // Reset navigation stack when switching books
  useEffect(() => {
    setHistoryStack([])
    setEditMode(false)
    setActiveTag(null)
  }, [bookId])

  const allEntries = useMemo(
    () =>
      buildStoryWikiEntries({
        bookId,
        wiki,
        characters,
        locations,
        organizations,
        worldRules,
        codex,
        chapters,
        notes,
        referenceDetailsByKey: detailsByKey,
      }),
    [bookId, wiki, characters, locations, organizations, worldRules, codex, chapters, notes, detailsByKey]
  )

  const categoryCounts = useMemo(() => countStoryWikiByCategory(allEntries), [allEntries])

  const filteredEntries = useMemo(
    () =>
      filterStoryWikiEntries(allEntries, {
        query: searchQuery,
        category: activeCategory,
        tag: activeTag,
        sort: sortOrder,
      }),
    [allEntries, searchQuery, activeCategory, activeTag, sortOrder]
  )

  const selectedEntry = useMemo(() => {
    if (!wikiSelection) return null
    return allEntries.find((e) => e.kind === wikiSelection.kind && e.id === wikiSelection.id) ?? null
  }, [allEntries, wikiSelection])

  // Clear stale selection if the underlying record was deleted elsewhere
  useEffect(() => {
    if (wikiSelection && !selectedEntry) {
      setWikiSelection(null)
      setEditMode(false)
    }
  }, [wikiSelection, selectedEntry, setWikiSelection])

  const navigateToEntry = useCallback(
    (target: WikiNavTarget, startInEdit = false) => {
      if (wikiSelection && (wikiSelection.id !== target.id || wikiSelection.kind !== target.kind)) {
        setHistoryStack((prev) => [...prev.slice(-19), wikiSelection])
      }
      setWikiSelection(target)
      setEditMode(startInEdit)
    },
    [wikiSelection, setWikiSelection]
  )

  const navigateBack = useCallback(() => {
    if (editMode) {
      void loadReferenceDetails()
    }
    setEditMode(false)
    if (historyStack.length > 0) {
      const prev = historyStack[historyStack.length - 1]
      setHistoryStack((stack) => stack.slice(0, -1))
      setWikiSelection(prev)
    } else {
      setWikiSelection(null)
    }
  }, [editMode, historyStack, loadReferenceDetails, setWikiSelection])

  const returnToWikiHome = useCallback(() => {
    if (editMode) {
      void loadReferenceDetails()
    }
    setEditMode(false)
    setHistoryStack([])
    setWikiSelection(null)
  }, [editMode, loadReferenceDetails, setWikiSelection])

  const handleOpenReferenceTarget = useCallback(
    (target: ReferenceTarget) => {
      if (isWikiCategoryKind(target.type)) {
        navigateToEntry({ kind: target.type, id: target.id }, false)
      } else {
        openTab(target.id, target.type, target.title)
      }
    },
    [navigateToEntry, openTab]
  )

  const trimmedNewTitle = newTitle.trim()
  const isDuplicateWikiTitle = useMemo(() => {
    if (!trimmedNewTitle) return false
    const needle = trimmedNewTitle.toLowerCase()
    return wiki.some((item) => item.book_id === bookId && item.title.trim().toLowerCase() === needle)
  }, [trimmedNewTitle, wiki, bookId])

  const handleCreateWikiArticle = async () => {
    if (!bookId || !trimmedNewTitle || isDuplicateWikiTitle || creating) return
    setCreating(true)
    try {
      const created = (await window.api.wiki.create({ bookId, title: trimmedNewTitle })) as any
      if (created?.id) {
        addWiki(created)
        setIsCreateOpen(false)
        setNewTitle('')
        addToast(`Created wiki article "${created.title}"`, 'success')
        setHistoryStack([])
        setWikiSelection({ kind: 'wiki', id: created.id })
        setEditMode(true)
      }
    } catch {
      addToast('Failed to create wiki article', 'error')
    } finally {
      setCreating(false)
    }
  }

  const handleDeleteWikiArticle = async () => {
    if (!confirmDeleteEntry || confirmDeleteEntry.kind !== 'wiki' || deleting) return
    setDeleting(true)
    try {
      await window.api.wiki.delete(confirmDeleteEntry.id)
      removeWiki(confirmDeleteEntry.id)
      addToast(`Deleted wiki article "${confirmDeleteEntry.title}"`, 'info')
      setConfirmDeleteEntry(null)
      returnToWikiHome()
    } catch {
      addToast('Failed to delete wiki article', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const sanitizedBodyHtml = useMemo(
    () => (selectedEntry?.bodyHtml ? sanitizeRichHtml(selectedEntry.bodyHtml) : ''),
    [selectedEntry?.bodyHtml]
  )

  if (!currentBook) return null

  // ── IN-TAB ARTICLE VIEW (Read Mode or In-Tab Edit Mode) ───────────────────
  if (selectedEntry) {
    const accent = STORY_ENTITY_ACCENT[selectedEntry.kind]
    return (
      <div className="flex h-full min-h-0 flex-col bg-surface-950">
        {/* Sticky In-Tab Breadcrumb & Action Bar */}
        <header className="theme-page-header flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[hsl(var(--studio-edge))] bg-surface-950 px-4 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="secondary"
              size="xs"
              onClick={navigateBack}
              title={historyStack.length > 0 ? 'Go back to previous article' : 'Back to Story Wiki'}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{historyStack.length > 0 ? 'Back' : 'Back to Wiki'}</span>
            </Button>

            <nav aria-label="Wiki breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-xs text-surface-400 sm:flex">
              <button
                type="button"
                onClick={returnToWikiHome}
                className="transition-colors hover:text-surface-100"
              >
                Wiki
              </button>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory(selectedEntry.kind)
                  returnToWikiHome()
                }}
                className="transition-colors hover:text-surface-100"
              >
                {selectedEntry.kindLabel}
              </button>
              <span aria-hidden="true">/</span>
              <span className="max-w-[240px] truncate font-semibold text-surface-100">
                {selectedEntry.title}
              </span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {editMode ? (
              <Button
                variant="primary"
                size="xs"
                onClick={() => {
                  setEditMode(false)
                  void loadReferenceDetails()
                }}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Done Editing
              </Button>
            ) : (
              <Button variant="secondary" size="xs" onClick={() => setEditMode(true)}>
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Article
              </Button>
            )}
            {selectedEntry.kind === 'wiki' && (
              <Button
                variant="danger"
                size="xs"
                onClick={() => setConfirmDeleteEntry(selectedEntry)}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </Button>
            )}
          </div>
        </header>

        {/* Edit Mode: Mount the real editor directly inside the single Wiki tab */}
        {editMode ? (
          <div className="min-h-0 flex-1 overflow-hidden">
            {selectedEntry.kind === 'character' && (
              <CharacterManager key={`wiki-edit-char-${selectedEntry.id}`} entityId={selectedEntry.id} />
            )}
            {selectedEntry.kind === 'location' && (
              <LocationManager key={`wiki-edit-loc-${selectedEntry.id}`} entityId={selectedEntry.id} />
            )}
            {(selectedEntry.kind === 'wiki' ||
              selectedEntry.kind === 'organization' ||
              selectedEntry.kind === 'world_rule' ||
              selectedEntry.kind === 'codex') && (
              <ReferencePageEditor
                key={`wiki-edit-ref-${selectedEntry.kind}-${selectedEntry.id}`}
                kind={selectedEntry.kind}
                entityId={selectedEntry.id}
                onOpenTarget={handleOpenReferenceTarget}
              />
            )}
          </div>
        ) : (
          /* Read Mode: Clean Wikipedia / Encyclopedia Article Page */
          <div className="theme-stage relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[hsl(var(--studio-desk))]">
            <ThemeFrameOverlay variant="viewport" className="theme-frame-soft" />
            <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 md:py-8">
              <article className="relative mx-auto max-w-4xl space-y-6 rounded-2xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-6 shadow-sm sm:p-8">
                <ThemeFrameOverlay variant="card" />

                {/* Article Masthead */}
                <header className="relative z-10 flex flex-col gap-5 border-b border-[hsl(var(--studio-edge)/0.8)] pb-6 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                          accent.badge,
                          accent.text
                        )}
                      >
                        <StoryEntityIcon kind={selectedEntry.kind} className="h-3.5 w-3.5" />
                        {selectedEntry.kindLabel}
                      </span>
                      {selectedEntry.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            setActiveTag(tag)
                            returnToWikiHome()
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[hsl(var(--studio-edge))] bg-surface-900/60 px-2 py-0.5 text-[11px] text-surface-300 transition-colors hover:border-[hsl(var(--brand-green))] hover:text-[hsl(var(--brand-green))]"
                        >
                          <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                          {tag}
                        </button>
                      ))}
                    </div>

                    <h1
                      className="font-serif text-2xl font-bold tracking-tight text-surface-50 sm:text-3xl"
                      style={{ fontFamily: 'var(--theme-font-heading)' }}
                    >
                      {selectedEntry.title}
                    </h1>

                    {selectedEntry.subtitle && (
                      <p className="text-sm text-surface-400">{selectedEntry.subtitle}</p>
                    )}

                    <ThemeMiniFlourish className="pt-1" />
                  </div>

                  {selectedEntry.thumbnail && (
                    <div className="shrink-0 overflow-hidden rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-900/60 shadow-sm sm:w-44">
                      <img
                        src={selectedEntry.thumbnail}
                        alt={selectedEntry.title}
                        className="h-44 w-full object-cover"
                      />
                    </div>
                  )}
                </header>

                {/* Quick Facts Grid */}
                {selectedEntry.facts.length > 0 && (
                  <section className="relative z-10 space-y-2.5">
                    <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-surface-400">
                      Quick Facts
                    </h2>
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {selectedEntry.facts.map((fact) => (
                        <div
                          key={fact.label}
                          className="rounded-xl border border-[hsl(var(--studio-edge)/0.85)] bg-surface-950/45 p-3.5"
                        >
                          <dt className="text-[11px] font-semibold uppercase tracking-wide text-surface-400">
                            {fact.label}
                          </dt>
                          <dd className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-surface-100">
                            {fact.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}

                {/* Structured Profile Sections (Characters / Locations) */}
                {selectedEntry.sections.length > 0 && (
                  <div className="relative z-10 space-y-5">
                    {selectedEntry.sections.map((section) => (
                      <section key={section.label} className="space-y-1.5">
                        <h2 className="font-serif text-base font-semibold text-surface-100">
                          {section.label}
                        </h2>
                        <p
                          className="whitespace-pre-wrap leading-relaxed text-surface-200"
                          style={{
                            fontFamily: settings?.editor_font || 'Georgia, serif',
                            fontSize: `${settings?.font_size || 16}px`,
                            lineHeight: settings?.line_spacing || 1.75,
                          }}
                        >
                          {section.text}
                        </p>
                      </section>
                    ))}
                  </div>
                )}

                {/* Rich Prose Body (Wiki / Codex / Organizations / World Rules) */}
                {sanitizedBodyHtml && (
                  <section className="relative z-10 space-y-2">
                    {selectedEntry.facts.length > 0 && (
                      <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-surface-400">
                        Article
                      </h2>
                    )}
                    <div
                      className="editor-content prose-wiki max-w-none leading-relaxed text-surface-100"
                      style={{
                        fontFamily: settings?.editor_font || 'Georgia, serif',
                        fontSize: `${settings?.font_size || 16}px`,
                        lineHeight: settings?.line_spacing || 1.75,
                      }}
                      dangerouslySetInnerHTML={{ __html: sanitizedBodyHtml }}
                    />
                  </section>
                )}

                {/* Organization Members Roster */}
                {selectedEntry.members.length > 0 && (
                  <section className="relative z-10 space-y-2.5 border-t border-[hsl(var(--studio-edge)/0.7)] pt-5">
                    <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-surface-400">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      Members ({selectedEntry.members.length})
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {selectedEntry.members.map((member) => {
                        const linkedChar = member.characterId
                          ? characters.find((c) => c.id === member.characterId)
                          : undefined
                        return linkedChar ? (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => navigateToEntry({ kind: 'character', id: linkedChar.id })}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/60 px-3 py-1.5 text-xs font-medium text-surface-100 transition-colors hover:border-[hsl(var(--brand-green))] hover:text-[hsl(var(--brand-green))]"
                          >
                            <span>{member.name}</span>
                            {member.rank && <span className="text-surface-400">· {member.rank}</span>}
                            <ArrowUpRight className="h-3 w-3 opacity-60" aria-hidden="true" />
                          </button>
                        ) : (
                          <span
                            key={member.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/40 px-3 py-1.5 text-xs text-surface-200"
                          >
                            <span>{member.name}</span>
                            {member.rank && <span className="text-surface-400">· {member.rank}</span>}
                          </span>
                        )
                      })}
                    </div>
                  </section>
                )}

                {/* Extra Sub-Entries */}
                {selectedEntry.extraEntries.length > 0 && (
                  <section className="relative z-10 space-y-2.5 border-t border-[hsl(var(--studio-edge)/0.7)] pt-5">
                    <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-surface-400">
                      Additional Entries
                    </h2>
                    <div className="space-y-2.5">
                      {selectedEntry.extraEntries.map((extra) => (
                        <div
                          key={extra.id}
                          className="rounded-xl border border-[hsl(var(--studio-edge)/0.8)] bg-surface-950/45 p-3.5"
                        >
                          <h3 className="text-sm font-semibold text-surface-100">{extra.title || 'Untitled Note'}</h3>
                          {extra.details && (
                            <p className="mt-1 whitespace-pre-wrap text-sm text-surface-300">{extra.details}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Empty Article Nudge */}
                {!sanitizedBodyHtml &&
                  selectedEntry.sections.length === 0 &&
                  selectedEntry.facts.length === 0 &&
                  selectedEntry.members.length === 0 &&
                  selectedEntry.extraEntries.length === 0 && (
                    <div className="relative z-10 rounded-xl border border-dashed border-[hsl(var(--studio-edge))] bg-surface-950/35 px-4 py-8 text-center">
                      <p className="text-sm text-surface-300">This wiki article doesn&apos;t have any details yet.</p>
                      <Button variant="primary" size="sm" className="mt-3" onClick={() => setEditMode(true)}>
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Start Writing
                      </Button>
                    </div>
                  )}

                {/* Linked Records (Click stays inside the single Wiki tab for lore!) */}
                {selectedEntry.links.length > 0 && (
                  <section className="relative z-10 space-y-2.5 border-t border-[hsl(var(--studio-edge)/0.7)] pt-5">
                    <h2 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-surface-400">
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Linked Records ({selectedEntry.links.length})
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {selectedEntry.links.map((link) => (
                        <button
                          key={`${link.type}-${link.id}-${link.role}`}
                          type="button"
                          onClick={() =>
                            handleOpenReferenceTarget({
                              id: link.id,
                              type: link.type,
                              title: link.title,
                            })
                          }
                          className="inline-flex items-center gap-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/60 px-3 py-1.5 text-xs font-medium text-surface-100 transition-colors hover:border-[hsl(var(--brand-green))] hover:text-[hsl(var(--brand-green))]"
                        >
                          <StoryEntityIcon kind={link.type} colored className="h-3.5 w-3.5 shrink-0" />
                          <span>{link.title}</span>
                          <span className="text-[11px] text-surface-400">· {link.role}</span>
                          <ArrowUpRight className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </article>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={Boolean(confirmDeleteEntry)}
          onClose={() => !deleting && setConfirmDeleteEntry(null)}
          title="Delete Wiki Article"
          message={
            confirmDeleteEntry
              ? `Permanently delete wiki article "${confirmDeleteEntry.title}"? This cannot be undone.`
              : ''
          }
          confirmLabel="Delete Forever"
          busy={deleting}
          onConfirm={handleDeleteWikiArticle}
        />
      </div>
    )
  }

  // ── UNIFIED STORY WIKI CARD HUB ───────────────────────────────────────────
  return (
    <div className="flex h-full min-h-0 flex-col bg-surface-950">
      {/* Studio Header */}
      <header className="theme-page-header flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[hsl(var(--studio-edge))] bg-surface-950 px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', STORY_ENTITY_ACCENT.wiki.badge)}>
            <StoryEntityIcon kind="wiki" colored className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-surface-400">{currentBook.title}</p>
            <div className="flex items-center gap-2">
              <h1
                className="truncate font-serif text-lg font-bold leading-tight text-surface-50"
                style={{ fontFamily: 'var(--theme-font-heading)' }}
              >
                Story Wiki
              </h1>
              <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-surface-900 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-surface-300">
                {allEntries.length} {allEntries.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>
          </div>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setNewTitle('')
            setIsCreateOpen(true)
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Wiki Article
        </Button>
      </header>

      {/* Search + Category Filter Strip */}
      <div className="shrink-0 space-y-2.5 border-b border-[hsl(var(--studio-edge)/0.8)] bg-surface-950/90 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-surface-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search characters, locations, factions, rules, codex, and wiki articles…"
              aria-label="Search Story Wiki"
              className="w-full rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] py-1.5 pl-9 pr-8 text-xs text-surface-100 placeholder:text-surface-500 focus:border-[hsl(var(--brand-green))] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear wiki search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-surface-500 hover:text-surface-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'updated' ? 'alpha' : 'updated'))}
            title={sortOrder === 'updated' ? 'Sorted by recently updated — click for A–Z' : 'Sorted A–Z — click for recently updated'}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2.5 py-1.5 text-xs font-medium text-surface-300 transition-colors hover:bg-surface-850 hover:text-surface-100"
          >
            {sortOrder === 'updated' ? (
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <SortAsc className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{sortOrder === 'updated' ? 'Recent' : 'A–Z'}</span>
          </button>
        </div>

        {/* Category Pills + Active Tag Chip */}
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Wiki categories">
          {WIKI_CATEGORY_ORDER.map((cat) => {
            const count = categoryCounts[cat.id]
            const active = activeCategory === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]'
                    : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-400 hover:border-surface-600 hover:text-surface-100'
                )}
              >
                {cat.id !== 'all' && <StoryEntityIcon kind={cat.id} colored={active} className="h-3.5 w-3.5" />}
                <span>{cat.label}</span>
                <span className="tabular-nums opacity-70">{count}</span>
              </button>
            )
          })}

          {activeTag && (
            <button
              type="button"
              onClick={() => setActiveTag(null)}
              className="inline-flex items-center gap-1 rounded-full border border-[hsl(var(--brand-green)/0.45)] bg-[hsl(var(--brand-green-bg))] px-2.5 py-1 text-xs font-semibold text-[hsl(var(--brand-green))]"
            >
              <Tag className="h-3 w-3" aria-hidden="true" />
              <span>Tag: {activeTag}</span>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Responsive Wiki Card Grid */}
      <div className="theme-stage relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[hsl(var(--studio-desk))]">
        <ThemeFrameOverlay variant="viewport" className="theme-frame-soft" />
        <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-5 py-6">
          <div className="mx-auto max-w-6xl">
            {allEntries.length === 0 ? (
              <div className="mx-auto my-12 flex max-w-md flex-col items-center rounded-2xl border border-dashed border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-6 py-10 text-center">
                <div className={cn('mb-3 flex h-12 w-12 items-center justify-center rounded-xl', STORY_ENTITY_ACCENT.wiki.badge)}>
                  <BookOpen className="h-6 w-6 text-sky-400" aria-hidden="true" />
                </div>
                <h2 className="font-serif text-lg font-bold text-surface-100">Your Story Wiki is ready</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-surface-400">
                  Characters, locations, organizations, world rules, codex entries, and custom wiki articles all appear here as searchable cards inside one unified tab.
                </p>
                <Button
                  variant="primary"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setNewTitle('')
                    setIsCreateOpen(true)
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create First Wiki Article
                </Button>
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="mx-auto my-12 flex max-w-md flex-col items-center rounded-2xl border border-dashed border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-6 py-10 text-center">
                <Search className="mb-2.5 h-7 w-7 text-surface-500" aria-hidden="true" />
                <p className="text-sm font-medium text-surface-200">No wiki cards match your filter</p>
                <p className="mt-1 text-xs text-surface-400">
                  Try another search term or switch back to All Lore.
                </p>
                <Button
                  variant="secondary"
                  size="xs"
                  className="mt-3"
                  onClick={() => {
                    setSearchQuery('')
                    setActiveCategory('all')
                    setActiveTag(null)
                  }}
                >
                  Reset Filters
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredEntries.map((entry) => {
                  const accent = STORY_ENTITY_ACCENT[entry.kind]
                  return (
                    <div
                      key={`${entry.kind}-${entry.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => navigateToEntry({ kind: entry.kind, id: entry.id }, false)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          navigateToEntry({ kind: entry.kind, id: entry.id }, false)
                        }
                      }}
                      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-[hsl(var(--brand-green)/0.6)] hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--brand-green))]"
                    >
                      {/* Card Thumbnail or Category Banner */}
                      {entry.thumbnail ? (
                        <div className="relative h-36 w-full overflow-hidden border-b border-[hsl(var(--studio-edge)/0.7)] bg-surface-900">
                          <img
                            src={entry.thumbnail}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span
                            className={cn(
                              'absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur-md',
                              accent.badge,
                              accent.text
                            )}
                          >
                            <StoryEntityIcon kind={entry.kind} className="h-3 w-3" />
                            {entry.kindLabel}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between border-b border-[hsl(var(--studio-edge)/0.55)] bg-surface-950/35 px-4 py-2.5">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                              accent.badge,
                              accent.text
                            )}
                          >
                            <StoryEntityIcon kind={entry.kind} className="h-3 w-3" />
                            {entry.kindLabel}
                          </span>
                          {entry.links.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-surface-400">
                              <Link2 className="h-3 w-3" aria-hidden="true" />
                              {entry.links.length}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Card Content */}
                      <div className="flex flex-1 flex-col gap-2 p-4">
                        <div className="space-y-0.5">
                          <h2
                            className="line-clamp-1 font-serif text-base font-bold text-surface-100 transition-colors group-hover:text-[hsl(var(--brand-green))]"
                            style={{ fontFamily: 'var(--theme-font-heading)' }}
                          >
                            {entry.title}
                          </h2>
                          {entry.subtitle && (
                            <p className="line-clamp-1 text-[11px] font-medium text-surface-400">
                              {entry.subtitle}
                            </p>
                          )}
                        </div>

                        <p className="line-clamp-3 flex-1 text-xs leading-relaxed text-surface-300">
                          {entry.excerpt || 'No summary yet — click to open and add lore.'}
                        </p>

                        {/* Tags + Footer */}
                        {(entry.tags.length > 0 || (entry.thumbnail && entry.links.length > 0)) && (
                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                            <div className="flex flex-wrap items-center gap-1">
                              {entry.tags.slice(0, 3).map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setActiveTag(tag)
                                  }}
                                  className="rounded-full border border-[hsl(var(--studio-edge))] bg-surface-950/60 px-2 py-0.5 text-[10px] text-surface-300 transition-colors hover:border-[hsl(var(--brand-green))] hover:text-[hsl(var(--brand-green))]"
                                >
                                  #{tag}
                                </button>
                              ))}
                              {entry.tags.length > 3 && (
                                <span className="text-[10px] text-surface-500">+{entry.tags.length - 3}</span>
                              )}
                            </div>
                            {entry.thumbnail && entry.links.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-surface-400">
                                <Link2 className="h-3 w-3" aria-hidden="true" />
                                {entry.links.length}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create New Wiki Article Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => !creating && setIsCreateOpen(false)}
        title="New Wiki Article"
        size="sm"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. The Shattering War, Starlight Magic…"
              autoFocus
              aria-invalid={isDuplicateWikiTitle || undefined}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && trimmedNewTitle && !isDuplicateWikiTitle) {
                  void handleCreateWikiArticle()
                }
              }}
            />
            {isDuplicateWikiTitle && (
              <p role="alert" className="text-xs text-danger-500">
                A wiki article named &ldquo;{trimmedNewTitle}&rdquo; already exists.
              </p>
            )}
          </div>
          <div className="flex gap-3">
            <Button
              variant="secondary"
              size="md"
              className="flex-1"
              disabled={creating}
              onClick={() => setIsCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              className="flex-1"
              disabled={!trimmedNewTitle || isDuplicateWikiTitle || creating}
              onClick={() => void handleCreateWikiArticle()}
            >
              {creating ? 'Creating…' : 'Create Article'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
