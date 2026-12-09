import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Camera, ChevronRight, SlidersHorizontal } from 'lucide-react'
import type { Book } from '../../types'
import { cn, formatDate } from '../../utils'
import type { BookCoverStyleConfig, ShelfViewMode } from './shelfTypes'

export interface BookOnShelfProps {
  book: Book
  viewMode: ShelfViewMode
  coverStyle: BookCoverStyleConfig
  isSelected: boolean
  isDragging: boolean
  dropIndicator: 'before' | 'after' | null
  isDarkShelf: boolean
  popoverPlacement?: 'top' | 'bottom'
  popoverAlign?: 'left' | 'center' | 'right'
  onSelect: (book: Book) => void
  onOpen: (book: Book) => void
  onUploadCover: (book: Book) => void
  onDragStart: (e: React.DragEvent<HTMLDivElement>, bookId: string) => void
  onDragOver: (e: React.DragEvent<HTMLDivElement>, bookId: string) => void
  onDrop: (e: React.DragEvent<HTMLDivElement>, bookId: string) => void
  onDragEnd: () => void
}

function spineDimensions(bookId: string): { width: number; height: number } {
  let hash = 0
  for (let i = 0; i < bookId.length; i++) {
    hash = (hash * 33 + bookId.charCodeAt(i)) >>> 0
  }
  const widths = [46, 50, 54, 48, 52]
  const heights = [164, 170, 176, 167, 173]
  return {
    width: widths[hash % widths.length],
    height: heights[(hash >>> 3) % heights.length],
  }
}

function spineTitleClass(title: string): string {
  const len = title.trim().length
  if (len > 26) return 'text-[10.5px] leading-[1.15]'
  if (len > 20) return 'text-[11px] leading-[1.2]'
  return 'text-[13px] leading-[1.25]'
}

const SPINE_PAGE_FRACTIONS = [
  0.04, 0.09, 0.14, 0.19, 0.24, 0.29, 0.34, 0.39, 0.44, 0.49,
  0.54, 0.59, 0.64, 0.69, 0.74, 0.79, 0.84, 0.89, 0.94,
]

