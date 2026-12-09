import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, PointerEvent as ReactPointerEvent } from 'react'
import {
  AlertCircle,
  Check,
  Cpu,
  Eraser,
  ImagePlus,
  Loader2,
  Maximize2,
  Minus,
  MousePointer2,
  PaintBucket,
  Paintbrush,
  Pentagon,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react'
import { useUserStore } from '../../../stores/userStore'
import { useAIPreferencesStore } from '../../../stores/aiPreferencesStore'
import { cn } from '../../../utils'
import Modal from '../../ui/Modal'
import { analyzeMapDraft, detectDraftEngine, prepareDraftImage } from './mapDraftAnalyzer'
import type { MapDraftAnalysis, PreparedDraftImage } from './mapDraftAnalyzer'
import { createDraftFillPreviewContext, previewSmartFillRegion } from './mapContourTracer'
import type {
  DraftDetailLevel,
  DraftFillPreviewContext,
  DraftFillPreviewResult,
  DraftIslandSensitivity,
  DraftTouchUpOp,
  NormalizedPoint,
} from './mapContourTracer'

const FILL_TOLERANCE_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: 'Tight', value: 18 },
  { label: 'Normal', value: 28 },
  { label: 'Wide', value: 44 },
]
import { buildFeaturesFromDraft } from './mapDraftBuilder'
import type { MapFeature } from './ParchmentMapTools'

type TouchUpTool = 'view' | 'paint_land' | 'fill_land' | 'shape' | 'erase_land'

const TOUCHUP_BRUSH_SIZES: ReadonlyArray<{ label: string; radius: number }> = [
  { label: 'S', radius: 0.01 },
  { label: 'M', radius: 0.022 },
  { label: 'L', radius: 0.042 },
]

const MIN_PREVIEW_ZOOM = 1
const MAX_PREVIEW_ZOOM = 8

const ROUGHNESS_PRESETS = [
  { label: 'Smooth', value: 0 },
  { label: 'Gentle', value: 8 },
  { label: 'Natural', value: 20 },
  { label: 'Rugged', value: 36 },
] as const

const ISLAND_SENSITIVITY_PRESETS: ReadonlyArray<{
  value: DraftIslandSensitivity
  label: string
  hint: string
}> = [
  { value: 'major', label: 'Major', hint: 'Continents & large islands only' },
  { value: 'standard', label: 'Standard', hint: 'Continents + medium islands' },
  { value: 'fine', label: 'Small Islands', hint: 'Includes archipelagos & small islands' },
]

const controlBtn =
  'inline-flex items-center justify-center gap-1.5 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2.5 py-1.5 text-xs font-medium text-surface-200 transition-colors hover:bg-surface-850 hover:text-surface-100 disabled:opacity-45'

