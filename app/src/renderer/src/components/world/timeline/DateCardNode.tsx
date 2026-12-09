import { useId } from 'react'
import { Calendar, GitBranch, Link2, Pencil, BookOpen, Users, MapPin } from 'lucide-react'
import {
  VERSE_CARD_HEIGHT,
  VERSE_CARD_WIDTH,
  type VerseCardMeta,
  type VerseLinkedEntity,
} from '../../../../../shared/verseTimeline'
import type { VerseTimelineEvent } from '../../../types'
import { cn } from '../../../utils'
import { TimelineVignette, VERSE_RIBBON_STYLES } from './TimelineArtwork'

export interface DateCardNodeProps {
  event: VerseTimelineEvent
  meta: VerseCardMeta
  x: number
  y: number
  rotation: number
  isSelected: boolean
  isInLineage: boolean
  isDragging: boolean
  isConnectSource: boolean
  isConnectTarget: boolean
  connectModeActive: boolean
  isDimmed: boolean
  onPointerDownCard: (e: React.PointerEvent<HTMLDivElement>, event: VerseTimelineEvent) => void
  onSelect: (event: VerseTimelineEvent) => void
  onOpenEditor: (event: VerseTimelineEvent) => void
  onCreateBranch: (event: VerseTimelineEvent) => void
  onStartConnectDrag: (e: React.PointerEvent<HTMLButtonElement>, event: VerseTimelineEvent) => void
  onFinishConnect: (event: VerseTimelineEvent) => void
  onOpenLinkedEntity: (entity: VerseLinkedEntity) => void
}

function LinkedEntityIcon({ type }: { type: VerseLinkedEntity['type'] }) {
  if (type === 'chapter') return <BookOpen className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
  if (type === 'character') return <Users className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
  return <MapPin className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
}

