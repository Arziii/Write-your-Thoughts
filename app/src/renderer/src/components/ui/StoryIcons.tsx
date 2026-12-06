import type { ComponentType } from 'react'
import { cn } from '../../utils'

export type StoryEntityKind =
  | 'chapter'
  | 'character'
  | 'location'
  | 'organization'
  | 'world_rule'
  | 'codex'
  | 'wiki'
  | 'note'
  | 'maps'
  | 'relationship_manager'
  | 'verse_timeline'
  | 'timeline'
  | 'story_intelligence'

type GlyphProps = { className?: string }

export const STORY_ENTITY_ACCENT: Record<StoryEntityKind, { text: string; badge: string }> = {
  chapter: {
    text: 'text-[hsl(var(--brand-green))]',
    badge: 'bg-[hsl(var(--brand-green))]/12 text-[hsl(var(--brand-green))] ring-1 ring-inset ring-[hsl(var(--brand-green))]/20',
  },
  character: {
    text: 'text-indigo-700 dark:text-indigo-300',
    badge: 'bg-indigo-600/10 text-indigo-700 ring-1 ring-inset ring-indigo-600/18 dark:bg-indigo-400/15 dark:text-indigo-300 dark:ring-indigo-400/20',
  },
  location: {
    text: 'text-teal-700 dark:text-teal-300',
    badge: 'bg-teal-600/10 text-teal-700 ring-1 ring-inset ring-teal-600/18 dark:bg-teal-400/15 dark:text-teal-300 dark:ring-teal-400/20',
  },
  organization: {
    text: 'text-amber-700 dark:text-amber-300',
    badge: 'bg-amber-600/12 text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-400/15 dark:text-amber-300 dark:ring-amber-400/20',
  },
  world_rule: {
    text: 'text-rose-700 dark:text-rose-300',
    badge: 'bg-rose-600/10 text-rose-700 ring-1 ring-inset ring-rose-600/18 dark:bg-rose-400/15 dark:text-rose-300 dark:ring-rose-400/20',
  },
  codex: {
    text: 'text-violet-700 dark:text-violet-300',
    badge: 'bg-violet-600/10 text-violet-700 ring-1 ring-inset ring-violet-600/18 dark:bg-violet-400/15 dark:text-violet-300 dark:ring-violet-400/20',
  },
  wiki: {
    text: 'text-sky-700 dark:text-sky-300',
    badge: 'bg-sky-600/10 text-sky-700 ring-1 ring-inset ring-sky-600/18 dark:bg-sky-400/15 dark:text-sky-300 dark:ring-sky-400/20',
  },
  note: {
    text: 'text-orange-700 dark:text-orange-300',
    badge: 'bg-orange-600/10 text-orange-700 ring-1 ring-inset ring-orange-600/18 dark:bg-orange-400/15 dark:text-orange-300 dark:ring-orange-400/20',
  },
  maps: {
    text: 'text-[hsl(var(--brand-green))]',
    badge: 'bg-[hsl(var(--brand-green))]/12 text-[hsl(var(--brand-green))] ring-1 ring-inset ring-[hsl(var(--brand-green))]/20',
  },
  relationship_manager: {
    text: 'text-[hsl(var(--brand-green))]',
    badge: 'bg-[hsl(var(--brand-green))]/12 text-[hsl(var(--brand-green))] ring-1 ring-inset ring-[hsl(var(--brand-green))]/20',
  },
  verse_timeline: {
    text: 'text-[hsl(var(--brand-green))]',
    badge: 'bg-[hsl(var(--brand-green))]/12 text-[hsl(var(--brand-green))] ring-1 ring-inset ring-[hsl(var(--brand-green))]/20',
  },
  timeline: {
    text: 'text-[hsl(var(--brand-green))]',
    badge: 'bg-[hsl(var(--brand-green))]/12 text-[hsl(var(--brand-green))] ring-1 ring-inset ring-[hsl(var(--brand-green))]/20',
  },
  story_intelligence: {
    text: 'text-[hsl(var(--brand-green))]',
    badge: 'bg-[hsl(var(--brand-green))]/12 text-[hsl(var(--brand-green))] ring-1 ring-inset ring-[hsl(var(--brand-green))]/20',
  },
}

const svgProps = {
  viewBox: '0 0 20 20',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.55,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
}

