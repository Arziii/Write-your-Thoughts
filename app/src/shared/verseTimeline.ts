export const VERSE_CARD_WIDTH = 310
export const VERSE_CARD_HEIGHT = 190

export type VerseRibbonColor = 'olive' | 'gold' | 'crimson' | 'teal' | 'indigo' | 'plum'

export type VerseVignetteId =
  | 'lantern'
  | 'scroll'
  | 'signpost'
  | 'archway'
  | 'castle'
  | 'compass'
  | 'quill'
  | 'moon'
  | 'key'
  | 'ship'
  | 'crown'
  | 'blades'
  | 'none'

export interface VerseCardConnection {
  targetId: string
  label?: string
}

export interface VerseLinkedEntity {
  id: string
  type: 'chapter' | 'character' | 'location'
  label: string
}

export interface VerseCardMeta {
  subtitle: string
  x: number | null
  y: number | null
  rotation: number | null
  ribbon: VerseRibbonColor
  vignette: VerseVignetteId
  customImage?: string
  connections: VerseCardConnection[]
  linkedEntities: VerseLinkedEntity[]
  plainNotes: string
}

export interface SerializedVerseCardEnvelope {
  __wytCardV: 1
  subtitle: string
  x: number | null
  y: number | null
  rotation: number | null
  ribbon: VerseRibbonColor
  vignette: VerseVignetteId
  customImage?: string
  connections: VerseCardConnection[]
  linkedEntities: VerseLinkedEntity[]
  plainNotes: string
}

export interface DisplayBranchConnection {
  fromId: string
  toId: string
  label?: string
  implicit: boolean
}

export interface BranchCurveGeometry {
  path: string
  startX: number
  startY: number
  endX: number
  endY: number
  midX: number
  midY: number
}

export interface ExampleTimelineTemplateCard {
  key: string
  event_date: string
  subtitle: string
  title: string
  description: string
  sort_order: number
  x: number
  y: number
  rotation: number
  ribbon: VerseRibbonColor
  vignette: VerseVignetteId
  branchKeys: string[]
}

export const VERSE_RIBBON_COLORS: readonly VerseRibbonColor[] = [
  'olive',
  'gold',
  'crimson',
  'teal',
  'indigo',
  'plum',
]

export const VERSE_VIGNETTE_IDS: readonly VerseVignetteId[] = [
  'lantern',
  'scroll',
  'signpost',
  'archway',
  'castle',
  'compass',
  'quill',
  'moon',
  'key',
  'ship',
  'crown',
  'blades',
  'none',
]

export const DEFAULT_CARD_TILTS: readonly number[] = [-7, 6, 7, -8, -5, 5]

export const DEFAULT_CARD_VIGNETTES: readonly VerseVignetteId[] = [
  'lantern',
  'scroll',
  'signpost',
  'archway',
  'compass',
  'castle',
  'quill',
  'moon',
]

const VALID_RIBBONS = new Set<string>(VERSE_RIBBON_COLORS)
const VALID_VIGNETTES = new Set<string>(VERSE_VIGNETTE_IDS)
const VALID_LINKED_TYPES = new Set<string>(['chapter', 'character', 'location'])
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i
const MAX_CUSTOM_IMAGE_CHARS = 350_000

export const EXAMPLE_DATE_CARD_TIMELINE: readonly ExampleTimelineTemplateCard[] = [
  {
    key: 'library',
    event_date: '21st',
    subtitle: 'MONDAY',
    title: 'The Old Library',
    description: 'Lanternlight reveals an uncatalogued ledger hidden beneath the archive floorboards.',
    sort_order: 10,
    x: 240,
    y: 220,
    rotation: -7,
    ribbon: 'olive',
    vignette: 'lantern',
    branchKeys: ['clue', 'crossroads'],
  },
  {
    key: 'clue',
    event_date: '22nd',
    subtitle: 'TUESDAY',
    title: 'A New Clue',
    description: 'A wax-sealed map fragment points to an old watchtower beyond the eastern ridge.',
    sort_order: 20,
    x: 685,
    y: 95,
    rotation: 6,
    ribbon: 'gold',
    vignette: 'scroll',
    branchKeys: [],
  },
  {
    key: 'crossroads',
    event_date: '23rd',
    subtitle: 'WEDNESDAY',
    title: 'Crossroads',
    description: 'At the weathered milestone outside town, companions split to follow separate leads.',
    sort_order: 30,
    x: 605,
    y: 405,
    rotation: 7,
    ribbon: 'olive',
    vignette: 'signpost',
    branchKeys: ['path'],
  },
  {
    key: 'path',
    event_date: '24th',
    subtitle: 'THURSDAY',
    title: 'The Hidden Path',
    description: 'Past an ivy-draped stone archway lies the overgrown road into the sunken valley.',
    sort_order: 40,
    x: 225,
    y: 575,
    rotation: -8,
    ribbon: 'gold',
    vignette: 'archway',
    branchKeys: [],
  },
]

