import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, MutableRefObject, PointerEvent, ReactNode } from 'react'
import { LocateFixed, MapPin as PinIcon, Minus, Plus } from 'lucide-react'
import type { MapPin } from '../../../../../shared/maps'
import { atlasHeight, atlasWidth } from './atlasPaths'

const blankSize = { width: atlasWidth, height: atlasHeight }
const homeView = { x: 0, y: 0, zoom: 1 }
export type MapPoint = { x: number; y: number }
export type MapViewState = { x: number; y: number; zoom: number }
export type MapViewportBounds = { minX: number; minY: number; maxX: number; maxY: number } | null
export type MapZoomTier = 'low' | 'high'

export function computeZoomAtView(
  previous: MapViewState,
  factor: number,
  fit: number,
  cursorOffsetX = 0,
  cursorOffsetY = 0
): MapViewState {
  const safeFit = Math.max(1e-6, fit)
  const zoom = Math.min(Math.max(48, 4 / safeFit), Math.max(0.5, previous.zoom * factor))
  const ratio = zoom / previous.zoom
  return {
    zoom,
    x: cursorOffsetX + (previous.x - cursorOffsetX) * ratio,
    y: cursorOffsetY + (previous.y - cursorOffsetY) * ratio,
  }
}

export function clientToMapPoint(
  clientX: number,
  clientY: number,
  bounds: { left: number; top: number },
  left: number,
  top: number,
  width: number,
  height: number
): MapPoint {
  return {
    x: (clientX - bounds.left - left) / Math.max(1e-6, width),
    y: (clientY - bounds.top - top) / Math.max(1e-6, height),
  }
}
type MapBrush = {
  diameter: number
  start: (point: MapPoint) => void
  move: (point: MapPoint) => void
  finish: () => void
  cancel: () => void
}
type NamedPin = MapPin & { name: string }

interface MapCanvasProps {
  overlay?: ReactNode | ((aspectRatio: number, visibleBounds: MapViewportBounds, zoomTier: MapZoomTier) => ReactNode)
  placementPreview?: (point: MapPoint) => ReactNode
  viewportOverlay?: (metrics: { width: number; height: number; zoom: number; scale: number; aspectRatio: number }) => ReactNode
  brush?: MapBrush
  imageUrl: string | null
  hideImage?: boolean
  fitTrigger?: boolean
  pins: NamedPin[]
  selectedLocationId: string
  placing: boolean
  onSelectPin: (locationId: string) => void
  onPlace: (point: MapPoint) => void
  onCanvasClick?: (point: MapPoint) => void
  onCanvasContextMenu?: (point: MapPoint, screen: { x: number; y: number }, targetFeatureId?: string) => void
}

/** Isolated cursor layer so high-frequency pointermove updates never re-render the map SVG or stamps. */
const MapCursorOverlay = memo(function MapCursorOverlay({
  setterRef,
  spacePanning,
  placementPreview,
  brushDiameter,
  left,
  top,
  width,
  height,
  layoutWidth,
  layoutHeight,
  gpuScale,
}: {
  setterRef: MutableRefObject<((point: MapPoint | null) => void) | null>
  spacePanning: boolean
  placementPreview?: (point: MapPoint) => ReactNode
  brushDiameter: number
  left: number
  top: number
  width: number
  height: number
  layoutWidth: number
  layoutHeight: number
  gpuScale: number
}) {
  const [cursor, setCursor] = useState<MapPoint | null>(null)

  useEffect(() => {
    setterRef.current = setCursor
    return () => {
      if (setterRef.current === setCursor) setterRef.current = null
    }
  }, [setterRef])

  if (spacePanning || !cursor) return null

  return (
    <>
      {placementPreview && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0"
          style={{
            width: layoutWidth,
            height: layoutHeight,
            transform: `translate3d(${left}px, ${top}px, 0) scale(${gpuScale})`,
            transformOrigin: '0 0',
          }}
        >
          {placementPreview(cursor)}
        </div>
      )}
      {brushDiameter > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white shadow-[0_0_0_1px_#333]"
          style={{
            left: left + cursor.x * width,
            top: top + cursor.y * height,
            width: width * brushDiameter / atlasWidth,
            height: height * brushDiameter / atlasHeight,
          }}
        />
      )}
    </>
  )
})