/** Fountain nib gliding above an editorial baseline. */
export function ChapterGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M10.5 3 15.8 7.6 11.4 13.8 6.2 14.5 6.9 9.3Z" fill="currentColor" fillOpacity="0.16" />
      <path d="M10.5 3 15.8 7.6 11.4 13.8 6.2 14.5 6.9 9.3Z" />
      <path d="M6.2 14.5 10.6 10.1" />
      <circle cx="11.2" cy="9.5" r="0.9" fill="currentColor" stroke="none" />
      <path d="M4 17h12" />
    </svg>
  )
}

/** Cameo medallion portrait silhouette. */
export function CharacterGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="10" cy="10" r="7.2" fill="currentColor" fillOpacity="0.1" />
      <circle cx="10" cy="10" r="7.2" />
      <circle cx="10" cy="8.1" r="2.2" fill="currentColor" fillOpacity="0.2" />
      <circle cx="10" cy="8.1" r="2.2" />
      <path d="M5.7 15.2a5.2 5.2 0 0 1 8.6 0" />
    </svg>
  )
}

/** Four-point cartographic compass star inside a meridian ring. */
export function LocationGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="10" cy="10" r="6.8" strokeOpacity="0.45" strokeDasharray="2 2.2" />
      <path d="M10 2.6 11.9 8.1 17.4 10 11.9 11.9 10 17.4 8.1 11.9 2.6 10 8.1 8.1Z" fill="currentColor" fillOpacity="0.18" />
      <path d="M10 2.6 11.9 8.1 17.4 10 11.9 11.9 10 17.4 8.1 11.9 2.6 10 8.1 8.1Z" />
      <circle cx="10" cy="10" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Heraldic faction crest shield with chevron banner. */
export function OrganizationGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M10 2.6 16 4.8v4.6c0 4-2.6 6.7-6 8-3.4-1.3-6-4-6-8V4.8Z" fill="currentColor" fillOpacity="0.16" />
      <path d="M10 2.6 16 4.8v4.6c0 4-2.6 6.7-6 8-3.4-1.3-6-4-6-8V4.8Z" />
      <path d="M7.1 8.6 10 6.5l2.9 2.1" />
      <path d="M7.6 11.7 10 9.9l2.4 1.8" />
    </svg>
  )
}

/** Cosmic astrolabe sigil with intersecting orbital rings and central diamond core. */
export function WorldRuleGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <ellipse cx="10" cy="10" rx="7.6" ry="3.4" transform="rotate(-32 10 10)" />
      <ellipse cx="10" cy="10" rx="7.6" ry="3.4" transform="rotate(32 10 10)" strokeOpacity="0.6" />
      <path d="M10 6.5 13.2 10 10 13.5 6.8 10Z" fill="currentColor" fillOpacity="0.22" />
      <path d="M10 6.5 13.2 10 10 13.5 6.8 10Z" />
      <circle cx="10" cy="2.6" r="0.85" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Illuminated archive tome with central diamond clasp. */
export function CodexGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M3 5.2c2.4-.9 4.9-.5 7 1.1 2.1-1.6 4.6-2 7-1.1v10.1c-2.4-.8-4.9-.4-7 1.1-2.1-1.5-4.6-1.9-7-1.1Z" fill="currentColor" fillOpacity="0.15" />
      <path d="M3 5.2c2.4-.9 4.9-.5 7 1.1 2.1-1.6 4.6-2 7-1.1v10.1c-2.4-.8-4.9-.4-7 1.1-2.1-1.5-4.6-1.9-7-1.1Z" />
      <path d="M10 6.3v10.1" />
      <path d="M10 3 11.4 4.4 10 5.8 8.6 4.4Z" fill="currentColor" fillOpacity="0.3" />
    </svg>
  )
}

/** Interconnected knowledge prism & node lattice. */
export function WikiGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="10" cy="10" r="6.8" fill="currentColor" fillOpacity="0.08" strokeOpacity="0.45" />
      <path d="M6.4 12.6 10 5.6l3.6 7-7.2 0Z" />
      <circle cx="10" cy="5.6" r="1.5" fill="currentColor" fillOpacity="0.28" />
      <circle cx="6.4" cy="12.6" r="1.4" fill="currentColor" fillOpacity="0.28" />
      <circle cx="13.6" cy="12.6" r="1.4" fill="currentColor" fillOpacity="0.28" />
    </svg>
  )
}

/** Editorial index card with folded top-right dog-ear and ruled ink lines. */
export function NoteGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M5 3.2h6.8L15.4 6.8v9.8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4.2a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity="0.14" />
      <path d="M5 3.2h6.8L15.4 6.8v9.8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4.2a1 1 0 0 1 1-1Z" />
      <path d="M11.6 3.2V7h3.8" />
      <path d="M6.8 9.8h6" />
      <path d="M6.8 12.9h4.3" />
    </svg>
  )
}

