import { RotateCw } from 'lucide-react'
import { memo, useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { AtlasTerrain } from './atlasPaths'
import type { MapPoint } from './MapCanvas'
import type { StampAsset } from './mapStampAssets'
import {
  getCachedStampSpriteUrl,
  requestStampSprite,
  STAMP_SPRITE_PAD_RATIO,
  stampSpriteCacheKey,
  subscribeStampSprite,
} from './stampSpriteCache'
import type { StampDetailTier } from './stampSpriteCache'

export type StampSurface = Exclude<AtlasTerrain, 'cobblestone'>
export const stampSurfaces: readonly StampSurface[] = [
  'water',
  'dirt',
  'forest_trail',
  'gravel',
  'stone',
  'sand',
  'snow',
  'mud',
] as const

export const waterSurfaceStampIds = new Set(['giant_whirlpool', 'ocean_waves', 'ocean_mist'])

export type StampFilterKind = 'solid' | 'weather' | 'water_surface'
export type StampBlendTier = 0 | 1 | 2 | 3 | 4 | 5
export type StampFilterSpec = {
  surface: StampSurface
  kind: StampFilterKind
  tier: Exclude<StampBlendTier, 0>
}

export function stampFilterKind(assetId: string, category: string, surface: StampSurface): StampFilterKind | null {
  if (category === 'decorations') return null
  if (surface === 'water' && waterSurfaceStampIds.has(assetId)) return 'water_surface'
  return category === 'weather' ? 'weather' : 'solid'
}

export type StampBlendVisuals = {
  filter?: string
  maskImage?: string
  shadowBackground?: string
  wakeBackground?: string
  isWeather: boolean
  submergedOpacity: number
}

const surfaceOutlinePalette: Record<StampSurface, { wrap: string; shadow: string }> = {
  water: { wrap: '#2d6e92', shadow: '#081c2e' },
  dirt: { wrap: '#8a864b', shadow: '#423b22' },
  forest_trail: { wrap: '#556838', shadow: '#28341c' },
  gravel: { wrap: '#a69666', shadow: '#50452b' },
  stone: { wrap: '#7c7970', shadow: '#383630' },
  sand: { wrap: '#c7a46a', shadow: '#72542c' },
  snow: { wrap: '#d6e3e8', shadow: '#445c70' },
  mud: { wrap: '#5d5d3b', shadow: '#2c2e1e' },
}

const tierMetrics = {
  1: { microBlur: 0.18, edgeBlur: 0.75, wrapBlur: 1.8, wrapOpacity: 0.18, shadowBlur: 1.6, shadowOpacity: 0.16, glowBlur: 1.8, glowOpacity: 0.12 },
  2: { microBlur: 0.32, edgeBlur: 1.15, wrapBlur: 2.4, wrapOpacity: 0.3, shadowBlur: 2.2, shadowOpacity: 0.24, glowBlur: 2.5, glowOpacity: 0.18 },
  3: { microBlur: 0.48, edgeBlur: 1.55, wrapBlur: 3.2, wrapOpacity: 0.42, shadowBlur: 2.8, shadowOpacity: 0.34, glowBlur: 3.2, glowOpacity: 0.24 },
  4: { microBlur: 0.68, edgeBlur: 2.05, wrapBlur: 4.0, wrapOpacity: 0.56, shadowBlur: 3.5, shadowOpacity: 0.42, glowBlur: 4.0, glowOpacity: 0.3 },
  5: { microBlur: 0.9, edgeBlur: 2.6, wrapBlur: 4.8, wrapOpacity: 0.68, shadowBlur: 4.2, shadowOpacity: 0.48, glowBlur: 4.8, glowOpacity: 0.36 },
} as const

export function stampBlendTier(blend: number): StampBlendTier {
  const b = Math.max(0, Math.min(1, blend))
  if (b <= 0.005) return 0
  if (b <= 0.2) return 1
  if (b <= 0.4) return 2
  if (b <= 0.6) return 3
  if (b <= 0.8) return 4
  return 5
}

const waterSurfaceMatch = [0.4, 0.65, 0.85, 0.95, 1.0] as const

function oceanMatchColorMatrix(tier: Exclude<StampBlendTier, 0>) {
  const m = waterSurfaceMatch[tier - 1]
  const lerp = (a: number, b: number) => (a + (b - a) * m).toFixed(3)
  return [
    lerp(1, 0.86), lerp(0, -0.05), lerp(0, 0.02), '0', '0',
    lerp(0, 0.06), lerp(1, 0.80), lerp(0, 0.26), '0', lerp(0, 0.02),
    lerp(0, -0.24), lerp(0, 0.80), lerp(1, 0.96), '0', lerp(0, 0.03),
    '0', '0', '0', '1', '0',
  ].join(' ')
}

export function stampOutlineFilterId(
  prefix: string,
  surface: StampSurface,
  category: string,
  blend: number,
  assetId = ''
): string | undefined {
  const kind = stampFilterKind(assetId, category, surface)
  if (!kind) return undefined
  const tier = stampBlendTier(blend)
  if (tier === 0) return undefined
  return `${prefix}-${kind}-${surface}-${tier}`
}

/** Shared GPU SVG filters that soften crisp stamp cutouts, wrap ambient surface light around the 360° perimeter, recolor ocean-surface phenomena, and cast silhouette shadows. */
export function StampOutlineFilterDefs({
  prefix,
  specs,
}: {
  prefix: string
  specs: ReadonlyArray<StampFilterSpec>
}) {
  return (
    <>
      {specs.map(({ surface, kind, tier }) => {
        const id = `${prefix}-${kind}-${surface}-${tier}`
        const { wrap, shadow } = surfaceOutlinePalette[surface]
        const m = tierMetrics[tier]
        const isWaterSurface = kind === 'water_surface'
        if (isWaterSurface) {
          const edgeBlur = m.edgeBlur * 1.4
          const wrapBlur = m.wrapBlur * 1.35
          const wrapOpacity = Math.min(0.82, m.wrapOpacity * 1.25)
          return (
            <filter
              key={id}
              id={id}
              x="-22%"
              y="-22%"
              width="144%"
              height="144%"
              colorInterpolationFilters="sRGB"
            >
              <feGaussianBlur in="SourceGraphic" stdDeviation={m.microBlur} result="softArt" />
              <feColorMatrix in="softArt" type="matrix" values={oceanMatchColorMatrix(tier)} result="oceanMatched" />

              <feGaussianBlur in="SourceAlpha" stdDeviation={edgeBlur} result="blurredAlpha" />
              <feComponentTransfer in="blurredAlpha" result="featheredAlpha">
                <feFuncA type="linear" slope="1.25" intercept="-0.18" />
              </feComponentTransfer>
              <feComposite in="oceanMatched" in2="featheredAlpha" operator="in" result="softEdgeArt" />

              <feGaussianBlur in="featheredAlpha" stdDeviation={wrapBlur} result="innerBlur" />
              <feComposite in="featheredAlpha" in2="innerBlur" operator="out" result="rimBand" />
              <feFlood floodColor="#225b80" floodOpacity={wrapOpacity} result="wrapColor" />
              <feComposite in="wrapColor" in2="rimBand" operator="in" result="wrapEdge" />
              <feComposite in="wrapEdge" in2="softEdgeArt" operator="atop" result="blendedStamp" />
            </filter>
          )
        }
        const shadowDx = kind === 'weather' ? 3.5 : 1.6
        const shadowDy = kind === 'weather' ? 4.5 : 2.2
        const shadowOpacity = kind === 'weather' ? m.shadowOpacity * 0.55 : m.shadowOpacity
        const isWaterSolid = surface === 'water' && kind === 'solid'
        return (
          <filter
            key={id}
            id={id}
            x="-22%"
            y="-22%"
            width="144%"
            height="144%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation={m.microBlur} result="softArt" />
            <feGaussianBlur in="SourceAlpha" stdDeviation={m.edgeBlur} result="blurredAlpha" />
            <feComponentTransfer in="blurredAlpha" result="featheredAlpha">
              <feFuncA type="linear" slope="1.35" intercept="-0.2" />
            </feComponentTransfer>
            <feComposite in="softArt" in2="featheredAlpha" operator="in" result="softEdgeArt" />

            <feGaussianBlur in="featheredAlpha" stdDeviation={m.wrapBlur} result="innerBlur" />
            <feComposite in="featheredAlpha" in2="innerBlur" operator="out" result="rimBand" />
            <feFlood floodColor={wrap} floodOpacity={m.wrapOpacity} result="wrapColor" />
            <feComposite in="wrapColor" in2="rimBand" operator="in" result="wrapEdge" />
            <feComposite in="wrapEdge" in2="softEdgeArt" operator="atop" result="blendedStamp" />

            <feOffset in="featheredAlpha" dx={shadowDx} dy={shadowDy} result="shadowShift" />
            <feGaussianBlur in="shadowShift" stdDeviation={m.shadowBlur} result="shadowBlurred" />
            <feFlood floodColor={shadow} floodOpacity={shadowOpacity} result="shadowColor" />
            <feComposite in="shadowColor" in2="shadowBlurred" operator="in" result="castShadow" />

            {isWaterSolid && (
              <>
                <feGaussianBlur in="featheredAlpha" stdDeviation={m.glowBlur} result="glowBlurred" />
                <feFlood floodColor="#7ad1df" floodOpacity={m.glowOpacity} result="glowColor" />
                <feComposite in="glowColor" in2="glowBlurred" operator="in" result="waterGlow" />
              </>
            )}

            <feMerge>
              {isWaterSolid && <feMergeNode in="waterGlow" />}
              <feMergeNode in="castShadow" />
              <feMergeNode in="blendedStamp" />
            </feMerge>
          </filter>
        )
      })}
    </>
  )
}

const biomeBlendPalette: Record<Exclude<StampSurface, 'water'>, { shadow: readonly [number, number, number]; tint: (b: number) => string }> = {
  snow: {
    shadow: [68, 92, 112],
    tint: b => `saturate(${(1 - 0.22 * b).toFixed(3)}) brightness(${(1 + 0.05 * b).toFixed(3)}) hue-rotate(${(-5 * b).toFixed(2)}deg)`,
  },
  sand: {
    shadow: [114, 84, 44],
    tint: b => `sepia(${(0.18 * b).toFixed(3)}) saturate(${(1 - 0.08 * b).toFixed(3)}) brightness(${(1 + 0.03 * b).toFixed(3)})`,
  },
  forest_trail: {
    shadow: [40, 52, 28],
    tint: b => `sepia(${(0.08 * b).toFixed(3)}) saturate(${(1 - 0.1 * b).toFixed(3)}) brightness(${(1 - 0.03 * b).toFixed(3)})`,
  },
  stone: {
    shadow: [56, 54, 48],
    tint: b => `saturate(${(1 - 0.18 * b).toFixed(3)}) contrast(${(1 - 0.04 * b).toFixed(3)})`,
  },
  mud: {
    shadow: [44, 46, 30],
    tint: b => `sepia(${(0.12 * b).toFixed(3)}) saturate(${(1 - 0.16 * b).toFixed(3)}) brightness(${(1 - 0.05 * b).toFixed(3)})`,
  },
  gravel: {
    shadow: [80, 69, 43],
    tint: b => `sepia(${(0.12 * b).toFixed(3)}) saturate(${(1 - 0.1 * b).toFixed(3)})`,
  },
  dirt: {
    shadow: [66, 59, 34],
    tint: b => `sepia(${(0.1 * b).toFixed(3)}) saturate(${(1 - 0.1 * b).toFixed(3)}) contrast(${(1 - 0.03 * b).toFixed(3)})`,
  },
}

/** Derive surface-matched shadows, water wakes, 360° SVG outline light-wrap, color harmony, and bottom edge feathering for placed stamps. */
export function stampBlendVisuals(
  surface: StampSurface,
  category: string,
  blend: number,
  stampOrder?: 'auto' | 'front' | 'back',
  outlineFilterPrefix?: string,
  assetId = ''
): StampBlendVisuals {
  const b = Math.max(0, Math.min(1, blend))
  const isDecoration = category === 'decorations'
  const isWeather = category === 'weather'
  const isWaterSurface = surface === 'water' && waterSurfaceStampIds.has(assetId)
  const isGrounded = !isDecoration && !isWeather
  if (b <= 0.005) {
    return { isWeather, submergedOpacity: 1 }
  }
  const outlineId = outlineFilterPrefix
    ? stampOutlineFilterId(outlineFilterPrefix, surface, category, b, assetId)
    : undefined

  if (surface === 'water') {
    if (isWaterSurface) {
      const radialMask = assetId === 'giant_whirlpool'
        ? `radial-gradient(ellipse 48% 46% at 50% 50%, #000 ${Math.round(60 - 16 * b)}%, rgba(0, 0, 0, 0.72) ${Math.round(80 - 10 * b)}%, rgba(0, 0, 0, 0) 99%)`
        : `radial-gradient(ellipse 56% 52% at 50% 48%, #000 ${Math.round(64 - 14 * b)}%, rgba(0, 0, 0, 0.72) ${Math.round(84 - 8 * b)}%, rgba(0, 0, 0, 0) 100%)`
      return {
        filter: outlineId ? `url(#${outlineId})` : `hue-rotate(${(18 * b).toFixed(1)}deg) saturate(${(1 + 0.12 * b).toFixed(3)})`,
        maskImage: radialMask,
        isWeather: false,
        submergedOpacity: 1,
      }
    }
    const deepAqua = isGrounded && stampOrder === 'back'
    const filters = [
      outlineId ? `url(#${outlineId})` : '',
      `saturate(${(1 - 0.14 * b).toFixed(3)})`,
      `brightness(${(1 - (deepAqua ? 0.08 : 0.04) * b).toFixed(3)})`,
      `contrast(${(1 - 0.04 * b).toFixed(3)})`,
      deepAqua ? `hue-rotate(${(-4 * b).toFixed(2)}deg)` : '',
      !outlineId ? `drop-shadow(1px 2px 2px rgba(8, 30, 48, ${(0.34 * b).toFixed(3)}))` : '',
    ].filter(Boolean).join(' ')
    return {
      filter: filters,
      maskImage: isGrounded
        ? `linear-gradient(to bottom, #000 0%, #000 ${Math.round(90 - 8 * b)}%, rgba(0, 0, 0, ${(1 - 0.62 * b).toFixed(3)}) 100%)`
        : undefined,
      shadowBackground: isDecoration
        ? undefined
        : `radial-gradient(ellipse at center, rgba(8, 28, 46, ${((outlineId ? 0.28 : 0.44) * b).toFixed(3)}) 0%, rgba(12, 42, 66, ${((outlineId ? 0.14 : 0.22) * b).toFixed(3)}) 46%, rgba(12, 42, 66, 0) 76%)`,
      wakeBackground: isGrounded
        ? `radial-gradient(ellipse at center, rgba(122, 209, 223, ${((outlineId ? 0.18 : 0.26) * b).toFixed(3)}) 0%, rgba(122, 209, 223, ${((outlineId ? 0.07 : 0.1) * b).toFixed(3)}) 52%, rgba(122, 209, 223, 0) 78%)`
        : undefined,
      isWeather,
      submergedOpacity: deepAqua ? 1 - 0.14 * b : 1,
    }
  }

  const palette = biomeBlendPalette[surface] ?? biomeBlendPalette.dirt
  const [sr, sg, sb] = palette.shadow
  const shadowScale = outlineId ? 0.65 : 1
  const shadowCenter = (isWeather ? 0.24 : 0.38) * b * shadowScale
  const shadowMid = (isWeather ? 0.11 : 0.18) * b * shadowScale
  const filters = [
    outlineId ? `url(#${outlineId})` : '',
    palette.tint(b),
    !outlineId ? `drop-shadow(1px 2px 2px rgba(${sr}, ${sg}, ${sb}, ${(0.34 * b).toFixed(3)}))` : '',
  ].filter(Boolean).join(' ')
  return {
    filter: filters,
    maskImage: isGrounded
      ? `linear-gradient(to bottom, #000 0%, #000 ${Math.round(88 - 10 * b)}%, rgba(0, 0, 0, ${(1 - 0.68 * b).toFixed(3)}) 100%)`
      : undefined,
    shadowBackground: isDecoration
      ? undefined
      : `radial-gradient(ellipse at center, rgba(${sr}, ${sg}, ${sb}, ${shadowCenter.toFixed(3)}) 0%, rgba(${sr}, ${sg}, ${sb}, ${shadowMid.toFixed(3)}) 48%, rgba(${sr}, ${sg}, ${sb}, 0) 76%)`,
    isWeather,
    submergedOpacity: 1,
  }
}

export const stampWidthFraction = (asset: StampAsset, size: number) =>
  asset.width / Math.max(asset.width, asset.height) * .055 * size

function normalizeAngle(deg: number) {
  const n = ((Math.round(deg) + 180) % 360 + 360) % 360 - 180
  return n === -180 ? 180 : n === 0 ? 0 : n
}

export const MapStamp = memo(function MapStamp({
  featureId, asset, point, size, angle, flipX, opacity, blend = 0.6, surface = 'dirt', surfaceAt, stampOrder,
  detailTier = 'low', selected, marqueeSelected = false, offsetX = 0, offsetY = 0, editable, onSelect, onMove, onRotate, onResize,
}: {
  featureId: string
  asset: StampAsset
  point: MapPoint
  size: number
  angle: number
  flipX?: boolean
  opacity: number
  blend?: number
  surface?: StampSurface
  surfaceAt?: (point: MapPoint) => StampSurface
  stampOrder?: 'auto' | 'front' | 'back'
  detailTier?: StampDetailTier
  selected: boolean
  marqueeSelected?: boolean
  offsetX?: number
  offsetY?: number
  editable: boolean
  onSelect: (id: string) => void
  onMove: (id: string, point: MapPoint) => void
  onRotate?: (id: string, angle: number) => void
  onResize?: (id: string, size: number) => void
}) {
  const [preview, setPreview] = useState<MapPoint | null>(null)
  const [previewAngle, setPreviewAngle] = useState<number | null>(null)
  const [previewSize, setPreviewSize] = useState<number | null>(null)
  const [, setSpriteVersion] = useState(0)
  const stampRef = useRef<HTMLButtonElement>(null)
  const stopDrag = useRef<(() => void) | null>(null)
  const stopRotate = useRef<(() => void) | null>(null)
  const stopResize = useRef<(() => void) | null>(null)
  const position = preview ?? point
  const displayAngle = previewAngle ?? angle
  const displaySize = previewSize ?? size

  useEffect(() => () => {
    stopDrag.current?.()
    stopRotate.current?.()
    stopResize.current?.()
  }, [])

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || stopDrag.current || stopRotate.current || stopResize.current) return
    const parentEl = event.currentTarget.parentElement
    const initialBounds = parentEl?.getBoundingClientRect()
    if (!parentEl || !initialBounds?.width || !initialBounds.height) return

    event.stopPropagation()
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    const { pointerId, clientX, clientY } = event
    let moved = false
    let rafId = 0
    let pendingPreview: { x: number; y: number } | null = null
    function dragPoint(next: globalThis.PointerEvent) {
      const bounds = parentEl?.getBoundingClientRect()
      const width = bounds?.width || initialBounds!.width
      const height = bounds?.height || initialBounds!.height
      const dx = next.clientX - clientX
      const dy = next.clientY - clientY
      if (!moved && Math.hypot(dx, dy) < 3) return
      moved = true
      return {
        x: Math.max(0, Math.min(1, point.x + dx / width)),
        y: Math.max(0, Math.min(1, point.y + dy / height)),
      }
    }
    function track(next: globalThis.PointerEvent) {
      if (next.pointerId !== pointerId) return
      const position = dragPoint(next)
      if (!position) return
      pendingPreview = position
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0
          if (pendingPreview) setPreview(pendingPreview)
        })
      }
    }
    function finish(next: globalThis.PointerEvent) {
      if (next.pointerId !== pointerId) return
      const position = dragPoint(next)
      cancel()
      if (position && (position.x !== point.x || position.y !== point.y)) onMove(featureId, position)
    }
    function cancelPointer(next: globalThis.PointerEvent) {
      if (next.pointerId === pointerId) cancel()
    }
    function cleanup() {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      pendingPreview = null
      window.removeEventListener('pointermove', track)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancelPointer)
      window.removeEventListener('blur', cancel)
      stopDrag.current = null
    }
    function cancel() {
      cleanup()
      setPreview(null)
    }
    stopDrag.current = cleanup
    window.addEventListener('pointermove', track)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancelPointer)
    window.addEventListener('blur', cancel)
    onSelect(featureId)
  }

  function startRotate(event: PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0 || !onRotate || stopRotate.current) return
    const rect = stampRef.current?.getBoundingClientRect()
    if (!rect?.width || !rect?.height) return

    event.stopPropagation()
    event.preventDefault()

    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const startPointer = Math.atan2(event.clientY - cy, event.clientX - cx) * 180 / Math.PI
    const startAngle = angle
    const { pointerId } = event
    let rafId = 0
    let pendingAngle: number | null = null

    function computeAngle(next: globalThis.PointerEvent) {
      const currentPointer = Math.atan2(next.clientY - cy, next.clientX - cx) * 180 / Math.PI
      const raw = normalizeAngle(Math.round(startAngle + (currentPointer - startPointer)))
      return next.shiftKey ? normalizeAngle(Math.round(raw / 15) * 15) : raw
    }
    function track(next: globalThis.PointerEvent) {
      if (next.pointerId !== pointerId) return
      pendingAngle = computeAngle(next)
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0
          if (pendingAngle !== null) setPreviewAngle(pendingAngle)
        })
      }
    }
    function finish(next: globalThis.PointerEvent) {
      if (next.pointerId !== pointerId) return
      const finalAngle = computeAngle(next)
      cancel()
      if (finalAngle !== angle) onRotate?.(featureId, finalAngle)
    }
    function cancelPointer(next: globalThis.PointerEvent) {
      if (next.pointerId === pointerId) cancel()
    }
    function cleanup() {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      pendingAngle = null
      window.removeEventListener('pointermove', track)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancelPointer)
      window.removeEventListener('blur', cancel)
      stopRotate.current = null
    }
    function cancel() {
      cleanup()
      setPreviewAngle(null)
    }

    stopRotate.current = cleanup
    window.addEventListener('pointermove', track)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancelPointer)
    window.addEventListener('blur', cancel)
  }

  function startResize(event: PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0 || !onResize || stopResize.current) return
    const rect = stampRef.current?.getBoundingClientRect()
    if (!rect?.width || !rect?.height) return

    event.stopPropagation()
    event.preventDefault()

    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const startDist = Math.max(8, Math.hypot(event.clientX - cx, event.clientY - cy))
    const startSize = size
    const { pointerId } = event
    let rafId = 0
    let pendingSize: number | null = null

    function computeSize(next: globalThis.PointerEvent) {
      const dist = Math.max(4, Math.hypot(next.clientX - cx, next.clientY - cy))
      const raw = startSize * (dist / startDist)
      const stepped = next.shiftKey ? Math.round(raw / 0.05) * 0.05 : raw
      const clamped = Math.max(0.05, Math.min(4, stepped))
      return Math.round(clamped * 100) / 100
    }
    function track(next: globalThis.PointerEvent) {
      if (next.pointerId !== pointerId) return
      pendingSize = computeSize(next)
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0
          if (pendingSize !== null) setPreviewSize(pendingSize)
        })
      }
    }
    function finish(next: globalThis.PointerEvent) {
      if (next.pointerId !== pointerId) return
      const finalSize = computeSize(next)
      cancel()
      if (finalSize !== size) onResize?.(featureId, finalSize)
    }
    function cancelPointer(next: globalThis.PointerEvent) {
      if (next.pointerId === pointerId) cancel()
    }
    function cleanup() {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      pendingSize = null
      window.removeEventListener('pointermove', track)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancelPointer)
      window.removeEventListener('blur', cancel)
      stopResize.current = null
    }
    function cancel() {
      cleanup()
      setPreviewSize(null)
    }

    stopResize.current = cleanup
    window.addEventListener('pointermove', track)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancelPointer)
    window.addEventListener('blur', cancel)
  }

  const activeSurface = preview && surfaceAt ? surfaceAt(preview) : surface
  const targetKey = stampSpriteCacheKey(asset.id, asset.category, activeSurface, blend, stampOrder, detailTier)
  const fallbackLowKey = detailTier === 'high'
    ? stampSpriteCacheKey(asset.id, asset.category, activeSurface, blend, stampOrder, 'low')
    : null
  const exactBakedUrl = targetKey
    ? (getCachedStampSpriteUrl(targetKey) ?? requestStampSprite(asset, activeSurface, blend, stampOrder, detailTier))
    : null
  // While upgrading from zoomed-out low-LOD to zoomed-in high-LOD, keep showing the low-LOD sprite so there's zero flash.
  const bakedUrl = exactBakedUrl ?? (fallbackLowKey ? getCachedStampSpriteUrl(fallbackLowKey) : null)

  useEffect(() => {
    if (!targetKey || exactBakedUrl) return
    return subscribeStampSprite(targetKey, () => setSpriteVersion(v => v + 1))
  }, [targetKey, exactBakedUrl])

  // Pass no outlineFilterPrefix: baked sprites already include perimeter wrap, shadow & edge feathering with zero live SVG blur cost.
  const visuals = stampBlendVisuals(activeSurface, asset.category, blend, stampOrder, undefined, asset.id)
  const showAmbientSpans = !bakedUrl || detailTier === 'high'
  const artwork = (
    <span
      className="relative block w-full"
      style={{
        aspectRatio: `${asset.width} / ${asset.height}`,
        opacity: opacity * visuals.submergedOpacity,
      }}
    >
      {showAmbientSpans && visuals.wakeBackground && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2"
          style={{
            bottom: '4%',
            width: '92%',
            height: '32%',
            background: visuals.wakeBackground,
          }}
        />
      )}
      {showAmbientSpans && visuals.shadowBackground && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -translate-x-1/2"
          style={{
            bottom: visuals.isWeather ? '-6%' : '3%',
            left: visuals.isWeather ? '56%' : '53%',
            width: '84%',
            height: '26%',
            background: visuals.shadowBackground,
          }}
        />
      )}
      {bakedUrl ? (
        <img
          src={bakedUrl}
          alt=""
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute max-w-none"
          style={{
            left: `${-STAMP_SPRITE_PAD_RATIO * 100}%`,
            top: `${-STAMP_SPRITE_PAD_RATIO * 100}%`,
            width: `${(1 + STAMP_SPRITE_PAD_RATIO * 2) * 100}%`,
            height: `${(1 + STAMP_SPRITE_PAD_RATIO * 2) * 100}%`,
            transform: flipX ? 'scaleX(-1)' : undefined,
          }}
        />
      ) : (
        <img
          src={asset.url}
          alt=""
          draggable={false}
          decoding="async"
          className="relative block h-full w-full"
          style={{
            filter: visuals.filter,
            WebkitMaskImage: visuals.maskImage,
            maskImage: visuals.maskImage,
            transform: flipX ? 'scaleX(-1)' : undefined,
          }}
        />
      )}
    </span>
  )
  const style = {
    left: `${(position.x + offsetX) * 100}%`,
    top: `${(position.y + offsetY) * 100}%`,
    width: `${stampWidthFraction(asset, displaySize) * 100}%`,
    transform: `translate(-50%, -50%) rotate(${displayAngle}deg)`,
  }

  if (!editable) {
    return (
      <div
        className={`absolute ${marqueeSelected ? 'rounded-sm outline outline-1 outline-dashed outline-offset-1 outline-[hsl(var(--brand-green))]' : ''}`}
        style={style}
      >
        {artwork}
      </div>
    )
  }

  return (
    <button ref={stampRef} type="button" data-map-feature-id={featureId}
      className={`pointer-events-auto absolute cursor-grab rounded-sm active:cursor-grabbing ${selected ? 'outline outline-1 outline-offset-2 outline-accent-600' : ''}`}
      style={style} aria-label={`Select ${asset.label} stamp`} aria-pressed={selected}
      onPointerDown={startDrag}
      onClick={event => { if (event.detail === 0) onSelect(featureId) }}
    >
      {artwork}
      {selected && onRotate && (
        <span
          role="button"
          tabIndex={-1}
          title="Drag to rotate (hold Shift to snap 15°)"
          aria-label="Rotate stamp"
          onPointerDown={startRotate}
          onClick={event => event.stopPropagation()}
          className="absolute -top-7 left-1/2 flex h-5 w-5 -translate-x-1/2 cursor-alias items-center justify-center rounded-full border border-[hsl(var(--brand-green))] bg-[hsl(var(--studio-paper))] text-[hsl(var(--brand-green))] shadow-sm hover:scale-110 transition-transform"
        >
          <span className="pointer-events-none absolute top-full h-2 w-px bg-[hsl(var(--brand-green))]" aria-hidden="true" />
          <RotateCw className="h-3 w-3" aria-hidden="true" />
        </span>
      )}
      {selected && onResize && (
        <span
          role="button"
          tabIndex={-1}
          title="Drag to resize (hold Shift to snap 5%)"
          aria-label="Resize stamp"
          onPointerDown={startResize}
          onClick={event => event.stopPropagation()}
          className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border-2 border-[hsl(var(--brand-green))] bg-[hsl(var(--studio-paper))] shadow-sm hover:scale-110 transition-transform"
        />
      )}
      {previewAngle !== null && (
        <span
          className="pointer-events-none absolute -top-13 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#1f1b16]/90 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#fef3c7] shadow"
          style={{ top: '-3.1rem' }}
        >
          {displayAngle}°
        </span>
      )}
      {previewSize !== null && (
        <span
          className="pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#1f1b16]/90 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#fef3c7] shadow"
        >
          {Math.round(displaySize * 100)}%
        </span>
      )}
    </button>
  )
})
