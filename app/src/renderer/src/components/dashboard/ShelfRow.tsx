import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { Book } from '../../types'
import { cn } from '../../utils'
import BookOnShelf from './BookOnShelf'
import {
  getBookCoverStyle,
  type BookCoverStyleId,
  type CustomShelf,
  type ShelfThemeConfig,
  type ShelfViewMode,
} from './shelfTypes'

export interface ShelfRowProps {
  shelf: CustomShelf
  books: Book[]
  totalBooksOnShelf: number
  viewMode: ShelfViewMode
  theme: ShelfThemeConfig
  bookStyles: Record<string, BookCoverStyleId>
  selectedBookId: string | null
  draggedBookId: string | null
  canDelete: boolean
  isFiltering: boolean
  onSelectBook: (book: Book) => void
  onOpenBook: (book: Book) => void
  onUploadCover: (book: Book) => void
  onRenameShelf: (shelfId: string, nextName: string) => void
  onDeleteShelf: (shelfId: string) => void
  onMoveBook: (bookId: string, targetShelfId: string, targetIndex?: number) => void
  onStartDrag: (bookId: string) => void
  onEndDrag: () => void
  onCreateBook?: () => void
}

export default function ShelfRow({
  shelf,
  books,
  totalBooksOnShelf,
  viewMode,
  theme,
  bookStyles,
  selectedBookId,
  draggedBookId,
  canDelete,
  isFiltering,
  onSelectBook,
  onOpenBook,
  onUploadCover,
  onRenameShelf,
  onDeleteShelf,
  onMoveBook,
  onStartDrag,
  onEndDrag,
  onCreateBook,
}: ShelfRowProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(860)
  const [isEditingName, setIsEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(shelf.name)
  const [isShelfDragOver, setIsShelfDragOver] = useState(false)
  const [bookDropTarget, setBookDropTarget] = useState<{
    bookId: string
    position: 'before' | 'after'
  } | null>(null)

  useEffect(() => {
    setNameDraft(shelf.name)
  }, [shelf.name])

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const updateWidth = () => {
      const next = el.clientWidth
      if (next > 0) setContainerWidth(next)
    }
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const rows = useMemo(() => {
    if (books.length === 0) return [[]] as Book[][]
    const usable = Math.max(260, containerWidth - 32)
    const perRow =
      viewMode === 'covers'
        ? Math.max(2, Math.floor(usable / 156))
        : Math.max(4, Math.floor(usable / 60))
    const chunks: Book[][] = []
    for (let i = 0; i < books.length; i += perRow) {
      chunks.push(books.slice(i, i + perRow))
    }
    return chunks
  }, [books, containerWidth, viewMode])

  const commitRename = () => {
    const trimmed = nameDraft.trim()
    if (trimmed && trimmed !== shelf.name) {
      onRenameShelf(shelf.id, trimmed)
    } else {
      setNameDraft(shelf.name)
    }
    setIsEditingName(false)
  }

  const handleBookDragStart = (e: React.DragEvent<HTMLDivElement>, bookId: string) => {
    e.dataTransfer.setData('text/plain', bookId)
    e.dataTransfer.effectAllowed = 'move'
    onStartDrag(bookId)
  }

  const handleBookDragOver = (e: React.DragEvent<HTMLDivElement>, targetBookId: string) => {
    if (!draggedBookId) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'move'
    const rect = e.currentTarget.getBoundingClientRect()
    const position: 'before' | 'after' =
      e.clientX < rect.left + rect.width / 2 ? 'before' : 'after'
    setIsShelfDragOver(true)
    setBookDropTarget((prev) =>
      prev?.bookId === targetBookId && prev.position === position
        ? prev
        : { bookId: targetBookId, position }
    )
  }

  const handleBookDrop = (e: React.DragEvent<HTMLDivElement>, targetBookId: string) => {
    e.preventDefault()
    e.stopPropagation()
    const droppedBookId = e.dataTransfer.getData('text/plain') || draggedBookId
    const position = bookDropTarget?.bookId === targetBookId ? bookDropTarget.position : 'after'
    setBookDropTarget(null)
    setIsShelfDragOver(false)
    if (!droppedBookId || droppedBookId === targetBookId) {
      onEndDrag()
      return
    }
    const baseIdx = shelf.bookIds.indexOf(targetBookId)
    const targetIndex = baseIdx >= 0 ? baseIdx + (position === 'after' ? 1 : 0) : undefined
    onMoveBook(droppedBookId, shelf.id, targetIndex)
    onEndDrag()
  }

  const handleShelfDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (!draggedBookId) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setIsShelfDragOver(true)
    setBookDropTarget(null)
  }

  const handleShelfDragLeave = (e: React.DragEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsShelfDragOver(false)
      setBookDropTarget(null)
    }
  }

  const handleShelfDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault()
    const droppedBookId = e.dataTransfer.getData('text/plain') || draggedBookId
    setIsShelfDragOver(false)
    setBookDropTarget(null)
    if (!droppedBookId) return
    onMoveBook(droppedBookId, shelf.id)
    onEndDrag()
  }

  return (
    <section
      ref={containerRef}
      aria-label={`Shelf: ${shelf.name}`}
      onDragOver={handleShelfDragOver}
      onDragLeave={handleShelfDragLeave}
      onDrop={handleShelfDrop}
      className={cn(
        'shelf-section group/shelf relative rounded-lg transition-all duration-150 has-[.shelf-book:hover]:z-40 has-[.shelf-book:focus-within]:z-30',
        isShelfDragOver && theme.dropHighlightClass
      )}
    >
      {/* Shelf Header */}
      <div className="mb-2 flex items-center justify-between gap-3 px-2 pt-1">
        <div className="flex min-w-0 items-center gap-2.5">
          {isEditingName ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename()
                  if (e.key === 'Escape') {
                    setNameDraft(shelf.name)
                    setIsEditingName(false)
                  }
                }}
                onBlur={commitRename}
                autoFocus
                aria-label="Rename shelf"
                className="h-7 w-48 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2 text-xs font-semibold text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={commitRename}
                aria-label="Save shelf name"
                className="rounded p-1 text-[hsl(var(--brand-green))] hover:bg-black/10"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setNameDraft(shelf.name)
                  setIsEditingName(false)
                }}
                aria-label="Cancel rename"
                className={cn('rounded p-1 hover:bg-black/10', theme.headerMutedClass)}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <h2 className={cn('truncate font-serif text-base font-bold tracking-tight', theme.headerTextClass)}>
              {shelf.name}
            </h2>
          )}

          <span
            className={cn(
              'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums',
              theme.badgeClass
            )}
          >
            {isFiltering && books.length !== totalBooksOnShelf
              ? `${books.length} of ${totalBooksOnShelf}`
              : `${totalBooksOnShelf} ${totalBooksOnShelf === 1 ? 'book' : 'books'}`}
          </span>
        </div>

        <div className="flex items-center gap-1 opacity-75 transition-opacity group-hover/shelf:opacity-100 focus-within:opacity-100">
          {!isEditingName && (
            <button
              type="button"
              onClick={() => {
                setNameDraft(shelf.name)
                setIsEditingName(true)
              }}
              title="Rename shelf"
              aria-label={`Rename ${shelf.name}`}
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-black/10',
                theme.headerMutedClass
              )}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => onDeleteShelf(shelf.id)}
              title="Delete shelf (books move to Library)"
              aria-label={`Delete ${shelf.name}`}
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-danger-500/15 hover:text-danger-500',
                theme.headerMutedClass
              )}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Shelf Rows (each chunk rests cleanly on its own plank) */}
      <div className="space-y-3.5 overflow-visible">
        {rows.map((rowBooks, rowIndex) => (
          <div
            key={`${shelf.id}-row-${rowIndex}`}
            className="shelf-row-wrap relative z-10 overflow-visible has-[.shelf-book:hover]:z-40 has-[.shelf-book:focus-within]:z-30"
          >
            {/* Books Standing Area */}
            <div
              className={cn(
                'relative z-10 flex min-h-[164px] items-end overflow-visible px-4 pt-1.5',
                viewMode === 'covers' ? 'gap-5' : 'gap-2.5'
              )}
            >
              {rowBooks.length > 0 ? (
                rowBooks.map((book, bookIndex) => (
                  <BookOnShelf
                    key={book.id}
                    book={book}
                    viewMode={viewMode}
                    coverStyle={getBookCoverStyle(book.id, bookStyles)}
                    isSelected={selectedBookId === book.id}
                    isDragging={draggedBookId === book.id}
                    dropIndicator={
                      bookDropTarget?.bookId === book.id ? bookDropTarget.position : null
                    }
                    isDarkShelf={theme.isDarkSurface}
                    popoverPlacement="bottom"
                    popoverAlign={
                      bookIndex === 0
                        ? 'left'
                        : rowBooks.length >= 4 && bookIndex === rowBooks.length - 1
                          ? 'right'
                          : 'center'
                    }
                    onSelect={onSelectBook}
                    onOpen={onOpenBook}
                    onUploadCover={onUploadCover}
                    onDragStart={handleBookDragStart}
                    onDragOver={handleBookDragOver}
                    onDrop={handleBookDrop}
                    onDragEnd={onEndDrag}
                  />
                ))
              ) : (
                <div className="flex h-[156px] w-full items-center justify-center">
                  <div
                    className={cn(
                      'flex flex-col items-center gap-1.5 rounded-xl border border-dashed px-6 py-4 text-center',
                      theme.dividerClass
                    )}
                  >
                    <p className={cn('text-xs font-medium', theme.headerMutedClass)}>
                      {isFiltering
                        ? 'No books on this shelf match your filter.'
                        : 'Drag a book onto this shelf to organize it here.'}
                    </p>
                    {!isFiltering && onCreateBook && (
                      <button
                        type="button"
                        onClick={onCreateBook}
                        className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-[hsl(var(--brand-green))] px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 dark:text-surface-950"
                      >
                        <Plus className="h-3 w-3" />
                        New Story
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Physical Shelf Plank (Surface + Front Edge Lip + Cast Underside Shadow) */}
            <div aria-hidden="true" className="relative z-0 -mt-[1px]">
              <div
                className="h-3 w-full rounded-t-[2px] border-t"
                style={theme.plankTopStyle}
              />
              <div
                className="h-3.5 w-full rounded-b-[3px] border-b border-t"
                style={theme.plankEdgeStyle}
              />
              <div
                className="mx-1 h-3.5"
                style={theme.plankShadowStyle}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