/** Folded parchment atlas with compass point and route line. */
export function MapsGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M3 5.2 7.6 3.5l4.8 1.7L17 3.5v11.3l-4.6 1.7-4.8-1.7L3 16.5Z" fill="currentColor" fillOpacity="0.14" />
      <path d="M3 5.2 7.6 3.5l4.8 1.7L17 3.5v11.3l-4.6 1.7-4.8-1.7L3 16.5Z" />
      <path d="M7.6 3.5v11.3" strokeOpacity="0.55" />
      <path d="M12.4 5.2v11.3" strokeOpacity="0.55" />
      <path d="M5.2 10.7c1.4-.9 2.4-.5 3.8.5s2.8.8 5.4-1.2" />
    </svg>
  )
}

/** Tri-node relationship constellation with curved ties. */
export function RelationshipsGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M6.2 13.6Q10 10.6 10 5.4" />
      <path d="M10 5.4Q10.3 10.8 14 13.6" />
      <path d="M6.2 13.6Q10 15.2 14 13.6" strokeOpacity="0.65" />
      <circle cx="10" cy="5.2" r="2.1" fill="currentColor" fillOpacity="0.22" />
      <circle cx="5.8" cy="13.8" r="2" fill="currentColor" fillOpacity="0.22" />
      <circle cx="14.2" cy="13.8" r="2" fill="currentColor" fillOpacity="0.22" />
    </svg>
  )
}

/** Chronological hourglass for verse timeline & events. */
export function HistoryGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M5.5 3.2h9" />
      <path d="M5.5 16.8h9" />
      <path d="M6.4 3.2c0 3.3 2.5 4.8 3.6 6.8 1.1-2 3.6-3.5 3.6-6.8Z" fill="currentColor" fillOpacity="0.12" />
      <path d="M6.4 16.8c0-3.3 2.5-4.8 3.6-6.8 1.1 2 3.6 3.5 3.6 6.8Z" fill="currentColor" fillOpacity="0.24" />
      <path d="M6.4 3.2c0 3.3 2.5 4.8 3.6 6.8 1.1-2 3.6-3.5 3.6-6.8" />
      <path d="M6.4 16.8c0-3.3 2.5-4.8 3.6-6.8 1.1 2 3.6 3.5 3.6 6.8" />
    </svg>
  )
}

/** Editorial four-point prism star with companion sparks for Story Intelligence. */
export function IntelligenceGlyph({ className }: GlyphProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M9.6 2.8 11.4 7.8 16.4 9.6 11.4 11.4 9.6 16.4 7.8 11.4 2.8 9.6 7.8 7.8Z" fill="currentColor" fillOpacity="0.2" />
      <path d="M9.6 2.8 11.4 7.8 16.4 9.6 11.4 11.4 9.6 16.4 7.8 11.4 2.8 9.6 7.8 7.8Z" />
      <path d="M15.4 3.2v2.4M14.2 4.4h2.4" />
      <circle cx="4.5" cy="14.9" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  )
}

export const STORY_ENTITY_GLYPH: Record<StoryEntityKind, ComponentType<GlyphProps>> = {
  chapter: ChapterGlyph,
  character: CharacterGlyph,
  location: LocationGlyph,
  organization: OrganizationGlyph,
  world_rule: WorldRuleGlyph,
  codex: CodexGlyph,
  wiki: WikiGlyph,
  note: NoteGlyph,
  maps: MapsGlyph,
  relationship_manager: RelationshipsGlyph,
  verse_timeline: HistoryGlyph,
  timeline: HistoryGlyph,
  story_intelligence: IntelligenceGlyph,
}

export function StoryEntityIcon({
  kind,
  className,
  colored = false,
}: {
  kind: StoryEntityKind
  className?: string
  colored?: boolean
}) {
  const Glyph = STORY_ENTITY_GLYPH[kind] ?? ChapterGlyph
  return <Glyph className={cn('shrink-0', colored && STORY_ENTITY_ACCENT[kind]?.text, className)} />
}

export function StoryEntityBadge({
  kind,
  active = false,
  className,
}: {
  kind: StoryEntityKind
  active?: boolean
  className?: string
}) {
  const accent = STORY_ENTITY_ACCENT[kind]
  return (
    <span
      className={cn(
        'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] transition-transform',
        accent.badge,
        active && 'ring-1 ring-[hsl(var(--brand-green))]/35',
        className
      )}
    >
      <StoryEntityIcon kind={kind} className="h-3.5 w-3.5" />
    </span>
  )
}
