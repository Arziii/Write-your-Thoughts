import { useEffect, useState } from 'react'
import { Camera, Check, ChevronRight, Layers, Palette, Pencil, Trash2, X } from 'lucide-react'
import type { Book } from '../../types'
import { cn, formatDate } from '../../utils'
import { Button, Input, Select, Textarea } from '../ui/primitives'
import {
  BOOK_COVER_STYLE_ORDER,
  BOOK_COVER_STYLES,
  getBookCoverStyle,
  type BookCoverStyleId,
  type CustomShelf,
} from './shelfTypes'

export interface BookMetadataUpdate {
  id: string
  title: string
  authorName: string
  genre: string
  status: Book['status']
  description: string
}

export interface BookInspectDrawerProps {
  book: Book | null
  shelves: CustomShelf[]
  currentShelfId: string
  customStyles: Record<string, BookCoverStyleId>
  onClose: () => void
  onOpenBook: (book: Book) => void
  onUploadCover: (book: Book) => void
  onRemoveCover: (bookId: string) => void
  onSelectCoverStyle: (bookId: string, styleId: BookCoverStyleId) => void
  onMoveToShelf: (bookId: string, targetShelfId: string) => void
  onUpdateBook?: (patch: BookMetadataUpdate) => Promise<void>
  onDeleteBook?: (book: Book) => Promise<void>
}