function BookTopPages({
  bookId,
  viewMode,
  boardColor,
  foilColor,
}: {
  bookId: string
  viewMode: ShelfViewMode
  boardColor: string
  foilColor: string
}) {
  const safeId = bookId.replace(/[^a-zA-Z0-9_-]/g, '')
  const isCovers = viewMode === 'covers'
  const outerTopL = isCovers ? 7 : 18
  const outerTopR = 100 - outerTopL
  const boardBot = isCovers ? 3.5 : 8.5
  const boardTop = isCovers ? 2.5 : 6.2
  const innerBotL = boardBot
  const innerBotR = 100 - boardBot
  const innerTopL = outerTopL + boardTop
  const innerTopR = outerTopR - boardTop

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="shelf-book-top-pages pointer-events-none absolute inset-x-0 bottom-[calc(100%-1px)] w-full overflow-visible"
    >
      <defs>
        <linearGradient id={`wyt-pages-depth-${safeId}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#f5e9d0" />
          <stop offset="32%" stopColor="#e8d6b3" />
          <stop offset="72%" stopColor="#cbb58b" />
          <stop offset="100%" stopColor="#8e7855" />
        </linearGradient>
        <linearGradient id={`wyt-board-shade-${safeId}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="45%" stopColor="#000000" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.58" />
        </linearGradient>
        <linearGradient id={`wyt-back-ao-${safeId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b130a" stopOpacity="0.48" />
          <stop offset="28%" stopColor="#1b130a" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#1b130a" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Left hardcover board receding in perspective */}
      <polygon
        points={`0,100 ${outerTopL},0 ${innerTopL},0 ${innerBotL},100`}
        fill={boardColor}
      />
      <polygon
        points={`0,100 ${outerTopL},0 ${innerTopL},0 ${innerBotL},100`}
        fill={`url(#wyt-board-shade-${safeId})`}
      />

      {/* Right hardcover board receding in perspective */}
      <polygon
        points={`100,100 ${outerTopR},0 ${innerTopR},0 ${innerBotR},100`}
        fill={boardColor}
      />
      <polygon
        points={`100,100 ${outerTopR},0 ${innerTopR},0 ${innerBotR},100`}
        fill={`url(#wyt-board-shade-${safeId})`}
      />

      {/* Recessed cream paper block */}
      <polygon
        points={`${innerBotL},100 ${innerTopL},0 ${innerTopR},0 ${innerBotR},100`}
        fill={`url(#wyt-pages-depth-${safeId})`}
      />

      {/* Converging paper leaf & signature lines */}
      {SPINE_PAGE_FRACTIONS.map((t, idx) => {
        const xBot = innerBotL + (innerBotR - innerBotL) * t
        const xTop = innerTopL + (innerTopR - innerTopL) * t
        const isQuireSeam = idx % 4 === 1
        const isHighlight = idx % 2 === 0
        return (
          <line
            key={idx}
            x1={xBot}
            y1={99}
            x2={xTop}
            y2={1}
            stroke={isHighlight ? '#fff9eb' : '#7b6543'}
            strokeWidth={isQuireSeam ? 1.55 : isHighlight ? 1.15 : 1.05}
            strokeOpacity={isQuireSeam ? 0.44 : isHighlight ? 0.42 : 0.28}
          />
        )
      })}

      {/* Inner board-to-page gutter shadows */}
      <line
        x1={innerBotL}
        y1={100}
        x2={innerTopL}
        y2={0}
        stroke="#2a1c0e"
        strokeWidth="1.8"
        strokeOpacity="0.45"
      />
      <line
        x1={innerBotR}
        y1={100}
        x2={innerTopR}
        y2={0}
        stroke="#2a1c0e"
        strokeWidth="1.8"
        strokeOpacity="0.45"
      />

      {/* Far-edge ambient occlusion fading into the shelf recess */}
      <polygon
        points={`${innerBotL},100 ${innerTopL},0 ${innerTopR},0 ${innerBotR},100`}
        fill={`url(#wyt-back-ao-${safeId})`}
      />

      {/* Spine-side hollow & woven headband accent */}
      <path
        d={`M ${innerBotL},100 Q 50,91 ${innerBotR},100 L ${innerBotR},96.5 Q 50,88.5 ${innerBotL},96.5 Z`}
        fill={foilColor}
        fillOpacity="0.42"
      />
      <path
        d={`M 0,100 L 100,100 L 100,97.5 Q 50,94 0,97.5 Z`}
        fill="#140e08"
        fillOpacity="0.34"
      />

      {/* Subtle outer edge rim highlights catching overhead light */}
      <line
        x1={0.6}
        y1={100}
        x2={outerTopL + 0.5}
        y2={0}
        stroke="#ffffff"
        strokeWidth="0.9"
        strokeOpacity="0.22"
      />
      <line
        x1={99.4}
        y1={100}
        x2={outerTopR - 0.5}
        y2={0}
        stroke="#ffffff"
        strokeWidth="0.9"
        strokeOpacity="0.16"
      />
    </svg>
  )
}

export default function BookOnShelf({
  book,
  viewMode,
  coverStyle,
  isSelected,
  isDragging,
  dropIndicator,
  isDarkShelf,
  popoverPlacement = 'bottom',
  popoverAlign = 'center',
  onSelect,
  onOpen,
  onUploadCover,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: BookOnShelfProps) {
  const [imgError, setImgError] = useState(false)
  const clickTimerRef = useRef<number | null>(null)

  const clearClickTimer = () => {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current)
      clickTimerRef.current = null
    }
  }

  useEffect(() => {
    setImgError(false)
  }, [book.cover_image])

  useEffect(() => {
    return () => clearClickTimer()
  }, [])

  const hasValidCover = Boolean(book.cover_image) && !imgError
  const spineSize = useMemo(() => spineDimensions(book.id), [book.id])

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    clearClickTimer()
    if (e.detail >= 2) return
    clickTimerRef.current = window.setTimeout(() => {
      clickTimerRef.current = null
      onSelect(book)
    }, 220)
  }

  const handleDoubleClick = () => {
    clearClickTimer()
    onOpen(book)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter') {
      e.preventDefault()
      onOpen(book)
    } else if (e.key === ' ') {
      e.preventDefault()
      onSelect(book)
    }
  }

  return (
    <div
      id={`dashboard-book-${book.id}`}
      role="button"
      tabIndex={0}
      aria-label={`${book.title}${book.genre ? `, ${book.genre}` : ''}. Click to inspect, double-click or press Enter to open.`}
      aria-pressed={isSelected}
      data-dragging={isDragging}
      data-view={viewMode}
      style={{
        '--shelf-spine-width': `${spineSize.width}px`,
        '--shelf-binding-edge': coverStyle.swatch,
      } as CSSProperties}
      draggable
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
      onDragStart={(e) => {
        clearClickTimer()
        onDragStart(e, book.id)
      }}
      onDragOver={(e) => onDragOver(e, book.id)}
      onDrop={(e) => onDrop(e, book.id)}
      onDragEnd={onDragEnd}
      className={cn(
        'shelf-book group/book relative flex shrink-0 cursor-grab select-none items-end outline-none transition-transform duration-200 ease-out active:cursor-grabbing motion-reduce:transition-none',
        'hover:z-30 focus-visible:z-30',
        isSelected && 'z-20',
        isDragging && 'opacity-40 scale-95'
      )}
    >
      {/* Insertion indicator line when dragging */}
      {dropIndicator === 'before' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-2 bottom-0 top-1 z-40 w-[3px] rounded-full bg-[hsl(var(--brand-green))] shadow-[0_0_8px_hsl(var(--brand-green))]"
        />
      )}
      {dropIndicator === 'after' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-2 bottom-0 top-1 z-40 w-[3px] rounded-full bg-[hsl(var(--brand-green))] shadow-[0_0_8px_hsl(var(--brand-green))]"
        />
      )}

      {/* Interactive Hover Preview Popover */}
      <div
        data-align={popoverAlign}
        data-placement={popoverPlacement}
        className={cn(
          'shelf-book-preview pointer-events-none absolute z-50 w-[256px] opacity-0 transition-all duration-150 motion-reduce:transition-none',
          popoverPlacement === 'bottom'
            ? 'top-full pt-6 -translate-y-1.5'
            : 'bottom-full pb-2.5 translate-y-1.5',
          popoverAlign === 'left'
            ? 'left-0'
            : popoverAlign === 'right'
              ? 'right-0'
              : 'left-1/2 -translate-x-1/2',
          'group-hover/book:pointer-events-auto group-hover/book:translate-y-0 group-hover/book:opacity-100',
          'group-focus-within/book:pointer-events-auto group-focus-within/book:translate-y-0 group-focus-within/book:opacity-100',
          isDragging && '!pointer-events-none !opacity-0'
        )}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <div className="shelf-book-preview-card relative rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3.5 text-left shadow-xl">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="truncate text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--brand-green))]">
              {book.genre || 'Story'}
            </span>
            <span className="shrink-0 text-[10px] text-surface-500">
              {formatDate(book.updated_at)}
            </span>
          </div>
          <p className="line-clamp-1 font-serif text-sm font-bold text-surface-50">
            {book.title}
          </p>
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-surface-400">
            {book.description || 'Pick up your manuscript, worldbuilding lore, and atlas.'}
          </p>
          <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-[hsl(var(--studio-edge))] pt-2.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onUploadCover(book)
                }}
                title="Upload custom cover"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[hsl(var(--studio-edge))] bg-surface-900/50 px-2 text-[11px] font-medium text-surface-300 transition-colors hover:bg-surface-850 hover:text-surface-100"
              >
                <Camera className="h-3 w-3" />
                Cover
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onSelect(book)
                }}
                title="Customize style & shelf"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[hsl(var(--studio-edge))] bg-surface-900/50 text-surface-300 transition-colors hover:bg-surface-850 hover:text-surface-100"
              >
                <SlidersHorizontal className="h-3 w-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onOpen(book)
              }}
              className="inline-flex h-7 items-center gap-1 rounded-md bg-[hsl(var(--brand-green))] px-2.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 dark:text-surface-950"
            >
              Open
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Physical Book Rendering */}
      <div className="flex flex-col items-center">
        <div className="shelf-book-binding pointer-events-none relative">
          <BookTopPages
            bookId={book.id}
            viewMode={viewMode}
            boardColor={hasValidCover ? '#231f1c' : coverStyle.swatch}
            foilColor={coverStyle.foilColor}
          />
          {viewMode === 'covers' ? (
            <div
              className={cn(
                'relative flex h-[184px] w-[126px] sm:h-[196px] sm:w-[136px] overflow-hidden rounded-l-[3px] rounded-r-[6px] transition-shadow duration-200',
                isSelected
                  ? 'ring-2 ring-[hsl(var(--brand-green))] ring-offset-2 ring-offset-transparent'
                  : 'group-focus-visible/book:ring-2 group-focus-visible/book:ring-[hsl(var(--brand-green))]'
              )}
              style={{
                boxShadow: isDarkShelf
                  ? '-3px 6px 14px rgba(0, 0, 0, 0.55), 1px 0 3px rgba(0, 0, 0, 0.4)'
                  : '-3px 6px 14px rgba(24, 16, 8, 0.28), 1px 0 3px rgba(24, 16, 8, 0.16)',
              }}
            >
              {/* Front board */}
              <div
                className="relative flex-1 overflow-hidden"
                style={
                  hasValidCover
                    ? undefined
                    : { background: coverStyle.coverBackground, color: coverStyle.textColor }
                }
              >
                {hasValidCover ? (
                  <>
                    <img
                      src={book.cover_image}
                      alt={book.title}
                      draggable={false}
                      onError={() => setImgError(true)}
                      className="h-full w-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.08) 9%, transparent 18%, transparent 94%, rgba(0,0,0,0.16) 100%)',
                      }}
                    />
                  </>
                ) : (
                  <div className="relative flex h-full w-full flex-col justify-between p-3 pl-4">
                    {/* Foil inner border */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2 left-3.5 rounded-[2px] border"
                      style={{ borderColor: coverStyle.borderColor }}
                    />
                    <div className="relative z-10 pt-1">
                      <p
                        className="truncate text-[8px] font-bold uppercase tracking-[0.18em]"
                        style={{ color: coverStyle.foilColor }}
                      >
                        {book.genre || 'Manuscript'}
                      </p>
                    </div>
                    <div className="relative z-10 my-auto py-1">
                      <h3
                        className="line-clamp-3 font-serif text-[14px] font-bold leading-snug tracking-tight"
                        style={{ color: coverStyle.textColor }}
                      >
                        {book.title}
                      </h3>
                    </div>
                    <div className="relative z-10 flex items-center justify-between pb-1">
                      <span
                        className="h-[1px] flex-1 opacity-50"
                        style={{ background: coverStyle.foilColor }}
                      />
                      <span
                        className="mx-1.5 h-1.5 w-1.5 rotate-45 border opacity-75"
                        style={{ borderColor: coverStyle.foilColor }}
                      />
                      <span
                        className="h-[1px] flex-1 opacity-50"
                        style={{ background: coverStyle.foilColor }}
                      />
                    </div>
                  </div>
                )}

                {/* Left binding crease & groove */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-3"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(0,0,0,0.34) 0%, rgba(255,255,255,0.16) 42%, rgba(0,0,0,0.2) 66%, transparent 100%)',
                  }}
                />
              </div>

              {/* Right cream page block thickness */}
              <div
                aria-hidden="true"
                className="w-[5px] shrink-0 border-l border-black/20"
                style={{
                  background:
                    'repeating-linear-gradient(180deg, #f3ecdc 0px, #f3ecdc 1px, #dcd2bc 1px, #dcd2bc 2px)',
                }}
              />
            </div>
          ) : (
            <div
              className={cn(
                'relative flex flex-col items-center justify-between overflow-hidden rounded-t-[4px] rounded-b-[2px] px-1.5 py-2.5 transition-shadow duration-200',
                isSelected
                  ? 'ring-2 ring-[hsl(var(--brand-green))] ring-offset-2 ring-offset-transparent'
                  : 'group-focus-visible/book:ring-2 group-focus-visible/book:ring-[hsl(var(--brand-green))]'
              )}
              style={{
                width: `${spineSize.width}px`,
                height: `${spineSize.height}px`,
                background: hasValidCover ? '#161616' : coverStyle.spineBackground,
                color: hasValidCover ? '#ffffff' : coverStyle.textColor,
                boxShadow: isDarkShelf
                  ? '-2px 4px 10px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.14)'
                  : '-2px 4px 10px rgba(24, 16, 8, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.2)',
              }}
            >
              {hasValidCover && (
                <>
                  <img
                    src={book.cover_image}
                    alt=""
                    draggable={false}
                    onError={() => setImgError(true)}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(0,0,0,0.48) 0%, rgba(255,255,255,0.14) 22%, rgba(0,0,0,0.28) 52%, rgba(0,0,0,0.52) 100%), linear-gradient(180deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.44) 50%, rgba(0,0,0,0.36) 100%)',
                    }}
                  />
                </>
              )}

              {/* Top gilt rib */}
              <div className="relative z-10 flex w-full flex-col gap-[2px] px-0.5 opacity-85">
                <span className="h-[2px] w-full rounded-full" style={{ background: coverStyle.foilColor }} />
                <span className="h-[1px] w-full opacity-60" style={{ background: coverStyle.foilColor }} />
              </div>

              {/* Vertical spine title */}
              <div className="relative z-10 my-1.5 flex min-h-0 flex-1 w-full items-center justify-center overflow-hidden px-0.5">
                <span
                  className={cn(
                    'max-h-[158px] overflow-hidden text-center font-serif font-bold tracking-wide [writing-mode:vertical-rl]',
                    spineTitleClass(book.title)
                  )}
                  style={{
                    color: hasValidCover ? '#ffffff' : coverStyle.textColor,
                    textShadow: hasValidCover
                      ? '0 1px 4px rgba(0,0,0,0.9), 0 0 10px rgba(0,0,0,0.55)'
                      : undefined,
                  }}
                >
                  {book.title}
                </span>
              </div>

              {/* Bottom gilt rib */}
              <div className="relative z-10 flex w-full flex-col items-center gap-1.5 px-0.5">
                <div className="flex w-full flex-col gap-[2px] opacity-85">
                  <span className="h-[1px] w-full opacity-60" style={{ background: coverStyle.foilColor }} />
                  <span className="h-[2px] w-full rounded-full" style={{ background: coverStyle.foilColor }} />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* The contact shadow stays on the shelf as the book tilts. */}
        <div
          aria-hidden="true"
          className="h-[3px] w-[90%] rounded-full"
          style={{
            background: isDarkShelf
              ? 'radial-gradient(ellipse at center, rgba(0,0,0,0.65) 0%, transparent 78%)'
              : 'radial-gradient(ellipse at center, rgba(32,18,6,0.36) 0%, transparent 78%)',
          }}
        />
      </div>
    </div>
  )
}