export default function DateCardNode({
  event,
  meta,
  x,
  y,
  rotation,
  isSelected,
  isInLineage,
  isDragging,
  isConnectSource,
  isConnectTarget,
  connectModeActive,
  isDimmed,
  onPointerDownCard,
  onSelect,
  onOpenEditor,
  onCreateBranch,
  onStartConnectDrag,
  onFinishConnect,
  onOpenLinkedEntity,
}: DateCardNodeProps) {
  const ribbonStyle = VERSE_RIBBON_STYLES[meta.ribbon] ?? VERSE_RIBBON_STYLES.olive
  const rawUid = useId()
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '')
  const activeTilt = isDragging ? rotation * 0.45 : isSelected ? rotation * 0.65 : rotation

  return (
    <div
      data-date-card-id={event.id}
      style={{
        left: x,
        top: y,
        width: VERSE_CARD_WIDTH,
        minHeight: VERSE_CARD_HEIGHT,
        transform: `rotate(${activeTilt}deg)${isDragging ? ' scale(1.02)' : ''}`,
      }}
      onPointerDown={(e) => {
        if (connectModeActive) {
          e.stopPropagation()
          onFinishConnect(event)
          return
        }
        onPointerDownCard(e, event)
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (!connectModeActive) onSelect(event)
      }}
      onDoubleClick={(e) => {
        e.stopPropagation()
        if (!connectModeActive) onOpenEditor(event)
      }}
      className={cn(
        'group absolute select-none rounded-[16px] border bg-[hsl(var(--studio-paper))] text-[hsl(var(--studio-ink))]',
        isDragging ? 'z-30 cursor-grabbing transition-none' : 'transition-[box-shadow,transform,border-color,opacity] duration-200 hover:z-20 cursor-grab',
        isSelected && 'z-20 border-[hsl(var(--brand-green))] ring-2 ring-[hsl(var(--brand-green)/0.38)]',
        !isSelected && isInLineage && 'border-[hsl(var(--theme-secondary)/0.75)] ring-1 ring-[hsl(var(--theme-secondary)/0.35)]',
        !isSelected && !isInLineage && 'border-[hsl(var(--studio-edge))]',
        isConnectSource && 'ring-2 ring-amber-500 border-amber-500',
        isConnectTarget && 'ring-2 ring-[hsl(var(--brand-green))] border-[hsl(var(--brand-green))] shadow-xl',
        isDimmed && 'opacity-30'
      )}
    >
      {/* Tactile Card Paper Gradient & Shadow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[16px]"
        style={{
          background:
            'linear-gradient(155deg, hsl(var(--studio-paper)) 0%, hsl(var(--studio-header) / 0.85) 100%)',
          boxShadow: isDragging
            ? '0 22px 42px hsl(var(--studio-shadow) / 0.24), 0 6px 14px hsl(var(--studio-shadow) / 0.14)'
            : isSelected
              ? '0 16px 34px hsl(var(--studio-shadow) / 0.18), 0 4px 10px hsl(var(--studio-shadow) / 0.10)'
              : '0 10px 24px hsl(var(--studio-shadow) / 0.13), 0 2px 6px hsl(var(--studio-shadow) / 0.08)',
        }}
      />

      {/* Double Inset Hairline Frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[6px] rounded-[11px] border border-[hsl(var(--studio-edge)/0.7)]"
      />

      {/* Floating Quick Action Pills */}
      <div
        data-date-card-actions="true"
        onPointerDown={(e) => e.stopPropagation()}
        className={cn(
          'absolute -top-8 left-2 z-30 items-center gap-1 rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.96)] px-1.5 py-0.5 shadow-md backdrop-blur-sm',
          isSelected ? 'flex' : 'hidden group-hover:flex group-focus-within:flex'
        )}
      >
        <button
          type="button"
          onClick={() => onCreateBranch(event)}
          title="Branch a new moment from this card"
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-[hsl(var(--brand-green))] hover:bg-[hsl(var(--brand-green-bg))]"
        >
          <GitBranch className="h-3 w-3" aria-hidden="true" />
          Branch
        </button>
        <button
          type="button"
          onClick={() => onOpenEditor(event)}
          title="Edit date card"
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-surface-200 hover:bg-surface-850"
        >
          <Pencil className="h-3 w-3" aria-hidden="true" />
          Edit
        </button>
        <button
          type="button"
          data-connect-port="true"
          onPointerDown={(e) => onStartConnectDrag(e, event)}
          title="Drag onto another card to connect"
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-surface-300 hover:bg-surface-850 hover:text-surface-100 cursor-crosshair"
        >
          <Link2 className="h-3 w-3" aria-hidden="true" />
          Link
        </button>
      </div>

      {/* Swallowtail Bookmark Ribbon Flag */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-[2px] right-4 z-10 h-[50px] w-[30px] drop-shadow-sm">
        <svg viewBox="0 0 30 50" className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id={`${uid}-rib`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={ribbonStyle.top} />
              <stop offset="100%" stopColor={ribbonStyle.bottom} />
            </linearGradient>
          </defs>
          <path
            d="M3 0H27V47L15 39L3 47Z"
            fill={`url(#${uid}-rib)`}
            stroke={ribbonStyle.fold}
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <path d="M5.5 2V41.5M24.5 2V41.5" stroke={ribbonStyle.star} strokeWidth="0.6" opacity="0.35" />
          <path
            d="M15 16L16.7 21.1L21.8 22.8L16.7 24.5L15 29.6L13.3 24.5L8.2 22.8L13.3 21.1Z"
            fill={ribbonStyle.star}
          />
        </svg>
      </div>

      {/* Card Inner Content */}
      <div className="relative z-10 flex min-h-[190px] flex-col justify-between p-5 pr-4">
        <div className={meta.customImage || meta.vignette !== 'none' ? 'max-w-[178px]' : 'max-w-[232px]'}>
          {/* Date Header Row */}
          <div className="flex items-center gap-2 text-surface-50">
            <Calendar className="h-[17px] w-[17px] shrink-0 text-[hsl(var(--brand-green))]" aria-hidden="true" />
            <span
              className="truncate text-[25px] font-semibold leading-none tracking-tight"
              style={{ fontFamily: 'var(--theme-font-heading)' }}
            >
              {event.event_date || 'Undated'}
            </span>
          </div>

          {/* Uppercase Subtitle (Weekday / Era / Year) */}
          {meta.subtitle && (
            <p className="mt-1.5 truncate text-[10.5px] font-semibold uppercase tracking-[0.2em] text-surface-400">
              {meta.subtitle}
            </p>
          )}

          {/* Crisp Hairline Rule */}
          <div aria-hidden="true" className="my-2.5 h-[1.5px] w-7 rounded-full bg-[hsl(var(--theme-secondary)/0.55)]" />

          {/* Italic Serif Event Title */}
          <h3
            className="line-clamp-2 text-[17px] font-medium italic leading-snug text-surface-100"
            style={{ fontFamily: 'var(--theme-font-heading)' }}
          >
            {event.title || 'Untitled Moment'}
          </h3>

          {event.description && (
            <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-surface-400">
              {event.description}
            </p>
          )}
        </div>

        {/* Linked Chapters / Characters / Locations */}
        {meta.linkedEntities.length > 0 && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="mt-2.5 flex max-w-[175px] flex-wrap gap-1"
          >
            {meta.linkedEntities.slice(0, 2).map((entity) => (
              <button
                key={`${entity.type}:${entity.id}`}
                type="button"
                onClick={() => onOpenLinkedEntity(entity)}
                title={`Open ${entity.type}: ${entity.label}`}
                className="inline-flex max-w-[155px] items-center gap-1 rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.65)] px-2 py-0.5 text-[10px] font-medium text-surface-200 transition-colors hover:border-[hsl(var(--brand-green))] hover:text-[hsl(var(--brand-green))]"
              >
                <LinkedEntityIcon type={entity.type} />
                <span className="truncate">{entity.label}</span>
              </button>
            ))}
            {meta.linkedEntities.length > 2 && (
              <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.45)] px-1.5 py-0.5 text-[10px] font-medium text-surface-400">
                +{meta.linkedEntities.length - 2}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom-Right Watercolor Vignette Artwork */}
      {meta.customImage ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3.5 right-3.5 z-10 h-[72px] w-[72px] overflow-hidden rounded-lg drop-shadow-[0_2px_4px_rgba(0,0,0,0.1)]"
        >
          <img src={meta.customImage} alt="" className="h-full w-full object-cover object-center" />
        </div>
      ) : meta.vignette !== 'none' ? (
        <TimelineVignette
          id={meta.vignette}
          className="pointer-events-none absolute bottom-2 right-2.5 z-10 h-[96px] w-[102px] drop-shadow-[0_2px_4px_rgba(0,0,0,0.08)]"
        />
      ) : null}

      {/* Interactive Connector Ports (Right & Bottom Perimeter) */}
      <button
        type="button"
        data-connect-port="true"
        onPointerDown={(e) => onStartConnectDrag(e, event)}
        aria-label={`Connect from ${event.title}`}
        title="Drag to connect to another date card"
        className={cn(
          'absolute -right-2 top-1/2 z-30 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-[hsl(var(--studio-paper))] bg-[hsl(var(--brand-green))] shadow transition-all cursor-crosshair hover:scale-125',
          isSelected || isConnectSource ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        )}
      />
      <button
        type="button"
        data-connect-port="true"
        onPointerDown={(e) => onStartConnectDrag(e, event)}
        aria-label={`Branch down from ${event.title}`}
        title="Drag to branch to another date card"
        className={cn(
          'absolute -bottom-2 left-1/2 z-30 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-[hsl(var(--studio-paper))] bg-[hsl(var(--theme-secondary))] shadow transition-all cursor-crosshair hover:scale-125',
          isSelected || isConnectSource ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        )}
      />
    </div>
  )
}