export default function BookInspectDrawer({
  book,
  shelves,
  currentShelfId,
  customStyles,
  onClose,
  onOpenBook,
  onUploadCover,
  onRemoveCover,
  onSelectCoverStyle,
  onMoveToShelf,
  onUpdateBook,
  onDeleteBook,
}: BookInspectDrawerProps) {
  const [imgError, setImgError] = useState(false)
  const [isEditingMeta, setIsEditingMeta] = useState(false)
  const [metaTitle, setMetaTitle] = useState('')
  const [metaAuthor, setMetaAuthor] = useState('')
  const [metaGenre, setMetaGenre] = useState('')
  const [metaStatus, setMetaStatus] = useState<Book['status']>('writing')
  const [metaDescription, setMetaDescription] = useState('')
  const [isSavingMeta, setIsSavingMeta] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    setImgError(false)
    setIsEditingMeta(false)
    setConfirmingDelete(false)
    if (book) {
      setMetaTitle(book.title || '')
      setMetaAuthor(book.author_name || '')
      setMetaGenre(book.genre || '')
      setMetaStatus(book.status || 'writing')
      setMetaDescription(book.description || '')
    }
  }, [book?.id, book?.cover_image])

  useEffect(() => {
    if (!book) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [book, onClose])

  if (!book) return null

  const activeStyle = getBookCoverStyle(book.id, customStyles)
  const hasValidCover = Boolean(book.cover_image) && !imgError

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${book.title}`}
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-[380px] flex-col border-l border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-[hsl(var(--studio-edge))] px-5 py-3.5">
          <span className="text-[11px] font-bold uppercase tracking-widest text-surface-400">
            Volume Details
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close book inspector"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* 3D Book Preview + Cover Photo Actions */}
          <div className="flex flex-col items-center gap-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.45)] p-5">
            <div
              className="relative flex h-[206px] w-[144px] overflow-hidden rounded-l-[3px] rounded-r-[7px]"
              style={{
                boxShadow:
                  '-4px 10px 20px rgba(20, 14, 8, 0.35), 2px 0 6px rgba(20, 14, 8, 0.16)',
              }}
            >
              <div
                className="relative flex-1 overflow-hidden"
                style={
                  hasValidCover
                    ? undefined
                    : {
                        background: activeStyle.coverBackground,
                        color: activeStyle.textColor,
                      }
                }
              >
                {hasValidCover ? (
                  <img
                    src={book.cover_image}
                    alt={book.title}
                    onError={() => setImgError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="relative flex h-full w-full flex-col justify-between p-3.5 pl-4">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2.5 left-4 rounded-[2px] border"
                      style={{ borderColor: activeStyle.borderColor }}
                    />
                    <p
                      className="relative z-10 truncate pt-1 text-[8px] font-bold uppercase tracking-[0.18em]"
                      style={{ color: activeStyle.foilColor }}
                    >
                      {book.genre || 'Manuscript'}
                    </p>
                    <h3
                      className="relative z-10 my-auto line-clamp-4 font-serif text-base font-bold leading-snug"
                      style={{ color: activeStyle.textColor }}
                    >
                      {book.title}
                    </h3>
                    <div className="relative z-10 flex items-center pb-1">
                      <span
                        className="h-[1px] flex-1 opacity-50"
                        style={{ background: activeStyle.foilColor }}
                      />
                      <span
                        className="mx-1.5 h-1.5 w-1.5 rotate-45 border opacity-75"
                        style={{ borderColor: activeStyle.foilColor }}
                      />
                      <span
                        className="h-[1px] flex-1 opacity-50"
                        style={{ background: activeStyle.foilColor }}
                      />
                    </div>
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-3"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(0,0,0,0.34) 0%, rgba(255,255,255,0.16) 42%, rgba(0,0,0,0.2) 66%, transparent 100%)',
                  }}
                />
              </div>
              <div
                aria-hidden="true"
                className="w-[6px] shrink-0 border-l border-black/20"
                style={{
                  background:
                    'repeating-linear-gradient(180deg, #f3ecdc 0px, #f3ecdc 1px, #dcd2bc 1px, #dcd2bc 2px)',
                }}
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button variant="secondary" size="xs" onClick={() => onUploadCover(book)}>
                <Camera className="h-3.5 w-3.5" />
                {book.cover_image ? 'Change Cover Art' : 'Upload Cover Art'}
              </Button>
              {book.cover_image && (
                <Button
                  variant="danger"
                  size="xs"
                  onClick={() => onRemoveCover(book.id)}
                  title="Remove custom cover art"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </Button>
              )}
            </div>
          </div>

          {/* Metadata & Synopsis */}
          <div className="space-y-2.5">
            {isEditingMeta ? (
              <div className="space-y-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.4)] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-surface-200">Edit Book Details</span>
                  <button
                    type="button"
                    onClick={() => setIsEditingMeta(false)}
                    className="text-[11px] text-surface-400 hover:text-surface-200"
                  >
                    Cancel
                  </button>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-surface-400">Title *</label>
                  <Input
                    value={metaTitle}
                    onChange={(e) => setMetaTitle(e.target.value)}
                    placeholder="Book title"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-surface-400">Author Name</label>
                  <Input
                    value={metaAuthor}
                    onChange={(e) => setMetaAuthor(e.target.value)}
                    placeholder="Pen name or author"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-surface-400">Genre</label>
                    <Input
                      value={metaGenre}
                      onChange={(e) => setMetaGenre(e.target.value)}
                      placeholder="Fantasy, Sci-Fi…"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-surface-400">Status</label>
                    <Select
                      value={metaStatus}
                      onChange={(e) => setMetaStatus(e.target.value as Book['status'])}
                    >
                      <option value="writing">Writing</option>
                      <option value="editing">Editing</option>
                      <option value="completed">Completed</option>
                    </Select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-surface-400">Synopsis</label>
                  <Textarea
                    value={metaDescription}
                    onChange={(e) => setMetaDescription(e.target.value)}
                    rows={3}
                    placeholder="A brief summary…"
                    className="resize-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button variant="secondary" size="xs" onClick={() => setIsEditingMeta(false)} disabled={isSavingMeta}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="xs"
                    disabled={!metaTitle.trim() || isSavingMeta || !onUpdateBook}
                    onClick={async () => {
                      if (!onUpdateBook || !metaTitle.trim()) return
                      setIsSavingMeta(true)
                      try {
                        await onUpdateBook({
                          id: book.id,
                          title: metaTitle.trim(),
                          authorName: metaAuthor.trim(),
                          genre: metaGenre.trim(),
                          status: metaStatus,
                          description: metaDescription.trim(),
                        })
                        setIsEditingMeta(false)
                      } finally {
                        setIsSavingMeta(false)
                      }
                    }}
                  >
                    {isSavingMeta ? 'Saving…' : 'Save Details'}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {book.genre && (
                    <span className="rounded-full bg-[hsl(var(--brand-green-bg))] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--brand-green))]">
                      {book.genre}
                    </span>
                  )}
                  <span className="rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[10px] font-medium capitalize text-surface-400">
                    {book.status || 'writing'}
                  </span>
                  <span className="ml-auto text-[11px] text-surface-500">
                    Updated {formatDate(book.updated_at)}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-serif text-xl font-bold leading-snug text-surface-50">
                      {book.title}
                    </h2>
                    {book.author_name && (
                      <p className="text-xs font-medium text-surface-400">by {book.author_name}</p>
                    )}
                  </div>
                  {onUpdateBook && (
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setMetaTitle(book.title || '')
                        setMetaAuthor(book.author_name || '')
                        setMetaGenre(book.genre || '')
                        setMetaStatus(book.status || 'writing')
                        setMetaDescription(book.description || '')
                        setIsEditingMeta(true)
                      }}
                      title="Edit book metadata"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </Button>
                  )}
                </div>
                <p className="selectable text-xs leading-relaxed text-surface-300">
                  {book.description || 'No description yet. Add worldbuilding notes, chapters, and lore inside the studio.'}
                </p>
              </>
            )}
          </div>

          {/* Cloth & Spine Style Swatches */}
          <div className="space-y-2.5 border-t border-[hsl(var(--studio-edge))] pt-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-surface-200">
                <Palette className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" />
                Binding & Spine Style
              </span>
              <span className="text-[11px] text-surface-400">{activeStyle.label}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {BOOK_COVER_STYLE_ORDER.map((styleId) => {
                const cfg = BOOK_COVER_STYLES[styleId]
                const active = activeStyle.id === styleId
                return (
                  <button
                    key={styleId}
                    type="button"
                    onClick={() => onSelectCoverStyle(book.id, styleId)}
                    title={cfg.label}
                    aria-label={`Set binding style to ${cfg.label}`}
                    aria-pressed={active}
                    className={cn(
                      'relative flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform hover:scale-105',
                      active
                        ? 'border-[hsl(var(--brand-green))] ring-2 ring-[hsl(var(--brand-green)/0.35)]'
                        : 'border-[hsl(var(--studio-edge))]'
                    )}
                    style={{ background: cfg.swatch }}
                  >
                    {active && (
                      <Check
                        className={cn(
                          'h-3.5 w-3.5',
                          cfg.isLight ? 'text-surface-100' : 'text-white'
                        )}
                      />
                    )}
                  </button>
                )
              })}
            </div>
            {book.cover_image && (
              <p className="text-[11px] text-surface-500">
                Serves as fallback binding and gilt trim if cover art is removed.
              </p>
            )}
          </div>

          {/* Shelf Assignment */}
          <div className="space-y-2 border-t border-[hsl(var(--studio-edge))] pt-4">
            <label
              htmlFor="inspect-book-shelf-select"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-surface-200"
            >
              <Layers className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" />
              Shelf Location
            </label>
            <Select
              id="inspect-book-shelf-select"
              value={currentShelfId}
              onChange={(e) => onMoveToShelf(book.id, e.target.value)}
            >
              {shelves.map((shelf) => (
                <option key={shelf.id} value={shelf.id}>
                  {shelf.name}
                </option>
              ))}
            </Select>
          </div>

          {/* Danger Zone: Delete Book */}
          {onDeleteBook && (
            <div className="space-y-2 border-t border-[hsl(var(--studio-edge))] pt-4">
              {confirmingDelete ? (
                <div className="space-y-2.5 rounded-xl border border-danger-500/40 bg-danger-500/10 p-3">
                  <p className="text-xs font-medium text-danger-400">
                    Permanently delete &ldquo;{book.title}&rdquo; along with all its chapters, maps, and worldbuilding records?
                  </p>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => setConfirmingDelete(false)}
                      disabled={isDeleting}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="danger"
                      size="xs"
                      disabled={isDeleting}
                      onClick={async () => {
                        setIsDeleting(true)
                        try {
                          await onDeleteBook(book)
                          setConfirmingDelete(false)
                        } finally {
                          setIsDeleting(false)
                        }
                      }}
                    >
                      {isDeleting ? 'Deleting…' : 'Confirm Delete'}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  variant="danger"
                  size="xs"
                  onClick={() => setConfirmingDelete(true)}
                  className="w-full justify-center"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Book
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="flex items-center gap-2.5 border-t border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-header))] px-5 py-4">
          <Button variant="secondary" size="md" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="primary"
            size="md"
            className="flex-1"
            onClick={() => onOpenBook(book)}
          >
            Open Book
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </aside>
    </div>
  )
}
