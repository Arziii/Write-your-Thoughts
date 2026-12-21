import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ComponentProps, PointerEvent, ReactNode } from 'react'
import { Download, Loader2, Pencil, Wand2 } from 'lucide-react'
import { Button } from '../../ui/primitives'
import { cn } from '../../../utils'
import { exportMapToPng } from './mapExporter'
import MapCanvas from './MapCanvas'
import type { MapPoint as Point, MapViewportBounds, MapZoomTier } from './MapCanvas'
import MapDraftImportModal from './MapDraftImportModal'
import { getSeamlessTerrain } from './seamlessTerrain'
import type { TerrainTile } from './seamlessTerrain'
import { defaultTerrain, defaultWater, terrainTextures, waterTextures } from './terrainAssets'
import { getCachedProceduralBiomeTile, resolveTerrainName, terrainSurfaceKey } from './terrainSurface'
import { acquireTerrainPrepWorker, requestBiomeTileAsync, requestTerrainSurfaceAsync } from './terrainPrepClient'
import TerrainBlendLayer from './TerrainBlendLayer'
import { HybridTerrainEngine } from './hybridTerrainEngine'
import { coastDisplacementReach, coastDisplacementScale, coastTurbulenceFrequency, defaultTerrainBlend, terrainBrushPath as brushPath } from './terrainBlend'
import type { TerrainBrush as BrushStyle, TerrainShape as Shape, TerrainTextures } from './terrainBlend'
import { MapStamp, stampBlendVisuals, stampWidthFraction } from './MapStamp'
import type { StampSurface } from './MapStamp'
import { getPaperGrainTileUrl, rasterizeBaseSvgToBlobUrl } from './stampSpriteCache'
import { isSettlementStamp, stampAssets, stampCategories, stampsById, worldStampCategories } from './mapStampAssets'
import AtlasPathLayer from './AtlasPathLayer'
import PathPointEditor from './PathPointEditor'
import { atlasHeight, atlasWidth, clamp, isAtlasPath, nearestOnPath, pathDefaults, pathSettings,
  riverChannelPath, simplifyPath, spline, terrainFromName, toMap, toWorld } from './atlasPaths'
import type { AtlasPathSettings, AtlasPathTool, AtlasTerrain, WorldPoint } from './atlasPaths'
import MapTopBar from './MapTopBar'
import MapToolRail from './MapToolRail'
import { buildStarterFeatures, type MapStarterPresetId } from './mapStarterPresets'
import MapInspector from './MapInspector'
import MapElementContextMenu from './MapElementContextMenu'
import { computeScaleBar, disposeMapScale, formatDistance, loadMapScale, measurePathKm, measureSegmentKm, saveMapScale } from './mapScale'
import type { MapScaleConfig } from './mapScale'
import { createMapSaveQueue, registerMapSaveFlusher, type MapSaveQueue, type MapSaveStatus } from './mapSaveQueue'

const tools = ['Land', 'River', 'Border', 'Route', 'Mountain', 'Forest', 'Town', 'Label', 'Stamp'] as const
type Tool = typeof tools[number]
type Erasure = { id: string; points: Point[]; diameter: number }
type Feature = {
  id: string
  tool: Tool
  points: Point[]
  name: string
  size: number
  angle: number
  flipX?: boolean
  hidden?: boolean
  brush?: BrushStyle
  erasures?: Erasure[]
  stampId?: string
  opacity?: number
  blend?: number
  addedOrder?: number
  stampOrder?: 'auto' | 'front' | 'back'
  path?: Partial<AtlasPathSettings>
}
export type MapFeature = Feature
const brushTools = ['Land brush', 'Water brush', 'Edge brush', 'Shape brush', 'Eraser brush'] as const
type BrushTool = typeof brushTools[number]
const isBrush = (tool: string): tool is BrushTool => brushTools.some(brush => brush === tool)

function surfaceSettings(brush?: BrushStyle) {
  return brush?.generated && brush.terrain
    ? { terrain: brush.terrain, scale: brush.textureScale ?? 100, rotation: brush.rotation ?? 0 }
    : null
}
const historyLimit = 40
const brushPointLimit = 1500
const mapWidth = atlasWidth
const mapHeight = atlasHeight
const xAt = (point: Point) => point.x * mapWidth
const yAt = (point: Point) => point.y * mapHeight
const coordinatesFor = (points: Point[]) => points.map(point => `${xAt(point)},${yAt(point)}`).join(' ')
const distance = (a: Point, b: Point) => Math.hypot(xAt(a) - xAt(b), yAt(a) - yAt(b))
const isPath = (tool: string): tool is 'Land' | AtlasPathTool => (tools as readonly string[]).slice(0, 4).includes(tool)
const ink = '#4c402d'

function normalizeStampAngle(deg: number) {
  const n = ((Math.round(deg) + 180) % 360 + 360) % 360 - 180
  return n === -180 ? 180 : n === 0 ? 0 : n
}

function stepStampScale(scale: number, direction: -1 | 1) {
  const step = scale <= 0.25 && (direction < 0 || scale < 0.25)
    ? 0.02
    : scale <= 1 && (direction < 0 || scale < 1)
      ? 0.05
      : 0.15
  return Number(Math.max(0.05, Math.min(4, scale + direction * step)).toFixed(2))
}

function isSettlement(feature: Feature) {
  return feature.tool === 'Town' || (!!feature.stampId && isSettlementStamp(stampsById.get(feature.stampId)))
}

function stampEntrance(feature: Feature) {
  const origin = toWorld(feature.points[0])
  const asset = feature.stampId && stampsById.get(feature.stampId)
  const radius = asset
    ? stampWidthFraction(asset, feature.size) * mapWidth * asset.height / asset.width / 2
    : 18 * feature.size
  const radians = feature.angle * Math.PI / 180
  return { point: { x: clamp(origin.x - Math.sin(radians) * radius, 0, mapWidth),
    y: clamp(origin.y + Math.cos(radians) * radius, 0, mapHeight) }, radius }
}

const storageKey = (mapId: string) => `wyt-parchment-map-${mapId}`

function parseFeatureArray(raw: string | null): Feature[] | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Feature[]) : null
  } catch {
    return null
  }
}

export async function loadParchmentFeatures(mapId: string): Promise<Feature[] | null> {
  if (window.api.isMock) {
    try {
      return parseFeatureArray(localStorage.getItem(storageKey(mapId)))
    } catch {
      return null
    }
  }
  const diskRaw = await window.api.maps.loadFeatures(mapId)
  if (diskRaw !== null) {
    const parsed = parseFeatureArray(diskRaw)
    if (parsed !== null) {
      try { localStorage.removeItem(storageKey(mapId)) } catch {}
      return parsed
    }
    return null
  }

  let legacyRaw: string | null = null
  try {
    legacyRaw = localStorage.getItem(storageKey(mapId))
  } catch {
    return null
  }
  const parsed = parseFeatureArray(legacyRaw)
  if (parsed === null || legacyRaw === null) return null

  await window.api.maps.saveFeatures({ mapId, payload: legacyRaw })
  try { localStorage.removeItem(storageKey(mapId)) } catch {}
  return parsed
}

export async function initializeParchmentMap(
  mapId: string,
  starter: boolean | MapStarterPresetId = false,
  labelOverrides?: Record<string, string>
): Promise<void> {
  const features = buildStarterFeatures(starter).map((feature) =>
    labelOverrides && labelOverrides[feature.id]
      ? { ...feature, name: labelOverrides[feature.id] }
      : feature
  )
  const payload = JSON.stringify(features)
  if (window.api.isMock) {
    localStorage.setItem(storageKey(mapId), payload)
    return
  }
  await window.api.maps.saveFeatures({ mapId, payload })
  try { localStorage.removeItem(storageKey(mapId)) } catch {}
}

export function disposeParchmentMap(mapId: string) {
  try { localStorage.removeItem(storageKey(mapId)) } catch {}
  disposeMapScale(mapId)
}

function Stamp({ tool }: { tool: Tool }) {
  if (tool === 'Mountain') return <path d="M-27 12 -8-17 2-5 12-24 30 12Z M-15-6 -8-17 -1-7 M4-9 12-24 21-8 14-12 10-8" fill="#b8a586" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
  if (tool === 'Forest') return <path d="M-25 13 -17 0 -21 0 -12-16 -3 0 -7 0 0 13Z M-3 13 6-2 1-2 12-23 23-2 18-2 27 13Z" fill="#71805b" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
  if (tool === 'Town') return <path d="M-16 11V-4L-8-13 0-4V11 M0 11V-10L8-18 16-10V11Z M-5 11V4H4V11" fill="#c29662" stroke={ink} strokeWidth="2" />
  return null
}

function useStableArray<T>(items: T[]): T[] {
  const ref = useRef<T[]>(items)
  if (ref.current.length !== items.length || items.some((item, i) => item !== ref.current[i])) {
    ref.current = items
  }
  return ref.current
}

function ZoomTierReporter({ tier, onChange }: { tier: MapZoomTier; onChange: (next: MapZoomTier) => void }) {
  useEffect(() => {
    onChange(tier)
  }, [tier, onChange])
  return null
}

function BrushShape({ feature, color, filters, opacity = 1, fastPreview = false }: {
  feature: Feature
  color: string
  filters: string
  opacity?: number
  fastPreview?: boolean
}) {
  const { points, brush } = feature
  if (!brush) return null

  const filterId = `${filters}-${feature.id}`
  const displacement = coastDisplacementScale(brush.roughness)
  const reach = coastDisplacementReach(brush.roughness)
  const padding = (brush.shape ? 0 : brush.diameter / 2) + reach
  const xs = points.map(xAt)
  const ys = points.map(yAt)
  const filterLeft = Math.max(-32, Math.min(...xs) - padding)
  const filterTop = Math.max(-32, Math.min(...ys) - padding)
  const filterRight = Math.min(mapWidth + 32, Math.max(...xs) + padding)
  const filterBottom = Math.min(mapHeight + 32, Math.max(...ys) + padding)
  const width = Math.max(1, Math.max(...xs) - Math.min(...xs))
  const height = Math.max(1, Math.max(...ys) - Math.min(...ys))
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  let geometry
  if (brush.shape === 'Fill') geometry = <rect width={mapWidth} height={mapHeight} fill={color} />
  else if (brush.shape === 'Rectangle') geometry = <rect x={x} y={y} width={width} height={height} fill={color} />
  else if (brush.shape === 'Ellipse') geometry = <ellipse cx={x + width / 2} cy={y + height / 2} rx={width / 2} ry={height / 2} fill={color} />
  else if (brush.shape === 'Diamond') geometry = <polygon points={`${x + width / 2},${y} ${x + width},${y + height / 2} ${x + width / 2},${y + height} ${x},${y + height / 2}`} fill={color} />
  else if (brush.shape === 'Polygon') geometry = <polygon points={coordinatesFor(points)} fill={color} />
  else if (points.length === 1) geometry = <circle cx={xs[0]} cy={ys[0]} r={brush.diameter / 2} fill={color} />
  else geometry = <path d={brushPath(points, brush.smooth)} stroke={color} strokeWidth={brush.diameter} fill="none"
    strokeLinecap="round" strokeLinejoin={brush.smooth ? 'round' : 'bevel'} />

  const rough = !fastPreview && brush.roughness > 0 && brush.shape !== 'Fill'
  return (
    <g opacity={opacity} filter={rough ? `url(#${filterId})` : undefined}>
      {rough && <defs>
        <filter id={filterId} filterUnits="userSpaceOnUse" x={filterLeft} y={filterTop}
          width={Math.max(1, filterRight - filterLeft)} height={Math.max(1, filterBottom - filterTop)}>
          <feTurbulence type="fractalNoise" baseFrequency={coastTurbulenceFrequency(brush.roughness)} numOctaves="4" seed="6" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale={displacement}
            xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>}
      {geometry}
    </g>
  )
}

function strokeContains(points: Point[], diameter: number, point: Point) {
  return points.some((start, index) => {
    const end = points[index + 1]
    if (!end) return distance(point, start) <= diameter / 2
    const dx = xAt(end) - xAt(start)
    const dy = yAt(end) - yAt(start)
    const projection = ((xAt(point) - xAt(start)) * dx + (yAt(point) - yAt(start)) * dy) / (dx * dx + dy * dy)
    const t = Math.max(0, Math.min(1, projection || 0))
    return distance(point, { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t }) <= diameter / 2
  })
}

function touchesPoint(feature: Feature, point: Point) {
  const { points, brush } = feature
  if (feature.erasures?.some(eraser => strokeContains(eraser.points, eraser.diameter, point))) return false
  if (brush?.shape === 'Fill') return true
  if (brush?.shape && brush.shape !== 'Polygon' && points.length === 2) {
    const [first, last] = points
    const x = Math.abs(2 * (point.x - (first.x + last.x) / 2) / (last.x - first.x))
    const y = Math.abs(2 * (point.y - (first.y + last.y) / 2) / (last.y - first.y))
    if (brush.shape === 'Ellipse') return x * x + y * y <= 1
    if (brush.shape === 'Diamond') return x + y <= 1
    return x <= 1 && y <= 1
  }
  if (brush && brush.shape !== 'Polygon') return strokeContains(points, brush.diameter, point)
  return points.reduce((inside, a, index) => {
    const b = points[(index + 1) % points.length]
    const crosses = (a.y > point.y) !== (b.y > point.y) &&
      point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x
    return crosses ? !inside : inside
  }, false)
}

function nearCoast(point: Point, diameter: number, terrain: Feature[]) {
  const probes = Array.from({ length: 8 }, (_, index) => {
    const angle = index * Math.PI / 4
    return { x: point.x + Math.cos(angle) * diameter / (2 * mapWidth), y: point.y + Math.sin(angle) * diameter / (2 * mapHeight) }
  })
  const surfaces = [point, ...probes].map(probe =>
    terrain.find(feature => touchesPoint(feature, probe))
  )
  return surfaces.some(feature => feature && !feature.brush?.subtract) &&
    surfaces.some(feature => !feature || feature.brush?.subtract)
}

type CanvasOptions = Pick<ComponentProps<typeof MapCanvas>, 'overlay' | 'brush' | 'placementPreview' | 'viewportOverlay'> & {
  onEditPoint?: (point: Point) => void
  onCanvasClick?: (point: Point) => void
  onCanvasContextMenu?: (point: Point, screen: { x: number; y: number }, targetFeatureId?: string) => void
  hideImage: boolean
  hidePins: boolean
}

