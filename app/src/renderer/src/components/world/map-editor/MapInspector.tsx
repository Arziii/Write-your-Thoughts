import { BoxSelect, Check, CheckSquare, ChevronDown, ChevronRight, Copy, Droplets, Eye, EyeOff, FlipHorizontal2, FolderTree, Globe, Layers, Mountain, Pentagon, RotateCcw, RotateCw, Route, Ruler, Search, Shapes, Sliders, Square, Trash2, Trees, Type, Warehouse, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '../../../utils'
import { Switch } from '../../ui/primitives'
import AtlasPathControls from './AtlasPathControls'
import { roadTextureUrls } from './atlasPathPaint'
import { isAtlasPath, pathSettings } from './atlasPaths'
import type { AtlasPathSettings, AtlasPathTool } from './atlasPaths'
import { stampAssets, stampCategories, stampCredits, stampsById, worldStampCategories } from './mapStampAssets'
import { resolveTerrainName, terrainTextures, waterTextures } from './terrainAssets'
import { MAX_ROUGHNESS } from './terrainBlend'
import type { TerrainBlendSettings, TerrainShape as Shape } from './terrainBlend'
import type { MapPoint } from './MapCanvas'
import {
  MAP_SCALE_PRESETS,
  UNIT_LABEL,
  calibrateWidthKm,
  estimateTravelTimes,
  formatDistance,
  formatNumber,
  fromKm,
  measurePathKm,
  toKm,
} from './mapScale'
import type { MapDistanceUnit, MapScaleConfig } from './mapScale'

export type InspectorFeature = {
  id: string
  tool: string
  points: MapPoint[]
  name: string
  size: number
  angle: number
  flipX?: boolean
  hidden?: boolean
  brush?: {
    diameter: number
    roughness: number
    smooth: boolean
    subtract: boolean
    clipToLand?: boolean
    water?: string
    eraser?: boolean
    opacity?: number
    terrain?: string
    generated?: boolean
    textureScale?: number
    rotation?: number
    shape?: Shape
    blend?: TerrainBlendSettings
  }
  stampId?: string
  opacity?: number
  blend?: number
  addedOrder?: number
  stampOrder?: 'auto' | 'front' | 'back'
  path?: Partial<AtlasPathSettings>
}

interface MapInspectorProps {
  inspectorTab: 'tool' | 'layers'
  onTabChange: (tab: 'tool' | 'layers') => void
  tool: string
  chooseTool: (next: any) => void
  isPainting: boolean
  isScattering: boolean
  isErasing: boolean
  isSmartBrush: boolean
  paintsWater: boolean
  moving: boolean
  setMoving: (moving: boolean) => void
  insertingPoint: boolean
  setInsertingPoint: (inserting: boolean) => void
  vertex: number | null
  setVertex: (vertex: number | null) => void
  subtract: boolean
  setSubtract: (subtract: boolean) => void
  biomeLock: boolean
  setBiomeLock: (lock: boolean) => void
  shape: Exclude<Shape, 'Fill' | 'Polygon'>
  setShape: (shape: Exclude<Shape, 'Fill' | 'Polygon'>) => void
  brushSize: number
  setBrushSize: (size: number) => void
  opacity: number
  setOpacity: (opacity: number) => void
  roughness: number
  setRoughness: (roughness: number) => void
  smooth: boolean
  setSmooth: (smooth: boolean) => void
  smartTerrain: boolean
  setSmartTerrain: (smart: boolean) => void
  generateTerrain: boolean
  setGenerateTerrain: (gen: boolean) => void
  smartTextureScale: number
  setSmartTextureScale: (scale: number) => void
  textureScale: number
  setTextureScale: (scale: number) => void
  terrainBlend: TerrainBlendSettings
  setTerrainBlend: (blend: TerrainBlendSettings) => void
  rotation: number
  setRotation: (rotation: number) => void
  terrainName: string
  setTerrainName: (name: string) => void
  waterName: string
  setWaterName: (name: string) => void
  recentTextures: string[]
  fillMap: () => void
  forestDensity: number
  setForestDensity: (density: number) => void
  forestVariation: number
  setForestVariation: (variation: number) => void
  scatterSize: number
  setScatterSize: (size: number) => void
  stampMode: 'single' | 'scatter'
  setStampMode: (mode: 'single' | 'scatter') => void
  scatterIds: string[]
  onToggleScatterId: (id: string) => void
  onClearScatterIds: () => void
  worldPack: string
  setWorldPack: (pack: string) => void
  brushHint: string
  stampCategory: string | null
  activeStampCategory?: { id: string; label: string }
  stampId: string
  setStampId: (id: string) => void
  stampScale: number
  setStampScale: (scale: number) => void
  stampAngle: number
  setStampAngle: (angle: number) => void
  stampFlipX: boolean
  setStampFlipX: (flip: boolean) => void
  stampOpacity: number
  setStampOpacity: (opacity: number) => void
  stampBlend: number
  setStampBlend: (blend: number) => void
  stampOrder: 'auto' | 'front' | 'back'
  setStampOrder: (order: 'auto' | 'front' | 'back') => void
  atlasTool: AtlasPathTool | null
  atlasStyle?: AtlasPathSettings
  pathMode: 'points' | 'freehand'
  setPathMode: (mode: 'points' | 'freehand') => void
  cancelPathStroke: () => void
  updatePathStyle: (tool: AtlasPathTool, patch: Partial<AtlasPathSettings>) => void
  hasImage: boolean
  hideImage: boolean
  setHideImage: (hide: boolean) => void
  hidePins: boolean
  setHidePins: (hide: boolean) => void
  features: InspectorFeature[] | null
  selected: InspectorFeature | undefined
  selectedId: string
  selectLayer: (id: string) => void
  toggleLayerVisibility: (id: string, visible: boolean) => void
  setLayersVisibility: (ids: string[], visible: boolean) => void
  deleteLayer: (id: string) => void
  deleteLayers: (ids: string[]) => void
  onLayerContextMenu?: (featureId: string, screen: { x: number; y: number }) => void
  updateFeature: (patch: Partial<InspectorFeature>) => void
  reorderStamp: (direction: 'auto' | 'front' | 'back') => void
  duplicateSelectedStamp: () => void
  draftActive: boolean
  appendingPath: boolean
  setAppendingPath: (appending: boolean) => void
  mapScale: MapScaleConfig
  updateMapScale: (patch: Partial<MapScaleConfig>) => void
  measurePoints: MapPoint[]
  onUndoMeasurePoint: () => void
  onClearMeasure: () => void
  marqueeFeatures: InspectorFeature[]
  onClearMarquee: () => void
  onDuplicateMarquee: () => void
  onDeleteMarquee: () => void
  onScaleMarqueeRelative: (factor: number) => void
  onSetMarqueeScale: (size: number) => void
  onSetMarqueeOpacity: (opacityPct: number) => void
  onSetMarqueeOrder: (order: 'auto' | 'front' | 'back') => void
  onFlipMarquee: () => void
  onToggleMarqueeVisibility: (visible: boolean) => void
}

const controlClass =
  'rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950 px-2 py-1 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none disabled:opacity-50'

function normalizeAngle(deg: number) {
  const n = ((Math.round(deg) + 180) % 360 + 360) % 360 - 180
  return n === -180 ? 180 : n === 0 ? 0 : n
}

function StampRotationControl({
  angle,
  flipX,
  onChangeAngle,
  onToggleFlip,
  onReset,
}: {
  angle: number
  flipX: boolean
  onChangeAngle: (angle: number) => void
  onToggleFlip: () => void
  onReset: () => void
}) {
  const rounded = Math.round(angle)
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1">
          <RotateCw className="h-3 w-3 text-surface-400" aria-hidden="true" />
          Rotation
        </span>
        <div className="flex items-center gap-2">
          <output className="tabular-nums">{rounded}°</output>
          {(rounded !== 0 || flipX) && (
            <button
              type="button"
              onClick={onReset}
              className="text-[10px] font-medium text-[hsl(var(--brand-green))] hover:underline"
            >
              Reset
            </button>
          )}
        </div>
      </div>
      <input
        type="range"
        min="-180"
        max="180"
        step="1"
        value={normalizeAngle(rounded)}
        aria-label="Stamp rotation"
        onChange={event => onChangeAngle(event.target.valueAsNumber)}
        className="w-full accent-[hsl(var(--brand-green))]"
      />
      <div className="grid grid-cols-5 gap-1">
        {([-45, -15, 15, 45] as const).map(delta => (
          <button
            key={delta}
            type="button"
            onClick={() => onChangeAngle(normalizeAngle(rounded + delta))}
            className="rounded border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] py-1 text-[10px] font-medium tabular-nums text-surface-300 hover:bg-surface-850 hover:text-surface-100"
          >
            {delta > 0 ? `+${delta}°` : `${delta}°`}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={flipX}
          title="Flip horizontally (F)"
          onClick={onToggleFlip}
          className={cn(
            'flex items-center justify-center gap-1 rounded border py-1 text-[10px] font-medium transition-colors',
            flipX
              ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
              : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-300 hover:bg-surface-850 hover:text-surface-100'
          )}
        >
          <FlipHorizontal2 className="h-3 w-3" aria-hidden="true" />
          Flip
        </button>
      </div>
    </div>
  )
}

const stampScalePresets = [10, 25, 50, 100, 200] as const

function StampScaleControl({ scale, onChange, controlClass, idKey = 'stamp-scale' }: {
  scale: number
  onChange: (nextScale: number) => void
  controlClass: string
  idKey?: string
}) {
  const pct = Math.max(5, Math.min(400, Math.round(scale * 100)))
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>Stamp scale</span>
        <div className="flex items-center gap-1">
          <input
            key={`${idKey}:${pct}`}
            className={cn(controlClass, 'w-16 text-right tabular-nums')}
            type="number"
            min={5}
            max={400}
            step={1}
            aria-label="Stamp scale percentage"
            defaultValue={pct}
            onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
            onBlur={event => {
              const input = event.currentTarget
              const raw = Number.isFinite(input.valueAsNumber) ? Math.round(input.valueAsNumber) : pct
              const clamped = Math.max(5, Math.min(400, raw))
              input.value = String(clamped)
              if (clamped !== pct) onChange(clamped / 100)
            }}
          />
          <span className="text-[11px] text-surface-400">%</span>
        </div>
      </div>
      <input
        type="range"
        min={5}
        max={400}
        step={1}
        value={pct}
        aria-label="Stamp scale"
        onChange={event => onChange(event.target.valueAsNumber / 100)}
        className="w-full accent-[hsl(var(--brand-green))]"
      />
      <div className="grid grid-cols-5 gap-1">
        {stampScalePresets.map(preset => {
          const active = pct === preset
          return (
            <button
              key={preset}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(preset / 100)}
              className={cn(
                'rounded border py-0.5 text-[10px] font-medium tabular-nums transition-colors',
                active
                  ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                  : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-300 hover:bg-surface-850 hover:text-surface-100'
              )}
            >
              {preset}%
            </button>
          )
        })}
      </div>
    </div>
  )
}

function LayerThumbnail({ feature }: { feature: InspectorFeature }) {
  if (feature.stampId) {
    const asset = stampsById.get(feature.stampId)
    if (asset) {
      return <img src={asset.url} alt="" className="h-4 w-4 shrink-0 rounded-sm bg-[#efe3c8] object-contain p-0.5" />
    }
  }
  if (feature.brush) {
    if (feature.brush.subtract) {
      const waterTile = feature.brush.water ? waterTextures.find(t => t.name === feature.brush?.water) : undefined
      if (waterTile) {
        return <img src={waterTile.url} alt="" className="h-4 w-4 shrink-0 rounded-sm border border-[hsl(var(--studio-edge))] object-cover" />
      }
      return <span className="h-4 w-4 shrink-0 rounded-sm border border-[hsl(var(--studio-edge))] bg-[#225b80]" aria-hidden="true" />
    }
    const tile = terrainTextures.find(t => t.name === resolveTerrainName(feature.brush?.terrain))
    if (tile) {
      return <img src={tile.url} alt="" className="h-4 w-4 shrink-0 rounded-sm border border-[hsl(var(--studio-edge))] object-cover" />
    }
    return <span className="h-4 w-4 shrink-0 rounded-sm border border-[hsl(var(--studio-edge))] bg-[#c2ab74]" aria-hidden="true" />
  }
  if (feature.tool === 'Route') {
    const routeSettings = pathSettings(feature)
    const sampleUrl = routeSettings.terrainMode === 'manual' ? roadTextureUrls[routeSettings.texture] : undefined
    if (sampleUrl) {
      return <img src={sampleUrl} alt="" className="h-4 w-6 shrink-0 rounded-sm border border-[hsl(var(--studio-edge))] bg-[#c6be9f] object-cover object-center" />
    }
  }
  const Icon =
    feature.tool === 'River' ? Droplets
      : feature.tool === 'Route' ? Route
        : feature.tool === 'Border' ? BoxSelect
          : feature.tool === 'Land' ? Pentagon
            : feature.tool === 'Label' ? Type
              : feature.tool === 'Mountain' ? Mountain
                : feature.tool === 'Forest' ? Trees
                  : feature.tool === 'Town' ? Warehouse
                    : Shapes
  return <Icon className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--brand-green))]" aria-hidden="true" />
}