export default function MapDraftImportModal({
  isOpen,
  hasExistingLayers,
  onClose,
  onApply,
}: {
  isOpen: boolean
  hasExistingLayers: boolean
  onClose: () => void
  onApply: (features: MapFeature[], mode: 'replace' | 'append', suggestedWidthKm?: number) => void
}) {
  const settings = useUserStore(state => state.settings)
  const aiEnabled = useAIPreferencesStore(state => state.aiEnabled)
  const detectedEngine = detectDraftEngine(settings)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const previewContainerRef = useRef<HTMLDivElement>(null)
  const previewStageRef = useRef<HTMLDivElement>(null)
  const fillPreviewCtxRef = useRef<DraftFillPreviewContext | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const preparedRef = useRef<PreparedDraftImage | null>(null)
  const panDragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originPanX: number
    originPanY: number
    moved: boolean
    button: number
  } | null>(null)

  const [prepared, setPrepared] = useState<PreparedDraftImage | null>(null)
  const [fileName, setFileName] = useState('')
  const [dragging, setDragging] = useState(false)
  const [engineMode, setEngineMode] = useState<'auto' | 'offline'>('auto')
  const [detailLevel, setDetailLevel] = useState<DraftDetailLevel>('high')
  const [islandSensitivity, setIslandSensitivity] = useState<DraftIslandSensitivity>('standard')
  const [userNote, setUserNote] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [progress, setProgress] = useState<{ stage: string; percent: number } | null>(null)
  const [error, setError] = useState('')
  const [reanalyzeNotice, setReanalyzeNotice] = useState('')
  const [analysis, setAnalysis] = useState<MapDraftAnalysis | null>(null)

  // Interactive preview zoom/pan & mask touch-up state (single atomic state prevents nested setState drift)
  const [previewView, setPreviewView] = useState<{ zoom: number; panX: number; panY: number }>({
    zoom: 1,
    panX: 0,
    panY: 0,
  })
  const previewZoom = previewView.zoom
  const previewPan = { x: previewView.panX, y: previewView.panY }
  const [isPanning, setIsPanning] = useState(false)
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [touchUpTool, setTouchUpTool] = useState<TouchUpTool>('view')
  const [shapeMode, setShapeMode] = useState<'land' | 'water'>('land')
  const [fillMode, setFillMode] = useState<'land' | 'water'>('land')
  const [fillTolerance, setFillTolerance] = useState<number>(28)
  const [fillPreview, setFillPreview] = useState<DraftFillPreviewResult | null>(null)
  const [touchUpRadius, setTouchUpRadius] = useState<number>(0.022)
  const [touchUps, setTouchUps] = useState<DraftTouchUpOp[]>([])
  const [redoTouchUps, setRedoTouchUps] = useState<DraftTouchUpOp[]>([])
  const [appliedTouchUpCount, setAppliedTouchUpCount] = useState<number>(0)
  const [activeStroke, setActiveStroke] = useState<Extract<DraftTouchUpOp, { kind: 'brush' }> | null>(null)
  const [activePolygon, setActivePolygon] = useState<NormalizedPoint[]>([])
  const [hoverPoint, setHoverPoint] = useState<NormalizedPoint | null>(null)
  const undoTouchUpRef = useRef<() => void>(() => {})
  const redoTouchUpRef = useRef<() => void>(() => {})

  const isVisionActive = aiEnabled && engineMode === 'auto' && detectedEngine.kind !== 'offline'
  const pendingTouchUpCount = Math.max(0, touchUps.length - appliedTouchUpCount)
  const invZoom = 1 / previewZoom

  // Preview & build toggles
  const [draftOpacity, setDraftOpacity] = useState(55)
  const [includeLandmasses, setIncludeLandmasses] = useState(true)
  const [includeLakes, setIncludeLakes] = useState(true)
  const [includeBiomes, setIncludeBiomes] = useState(true)
  const [includePaths, setIncludePaths] = useState(true)
  const [includeMountains, setIncludeMountains] = useState(true)
  const [includeForests, setIncludeForests] = useState(true)
  const [includeSettlements, setIncludeSettlements] = useState(true)
  const [includeSuggestedNature, setIncludeSuggestedNature] = useState(true)
  const [includeLabels, setIncludeLabels] = useState(true)
  const [applyScale, setApplyScale] = useState(true)
  const [roughness, setRoughness] = useState(8)
  const [applyMode, setApplyMode] = useState<'replace' | 'append'>(hasExistingLayers ? 'replace' : 'replace')

  function releasePrepared(target: PreparedDraftImage | null) {
    if (!target) return
    URL.revokeObjectURL(target.previewUrl)
    target.bitmap.close()
  }

  function resetAll() {
    abortRef.current?.abort()
    abortRef.current = null
    releasePrepared(preparedRef.current)
    preparedRef.current = null
    fillPreviewCtxRef.current = null
    setPrepared(null)
    setFileName('')
    setAnalysis(null)
    setAnalyzing(false)
    setProgress(null)
    setError('')
    setReanalyzeNotice('')
    setUserNote('')
    setIslandSensitivity('standard')
    setPreviewView({ zoom: 1, panX: 0, panY: 0 })
    setIsPanning(false)
    setSpaceHeld(false)
    setTouchUpTool('view')
    setShapeMode('land')
    setFillMode('land')
    setFillTolerance(28)
    setFillPreview(null)
    setTouchUps([])
    setRedoTouchUps([])
    setAppliedTouchUpCount(0)
    setActiveStroke(null)
    setActivePolygon([])
    setHoverPoint(null)
  }

  useEffect(() => {
    if (!isOpen) {
      resetAll()
    } else {
      setApplyMode(hasExistingLayers ? 'append' : 'replace')
    }
    return () => {
      abortRef.current?.abort()
      releasePrepared(preparedRef.current)
      preparedRef.current = null
    }
  }, [isOpen])

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError('')
    setAnalysis(null)
    setTouchUps([])
    setRedoTouchUps([])
    setAppliedTouchUpCount(0)
    setActiveStroke(null)
    setActivePolygon([])
    setPreviewView({ zoom: 1, panX: 0, panY: 0 })
    setTouchUpTool('view')
    setFillPreview(null)
    fillPreviewCtxRef.current = null
    try {
      const next = await prepareDraftImage(file)
      releasePrepared(preparedRef.current)
      preparedRef.current = next
      setPrepared(next)
      setFileName(file.name)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that image file.')
    }
  }

  function onFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    void handleFile(file)
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files?.[0]
    void handleFile(file)
  }

  async function runAnalysis(overrides?: {
    detail?: DraftDetailLevel
    islandSensitivity?: DraftIslandSensitivity
    touchUps?: DraftTouchUpOp[]
    forceOffline?: boolean
    isReanalyze?: boolean
  }) {
    if (!prepared || analyzing) return
    const nextDetail = overrides?.detail ?? detailLevel
    const nextSensitivity = overrides?.islandSensitivity ?? islandSensitivity
    const nextTouchUps = overrides?.touchUps ?? touchUps
    const isReanalyze = overrides?.isReanalyze ?? Boolean(analysis)
    const prevLandmassCount = analysis?.landmasses.length ?? null
    const runMode: 'auto' | 'offline' =
      overrides?.forceOffline || !aiEnabled ? 'offline' : engineMode

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setAnalyzing(true)
    setProgress({ stage: isReanalyze ? 'Retracing draft…' : 'Starting analysis…', percent: 8 })
    setError('')
    setReanalyzeNotice('')
    const startedAt = Date.now()

    try {
      const result = await analyzeMapDraft({
        bitmap: prepared.bitmap,
        visionImageHigh: prepared.visionImageHigh,
        visionImageStandard: prepared.visionImageStandard,
        settings,
        mode: runMode,
        detail: nextDetail,
        islandSensitivity: nextSensitivity,
        touchUps: nextTouchUps.length > 0 ? nextTouchUps : undefined,
        userNote: isVisionActive && runMode === 'auto' ? userNote : undefined,
        signal: controller.signal,
        onProgress: (stage, percent) => {
          if (!controller.signal.aborted) setProgress({ stage, percent })
        },
      })
      if (controller.signal.aborted) return
      // Guarantee brief visible loading feedback on fast offline re-traces so clicks never feel unresponsive
      if (isReanalyze) {
        const remaining = 340 - (Date.now() - startedAt)
        if (remaining > 0) {
          await new Promise(resolve => setTimeout(resolve, remaining))
        }
        if (controller.signal.aborted) return
      }
      setAnalysis(result)
      setAppliedTouchUpCount(nextTouchUps.length)
      setRoughness(result.usedTracedContours ? 8 : 20)
      setApplyScale(Boolean(result.suggestedWidthKm))
      const detectedMtn = result.stamps.filter(s => s.kind === 'mountains').length
      const detectedFor = result.stamps.filter(s => s.kind === 'forests').length
      setIncludeSuggestedNature((detectedMtn === 0 || detectedFor === 0) && result.suggestedStamps.length > 0)

      if (isReanalyze) {
        const diff = prevLandmassCount !== null ? result.landmasses.length - prevLandmassCount : 0
        if (diff > 0) {
          setReanalyzeNotice(`Retraced: ${result.landmasses.length} landmasses (+${diff} more).`)
        } else if (diff < 0) {
          setReanalyzeNotice(`Retraced: ${result.landmasses.length} landmasses (${diff}).`)
        } else if (nextTouchUps.length > 0) {
          setReanalyzeNotice(`Retraced with ${nextTouchUps.length} touch-up${nextTouchUps.length === 1 ? '' : 's'} (${result.landmasses.length} landmasses).`)
        } else if (result.engine === 'offline' && nextSensitivity !== 'fine') {
          setReanalyzeNotice(`Retraced (${result.landmasses.length} landmasses). Select "Small Islands" or paint directly on the preview to include missed areas.`)
        } else {
          setReanalyzeNotice(`Retraced (${result.landmasses.length} landmasses, ${result.lakes.length} lakes, ${result.paths.length} rivers).`)
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setError(err instanceof Error ? err.message : 'Draft analysis failed. Try again or use Built-in Offline.')
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null
        setAnalyzing(false)
        setProgress(null)
      }
    }
  }

  const clampPan = useCallback((pan: { x: number; y: number }, zoom: number) => {
    const el = previewContainerRef.current
    if (!el || zoom <= 1) return { x: 0, y: 0 }
    const rect = el.getBoundingClientRect()
    const minX = rect.width * (1 - zoom)
    const minY = rect.height * (1 - zoom)
    return {
      x: Math.max(minX, Math.min(0, pan.x)),
      y: Math.max(minY, Math.min(0, pan.y)),
    }
  }, [])

  const zoomAtPoint = useCallback((change: { factor?: number; targetZoom?: number }, clientX?: number, clientY?: number) => {
    const el = previewContainerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const anchorX =
      clientX !== undefined ? Math.max(0, Math.min(rect.width, clientX - rect.left)) : rect.width / 2
    const anchorY =
      clientY !== undefined ? Math.max(0, Math.min(rect.height, clientY - rect.top)) : rect.height / 2

    setPreviewView(prev => {
      const rawNext =
        change.targetZoom !== undefined ? change.targetZoom : prev.zoom * (change.factor ?? 1)
      const nextZoom = Math.max(MIN_PREVIEW_ZOOM, Math.min(MAX_PREVIEW_ZOOM, Number(rawNext.toFixed(3))))
      if (nextZoom <= 1) {
        return { zoom: 1, panX: 0, panY: 0 }
      }
      // Keep the exact map coordinate beneath (anchorX, anchorY) locked under the cursor
      const contentX = (anchorX - prev.panX) / prev.zoom
      const contentY = (anchorY - prev.panY) / prev.zoom
      const minX = rect.width * (1 - nextZoom)
      const minY = rect.height * (1 - nextZoom)
      return {
        zoom: nextZoom,
        panX: Math.max(minX, Math.min(0, anchorX - contentX * nextZoom)),
        panY: Math.max(minY, Math.min(0, anchorY - contentY * nextZoom)),
      }
    })
  }, [])

  const resetPreviewView = useCallback(() => {
    setPreviewView({ zoom: 1, panX: 0, panY: 0 })
  }, [])

  const closeActivePolygon = useCallback(() => {
    if (activePolygon.length < 3) return
    const closed: DraftTouchUpOp = {
      kind: 'polygon',
      mode: shapeMode,
      points: activePolygon,
    }
    setTouchUps(prev => [...prev, closed])
    setRedoTouchUps([])
    setActivePolygon([])
  }, [activePolygon, shapeMode])

  // Build cached pixel sampler for real-time Fill hover previews whenever a draft is analyzed
  useEffect(() => {
    if (!prepared || !analysis) {
      fillPreviewCtxRef.current = null
      setFillPreview(null)
      return
    }
    if (!fillPreviewCtxRef.current) {
      fillPreviewCtxRef.current = createDraftFillPreviewContext(prepared.bitmap, 640)
    }
  }, [prepared, analysis])

  // Real-time hover preview for Fill tool so users see the exact island silhouette before clicking
  useEffect(() => {
    if (
      touchUpTool !== 'fill_land' ||
      !hoverPoint ||
      analyzing ||
      isPanning ||
      spaceHeld ||
      !analysis ||
      !fillPreviewCtxRef.current
    ) {
      setFillPreview(null)
      return
    }
    const ctx = fillPreviewCtxRef.current
    const rafId = window.requestAnimationFrame(() => {
      const next = previewSmartFillRegion(ctx, hoverPoint, fillTolerance, fillMode)
      setFillPreview(next)
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [touchUpTool, hoverPoint, fillTolerance, fillMode, analyzing, isPanning, spaceHeld, analysis])

  // Non-passive wheel zoom on the preview anchored directly to the cursor
  useEffect(() => {
    const el = previewContainerRef.current
    if (!el || !analysis) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const clampedDelta = Math.max(-120, Math.min(120, event.deltaY))
      if (clampedDelta === 0) return
      const factor = Math.pow(1.0022, -clampedDelta)
      zoomAtPoint({ factor }, event.clientX, event.clientY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [analysis, zoomAtPoint])

  // Keyboard shortcuts while inspecting/tracing on the preview (Ctrl+Z Undo, Ctrl+Y/Ctrl+Shift+Z Redo, Space pan, Enter close shape, Backspace undo dot, Esc cancel shape)
  useEffect(() => {
    if (!isOpen || !analysis) return
    const isTypingTarget = (target: EventTarget | null) =>
      target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return
      const mod = event.ctrlKey || event.metaKey
      if (mod && !event.altKey) {
        const key = event.key.toLowerCase()
        if (key === 'z' && !event.shiftKey) {
          event.preventDefault()
          event.stopPropagation()
          undoTouchUpRef.current()
          return
        }
        if (key === 'y' || (key === 'z' && event.shiftKey)) {
          event.preventDefault()
          event.stopPropagation()
          redoTouchUpRef.current()
          return
        }
      }
      if (event.code === 'Space' && !event.repeat) {
        event.preventDefault()
        setSpaceHeld(true)
        return
      }
      if (activePolygon.length > 0) {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          setActivePolygon([])
        } else if (event.key === 'Backspace') {
          event.preventDefault()
          setActivePolygon(prev => prev.slice(0, -1))
        } else if (event.key === 'Enter' && activePolygon.length >= 3) {
          event.preventDefault()
          closeActivePolygon()
        }
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpaceHeld(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [isOpen, analysis, activePolygon, closeActivePolygon])

  function getNormalizedPointer(event: ReactPointerEvent<HTMLDivElement>): NormalizedPoint | null {
    const el = previewStageRef.current || previewContainerRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    return {
      x: Math.max(0.001, Math.min(0.999, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0.001, Math.min(0.999, (event.clientY - rect.top) / rect.height)),
    }
  }

  function isHoveringFirstPolygonDot(pt: NormalizedPoint | null): boolean {
    if (!pt || activePolygon.length < 3) return false
    const el = previewStageRef.current
    if (!el) return false
    const rect = el.getBoundingClientRect()
    const first = activePolygon[0]
    const dxPx = (pt.x - first.x) * rect.width
    const dyPx = (pt.y - first.y) * rect.height
    return Math.hypot(dxPx, dyPx) <= 14
  }

  function handlePreviewPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (analyzing) return
    const wantPan =
      event.button === 1 ||
      event.button === 2 ||
      (event.button === 0 && (spaceHeld || (touchUpTool === 'view' && previewZoom > 1)))

    if (wantPan) {
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      panDragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originPanX: previewPan.x,
        originPanY: previewPan.y,
        moved: false,
        button: event.button,
      }
      setIsPanning(true)
      return
    }

    if (touchUpTool === 'view' || event.button !== 0) return
    const pt = getNormalizedPointer(event)
    if (!pt) return

    if (touchUpTool === 'shape') {
      if (isHoveringFirstPolygonDot(pt)) {
        closeActivePolygon()
        return
      }
      // Also support double-click to close once 3+ points exist
      if (event.detail >= 2 && activePolygon.length >= 3) {
        closeActivePolygon()
        return
      }
      setActivePolygon(prev => [...prev, pt])
      return
    }

    if (touchUpTool === 'fill_land') {
      const ctx = fillPreviewCtxRef.current || (prepared ? createDraftFillPreviewContext(prepared.bitmap, 640) : null)
      if (ctx) {
        fillPreviewCtxRef.current = ctx
        const check = previewSmartFillRegion(ctx, pt, fillTolerance, fillMode)
        if (!check || check.pixelCount < 4) {
          setReanalyzeNotice('No selectable region at that point — move inside the island or raise Tolerance.')
          return
        }
        if (check.isSpill) {
          setReanalyzeNotice('Blocked ocean spill — move inside the island or lower Tolerance first.')
          return
        }
      }
      const nextOps: DraftTouchUpOp[] = [
        ...touchUps,
        { kind: 'fill', mode: fillMode, point: pt, tolerance: fillTolerance },
      ]
      setTouchUps(nextOps)
      setRedoTouchUps([])
      setFillPreview(null)
      void runAnalysis({
        touchUps: nextOps,
        forceOffline: !isVisionActive || analysis?.engine === 'offline',
        isReanalyze: true,
      })
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)
    setActiveStroke({
      kind: 'brush',
      mode: touchUpTool === 'paint_land' ? 'land' : 'water',
      radius: touchUpRadius,
      points: [pt],
    })
  }

  function handlePreviewPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (panDragRef.current && panDragRef.current.pointerId === event.pointerId) {
      const dx = event.clientX - panDragRef.current.startX
      const dy = event.clientY - panDragRef.current.startY
      if (Math.hypot(dx, dy) > 3) panDragRef.current.moved = true
      if (previewZoom > 1) {
        const clamped = clampPan(
          {
            x: panDragRef.current.originPanX + dx,
            y: panDragRef.current.originPanY + dy,
          },
          previewZoom
        )
        setPreviewView(prev => ({ ...prev, panX: clamped.x, panY: clamped.y }))
      }
      return
    }

    const pt = getNormalizedPointer(event)
    setHoverPoint(pt)
    if (!activeStroke || !pt) return
    const last = activeStroke.points[activeStroke.points.length - 1]
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.0025 * invZoom) return
    setActiveStroke(prev => (prev ? { ...prev, points: [...prev.points, pt] } : null))
  }

  function handlePreviewPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (panDragRef.current && panDragRef.current.pointerId === event.pointerId) {
      const drag = panDragRef.current
      panDragRef.current = null
      setIsPanning(false)
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      // Quick right-click while placing polygon dots removes the last dot
      if (drag.button === 2 && !drag.moved && touchUpTool === 'shape' && activePolygon.length > 0) {
        setActivePolygon(prev => prev.slice(0, -1))
      }
      return
    }

    if (!activeStroke) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    const finished = activeStroke
    setActiveStroke(null)
    setTouchUps(prev => [...prev, finished])
    setRedoTouchUps([])
  }

  function handleUndoTouchUp() {
    if (analyzing) return
    if (activePolygon.length > 0) {
      setActivePolygon(prev => prev.slice(0, -1))
      return
    }
    if (touchUps.length === 0) return
    const undone = touchUps[touchUps.length - 1]
    const nextOps = touchUps.slice(0, -1)
    setTouchUps(nextOps)
    setRedoTouchUps(prev => [...prev, undone])
    if (appliedTouchUpCount > nextOps.length) {
      void runAnalysis({
        touchUps: nextOps,
        forceOffline: !isVisionActive || analysis?.engine === 'offline',
        isReanalyze: true,
      })
    }
  }

  function handleRedoTouchUp() {
    if (analyzing || redoTouchUps.length === 0) return
    const restored = redoTouchUps[redoTouchUps.length - 1]
    const nextRedo = redoTouchUps.slice(0, -1)
    const nextOps = [...touchUps, restored]
    setRedoTouchUps(nextRedo)
    setTouchUps(nextOps)
    if (restored.kind === 'fill') {
      void runAnalysis({
        touchUps: nextOps,
        forceOffline: !isVisionActive || analysis?.engine === 'offline',
        isReanalyze: true,
      })
    }
  }

  undoTouchUpRef.current = handleUndoTouchUp
  redoTouchUpRef.current = handleRedoTouchUp

  function handleClearTouchUps() {
    if (analyzing) return
    if (activePolygon.length > 0) {
      setActivePolygon([])
    }
    if (touchUps.length === 0) return
    setTouchUps([])
    setRedoTouchUps([])
    setActiveStroke(null)
    if (appliedTouchUpCount > 0) {
      void runAnalysis({
        touchUps: [],
        forceOffline: !isVisionActive || analysis?.engine === 'offline',
        isReanalyze: true,
      })
    }
  }

  function selectTouchUpTool(next: TouchUpTool) {
    if (next !== 'shape' && activePolygon.length > 0) {
      setActivePolygon([])
    }
    setTouchUpTool(next)
  }

  async function handleGenerate() {
    if (!analysis || analyzing) return
    let activeAnalysis = analysis
    if (pendingTouchUpCount > 0 && prepared) {
      setAnalyzing(true)
      setProgress({ stage: 'Applying touch-ups before generating…', percent: 35 })
      try {
        activeAnalysis = await analyzeMapDraft({
          bitmap: prepared.bitmap,
          visionImageHigh: prepared.visionImageHigh,
          visionImageStandard: prepared.visionImageStandard,
          settings,
          mode: !isVisionActive || analysis.engine === 'offline' ? 'offline' : engineMode,
          detail: detailLevel,
          islandSensitivity,
          touchUps,
          onProgress: (stage, percent) => setProgress({ stage, percent }),
        })
        setAnalysis(activeAnalysis)
        setAppliedTouchUpCount(touchUps.length)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not apply touch-ups before generating.')
        return
      } finally {
        setAnalyzing(false)
        setProgress(null)
      }
    }
    const generated = buildFeaturesFromDraft(activeAnalysis, {
      includeLandmasses,
      includeLakes,
      includeBiomes,
      includePaths,
      includeMountains,
      includeForests,
      includeSettlements,
      includeSuggestedNature,
      includeLabels,
      roughness,
    })
    if (generated.length === 0) {
      setError('Select at least one detected feature group to generate.')
      return
    }
    const widthKm = applyScale ? activeAnalysis.suggestedWidthKm : undefined
    onApply(generated, applyMode, widthKm)
  }

  const visibleStamps = analysis
    ? [
        ...analysis.stamps.filter(s =>
          (s.kind === 'mountains' && includeMountains) ||
          (s.kind === 'forests' && includeForests) ||
          (s.kind === 'settlements' && includeSettlements)
        ),
        ...(includeSuggestedNature
          ? analysis.suggestedStamps.filter(s =>
              (s.kind === 'mountains' && includeMountains) ||
              (s.kind === 'forests' && includeForests)
            )
          : []),
      ]
    : []

  const stampCounts = {
    mountains: visibleStamps.filter(s => s.kind === 'mountains').length,
    forests: visibleStamps.filter(s => s.kind === 'forests').length,
    settlements: visibleStamps.filter(s => s.kind === 'settlements').length,
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={analyzing || activePolygon.length > 0}
      size="4xl"
      title="Draft to Editable Map"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        hidden
        onChange={onFileInputChange}
      />

      {!analysis ? (
        <div className="space-y-4 text-xs">
          <p className="text-sm text-surface-300">
            Import a hand-drawn sketch, scanned notebook draft, or reference map picture. The analyzer inspects it first and builds editable landmasses, biomes, rivers, roads, stamps, and labels inside Fantasy Map Studio.
          </p>

          {/* Drop zone / preview */}
          <div
            onDragOver={event => { event.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              'flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-5 text-center transition-colors',
              dragging
                ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg)/0.5)]'
                : 'border-[hsl(var(--studio-edge))] bg-surface-950/40'
            )}
          >
            {prepared ? (
              <div className="w-full space-y-2.5">
                <div className="mx-auto flex max-h-60 items-center justify-center overflow-hidden rounded-lg border border-[hsl(var(--studio-edge))] bg-[#163f5e]">
                  <img
                    src={prepared.previewUrl}
                    alt="Draft preview"
                    className="max-h-60 w-auto object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-surface-400">
                  <span className="truncate font-medium text-surface-200">
                    {fileName} ({prepared.width} × {prepared.height})
                  </span>
                  <button
                    type="button"
                    className={controlBtn}
                    disabled={analyzing}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Choose different image
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-[hsl(var(--brand-green))]">
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-surface-100">Drop a draft drawing or map picture here</p>
                  <p className="text-[11px] text-surface-400">PNG, JPEG, or WebP up to 40 MB</p>
                </div>
                <button
                  type="button"
                  className={cn(controlBtn, 'px-3 py-1.5')}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Select image file
                </button>
              </>
            )}
          </div>

          {/* Engine Mode, Detail Quality, Island Detection & Optional AI Guidance */}
          <div className={cn('grid gap-3 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/35 p-3.5', isVisionActive && 'sm:grid-cols-2')}>
            <div className="space-y-2.5">
              {aiEnabled && (
                <div className="space-y-1.5">
                  <span className="block font-semibold text-surface-200">Analysis Engine</span>
                  <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Analysis engine">
                    <button
                      type="button"
                      aria-pressed={engineMode === 'auto'}
                      disabled={analyzing}
                      onClick={() => setEngineMode('auto')}
                      className={cn(
                        controlBtn,
                        'justify-start px-2.5',
                        engineMode === 'auto' && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                      )}
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Auto
                    </button>
                    <button
                      type="button"
                      aria-pressed={engineMode === 'offline'}
                      disabled={analyzing}
                      onClick={() => setEngineMode('offline')}
                      className={cn(
                        controlBtn,
                        'justify-start px-2.5',
                        engineMode === 'offline' && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                      )}
                    >
                      <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Offline Only
                    </button>
                  </div>
                  <p className="text-[11px] leading-snug text-surface-400">
                    {engineMode === 'offline'
                      ? 'Built-in Offline Analyzer: traces coastlines, lakes, biomes, rivers, and stamps locally with no AI call.'
                      : detectedEngine.kind === 'offline'
                        ? `Built-in Offline Analyzer active (${detectedEngine.reason})`
                        : `Will use ${detectedEngine.label} with automatic offline fallback.`}
                  </p>
                </div>
              )}

              <div className={cn('space-y-1.5', aiEnabled && 'border-t border-[hsl(var(--studio-edge))] pt-2')}>
                <span className="block font-semibold text-surface-200">Detail Quality</span>
                <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Detail quality">
                  <button
                    type="button"
                    aria-pressed={detailLevel === 'high'}
                    disabled={analyzing}
                    onClick={() => setDetailLevel('high')}
                    className={cn(
                      controlBtn,
                      'justify-start px-2.5',
                      detailLevel === 'high' && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                    )}
                  >
                    High Detail
                  </button>
                  <button
                    type="button"
                    aria-pressed={detailLevel === 'standard'}
                    disabled={analyzing}
                    onClick={() => setDetailLevel('standard')}
                    className={cn(
                      controlBtn,
                      'justify-start px-2.5',
                      detailLevel === 'standard' && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                    )}
                  >
                    Fast Draft
                  </button>
                </div>
                <p className="text-[11px] leading-snug text-surface-400">
                  {detailLevel === 'high'
                    ? isVisionActive
                      ? '960px coastline/ridge tracing + 2-pass Vision AI for maximum accuracy.'
                      : '960px offline coastline, river, and biome contour tracing.'
                    : 'Quick preview trace for rapid layout tests.'}
                </p>
              </div>

              <div className="space-y-1.5 border-t border-[hsl(var(--studio-edge))] pt-2">
                <span className="block font-semibold text-surface-200">Island Detection</span>
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Island detection sensitivity">
                  {ISLAND_SENSITIVITY_PRESETS.map(preset => (
                    <button
                      key={preset.value}
                      type="button"
                      aria-pressed={islandSensitivity === preset.value}
                      disabled={analyzing}
                      onClick={() => setIslandSensitivity(preset.value)}
                      className={cn(
                        controlBtn,
                        'px-2',
                        islandSensitivity === preset.value && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                      )}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] leading-snug text-surface-400">
                  {ISLAND_SENSITIVITY_PRESETS.find(p => p.value === islandSensitivity)?.hint}
                </p>
              </div>
            </div>

            {isVisionActive && (
              <label className="space-y-1.5">
                <span className="block font-semibold text-surface-200">AI Author Hint (optional)</span>
                <textarea
                  rows={5}
                  value={userNote}
                  disabled={analyzing}
                  onChange={event => setUserNote(event.target.value)}
                  placeholder="e.g., Northern continent is icy snow, X marks ruined castles, dashed line is the royal border."
                  className="w-full resize-none rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 placeholder:text-surface-500"
                />
              </label>
            )}
          </div>

          {analyzing && progress && (
            <div className="space-y-1.5 rounded-lg border border-[hsl(var(--brand-green)/0.3)] bg-[hsl(var(--brand-green-bg)/0.25)] px-3 py-2.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-surface-200">
                <span>{progress.stage}</span>
                <span className="tabular-nums text-[hsl(var(--brand-green))]">{progress.percent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-900">
                <div
                  className="h-full rounded-full bg-[hsl(var(--brand-green))] transition-all duration-200"
                  style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-xs text-danger-400">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[hsl(var(--studio-edge))] pt-3">
            {analyzing ? (
              <button
                type="button"
                className={controlBtn}
                onClick={() => {
                  abortRef.current?.abort()
                  setAnalyzing(false)
                }}
              >
                Cancel analysis
              </button>
            ) : (
              <button type="button" className={controlBtn} onClick={onClose}>
                Cancel
              </button>
            )}
            <button
              type="button"
              disabled={!prepared || analyzing}
              onClick={() => void runAnalysis()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[hsl(var(--brand-green))] px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45 dark:text-surface-950"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Analyzing draft…
                </>
              ) : (
                <>
                  <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Analyze Draft
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 text-xs lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          {/* Left: Interactive Inspection, Zoom/Pan & Touch-Up Overlay */}
          <div className="flex flex-col gap-2.5">
            <div
              ref={previewContainerRef}
              onPointerDown={handlePreviewPointerDown}
              onPointerMove={handlePreviewPointerMove}
              onPointerUp={handlePreviewPointerUp}
              onPointerCancel={handlePreviewPointerUp}
              onPointerLeave={() => setHoverPoint(null)}
              onContextMenu={event => {
                if (previewZoom > 1 || touchUpTool === 'shape') event.preventDefault()
              }}
              className={cn(
                'relative aspect-[16/10] w-full select-none overflow-hidden rounded-xl border border-[hsl(var(--studio-edge))] bg-[#1a4969]',
                isPanning
                  ? 'cursor-grabbing'
                  : spaceHeld || (touchUpTool === 'view' && previewZoom > 1)
                    ? 'cursor-grab'
                    : touchUpTool === 'fill_land' || touchUpTool === 'shape'
                      ? 'cursor-crosshair'
                      : (touchUpTool === 'paint_land' || touchUpTool === 'erase_land') && 'cursor-none'
              )}
              style={{ touchAction: 'none' }}
              aria-label="Analyzed draft preview"
            >
              <div
                ref={previewStageRef}
                className="relative h-full w-full"
                style={{
                  transform: `translate(${previewPan.x}px, ${previewPan.y}px) scale(${previewZoom})`,
                  transformOrigin: '0 0',
                }}
              >
                {prepared && (
                  <img
                    src={prepared.previewUrl}
                    alt="Imported draft"
                    draggable={false}
                    className="pointer-events-none h-full w-full object-fill transition-opacity"
                    style={{ opacity: draftOpacity / 100 }}
                  />
                )}
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox="0 0 1000 500"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {includeLandmasses && analysis.landmasses.map(lm => (
                    <polygon
                      key={lm.id}
                      points={lm.points.map(p => `${p.x * 1000},${p.y * 500}`).join(' ')}
                      fill="#7fb069"
                      fillOpacity="0.28"
                      stroke="#d9f99d"
                      strokeWidth={2.4 * invZoom}
                      strokeLinejoin="round"
                    />
                  ))}
                  {includeLakes && analysis.lakes.map(lake => (
                    <polygon
                      key={lake.id}
                      points={lake.points.map(p => `${p.x * 1000},${p.y * 500}`).join(' ')}
                      fill="#225b80"
                      fillOpacity="0.65"
                      stroke="#7ad1df"
                      strokeWidth={2 * invZoom}
                    />
                  ))}
                  {includeBiomes && analysis.biomeZones.map(zone => (
                    <circle
                      key={zone.id}
                      cx={zone.center.x * 1000}
                      cy={zone.center.y * 500}
                      r={zone.radius * 1000}
                      fill="#fde68a"
                      fillOpacity="0.16"
                      stroke="#fde68a"
                      strokeWidth={1.5 * invZoom}
                      strokeDasharray={`${5 * invZoom} ${4 * invZoom}`}
                    />
                  ))}
                  {includePaths && analysis.paths.map(path => (
                    <polyline
                      key={path.id}
                      points={path.points.map(p => `${p.x * 1000},${p.y * 500}`).join(' ')}
                      fill="none"
                      stroke={path.kind === 'River' ? '#38bdf8' : path.kind === 'Border' ? '#f87171' : '#e7c27d'}
                      strokeWidth={(path.kind === 'River' ? 3.5 : 2.5) * invZoom}
                      strokeDasharray={path.kind === 'Border' ? `${8 * invZoom} ${5 * invZoom}` : undefined}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                  {visibleStamps.map(stamp => (
                    <g key={stamp.id} transform={`translate(${stamp.point.x * 1000}, ${stamp.point.y * 500})`}>
                      <circle
                        r={(stamp.kind === 'settlements' ? 7 : 5.5) * Math.max(0.45, invZoom)}
                        fill={stamp.kind === 'mountains' ? '#fbbf24' : stamp.kind === 'forests' ? '#4ade80' : '#f472b6'}
                        stroke="#1f1b16"
                        strokeWidth={1.5 * invZoom}
                      />
                    </g>
                  ))}
                  {includeLabels && analysis.labels.map(label => (
                    <text
                      key={label.id}
                      x={label.point.x * 1000}
                      y={label.point.y * 500}
                      textAnchor="middle"
                      fontSize={14 * Math.max(0.5, invZoom)}
                      fontWeight="600"
                      fill="#fef3c7"
                      stroke="#1f1b16"
                      strokeWidth={3 * invZoom}
                      paintOrder="stroke"
                    >
                      {label.text}
                    </text>
                  ))}

                  {/* Pending (not yet retraced) user brush strokes & closed shape-fill polygons */}
                  {[...touchUps.slice(appliedTouchUpCount), ...(activeStroke ? [activeStroke] : [])].map((op, idx) => {
                    const color = op.mode === 'land' ? '#4ade80' : '#38bdf8'
                    if (op.kind === 'polygon' && op.points.length >= 3) {
                      return (
                        <polygon
                          key={`pending-poly-${idx}`}
                          points={op.points.map(p => `${p.x * 1000},${p.y * 500}`).join(' ')}
                          fill={color}
                          fillOpacity="0.42"
                          stroke={color}
                          strokeWidth={2.2 * invZoom}
                          strokeLinejoin="round"
                        />
                      )
                    }
                    if (op.kind !== 'brush' || op.points.length === 0) return null
                    const widthSvg = op.radius * 2 * 1000
                    if (op.points.length === 1) {
                      return (
                        <ellipse
                          key={`pending-${idx}`}
                          cx={op.points[0].x * 1000}
                          cy={op.points[0].y * 500}
                          rx={op.radius * 1000}
                          ry={op.radius * 500 * 1.6}
                          fill={color}
                          fillOpacity="0.45"
                          stroke={color}
                          strokeWidth={2 * invZoom}
                        />
                      )
                    }
                    return (
                      <polyline
                        key={`pending-${idx}`}
                        points={op.points.map(p => `${p.x * 1000},${p.y * 500}`).join(' ')}
                        fill="none"
                        stroke={color}
                        strokeOpacity="0.52"
                        strokeWidth={widthSvg}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )
                  })}

                  {/* Active in-progress connected-dot polygon (dots -> lines -> snap-close to shape fill) */}
                  {touchUpTool === 'shape' && activePolygon.length > 0 && (() => {
                    const polyColor = shapeMode === 'land' ? '#4ade80' : '#38bdf8'
                    const snappingClose = isHoveringFirstPolygonDot(hoverPoint)
                    const previewPts = hoverPoint && !snappingClose
                      ? [...activePolygon, hoverPoint]
                      : activePolygon
                    return (
                      <g>
                        {previewPts.length >= 3 && (
                          <polygon
                            points={previewPts.map(p => `${p.x * 1000},${p.y * 500}`).join(' ')}
                            fill={polyColor}
                            fillOpacity={snappingClose ? 0.34 : 0.16}
                            stroke="none"
                          />
                        )}
                        <polyline
                          points={previewPts.map(p => `${p.x * 1000},${p.y * 500}`).join(' ')}
                          fill="none"
                          stroke={polyColor}
                          strokeWidth={2.4 * invZoom}
                          strokeDasharray={snappingClose ? undefined : `${6 * invZoom} ${4 * invZoom}`}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {snappingClose && (
                          <line
                            x1={activePolygon[activePolygon.length - 1].x * 1000}
                            y1={activePolygon[activePolygon.length - 1].y * 500}
                            x2={activePolygon[0].x * 1000}
                            y2={activePolygon[0].y * 500}
                            stroke={polyColor}
                            strokeWidth={2.8 * invZoom}
                          />
                        )}
                        {activePolygon.map((pt, i) => {
                          const isFirst = i === 0
                          const dotRx = (isFirst && snappingClose ? 8.5 : isFirst ? 6.5 : 4.8) * invZoom
                          const dotRy = dotRx * 0.8
                          return (
                            <g key={`dot-${i}`}>
                              {isFirst && activePolygon.length >= 3 && (
                                <ellipse
                                  cx={pt.x * 1000}
                                  cy={pt.y * 500}
                                  rx={12 * invZoom}
                                  ry={12 * 0.8 * invZoom}
                                  fill={snappingClose ? polyColor : 'none'}
                                  fillOpacity={snappingClose ? 0.25 : 0}
                                  stroke={polyColor}
                                  strokeWidth={1.8 * invZoom}
                                  strokeDasharray={`${3 * invZoom} ${2.5 * invZoom}`}
                                />
                              )}
                              <ellipse
                                cx={pt.x * 1000}
                                cy={pt.y * 500}
                                rx={dotRx}
                                ry={dotRy}
                                fill={isFirst ? '#ffffff' : polyColor}
                                stroke="#111827"
                                strokeWidth={1.8 * invZoom}
                              />
                            </g>
                          )
                        })}
                      </g>
                    )
                  })()}

                  {/* Live Fill hover silhouette preview ("see before you click") */}
                  {touchUpTool === 'fill_land' && fillPreview && fillPreview.polygon.length >= 3 && !analyzing && !isPanning && !spaceHeld && (
                    <polygon
                      points={fillPreview.polygon.map(p => `${p.x * 1000},${p.y * 500}`).join(' ')}
                      fill={
                        fillPreview.isSpill
                          ? '#f59e0b'
                          : fillMode === 'land'
                            ? '#4ade80'
                            : '#38bdf8'
                      }
                      fillOpacity={fillPreview.isSpill ? 0.28 : 0.42}
                      stroke={
                        fillPreview.isSpill
                          ? '#fbbf24'
                          : fillMode === 'land'
                            ? '#bef264'
                            : '#7dd3fc'
                      }
                      strokeWidth={2.4 * invZoom}
                      strokeDasharray={`${5 * invZoom} ${3 * invZoom}`}
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Live brush cursor indicator */}
                  {hoverPoint && !analyzing && !isPanning && !spaceHeld && (touchUpTool === 'paint_land' || touchUpTool === 'erase_land') && (
                    <ellipse
                      cx={hoverPoint.x * 1000}
                      cy={hoverPoint.y * 500}
                      rx={touchUpRadius * 1000}
                      ry={touchUpRadius * 500 * 1.6}
                      fill={touchUpTool === 'paint_land' ? 'rgba(74,222,128,0.22)' : 'rgba(56,189,248,0.22)'}
                      stroke={touchUpTool === 'paint_land' ? '#86efac' : '#7dd3fc'}
                      strokeWidth={2 * invZoom}
                      strokeDasharray={`${4 * invZoom} ${3 * invZoom}`}
                    />
                  )}
                </svg>
              </div>

              {/* Ocean-spill hover guard badge for Fill */}
              {touchUpTool === 'fill_land' && fillPreview?.isSpill && !analyzing && (
                <div className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-full border border-amber-400/70 bg-amber-950/90 px-3 py-1 text-[11px] font-medium text-amber-200 shadow-md backdrop-blur-sm">
                  Spilling into ocean — move inside the island or lower Tolerance
                </div>
              )}

              {/* Floating Zoom Pill (wheel-zoom & pan companion) */}
              <div
                onPointerDown={e => e.stopPropagation()}
                className="absolute bottom-2 right-2 flex items-center gap-0.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.92)] p-0.5 text-[11px] shadow-md backdrop-blur-sm"
                role="group"
                aria-label="Preview zoom controls"
              >
                <button
                  type="button"
                  disabled={previewZoom <= MIN_PREVIEW_ZOOM}
                  onClick={() => zoomAtPoint({ factor: 1 / 1.35 })}
                  className="rounded p-1 text-surface-200 transition-colors hover:bg-surface-850 disabled:opacity-35"
                  title="Zoom out"
                  aria-label="Zoom out"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="min-w-[38px] text-center text-[10px] font-semibold tabular-nums text-surface-200">
                  {Math.round(previewZoom * 100)}%
                </span>
                <button
                  type="button"
                  disabled={previewZoom >= MAX_PREVIEW_ZOOM}
                  onClick={() => zoomAtPoint({ factor: 1.35 })}
                  className="rounded p-1 text-surface-200 transition-colors hover:bg-surface-850 disabled:opacity-35"
                  title="Zoom in"
                  aria-label="Zoom in"
                >
                  <Plus className="h-3 w-3" />
                </button>
                {previewZoom > 1 && (
                  <button
                    type="button"
                    onClick={resetPreviewView}
                    className="ml-0.5 inline-flex items-center gap-0.5 rounded border-l border-[hsl(var(--studio-edge))] pl-1.5 pr-1 py-0.5 text-[10px] font-medium text-surface-300 transition-colors hover:text-surface-100"
                    title="Reset zoom to 100%"
                  >
                    <Maximize2 className="h-2.5 w-2.5" />
                    Fit
                  </button>
                )}
              </div>

              {analyzing && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25 backdrop-blur-[1px]">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.95)] px-3 py-1.5 text-xs font-medium text-surface-100 shadow-md">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[hsl(var(--brand-green))]" />
                    <span>{progress?.stage || 'Retracing draft…'}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Mask Touch-Up Toolbar */}
            <div className="space-y-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/35 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Mask touch-up tools">
                  <button
                    type="button"
                    aria-pressed={touchUpTool === 'view'}
                    disabled={analyzing}
                    onClick={() => selectTouchUpTool('view')}
                    className={cn(
                      controlBtn,
                      'px-2 py-1 text-[11px]',
                      touchUpTool === 'view' && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                    )}
                    title="Inspect or drag to pan when zoomed in"
                  >
                    <MousePointer2 className="h-3.5 w-3.5" aria-hidden="true" />
                    View
                  </button>
                  <button
                    type="button"
                    aria-pressed={touchUpTool === 'shape'}
                    disabled={analyzing}
                    onClick={() => selectTouchUpTool('shape')}
                    className={cn(
                      controlBtn,
                      'px-2 py-1 text-[11px]',
                      touchUpTool === 'shape' &&
                        (shapeMode === 'land'
                          ? '!border-emerald-500 bg-emerald-500/15 !text-emerald-600 dark:!text-emerald-300'
                          : '!border-sky-500 bg-sky-500/15 !text-sky-600 dark:!text-sky-300')
                    )}
                    title="Connect dots around a gap or island, then click the first dot to close & fill the shape"
                  >
                    <Pentagon className="h-3.5 w-3.5" aria-hidden="true" />
                    Shape Fill
                  </button>
                  <button
                    type="button"
                    aria-pressed={touchUpTool === 'paint_land'}
                    disabled={analyzing}
                    onClick={() => selectTouchUpTool('paint_land')}
                    className={cn(
                      controlBtn,
                      'px-2 py-1 text-[11px]',
                      touchUpTool === 'paint_land' && '!border-emerald-500 bg-emerald-500/15 !text-emerald-600 dark:!text-emerald-300'
                    )}
                    title="Brush over missed land or islands to include them"
                  >
                    <Paintbrush className="h-3.5 w-3.5" aria-hidden="true" />
                    Paint
                  </button>
                  <button
                    type="button"
                    aria-pressed={touchUpTool === 'fill_land'}
                    disabled={analyzing}
                    onClick={() => selectTouchUpTool('fill_land')}
                    className={cn(
                      controlBtn,
                      'px-2 py-1 text-[11px]',
                      touchUpTool === 'fill_land' &&
                        (fillMode === 'land'
                          ? '!border-emerald-500 bg-emerald-500/15 !text-emerald-600 dark:!text-emerald-300'
                          : '!border-sky-500 bg-sky-500/15 !text-sky-600 dark:!text-sky-300')
                    )}
                    title="Hover to preview exact island shape, then click to fill & retrace"
                  >
                    <PaintBucket className="h-3.5 w-3.5" aria-hidden="true" />
                    Fill
                  </button>
                  <button
                    type="button"
                    aria-pressed={touchUpTool === 'erase_land'}
                    disabled={analyzing}
                    onClick={() => selectTouchUpTool('erase_land')}
                    className={cn(
                      controlBtn,
                      'px-2 py-1 text-[11px]',
                      touchUpTool === 'erase_land' && '!border-sky-500 bg-sky-500/15 !text-sky-600 dark:!text-sky-300'
                    )}
                    title="Brush over false detections like compass roses, legends, or borders to remove them"
                  >
                    <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                    Erase
                  </button>

                  {touchUpTool === 'shape' && (
                    <div className="ml-1 inline-flex items-center gap-0.5 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-0.5">
                      <button
                        type="button"
                        aria-pressed={shapeMode === 'land'}
                        onClick={() => setShapeMode('land')}
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors',
                          shapeMode === 'land'
                            ? 'bg-emerald-600 text-white'
                            : 'text-surface-400 hover:text-surface-100'
                        )}
                        title="Shape fills as Land"
                      >
                        + Land
                      </button>
                      <button
                        type="button"
                        aria-pressed={shapeMode === 'water'}
                        onClick={() => setShapeMode('water')}
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors',
                          shapeMode === 'water'
                            ? 'bg-sky-600 text-white'
                            : 'text-surface-400 hover:text-surface-100'
                        )}
                        title="Shape erases to Water"
                      >
                        − Erase
                      </button>
                    </div>
                  )}

                  {touchUpTool === 'fill_land' && (
                    <div className="ml-1 inline-flex items-center gap-0.5 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-0.5">
                      <button
                        type="button"
                        aria-pressed={fillMode === 'land'}
                        onClick={() => setFillMode('land')}
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors',
                          fillMode === 'land'
                            ? 'bg-emerald-600 text-white'
                            : 'text-surface-400 hover:text-surface-100'
                        )}
                        title="Fill adds Land"
                      >
                        + Land
                      </button>
                      <button
                        type="button"
                        aria-pressed={fillMode === 'water'}
                        onClick={() => setFillMode('water')}
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors',
                          fillMode === 'water'
                            ? 'bg-sky-600 text-white'
                            : 'text-surface-400 hover:text-surface-100'
                        )}
                        title="Fill erases to Water"
                      >
                        − Erase
                      </button>
                    </div>
                  )}

                  {(touchUpTool === 'paint_land' || touchUpTool === 'erase_land') && (
                    <div className="ml-1 inline-flex items-center gap-0.5 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-0.5">
                      {TOUCHUP_BRUSH_SIZES.map(sz => (
                        <button
                          key={sz.label}
                          type="button"
                          aria-pressed={touchUpRadius === sz.radius}
                          onClick={() => setTouchUpRadius(sz.radius)}
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors',
                            touchUpRadius === sz.radius
                              ? 'bg-[hsl(var(--brand-green))] text-white dark:text-surface-950'
                              : 'text-surface-400 hover:text-surface-100'
                          )}
                          title={`Brush size ${sz.label}`}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {activePolygon.length >= 3 && (
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={closeActivePolygon}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
                      title="Connect last dot to first dot and fill shape (Enter)"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Close Shape
                    </button>
                  )}
                  {(touchUps.length > 0 || activePolygon.length > 0) && (
                    <>
                      <button
                        type="button"
                        disabled={analyzing}
                        onClick={handleUndoTouchUp}
                        className={cn(controlBtn, 'px-2 py-1 text-[11px]')}
                        title={activePolygon.length > 0 ? 'Remove last dot (Ctrl+Z / Backspace)' : 'Undo last touch-up (Ctrl+Z)'}
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Undo
                      </button>
                      <button
                        type="button"
                        disabled={analyzing}
                        onClick={handleClearTouchUps}
                        className={cn(controlBtn, 'px-2 py-1 text-[11px]')}
                        title="Clear all touch-ups"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        Clear
                      </button>
                    </>
                  )}
                  {pendingTouchUpCount > 0 && (
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() =>
                        void runAnalysis({
                          forceOffline: !isVisionActive || analysis.engine === 'offline',
                          isReanalyze: true,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md bg-[hsl(var(--brand-green))] px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45 dark:text-surface-950"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      Retrace ({pendingTouchUpCount})
                    </button>
                  )}
                </div>
              </div>

              {touchUpTool === 'fill_land' && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[hsl(var(--studio-edge)/0.6)] pt-1.5">
                  <label className="flex flex-1 min-w-[160px] items-center gap-2">
                    <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-surface-300">
                      Tolerance
                    </span>
                    <input
                      type="range"
                      min="10"
                      max="65"
                      step="1"
                      value={fillTolerance}
                      onChange={event => setFillTolerance(Number(event.target.value))}
                      className="w-full accent-[hsl(var(--brand-green))]"
                    />
                    <output className="w-6 text-right text-[11px] font-semibold tabular-nums text-surface-200">
                      {fillTolerance}
                    </output>
                  </label>
                  <div className="inline-flex items-center gap-1">
                    {FILL_TOLERANCE_PRESETS.map(preset => (
                      <button
                        key={preset.label}
                        type="button"
                        aria-pressed={fillTolerance === preset.value}
                        onClick={() => setFillTolerance(preset.value)}
                        className={cn(
                          'rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                          fillTolerance === preset.value
                            ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                            : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-400 hover:text-surface-100'
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] leading-snug text-surface-400">
                {touchUpTool === 'shape'
                  ? activePolygon.length === 0
                    ? `Click along the edge to place connected dots (${shapeMode === 'land' ? 'fills as Land' : 'erases to Water'}). Scroll to zoom · Space+drag to pan.`
                    : activePolygon.length < 3
                      ? `${activePolygon.length} dot${activePolygon.length === 1 ? '' : 's'} placed — place at least ${3 - activePolygon.length} more, then click the first dot to close & fill.`
                      : `${activePolygon.length} dots placed — click the first white dot (or double-click / press Enter) to connect & fill the shape. Backspace removes a dot · Esc cancels.`
                  : touchUpTool === 'paint_land'
                    ? 'Paint directly over missed areas (scroll to zoom · Space+drag to pan), then click Retrace.'
                    : touchUpTool === 'fill_land'
                      ? fillPreview?.isSpill
                        ? 'Preview is spilling into ocean — move cursor further inside the island or lower Tolerance.'
                        : fillPreview
                          ? `Previewing region (${fillMode === 'land' ? '+ Land' : '− Erase'}) — click to apply & retrace, or adjust Tolerance.`
                          : 'Hover over any missed island or region to preview its exact shape before clicking. Adjust Tolerance if needed.'
                      : touchUpTool === 'erase_land'
                        ? 'Brush over unwanted areas like compass roses or borders (scroll to zoom · Space+drag to pan), then click Retrace.'
                        : touchUps.length > 0
                          ? `${touchUps.length} touch-up${touchUps.length === 1 ? '' : 's'} active${pendingTouchUpCount > 0 ? ` (${pendingTouchUpCount} pending — click Retrace)` : ' and traced into the overlay'}. Scroll to zoom · drag to pan.`
                          : 'Scroll on the preview to zoom in (up to 800%), drag to pan, or use Shape Fill / Paint / Fill / Erase to refine coastlines.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/35 px-3 py-2">
              <label className="flex flex-1 items-center gap-2">
                <span className="shrink-0 text-[11px] text-surface-300">Draft underlay</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={draftOpacity}
                  onChange={event => setDraftOpacity(Number(event.target.value))}
                  className="w-full accent-[hsl(var(--brand-green))]"
                />
                <output className="w-8 text-right text-[11px] tabular-nums text-surface-300">{draftOpacity}%</output>
              </label>
              <div className="flex items-center gap-2 text-[10px] text-surface-400">
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#d9f99d]" />Land</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#38bdf8]" />Rivers</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#fbbf24]" />Mountains</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#4ade80]" />Forests</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#f472b6]" />Towns</span>
              </div>
            </div>
          </div>

          {/* Right: Summary, Layer Toggles & Generate */}
          <div className="flex flex-col justify-between gap-3">
            <div className="space-y-3 overflow-y-auto pr-0.5 max-h-[60vh]">
              <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/40 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(var(--brand-green)/0.4)] bg-[hsl(var(--brand-green-bg))] px-2 py-0.5 text-[10px] font-semibold text-[hsl(var(--brand-green))]">
                    {analysis.engineLabel}
                  </span>
                  <button
                    type="button"
                    className="text-[11px] text-surface-400 underline hover:text-surface-100"
                    onClick={() => setAnalysis(null)}
                  >
                    Change image
                  </button>
                </div>
                <p className="leading-relaxed text-surface-200">{analysis.summary}</p>
                {analysis.fallbackNotice && (
                  <p className="rounded border border-warning-500/35 bg-warning-500/10 px-2 py-1.5 text-[11px] text-warning-300">
                    {analysis.fallbackNotice}
                  </p>
                )}
              </div>

              {/* Layer Group Checkboxes */}
              <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/40 p-3 space-y-2">
                <span className="block font-semibold text-surface-200">Layers to generate</span>
                <div className="grid gap-1.5">
                  <label className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={includeLandmasses} onChange={e => setIncludeLandmasses(e.target.checked)} className="accent-[hsl(var(--brand-green))]" />
                      Landmasses & islands
                    </span>
                    <span className="tabular-nums text-surface-400">{analysis.landmasses.length}</span>
                  </label>
                  {analysis.lakes.length > 0 && (
                    <label className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <input type="checkbox" checked={includeLakes} onChange={e => setIncludeLakes(e.target.checked)} className="accent-[hsl(var(--brand-green))]" />
                        Inland lakes & seas
                      </span>
                      <span className="tabular-nums text-surface-400">{analysis.lakes.length}</span>
                    </label>
                  )}
                  <label className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={includeBiomes} onChange={e => setIncludeBiomes(e.target.checked)} className="accent-[hsl(var(--brand-green))]" />
                      Blended biome regions
                    </span>
                    <span className="tabular-nums text-surface-400">{analysis.biomeZones.length}</span>
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={includePaths} onChange={e => setIncludePaths(e.target.checked)} className="accent-[hsl(var(--brand-green))]" />
                      Rivers, roads & borders
                    </span>
                    <span className="tabular-nums text-surface-400">{analysis.paths.length}</span>
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={includeMountains} onChange={e => setIncludeMountains(e.target.checked)} className="accent-[hsl(var(--brand-green))]" />
                      <span className="h-2 w-2 rounded-full bg-[#fbbf24]" aria-hidden="true" />
                      Mountain stamps
                    </span>
                    <span className="tabular-nums text-surface-400">{stampCounts.mountains}</span>
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={includeForests} onChange={e => setIncludeForests(e.target.checked)} className="accent-[hsl(var(--brand-green))]" />
                      <span className="h-2 w-2 rounded-full bg-[#4ade80]" aria-hidden="true" />
                      Forest stamps
                    </span>
                    <span className="tabular-nums text-surface-400">{stampCounts.forests}</span>
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={includeSettlements} onChange={e => setIncludeSettlements(e.target.checked)} className="accent-[hsl(var(--brand-green))]" />
                      <span className="h-2 w-2 rounded-full bg-[#f472b6]" aria-hidden="true" />
                      Settlement stamps
                    </span>
                    <span className="tabular-nums text-surface-400">{stampCounts.settlements}</span>
                  </label>
                  {analysis.suggestedStamps.length > 0 && (
                    <label className="flex items-start justify-between gap-2 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.6)] p-2">
                      <span className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={includeSuggestedNature}
                          onChange={e => setIncludeSuggestedNature(e.target.checked)}
                          className="mt-0.5 accent-[hsl(var(--brand-green))]"
                        />
                        <span>
                          <span className="block font-medium text-surface-200">Auto-place natural mountains & forests</span>
                          <span className="block text-[10px] text-surface-400">Adds mountain ridges & woodlands along continent interiors</span>
                        </span>
                      </span>
                      <span className="tabular-nums text-surface-400">+{analysis.suggestedStamps.length}</span>
                    </label>
                  )}
                  <label className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={includeLabels} onChange={e => setIncludeLabels(e.target.checked)} className="accent-[hsl(var(--brand-green))]" />
                      Map text labels
                    </span>
                    <span className="tabular-nums text-surface-400">{analysis.labels.length}</span>
                  </label>
                  {analysis.suggestedWidthKm && (
                    <label className="flex items-center justify-between border-t border-[hsl(var(--studio-edge))] pt-1.5">
                      <span className="flex items-center gap-2">
                        <input type="checkbox" checked={applyScale} onChange={e => setApplyScale(e.target.checked)} className="accent-[hsl(var(--brand-green))]" />
                        Set world scale ({analysis.suggestedScaleLabel})
                      </span>
                    </label>
                  )}
                </div>
              </div>

              {/* Island Detection, Coastline Roughness & Replace/Append */}
              <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/40 p-3 space-y-2.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-surface-200">Island Detection</span>
                    <span className="text-[10px] text-surface-400">
                      {ISLAND_SENSITIVITY_PRESETS.find(p => p.value === islandSensitivity)?.hint}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1" role="group" aria-label="Island detection sensitivity">
                    {ISLAND_SENSITIVITY_PRESETS.map(preset => (
                      <button
                        key={preset.value}
                        type="button"
                        disabled={analyzing}
                        aria-pressed={islandSensitivity === preset.value}
                        onClick={() => {
                          setIslandSensitivity(preset.value)
                          if (analysis.engine === 'offline') {
                            void runAnalysis({ islandSensitivity: preset.value, isReanalyze: true })
                          }
                        }}
                        className={cn(
                          'rounded border py-1 text-[10px] font-medium transition-colors disabled:opacity-45',
                          islandSensitivity === preset.value
                            ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                            : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-400 hover:bg-surface-850 hover:text-surface-100'
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[hsl(var(--studio-edge))] pt-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-surface-200">Coastline Roughness</span>
                    <output className="tabular-nums text-surface-300">{roughness}</output>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {ROUGHNESS_PRESETS.map(preset => (
                      <button
                        key={preset.label}
                        type="button"
                        aria-pressed={roughness === preset.value}
                        onClick={() => setRoughness(preset.value)}
                        className={cn(
                          'rounded border py-1 text-[10px] font-medium transition-colors',
                          roughness === preset.value
                            ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                            : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-400 hover:bg-surface-850 hover:text-surface-100'
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {hasExistingLayers && (
                  <div className="grid grid-cols-2 gap-1.5 border-t border-[hsl(var(--studio-edge))] pt-2">
                    <button
                      type="button"
                      aria-pressed={applyMode === 'replace'}
                      onClick={() => setApplyMode('replace')}
                      className={cn(
                        controlBtn,
                        applyMode === 'replace' && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                      )}
                    >
                      Replace layers
                    </button>
                    <button
                      type="button"
                      aria-pressed={applyMode === 'append'}
                      onClick={() => setApplyMode('append')}
                      className={cn(
                        controlBtn,
                        applyMode === 'append' && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                      )}
                    >
                      Add to existing
                    </button>
                  </div>
                )}
              </div>

              {/* Correction / Re-analyze */}
              <div className="space-y-2">
                {isVisionActive ? (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={userNote}
                      disabled={analyzing}
                      onChange={event => setUserNote(event.target.value)}
                      placeholder="AI correction hint (optional), then Re-analyze…"
                      className="min-w-0 flex-1 rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 placeholder:text-surface-500"
                    />
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => void runAnalysis({ isReanalyze: true })}
                      className={controlBtn}
                    >
                      {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                      {analyzing ? 'Re-analyzing…' : 'Re-analyze'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/35 px-2.5 py-2">
                    <p className="text-[11px] leading-snug text-surface-400">
                      {pendingTouchUpCount > 0
                        ? `${pendingTouchUpCount} painted touch-up${pendingTouchUpCount === 1 ? '' : 's'} ready — click Retrace to apply.`
                        : 'Use Paint Land, Fill Land, or Erase on the preview to fix missed landmasses or remove compass roses.'}
                    </p>
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => void runAnalysis({ isReanalyze: true })}
                      className={cn(
                        pendingTouchUpCount > 0
                          ? 'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-[hsl(var(--brand-green))] px-2.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45 dark:text-surface-950'
                          : cn(controlBtn, 'shrink-0')
                      )}
                    >
                      {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                      {analyzing ? 'Retracing…' : pendingTouchUpCount > 0 ? `Retrace (${pendingTouchUpCount})` : 'Re-analyze'}
                    </button>
                  </div>
                )}
                {analyzing && progress && (
                  <div className="space-y-1 rounded-md border border-[hsl(var(--brand-green)/0.3)] bg-[hsl(var(--brand-green-bg)/0.2)] px-2.5 py-1.5">
                    <div className="flex items-center justify-between text-[10px] text-surface-200">
                      <span className="truncate">{progress.stage}</span>
                      <span className="tabular-nums text-[hsl(var(--brand-green))]">{progress.percent}%</span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-surface-900">
                      <div
                        className="h-full rounded-full bg-[hsl(var(--brand-green))] transition-all duration-200"
                        style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
                      />
                    </div>
                  </div>
                )}
                {!analyzing && reanalyzeNotice && (
                  <p className="rounded-md border border-[hsl(var(--brand-green)/0.3)] bg-[hsl(var(--brand-green-bg)/0.22)] px-2.5 py-1.5 text-[11px] text-surface-200">
                    {reanalyzeNotice}
                  </p>
                )}
              </div>
            </div>

            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-xs text-danger-400">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[hsl(var(--studio-edge))] pt-3">
              <button type="button" className={controlBtn} disabled={analyzing} onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                disabled={analyzing}
                onClick={() => void handleGenerate()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[hsl(var(--brand-green))] px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45 dark:text-surface-950"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Generate Editable Map
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