function sanitizeCustomImage(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > MAX_CUSTOM_IMAGE_CHARS) return undefined
  return SAFE_DATA_IMAGE_RE.test(trimmed) ? trimmed : undefined
}

function clampRotation(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null
  return Math.max(-16, Math.min(16, Math.round(raw * 10) / 10))
}

function parseFiniteCoord(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw * 10) / 10 : null
}

function defaultVerseCardMeta(plainNotes = ''): VerseCardMeta {
  return {
    subtitle: '',
    x: null,
    y: null,
    rotation: null,
    ribbon: 'olive',
    vignette: 'lantern',
    customImage: undefined,
    connections: [],
    linkedEntities: [],
    plainNotes,
  }
}

/**
 * Parse the stored `verse_timeline_events.notes` field into normalized Date Card
 * visual/layout metadata, preserving legacy plain text verbatim in `plainNotes`.
 */
export function parseVerseCardMeta(notes?: string | null): VerseCardMeta {
  if (typeof notes !== 'string' || !notes.trim()) {
    return defaultVerseCardMeta('')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(notes)
  } catch {
    return defaultVerseCardMeta(notes)
  }

  if (!parsed || typeof parsed !== 'object' || (parsed as Record<string, unknown>).__wytCardV !== 1) {
    return defaultVerseCardMeta(notes)
  }

  const obj = parsed as Record<string, unknown>
  const seenTargets = new Set<string>()
  const connections: VerseCardConnection[] = []
  if (Array.isArray(obj.connections)) {
    for (const entry of obj.connections) {
      if (!entry || typeof entry !== 'object') continue
      const rec = entry as Record<string, unknown>
      const targetId = typeof rec.targetId === 'string' ? rec.targetId.trim() : ''
      if (!targetId || seenTargets.has(targetId)) continue
      seenTargets.add(targetId)
      const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 48) : ''
      connections.push(label ? { targetId, label } : { targetId })
    }
  }

  const seenEntities = new Set<string>()
  const linkedEntities: VerseLinkedEntity[] = []
  if (Array.isArray(obj.linkedEntities)) {
    for (const entry of obj.linkedEntities) {
      if (!entry || typeof entry !== 'object') continue
      const rec = entry as Record<string, unknown>
      const id = typeof rec.id === 'string' ? rec.id.trim() : ''
      const type = typeof rec.type === 'string' ? rec.type : ''
      const label = typeof rec.label === 'string' ? rec.label.trim() : ''
      if (!id || !label || !VALID_LINKED_TYPES.has(type)) continue
      const dedupeKey = `${type}:${id}`
      if (seenEntities.has(dedupeKey)) continue
      seenEntities.add(dedupeKey)
      linkedEntities.push({
        id,
        type: type as VerseLinkedEntity['type'],
        label: label.slice(0, 80),
      })
    }
  }

  const ribbon = typeof obj.ribbon === 'string' && VALID_RIBBONS.has(obj.ribbon)
    ? (obj.ribbon as VerseRibbonColor)
    : 'olive'
  const vignette = typeof obj.vignette === 'string' && VALID_VIGNETTES.has(obj.vignette)
    ? (obj.vignette as VerseVignetteId)
    : 'lantern'

  return {
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 64) : '',
    x: parseFiniteCoord(obj.x),
    y: parseFiniteCoord(obj.y),
    rotation: clampRotation(obj.rotation),
    ribbon,
    vignette,
    customImage: sanitizeCustomImage(obj.customImage),
    connections,
    linkedEntities,
    plainNotes: typeof obj.plainNotes === 'string' ? obj.plainNotes : '',
  }
}

/**
 * Serialize Date Card metadata into the versioned `notes` JSON envelope.
 */
export function serializeVerseCardMeta(meta: Partial<VerseCardMeta>): string {
  const normalized = parseVerseCardMeta(
    JSON.stringify({
      __wytCardV: 1,
      subtitle: meta.subtitle ?? '',
      x: meta.x ?? null,
      y: meta.y ?? null,
      rotation: meta.rotation ?? null,
      ribbon: meta.ribbon ?? 'olive',
      vignette: meta.vignette ?? 'lantern',
      customImage: meta.customImage,
      connections: meta.connections ?? [],
      linkedEntities: meta.linkedEntities ?? [],
      plainNotes: meta.plainNotes ?? '',
    })
  )

  const envelope: SerializedVerseCardEnvelope = {
    __wytCardV: 1,
    subtitle: normalized.subtitle,
    x: normalized.x,
    y: normalized.y,
    rotation: normalized.rotation,
    ribbon: normalized.ribbon,
    vignette: normalized.vignette,
    ...(normalized.customImage ? { customImage: normalized.customImage } : {}),
    connections: normalized.connections,
    linkedEntities: normalized.linkedEntities,
    plainNotes: normalized.plainNotes,
  }
  return JSON.stringify(envelope)
}