const brushSizePresets = [
  { label: 'S', value: 48, dot: 'h-1.5 w-1.5' },
  { label: 'M', value: 120, dot: 'h-2.5 w-2.5' },
  { label: 'L', value: 240, dot: 'h-3.5 w-3.5' },
  { label: 'XL', value: 420, dot: 'h-4 w-4' },
] as const

function BrushSizePresets({ value, onChange }: { value: number; onChange: (next: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-1.5" role="group" aria-label="Brush size presets">
      {brushSizePresets.map(preset => {
        const active = value === preset.value
        return (
          <button
            key={preset.label}
            type="button"
            title={`${preset.label} (${preset.value}px)`}
            aria-label={`Size ${preset.label} (${preset.value})`}
            aria-pressed={active}
            onClick={() => onChange(preset.value)}
            className={cn(
              'flex h-7 flex-1 items-center justify-center rounded-md border transition-colors',
              active
                ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-400 hover:bg-surface-850 hover:text-surface-100'
            )}
          >
            <span className={cn('rounded-full bg-current', preset.dot)} aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}

const roughnessPresets = [
  { label: 'Smooth', value: 0 },
  { label: 'Gentle', value: 8 },
  { label: 'Natural', value: 20 },
  { label: 'Rugged', value: 36 },
] as const

function RoughnessControl({ value, onChange }: { value: number; onChange: (next: number) => void }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span>Roughness</span>
        <output className="tabular-nums">{value}</output>
      </div>
      <div className="grid grid-cols-4 gap-1" role="group" aria-label="Roughness presets">
        {roughnessPresets.map(preset => {
          const active = value === preset.value
          return (
            <button
              key={preset.label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(preset.value)}
              className={cn(
                'rounded border py-1 text-[10px] font-medium transition-colors',
                active
                  ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                  : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-400 hover:bg-surface-850 hover:text-surface-100'
              )}
            >
              {preset.label}
            </button>
          )
        })}
      </div>
      <input
        type="range"
        min="0"
        max={MAX_ROUGHNESS}
        value={value}
        aria-label="Roughness"
        onChange={event => onChange(Number(event.target.value))}
        className="w-full accent-[hsl(var(--brand-green))]"
      />
    </div>
  )
}

function RulerInspector({
  mapScale,
  updateMapScale,
  measurePoints,
  onUndoMeasurePoint,
  onClearMeasure,
}: {
  mapScale: MapScaleConfig
  updateMapScale: (patch: Partial<MapScaleConfig>) => void
  measurePoints: MapPoint[]
  onUndoMeasurePoint: () => void
  onClearMeasure: () => void
}) {
  const [widthInput, setWidthInput] = useState(() => String(Math.round(fromKm(mapScale.widthKm, mapScale.unit) * 100) / 100))
  const [calibrateInput, setCalibrateInput] = useState('')

  useEffect(() => {
    const val = fromKm(mapScale.widthKm, mapScale.unit)
    setWidthInput(String(val >= 100 ? Math.round(val) : Number(val.toFixed(2))))
  }, [mapScale.widthKm, mapScale.unit])

  const measured = measurePathKm(measurePoints, mapScale.widthKm)
  const secondaryUnit: MapDistanceUnit = mapScale.unit === 'km' ? 'mi' : 'km'
  const travelTimes = estimateTravelTimes(measured.totalKm)
  const mapWidthDisplay = formatNumber(fromKm(mapScale.widthKm, mapScale.unit))
  const mapHeightDisplay = formatNumber(fromKm(mapScale.widthKm / 2, mapScale.unit))

  function commitMapWidth() {
    const num = Number(widthInput)
    if (Number.isFinite(num) && num > 0) {
      updateMapScale({ widthKm: toKm(num, mapScale.unit) })
    } else {
      const val = fromKm(mapScale.widthKm, mapScale.unit)
      setWidthInput(String(val >= 100 ? Math.round(val) : Number(val.toFixed(2))))
    }
  }

  function applyCalibration() {
    const num = Number(calibrateInput)
    const nextWidth = calibrateWidthKm(measurePoints, num, mapScale.unit)
    if (nextWidth) {
      updateMapScale({ widthKm: nextWidth })
      setCalibrateInput('')
    }
  }

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-semibold text-surface-100">
          <Ruler className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" aria-hidden="true" />
          Scale Ruler
        </span>
        {measurePoints.length > 0 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onUndoMeasurePoint}
              title="Undo last point (Backspace)"
              aria-label="Undo point"
              className="rounded border border-[hsl(var(--studio-edge))] px-1.5 py-0.5 text-[11px] text-surface-300 hover:bg-surface-850 hover:text-surface-100"
            >
              <RotateCcw className="inline h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onClearMeasure}
              title="Clear points (Esc)"
              className="rounded border border-[hsl(var(--studio-edge))] px-1.5 py-0.5 text-[11px] text-surface-300 hover:bg-surface-850 hover:text-surface-100"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Distance Readout Card */}
      <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3 space-y-2">
        {measurePoints.length < 2 ? (
          <p className="leading-relaxed text-surface-400">
            {measurePoints.length === 0
              ? 'Click points on the map to measure distance from point to point.'
              : 'Click another point on the map to finish this segment (or keep clicking to trace a route).'}
          </p>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-lg font-bold tabular-nums text-surface-50">
                {formatDistance(measured.totalKm, mapScale.unit)}
              </span>
              <span className="text-[11px] tabular-nums text-surface-400">
                {formatDistance(measured.totalKm, secondaryUnit)}
              </span>
            </div>
            {measured.segmentsKm.length > 1 && (
              <ul className="space-y-1 border-t border-[hsl(var(--studio-edge))] pt-2 text-[11px] text-surface-400">
                {measured.segmentsKm.map((seg, index) => (
                  <li key={index} className="flex items-center justify-between tabular-nums">
                    <span>Point {index + 1} → {index + 2}</span>
                    <span className="font-medium text-surface-200">{formatDistance(seg, mapScale.unit)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {/* Fantasy Travel Times */}
      {measured.totalKm > 0 && (
        <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3 space-y-2">
          <p className="font-semibold text-surface-200">Estimated travel time</p>
          <div className="grid grid-cols-2 gap-1.5">
            {travelTimes.map(item => (
              <div key={item.label} className="rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950/60 px-2 py-1.5">
                <div className="text-[10px] text-surface-400">{item.label}</div>
                <div className="text-xs font-semibold tabular-nums text-surface-100">{item.duration}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* World Scale & Calibration */}
      <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-semibold text-surface-200">
            <Globe className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" aria-hidden="true" />
            World Scale
          </span>
          <select
            aria-label="Distance unit"
            className={controlClass}
            value={mapScale.unit}
            onChange={event => updateMapScale({ unit: event.target.value as MapDistanceUnit })}
          >
            <option value="km">km</option>
            <option value="mi">mi</option>
            <option value="leagues">leagues</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] text-surface-400">Presets</span>
          <div className="flex flex-wrap gap-1">
            {MAP_SCALE_PRESETS.map(preset => {
              const active = Math.abs(mapScale.widthKm - preset.widthKm) < 0.5
              return (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateMapScale({ widthKm: preset.widthKm })}
                  className={cn(
                    controlClass,
                    'px-2 py-1 text-[11px]',
                    active && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                  )}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>
        </div>

        <label className="grid gap-1">
          <div className="flex items-center justify-between">
            <span className="text-surface-400">Map width ({UNIT_LABEL[mapScale.unit]})</span>
          </div>
          <div className="flex gap-1.5">
            <input
              type="number"
              min="0.5"
              step="any"
              aria-label="Map width"
              className={cn(controlClass, 'min-w-0 flex-1 tabular-nums')}
              value={widthInput}
              onChange={event => setWidthInput(event.target.value)}
              onBlur={commitMapWidth}
              onKeyDown={event => { if (event.key === 'Enter') { commitMapWidth(); event.currentTarget.blur() } }}
            />
          </div>
          <span className="text-[10px] tabular-nums text-surface-500">
            Canvas area: {mapWidthDisplay} × {mapHeightDisplay} {UNIT_LABEL[mapScale.unit]}
          </span>
        </label>

        <div className="space-y-1.5 border-t border-[hsl(var(--studio-edge))] pt-2.5">
          <span className="text-[11px] text-surface-400">Set scale from measured line</span>
          <div className="flex gap-1.5">
            <input
              type="number"
              min="0.1"
              step="any"
              placeholder={measurePoints.length >= 2 ? `Known ${UNIT_LABEL[mapScale.unit]}` : 'Draw 2+ points'}
              aria-label="Known line distance"
              disabled={measurePoints.length < 2}
              className={cn(controlClass, 'min-w-0 flex-1 tabular-nums')}
              value={calibrateInput}
              onChange={event => setCalibrateInput(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter') applyCalibration() }}
            />
            <button
              type="button"
              disabled={measurePoints.length < 2 || !Number.isFinite(Number(calibrateInput)) || Number(calibrateInput) <= 0}
              onClick={applyCalibration}
              className={controlClass}
            >
              Apply
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between border-t border-[hsl(var(--studio-edge))] pt-2.5">
          <span className="text-surface-300">Show scale bar</span>
          <Switch
            checked={mapScale.showScaleBar}
            onCheckedChange={showScaleBar => updateMapScale({ showScaleBar })}
            aria-label="Show map scale bar"
          />
        </label>
      </div>
    </div>
  )
}

export default function MapInspector(props: MapInspectorProps) {
  const {
    inspectorTab, onTabChange, tool, chooseTool,
    isPainting, isScattering, isErasing, isSmartBrush, paintsWater,
    moving, setMoving, insertingPoint, setInsertingPoint, vertex, setVertex,
    subtract, setSubtract, biomeLock, setBiomeLock, shape, setShape, brushSize, setBrushSize, opacity, setOpacity,
    roughness, setRoughness, smooth, setSmooth, smartTerrain, setSmartTerrain,
    generateTerrain, setGenerateTerrain, smartTextureScale, setSmartTextureScale,
    textureScale, setTextureScale, terrainBlend, setTerrainBlend, rotation, setRotation,
    terrainName, setTerrainName, waterName, setWaterName, recentTextures, fillMap,
    forestDensity, setForestDensity, forestVariation, setForestVariation,
    scatterSize, setScatterSize, stampMode, setStampMode,
    scatterIds, onToggleScatterId, onClearScatterIds,
    worldPack, setWorldPack, brushHint,
    stampCategory, activeStampCategory, stampId, setStampId, stampScale, setStampScale,
    stampAngle, setStampAngle, stampFlipX, setStampFlipX,
    stampOpacity, setStampOpacity, stampBlend, setStampBlend, stampOrder, setStampOrder,
    atlasTool, atlasStyle, pathMode, setPathMode, cancelPathStroke, updatePathStyle,
    hasImage, hideImage, setHideImage, hidePins, setHidePins,
    features, selected, selectedId, selectLayer, toggleLayerVisibility, setLayersVisibility, deleteLayer, deleteLayers, onLayerContextMenu,
    updateFeature, reorderStamp, duplicateSelectedStamp, draftActive, appendingPath, setAppendingPath,
    mapScale, updateMapScale, measurePoints, onUndoMeasurePoint, onClearMeasure,
    marqueeFeatures, onClearMarquee, onDuplicateMarquee, onDeleteMarquee,
    onScaleMarqueeRelative, onSetMarqueeScale, onSetMarqueeOpacity,
    onSetMarqueeOrder, onFlipMarquee, onToggleMarqueeVisibility,
  } = props

  const [stampSearch, setStampSearch] = useState('')
  const [layerSearch, setLayerSearch] = useState('')
  const [layerTypeFilter, setLayerTypeFilter] = useState<'all' | 'terrain' | 'paths' | 'stamps' | 'labels'>('all')
  const [groupLayers, setGroupLayers] = useState(false)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const [bulkMode, setBulkMode] = useState(false)
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    if (!features) {
      setCheckedIds(new Set())
      return
    }
    const existing = new Set(features.map(feature => feature.id))
    setCheckedIds(current => {
      let changed = false
      const next = new Set<string>()
      for (const id of current) {
        if (existing.has(id)) next.add(id)
        else changed = true
      }
      return changed ? next : current
    })
  }, [features])
  const activeTerrain = resolveTerrainName(terrainName)
  const waterTexture = waterTextures.find(t => t.name === waterName)
  const selectedPath = selected && isAtlasPath(selected.tool) ? selected : undefined
  const selectedSettings = selectedPath && pathSettings(selectedPath, features?.indexOf(selectedPath))
  const isPathTool = (t: string) => ['Land', 'River', 'Border', 'Route'].includes(t)
  const worldPackIds = new Set<string>(worldStampCategories.map(category => category.id))
  const categoryLabelById = new Map<string, string>(stampCategories.map(category => [category.id, category.label]))
  const normalizedSearch = stampSearch.trim().toLowerCase()
  const visibleStamps = stampCategory === 'world'
    ? stampAssets.filter(asset => {
        if (!worldPackIds.has(asset.category)) return false
        if (worldPack !== 'all' && asset.category !== worldPack) return false
        if (!normalizedSearch) return true
        const categoryLabel = categoryLabelById.get(asset.category) ?? asset.category
        return (
          asset.label.toLowerCase().includes(normalizedSearch) ||
          asset.id.toLowerCase().includes(normalizedSearch) ||
          categoryLabel.toLowerCase().includes(normalizedSearch)
        )
      })
    : stampAssets.filter(asset => asset.category === stampCategory)

  return (
    <aside
      aria-label="Map inspector"
      className="studio-chapter-toolbar flex w-64 shrink-0 flex-col border-l border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-toolbar))]"
    >
      {/* Inspector Tabs */}
      <div role="tablist" aria-label="Inspector sections" className="grid grid-cols-2 border-b border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-header))] shrink-0">
        <button
          type="button"
          role="tab"
          aria-selected={inspectorTab === 'tool'}
          onClick={() => onTabChange('tool')}
          className={cn(
            'flex items-center justify-center gap-1.5 py-2 text-xs font-semibold transition-colors border-b-2',
            inspectorTab === 'tool'
              ? 'border-[hsl(var(--brand-green))] text-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg)/0.5)]'
              : 'border-transparent text-surface-400 hover:text-surface-100'
          )}
        >
          <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
          Tool
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={inspectorTab === 'layers'}
          onClick={() => onTabChange('layers')}
          className={cn(
            'flex items-center justify-center gap-1.5 py-2 text-xs font-semibold transition-colors border-b-2',
            inspectorTab === 'layers'
              ? 'border-[hsl(var(--brand-green))] text-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg)/0.5)]'
              : 'border-transparent text-surface-400 hover:text-surface-100'
          )}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          Layers ({features?.length ?? 0})
        </button>
      </div>

      {/* Inspector Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-4">
        {inspectorTab === 'tool' ? (
          <>
            {!tool && !stampCategory && (
              <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3.5 text-xs text-surface-400 space-y-2">
                <p className="font-semibold text-surface-200">Pan & Select Mode</p>
                <p className="leading-relaxed">Select a brush, path, or stamp on the left rail to start shaping your world.</p>
                <p className="text-[11px] text-surface-500">Tips: Hold <kbd className="rounded border border-[hsl(var(--studio-edge))] px-1">Space</kbd> + drag to pan while painting, or use <kbd className="rounded border border-[hsl(var(--studio-edge))] px-1">[</kbd> / <kbd className="rounded border border-[hsl(var(--studio-edge))] px-1">]</kbd> to resize.</p>
              </div>
            )}

            {tool === 'Marquee' && (() => {
              const count = marqueeFeatures.length
              const hasStamps = marqueeFeatures.some(f => f.tool === 'Stamp')
              const anyVisible = marqueeFeatures.some(f => !f.hidden)
              const avgScalePct = count
                ? Math.round((marqueeFeatures.reduce((sum, f) => sum + f.size, 0) / count) * 100)
                : 100
              const avgOpacityPct = count
                ? Math.round((marqueeFeatures.reduce((sum, f) => sum + (f.opacity ?? 1), 0) / count) * 100)
                : 100
              const stampOrders = new Set(marqueeFeatures.filter(f => f.tool === 'Stamp').map(f => f.stampOrder ?? 'auto'))
              const commonOrder = stampOrders.size === 1 ? ([...stampOrders][0] as 'auto' | 'front' | 'back') : 'auto'
              return (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-sm font-semibold text-surface-100">Rectangular Marquee</h3>
                    {count > 0 && (
                      <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2 py-0.5 text-[10px] font-medium tabular-nums text-[hsl(var(--brand-green))]">
                        {count} selected
                      </span>
                    )}
                  </div>

                  {count === 0 ? (
                    <div className="space-y-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3 text-surface-400">
                      <p className="leading-relaxed">
                        Drag a rectangle on the map to select multiple stamps and labels at once.
                      </p>
                      <p className="text-[11px] text-surface-500">
                        Hold <kbd className="rounded border border-[hsl(var(--studio-edge))] px-1">Shift</kbd> + drag to add to selection. Land and rivers stay untouched.
                      </p>
                    </div>
                  ) : (
                    <>
                      <p className="rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2.5 py-2 text-[11px] leading-snug text-surface-300">
                        Drag inside the dashed box on the map to move all {count} item{count === 1 ? '' : 's'} together.
                      </p>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={onDuplicateMarquee}
                          title="Duplicate selected items (Ctrl+D)"
                          className={cn(controlClass, 'inline-flex items-center justify-center gap-1.5 py-1.5 font-medium hover:bg-surface-850')}
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Duplicate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleMarqueeVisibility(!anyVisible)}
                          className={cn(controlClass, 'inline-flex items-center justify-center gap-1.5 py-1.5 font-medium hover:bg-surface-850')}
                        >
                          {anyVisible ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                          <span>{anyVisible ? 'Hide all' : 'Show all'}</span>
                        </button>
                        {hasStamps && (
                          <button
                            type="button"
                            onClick={onFlipMarquee}
                            className={cn(controlClass, 'inline-flex items-center justify-center gap-1.5 py-1.5 font-medium hover:bg-surface-850')}
                          >
                            <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Flip</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onDeleteMarquee}
                          title="Delete selected items (Delete)"
                          className={cn(
                            controlClass,
                            'inline-flex items-center justify-center gap-1.5 border-danger-500/35 py-1.5 font-medium text-danger-500 hover:bg-danger-500/10',
                            !hasStamps && 'col-span-2'
                          )}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete ({count})</span>
                        </button>
                      </div>

                      <div className="space-y-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.6)] p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-surface-200">Scale group</span>
                          <span className="tabular-nums text-surface-400">avg {avgScalePct}%</span>
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {[
                            { label: '-20%', factor: 0.8 },
                            { label: '-10%', factor: 0.9 },
                            { label: '+10%', factor: 1.1 },
                            { label: '+20%', factor: 1.2 },
                          ].map(step => (
                            <button
                              key={step.label}
                              type="button"
                              onClick={() => onScaleMarqueeRelative(step.factor)}
                              className={cn(controlClass, 'px-1 py-1 text-center text-[11px] tabular-nums hover:bg-surface-850')}
                            >
                              {step.label}
                            </button>
                          ))}
                        </div>
                        <label className="grid gap-1 pt-0.5">
                          <span className="text-[11px] text-surface-400">Set uniform scale</span>
                          <input
                            type="range"
                            min="10"
                            max="200"
                            value={Math.max(10, Math.min(200, avgScalePct))}
                            aria-label="Set uniform group scale"
                            onChange={event => onSetMarqueeScale(event.target.valueAsNumber / 100)}
                            className="w-full accent-[hsl(var(--brand-green))]"
                          />
                        </label>
                      </div>

                      <label className="grid gap-1">
                        <div className="flex justify-between">
                          <span>Opacity</span>
                          <span className="tabular-nums">{avgOpacityPct}%</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={avgOpacityPct}
                          aria-label="Group opacity"
                          onChange={event => onSetMarqueeOpacity(event.target.valueAsNumber)}
                          className="w-full accent-[hsl(var(--brand-green))]"
                        />
                      </label>

                      {hasStamps && (
                        <label className="grid gap-1">
                          <span>Stacking order</span>
                          <select
                            className={controlClass}
                            value={commonOrder}
                            onChange={event => onSetMarqueeOrder(event.target.value as 'auto' | 'front' | 'back')}
                          >
                            <option value="auto">Automatic by frame bottom</option>
                            <option value="front">In front of stamps</option>
                            <option value="back">Behind stamps</option>
                          </select>
                        </label>
                      )}

                      <button
                        type="button"
                        onClick={onClearMarquee}
                        className={cn(controlClass, 'w-full py-1.5 text-center text-surface-300 hover:bg-surface-850 hover:text-surface-100')}
                      >
                        Clear selection (Esc)
                      </button>
                    </>
                  )}
                </div>
              )
            })()}

            {tool === 'Ruler' && (
              <RulerInspector
                mapScale={mapScale}
                updateMapScale={updateMapScale}
                measurePoints={measurePoints}
                onUndoMeasurePoint={onUndoMeasurePoint}
                onClearMeasure={onClearMeasure}
              />
            )}

            {isPainting && !isScattering && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-surface-100">{tool}</span>
                  {tool === 'Shape brush' && (
                    <button type="button" className={controlClass} onClick={fillMap}>Fill map</button>
                  )}
                </div>

                {(tool === 'Shape brush' || tool === 'Edge brush') && (
                  <label className="grid gap-1">
                    <span className="text-surface-400">Action</span>
                    <select aria-label="Brush action" className={controlClass} value={subtract ? 'subtract' : 'add'}
                      onChange={event => setSubtract(event.target.value === 'subtract')}>
                      <option value="add">Add land</option>
                      <option value="subtract">Carve water</option>
                    </select>
                  </label>
                )}

                {tool === 'Land brush' && (
                  <div className="space-y-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-2">
                    <div className="grid grid-cols-2 gap-1" role="group" aria-label="Land brush mode">
                      <button
                        type="button"
                        aria-pressed={!biomeLock}
                        onClick={() => setBiomeLock(false)}
                        className={cn(
                          'rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                          !biomeLock
                            ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                            : 'text-surface-400 hover:bg-surface-850 hover:text-surface-100'
                        )}
                      >
                        Sculpt land
                      </button>
                      <button
                        type="button"
                        aria-pressed={biomeLock}
                        onClick={() => { setBiomeLock(true); setSubtract(false) }}
                        className={cn(
                          'rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                          biomeLock
                            ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                            : 'text-surface-400 hover:bg-surface-850 hover:text-surface-100'
                        )}
                      >
                        Paint biome
                      </button>
                    </div>
                    {!biomeLock ? (
                      <div className="grid grid-cols-2 gap-1" role="group" aria-label="Sculpt action">
                        <button
                          type="button"
                          aria-pressed={!subtract}
                          onClick={() => setSubtract(false)}
                          className={cn(
                            'rounded-md border px-2 py-1 text-[11px] font-medium transition-colors',
                            !subtract
                              ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg)/0.6)] text-[hsl(var(--brand-green))]'
                              : 'border-[hsl(var(--studio-edge))] text-surface-400 hover:bg-surface-850 hover:text-surface-100'
                          )}
                        >
                          Add land
                        </button>
                        <button
                          type="button"
                          aria-pressed={subtract}
                          onClick={() => setSubtract(true)}
                          className={cn(
                            'rounded-md border px-2 py-1 text-[11px] font-medium transition-colors',
                            subtract
                              ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg)/0.6)] text-[hsl(var(--brand-green))]'
                              : 'border-[hsl(var(--studio-edge))] text-surface-400 hover:bg-surface-850 hover:text-surface-100'
                          )}
                        >
                          Carve water (X)
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] leading-snug text-surface-400">
                        Clips strictly inside existing coastlines.
                      </p>
                    )}
                  </div>
                )}

                {tool === 'Shape brush' ? (
                  <label className="grid gap-1">
                    <span className="text-surface-400">Shape</span>
                    <select aria-label="Brush shape" className={controlClass} value={shape}
                      onChange={event => setShape(event.target.value as Exclude<Shape, 'Fill' | 'Polygon'>)}>
                      <option>Ellipse</option><option>Rectangle</option><option>Diamond</option>
                    </select>
                  </label>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-surface-400">Brush size</span>
                      <output className="tabular-nums font-medium text-surface-200">{brushSize}</output>
                    </div>
                    <BrushSizePresets value={brushSize} onChange={setBrushSize} />
                    <input type="range" min="20" max="640" value={brushSize}
                      aria-label="Brush size"
                      onChange={event => setBrushSize(Number(event.target.value))}
                      className="w-full accent-[hsl(var(--brand-green))]" />
                  </div>
                )}

                {!isErasing && (
                  <label className="grid gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-surface-400">Opacity</span>
                      <output className="tabular-nums font-medium text-surface-200">{isSmartBrush ? opacity : Math.max(5, opacity)}%</output>
                    </div>
                    <input type="range" min={isSmartBrush ? 0 : 5} max="100" value={isSmartBrush ? opacity : Math.max(5, opacity)}
                      onChange={event => setOpacity(event.target.valueAsNumber)}
                      className="w-full accent-[hsl(var(--brand-green))]" />
                  </label>
                )}

                {!isErasing && !paintsWater && (
                  <div className="space-y-2 border-t border-[hsl(var(--studio-edge))] pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-surface-400 font-medium">Biome material</span>
                      <span className="text-[11px] font-medium text-surface-200">{activeTerrain}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Biome material">
                      {terrainTextures.map(({ name, url }) => {
                        const selectedBiome = activeTerrain === name
                        return (
                          <button
                            key={name}
                            type="button"
                            aria-pressed={selectedBiome}
                            onClick={() => setTerrainName(name)}
                            className={cn(
                              controlClass,
                              'flex items-center gap-1.5 p-1 text-left transition-colors hover:bg-surface-850',
                              selectedBiome && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                            )}
                          >
                            <img src={url} alt="" className="h-5 w-6 shrink-0 rounded-sm object-cover" />
                            <span className="min-w-0 truncate text-[11px] font-medium leading-tight">{name}</span>
                          </button>
                        )
                      })}
                    </div>

                    {tool === 'Land brush' && (
                      <label className="flex items-center justify-between pt-1">
                        <span className="text-surface-300">Smart Terrain Blending</span>
                        <input type="checkbox" checked={smartTerrain} onChange={event => setSmartTerrain(event.target.checked)}
                          className="accent-[hsl(var(--brand-green))]" />
                      </label>
                    )}

                    <details className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-2.5">
                      <summary className="cursor-pointer select-none font-medium text-surface-200">
                        Blending & Texture
                      </summary>
                      <div className="mt-3 space-y-2.5">
                        {!(tool === 'Land brush' && biomeLock) && (
                          <RoughnessControl value={roughness} onChange={setRoughness} />
                        )}
                        {!isSmartBrush && (
                          <label className="flex items-center gap-2">
                            <input type="checkbox" checked={generateTerrain} onChange={event => setGenerateTerrain(event.target.checked)} />
                            Generate relief
                          </label>
                        )}
                        {tool !== 'Shape brush' && (
                          <label className="flex items-center gap-2">
                            <input type="checkbox" checked={smooth} onChange={event => setSmooth(event.target.checked)} />
                            Smooth stroke
                          </label>
                        )}
                        <label className="grid gap-1">
                          <div className="flex items-center justify-between">
                            <span>{!isSmartBrush && generateTerrain ? 'Terrain scale' : 'Texture scale'}</span>
                            <output className="tabular-nums">{isSmartBrush ? `${(smartTextureScale / 100).toFixed(2)}×` : `${textureScale}%`}</output>
                          </div>
                          <input type="range" min="25" max={isSmartBrush ? 400 : 250}
                            value={isSmartBrush ? smartTextureScale : textureScale}
                            onChange={event => (isSmartBrush ? setSmartTextureScale : setTextureScale)(event.target.valueAsNumber)}
                            className="w-full accent-[hsl(var(--brand-green))]" />
                        </label>
                        {isSmartBrush && (
                          <>
                            {([['Hardness', 'hardness'], ['Blend Strength', 'strength'], ['Edge Noise', 'noise']] as const).map(([label, key]) => (
                              <label key={key} className="grid gap-1">
                                <div className="flex items-center justify-between">
                                  <span>{label}</span>
                                  <output className="tabular-nums">{terrainBlend[key]}%</output>
                                </div>
                                <input type="range" min="0" max="100" value={terrainBlend[key]}
                                  onChange={event => setTerrainBlend({ ...terrainBlend, [key]: event.target.valueAsNumber })}
                                  className="w-full accent-[hsl(var(--brand-green))]" />
                              </label>
                            ))}
                            {([['Color Harmonization', 'harmonize'], ['Blend Relief', 'relief']] as const).map(([label, key]) => (
                              <label key={key} className="flex items-center gap-2">
                                <input type="checkbox" checked={terrainBlend[key]}
                                  onChange={event => setTerrainBlend({ ...terrainBlend, [key]: event.target.checked })} />
                                {label}
                              </label>
                            ))}
                          </>
                        )}
                        <label className="grid gap-1">
                          <div className="flex items-center justify-between">
                            <span>Rotation</span>
                            <output className="tabular-nums">{rotation}°</output>
                          </div>
                          <input type="range" min="0" max="359" value={rotation}
                            onChange={event => setRotation(Number(event.target.value))}
                            className="w-full accent-[hsl(var(--brand-green))]" />
                        </label>
                      </div>
                    </details>
                  </div>
                )}

                {!isErasing && paintsWater && tool !== 'Water brush' && (
                  <details className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-2.5">
                    <summary className="cursor-pointer select-none font-medium text-surface-200">
                      Blending & Texture
                    </summary>
                    <div className="mt-3 space-y-2.5">
                      <RoughnessControl value={roughness} onChange={setRoughness} />
                      {tool !== 'Shape brush' && (
                        <label className="flex items-center gap-2">
                          <input type="checkbox" checked={smooth} onChange={event => setSmooth(event.target.checked)} />
                          Smooth stroke
                        </label>
                      )}
                    </div>
                  </details>
                )}

                {tool === 'Water brush' && (
                  <div className="space-y-2 border-t border-[hsl(var(--studio-edge))] pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-surface-400 font-medium">Water material</span>
                      <span className="text-[11px] font-medium text-surface-200">{waterTexture ? waterTexture.name : 'Default ocean'}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Water material">
                      {waterTextures.map(({ name, url }) => (
                        <button
                          key={name}
                          type="button"
                          aria-pressed={waterName === name}
                          onClick={() => setWaterName(name)}
                          className={cn(
                            controlClass,
                            'space-y-1 p-1 text-left transition-colors hover:bg-surface-850',
                            waterName === name && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                          )}
                        >
                          <img src={url} alt="" className="h-9 w-full rounded object-cover" />
                          <span className="block truncate text-[10px] leading-tight">{name}</span>
                        </button>
                      ))}
                      <button
                        type="button"
                        aria-pressed={waterName === ''}
                        onClick={() => setWaterName('')}
                        className={cn(
                          controlClass,
                          'col-span-2 flex items-center gap-2 p-1.5 text-left transition-colors hover:bg-surface-850',
                          waterName === '' && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                        )}
                      >
                        <span className="h-5 w-7 rounded border border-[hsl(var(--studio-edge))] bg-[#225b80] shrink-0" aria-hidden="true" />
                        <span className="truncate text-[10px] font-medium">Default ocean (carve only)</span>
                      </button>
                    </div>

                    <details className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-2.5">
                      <summary className="cursor-pointer select-none font-medium text-surface-200">
                        Blending & Texture
                      </summary>
                      <div className="mt-3 space-y-2.5">
                        <RoughnessControl value={roughness} onChange={setRoughness} />
                        <label className="flex items-center gap-2">
                          <input type="checkbox" checked={smooth} onChange={event => setSmooth(event.target.checked)} />
                          Smooth stroke
                        </label>
                        {waterTexture && (
                          <>
                            <label className="grid gap-1">
                              <div className="flex items-center justify-between">
                                <span>Texture scale</span>
                                <output className="tabular-nums">{textureScale}%</output>
                              </div>
                              <input type="range" min="25" max="250" value={textureScale}
                                onChange={event => setTextureScale(event.target.valueAsNumber)}
                                className="w-full accent-[hsl(var(--brand-green))]" />
                            </label>
                            <label className="grid gap-1">
                              <div className="flex items-center justify-between">
                                <span>Rotation</span>
                                <output className="tabular-nums">{rotation}°</output>
                              </div>
                              <input type="range" min="0" max="359" value={rotation}
                                onChange={event => setRotation(Number(event.target.value))}
                                className="w-full accent-[hsl(var(--brand-green))]" />
                            </label>
                          </>
                        )}
                      </div>
                    </details>
                  </div>
                )}

                {brushHint && <p role="status" className="text-[11px] text-warning-400">{brushHint}</p>}
              </div>
            )}

            {atlasTool && atlasStyle && (
              <div className="space-y-3 text-xs">
                <p className="font-semibold text-surface-100">{atlasTool}</p>
                <label className="grid gap-1">
                  <span className="text-surface-400">Draw mode</span>
                  <select className={controlClass} value={pathMode} onChange={event => {
                    cancelPathStroke()
                    setPathMode(event.target.value === 'freehand' ? 'freehand' : 'points')
                  }}>
                    <option value="points">Point to point</option>
                    <option value="freehand">Freehand</option>
                  </select>
                </label>
                <div className="flex flex-col gap-2.5">
                  <AtlasPathControls key={atlasTool} id={atlasTool} control={controlClass} tool={atlasTool} settings={atlasStyle}
                    update={patch => updatePathStyle(atlasTool, patch)} />
                </div>
              </div>
            )}

            {activeStampCategory && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-sm font-semibold text-surface-100">{activeStampCategory.label}</h3>
                  {stampCategory === 'world' && (
                    <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2 py-0.5 text-[10px] font-medium tabular-nums text-surface-300">
                      {visibleStamps.length}
                    </span>
                  )}
                </div>
                <div
                  className="grid grid-cols-2 gap-1 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-0.5"
                  role="group"
                  aria-label="Stamp placement mode"
                >
                  <button
                    type="button"
                    aria-pressed={stampMode === 'single'}
                    onClick={() => setStampMode('single')}
                    className={cn(
                      'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                      stampMode === 'single'
                        ? 'bg-[hsl(var(--brand-green))] text-[hsl(var(--brand-green-fg))] shadow-sm'
                        : 'text-surface-300 hover:bg-surface-850 hover:text-surface-100'
                    )}
                  >
                    Single stamp
                  </button>
                  <button
                    type="button"
                    aria-pressed={stampMode === 'scatter'}
                    onClick={() => setStampMode('scatter')}
                    className={cn(
                      'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                      stampMode === 'scatter'
                        ? 'bg-[hsl(var(--brand-green))] text-[hsl(var(--brand-green-fg))] shadow-sm'
                        : 'text-surface-300 hover:bg-surface-850 hover:text-surface-100'
                    )}
                  >
                    Scatter brush
                  </button>
                </div>

                {isScattering && (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex justify-between"><span>Brush size</span><output className="tabular-nums">{brushSize}</output></div>
                      <BrushSizePresets value={brushSize} onChange={setBrushSize} />
                      <input type="range" min="20" max="640" value={brushSize} aria-label="Brush size"
                        onChange={event => setBrushSize(event.target.valueAsNumber)}
                        className="w-full accent-[hsl(var(--brand-green))]" />
                    </div>
                    <label className="grid gap-1">
                      <div className="flex justify-between"><span>Stamp size</span><output className="tabular-nums">{scatterSize}%</output></div>
                      <input type="range" min="15" max="150" value={scatterSize} aria-label="Scatter stamp size"
                        onChange={event => setScatterSize(event.target.valueAsNumber)}
                        className="w-full accent-[hsl(var(--brand-green))]" />
                    </label>
                    <label className="grid gap-1">
                      <div className="flex justify-between"><span>Density</span><output className="tabular-nums">{forestDensity}%</output></div>
                      <input type="range" min="0" max="100" value={forestDensity} onChange={event => setForestDensity(event.target.valueAsNumber)}
                        className="w-full accent-[hsl(var(--brand-green))]" />
                    </label>
                    <label className="grid gap-1">
                      <div className="flex justify-between"><span>Size variation</span><output className="tabular-nums">{forestVariation}%</output></div>
                      <input type="range" min="0" max="60" value={forestVariation} onChange={event => setForestVariation(event.target.valueAsNumber)}
                        className="w-full accent-[hsl(var(--brand-green))]" />
                    </label>
                    <p role="status" className="text-[11px] text-surface-400">
                      {brushHint || 'Drag over painted land to scatter clusters.'}
                    </p>
                    <div className="flex items-center justify-between pt-0.5 text-[11px]">
                      <span className="font-medium text-surface-300">
                        {scatterIds.length > 0 ? `${scatterIds.length} stamp${scatterIds.length === 1 ? '' : 's'} picked` : 'Mix all (click to pick)'}
                      </span>
                      {scatterIds.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearScatterIds}
                          className="text-[11px] font-medium text-[hsl(var(--brand-green))] hover:underline"
                        >
                          Use all
                        </button>
                      )}
                    </div>
                  </>
                )}

                {stampCategory === 'world' && (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-surface-400" aria-hidden="true" />
                      <input
                        type="text"
                        value={stampSearch}
                        onChange={event => setStampSearch(event.target.value)}
                        placeholder="Search 120 stamps..."
                        aria-label="Search world stamps"
                        className={cn(controlClass, 'w-full pl-7 pr-7')}
                      />
                      {stampSearch && (
                        <button
                          type="button"
                          aria-label="Clear stamp search"
                          onClick={() => setStampSearch('')}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-surface-400 hover:bg-surface-850 hover:text-surface-100"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1" role="group" aria-label="World stamp packs">
                      {[{ id: 'all', shortLabel: 'All', label: 'All packs' }, ...worldStampCategories].map(pack => {
                        const active = worldPack === pack.id
                        return (
                          <button
                            key={pack.id}
                            type="button"
                            title={pack.label}
                            aria-pressed={active}
                            onClick={() => setWorldPack(pack.id)}
                            className={cn(
                              controlClass,
                              'px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                              active && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                            )}
                          >
                            {pack.shortLabel}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
                {visibleStamps.length > 0 ? (
                  <div className={cn(
                    'grid grid-cols-2 gap-1.5',
                    stampCategory === 'world' && 'max-h-[340px] overflow-y-auto pr-0.5'
                  )}>
                    {visibleStamps.map(asset => {
                      const active = isScattering ? scatterIds.includes(asset.id) : stampId === asset.id
                      return (
                        <button
                          key={asset.id}
                          type="button"
                          aria-pressed={active}
                          className={cn(
                            controlClass,
                            'relative min-w-0 !bg-[#efe3c8] !text-[#392e1d] p-1.5',
                            active && '!border-[hsl(var(--brand-green))] ring-1 ring-[hsl(var(--brand-green))]',
                            isScattering && scatterIds.length > 0 && !active && 'opacity-55 hover:opacity-100'
                          )}
                          onClick={() => {
                            if (isScattering) onToggleScatterId(asset.id)
                            else setStampId(asset.id)
                          }}
                        >
                          {isScattering && active && (
                            <span
                              aria-hidden="true"
                              className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[hsl(var(--brand-green))] text-[hsl(var(--brand-green-fg))] shadow-sm"
                            >
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                          )}
                          <img
                            src={asset.url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className={cn('mb-1 w-full object-contain', stampCategory === 'world' ? 'h-12' : 'h-11')}
                          />
                          <span className="block truncate text-left text-[10px]">{asset.label}</span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <p className="rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-2.5 text-center text-[11px] text-surface-400">
                    No stamps match "{stampSearch}".
                  </p>
                )}
                {!isScattering && (
                  <>
                    <StampScaleControl
                      scale={stampScale}
                      onChange={setStampScale}
                      controlClass={controlClass}
                      idKey="tool-stamp-scale"
                    />
                    <label className="grid gap-1">
                      <div className="flex justify-between"><span>Stamp opacity</span><span className="tabular-nums">{stampOpacity}%</span></div>
                      <input type="range" min="0" max="100" value={stampOpacity} onChange={event => setStampOpacity(event.target.valueAsNumber)}
                        className="w-full accent-[hsl(var(--brand-green))]" />
                    </label>
                    <label className="grid gap-1">
                      <div className="flex justify-between"><span>Stamp blend</span><span className="tabular-nums">{stampBlend}%</span></div>
                      <input type="range" min="0" max="100" value={stampBlend} aria-label="Stamp blend"
                        onChange={event => setStampBlend(event.target.valueAsNumber)}
                        className="w-full accent-[hsl(var(--brand-green))]" />
                    </label>
                    <StampRotationControl
                      angle={stampAngle}
                      flipX={stampFlipX}
                      onChangeAngle={setStampAngle}
                      onToggleFlip={() => setStampFlipX(!stampFlipX)}
                      onReset={() => { setStampAngle(0); setStampFlipX(false) }}
                    />
                    <label className="grid gap-1">
                      <span>Place new stamps</span>
                      <select className={controlClass} value={stampOrder}
                        onChange={event => setStampOrder(event.target.value as typeof stampOrder)}>
                        <option value="auto">Automatic by frame bottom</option>
                        <option value="front">In front of stamps</option>
                        <option value="back">Behind stamps</option>
                      </select>
                    </label>
                    {stampCategory === 'world' && (
                      <p className="text-[11px] leading-snug text-surface-400">
                        Tip: Use In front / Behind to layer weather over castles or reefs &amp; whirlpools under ships.
                      </p>
                    )}
                  </>
                )}
                <p className="text-[11px] text-surface-400">
                  {isScattering
                    ? 'Shortcuts: [ / ] brush size · Ctrl+Z undo · Esc stop'
                    : 'Shortcuts: , / . rotate · F flip · [ / ] scale'}
                </p>
                {!isScattering && (
                  <p className="text-[11px] text-surface-400">
                    {stampId ? 'Click the map to place copies. Press Esc to stop.' : 'Choose a stamp to place on the map.'}
                  </p>
                )}
                <div className="flex flex-wrap gap-x-2 gap-y-1 border-t border-[hsl(var(--studio-edge))] pt-2 text-[11px] text-surface-400">
                  <a className="underline" href={stampCredits.licenses} download="LICENSES.md">CC0 credits</a>
                  <a className="underline" href={stampCredits.originalReadme} download="ORIGINAL_README.txt">Original README</a>
                </div>
              </div>
            )}

            {tool === 'Land' && (
              <p className="text-xs text-surface-400">Click points on the map to outline a land polygon, then click Finish land.</p>
            )}
            {tool === 'Label' && (
              <p className="text-xs text-surface-400">Click anywhere on the map to add a region or city label.</p>
            )}
          </>
        ) : (
          /* Layers Tab */
          <div className="space-y-3">
            <div className="space-y-2 border-b border-[hsl(var(--studio-edge))] pb-3 text-xs">
              {hasImage && (
                <div className="flex items-center justify-between">
                  <span className="text-surface-200">Reference artwork</span>
                  <Switch checked={!hideImage} onCheckedChange={checked => setHideImage(!checked)} aria-label="Toggle reference artwork" />
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-surface-200">Location pins</span>
                <Switch checked={!hidePins} onCheckedChange={checked => setHidePins(!checked)} aria-label="Toggle location pins" />
              </div>
            </div>

            {selected && features && !atlasTool && (
              <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400">Selected Layer</span>
                  <button type="button" className={controlClass} onClick={() => { chooseTool(''); setMoving(true) }}>
                    Move
                  </button>
                </div>
                <input
                  key={`${selected.id}:${selected.name}`}
                  aria-label="Layer item name"
                  placeholder="Name"
                  className={cn(controlClass, 'w-full')}
                  defaultValue={selected.name}
                  onBlur={event => { if (event.target.value !== selected.name) updateFeature({ name: event.target.value }) }}
                  maxLength={80}
                  onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
                />

                {selected.brush?.terrain && !selected.brush.subtract && !selected.brush.blend && (
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={Boolean(selected.brush.generated)} onChange={event => {
                      if (selected.brush) updateFeature({ brush: { ...selected.brush, generated: event.target.checked } })
                    }} />
                    Generate relief for layer
                  </label>
                )}

                {isPathTool(selected.tool) && !selected.brush && (
                  <select aria-label="Reshape point" className={cn(controlClass, 'w-full')} value={vertex ?? ''} onChange={event => {
                    const value = event.target.value
                    chooseTool('')
                    setVertex(value === '' ? null : Number(value))
                    setMoving(value !== '')
                  }}>
                    <option value="">Reshape point</option>
                    {selected.points.map((_, index) => <option key={index} value={index}>Point {index + 1}</option>)}
                  </select>
                )}

                {selectedPath && selectedSettings && isAtlasPath(selectedPath.tool) && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        aria-pressed={appendingPath}
                        className={cn(
                          controlClass,
                          appendingPath && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                        )}
                        onClick={() => {
                          chooseTool('')
                          setMoving(false)
                          setInsertingPoint(false)
                          setAppendingPath(!appendingPath)
                        }}
                      >
                        Continue path
                      </button>
                      <button type="button" className={controlClass} onClick={() => {
                        chooseTool('')
                        setAppendingPath(false)
                        setInsertingPoint(true)
                        setMoving(true)
                      }}>Insert point</button>
                      {vertex !== null && (
                        <button type="button" className={controlClass}
                          disabled={selectedPath.points.length <= (selectedPath.tool === 'Border' && (selectedSettings.closed || selectedSettings.fill) ? 3 : 2)}
                          onClick={() => {
                            updateFeature({ points: selectedPath.points.filter((_, index) => index !== vertex) })
                            setVertex(null)
                            setMoving(false)
                          }}>Delete point</button>
                      )}
                    </div>
                    <p className="text-[11px] leading-snug text-surface-400">
                      Drag points on the map, click + to insert a bend, or right-click / Alt+click a point to delete.
                    </p>
                    <AtlasPathControls id={selectedPath.id} tool={selectedPath.tool} settings={selectedSettings}
                      canClose={selectedPath.points.length >= 3} control={controlClass}
                      update={patch => updateFeature({ path: { ...selectedSettings, ...patch } })} />
                  </div>
                )}

                {selected.tool === 'Stamp' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap gap-1">
                      <button type="button" className={controlClass} onClick={() => reorderStamp('front')}>Front</button>
                      <button type="button" className={controlClass} onClick={() => reorderStamp('back')}>Back</button>
                      <button type="button" className={controlClass} onClick={() => reorderStamp('auto')}>Auto</button>
                    </div>
                    <StampRotationControl
                      angle={selected.angle}
                      flipX={Boolean(selected.flipX)}
                      onChangeAngle={next => updateFeature({ angle: normalizeAngle(next) })}
                      onToggleFlip={() => updateFeature({ flipX: !selected.flipX })}
                      onReset={() => updateFeature({ angle: 0, flipX: false })}
                    />
                    <p className="text-[11px] text-surface-400">Drag the top handle to rotate or the corner handle to resize.</p>
                    <StampScaleControl
                      scale={selected.size}
                      onChange={next => updateFeature({ size: next })}
                      controlClass={controlClass}
                      idKey={selected.id}
                    />
                    {(() => {
                      const opacityPct = Math.round((selected.opacity ?? 1) * 100)
                      const blendPct = Math.round((selected.blend ?? 0.6) * 100)
                      return (
                        <>
                          <label className="flex items-center justify-between gap-2 text-xs">Opacity (%)
                            <input key={`${selected.id}:opacity:${opacityPct}`} className={cn(controlClass, 'w-16')} type="number" min={0} max={100}
                              defaultValue={opacityPct}
                              onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
                              onBlur={event => {
                                const input = event.currentTarget
                                const next = Number.isFinite(input.valueAsNumber) ? Math.max(0, Math.min(100, input.valueAsNumber)) : opacityPct
                                input.value = String(next)
                                if (next !== opacityPct) updateFeature({ opacity: next / 100 })
                              }} />
                          </label>
                          <label className="grid gap-1 text-xs">
                            <div className="flex items-center justify-between">
                              <span>Blend (%)</span>
                              <output className="tabular-nums">{blendPct}%</output>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={blendPct}
                              aria-label="Selected stamp blend"
                              onChange={event => updateFeature({ blend: event.target.valueAsNumber / 100 })}
                              className="w-full accent-[hsl(var(--brand-green))]"
                            />
                          </label>
                        </>
                      )
                    })()}
                    <button type="button" className={controlClass} onClick={duplicateSelectedStamp}>Duplicate stamp</button>
                  </div>
                )}

                {selected.tool !== 'Stamp' && !isPathTool(selected.tool) && !selected.brush && (
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1 text-xs">Size
                      <input className={cn(controlClass, 'w-16')} type="number" min=".05" max="4" step=".05" value={selected.size}
                        onChange={event => {
                          if (Number.isFinite(event.target.valueAsNumber)) updateFeature({ size: Math.min(4, Math.max(.05, event.target.valueAsNumber)) })
                        }} />
                    </label>
                    <button type="button" className={controlClass} onClick={() => updateFeature({ angle: (selected.angle + 15) % 360 })}>Rotate</button>
                  </div>
                )}
              </div>
            )}

            {features?.length ? (() => {
              const groupOrder = ['labels', 'stamps', 'paths', 'terrain'] as const
              type LayerCategory = typeof groupOrder[number]
              const groupLabels: Record<LayerCategory, string> = {
                labels: 'Labels',
                stamps: 'Stamps',
                paths: 'Paths & Rivers',
                terrain: 'Terrain & Water',
              }
              const classifyLayer = (feature: InspectorFeature): LayerCategory => {
                if (feature.tool === 'Label') return 'labels'
                if (feature.tool === 'Stamp' || ['Mountain', 'Forest', 'Town'].includes(feature.tool)) return 'stamps'
                if (isAtlasPath(feature.tool)) return 'paths'
                return 'terrain'
              }

              const sortedEntries = features
                .map((feature, index) => ({
                  feature,
                  index,
                  label: feature.name || `${feature.tool} ${index + 1}`,
                  category: classifyLayer(feature),
                }))
                .sort((a, b) => (b.feature.addedOrder ?? b.index) - (a.feature.addedOrder ?? a.index))

              const counts: Record<LayerCategory, number> = { labels: 0, stamps: 0, paths: 0, terrain: 0 }
              for (const entry of sortedEntries) counts[entry.category] += 1

              const query = layerSearch.trim().toLowerCase()
              const filteredEntries = sortedEntries.filter(entry => {
                if (layerTypeFilter !== 'all' && entry.category !== layerTypeFilter) return false
                if (!query) return true
                return (
                  entry.label.toLowerCase().includes(query) ||
                  entry.feature.tool.toLowerCase().includes(query) ||
                  (entry.feature.brush?.terrain?.toLowerCase().includes(query) ?? false)
                )
              })

              const visibleIds = filteredEntries.map(entry => entry.feature.id)
              const selectedBulkIds = Array.from(checkedIds)

              const renderLayerRow = (entry: typeof sortedEntries[number]) => {
                const { feature, index, label } = entry
                const isSelected = selectedId === feature.id
                const isChecked = checkedIds.has(feature.id)
                return (
                  <li
                    key={feature.id}
                    onContextMenu={event => {
                      if (!onLayerContextMenu) return
                      event.preventDefault()
                      onLayerContextMenu(feature.id, { x: event.clientX, y: event.clientY })
                    }}
                    className={cn(
                      'group flex items-center gap-1.5 rounded-md px-1.5 py-1 transition-colors',
                      isSelected
                        ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                        : 'hover:bg-surface-850 text-surface-200'
                    )}
                  >
                    {bulkMode && (
                      <input
                        type="checkbox"
                        checked={isChecked}
                        aria-label={`Select ${label} for bulk action`}
                        onChange={() => {
                          setCheckedIds(current => {
                            const next = new Set(current)
                            if (next.has(feature.id)) next.delete(feature.id)
                            else next.add(feature.id)
                            return next
                          })
                        }}
                        className="h-3.5 w-3.5 shrink-0 accent-[hsl(var(--brand-green))]"
                      />
                    )}
                    <button
                      type="button"
                      aria-label={feature.hidden ? `Show ${label}` : `Hide ${label}`}
                      title={feature.hidden ? 'Show layer' : 'Hide layer'}
                      onClick={() => toggleLayerVisibility(feature.id, Boolean(feature.hidden))}
                      className="shrink-0 rounded p-1 text-surface-400 hover:bg-surface-800 hover:text-surface-100"
                    >
                      {feature.hidden ? <EyeOff className="h-3.5 w-3.5 opacity-60" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <LayerThumbnail feature={feature} />
                    <button
                      type="button"
                      title={label}
                      aria-pressed={isSelected}
                      onClick={() => selectLayer(feature.id)}
                      className={cn('min-w-0 flex-1 truncate text-left text-xs', feature.hidden && 'opacity-50 line-through')}
                    >
                      {label}
                    </button>
                    {!bulkMode && (
                      <button
                        type="button"
                        title={`Delete ${label}`}
                        aria-label={`Delete layer ${index + 1}: ${label}`}
                        className="shrink-0 rounded p-1 text-surface-500 opacity-0 transition-opacity hover:bg-danger-500/10 hover:text-danger-500 focus-visible:opacity-100 group-hover:opacity-100 disabled:opacity-50"
                        disabled={draftActive}
                        onClick={() => deleteLayer(feature.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                )
              }

              return (
                <div className="space-y-2">
                  {/* Search & Mode Bar */}
                  <div className="flex items-center gap-1">
                    <div className="relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-surface-400" aria-hidden="true" />
                      <input
                        type="search"
                        value={layerSearch}
                        onChange={event => setLayerSearch(event.target.value)}
                        placeholder="Filter layers..."
                        aria-label="Filter layers"
                        className={cn(controlClass, 'w-full pl-6 pr-6 py-1 text-[11px]')}
                      />
                      {layerSearch && (
                        <button
                          type="button"
                          aria-label="Clear layer search"
                          onClick={() => setLayerSearch('')}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-surface-400 hover:text-surface-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-pressed={groupLayers}
                      title={groupLayers ? 'Flat layer list' : 'Group layers by type'}
                      aria-label={groupLayers ? 'Ungroup layers' : 'Group layers by type'}
                      onClick={() => setGroupLayers(current => !current)}
                      className={cn(
                        controlClass,
                        'shrink-0 p-1.5 transition-colors',
                        groupLayers && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                      )}
                    >
                      <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-pressed={bulkMode}
                      title={bulkMode ? 'Done selecting' : 'Select multiple layers'}
                      aria-label={bulkMode ? 'Exit bulk selection' : 'Select multiple layers'}
                      onClick={() => {
                        setBulkMode(current => !current)
                        if (bulkMode) setCheckedIds(new Set())
                      }}
                      className={cn(
                        controlClass,
                        'shrink-0 p-1.5 transition-colors',
                        bulkMode && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                      )}
                    >
                      {bulkMode ? <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" /> : <Square className="h-3.5 w-3.5" aria-hidden="true" />}
                    </button>
                  </div>

                  {/* Category Filter Pills */}
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Filter layers by category">
                    {([
                      ['all', 'All', features.length],
                      ['terrain', 'Terrain', counts.terrain],
                      ['paths', 'Paths', counts.paths],
                      ['stamps', 'Stamps', counts.stamps],
                      ['labels', 'Labels', counts.labels],
                    ] as const).filter(([key, , count]) => key === 'all' || count > 0).map(([key, text, count]) => {
                      const active = layerTypeFilter === key
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setLayerTypeFilter(key)}
                          className={cn(
                            'rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                            active
                              ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                              : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] text-surface-400 hover:bg-surface-850 hover:text-surface-100'
                          )}
                        >
                          {text} ({count})
                        </button>
                      )
                    })}
                  </div>

                  {/* Bulk Action Bar */}
                  {bulkMode && (
                    <div className="flex flex-wrap items-center justify-between gap-1 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1.5 text-[10px]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCheckedIds(new Set(visibleIds))}
                          disabled={!visibleIds.length}
                          className="rounded px-1.5 py-0.5 font-medium text-surface-200 hover:bg-surface-850 disabled:opacity-40"
                        >
                          Select {visibleIds.length}
                        </button>
                        {selectedBulkIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setCheckedIds(new Set())}
                            className="rounded px-1.5 py-0.5 text-surface-400 hover:bg-surface-850 hover:text-surface-100"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!selectedBulkIds.length}
                          title="Show selected layers"
                          onClick={() => setLayersVisibility(selectedBulkIds, true)}
                          className="rounded border border-[hsl(var(--studio-edge))] px-1.5 py-0.5 text-surface-200 hover:bg-surface-850 disabled:opacity-40"
                        >
                          Show
                        </button>
                        <button
                          type="button"
                          disabled={!selectedBulkIds.length}
                          title="Hide selected layers"
                          onClick={() => setLayersVisibility(selectedBulkIds, false)}
                          className="rounded border border-[hsl(var(--studio-edge))] px-1.5 py-0.5 text-surface-200 hover:bg-surface-850 disabled:opacity-40"
                        >
                          Hide
                        </button>
                        <button
                          type="button"
                          disabled={!selectedBulkIds.length || draftActive}
                          onClick={() => {
                            deleteLayers(selectedBulkIds)
                            setCheckedIds(new Set())
                            setBulkMode(false)
                          }}
                          className="inline-flex items-center gap-1 rounded bg-danger-500/15 px-1.5 py-0.5 font-semibold text-danger-400 hover:bg-danger-500/25 disabled:opacity-40"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          Delete ({selectedBulkIds.length})
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Layer Rows */}
                  {!filteredEntries.length ? (
                    <p className="rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-2.5 text-center text-[11px] text-surface-400">
                      No matching layers.
                    </p>
                  ) : groupLayers ? (
                    <div className="space-y-1.5">
                      {groupOrder.map(category => {
                        const groupEntries = filteredEntries.filter(entry => entry.category === category)
                        if (!groupEntries.length) return null
                        const collapsed = Boolean(collapsedGroups[category])
                        const allHidden = groupEntries.every(entry => entry.feature.hidden)
                        const groupIds = groupEntries.map(entry => entry.feature.id)
                        return (
                          <div key={category} className="rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.6)]">
                            <div className="flex items-center gap-1 px-1.5 py-1 text-[11px] font-semibold text-surface-300">
                              <button
                                type="button"
                                onClick={() => setCollapsedGroups(current => ({ ...current, [category]: !current[category] }))}
                                className="flex min-w-0 flex-1 items-center gap-1 text-left hover:text-surface-100"
                              >
                                {collapsed ? <ChevronRight className="h-3 w-3 shrink-0" /> : <ChevronDown className="h-3 w-3 shrink-0" />}
                                <span className="truncate">{groupLabels[category]}</span>
                                <span className="text-[10px] font-normal text-surface-400">({groupEntries.length})</span>
                              </button>
                              <button
                                type="button"
                                aria-label={allHidden ? `Show all ${groupLabels[category]}` : `Hide all ${groupLabels[category]}`}
                                title={allHidden ? 'Show group' : 'Hide group'}
                                onClick={() => setLayersVisibility(groupIds, allHidden)}
                                className="shrink-0 rounded p-0.5 text-surface-400 hover:bg-surface-800 hover:text-surface-100"
                              >
                                {allHidden ? <EyeOff className="h-3 w-3 opacity-60" /> : <Eye className="h-3 w-3" />}
                              </button>
                            </div>
                            {!collapsed && <ul className="space-y-0.5 px-1 pb-1">{groupEntries.map(renderLayerRow)}</ul>}
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <ul className="space-y-1">{filteredEntries.map(renderLayerRow)}</ul>
                  )}
                </div>
              )
            })() : (
              <p className="text-xs text-surface-400">Draw or place an item to add a layer.</p>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
