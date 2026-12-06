import { Plus } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import type { PointerEvent } from 'react'
import { cn } from '../../../utils'
import { atlasHeight, atlasWidth, clamp, nearestOnPath, spline, toMap, toWorld } from './atlasPaths'
import type { MapPoint } from './MapCanvas'

interface PathPointEditorProps {
  points: MapPoint[]
  closed: boolean
  selectedVertex: number | null
  minPoints: number
  onSelectVertex: (index: number | null) => void
  onPreviewPoints: (points: MapPoint[] | null) => void
  onCommitPoints: (points: MapPoint[], draggedIndex: number | null) => void
  onDeleteVertex: (index: number) => void
}

export default function PathPointEditor({
  points,
  closed,
  selectedVertex,
  minPoints,
  onSelectVertex,
  onPreviewPoints,
  onCommitPoints,
  onDeleteVertex,
}: PathPointEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stopActive = useRef<(() => void) | null>(null)
  const previewFrame = useRef<number | null>(null)
  const pendingPreview = useRef<MapPoint[] | null>(null)

  useEffect(() => () => {
    stopActive.current?.()
    if (previewFrame.current !== null) cancelAnimationFrame(previewFrame.current)
  }, [])

  const guideSamples = useMemo(() => spline(points, closed), [points, closed])

  const midpoints = useMemo(() => {
    const count = points.length - (closed ? 0 : 1)
    if (count < 1 || guideSamples.length < 2) return []
    return Array.from({ length: count }, (_, i) => {
      const nextIdx = (i + 1) % points.length
      const a = points[i]
      const b = points[nextIdx]
      const seg = spline([a, b], false)
      if (points.length === 2 || seg.length < 3) {
        return { segmentIndex: i, point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
      }
      const wa = toWorld(a)
      const wb = toWorld(b)
      let startIdx = 0
      let startBest = Infinity
      for (let s = 0; s < guideSamples.length; s++) {
        const d = Math.hypot(guideSamples[s].x - wa.x, guideSamples[s].y - wa.y)
        if (d < startBest) {
          startBest = d
          startIdx = s
        }
      }
      let endIdx = guideSamples.length - 1
      let endBest = Infinity
      const searchEndMax = closed && i === points.length - 1 ? guideSamples.length : guideSamples.length
      for (let s = startIdx; s < searchEndMax; s++) {
        const d = Math.hypot(guideSamples[s].x - wb.x, guideSamples[s].y - wb.y)
        if (d < endBest) {
          endBest = d
          endIdx = s
        }
      }
      if (endIdx <= startIdx) {
        const half = nearestOnPath({ x: (wa.x + wb.x) / 2, y: (wa.y + wb.y) / 2 }, guideSamples)
        return { segmentIndex: i, point: half ? toMap(half.point) : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
      }
      const midSample = guideSamples[Math.floor((startIdx + endIdx) / 2)]
      return { segmentIndex: i, point: toMap(midSample) }
    })
  }, [points, closed, guideSamples])

  function schedulePreview(next: MapPoint[]) {
    pendingPreview.current = next
    if (previewFrame.current !== null) return
    previewFrame.current = requestAnimationFrame(() => {
      previewFrame.current = null
      if (pendingPreview.current) {
        onPreviewPoints(pendingPreview.current)
        pendingPreview.current = null
      }
    })
  }

  function flushCancelPreview() {
    if (previewFrame.current !== null) {
      cancelAnimationFrame(previewFrame.current)
      previewFrame.current = null
    }
    pendingPreview.current = null
    onPreviewPoints(null)
  }

  function startPointDrag(
    event: PointerEvent<HTMLButtonElement>,
    basePoints: MapPoint[],
    index: number,
    isNewInsert: boolean
  ) {
    if (event.button !== 0 || stopActive.current) return
    const bounds = containerRef.current?.getBoundingClientRect()
    if (!bounds?.width || !bounds?.height) return

    event.stopPropagation()
    event.preventDefault()

    if (!isNewInsert && event.altKey && points.length > minPoints) {
      onDeleteVertex(index)
      return
    }

    const { pointerId, clientX, clientY } = event
    let latestPoints = basePoints
    let moved = isNewInsert

    if (isNewInsert) {
      onSelectVertex(index)
      onPreviewPoints(basePoints)
    }

    function computePoint(nextEvent: globalThis.PointerEvent): MapPoint {
      const rect = containerRef.current?.getBoundingClientRect() ?? bounds!
      return {
        x: clamp((nextEvent.clientX - rect.left) / rect.width, 0, 1),
        y: clamp((nextEvent.clientY - rect.top) / rect.height, 0, 1),
      }
    }

    function track(nextEvent: globalThis.PointerEvent) {
      if (nextEvent.pointerId !== pointerId) return
      if (!moved && Math.hypot(nextEvent.clientX - clientX, nextEvent.clientY - clientY) < 3) return
      moved = true
      const pt = computePoint(nextEvent)
      latestPoints = basePoints.map((item, idx) => (idx === index ? pt : item))
      schedulePreview(latestPoints)
    }

    function finish(nextEvent: globalThis.PointerEvent) {
      if (nextEvent.pointerId !== pointerId) return
      if (moved && Math.hypot(nextEvent.clientX - clientX, nextEvent.clientY - clientY) >= 3) {
        const pt = computePoint(nextEvent)
        latestPoints = basePoints.map((item, idx) => (idx === index ? pt : item))
      }
      cleanup()
      if (previewFrame.current !== null) {
        cancelAnimationFrame(previewFrame.current)
        previewFrame.current = null
      }
      pendingPreview.current = null
      if (moved) {
        onCommitPoints(latestPoints, index)
      } else {
        onPreviewPoints(null)
        onSelectVertex(index)
      }
    }

    function cancelPointer(nextEvent: globalThis.PointerEvent) {
      if (nextEvent.pointerId === pointerId) cancel()
    }

    function cleanup() {
      window.removeEventListener('pointermove', track)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancelPointer)
      window.removeEventListener('blur', cancel)
      stopActive.current = null
    }

    function cancel() {
      cleanup()
      flushCancelPreview()
    }

    stopActive.current = cleanup
    window.addEventListener('pointermove', track)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancelPointer)
    window.addEventListener('blur', cancel)
  }

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-0 z-20">
      {guideSamples.length >= 2 && (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${atlasWidth} ${atlasHeight}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline
            points={guideSamples.map(({ x, y }) => `${x},${y}`).join(' ')}
            fill="none"
            stroke="#1f1b16"
            strokeOpacity=".45"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={guideSamples.map(({ x, y }) => `${x},${y}`).join(' ')}
            fill="none"
            stroke="#fef3c7"
            strokeOpacity=".9"
            strokeWidth="2.5"
            strokeDasharray="10 8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {midpoints.map(({ segmentIndex, point }) => (
        <button
          key={`mid-${segmentIndex}`}
          type="button"
          title="Click or drag to insert bend"
          aria-label={`Insert point after point ${segmentIndex + 1}`}
          onPointerDown={event => {
            const insertIndex = segmentIndex + 1
            const nextPoints = [
              ...points.slice(0, insertIndex),
              point,
              ...points.slice(insertIndex),
            ]
            startPointDrag(event, nextPoints, insertIndex, true)
          }}
          onClick={event => event.stopPropagation()}
          className="pointer-events-auto absolute flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-copy items-center justify-center rounded-full border border-[#4c402d] bg-[#fef3c7]/95 text-[#4c402d] shadow-sm transition-transform hover:scale-125"
          style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
        >
          <Plus className="h-2.5 w-2.5" aria-hidden="true" />
        </button>
      ))}

      {points.map((point, index) => {
        const isSelected = selectedVertex === index
        const isEndpoint = index === 0 || index === points.length - 1
        return (
          <button
            key={`pt-${index}`}
            type="button"
            data-path-vertex-handle="true"
            aria-label={`Point ${index + 1}${isSelected ? ' (selected)' : ''}`}
            aria-pressed={isSelected}
            title={`Point ${index + 1} · Drag to move · Right-click or Alt+click to delete`}
            onPointerDown={event => startPointDrag(event, points, index, false)}
            onContextMenu={event => {
              event.preventDefault()
              event.stopPropagation()
              if (points.length > minPoints) onDeleteVertex(index)
            }}
            onClick={event => {
              event.stopPropagation()
              if (event.detail === 0) onSelectVertex(index)
            }}
            className={cn(
              'pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full shadow-sm transition-transform active:cursor-grabbing hover:scale-125',
              isEndpoint || isSelected ? 'h-4 w-4' : 'h-3.5 w-3.5',
              isSelected
                ? 'border-2 border-white bg-[hsl(var(--brand-green))] ring-2 ring-[hsl(var(--brand-green))]'
                : isEndpoint
                  ? 'border-2 border-[#4c402d] bg-[#fef3c7]'
                  : 'border-[1.5px] border-[#4c402d] bg-[#fef3c7]'
            )}
            style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
          />
        )
      })}
    </div>
  )
}