export function defaultTiltForIndex(index: number): number {
  return DEFAULT_CARD_TILTS[((index % DEFAULT_CARD_TILTS.length) + DEFAULT_CARD_TILTS.length) % DEFAULT_CARD_TILTS.length]
}

export function defaultVignetteForIndex(index: number): VerseVignetteId {
  return DEFAULT_CARD_VIGNETTES[((index % DEFAULT_CARD_VIGNETTES.length) + DEFAULT_CARD_VIGNETTES.length) % DEFAULT_CARD_VIGNETTES.length]
}

export function removeConnectionsToTarget(meta: VerseCardMeta, deletedId: string): VerseCardMeta {
  const nextConnections = meta.connections.filter((conn) => conn.targetId !== deletedId)
  if (nextConnections.length === meta.connections.length) return meta
  return { ...meta, connections: nextConnections }
}

/**
 * Resolve displayed connections across a book's Date Cards. If any card has
 * explicit connections, use explicit links; otherwise fall back to chronological
 * linear links so imported/legacy timelines render cleanly connected.
 */
export function resolveDisplayConnections(
  items: ReadonlyArray<{ id: string; meta: VerseCardMeta }>
): DisplayBranchConnection[] {
  const validIds = new Set(items.map((item) => item.id))
  const explicit: DisplayBranchConnection[] = []

  for (const item of items) {
    for (const conn of item.meta.connections) {
      if (!conn.targetId || conn.targetId === item.id || !validIds.has(conn.targetId)) continue
      explicit.push({
        fromId: item.id,
        toId: conn.targetId,
        ...(conn.label ? { label: conn.label } : {}),
        implicit: false,
      })
    }
  }

  if (explicit.length > 0) return explicit

  const implicit: DisplayBranchConnection[] = []
  for (let i = 0; i < items.length - 1; i++) {
    implicit.push({
      fromId: items[i].id,
      toId: items[i + 1].id,
      implicit: true,
    })
  }
  return implicit
}

/**
 * Compute clean, non-overlapping storybook coordinates and alternating tilts
 * for both branching trees and linear timelines.
 */
export function computeAutoLayout(
  items: ReadonlyArray<{ id: string; meta: VerseCardMeta }>
): Record<string, { x: number; y: number; rotation: number }> {
  const result: Record<string, { x: number; y: number; rotation: number }> = {}
  if (items.length === 0) return result

  const connections = resolveDisplayConnections(items)
  const hasExplicitBranches = connections.some((c) => !c.implicit)

  if (!hasExplicitBranches) {
    // Serpentine storybook flow (2 cards per horizontal tier staggered organically)
    const stepX = VERSE_CARD_WIDTH + 135
    const stepY = VERSE_CARD_HEIGHT + 130
    const yWave = [40, -25]
    items.forEach((item, index) => {
      const col = index % 3
      const row = Math.floor(index / 3)
      const reversedCol = row % 2 === 1 ? 2 - col : col
      result[item.id] = {
        x: Math.round(140 + reversedCol * stepX + (row % 2 === 1 ? 35 : 0)),
        y: Math.round(130 + row * stepY + yWave[index % yWave.length]),
        rotation: item.meta.rotation ?? defaultTiltForIndex(index),
      }
    })
    return result
  }

  // Topological BFS layering for branching timelines
  const children = new Map<string, string[]>()
  const inDegree = new Map<string, number>()
  for (const item of items) {
    children.set(item.id, [])
    inDegree.set(item.id, 0)
  }
  for (const conn of connections) {
    const list = children.get(conn.fromId)
    if (list && !list.includes(conn.toId)) {
      list.push(conn.toId)
      inDegree.set(conn.toId, (inDegree.get(conn.toId) ?? 0) + 1)
    }
  }

  const depthById = new Map<string, number>()
  const queue: string[] = []
  for (const item of items) {
    if ((inDegree.get(item.id) ?? 0) === 0) {
      depthById.set(item.id, 0)
      queue.push(item.id)
    }
  }

  // Handle cyclic or disconnected roots safely
  if (queue.length === 0) {
    depthById.set(items[0].id, 0)
    queue.push(items[0].id)
  }

  while (queue.length > 0) {
    const curr = queue.shift()!
    const currDepth = depthById.get(curr) ?? 0
    for (const next of children.get(curr) ?? []) {
      const candidateDepth = currDepth + 1
      if ((depthById.get(next) ?? -1) < candidateDepth && candidateDepth <= items.length) {
        depthById.set(next, candidateDepth)
        queue.push(next)
      }
    }
  }

  // Assign any remaining isolated nodes sequentially
  let fallbackDepth = 0
  for (const item of items) {
    if (!depthById.has(item.id)) {
      depthById.set(item.id, fallbackDepth)
      fallbackDepth++
    }
  }

  const layers = new Map<number, string[]>()
  for (const item of items) {
    const d = depthById.get(item.id) ?? 0
    const bucket = layers.get(d) ?? []
    bucket.push(item.id)
    layers.set(d, bucket)
  }

  const colSpacing = VERSE_CARD_WIDTH + 145
  const rowSpacing = VERSE_CARD_HEIGHT + 110
  const indexMap = new Map(items.map((item, idx) => [item.id, idx]))

  const sortedDepths = Array.from(layers.keys()).sort((a, b) => a - b)
  for (const depth of sortedDepths) {
    const ids = layers.get(depth) ?? []
    const totalHeight = (ids.length - 1) * rowSpacing
    const startY = Math.max(105, Math.round(280 - totalHeight / 2))
    ids.forEach((id, laneIdx) => {
      const globalIdx = indexMap.get(id) ?? 0
      const meta = items[globalIdx].meta
      const laneY =
        ids.length === 1
          ? depth % 2 === 1
            ? 305
            : 220
          : Math.round(startY + laneIdx * rowSpacing)
      const staggerX = (laneIdx % 2 === 1 ? -40 : 0) + (depth % 2 === 1 ? 20 : 0)
      result[id] = {
        x: Math.round(160 + depth * colSpacing + staggerX),
        y: laneY,
        rotation: meta.rotation ?? defaultTiltForIndex(globalIdx),
      }
    })
  }

  return result
}