export default function MapCanvas({
  overlay,
  placementPreview,
  viewportOverlay,
  brush,
  imageUrl,
  hideImage,
  fitTrigger,
  pins,
  selectedLocationId,
  placing,
  onSelectPin,
  onPlace,
  onCanvasClick,
  onCanvasContextMenu,
}: MapCanvasProps) {
  const viewport = useRef<HTMLDivElement>(null)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    id: number
    x: number
    y: number
    startX: number
    startY: number
    moved: boolean
    button: number
    targetFeatureId?: string
    isVertexHandle?: boolean
  } | null>(null)
  const painting = useRef<number | null>(null)
  const brushRef = useRef(brush)
  brushRef.current = brush
  const cursorSetterRef = useRef<((point: MapPoint | null) => void) | null>(null)
  const pendingCursorRef = useRef<MapPoint | null>(null)
  const cursorFrameRef = useRef<number | null>(null)
  const viewFrameRef = useRef<number | null>(null)
  const viewRef = useRef<MapViewState>(homeView)
  const [view, setView] = useState(homeView)
  const [settledZoom, setSettledZoom] = useState(1)
  const [zoomTier, setZoomTier] = useState<MapZoomTier>('low')
  const [isTransforming, setIsTransforming] = useState(false)
  const isTransformingRef = useRef(false)
  const hasInteractedViewRef = useRef(false)
  const [viewportSize, setViewportSize] = useState({ width: 1, height: 1 })
  const [imageSize, setImageSize] = useState(blankSize)
  const [invalidImage, setInvalidImage] = useState(false)
  const [spacePanning, setSpacePanning] = useState(false)
  const settleTimerRef = useRef<number | null>(null)

  const fit = Math.min(
    Math.max(1, viewportSize.width - 8) / imageSize.width,
    Math.max(1, viewportSize.height - 8) / imageSize.height,
  )
  const baseWidth = imageSize.width * fit
  const baseHeight = imageSize.height * fit
  // Cap interactive DOM layout backing width (~2048px) so GPU compositing stays fast even at 900%+ zoom.
  const maxNativeZoom = Math.min(2, Math.max(1, 2048 / Math.max(1, baseWidth)))
  const scale = fit * view.zoom
  const width = baseWidth * view.zoom
  const height = baseHeight * view.zoom
  const left = (viewportSize.width - width) / 2 + view.x
  const top = (viewportSize.height - height) / 2 + view.y
  const effectiveSettledZoom = Math.min(settledZoom, maxNativeZoom)
  const layoutWidth = baseWidth * effectiveSettledZoom
  const layoutHeight = baseHeight * effectiveSettledZoom
  const gpuScale = view.zoom / Math.max(0.01, effectiveSettledZoom)
  const aspectRatio = imageSize.width / imageSize.height

  const liveMetricsRef = useRef({
    fit,
    baseWidth,
    baseHeight,
    viewportWidth: viewportSize.width,
    viewportHeight: viewportSize.height,
    effectiveSettledZoom,
    maxNativeZoom,
  })
  liveMetricsRef.current = {
    fit,
    baseWidth,
    baseHeight,
    viewportWidth: viewportSize.width,
    viewportHeight: viewportSize.height,
    effectiveSettledZoom,
    maxNativeZoom,
  }

  const scheduleCursor = (nextPoint: MapPoint | null) => {
    pendingCursorRef.current = nextPoint
    if (cursorFrameRef.current !== null) return
    cursorFrameRef.current = requestAnimationFrame(() => {
      cursorFrameRef.current = null
      cursorSetterRef.current?.(pendingCursorRef.current)
    })
  }

  const scheduleSettle = () => {
    if (!isTransformingRef.current) {
      isTransformingRef.current = true
      setIsTransforming(true)
    }
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current)
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null
      isTransformingRef.current = false
      setIsTransforming(false)
      const currentZoom = viewRef.current.zoom
      const target = Math.min(currentZoom, liveMetricsRef.current.maxNativeZoom)
      setSettledZoom(current => (Math.abs(target - current) / Math.max(0.01, current) > 0.12 ? target : current))
      setZoomTier(current => {
        if (current === 'low' && currentZoom >= 1.85) return 'high'
        if (current === 'high' && currentZoom <= 1.55) return 'low'
        return current
      })
    }, 180)
  }

  const commitView = (nextView: MapViewState) => {
    viewRef.current = nextView
    hasInteractedViewRef.current = true
    if (surfaceRef.current) {
      const m = liveMetricsRef.current
      const w = m.baseWidth * nextView.zoom
      const h = m.baseHeight * nextView.zoom
      const l = (m.viewportWidth - w) / 2 + nextView.x
      const t = (m.viewportHeight - h) / 2 + nextView.y
      const s = nextView.zoom / Math.max(0.01, m.effectiveSettledZoom)
      surfaceRef.current.style.transform = `translate3d(${l}px, ${t}px, 0) scale(${s})`
    }
    scheduleSettle()
    if (viewFrameRef.current !== null) return
    viewFrameRef.current = requestAnimationFrame(() => {
      viewFrameRef.current = null
      setView(viewRef.current)
    })
  }

  const resetToHomeView = () => {
    if (viewFrameRef.current !== null) {
      cancelAnimationFrame(viewFrameRef.current)
      viewFrameRef.current = null
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current)
      settleTimerRef.current = null
    }
    isTransformingRef.current = false
    hasInteractedViewRef.current = false
    viewRef.current = homeView
    setIsTransforming(false)
    setView(homeView)
    setSettledZoom(1)
    setZoomTier('low')
  }

  useEffect(() => () => {
    if (cursorFrameRef.current !== null) cancelAnimationFrame(cursorFrameRef.current)
    if (viewFrameRef.current !== null) cancelAnimationFrame(viewFrameRef.current)
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current)
    drag.current = null
    if (painting.current !== null) {
      painting.current = null
      brushRef.current?.cancel()
    }
  }, [])

  useEffect(() => {
    if (!brush && painting.current !== null) {
      painting.current = null
    }
  }, [brush])

  useEffect(() => {
    resetToHomeView()
  }, [fitTrigger])

  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const observer = new ResizeObserver(() => setViewportSize({ width: element.clientWidth, height: element.clientHeight }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // Spacebar temporary pan (Figma/Photoshop style) and blur cancellation
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return
      const target = event.target
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable], button')) return
      event.preventDefault()
      setSpacePanning(true)
    }
    const onKeyUp = (event: globalThis.KeyboardEvent) => {
      if (event.code === 'Space') setSpacePanning(false)
    }
    const resetOnBlur = () => {
      setSpacePanning(false)
      drag.current = null
      if (painting.current !== null) {
        painting.current = null
        brushRef.current?.cancel()
      }
      scheduleCursor(null)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', resetOnBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', resetOnBlur)
    }
  }, [])

  function zoomAt(factor: number, x = 0, y = 0) {
    commitView(computeZoomAtView(viewRef.current, factor, liveMetricsRef.current.fit, x, y))
  }

  useEffect(() => {
    const element = viewport.current
    if (!element) return
    function onWheel(event: WheelEvent) {
      event.preventDefault()
      if (painting.current !== null) return
      const rect = element!.getBoundingClientRect()
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      const factor = Math.exp(-Math.max(-100, Math.min(100, delta)) * 0.0025)
      commitView(
        computeZoomAtView(
          viewRef.current,
          factor,
          liveMetricsRef.current.fit,
          event.clientX - rect.left - rect.width / 2,
          event.clientY - rect.top - rect.height / 2
        )
      )
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  function mapPoint(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const m = liveMetricsRef.current
    const v = viewRef.current
    const w = m.baseWidth * v.zoom
    const h = m.baseHeight * v.zoom
    const l = (m.viewportWidth - w) / 2 + v.x
    const t = (m.viewportHeight - h) / 2 + v.y
    return clientToMapPoint(event.clientX, event.clientY, bounds, l, t, w, h)
  }

  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (painting.current !== null || drag.current) return
    // Right-click or Middle-click or Space+Left-click always pans
    if (event.button === 2 || event.button === 1 || (spacePanning && event.button === 0)) {
      const target = event.target instanceof HTMLElement ? event.target : null
      const targetFeatureId = event.button === 2
        ? target?.closest<HTMLElement>('[data-map-feature-id]')?.dataset.mapFeatureId
        : undefined
      const isVertexHandle = event.button === 2 && Boolean(target?.closest('[data-path-vertex-handle]'))
      drag.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        button: event.button,
        targetFeatureId,
        isVertexHandle,
      }
      try { event.currentTarget.setPointerCapture(event.pointerId) } catch {}
      return
    }
    if (event.button === 0 && brush) {
      const point = mapPoint(event)
      if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return
      painting.current = event.pointerId
      try { event.currentTarget.setPointerCapture(event.pointerId) } catch {}
      brush.start(point)
      return
    }
    if (event.button !== 0) return
    if (placing) {
      const { x, y } = mapPoint(event)
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1) onPlace({ x, y })
      return
    }
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false, button: event.button }
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch {}
  }

  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!spacePanning && (brush || placementPreview)) {
      const point = mapPoint(event)
      scheduleCursor(point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1 ? point : null)
      if (brush && painting.current === event.pointerId) {
        brush.move({ x: Math.max(0, Math.min(1, point.x)), y: Math.max(0, Math.min(1, point.y)) })
        return
      }
    }
    const start = drag.current
    if (!start || event.pointerId !== start.id) return
    if (!start.moved && Math.hypot(event.clientX - start.startX, event.clientY - start.startY) >= 4) {
      start.moved = true
    }
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    start.x = event.clientX
    start.y = event.clientY
    if (dx !== 0 || dy !== 0) {
      const prev = viewRef.current
      commitView({ ...prev, x: prev.x + dx, y: prev.y + dy })
    }
  }

  const handleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    const pan = { ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48] }
    if (event.key in pan) {
      const [dx, dy] = pan[event.key as keyof typeof pan]
      const prev = viewRef.current
      commitView({ ...prev, x: prev.x + dx, y: prev.y + dy })
    } else if (event.key === '+' || event.key === '=') zoomAt(1.25)
    else if (event.key === '-') zoomAt(0.8)
    else if (event.key === '0') resetToHomeView()
    else return
    event.preventDefault()
  }

  const zoomPercent = Math.round(view.zoom * 100)

  // Quantized visible normalized bounds so zoomed-in views cull far-off-screen stamps without re-rendering on small pans.
  const cullActive = view.zoom > 1.25 && width > 1 && height > 1
  const cullStep = cullActive ? Math.max(0.04, 0.12 / view.zoom) : 1
  const cullMargin = cullActive ? Math.max(0.12, 0.28 / view.zoom) : 0
  const qMinX = cullActive ? Math.max(0, Math.floor(((-left / width) - cullMargin) / cullStep) * cullStep) : 0
  const qMaxX = cullActive ? Math.min(1, Math.ceil((((viewportSize.width - left) / width) + cullMargin) / cullStep) * cullStep) : 1
  const qMinY = cullActive ? Math.max(0, Math.floor(((-top / height) - cullMargin) / cullStep) * cullStep) : 0
  const qMaxY = cullActive ? Math.min(1, Math.ceil((((viewportSize.height - top) / height) + cullMargin) / cullStep) * cullStep) : 1
  const needsCulling = cullActive && (qMinX > 0 || qMaxX < 1 || qMinY > 0 || qMaxY < 1)

  const visibleBounds = useMemo<MapViewportBounds>(
    () => (needsCulling ? { minX: qMinX, minY: qMinY, maxX: qMaxX, maxY: qMaxY } : null),
    [needsCulling, qMinX, qMinY, qMaxX, qMaxY]
  )

  const renderedOverlay = useMemo(
    () => (typeof overlay === 'function' ? overlay(aspectRatio, visibleBounds, zoomTier) : overlay),
    [overlay, aspectRatio, visibleBounds, zoomTier]
  )

  return (
    <div
      ref={viewport}
      tabIndex={0}
      role="region"
      aria-label="Map canvas. Use arrow keys to pan, plus and minus to zoom, zero to fit, and Space plus drag to pan while painting."
      onKeyDown={handleKey}
      onContextMenu={event => event.preventDefault()}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerLeave={() => scheduleCursor(null)}
      onPointerUp={event => {
        if (drag.current?.id === event.pointerId) {
          const finished = drag.current
          drag.current = null
          if (!finished.moved && !spacePanning) {
            if (finished.button === 0 && !placing && !brush && onCanvasClick) {
              const point = mapPoint(event)
              if (point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1) {
                onCanvasClick(point)
              }
            } else if (finished.button === 2 && !finished.isVertexHandle && onCanvasContextMenu) {
              const point = mapPoint(event)
              if (point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1) {
                onCanvasContextMenu(point, { x: event.clientX, y: event.clientY }, finished.targetFeatureId)
              }
            }
          }
        }
        if (painting.current !== event.pointerId) return
        painting.current = null
        const point = mapPoint(event)
        brush?.move({ x: Math.max(0, Math.min(1, point.x)), y: Math.max(0, Math.min(1, point.y)) })
        brush?.finish()
      }}
      onLostPointerCapture={event => {
        if (drag.current?.id === event.pointerId) drag.current = null
        if (painting.current !== event.pointerId) return
        painting.current = null
        brush?.cancel()
      }}
      className={`studio-desk relative min-h-0 flex-1 touch-none select-none overflow-hidden !p-0 focus-visible:outline-[hsl(var(--brand-green))] ${spacePanning ? 'cursor-grab active:cursor-grabbing' : placing || brush ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
    >
      <div
        ref={surfaceRef}
        className="pointer-events-none absolute left-0 top-0 border border-[hsl(var(--studio-edge))] bg-surface-950 shadow-xl ring-1 ring-black/15 dark:ring-white/10"
        style={{
          width: layoutWidth,
          height: layoutHeight,
          transform: `translate3d(${left}px, ${top}px, 0) scale(${gpuScale})`,
          transformOrigin: '0 0',
          willChange: isTransforming ? 'transform' : undefined,
          backgroundImage: 'linear-gradient(to right, hsl(var(--surface-800)) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--surface-800)) 1px, transparent 1px)',
          backgroundSize: `${Math.max(6, 80 * fit * effectiveSettledZoom)}px ${Math.max(6, 80 * fit * effectiveSettledZoom)}px`,
        }}
      >
        {imageUrl && !invalidImage && (
          <img
            src={imageUrl}
            alt="Reference map"
            data-map-reference-img=""
            draggable={false}
            className={`h-full w-full ${hideImage ? 'invisible' : ''}`}
            onLoad={event => setImageSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
            onError={() => setInvalidImage(true)}
          />
        )}
        {renderedOverlay}
      </div>

      {invalidImage && <p role="status" className="pointer-events-none absolute inset-x-4 top-4 text-center text-sm text-surface-400">This image could not be displayed. Import a replacement.</p>}

      {pins.map(pin => (
        <button
          key={pin.locationId}
          type="button"
          aria-label={pin.name}
          aria-pressed={selectedLocationId === pin.locationId}
          title={pin.name}
          onPointerDown={event => { if (!spacePanning && !placing && !brush && event.button === 0) event.stopPropagation() }}
          onClick={() => { if (!spacePanning && !placing && !brush) onSelectPin(pin.locationId) }}
          className={`absolute -translate-x-1/2 -translate-y-full rounded-full border p-1.5 shadow-md transition-transform hover:scale-110 ${selectedLocationId === pin.locationId
            ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green))] text-white dark:text-surface-950'
            : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-[hsl(var(--brand-green))] hover:border-[hsl(var(--brand-green))]'}`}
          style={{ left: left + pin.x * width, top: top + pin.y * height }}
        >
          <PinIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      ))}

      <MapCursorOverlay
        setterRef={cursorSetterRef}
        spacePanning={spacePanning}
        placementPreview={placementPreview}
        brushDiameter={brush?.diameter ?? 0}
        left={left}
        top={top}
        width={width}
        height={height}
        layoutWidth={layoutWidth}
        layoutHeight={layoutHeight}
        gpuScale={gpuScale}
      />

      <div
        className="absolute bottom-4 right-4 flex cursor-default items-center rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1 shadow-md"
        onPointerDown={event => event.stopPropagation()}
        onPointerMove={event => { event.stopPropagation(); scheduleCursor(null) }}
      >
        <button type="button" className="rounded p-1.5 text-surface-300 hover:bg-surface-850 hover:text-surface-100" title="Zoom out (-)" aria-label="Zoom out" onClick={() => zoomAt(0.8)}><Minus className="h-3.5 w-3.5" /></button>
        <button
          type="button"
          className="min-w-[3.2rem] rounded px-1.5 py-1 text-center text-xs font-medium tabular-nums text-surface-200 hover:bg-surface-850"
          title="Fit map to screen (0)"
          onClick={resetToHomeView}
        >
          {zoomPercent}%
        </button>
        <button type="button" className="rounded p-1.5 text-surface-300 hover:bg-surface-850 hover:text-surface-100" title="Zoom in (+)" aria-label="Zoom in" onClick={() => zoomAt(1.25)}><Plus className="h-3.5 w-3.5" /></button>
        <div className="mx-0.5 h-4 w-px bg-[hsl(var(--studio-edge))]" />
        <button type="button" className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-surface-200 hover:bg-surface-850" title="Fit map (0)" onClick={resetToHomeView}>
          <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" /> Fit
        </button>
      </div>

      {viewportOverlay?.({ width, height, zoom: view.zoom, scale, aspectRatio: imageSize.width / imageSize.height })}
    </div>
  )
}