export default function ParchmentMapTools({ mapId, hasImage, focused, mapName, initialFeatures, onExit, onEdit, beforeDrawing, viewerControls, children }: {
  mapId: string
  hasImage: boolean
  focused: boolean
  mapName: string
  initialFeatures?: Feature[] | null
  onExit: () => void
  onEdit: () => void
  beforeDrawing: () => void
  viewerControls?: ReactNode
  children: (options: CanvasOptions) => ReactNode
}) {
  const [features, setFeatures] = useState<Feature[] | null>(() => {
    if (initialFeatures !== undefined) return initialFeatures
    try {
      return parseFeatureArray(localStorage.getItem(storageKey(mapId)))
    } catch { return null }
  })
  const [tool, setTool] = useState<Tool | BrushTool | 'Ruler' | 'Marquee' | ''>('')
  const [mapScale, setMapScale] = useState<MapScaleConfig>(() => loadMapScale(mapId))
  const [measurePoints, setMeasurePoints] = useState<Point[]>([])
  const [marqueeDraft, setMarqueeDraft] = useState<{ start: Point; current: Point } | null>(null)
  const marqueeDraftRef = useRef<{ start: Point; current: Point } | null>(null)
  const marqueeFrameRef = useRef<number | null>(null)
  const [marqueeIds, setMarqueeIds] = useState<string[]>([])
  const [marqueeDragOffset, setMarqueeDragOffset] = useState<{ dx: number; dy: number } | null>(null)
  const marqueeGroupDragStopRef = useRef<(() => void) | null>(null)
  const shiftHeldRef = useRef(false)
  const [brushSize, setBrushSize] = useState(100)
  const [forestDensity, setForestDensity] = useState(50)
  const [forestVariation, setForestVariation] = useState(40)
  const [scatterSize, setScatterSize] = useState(42)
  const [stampMode, setStampMode] = useState<'single' | 'scatter'>('single')
  const [scatterIds, setScatterIds] = useState<string[]>([])
  const [worldPack, setWorldPack] = useState<string>('all')
  const [roughness, setRoughness] = useState(8)
  const [smooth, setSmooth] = useState(true)
  const [opacity, setOpacity] = useState(100)
  const [terrainName, setTerrainName] = useState(defaultTerrain)
  const [waterName, setWaterName] = useState(defaultWater)
  const [textureScale, setTextureScale] = useState(100)
  const [smartTextureScale, setSmartTextureScale] = useState(100)
  const [smartTerrain, setSmartTerrain] = useState(true)
  const [terrainBlend, setTerrainBlend] = useState(defaultTerrainBlend)
  const [rotation, setRotation] = useState(0)
  const [generateTerrain, setGenerateTerrain] = useState(true)
  const [shape, setShape] = useState<Exclude<Shape, 'Fill' | 'Polygon'>>('Ellipse')
  const [subtract, setSubtract] = useState(false)
  const [biomeLock, setBiomeLock] = useState(false)
  const [inspectorTab, setInspectorTab] = useState<'tool' | 'layers'>('layers')
  const [brushHint, setBrushHint] = useState('')
  const [points, setPoints] = useState<Point[]>([])
  const [pathMode, setPathMode] = useState<'points' | 'freehand'>('points')
  const [pathStyles, setPathStyles] = useState(() => ({
    River: pathDefaults('River'), Route: pathDefaults('Route'), Border: pathDefaults('Border'),
  }))
  const [insertingPoint, setInsertingPoint] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [moving, setMoving] = useState(false)
  const [stampId, setStampId] = useState('')
  const [stampScale, setStampScale] = useState(1)
  const [stampAngle, setStampAngle] = useState(0)
  const [stampFlipX, setStampFlipX] = useState(false)
  const [stampOpacity, setStampOpacity] = useState(100)
  const [stampBlend, setStampBlend] = useState(60)
  const [stampOrder, setStampOrder] = useState<NonNullable<Feature['stampOrder']>>('auto')
  const [vertex, setVertex] = useState<number | null>(null)
  const [editingPathPoints, setEditingPathPoints] = useState<Point[] | null>(null)
  const [appendingPath, setAppendingPath] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ featureId: string; x: number; y: number } | null>(null)
  const [error, setError] = useState('')
  const [saveStatus, setSaveStatus] = useState<MapSaveStatus>('saved')
  const [hideImage, setHideImage] = useState(false)
  const [hidePins, setHidePins] = useState(false)
  const [layersOpen, setLayersOpen] = useState(true)
  const [draftImportOpen, setDraftImportOpen] = useState(false)
  const [exportingPng, setExportingPng] = useState(false)
  const mapWorkspaceRef = useRef<HTMLDivElement>(null)
  const [past, setPast] = useState<Feature[][]>([])
  const [future, setFuture] = useState<Feature[][]>([])
  const [draft, setDraft] = useState<Feature | null>(null)
  const [seamlessTiles, setSeamlessTiles] = useState<TerrainTextures>({})
  const [surfaces, setSurfaces] = useState<TerrainTextures>({})
  const surfaceCache = useRef(new Map<string, TerrainTile>())
  const stroke = useRef<Feature | null>(null)
  const draftFrame = useRef<number | null>(null)
  const pathStroke = useRef<Point[] | null>(null)
  const exitButton = useRef<HTMLButtonElement>(null)
  const enterButton = useRef<HTMLButtonElement>(null)
  const editorWasOpen = useRef(false)
  const saveQueueRef = useRef<MapSaveQueue | null>(null)
  const saveQueueMapIdRef = useRef<string | null>(null)
  const pendingPersistRef = useRef<Feature[] | null>(null)
  const persistTimerRef = useRef<number | null>(null)
  const baseSvgRef = useRef<SVGSVGElement | null>(null)
  const terrainEngineRef = useRef<HybridTerrainEngine | null>(null)
  const terrainEngineMapIdRef = useRef<string | null>(null)
  const [, setTerrainEngineTick] = useState(0)
  if (!terrainEngineRef.current || terrainEngineMapIdRef.current !== mapId) {
    terrainEngineRef.current?.dispose()
    terrainEngineMapIdRef.current = mapId
    terrainEngineRef.current = new HybridTerrainEngine()
  }
  const terrainEngine = terrainEngineRef.current

  useEffect(() => {
    if (!terrainEngineRef.current || terrainEngineMapIdRef.current !== mapId) {
      terrainEngineMapIdRef.current = mapId
      terrainEngineRef.current = new HybridTerrainEngine()
      setTerrainEngineTick(tick => tick + 1)
    }
    const engine = terrainEngineRef.current
    const win = window as unknown as {
      __wytMapPerf?: {
        getDiagnostics: () => ReturnType<HybridTerrainEngine['getDiagnostics']>
        waitForIdle: () => Promise<void>
        forceBackend: (mode: 'auto' | 'gpu' | 'cpu') => void
        simulateContextLoss: () => unknown
        compareGpuVsCpu: () => ReturnType<HybridTerrainEngine['compareGpuVsCpu']>
      }
    }
    const api = {
      getDiagnostics: () => engine.getDiagnostics(),
      waitForIdle: () => engine.waitForIdle(),
      forceBackend: (mode: 'auto' | 'gpu' | 'cpu') => engine.forceBackend(mode),
      simulateContextLoss: () => engine.simulateContextLoss(),
      compareGpuVsCpu: () => engine.compareGpuVsCpu(),
    }
    win.__wytMapPerf = api
    return () => {
      if (win.__wytMapPerf === api) delete win.__wytMapPerf
      engine.dispose()
      if (terrainEngineRef.current === engine) terrainEngineRef.current = null
    }
  }, [mapId])

  const [baseRaster, setBaseRaster] = useState<{
    version: number
    lowUrl: string | null
    highUrl: string | null
  }>({ version: -1, lowUrl: null, highUrl: null })
  const baseRasterUrlsRef = useRef<{ lowUrl: string | null; highUrl: string | null }>({ lowUrl: null, highUrl: null })
  const [requestedZoomTier, setRequestedZoomTier] = useState<MapZoomTier>('low')
  const elementId = useId()
  const mask = `${elementId}-coast`
  const texture = `${elementId}-grain`
  const filters = `${elementId}-brush`
  const feather = `${elementId}-biome-blend`
  const paperGrainTileUrl = useMemo(() => getPaperGrainTileUrl(), [])
  const selected = features?.find(feature => feature.id === selectedId)
  const atlasTool = isAtlasPath(tool) ? tool : null
  const atlasStyle = atlasTool ? pathStyles[atlasTool] : undefined
  const freehand = atlasTool !== null && pathMode === 'freehand'
  const stampCategory = tool === 'Mountain'
    ? 'mountains'
    : tool === 'Forest'
      ? 'forests'
      : tool === 'Town'
        ? 'settlements'
        : tool === 'Stamp'
          ? 'world'
          : null
  const activeStampCategory = stampCategory === 'world'
    ? { id: 'world', label: 'World Stamps' }
    : stampCategories.find(category => category.id === stampCategory)
  const isScattering = Boolean(stampCategory) && stampMode === 'scatter'
  const isPainting = isBrush(tool) || isScattering
  const isErasing = tool === 'Eraser brush'
  const paintsWater = isErasing || tool === 'Water brush' || (((tool === 'Land brush' && !biomeLock) || tool === 'Shape brush' || tool === 'Edge brush') && subtract)
  const isSmartBrush = tool === 'Land brush' && !paintsWater && smartTerrain
  const recentTextures = useMemo(
    () => [...new Set((features ?? []).flatMap(feature => feature.brush?.terrain ? [resolveTerrainName(feature.brush.terrain)] : []).reverse())].slice(0, 5),
    [features]
  )
  const hasTerrain = features !== null
  const textureKeys = useMemo(
    () => JSON.stringify([...new Set([resolveTerrainName(terrainName), waterName, ...(features ?? []).flatMap(feature => [
      ...(!feature.hidden && feature.brush?.terrain ? [resolveTerrainName(feature.brush.terrain)] : []),
      ...(!feature.hidden && feature.brush?.water ? [feature.brush.water] : []),
    ])])].filter(Boolean).sort()),
    [terrainName, waterName, features]
  )
  const surfaceKeys = useMemo(
    () => JSON.stringify([...new Set((features ?? []).flatMap(feature => {
      const settings = surfaceSettings(feature.brush)
      return settings && !feature.hidden ? [terrainSurfaceKey(settings)] : []
    }))].sort()),
    [features]
  )

  useEffect(() => acquireTerrainPrepWorker(), [])

  useEffect(() => {
    const controller = new AbortController()
    const cache = surfaceCache.current
    const keys = JSON.parse(surfaceKeys) as string[]
    // Keep active fields and a few recent ones so undo/redo can reuse them.
    for (const key of cache.keys()) {
      if (cache.size <= keys.length + 6) break
      if (!keys.includes(key)) cache.delete(key)
    }
    setSurfaces(Object.fromEntries(cache))
    async function generate() {
      const pending = keys.filter(key => !cache.has(key))
      await Promise.all(pending.map(async (key) => {
        if (controller.signal.aborted) return
        const [terrain, scale, rotation] = JSON.parse(key) as [string, number, number]
        const image = await requestTerrainSurfaceAsync({ terrain, scale, rotation }, controller.signal)
        if (controller.signal.aborted || !image) return
        cache.set(key, image)
        setSurfaces(current => current[key] === image ? current : { ...current, [key]: image })
      }))
    }
    void generate().catch(error => {
      if (!controller.signal.aborted) {
        console.error('Could not generate terrain relief', error)
        setError('Could not generate relief. The terrain texture will be used instead.')
      }
    })
    return () => controller.abort()
  }, [surfaceKeys])

  useEffect(() => {
    if (!hasTerrain) return
    const controller = new AbortController()
    const needed = new Set<string>(JSON.parse(textureKeys))
    const biomeUpdates: TerrainTextures = {}
    for (const { name } of terrainTextures) {
      if (!needed.has(name)) continue
      const cached = getCachedProceduralBiomeTile(name)
      if (cached) {
        biomeUpdates[name] = cached
        continue
      }
      void requestBiomeTileAsync(name, controller.signal).then(tile => {
        if (!controller.signal.aborted && tile) {
          setSeamlessTiles(current => current[name] === tile ? current : { ...current, [name]: tile })
        }
      }).catch(error => {
        if (!controller.signal.aborted) console.error('Could not prepare biome texture:', name, error)
      })
    }
    if (Object.keys(biomeUpdates).length) {
      setSeamlessTiles(current => {
        const changed = Object.entries(biomeUpdates).some(([name, tile]) => current[name] !== tile)
        return changed ? { ...current, ...biomeUpdates } : current
      })
    }
    for (const { name, url } of waterTextures) {
      if (!needed.has(name)) continue
      getSeamlessTerrain(url).then(tile => {
        if (!controller.signal.aborted) {
          setSeamlessTiles(current => current[name] === tile ? current : { ...current, [name]: tile })
        }
      }).catch(error => console.error('Could not prepare water texture:', name, error))
    }
    return () => controller.abort()
  }, [hasTerrain, textureKeys])

  useEffect(() => {
    if (initialFeatures !== undefined) return
    let cancelled = false
    void loadParchmentFeatures(mapId).then(loaded => {
      if (!cancelled) setFeatures(loaded)
    }).catch(() => {
      if (!cancelled) setError('Could not load saved map layers on this device.')
    })
    return () => { cancelled = true }
  }, [mapId, initialFeatures])

  if (!saveQueueRef.current || saveQueueMapIdRef.current !== mapId) {
    saveQueueMapIdRef.current = mapId
    saveQueueRef.current = createMapSaveQueue(async (payload) => {
      if (window.api.isMock) return
      await window.api.maps.saveFeatures({ mapId, payload })
    }, status => {
      if (saveQueueMapIdRef.current !== mapId) return
      // An older write cannot acknowledge a newer edit still in the debounce window.
      setSaveStatus(status === 'saved' && pendingPersistRef.current !== null ? 'saving' : status)
    })
  }

  function commitDebouncedPersist(): boolean {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current)
      persistTimerRef.current = null
    }
    const pending = pendingPersistRef.current
    if (!pending) return true
    let payload: string
    try {
      payload = JSON.stringify(pending)
    } catch {
      setSaveStatus('unsaved')
      setError('Could not save the map layers on this device.')
      return false
    }
    if (window.api.isMock) {
      try {
        localStorage.setItem(storageKey(mapId), payload)
        pendingPersistRef.current = null
        setSaveStatus('saved')
        return true
      } catch {
        setSaveStatus('unsaved')
        setError('Could not save the map layers on this device.')
        return false
      }
    }
    saveQueueRef.current?.enqueue(payload)
    pendingPersistRef.current = null
    return true
  }

  async function flushPendingSave(): Promise<boolean> {
    const queue = saveQueueRef.current
    do {
      if (!commitDebouncedPersist()) return false
      if (!window.api.isMock && queue) {
        if (queue.hasPending()) setSaveStatus('saving')
        if (!await queue.flush()) {
          setSaveStatus('unsaved')
          setError('Could not save the map layers on this device. Unsaved strokes were retained for retry.')
          return false
        }
      }
      // Include edits staged while the previous disk write was in flight.
    } while (pendingPersistRef.current !== null || queue?.hasPending())
    setSaveStatus('saved')
    setError('')
    return true
  }

  useEffect(() => {
    const queue = saveQueueRef.current
    const unregister = registerMapSaveFlusher(mapId, () => flushPendingSave())
    const flushOnLeave = () => {
      commitDebouncedPersist()
      if (!queue || !queue.hasPending() || window.api.isMock) return
      void queue.flush()
    }
    window.addEventListener('beforeunload', flushOnLeave)
    return () => {
      unregister()
      window.removeEventListener('beforeunload', flushOnLeave)
      if (draftFrame.current !== null) cancelAnimationFrame(draftFrame.current)
      if (marqueeFrameRef.current !== null) cancelAnimationFrame(marqueeFrameRef.current)
      marqueeGroupDragStopRef.current?.()
      flushOnLeave()
    }
  }, [mapId])

  function persist(next: Feature[]) {
    setFeatures(next)
    setSaveStatus('saving')
    setError('')
    pendingPersistRef.current = next
    if (persistTimerRef.current !== null) window.clearTimeout(persistTimerRef.current)
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null
      if (commitDebouncedPersist() && !window.api.isMock) {
        void flushPendingSave()
      }
    }, 350)
    return true
  }

  function save(next: Feature[]) {
    // Older maps have only a draw order. Keep it as their initial ordering.
    const previous = (features ?? []).map((feature, index) =>
      feature.addedOrder === undefined ? { ...feature, addedOrder: index } : feature
    )
    const orderById = new Map(previous.map(feature => [feature.id, feature.addedOrder!]))
    let latestOrder = previous.reduce((latest, feature) => Math.max(latest, feature.addedOrder!), -1)
    const ordered = next.map(feature => {
      const addedOrder = orderById.get(feature.id) ?? ++latestOrder
      return feature.addedOrder === addedOrder ? feature : { ...feature, addedOrder }
    })
    if (!persist(ordered)) return false
    setPast(current => [...current, previous].slice(-historyLimit))
    setFuture([])
    return true
  }

  function undo() {
    const previous = past[past.length - 1]
    if (!previous || !features || !persist(previous)) return
    setPast(past.slice(0, -1))
    setFuture([features, ...future])
  }

  function redo() {
    const next = future[0]
    if (!next || !features || !persist(next)) return
    setPast([...past, features])
    setFuture(future.slice(1))
  }

  function cancelStroke() {
    if (draftFrame.current !== null) {
      cancelAnimationFrame(draftFrame.current)
      draftFrame.current = null
    }
    stroke.current = null
    setDraft(null)
  }

  function nextNumberedName(base: string) {
    const clean = base.trim()
    const existing = features ?? []
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const matcher = new RegExp(`^${escaped}(?: (\\d+))?$`)
    let maxNum = 0
    for (const item of existing) {
      const m = item.name.match(matcher)
      if (m) maxNum = Math.max(maxNum, m[1] ? Number(m[1]) : 1)
    }
    return `${clean} ${maxNum + 1}`
  }

  function updateMapScale(patch: Partial<MapScaleConfig>) {
    setMapScale(current => {
      const next = { ...current, ...patch }
      saveMapScale(mapId, next)
      return next
    })
  }

  useEffect(() => {
    setMapScale(loadMapScale(mapId))
    setMeasurePoints([])
    setMarqueeIds([])
    setMarqueeDraft(null)
    marqueeDraftRef.current = null
    setMarqueeDragOffset(null)
    setEditingPathPoints(null)
    setAppendingPath(false)
  }, [mapId])

  function chooseTool(next: typeof tool) {
    beforeDrawing()
    cancelStroke()
    cancelMarquee()
    setContextMenu(null)
    setTool(next)
    if (next !== 'Ruler') setMeasurePoints([])
    if (next !== 'Marquee') setMarqueeIds([])
    setStampId('')
    setStampMode('single')
    setScatterIds([])
    setBrushHint('')
    if (next) {
      setInspectorTab('tool')
      setLayersOpen(true)
    }
    if (next === 'Edge brush') setBrushSize(60)
    setPoints([])
    pathStroke.current = null
    setInsertingPoint(false)
    setMoving(false)
    setVertex(null)
    setEditingPathPoints(null)
    setAppendingPath(false)
  }

  function selectLayer(id: string) {
    chooseTool('')
    setSelectedId(id)
    setEditingPathPoints(null)
    setAppendingPath(false)
    if (id) {
      setInspectorTab('layers')
      setLayersOpen(true)
    }
  }

  function saveStamp(assetId: string, point: Point, original?: Feature) {
    const asset = stampsById.get(assetId)
    if (!features || !asset) return
    const id = crypto.randomUUID()
    const stamp: Feature = original
      ? { ...original, id, points: [point], hidden: false }
      : { id, tool: 'Stamp', stampId: assetId, name: asset.label, points: [point],
          size: stampScale, angle: stampAngle, ...(stampFlipX ? { flipX: true } : {}), opacity: stampOpacity / 100, blend: stampBlend / 100, stampOrder }
    const next = !original && stampOrder === 'back' ? [stamp, ...features] : [...features, stamp]
    if (save(next)) setSelectedId(id)
  }

  function rotateStamp(id: string, angle: number) {
    if (!features) return
    const nextAngle = normalizeStampAngle(angle)
    save(features.map(feature => feature.id === id ? { ...feature, angle: nextAngle } : feature))
  }

  function resizeStamp(id: string, nextSize: number) {
    if (!features) return
    const clamped = Math.max(0.05, Math.min(4, Math.round(nextSize * 100) / 100))
    save(features.map(feature => feature.id === id ? { ...feature, size: clamped } : feature))
  }

  function reorderFeature(id: string, direction: NonNullable<Feature['stampOrder']>) {
    const target = features?.find(feature => feature.id === id)
    if (!features || target?.tool !== 'Stamp') return
    if (direction === 'auto') {
      save(features.map(feature => feature.id === id ? { ...feature, stampOrder: 'auto' } : feature))
      return
    }
    const remaining = features.filter(feature => feature.id !== id)
    const stamp = { ...target, stampOrder: direction }
    save(direction === 'front' ? [...remaining, stamp] : [stamp, ...remaining])
  }

  function reorderStamp(direction: NonNullable<Feature['stampOrder']>) {
    if (selected) reorderFeature(selected.id, direction)
  }

  function selectStamp(id: string) {
    selectLayer(id)
    setLayersOpen(true)
  }

  function moveStamp(id: string, point: Point) {
    if (!features) return
    save(features.map(feature => feature.id === id ? { ...feature, points: [point] } : feature))
  }

  function deleteLayer(id: string) {
    if (!features || stroke.current) return
    setContextMenu(current => current?.featureId === id ? null : current)
    if (save(features.filter(feature => feature.id !== id)) && selectedId === id) {
      selectLayer('')
    }
  }

  function deleteLayers(ids: string[]) {
    if (!features || stroke.current || !ids.length) return
    const idSet = new Set(ids)
    setContextMenu(current => current && idSet.has(current.featureId) ? null : current)
    if (save(features.filter(feature => !idSet.has(feature.id))) && idSet.has(selectedId)) {
      selectLayer('')
    }
  }

  function setLayersVisibility(ids: string[], visible: boolean) {
    if (!features || !ids.length) return
    const idSet = new Set(ids)
    save(features.map(feature => idSet.has(feature.id) ? { ...feature, hidden: !visible } : feature))
  }

  async function handleExportPng() {
    if (exportingPng) return
    setExportingPng(true)
    try {
      // Allow live full-resolution base SVG + TerrainBlendLayer canvas to mount and finish GPU/CPU render before snapshotting
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      await terrainEngine.waitForIdle()
      await exportMapToPng({
        containerEl: mapWorkspaceRef.current,
        mapName,
        shown,
        hasImage,
        hideImage: focused && hideImage,
        mapScale,
        surfaceAt,
        isSettlement,
      })
    } catch (err) {
      console.error('Failed to export map PNG:', err)
      setError('Could not export the map PNG.')
    } finally {
      setExportingPng(false)
    }
  }

  async function exit() {
    if (!await flushPendingSave()) return
    setContextMenu(null)
    chooseTool('')
    onExit()
  }

  useEffect(() => {
    if (focused) {
      exitButton.current?.focus()
      editorWasOpen.current = true
    } else {
      setContextMenu(null)
      if (editorWasOpen.current) enterButton.current?.focus()
    }
  }, [focused])

  useEffect(() => {
    if (!focused) return
    const onShiftDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Shift') shiftHeldRef.current = true
    }
    const onShiftUp = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Shift') shiftHeldRef.current = false
    }
    const onBlur = () => { shiftHeldRef.current = false }
    window.addEventListener('keydown', onShiftDown)
    window.addEventListener('keyup', onShiftUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onShiftDown)
      window.removeEventListener('keyup', onShiftUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [focused])

  useEffect(() => {
    if (!focused) return
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if (draftImportOpen) return
      const target = event.target
      if (event.defaultPrevented || (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable]'))) return
      if (event.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null)
        } else if (marqueeDraftRef.current) {
          cancelMarquee()
        } else if (marqueeIds.length > 0) {
          setMarqueeIds([])
        } else if (tool === 'Ruler' && measurePoints.length > 0) {
          setMeasurePoints([])
        } else if (appendingPath) {
          setAppendingPath(false)
        } else if (tool || moving || stampId) {
          chooseTool('')
          setInspectorTab('layers')
        } else if (selected && isAtlasPath(selected.tool)) {
          setSelectedId('')
          setVertex(null)
          setEditingPathPoints(null)
        } else exit()
      } else if ((event.key === 'Backspace' || event.key === 'Delete') && marqueeIds.length > 0) {
        event.preventDefault()
        deleteMarqueeSelection()
      } else if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'd' && marqueeIds.length > 0) {
        event.preventDefault()
        duplicateMarqueeSelection()
      } else if (event.key === 'Backspace' && tool === 'Ruler' && measurePoints.length > 0) {
        event.preventDefault()
        setMeasurePoints(current => current.slice(0, -1))
      } else if ((event.key === 'Backspace' || event.key === 'Delete') && selected && !tool && !moving) {
        if (isAtlasPath(selected.tool)) {
          const minPts = selected.tool === 'Border' && (pathSettings(selected).closed || pathSettings(selected).fill) ? 3 : 2
          if (appendingPath && selected.points.length > minPts) {
            event.preventDefault()
            update({ points: selected.points.slice(0, -1) })
          } else if (!appendingPath && vertex !== null && selected.points.length > minPts) {
            event.preventDefault()
            deletePathVertex(vertex)
          }
        } else if (selected.tool === 'Stamp' || selected.tool === 'Label' || ['Mountain', 'Forest', 'Town'].includes(selected.tool)) {
          event.preventDefault()
          deleteLayer(selected.id)
        }
      } else if ((event.ctrlKey || event.metaKey) && !event.altKey && ['z', 'y'].includes(event.key.toLowerCase())) {
        event.preventDefault()
        if (stroke.current || pathStroke.current) return
        if (event.shiftKey || event.key.toLowerCase() === 'y') redo()
        else undo()
      } else if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        const key = event.key.toLowerCase()
        if (key === 'v') { chooseTool(''); setInspectorTab('layers') }
        else if (key === 'm') chooseTool('Marquee')
        else if (key === 'r') chooseTool('Ruler')
        else if (key === 'b') chooseTool('Land brush')
        else if (key === 'w') chooseTool('Water brush')
        else if (key === 'e') chooseTool('Eraser brush')
        else if (key === 't') chooseTool('Label')
        else if (key === 'x' && (tool === 'Land brush' || tool === 'Shape brush' || tool === 'Edge brush')) {
          event.preventDefault()
          if (tool === 'Land brush' && biomeLock) {
            setBiomeLock(false)
            setSubtract(true)
          } else {
            setSubtract(current => !current)
          }
        }
        else if (key === '[' || key === ']') {
          const delta = key === '[' ? -20 : 20
          const direction = key === '[' ? -1 : 1
          if (isPainting) {
            event.preventDefault()
            setBrushSize(size => Math.max(20, Math.min(640, size + delta)))
          } else if (stampCategory) {
            event.preventDefault()
            setStampScale(scale => stepStampScale(scale, direction))
          } else if (!tool && selected?.tool === 'Stamp') {
            event.preventDefault()
            update({ size: stepStampScale(selected.size, direction) })
          }
        } else if (key === ',' || key === '.' || key === '<' || key === '>') {
          const step = event.shiftKey ? 45 : 15
          const delta = (key === ',' || key === '<') ? -step : step
          if (stampCategory && stampId) {
            event.preventDefault()
            setStampAngle(current => normalizeStampAngle(current + delta))
          } else if (!tool && selected?.tool === 'Stamp') {
            event.preventDefault()
            update({ angle: normalizeStampAngle(selected.angle + delta) })
          }
        } else if (key === 'f') {
          if (stampCategory && stampId) {
            event.preventDefault()
            setStampFlipX(current => !current)
          } else if (!tool && selected?.tool === 'Stamp') {
            event.preventDefault()
            update({ flipX: !selected.flipX })
          }
        } else if (key === '0') {
          if (stampCategory && stampId) {
            event.preventDefault()
            setStampAngle(0)
          } else if (!tool && selected?.tool === 'Stamp') {
            event.preventDefault()
            update({ angle: 0 })
          }
        }
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  })

  function update(patch: Partial<Feature>) {
    if (selected && features) save(features.map(feature => feature.id === selected.id ? { ...feature, ...patch } : feature))
  }

  function snapEndpoint(type: AtlasPathTool, input: Point, settings: AtlasPathSettings, excludeId?: string): Point {
    if (type === 'Border') return input
    const world = toWorld(input)
    let nearest: { distance: number; point: WorldPoint } | undefined
    for (const feature of shown) {
      if (feature.id === excludeId || !feature.points.length) continue
      if (type === 'Route' && isSettlement(feature)) {
        const { point, radius } = stampEntrance(feature)
        const offset = Math.hypot(world.x - point.x, world.y - point.y)
        if (offset < Math.max(24, radius + 10) && (!nearest || offset < nearest.distance)) nearest = { point, distance: offset }
      } else if (feature.tool === type) {
        const other = pathSettings(feature)
        const tolerance = Math.max(12, Math.min(32, (settings.width + other.width) * .52))
        const candidate = nearestOnPath(world, spline(feature.points))
        if (candidate && candidate.distance < tolerance && (!nearest || candidate.distance < nearest.distance)) nearest = candidate
      }
    }
    return nearest ? toMap(nearest.point) : input
  }

  function addFeature(type: Tool, geometry: Point[]) {
    if (!features) return
    const id = crypto.randomUUID()
    const path = isAtlasPath(type) ? { ...pathStyles[type], layerOrder: features.length
      ? Math.max(...features.map((feature, index) => feature.path?.layerOrder ?? index)) + 1 : 0 } : undefined
    if (path && isAtlasPath(type)) {
      const minimum = type === 'Border' && (path.closed || path.fill) ? 3 : 2
      if (geometry.length < minimum) return
      const last = geometry.length - 1
      const snapped = geometry.map((point, index) => index === 0 || index === last ? snapEndpoint(type, point, path) : point)
      if (spline(snapped).length > 1) geometry = snapped
      else if (spline(geometry).length <= 1) return
    }
    const baseName = type === 'Label' ? 'New label' : type === 'Route' ? 'Road / route' : path ? type : type
    const name = type === 'Label' ? baseName : nextNumberedName(baseName)
    if (save([...features, { id, tool: type, points: geometry, name, size: 1, angle: 0, path }])) {
      chooseTool('')
      setSelectedId(id)
      if (path) {
        setInspectorTab('layers')
        setLayersOpen(true)
      }
    }
  }

  function cancelPathStroke() {
    pathStroke.current = null
    setPoints([])
  }

  function extendPathStroke(point: Point) {
    const current = pathStroke.current
    if (!current || current.length >= brushPointLimit || distance(current[current.length - 1], point) < 3) return
    pathStroke.current = [...current, point]
    setPoints(pathStroke.current)
  }

  function finishPathStroke() {
    const current = pathStroke.current
    cancelPathStroke()
    if (atlasTool && current) addFeature(atlasTool, simplifyPath(current))
  }

  function makeStroke(point: Point, strokeShape?: Shape): Feature {
    const isWaterBrush = tool === 'Water brush'
    const activeWater = isWaterBrush && waterName ? waterName : undefined
    const clipLand = tool === 'Land brush' && biomeLock && !paintsWater
    const rawName = isErasing ? 'Background stroke' : strokeShape === 'Fill' ? 'Map fill' : tool === 'Edge brush' ? 'Coastline stroke' : activeWater ? activeWater : paintsWater ? 'Carve water' : terrainName
    return {
      id: crypto.randomUUID(), tool: 'Land', points: [point],
      name: nextNumberedName(rawName),
      size: 1, angle: 0,
      brush: { diameter: brushSize, roughness: isErasing ? 0 : roughness, smooth: isErasing || smooth,
        subtract: paintsWater, clipToLand: clipLand || undefined, water: activeWater, eraser: isErasing || undefined,
        opacity: isErasing ? 1 : (isSmartBrush ? opacity : Math.max(5, opacity)) / 100,
        terrain: paintsWater ? undefined : terrainName, generated: !isSmartBrush && !paintsWater && generateTerrain,
        textureScale: isSmartBrush ? smartTextureScale : textureScale, rotation, shape: strokeShape,
        blend: isSmartBrush ? { ...terrainBlend } : undefined },
    }
  }

  function startStroke(point: Point) {
    if (!features || (isSmartBrush && opacity === 0)) return
    if (tool === 'Edge brush' && !nearCoast(point, brushSize, terrainMaskForHitTest)) {
      setBrushHint('Start where the brush overlaps land and water.')
      return
    }
    setBrushHint('')
    const next = makeStroke(point, tool === 'Shape brush' ? shape : undefined)
    stroke.current = next
    setDraft(next)
  }

  function extendStroke(point: Point) {
    const current = stroke.current
    if (!current) return

    let nextPoints: Point[]
    if (current.brush?.shape) nextPoints = [current.points[0], point]
    else {
      if (current.points.length >= brushPointLimit ||
          distance(current.points[current.points.length - 1], point) < 3) return
      nextPoints = [...current.points, point]
    }
    const next = { ...current, points: nextPoints }
    stroke.current = next
    if (draftFrame.current === null) draftFrame.current = requestAnimationFrame(() => {
      draftFrame.current = null
      setDraft(stroke.current)
    })
  }

  function finishStroke() {
    const current = stroke.current
    cancelStroke()
    if (!current || !features) return
    if (isScattering) {
      scatterStamps(current)
      return
    }
    if (current.brush?.shape) {
      const [first, last] = current.points
      if (!last || Math.abs(xAt(first) - xAt(last)) < 2 || Math.abs(yAt(first) - yAt(last)) < 2) return
    }
    if (save([...features, current])) setSelectedId(current.id)
  }

  function scatterStamps(stroke: Feature) {
    if (!features || !stampCategory) return
    const worldPackIds = new Set<string>(worldStampCategories.map(category => category.id))
    const categoryPool = stampCategory === 'world'
      ? stampAssets.filter(asset => worldPackIds.has(asset.category) && (worldPack === 'all' || asset.category === worldPack))
      : stampAssets.filter(asset => asset.category === stampCategory)
    const pickedPool = scatterIds.length
      ? categoryPool.filter(asset => scatterIds.includes(asset.id))
      : []
    const pool = pickedPool.length ? pickedPool : categoryPool
    if (!pool.length) return
    const radius = (stroke.brush?.diameter ?? brushSize) / 2
    const baseScale = Math.max(0.1, Math.min(2, scatterSize / 100))
    const scaleFactor = Math.max(0.45, Math.min(2.4, baseScale / 0.42))
    const spacing = Math.max(10, Math.min(240, (46 - forestDensity * .32) * scaleFactor))
    const requireLand = committedLandMask.length > 0
    const rivers = requireLand
      ? shown.filter(feature => feature.tool === 'River').map(feature => {
          const settings = pathSettings(feature)
          return { samples: spline(feature.points), width: Math.max(settings.width, settings.mouthWidth) }
        })
      : []
    const visited = new Set<number>()
    const stamps: Feature[] = []
    const columns = Math.ceil(mapWidth / spacing)
    const rows = Math.ceil(mapHeight / spacing)
    const strokeSeed = Math.floor(Math.random() * 0x7fffffff)
    const cap = 250

    function scatterAt(center: Point) {
      const cx = xAt(center)
      const cy = yAt(center)
      for (let row = Math.max(0, Math.floor((cy - radius) / spacing)); row < Math.min(rows, Math.ceil((cy + radius) / spacing)); row++) {
        for (let col = Math.max(0, Math.floor((cx - radius) / spacing)); col < Math.min(columns, Math.ceil((cx + radius) / spacing)); col++) {
          const key = row * columns + col
          if (visited.has(key) || stamps.length >= cap) continue
          // Stable jitter per cell within a stroke avoids a visible grid and duplicate placements.
          const random = (salt: number) => {
            let h = (Math.imul(key + salt * 374761393, 2654435761) ^ strokeSeed) | 0
            h = Math.imul(h ^ (h >>> 15), 2246822519)
            h = h ^ (h >>> 13)
            return (h >>> 0) / 4294967296
          }
          const point = {
            x: (col + .2 + random(1) * .6) * spacing / mapWidth,
            y: (row + .2 + random(7) * .6) * spacing / mapHeight,
          }
          if (point.x > 1 || point.y > 1 || distance(point, center) > radius) continue
          visited.add(key)
          if (requireLand) {
            const land = terrainMaskForHitTest.find(feature => touchesPoint(feature, point))
            if (!land || land.brush?.subtract || rivers.some(({ samples, width }) =>
              (nearestOnPath(toWorld(point), samples)?.distance ?? Infinity) < width / 2 + 4)) continue
          }
          const asset = pool[Math.floor(random(13) * pool.length)]
          const size = Math.max(0.05, Math.min(4, baseScale * (1 + (random(19) * 2 - 1) * forestVariation / 100)))
          stamps.push({
            id: crypto.randomUUID(),
            tool: 'Stamp',
            stampId: asset.id,
            name: asset.label,
            points: [point],
            size,
            angle: 0,
            opacity: 1,
            blend: 0.6,
            stampOrder: 'auto',
          })
        }
      }
    }

    scatterAt(stroke.points[0])
    for (let index = 1; index < stroke.points.length && stamps.length < cap; index++) {
      const from = stroke.points[index - 1]
      const to = stroke.points[index]
      const steps = Math.max(1, Math.ceil(distance(from, to) / Math.max(2, Math.min(spacing, radius) / 2)))
      for (let step = 1; step <= steps && stamps.length < cap; step++) {
        const t = step / steps
        scatterAt({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })
      }
    }
    if (stamps.length) save([...features, ...stamps])
    else setBrushHint('Drag over painted land to scatter stamps.')
  }

  function fillMap() {
    if (!features) return
    const fill = makeStroke({ x: 0, y: 0 }, 'Fill')
    if (save([...features, fill])) setSelectedId(fill.id)
  }

  const shown = useMemo(() => features?.filter(feature => !feature.hidden) ?? [], [features])
  // Stabilize terrain and path arrays so placing/moving/scattering stamps never triggers terrain or river rebuilds.
  const committedTerrain = useStableArray(useMemo(() => shown.filter(feature => feature.tool === 'Land'), [shown]))
  const terrainForHitTest = useMemo(() => [...committedTerrain].reverse(), [committedTerrain])
  const committedLandMask = useStableArray(useMemo(() => committedTerrain.filter(feature => !feature.brush?.clipToLand), [committedTerrain]))
  const terrainMaskForHitTest = useMemo(() => [...committedLandMask].reverse(), [committedLandMask])
  const atlasPaths = useStableArray(useMemo(() => {
    const list = shown.filter(feature => isAtlasPath(feature.tool))
    if (!editingPathPoints || !selected || !isAtlasPath(selected.tool)) return list
    return list.map(feature => (feature.id === selected.id ? { ...feature, points: editingPathPoints } : feature))
  }, [shown, editingPathPoints, selected]))
  const hasRoutes = useMemo(() => atlasPaths.some(feature => feature.tool === 'Route'), [atlasPaths])
  const roadInfluencers = useStableArray(useMemo(() => {
    if (!hasRoutes) return []
    return shown.filter(feature =>
      isSettlement(feature) ||
      feature.tool === 'Mountain' ||
      feature.tool === 'Forest' ||
      (!!feature.stampId && ['forests', 'mountains'].includes(stampsById.get(feature.stampId)?.category ?? ''))
    )
  }, [shown, hasRoutes]))
  const terrainAt = useMemo(() => {
    const settlements = roadInfluencers.filter(isSettlement).map(stampEntrance)
    const surroundings = roadInfluencers.filter(feature => feature.tool === 'Mountain' || feature.tool === 'Forest' ||
      (!!feature.stampId && ['forests', 'mountains'].includes(stampsById.get(feature.stampId)?.category ?? '')))
      .map(feature => ({ point: toWorld(feature.points[0]), radius: 30 * feature.size,
        style: feature.tool === 'Mountain' || (feature.stampId && stampsById.get(feature.stampId)?.category === 'mountains')
          ? 'stone' as const : 'forest_trail' as const }))
    const cache = new Map<number, AtlasTerrain>()
    return (world: WorldPoint): AtlasTerrain => {
      const x = Math.round(world.x / 4)
      const y = Math.round(world.y / 4)
      const key = y * (mapWidth + 1) + x
      const cached = cache.get(key)
      if (cached) return cached
      const distanceFrom = ({ x, y }: WorldPoint) => Math.hypot(world.x - x, world.y - y)
      const mapPoint = toMap(world)
      const maskLand = terrainMaskForHitTest.find(feature => touchesPoint(feature, mapPoint))
      let style: AtlasTerrain = 'dirt'
      if (maskLand?.brush?.subtract || (!maskLand && (!hasImage || (focused && hideImage)))) style = 'water'
      else if (settlements.some(({ point, radius }) => distanceFrom(point) < Math.max(27, radius))) style = 'cobblestone'
      else {
        const terrain = terrainForHitTest.find(feature => !feature.brush?.subtract && touchesPoint(feature, mapPoint))
        style = terrainFromName(terrain?.brush?.terrain)
        if (style === 'dirt' || style === 'gravel') {
          const nearby = surroundings.find(({ point, radius }) => distanceFrom(point) < radius)
          if (nearby) style = nearby.style
        }
      }
      cache.set(key, style)
      return style
    }
  }, [roadInfluencers, terrainForHitTest, terrainMaskForHitTest, hasImage, focused, hideImage])
  const surfaceAt = useMemo(() => {
    const cache = new Map<number, StampSurface>()
    return (point: Point): StampSurface => {
      const world = toWorld(point)
      const x = Math.round(world.x / 4)
      const y = Math.round(world.y / 4)
      const key = y * (mapWidth + 1) + x
      const cached = cache.get(key)
      if (cached) return cached
      const maskLand = terrainMaskForHitTest.find(feature => touchesPoint(feature, point))
      let surface: StampSurface = 'dirt'
      if (maskLand?.brush?.subtract || (!maskLand && (!hasImage || (focused && hideImage)))) {
        surface = 'water'
      } else {
        const terrain = terrainForHitTest.find(feature => !feature.brush?.subtract && touchesPoint(feature, point))
        const mapped = terrainFromName(terrain?.brush?.terrain)
        surface = mapped === 'cobblestone' ? 'gravel' : mapped
      }
      cache.set(key, surface)
      return surface
    }
  }, [terrainForHitTest, terrainMaskForHitTest, hasImage, focused, hideImage])
  const previewAsset = focused && stampId && !isScattering ? stampsById.get(stampId) : undefined
  const terrainDraft = draft && !isScattering && (!draft.brush?.shape || draft.points.length > 1) ? draft : null
  const smartCompositing = Boolean(terrainDraft?.brush?.blend) || committedTerrain.some(feature => feature.brush?.blend)
  const showWater = !hasImage || (focused && hideImage)
  const carvedRivers = useMemo(() => {
    if (!showWater) return []
    const waterCheck = (world: WorldPoint): AtlasTerrain => surfaceAt(toMap(world))
    return atlasPaths.flatMap(feature => {
      if (feature.tool !== 'River' || feature.points.length < 2) return []
      const settings = pathSettings(feature)
      if (settings.opacity <= 0) return []
      const d = riverChannelPath(spline(feature.points, false), settings, waterCheck)
      return d ? [{ id: feature.id, d, opacity: settings.opacity }] : []
    })
  }, [atlasPaths, showWater, surfaceAt])
  const showRelief = showWater && committedTerrain.length > 0
  const reliefMask = `${elementId}-committed-coast`
  const reliefFilter = `${elementId}-coastal-relief`
  const hasFeatures = features !== null

  const baseTerrainVersionRef = useRef(0)
  const baseTerrainVersion = useMemo(() => {
    baseTerrainVersionRef.current += 1
    return baseTerrainVersionRef.current
  }, [hasFeatures, showWater, showRelief, committedTerrain, smartCompositing, carvedRivers, seamlessTiles, surfaces])

  const hasCurrentLow = baseRaster.version === baseTerrainVersion && Boolean(baseRaster.lowUrl)
  const hasCurrentHigh = baseRaster.version === baseTerrainVersion && Boolean(baseRaster.highUrl)
  const needBakeLow = hasFeatures && !terrainDraft && !hasCurrentLow
  const needBakeHigh = hasFeatures && !terrainDraft && requestedZoomTier === 'high' && !hasCurrentHigh
  const showLiveSvg = Boolean(terrainDraft) || exportingPng || needBakeLow || needBakeHigh
  const activeRasterUrl = !terrainDraft && !exportingPng
    ? (requestedZoomTier === 'high' && hasCurrentHigh ? baseRaster.highUrl : hasCurrentLow ? baseRaster.lowUrl : null)
    : null

  useEffect(() => {
    if (!hasFeatures || terrainDraft || exportingPng) return
    const wantTier: MapZoomTier | null = !hasCurrentLow
      ? 'low'
      : (requestedZoomTier === 'high' && !hasCurrentHigh ? 'high' : null)
    if (!wantTier) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      void (async () => {
        await terrainEngine.waitForIdle()
        const svgEl = baseSvgRef.current
        if (cancelled || !svgEl) return
        const outW = wantTier === 'high' ? 3072 : 1536
        const outH = wantTier === 'high' ? 1536 : 768
        const url = await rasterizeBaseSvgToBlobUrl(svgEl, outW, outH)
        if (cancelled) {
          if (url) URL.revokeObjectURL(url)
          return
        }
        if (!url) return
        setBaseRaster(current => {
          const sameVersion = current.version === baseTerrainVersion
          const prevLow = sameVersion ? current.lowUrl : null
          const prevHigh = sameVersion ? current.highUrl : null
          if (!sameVersion) {
            if (current.lowUrl) URL.revokeObjectURL(current.lowUrl)
            if (current.highUrl) URL.revokeObjectURL(current.highUrl)
          } else {
            if (wantTier === 'low' && prevLow) URL.revokeObjectURL(prevLow)
            if (wantTier === 'high' && prevHigh) URL.revokeObjectURL(prevHigh)
          }
          const next = {
            version: baseTerrainVersion,
            lowUrl: wantTier === 'low' ? url : prevLow,
            highUrl: wantTier === 'high' ? url : prevHigh,
          }
          baseRasterUrlsRef.current = { lowUrl: next.lowUrl, highUrl: next.highUrl }
          return next
        })
      })()
    }, wantTier === 'low' ? 120 : 80)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [hasFeatures, terrainDraft, exportingPng, baseTerrainVersion, hasCurrentLow, hasCurrentHigh, requestedZoomTier])

  useEffect(() => () => {
    if (baseRasterUrlsRef.current.lowUrl) URL.revokeObjectURL(baseRasterUrlsRef.current.lowUrl)
    if (baseRasterUrlsRef.current.highUrl) URL.revokeObjectURL(baseRasterUrlsRef.current.highUrl)
  }, [])

  // Memoize the live base terrain/water/relief SVG; it only mounts during active terrain drag, PNG export, or brief LOD baking.
  const overlay = useMemo(() => {
    if (!hasFeatures || !showLiveSvg) return null
    const draftAffectsMask = Boolean(terrainDraft && !terrainDraft.brush?.clipToLand)
    const terrain = draftAffectsMask ? [...committedTerrain, terrainDraft!] : committedTerrain
    const renderRelief = showRelief && !terrainDraft
    const paintedTerrain = smartCompositing ? [] : (terrainDraft ? [...committedTerrain, terrainDraft] : committedTerrain).flatMap(feature => {
      if (!feature.brush?.terrain) return []
      const resolved = resolveTerrainName(feature.brush.terrain)
      const asset = terrainTextures.find(t => t.name === resolved)
      return asset ? [{ feature, asset, brush: feature.brush }] : []
    })
    const paintedWater = terrain.flatMap((feature, index) => {
      const asset = waterTextures.find(item => item.name === feature.brush?.water)
      if (!asset || !feature.brush?.subtract) return []
      const erasersAfter = terrain.slice(index + 1).filter(other => other.brush?.eraser)
      return [{ feature, asset, brush: feature.brush, erasersAfter }]
    })
    const carvedRiverMasks = carvedRivers.map(({ id, d, opacity }) => (
      <path key={`river-carve-${id}`} d={d} fill="black" fillOpacity={opacity} fillRule="nonzero" />
    ))
    const eraseMask = (feature: Feature, prefix: string) =>
      feature.erasures?.length ? `url(#${prefix}-erase-${feature.id})` : undefined
    const erasureMasks = (items: Feature[], prefix: string) => items.map(feature => feature.erasures?.length ? (
      <mask key={feature.id} id={`${prefix}-erase-${feature.id}`} maskUnits="userSpaceOnUse" x="0" y="0"
        width={mapWidth} height={mapHeight} style={{ maskType: 'luminance' }}>
        <rect width={mapWidth} height={mapHeight} fill="white" />
        {feature.erasures.map(erasure => erasure.points.length === 1
          ? <circle key={erasure.id} cx={xAt(erasure.points[0])} cy={yAt(erasure.points[0])} r={erasure.diameter / 2} fill="black" />
          : <path key={erasure.id} d={brushPath(erasure.points, true)} stroke="black" strokeWidth={erasure.diameter}
              strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
      </mask>
    ) : null)
    const terrainGeometry = (feature: Feature, filterPrefix: string) => feature.brush?.clipToLand ? null : (
      <g key={feature.id} mask={eraseMask(feature, filterPrefix)}>
        {feature.brush
          ? <BrushShape feature={feature} filters={filterPrefix}
              fastPreview={Boolean(terrainDraft && feature.id === terrainDraft.id)}
              color={feature.brush.subtract ? 'black' : 'white'}
              opacity={feature.brush.subtract ? (feature.brush.opacity ?? 1) : 1} />
          : <polygon points={coordinatesFor(feature.points)} fill="white" />}
      </g>
    )

    return (
      <svg ref={baseSvgRef} data-map-base-svg="" className="absolute inset-0 h-full w-full" viewBox={`0 0 ${mapWidth} ${mapHeight}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id={`${elementId}-land`}>
            <stop stopColor="#ead8a9" />
            <stop offset="1" stopColor="#c2ab74" />
          </radialGradient>
          <radialGradient id={`${elementId}-water`}>
            <stop offset="0%" stopColor="#357b9e" />
            <stop offset="55%" stopColor="#225b80" />
            <stop offset="100%" stopColor="#163f5e" />
          </radialGradient>
          {paperGrainTileUrl && (
            <pattern id={texture} width="256" height="256" patternUnits="userSpaceOnUse">
              <image href={paperGrainTileUrl} width="256" height="256" preserveAspectRatio="none" />
            </pattern>
          )}
          {(paintedTerrain.length > 0 || paintedWater.length > 0) && (
            <filter id={feather} filterUnits="userSpaceOnUse" x="-30" y="-30" width={mapWidth + 60} height={mapHeight + 60}>
              {/* Break up the transition at several scales, then soften the small edges. */}
              <feTurbulence type="fractalNoise" baseFrequency=".041 .055" numOctaves="3" seed="19" result="edgeGrain" />
              <feDisplacementMap in="SourceGraphic" in2="edgeGrain" scale="24" xChannelSelector="R" yChannelSelector="G" />
              <feGaussianBlur stdDeviation="2.5" />
              <feComponentTransfer>
                <feFuncA type="linear" slope="1.55" intercept="-.275" />
              </feComponentTransfer>
            </filter>
          )}
          {erasureMasks(terrain, filters)}
          {renderRelief && terrain !== committedTerrain && erasureMasks(committedTerrain, `${filters}-committed`)}
          <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width={mapWidth} height={mapHeight} style={{ maskType: 'luminance' }}>
            {terrain.map(feature => terrainGeometry(feature, filters))}
            {carvedRiverMasks}
          </mask>
          {renderRelief && <>
            {terrain !== committedTerrain && (
              <mask id={reliefMask} maskUnits="userSpaceOnUse" x="0" y="0" width={mapWidth} height={mapHeight} style={{ maskType: 'luminance' }}>
                {committedTerrain.map(feature => terrainGeometry(feature, `${filters}-committed`))}
                {carvedRiverMasks}
              </mask>
            )}
            <filter id={reliefFilter} filterUnits="userSpaceOnUse" x="-28" y="-28"
              width={mapWidth + 56} height={mapHeight + 56} colorInterpolationFilters="sRGB">
              {/* A shallow-water shelf sits outside the silhouette, including around inland lakes. */}
              <feMorphology in="SourceAlpha" operator="dilate" radius="8" result="shelf" />
              <feGaussianBlur in="shelf" stdDeviation="4.5" result="softShelf" />
              <feComposite in="softShelf" in2="SourceAlpha" operator="out" result="coastalWater" />
              <feFlood floodColor="#7ad1df" floodOpacity=".58" result="waterColor" />
              <feComposite in="waterColor" in2="coastalWater" operator="in" result="shallows" />

              {/* Two opposing inset edges give the land a consistent upper-left light source. */}
              <feOffset in="SourceAlpha" dx="4" dy="5" result="highlightOffset" />
              <feGaussianBlur in="highlightOffset" stdDeviation="1.4" result="softHighlight" />
              <feComposite in="SourceAlpha" in2="softHighlight" operator="out" result="highlightEdge" />
              <feFlood floodColor="#f4dfa4" floodOpacity=".58" result="lightColor" />
              <feComposite in="lightColor" in2="highlightEdge" operator="in" result="highlight" />
              <feOffset in="SourceAlpha" dx="-5" dy="-6" result="shadowOffset" />
              <feGaussianBlur in="shadowOffset" stdDeviation="2.8" result="softShadow" />
              <feComposite in="SourceAlpha" in2="softShadow" operator="out" result="shadowEdge" />
              <feFlood floodColor="#453a27" floodOpacity=".56" result="shadowColor" />
              <feComposite in="shadowColor" in2="shadowEdge" operator="in" result="shadow" />
              <feMerge>
                <feMergeNode in="shallows" />
                <feMergeNode in="shadow" />
                <feMergeNode in="highlight" />
              </feMerge>
            </filter>
          </>}
          {paintedTerrain.map(({ feature, asset, brush }) => {
            const settings = surfaceSettings(brush)
            const surface = settings && surfaces[terrainSurfaceKey(settings)]
            const width = surface ? mapWidth : 360 * (brush.textureScale ?? 100) / 100
            const tile = seamlessTiles[asset.name]
            const height = surface ? mapHeight : width * (tile ? tile.pixels.height / tile.pixels.width : 768 / 1408)
            return <g key={feature.id}>
              <pattern id={`${elementId}-texture-${feature.id}`} width={width} height={height}
                patternUnits="userSpaceOnUse" patternContentUnits="userSpaceOnUse"
                patternTransform={surface ? undefined : `rotate(${brush.rotation ?? 0})`}>
                <image href={surface?.url || tile?.url} width={width} height={height} preserveAspectRatio="none" />
              </pattern>
              <g id={`${elementId}-shape-${feature.id}`}>
                <BrushShape feature={feature} filters={`${filters}-paint`} fastPreview={Boolean(terrainDraft && feature.id === terrainDraft.id)} color="white" />
              </g>
              <mask id={`${elementId}-paint-${feature.id}`} maskUnits="userSpaceOnUse" x="0" y="0"
                width={mapWidth} height={mapHeight} style={{ maskType: 'alpha' }}>
                <use href={`#${elementId}-shape-${feature.id}`} mask={eraseMask(feature, filters)} />
              </mask>
              <mask id={`${elementId}-blend-${feature.id}`} maskUnits="userSpaceOnUse" x="0" y="0"
                width={mapWidth} height={mapHeight} style={{ maskType: 'alpha' }}>
                <g mask={eraseMask(feature, filters)}>
                  <use href={`#${elementId}-shape-${feature.id}`} filter={`url(#${feather})`} />
                </g>
              </mask>
            </g>
          })}
          {paintedWater.map(({ feature, asset, brush, erasersAfter }) => {
            const tile = seamlessTiles[asset.name]
            const width = 360 * (brush.textureScale ?? 100) / 100
            const height = width * (tile ? tile.pixels.height / tile.pixels.width : 1)
            return <g key={`water-def-${feature.id}`}>
              <pattern id={`${elementId}-water-tex-${feature.id}`} width={width} height={height}
                patternUnits="userSpaceOnUse" patternContentUnits="userSpaceOnUse"
                patternTransform={`rotate(${brush.rotation ?? 0})`}>
                <image href={tile?.url ?? asset.url} width={width} height={height} preserveAspectRatio="none" />
              </pattern>
              <mask id={`${elementId}-water-mask-${feature.id}`} maskUnits="userSpaceOnUse" x="0" y="0"
                width={mapWidth} height={mapHeight} style={{ maskType: 'alpha' }}>
                <g mask={eraseMask(feature, filters)}>
                  <g filter={`url(#${feather})`}>
                    <BrushShape feature={feature} filters={`${filters}-water`} fastPreview={Boolean(terrainDraft && feature.id === terrainDraft.id)} color="white" />
                  </g>
                </g>
              </mask>
              {erasersAfter.length > 0 && (
                <mask id={`${elementId}-water-erase-${feature.id}`} maskUnits="userSpaceOnUse" x="0" y="0"
                  width={mapWidth} height={mapHeight} style={{ maskType: 'luminance' }}>
                  <rect width={mapWidth} height={mapHeight} fill="white" />
                  {erasersAfter.map(eraser => (
                    <BrushShape key={eraser.id} feature={eraser} filters={`${filters}-water-erase`} color="black" />
                  ))}
                </mask>
              )}
            </g>
          })}
        </defs>
        {showWater && <>
          <rect width={mapWidth} height={mapHeight} fill={`url(#${elementId}-water)`} />
          {paperGrainTileUrl && (
            <rect width={mapWidth} height={mapHeight} fill={`url(#${texture})`} opacity=".18" style={{ mixBlendMode: 'multiply' }} />
          )}
        </>}
        {paintedWater.map(({ feature, brush, erasersAfter }) => (
          <g key={`water-${feature.id}`} mask={erasersAfter.length ? `url(#${elementId}-water-erase-${feature.id})` : undefined}>
            <rect
              width={mapWidth}
              height={mapHeight}
              fill={`url(#${elementId}-water-tex-${feature.id})`}
              mask={`url(#${elementId}-water-mask-${feature.id})`}
              opacity={(brush.opacity ?? 1) * (showWater ? 1 : 0.72)}
            />
          </g>
        ))}
        <g data-land-group="" mask={`url(#${mask})`} opacity={showWater ? 1 : .38}>
          <rect width={mapWidth} height={mapHeight} fill={`url(#${elementId}-land)`} />
          {paperGrainTileUrl && (
            <rect width={mapWidth} height={mapHeight} fill={`url(#${texture})`} opacity=".27" style={{ mixBlendMode: 'multiply' }} />
          )}
          {/* Give newly painted shorelines full texture coverage. Overlapping strokes blend over this base in paint order. */}
          {[...paintedTerrain].reverse().filter(({ brush }) => (brush.opacity ?? 1) === 1).map(({ feature }) => (
            <rect key={feature.id} width={mapWidth} height={mapHeight}
              fill={`url(#${elementId}-texture-${feature.id})`} mask={`url(#${elementId}-paint-${feature.id})`} />
          ))}
          {paintedTerrain.map(({ feature, brush }) => (
            <rect key={feature.id} width={mapWidth} height={mapHeight}
              fill={`url(#${elementId}-texture-${feature.id})`}
              mask={`url(#${elementId}-blend-${feature.id})`} opacity={brush.opacity ?? 1} />
          ))}
          {smartCompositing && <TerrainBlendLayer features={committedTerrain} draft={terrainDraft}
            textures={seamlessTiles} surfaces={surfaces} engine={terrainEngine} immediate={exportingPng} />}
        </g>
        {renderRelief && <g data-coastal-relief="" filter={`url(#${reliefFilter})`}>
          <rect width={mapWidth} height={mapHeight} fill="white"
            mask={`url(#${terrain === committedTerrain ? mask : reliefMask})`} />
        </g>}
      </svg>
    )
  }, [
    hasFeatures, showLiveSvg, elementId, texture, feather, filters, mask, reliefMask, reliefFilter,
    paperGrainTileUrl, showWater, showRelief, committedTerrain, terrainDraft,
    smartCompositing, carvedRivers, seamlessTiles, surfaces, terrainEngine, exportingPng,
  ])

  const activeVertex = moving && vertex !== null ? selected?.points[vertex] : undefined
  const previewPoints = freehand ? simplifyPath(points) : points
  const preview = atlasTool ? spline(previewPoints, atlasTool === 'Border' && Boolean(atlasStyle?.closed || atlasStyle?.fill)) : []

  const isMarqueeSelectable = (feature: Feature) =>
    feature.tool === 'Stamp' || feature.tool === 'Label' || ['Mountain', 'Forest', 'Town'].includes(feature.tool)

  function featureNormalizedHalfExtents(feature: Feature): { halfW: number; halfH: number } {
    const defaultAspect = mapWidth / mapHeight
    if (feature.stampId) {
      const asset = stampsById.get(feature.stampId)
      if (asset) {
        const widthFrac = stampWidthFraction(asset, feature.size)
        const rad = feature.angle * Math.PI / 180
        const cos = Math.abs(Math.cos(rad))
        const sin = Math.abs(Math.sin(rad))
        const heightFrac = widthFrac * defaultAspect * (asset.height / asset.width)
        return {
          halfW: (widthFrac * cos + (heightFrac / defaultAspect) * sin) / 2,
          halfH: (widthFrac * defaultAspect * sin + heightFrac * cos) / 2,
        }
      }
    }
    const r = Math.max(24, 30 * feature.size)
    return { halfW: r / mapWidth, halfH: r / mapHeight }
  }

  const marqueeIdSet = useMemo(() => new Set(marqueeIds), [marqueeIds])
  const activeMarqueeFeatures = useMemo(() => {
    if (!marqueeIds.length || !features) return []
    const byId = new Map(features.map(f => [f.id, f]))
    return marqueeIds.flatMap(id => {
      const item = byId.get(id)
      return item && isMarqueeSelectable(item) && item.points.length > 0 ? [item] : []
    })
  }, [marqueeIds, features])

  const marqueeBounds = useMemo(() => {
    if (!activeMarqueeFeatures.length) return null
    let minX = 1
    let minY = 1
    let maxX = 0
    let maxY = 0
    for (const feature of activeMarqueeFeatures) {
      const pt = feature.points[0]
      const { halfW, halfH } = featureNormalizedHalfExtents(feature)
      minX = Math.min(minX, Math.max(0, pt.x - halfW))
      maxX = Math.max(maxX, Math.min(1, pt.x + halfW))
      minY = Math.min(minY, Math.max(0, pt.y - halfH))
      maxY = Math.max(maxY, Math.min(1, pt.y + halfH))
    }
    return { minX, minY, maxX, maxY }
  }, [activeMarqueeFeatures])

  function cancelMarquee() {
    if (marqueeFrameRef.current !== null) {
      cancelAnimationFrame(marqueeFrameRef.current)
      marqueeFrameRef.current = null
    }
    marqueeDraftRef.current = null
    setMarqueeDraft(null)
  }

  function startMarquee(point: Point) {
    const next = { start: point, current: point }
    marqueeDraftRef.current = next
    setMarqueeDraft(next)
  }

  function extendMarquee(point: Point) {
    const current = marqueeDraftRef.current
    if (!current) return
    const next = { start: current.start, current: point }
    marqueeDraftRef.current = next
    if (marqueeFrameRef.current === null) {
      marqueeFrameRef.current = requestAnimationFrame(() => {
        marqueeFrameRef.current = null
        setMarqueeDraft(marqueeDraftRef.current)
      })
    }
  }

  function finishMarquee() {
    const current = marqueeDraftRef.current
    cancelMarquee()
    if (!current) return
    const minX = Math.min(current.start.x, current.current.x)
    const maxX = Math.max(current.start.x, current.current.x)
    const minY = Math.min(current.start.y, current.current.y)
    const maxY = Math.max(current.start.y, current.current.y)
    if ((maxX - minX) * mapWidth < 4 && (maxY - minY) * mapHeight < 4) {
      if (!shiftHeldRef.current) setMarqueeIds([])
      return
    }
    const matched = shown.filter(feature => {
      if (!isMarqueeSelectable(feature) || !feature.points.length) return false
      const pt = feature.points[0]
      const { halfW, halfH } = featureNormalizedHalfExtents(feature)
      return pt.x + halfW >= minX && pt.x - halfW <= maxX && pt.y + halfH >= minY && pt.y - halfH <= maxY
    }).map(feature => feature.id)
    setSelectedId('')
    if (shiftHeldRef.current) {
      setMarqueeIds(prev => [...new Set([...prev, ...matched])])
    } else {
      setMarqueeIds(matched)
    }
  }

  function startMarqueeGroupDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !activeMarqueeFeatures.length || marqueeGroupDragStopRef.current) return
    const bounds = event.currentTarget.parentElement?.getBoundingClientRect()
    if (!bounds?.width || !bounds.height) return
    const { width: containerW, height: containerH } = bounds
    event.stopPropagation()
    event.preventDefault()

    const { pointerId, clientX, clientY } = event
    const minPtX = Math.min(...activeMarqueeFeatures.map(f => f.points[0].x))
    const maxPtX = Math.max(...activeMarqueeFeatures.map(f => f.points[0].x))
    const minPtY = Math.min(...activeMarqueeFeatures.map(f => f.points[0].y))
    const maxPtY = Math.max(...activeMarqueeFeatures.map(f => f.points[0].y))
    let moved = false
    let latestOffset = { dx: 0, dy: 0 }
    let frameId: number | null = null

    function computeOffset(next: globalThis.PointerEvent) {
      const rawDx = next.clientX - clientX
      const rawDy = next.clientY - clientY
      if (!moved && Math.hypot(rawDx, rawDy) < 3) return null
      moved = true
      const dx = Math.max(-minPtX, Math.min(1 - maxPtX, rawDx / containerW))
      const dy = Math.max(-minPtY, Math.min(1 - maxPtY, rawDy / containerH))
      return { dx, dy }
    }
    function track(next: globalThis.PointerEvent) {
      if (next.pointerId !== pointerId) return
      const offset = computeOffset(next)
      if (!offset) return
      latestOffset = offset
      if (frameId === null) {
        frameId = requestAnimationFrame(() => {
          frameId = null
          setMarqueeDragOffset(latestOffset)
        })
      }
    }
    function cleanup() {
      if (frameId !== null) cancelAnimationFrame(frameId)
      window.removeEventListener('pointermove', track)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancelPointer)
      window.removeEventListener('blur', cancel)
      marqueeGroupDragStopRef.current = null
    }
    function cancel() {
      cleanup()
      setMarqueeDragOffset(null)
    }
    function finish(next: globalThis.PointerEvent) {
      if (next.pointerId !== pointerId) return
      const offset = computeOffset(next) ?? (moved ? latestOffset : null)
      cleanup()
      setMarqueeDragOffset(null)
      if (offset && (offset.dx !== 0 || offset.dy !== 0) && features) {
        const ids = new Set(activeMarqueeFeatures.map(f => f.id))
        save(features.map(feature => (
          ids.has(feature.id)
            ? {
                ...feature,
                points: feature.points.map(pt => ({
                  x: Math.max(0, Math.min(1, pt.x + offset.dx)),
                  y: Math.max(0, Math.min(1, pt.y + offset.dy)),
                })),
              }
            : feature
        )))
      }
    }
    function cancelPointer(next: globalThis.PointerEvent) {
      if (next.pointerId === pointerId) cancel()
    }

    marqueeGroupDragStopRef.current = cleanup
    window.addEventListener('pointermove', track)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancelPointer)
    window.addEventListener('blur', cancel)
  }

  function deleteMarqueeSelection() {
    if (!activeMarqueeFeatures.length) return
    const ids = activeMarqueeFeatures.map(f => f.id)
    setMarqueeIds([])
    deleteLayers(ids)
  }

  function duplicateMarqueeSelection() {
    if (!features || !activeMarqueeFeatures.length) return
    const maxPtX = Math.max(...activeMarqueeFeatures.map(f => f.points[0].x))
    const maxPtY = Math.max(...activeMarqueeFeatures.map(f => f.points[0].y))
    const dx = maxPtX > 0.94 ? -0.02 : 0.02
    const dy = maxPtY > 0.94 ? -0.02 : 0.02
    const clones: Feature[] = activeMarqueeFeatures.map(feature => ({
      ...feature,
      id: crypto.randomUUID(),
      hidden: false,
      points: feature.points.map(pt => ({
        x: Math.max(0, Math.min(1, pt.x + dx)),
        y: Math.max(0, Math.min(1, pt.y + dy)),
      })),
    }))
    if (save([...features, ...clones])) {
      setMarqueeIds(clones.map(c => c.id))
    }
  }

  function patchMarqueeSelection(updater: (feature: Feature) => Feature) {
    if (!features || !activeMarqueeFeatures.length) return
    const ids = new Set(activeMarqueeFeatures.map(f => f.id))
    save(features.map(feature => (ids.has(feature.id) ? updater(feature) : feature)))
  }

  function scaleMarqueeSelectionRelative(factor: number) {
    patchMarqueeSelection(feature => ({
      ...feature,
      size: Math.max(0.05, Math.min(4, Math.round(feature.size * factor * 100) / 100)),
    }))
  }

  function setMarqueeSelectionScale(nextSize: number) {
    const clamped = Math.max(0.05, Math.min(4, Math.round(nextSize * 100) / 100))
    patchMarqueeSelection(feature => ({ ...feature, size: clamped }))
  }

  function setMarqueeSelectionOpacity(nextOpacityPct: number) {
    const clamped = Math.max(0, Math.min(1, nextOpacityPct / 100))
    patchMarqueeSelection(feature => ({ ...feature, opacity: clamped }))
  }

  function setMarqueeSelectionOrder(order: NonNullable<Feature['stampOrder']>) {
    if (!features || !activeMarqueeFeatures.length) return
    const ids = new Set(activeMarqueeFeatures.filter(f => f.tool === 'Stamp').map(f => f.id))
    if (!ids.size) return
    if (order === 'auto') {
      save(features.map(feature => (ids.has(feature.id) ? { ...feature, stampOrder: 'auto' } : feature)))
      return
    }
    const remaining = features.filter(feature => !ids.has(feature.id))
    const moved = features.filter(feature => ids.has(feature.id)).map(feature => ({ ...feature, stampOrder: order }))
    save(order === 'front' ? [...remaining, ...moved] : [...moved, ...remaining])
  }

  function flipMarqueeSelection() {
    patchMarqueeSelection(feature => (feature.tool === 'Stamp' ? { ...feature, flipX: !feature.flipX } : feature))
  }

  function toggleMarqueeSelectionVisibility(visible: boolean) {
    if (!activeMarqueeFeatures.length) return
    setLayersVisibility(activeMarqueeFeatures.map(f => f.id), visible)
  }

  const pathTool = tool && tool !== 'Ruler' && tool !== 'Marquee' && !isBrush(tool) && isPath(tool) ? tool : null
  const selectedPathClosed = Boolean(
    selected && selected.tool === 'Border' && (pathSettings(selected).closed || pathSettings(selected).fill)
  )
  const selectedMinPoints = selectedPathClosed ? 3 : 2

  function commitPathPoints(nextPoints: Point[], draggedIndex: number | null) {
    setEditingPathPoints(null)
    if (!selected || !isAtlasPath(selected.tool)) return
    let finalPoints = nextPoints
    if (draggedIndex !== null && (draggedIndex === 0 || draggedIndex === nextPoints.length - 1)) {
      const snapped = snapEndpoint(selected.tool, nextPoints[draggedIndex], pathSettings(selected), selected.id)
      finalPoints = nextPoints.map((pt, idx) => (idx === draggedIndex ? snapped : pt))
    }
    update({ points: finalPoints })
    setVertex(draggedIndex)
  }

  function deletePathVertex(index: number) {
    if (!selected || !isAtlasPath(selected.tool) || selected.points.length <= selectedMinPoints) return
    update({ points: selected.points.filter((_, idx) => idx !== index) })
    setVertex(null)
  }

  function findElementAtPoint(point: Point, targetFeatureId?: string): Feature | undefined {
    if (targetFeatureId) {
      const direct = shown.find(feature => feature.id === targetFeatureId)
      if (direct) return direct
    }
    const world = toWorld(point)
    for (const tier of ['front', 'auto-settlement', 'auto-other', 'back'] as const) {
      const stamps = shown.filter(feature => {
        if (!feature.stampId || !stampsById.get(feature.stampId)) return false
        const order = feature.stampOrder ?? 'auto'
        const settlement = isSettlement(feature)
        if (tier === 'front') return order === 'front'
        if (tier === 'back') return order === 'back'
        return order === 'auto' && (tier === 'auto-settlement') === settlement
      }).reverse()
      for (const feature of stamps) {
        const asset = stampsById.get(feature.stampId!)!
        const center = toWorld(feature.points[0])
        const halfW = stampWidthFraction(asset, feature.size) * mapWidth / 2
        const halfH = halfW * asset.height / asset.width
        const rad = -feature.angle * Math.PI / 180
        const dx = world.x - center.x
        const dy = world.y - center.y
        const lx = dx * Math.cos(rad) - dy * Math.sin(rad)
        const ly = dx * Math.sin(rad) + dy * Math.cos(rad)
        if (Math.abs(lx) <= halfW + 8 && Math.abs(ly) <= halfH + 8) return feature
      }
    }
    for (let i = shown.length - 1; i >= 0; i--) {
      const feature = shown[i]
      if (feature.tool === 'Label' || ['Mountain', 'Forest', 'Town'].includes(feature.tool)) {
        const center = toWorld(feature.points[0])
        if (Math.hypot(world.x - center.x, world.y - center.y) <= Math.max(28, 34 * feature.size)) {
          return feature
        }
      }
    }
    let bestPath: { feature: Feature; distance: number } | undefined
    for (const feature of atlasPaths) {
      if (feature.points.length < 2) continue
      const settings = pathSettings(feature)
      const closed = feature.tool === 'Border' && (settings.closed || settings.fill)
      const hit = nearestOnPath(world, spline(feature.points, closed))
      const maxWidth = feature.tool === 'River' ? Math.max(settings.width, settings.mouthWidth) : settings.width
      const tolerance = Math.max(20, maxWidth * .9 + 10)
      if (hit && hit.distance <= tolerance && (!bestPath || hit.distance < bestPath.distance)) {
        bestPath = { feature, distance: hit.distance }
      }
    }
    return bestPath?.feature
  }

  function handleCanvasContextMenu(point: Point, screen: { x: number; y: number }, targetFeatureId?: string) {
    if (!focused || draft) return
    const hit = findElementAtPoint(point, targetFeatureId)
    if (!hit) {
      setContextMenu(null)
      return
    }
    setSelectedId(hit.id)
    setContextMenu({ featureId: hit.id, x: screen.x, y: screen.y })
  }

  function handleCanvasClick(point: Point) {
    if (!focused || tool || moving || stampId || appendingPath) return
    const world = toWorld(point)
    let best: { feature: Feature; distance: number } | undefined
    for (const feature of atlasPaths) {
      if (feature.points.length < 2) continue
      const settings = pathSettings(feature)
      const closed = feature.tool === 'Border' && (settings.closed || settings.fill)
      const hit = nearestOnPath(world, spline(feature.points, closed))
      const maxWidth = feature.tool === 'River' ? Math.max(settings.width, settings.mouthWidth) : settings.width
      const tolerance = Math.max(20, maxWidth * .9 + 10)
      if (hit && hit.distance <= tolerance && (!best || hit.distance < best.distance)) {
        best = { feature, distance: hit.distance }
      }
    }
    if (best) {
      selectLayer(best.feature.id)
    } else if (selected && isAtlasPath(selected.tool)) {
      setVertex(null)
    }
  }

  const onEditPoint = appendingPath && selected && isAtlasPath(selected.tool) ? (point: Point) => {
    const snapped = snapEndpoint(selected.tool as AtlasPathTool, point, pathSettings(selected), selected.id)
    update({ points: [...selected.points, snapped] })
    setVertex(selected.points.length)
  } : moving && selected ? (point: Point) => {
    const origin = selected.points[0]
    if (insertingPoint) {
      const world = toWorld(point)
      let index = 1
      let least = Infinity
      const settings = pathSettings(selected)
      const closed = selected.tool === 'Border' && (settings.closed || settings.fill)
      for (let i = 1; i < selected.points.length + Number(closed); i++) {
        const segment = selected.points.slice(i - 1, i + 1)
        if (segment.length === 1) segment.push(selected.points[0])
        const offset = nearestOnPath(world, spline(segment))?.distance ?? Infinity
        if (offset < least) {
          least = offset
          index = i
        }
      }
      update({ points: [...selected.points.slice(0, index), point, ...selected.points.slice(index)] })
    } else if (vertex !== null) {
      const next = isAtlasPath(selected.tool) && (vertex === 0 || vertex === selected.points.length - 1)
        ? snapEndpoint(selected.tool, point, pathSettings(selected), selected.id) : point
      update({ points: selected.points.map((value, index) => index === vertex ? next : value) })
    }
    else {
      const dx = Math.max(-Math.min(...selected.points.map(p => p.x)), Math.min(1 - Math.max(...selected.points.map(p => p.x)), point.x - origin.x))
      const dy = Math.max(-Math.min(...selected.points.map(p => p.y)), Math.min(1 - Math.max(...selected.points.map(p => p.y)), point.y - origin.y))
      const translate = (p: Point) => ({ x: p.x + dx, y: p.y + dy })
      update({
        points: selected.points.map(translate),
        erasures: selected.erasures?.map(erase => ({ ...erase, points: erase.points.map(translate) })),
      })
    }
    setMoving(false)
    setInsertingPoint(false)
    setVertex(null)
  } : tool === 'Ruler' ? (point: Point) => setMeasurePoints(current => [...current, point])
    : stampId && !isScattering ? (point: Point) => saveStamp(stampId, point)
    : tool && tool !== 'Marquee' && !stampCategory && !isBrush(tool) && !freehand ? (point: Point) => {
    if (pathTool) setPoints(current => [...current, point])
    else addFeature(tool, [point])
  } : undefined

  const svgLayer = 'pointer-events-none absolute inset-0 h-full w-full'
  const legacyStamps = shown.filter(feature => ['Mountain', 'Forest', 'Town'].includes(feature.tool))
  const legacyStampLayer = (settlement: boolean) => (
    <svg className={svgLayer} viewBox={`0 0 ${mapWidth} ${mapHeight}`} preserveAspectRatio="none" aria-hidden="true">
      {legacyStamps.filter(feature => isSettlement(feature) === settlement).map(feature => {
        const inMarquee = marqueeIdSet.has(feature.id)
        const ox = inMarquee ? (marqueeDragOffset?.dx ?? 0) : 0
        const oy = inMarquee ? (marqueeDragOffset?.dy ?? 0) : 0
        const pt = { x: feature.points[0].x + ox, y: feature.points[0].y + oy }
        return (
          <g key={feature.id} transform={`translate(${xAt(pt)},${yAt(pt)}) rotate(${feature.angle}) scale(${feature.size})`}>
            {focused && (feature.id === selectedId || inMarquee) && <circle r="32" fill="none" stroke={ink} strokeDasharray="4 4" />}
            <Stamp tool={feature.tool} />
          </g>
        )
      })}
    </svg>
  )
  // Permanently stable callbacks so React.memo(MapStamp) skips re-rendering untouched stamps.
  const stampActionsRef = useRef({ selectStamp, moveStamp, rotateStamp, resizeStamp })
  stampActionsRef.current = { selectStamp, moveStamp, rotateStamp, resizeStamp }
  const handleSelectStamp = useCallback((id: string) => stampActionsRef.current.selectStamp(id), [])
  const handleMoveStamp = useCallback((id: string, point: Point) => stampActionsRef.current.moveStamp(id, point), [])
  const handleRotateStamp = useCallback((id: string, nextAngle: number) => stampActionsRef.current.rotateStamp(id, nextAngle), [])
  const handleResizeStamp = useCallback((id: string, nextSize: number) => stampActionsRef.current.resizeStamp(id, nextSize), [])

  // Pre-partition, surface-resolve, and bottom-sort stamp passes once per feature/terrain change.
  const stampPasses = useMemo(() => {
    const defaultAspect = mapWidth / mapHeight
    const passes: Record<'back' | 'auto-other' | 'auto-settlement' | 'front', Array<{
      feature: Feature
      asset: NonNullable<ReturnType<typeof stampsById.get>>
      surface: StampSurface
      bottom: number
      halfW: number
      halfH: number
    }>> = {
      back: [],
      'auto-other': [],
      'auto-settlement': [],
      front: [],
    }
    for (const feature of shown) {
      const asset = feature.stampId ? stampsById.get(feature.stampId) : undefined
      if (!asset || !feature.points.length) continue
      const order = feature.stampOrder ?? 'auto'
      const key = order === 'back'
        ? 'back'
        : order === 'front'
          ? 'front'
          : isSettlement(feature) ? 'auto-settlement' : 'auto-other'
      const widthFrac = stampWidthFraction(asset, feature.size)
      const rad = feature.angle * Math.PI / 180
      const cos = Math.abs(Math.cos(rad))
      const sin = Math.abs(Math.sin(rad))
      const heightFrac = widthFrac * defaultAspect * (asset.height / asset.width)
      const halfW = (widthFrac * cos + (heightFrac / defaultAspect) * sin) / 2
      const halfH = (widthFrac * defaultAspect * sin + heightFrac * cos) / 2
      const bottom = feature.points[0].y + halfH
      passes[key].push({
        feature,
        asset,
        surface: surfaceAt(feature.points[0]),
        bottom,
        halfW,
        halfH,
      })
    }
    passes['auto-other'].sort((a, b) => a.bottom - b.bottom)
    passes['auto-settlement'].sort((a, b) => a.bottom - b.bottom)
    return passes
  }, [shown, surfaceAt])

  const stampsEditable = focused && !stampId && !tool && !moving
  const measured = useMemo(() => measurePathKm(measurePoints, mapScale.widthKm, mapWidth / mapHeight), [measurePoints, mapScale.widthKm])
  const canvas = children({
    overlay: (_aspectRatio: number, visibleBounds: MapViewportBounds, zoomTier: MapZoomTier) => <>
      <ZoomTierReporter tier={zoomTier} onChange={setRequestedZoomTier} />
      {overlay}
      {activeRasterUrl && (
        <img
          src={activeRasterUrl}
          alt=""
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}
      <AtlasPathLayer paths={atlasPaths} terrainAt={terrainAt} carvedRivers={showWater} />
      {isScattering && draft && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${mapWidth} ${mapHeight}`}
          preserveAspectRatio="none" aria-hidden="true">
          <BrushShape feature={{ ...draft, brush: draft.brush && { ...draft.brush, roughness: 0 } }}
            color="#65854b" filters={filters} opacity={.32} />
        </svg>
      )}
      {(['back', 'auto-other', 'auto-settlement', 'front'] as const).map(pass => {
        const items = stampPasses[pass]
        const visibleItems = visibleBounds
          ? items.filter(({ feature, halfW, halfH }) => {
              if (feature.id === selectedId || marqueeIdSet.has(feature.id)) return true
              const pt = feature.points[0]
              return (
                pt.x + halfW >= visibleBounds.minX &&
                pt.x - halfW <= visibleBounds.maxX &&
                pt.y + halfH >= visibleBounds.minY &&
                pt.y - halfH <= visibleBounds.maxY
              )
            })
          : items
        return (
          <div key={pass} className="pointer-events-none absolute inset-0">
            {pass === 'auto-other' && legacyStampLayer(false)}
            {pass === 'auto-settlement' && legacyStampLayer(true)}
            {visibleItems.map(({ feature, asset, surface }) => {
              const inMarquee = marqueeIdSet.has(feature.id)
              return (
                <MapStamp
                  key={feature.id}
                  featureId={feature.id}
                  asset={asset}
                  point={feature.points[0]}
                  size={feature.size}
                  angle={feature.angle}
                  flipX={feature.flipX}
                  opacity={feature.opacity ?? 1}
                  blend={feature.blend ?? 0.6}
                  surface={surface}
                  surfaceAt={surfaceAt}
                  stampOrder={feature.stampOrder}
                  detailTier={zoomTier}
                  selected={selectedId === feature.id}
                  marqueeSelected={inMarquee}
                  offsetX={inMarquee ? (marqueeDragOffset?.dx ?? 0) : 0}
                  offsetY={inMarquee ? (marqueeDragOffset?.dy ?? 0) : 0}
                  editable={stampsEditable}
                  onSelect={handleSelectStamp}
                  onMove={handleMoveStamp}
                  onRotate={handleRotateStamp}
                  onResize={handleResizeStamp}
                />
              )
            })}
          </div>
        )
      })}
      <svg className={svgLayer} viewBox={`0 0 ${mapWidth} ${mapHeight}`} preserveAspectRatio="none" aria-hidden="true">
        {[...legacyStamps, ...shown.filter(feature => feature.tool === 'Label')].map(feature => {
          if (!feature.name) return null
          const inMarquee = marqueeIdSet.has(feature.id)
          const ox = inMarquee ? (marqueeDragOffset?.dx ?? 0) : 0
          const oy = inMarquee ? (marqueeDragOffset?.dy ?? 0) : 0
          const pt = { x: feature.points[0].x + ox, y: feature.points[0].y + oy }
          return (
            <g key={feature.id}
              transform={`translate(${xAt(pt)},${yAt(pt)}) rotate(${feature.angle}) scale(${feature.size})`}>
              {focused && feature.tool === 'Label' && (feature.id === selectedId || inMarquee) && <circle r="32" fill="none" stroke={ink} strokeDasharray="4 4" />}
              <text y={feature.tool === 'Label' ? 0 : 33} textAnchor="middle" fontFamily="Georgia" fontSize="22"
                fill={ink} stroke="#ede0b8" strokeWidth="2.5" paintOrder="stroke">{feature.name}</text>
            </g>
          )
        })}
        {focused && preview.length > 0 && <polyline points={preview.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none"
          stroke={atlasTool === 'River' ? '#4e849b' : atlasTool === 'Border' ? atlasStyle?.color : '#a3693d'}
          strokeWidth={atlasStyle?.width} opacity={Math.max(.35, atlasStyle?.opacity ?? 1)} strokeLinecap="round" strokeLinejoin="round" />}
        {focused && pathTool === 'Land' && points.length > 0 &&
          <polyline points={coordinatesFor(points)} fill="none" stroke={ink} strokeWidth="4" strokeDasharray="7 5" />}
        {focused && !freehand && points.map((point, index) => <circle key={index} cx={xAt(point)} cy={yAt(point)} r="4" fill={ink} />)}
        {focused && activeVertex && <circle cx={xAt(activeVertex)} cy={yAt(activeVertex)} r="8" fill="white" stroke={ink} strokeWidth="3" />}
        {focused && tool === 'Ruler' && measurePoints.length > 0 && (
          <g>
            {measurePoints.length > 1 && (
              <>
                <polyline points={coordinatesFor(measurePoints)} fill="none" stroke="#1f1b16" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" opacity=".75" />
                <polyline points={coordinatesFor(measurePoints)} fill="none" stroke="#f6d365" strokeWidth="4" strokeDasharray="18 10" strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}
            {measured.segmentsKm.map((segKm, index) => {
              const a = measurePoints[index]
              const b = measurePoints[index + 1]
              const mx = (xAt(a) + xAt(b)) / 2
              const my = (yAt(a) + yAt(b)) / 2
              const text = formatDistance(segKm, mapScale.unit)
              const pillW = Math.max(96, text.length * 14 + 28)
              return (
                <g key={`seg-${index}`} transform={`translate(${mx},${my})`}>
                  <rect x={-pillW / 2} y="-17" width={pillW} height="34" rx="17" fill="#1f1b16" fillOpacity=".86" stroke="#f6d365" strokeWidth="2" />
                  <text y="6" textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize="20" fontWeight="600" fill="#fef3c7">{text}</text>
                </g>
              )
            })}
            {measurePoints.map((point, index) => (
              <g key={`pt-${index}`} transform={`translate(${xAt(point)},${yAt(point)})`}>
                <circle r="13" fill="#1f1b16" stroke="#f6d365" strokeWidth="3.5" />
                <text y="5" textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize="16" fontWeight="700" fill="#fef3c7">{index + 1}</text>
              </g>
            ))}
          </g>
        )}
      </svg>
      {focused && marqueeDraft && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-30 border-2 border-dashed border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green)/0.14)] shadow-sm"
          style={{
            left: `${Math.min(marqueeDraft.start.x, marqueeDraft.current.x) * 100}%`,
            top: `${Math.min(marqueeDraft.start.y, marqueeDraft.current.y) * 100}%`,
            width: `${Math.abs(marqueeDraft.current.x - marqueeDraft.start.x) * 100}%`,
            height: `${Math.abs(marqueeDraft.current.y - marqueeDraft.start.y) * 100}%`,
          }}
        />
      )}
      {focused && tool === 'Marquee' && marqueeBounds && !marqueeDraft && (
        <div
          role="region"
          aria-label={`Selected group of ${activeMarqueeFeatures.length} items. Drag to move together.`}
          onPointerDown={startMarqueeGroupDrag}
          className="pointer-events-auto absolute z-30 cursor-move border-2 border-dashed border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green)/0.07)] shadow-sm transition-colors hover:bg-[hsl(var(--brand-green)/0.12)] active:cursor-grabbing"
          style={{
            left: `${(marqueeBounds.minX + (marqueeDragOffset?.dx ?? 0)) * 100}%`,
            top: `${(marqueeBounds.minY + (marqueeDragOffset?.dy ?? 0)) * 100}%`,
            width: `${Math.max(0.008, marqueeBounds.maxX - marqueeBounds.minX) * 100}%`,
            height: `${Math.max(0.008, marqueeBounds.maxY - marqueeBounds.minY) * 100}%`,
          }}
        />
      )}
      {focused && !tool && !moving && !stampId && selected && isAtlasPath(selected.tool) && (
        <PathPointEditor
          points={editingPathPoints ?? selected.points}
          closed={selectedPathClosed}
          selectedVertex={vertex}
          minPoints={selectedMinPoints}
          onSelectVertex={setVertex}
          onPreviewPoints={setEditingPathPoints}
          onCommitPoints={commitPathPoints}
          onDeleteVertex={deletePathVertex}
        />
      )}
    </>,
    placementPreview: previewAsset ? point => {
      const visuals = stampBlendVisuals(surfaceAt(point), previewAsset.category, stampBlend / 100, stampOrder, undefined, previewAsset.id)
      return (
        <img src={previewAsset.url} alt="" draggable={false}
          className="absolute h-auto"
          style={{
            left: `${point.x * 100}%`,
            top: `${point.y * 100}%`,
            width: `${stampWidthFraction(previewAsset, stampScale) * 100}%`,
            opacity: Math.max(.25, stampOpacity / 100 * .65 * visuals.submergedOpacity),
            filter: visuals.filter,
            WebkitMaskImage: visuals.maskImage,
            maskImage: visuals.maskImage,
            transform: `translate(-50%, -50%) rotate(${stampAngle}deg)${stampFlipX ? ' scaleX(-1)' : ''}`,
          }} />
      )
    } : focused && tool === 'Ruler' ? point => {
      const lastPoint = measurePoints[measurePoints.length - 1]
      const liveSegKm = lastPoint ? measureSegmentKm(lastPoint, point, mapScale.widthKm, mapWidth / mapHeight) : 0
      const runningKm = measured.totalKm + liveSegKm
      return (
        <>
          {lastPoint && (
            <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${mapWidth} ${mapHeight}`} preserveAspectRatio="none">
              <line
                x1={xAt(lastPoint)} y1={yAt(lastPoint)}
                x2={xAt(point)} y2={yAt(point)}
                stroke="#f6d365" strokeWidth="3.5" strokeDasharray="12 10" strokeLinecap="round" opacity=".9"
              />
            </svg>
          )}
          {lastPoint && (
            <div
              className="pointer-events-none absolute z-30 -translate-x-1/2 translate-y-3 whitespace-nowrap rounded-full border border-[#f6d365]/60 bg-[#1f1b16]/90 px-2.5 py-1 text-[11px] font-medium tabular-nums text-[#fef3c7] shadow-lg"
              style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
            >
              +{formatDistance(liveSegKm, mapScale.unit)}
              {measurePoints.length > 1 ? ` · Total ${formatDistance(runningKm, mapScale.unit)}` : ''}
            </div>
          )}
        </>
      )
    } : undefined,
    viewportOverlay: mapScale.showScaleBar ? metrics => {
      const bar = computeScaleBar(metrics.width, mapScale.widthKm, mapScale.unit)
      return (
        <div
          className="pointer-events-none absolute bottom-4 left-4 flex flex-col gap-1 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.92)] px-2.5 py-1.5 shadow-md backdrop-blur-sm"
          aria-label={`Map scale bar: ${bar.label}`}
        >
          <div className="flex items-center justify-between text-[10px] font-medium tabular-nums text-surface-300" style={{ width: bar.pixelWidth }}>
            <span>0</span>
            <span>{bar.halfLabel}</span>
            <span>{bar.label}</span>
          </div>
          <div className="flex h-1.5 overflow-hidden rounded-sm border border-[hsl(var(--studio-edge))]" style={{ width: bar.pixelWidth }}>
            <span className="h-full flex-1 bg-surface-200" />
            <span className="h-full flex-1 bg-surface-950" />
          </div>
        </div>
      )
    } : undefined,
    onEditPoint: focused ? onEditPoint : undefined,
    onCanvasClick: focused && !tool && !moving && !stampId && !appendingPath ? handleCanvasClick : undefined,
    onCanvasContextMenu: focused ? handleCanvasContextMenu : undefined,
    brush: focused && isPainting
      ? { diameter: tool === 'Shape brush' ? 0 : brushSize, start: startStroke, move: extendStroke, finish: finishStroke, cancel: cancelStroke }
      : focused && tool === 'Marquee'
        ? { diameter: 0, start: startMarquee, move: extendMarquee, finish: finishMarquee, cancel: cancelMarquee }
        : focused && freehand ? { diameter: 0, start: point => {
          pathStroke.current = [point]
          setPoints([point])
        }, move: extendPathStroke, finish: finishPathStroke, cancel: cancelPathStroke } : undefined,
    hideImage: focused && hideImage,
    hidePins: focused && hidePins,
  })

  return <>
    {focused ? (
      <MapTopBar
        exitButtonRef={exitButton}
        mapName={mapName}
        canUndo={Boolean(past.length && !draft && !pathStroke.current)}
        canRedo={Boolean(future.length && !draft && !pathStroke.current)}
        inspectorOpen={layersOpen}
        error={error}
        saveStatus={saveStatus}
        exportingPng={exportingPng}
        onRetrySave={() => { void flushPendingSave() }}
        onExit={() => { void exit() }}
        onUndo={undo}
        onRedo={redo}
        onToggleInspector={() => setLayersOpen(current => !current)}
        onOpenDraftImport={() => setDraftImportOpen(true)}
        onExportPng={() => void handleExportPng()}
      />
    ) : (
      <div className="studio-chapter-toolbar flex min-h-[44px] shrink-0 flex-wrap items-center gap-2 px-3 py-1.5">
        {viewerControls}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {error && <span role="alert" className="text-xs font-medium text-danger-500">{error}</span>}
          <Button
            variant="secondary"
            size="sm"
            className="h-8"
            title="Import a draft sketch or map image and convert it into editable layers"
            onClick={() => { if (features || persist([])) setDraftImportOpen(true) }}
          >
            <Wand2 className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" aria-hidden="true" />
            <span>Draft to Map</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="h-8"
            disabled={exportingPng}
            title="Export high-resolution 3840×1920 PNG"
            onClick={() => void handleExportPng()}
          >
            {exportingPng ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{exportingPng ? 'Exporting…' : 'Export PNG'}</span>
          </Button>
          <Button
            ref={enterButton}
            variant="primary"
            size="sm"
            className="h-8"
            onClick={() => { if (features || persist([])) { chooseTool(''); onEdit() } }}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit Map</span>
          </Button>
        </div>
      </div>
    )}

    <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
      {focused && (
        <MapToolRail
          activeTool={tool}
          moving={moving}
          onSelectTool={value => {
            chooseTool(value as any)
            if (value) {
              setLayersOpen(true)
              setInspectorTab('tool')
            }
          }}
        />
      )}

      <div ref={mapWorkspaceRef} className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {focused && (pathTool || moving || tool || (selected && isAtlasPath(selected.tool))) && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-20 flex max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.95)] px-3 py-1.5 text-xs shadow-lg backdrop-blur-md">
            <span role="status" className="pointer-events-auto truncate text-surface-300">
              {appendingPath && selected && isAtlasPath(selected.tool)
                ? 'Click map to extend path'
                : !moving && !tool && selected && isAtlasPath(selected.tool)
                  ? `Editing ${selected.name || selected.tool} · Drag points, + insert, Alt+click delete`
                  : moving
                    ? insertingPoint
                      ? 'Click segment to insert point'
                      : 'Click new position'
                    : isErasing
                      ? 'Drag to paint background over terrain'
                      : isScattering
                        ? brushHint || `Drag over painted land to scatter ${scatterIds.length === 1 ? (stampsById.get(scatterIds[0])?.label ?? 'stamp') : scatterIds.length > 1 ? `${scatterIds.length} selected stamps` : (activeStampCategory?.label.toLowerCase() ?? 'stamps')}`
                        : isPainting
                          ? brushHint || (tool === 'Edge brush' ? 'Drag from shoreline to refine edge' : tool === 'Shape brush' ? 'Drag to size shape' : paintsWater ? 'Drag to paint water or carve coastline' : biomeLock ? 'Drag over land to paint biome' : 'Drag to paint land')
                          : tool === 'Marquee'
                            ? activeMarqueeFeatures.length > 0
                              ? `${activeMarqueeFeatures.length} selected · Drag box to move (Shift+drag to add)`
                              : 'Drag rectangle to select stamps & labels'
                            : tool === 'Ruler'
                            ? measurePoints.length > 1
                              ? `Measured: ${formatDistance(measured.totalKm, mapScale.unit)}`
                              : measurePoints.length === 1
                                ? 'Click next point on map'
                                : 'Click point A on map to measure'
                            : pathTool
                              ? freehand
                                ? 'Drag to draw path'
                                : 'Click map to place path points'
                              : stampCategory
                                ? stampId ? 'Click map to place stamp' : 'Select a stamp on the right'
                                : 'Click map to place'}
            </span>
            {tool === 'Marquee' && activeMarqueeFeatures.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={duplicateMarqueeSelection}
                  title="Duplicate group (Ctrl+D)"
                  className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] text-surface-200 hover:bg-surface-850"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={deleteMarqueeSelection}
                  title="Delete selected (Delete)"
                  className="pointer-events-auto shrink-0 rounded-full border border-danger-500/35 px-2 py-0.5 text-[11px] text-danger-500 hover:bg-danger-500/10"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setMarqueeIds([])}
                  className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] text-surface-300 hover:bg-surface-850 hover:text-surface-100"
                >
                  Clear
                </button>
              </>
            )}
            {tool === 'Ruler' && measurePoints.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setMeasurePoints(current => current.slice(0, -1))}
                  className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] text-surface-300 hover:bg-surface-850 hover:text-surface-100"
                >
                  Undo point
                </button>
                <button
                  type="button"
                  onClick={() => setMeasurePoints([])}
                  className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] text-surface-300 hover:bg-surface-850 hover:text-surface-100"
                >
                  Clear
                </button>
              </>
            )}
            {(tool === 'Land brush' || tool === 'Shape brush' || tool === 'Edge brush') && !(tool === 'Land brush' && biomeLock) && (
              <button
                type="button"
                onClick={() => setSubtract(current => !current)}
                title="Toggle Add / Carve (X)"
                className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2.5 py-0.5 text-[11px] font-medium text-surface-200 hover:bg-surface-850"
              >
                {subtract ? 'Carving water (X)' : 'Adding land (X)'}
              </button>
            )}
            {pathTool && !freehand && (
              <button
                type="button"
                className="pointer-events-auto shrink-0 rounded-full bg-[hsl(var(--brand-green))] px-2.5 py-0.5 text-[11px] font-medium text-white dark:text-surface-950 disabled:opacity-45"
                disabled={points.length < (pathTool === 'Land' || (pathTool === 'Border' && (atlasStyle?.closed || atlasStyle?.fill)) ? 3 : 2)}
                onClick={() => addFeature(pathTool, points)}
              >
                Finish {pathTool.toLowerCase()}
              </button>
            )}
            {stampCategory && stampId && !isScattering && (
              <>
                <button
                  type="button"
                  onClick={() => setStampAngle(current => normalizeStampAngle(current - 15))}
                  title="Rotate -15° (,)"
                  className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] text-surface-200 hover:bg-surface-850"
                >
                  -15°
                </button>
                <button
                  type="button"
                  onClick={() => setStampAngle(0)}
                  title="Reset rotation (0)"
                  className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] tabular-nums text-surface-200 hover:bg-surface-850"
                >
                  {stampAngle}°
                </button>
                <button
                  type="button"
                  onClick={() => setStampAngle(current => normalizeStampAngle(current + 15))}
                  title="Rotate +15° (.)"
                  className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] text-surface-200 hover:bg-surface-850"
                >
                  +15°
                </button>
                <button
                  type="button"
                  onClick={() => setStampFlipX(current => !current)}
                  title="Flip horizontally (F)"
                  aria-pressed={stampFlipX}
                  className={cn(
                    'pointer-events-auto shrink-0 rounded-full border px-2 py-0.5 text-[11px]',
                    stampFlipX
                      ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                      : 'border-[hsl(var(--studio-edge))] text-surface-200 hover:bg-surface-850'
                  )}
                >
                  Flip
                </button>
              </>
            )}
            {!tool && !moving && selected && isAtlasPath(selected.tool) && (
              <>
                <button
                  type="button"
                  aria-pressed={appendingPath}
                  onClick={() => setAppendingPath(current => !current)}
                  className={cn(
                    'pointer-events-auto shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                    appendingPath
                      ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                      : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-200 hover:bg-surface-850'
                  )}
                >
                  Continue path
                </button>
                {appendingPath && selected.points.length > selectedMinPoints && (
                  <button
                    type="button"
                    onClick={() => update({ points: selected.points.slice(0, -1) })}
                    className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] text-surface-300 hover:bg-surface-850 hover:text-surface-100"
                  >
                    Undo point
                  </button>
                )}
                {!appendingPath && vertex !== null && (
                  <button
                    type="button"
                    disabled={selected.points.length <= selectedMinPoints}
                    onClick={() => deletePathVertex(vertex)}
                    className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] text-surface-300 hover:bg-surface-850 hover:text-surface-100 disabled:opacity-45"
                  >
                    Delete point
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              className="pointer-events-auto shrink-0 rounded-full border border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] text-surface-300 hover:bg-surface-850 hover:text-surface-100"
              onClick={() => {
                if (tool || moving || stampId) chooseTool('')
                else if (appendingPath) setAppendingPath(false)
                else {
                  setSelectedId('')
                  setVertex(null)
                  setEditingPathPoints(null)
                }
              }}
            >
              Done
            </button>
          </div>
        )}
        {canvas}
      </div>

      {focused && layersOpen && (
        <MapInspector
          inspectorTab={inspectorTab}
          onTabChange={setInspectorTab}
          tool={tool}
          chooseTool={chooseTool}
          isPainting={isPainting}
          isScattering={isScattering}
          isErasing={isErasing}
          isSmartBrush={isSmartBrush}
          paintsWater={paintsWater}
          moving={moving}
          setMoving={setMoving}
          insertingPoint={insertingPoint}
          setInsertingPoint={setInsertingPoint}
          vertex={vertex}
          setVertex={setVertex}
          subtract={subtract}
          setSubtract={setSubtract}
          biomeLock={biomeLock}
          setBiomeLock={setBiomeLock}
          shape={shape}
          setShape={setShape}
          brushSize={brushSize}
          setBrushSize={setBrushSize}
          opacity={opacity}
          setOpacity={setOpacity}
          roughness={roughness}
          setRoughness={setRoughness}
          smooth={smooth}
          setSmooth={setSmooth}
          smartTerrain={smartTerrain}
          setSmartTerrain={setSmartTerrain}
          generateTerrain={generateTerrain}
          setGenerateTerrain={setGenerateTerrain}
          smartTextureScale={smartTextureScale}
          setSmartTextureScale={setSmartTextureScale}
          textureScale={textureScale}
          setTextureScale={setTextureScale}
          terrainBlend={terrainBlend}
          setTerrainBlend={setTerrainBlend}
          rotation={rotation}
          setRotation={setRotation}
          terrainName={terrainName}
          setTerrainName={setTerrainName}
          waterName={waterName}
          setWaterName={setWaterName}
          recentTextures={recentTextures}
          fillMap={fillMap}
          forestDensity={forestDensity}
          setForestDensity={setForestDensity}
          forestVariation={forestVariation}
          setForestVariation={setForestVariation}
          scatterSize={scatterSize}
          setScatterSize={setScatterSize}
          stampMode={stampMode}
          setStampMode={mode => {
            setStampMode(mode)
            setBrushHint('')
            if (mode === 'scatter' && scatterIds.length === 0 && stampId) {
              setScatterIds([stampId])
            }
          }}
          scatterIds={scatterIds}
          onToggleScatterId={id => {
            setScatterIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
          }}
          onClearScatterIds={() => setScatterIds([])}
          worldPack={worldPack}
          setWorldPack={setWorldPack}
          brushHint={brushHint}
          stampCategory={stampCategory}
          activeStampCategory={activeStampCategory}
          stampId={stampId}
          setStampId={setStampId}
          stampScale={stampScale}
          setStampScale={setStampScale}
          stampAngle={stampAngle}
          setStampAngle={setStampAngle}
          stampFlipX={stampFlipX}
          setStampFlipX={setStampFlipX}
          stampOpacity={stampOpacity}
          setStampOpacity={setStampOpacity}
          stampBlend={stampBlend}
          setStampBlend={setStampBlend}
          stampOrder={stampOrder}
          setStampOrder={setStampOrder}
          atlasTool={atlasTool}
          atlasStyle={atlasStyle}
          pathMode={pathMode}
          setPathMode={setPathMode}
          cancelPathStroke={cancelPathStroke}
          updatePathStyle={(targetTool, patch) => setPathStyles(current => ({ ...current, [targetTool]: { ...current[targetTool], ...patch } }))}
          hasImage={hasImage}
          hideImage={hideImage}
          setHideImage={setHideImage}
          hidePins={hidePins}
          setHidePins={setHidePins}
          features={features}
          selected={selected}
          selectedId={selectedId}
          selectLayer={selectLayer}
          toggleLayerVisibility={(id, visible) => {
            if (features) save(features.map(item => item.id === id ? { ...item, hidden: !visible } : item))
          }}
          setLayersVisibility={setLayersVisibility}
          deleteLayer={deleteLayer}
          deleteLayers={deleteLayers}
          onLayerContextMenu={(featureId, screen) => {
            setSelectedId(featureId)
            setContextMenu({ featureId, x: screen.x, y: screen.y })
          }}
          updateFeature={patch => update(patch as Partial<Feature>)}
          reorderStamp={reorderStamp}
          duplicateSelectedStamp={() => {
            if (!selected || !selected.stampId) return
            const { x, y } = selected.points[0]
            saveStamp(selected.stampId, { x: x > .95 ? x - .025 : x + .025, y: y > .95 ? y - .025 : y + .025 }, selected)
          }}
          draftActive={Boolean(draft)}
          appendingPath={appendingPath}
          setAppendingPath={setAppendingPath}
          mapScale={mapScale}
          updateMapScale={updateMapScale}
          measurePoints={measurePoints}
          onUndoMeasurePoint={() => setMeasurePoints(current => current.slice(0, -1))}
          onClearMeasure={() => setMeasurePoints([])}
          marqueeFeatures={activeMarqueeFeatures}
          onClearMarquee={() => setMarqueeIds([])}
          onDuplicateMarquee={duplicateMarqueeSelection}
          onDeleteMarquee={deleteMarqueeSelection}
          onScaleMarqueeRelative={scaleMarqueeSelectionRelative}
          onSetMarqueeScale={setMarqueeSelectionScale}
          onSetMarqueeOpacity={setMarqueeSelectionOpacity}
          onSetMarqueeOrder={setMarqueeSelectionOrder}
          onFlipMarquee={flipMarqueeSelection}
          onToggleMarqueeVisibility={toggleMarqueeSelectionVisibility}
        />
      )}
    </div>

    {focused && contextMenu && (() => {
      const target = features?.find(feature => feature.id === contextMenu.featureId)
      if (!target) return null
      const patchFeature = (patch: Partial<Feature>) => {
        if (features) save(features.map(feature => feature.id === target.id ? { ...feature, ...patch } : feature))
      }
      return (
        <MapElementContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          feature={target}
          onClose={() => setContextMenu(null)}
          onDelete={() => deleteLayer(target.id)}
          onDuplicate={target.stampId ? () => {
            const { x, y } = target.points[0]
            saveStamp(target.stampId!, { x: x > .95 ? x - .025 : x + .025, y: y > .95 ? y - .025 : y + .025 }, target)
          } : undefined}
          onFlip={target.tool === 'Stamp' ? () => patchFeature({ flipX: !target.flipX }) : undefined}
          onRotate90={target.tool === 'Stamp' ? () => patchFeature({ angle: normalizeStampAngle(target.angle + 90) }) : undefined}
          onReorder={target.tool === 'Stamp' ? order => reorderFeature(target.id, order) : undefined}
          onToggleHide={() => patchFeature({ hidden: !target.hidden })}
          onEditPoints={isAtlasPath(target.tool) ? () => selectLayer(target.id) : undefined}
          onContinuePath={isAtlasPath(target.tool) ? () => {
            selectLayer(target.id)
            setAppendingPath(true)
          } : undefined}
          onMove={!target.brush && target.tool !== 'Stamp' && !isAtlasPath(target.tool) ? () => {
            selectLayer(target.id)
            setMoving(true)
          } : undefined}
        />
      )
    })()}

    <MapDraftImportModal
      isOpen={draftImportOpen}
      hasExistingLayers={Boolean(features?.length)}
      onClose={() => setDraftImportOpen(false)}
      onApply={(generated, mode, suggestedWidthKm) => {
        const baseFeatures = features ?? []
        const nextFeatures = mode === 'replace' ? generated : [...baseFeatures, ...generated]
        if (save(nextFeatures)) {
          if (suggestedWidthKm) updateMapScale({ widthKm: suggestedWidthKm })
          chooseTool('')
          setInspectorTab('layers')
          setLayersOpen(true)
          setDraftImportOpen(false)
          if (!focused) onEdit()
        }
      }}
    />
  </>
}