function edgeAnchor(
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  halfW: number,
  halfH: number
): { x: number; y: number } {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return { x: cx + halfW, y: cy }
  }
  const scaleX = Math.abs(dx) > 0.001 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY
  const scaleY = Math.abs(dy) > 0.001 ? halfH / Math.abs(dy) : Number.POSITIVE_INFINITY
  const t = Math.min(scaleX, scaleY)
  return {
    x: cx + dx * t,
    y: cy + dy * t,
  }
}

/**
 * Compute an organic cubic Bézier curve connecting the perimeter of two Date Cards.
 */
export function computeBranchCurve(
  from: { x: number; y: number; width?: number; height?: number },
  to: { x: number; y: number; width?: number; height?: number }
): BranchCurveGeometry {
  const w1 = from.width ?? VERSE_CARD_WIDTH
  const h1 = from.height ?? VERSE_CARD_HEIGHT
  const w2 = to.width ?? VERSE_CARD_WIDTH
  const h2 = to.height ?? VERSE_CARD_HEIGHT

  const c1x = from.x + w1 / 2
  const c1y = from.y + h1 / 2
  const c2x = to.x + w2 / 2
  const c2y = to.y + h2 / 2

  const dx = c2x - c1x
  const dy = c2y - c1y

  const start = edgeAnchor(c1x, c1y, dx, dy, w1 / 2 - 4, h1 / 2 - 4)
  const end = edgeAnchor(c2x, c2y, -dx, -dy, w2 / 2 - 4, h2 / 2 - 4)

  const spanX = end.x - start.x
  const spanY = end.y - start.y
  const dist = Math.hypot(spanX, spanY)
  const arch = Math.min(68, Math.max(22, dist * 0.2))

  // Gentle organic arc using horizontal/vertical tangent blend + subtle S-curve bow
  const horizontalDominant = Math.abs(spanX) >= Math.abs(spanY)
  const ctrl1X = horizontalDominant ? start.x + spanX * 0.42 : start.x + (spanX >= 0 ? arch : -arch)
  const ctrl1Y = horizontalDominant ? start.y - arch * 0.45 : start.y + spanY * 0.42
  const ctrl2X = horizontalDominant ? end.x - spanX * 0.42 : end.x - (spanX >= 0 ? arch : -arch)
  const ctrl2Y = horizontalDominant ? end.y + arch * 0.45 : end.y - spanY * 0.42

  // Cubic Bézier midpoint at t = 0.5
  const midX = 0.125 * start.x + 0.375 * ctrl1X + 0.375 * ctrl2X + 0.125 * end.x
  const midY = 0.125 * start.y + 0.375 * ctrl1Y + 0.375 * ctrl2Y + 0.125 * end.y

  const path = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${ctrl1X.toFixed(1)} ${ctrl1Y.toFixed(1)}, ${ctrl2X.toFixed(1)} ${ctrl2Y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`

  return {
    path,
    startX: start.x,
    startY: start.y,
    endX: end.x,
    endY: end.y,
    midX,
    midY,
  }
}
