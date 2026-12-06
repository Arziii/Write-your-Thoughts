import { cn } from '../../../utils'
import { roadTextureUrls } from './atlasPathPaint'
import { borderStyles, riverPresets, roadTextures } from './atlasPaths'
import type { AtlasPathSettings, AtlasPathTool, RoadTexture } from './atlasPaths'

const autoTerrainRoadSamples: ReadonlyArray<{ biome: string; texture: RoadTexture }> = [
  { biome: 'Grassland', texture: 'dirt' },
  { biome: 'Woodland', texture: 'forest_trail' },
  { biome: 'Plains', texture: 'gravel' },
  { biome: 'Highlands / Peaks', texture: 'stone' },
  { biome: 'Desert', texture: 'sand' },
  { biome: 'Snow', texture: 'snow' },
  { biome: 'Marsh', texture: 'mud' },
  { biome: 'Settlements', texture: 'cobblestone' },
]

export default function AtlasPathControls({ tool, settings, update, control, id, canClose = true }: {
  tool: AtlasPathTool
  settings: AtlasPathSettings
  update: (patch: Partial<AtlasPathSettings>) => void
  control: string
  id: string
  canClose?: boolean
}) {
  const defaultBlend = tool === 'River' ? .55 : .28
  const defaultSoftness = tool === 'River' ? .45 : .22
  const terrainBlendPct = Math.round((settings.terrainBlend ?? defaultBlend) * 100)
  const edgeSoftnessPct = Math.round((settings.edgeSoftness ?? defaultSoftness) * 100)
  const textureScalePct = Math.round((settings.textureScale ?? 1) * 100)
  const mixTexture = settings.mixTexture ?? ''
  const mixAmountPct = Math.round((settings.mixAmount ?? .45) * 100)

  function number(label: string, key: 'width' | 'mouthWidth' | 'spacing' | 'opacity', min: number, max: number) {
    const value = key === 'opacity' ? Math.round(settings.opacity * 100) : settings[key]
    return <div className="space-y-1">
      <label className="flex items-center justify-between gap-2 text-xs">{label}
        <input className={control + ' w-20'} type="number" min={min} max={max} key={id + ':' + value} defaultValue={value}
          onBlur={event => {
            const next = event.target.valueAsNumber
            const normalized = Number.isFinite(next) ? Math.min(max, Math.max(min, Math.round(next))) : value
            event.target.value = String(normalized)
            if (normalized !== value) update({ [key]: key === 'opacity' ? normalized / 100 : normalized })
          }}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
      </label>
      {((tool === 'Route' && key === 'width') || (tool === 'River' && (key === 'width' || key === 'mouthWidth'))) && (
        <input
          type="range"
          min={min}
          max={max}
          value={value}
          aria-label={`${label} slider`}
          onChange={event => update({ [key]: event.target.valueAsNumber })}
          className="w-full accent-[hsl(var(--brand-green))]"
        />
      )}
    </div>
  }
  return <>
    {tool === 'Route' && <>
      <label className="grid gap-1 text-xs">
        <span className="text-surface-400">Terrain</span>
        <select className={cn(control, 'w-full')} value={settings.terrainMode}
          onChange={event => update({ terrainMode: event.target.value as AtlasPathSettings['terrainMode'] })}>
          <option value="auto">Auto Terrain</option>
          <option value="manual">Manual texture</option>
        </select>
      </label>
      {settings.terrainMode === 'manual' ? (
        <div className="space-y-2 border-t border-[hsl(var(--studio-edge))] pt-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-surface-400">Road texture</span>
            <span className="truncate text-[11px] font-medium text-surface-200">{roadTextures[settings.texture]}</span>
          </div>
          <div className="space-y-1.5" role="group" aria-label="Road texture">
            {(Object.entries(roadTextures) as [RoadTexture, string][]).map(([value, label]) => {
              const active = settings.texture === value
              const sampleUrl = roadTextureUrls[value]
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => update({ texture: value })}
                  className={cn(
                    control,
                    'w-full space-y-1 p-1.5 text-left transition-colors hover:bg-surface-850',
                    active && '!border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] !text-[hsl(var(--brand-green))]'
                  )}
                >
                  {sampleUrl && (
                    <img
                      src={sampleUrl}
                      alt=""
                      className="h-11 w-full rounded bg-[#c6be9f] object-cover object-center"
                    />
                  )}
                  <span className="block truncate text-[11px] font-medium leading-tight">{label}</span>
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5 border-t border-[hsl(var(--studio-edge))] pt-2.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-surface-400">Auto Terrain samples</span>
          </div>
          <p className="leading-snug text-surface-400">Adapts to terrain automatically. Click a sample to lock it manually.</p>
          <div className="grid grid-cols-2 gap-1.5">
            {autoTerrainRoadSamples.map(({ biome, texture }) => {
              const sampleUrl = roadTextureUrls[texture]
              const label = roadTextures[texture]
              return (
                <button
                  key={biome}
                  type="button"
                  title={`Lock texture to ${label}`}
                  onClick={() => update({ terrainMode: 'manual', texture })}
                  className={cn(control, 'space-y-1 p-1 text-left transition-colors hover:bg-surface-850')}
                >
                  {sampleUrl && (
                    <img
                      src={sampleUrl}
                      alt=""
                      className="h-8 w-full rounded bg-[#c6be9f] object-cover object-center"
                    />
                  )}
                  <span className="block truncate text-[10px] font-medium leading-tight text-surface-200">{biome}</span>
                  <span className="block truncate text-[10px] leading-tight text-surface-400">{label}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
      <details open className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-2.5 text-xs">
        <summary className="cursor-pointer select-none font-medium text-surface-200">
          Blending & Mixture
        </summary>
        <div className="mt-3 space-y-2.5">
          <label className="grid gap-1">
            <div className="flex items-center justify-between">
              <span>Terrain blend</span>
              <output className="tabular-nums">{terrainBlendPct}%</output>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={terrainBlendPct}
              aria-label="Terrain blend"
              onChange={event => update({ terrainBlend: event.target.valueAsNumber / 100 })}
              className="w-full accent-[hsl(var(--brand-green))]"
            />
          </label>
          <label className="grid gap-1">
            <div className="flex items-center justify-between">
              <span>Edge softness</span>
              <output className="tabular-nums">{edgeSoftnessPct}%</output>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={edgeSoftnessPct}
              aria-label="Edge softness"
              onChange={event => update({ edgeSoftness: event.target.valueAsNumber / 100 })}
              className="w-full accent-[hsl(var(--brand-green))]"
            />
          </label>
          <label className="grid gap-1">
            <div className="flex items-center justify-between">
              <span>Texture scale</span>
              <output className="tabular-nums">{textureScalePct}%</output>
            </div>
            <input
              type="range"
              min="50"
              max="200"
              step="5"
              value={textureScalePct}
              aria-label="Texture scale"
              onChange={event => update({ textureScale: event.target.valueAsNumber / 100 })}
              className="w-full accent-[hsl(var(--brand-green))]"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-surface-400">Mix texture</span>
            <select
              className={cn(control, 'w-full')}
              value={mixTexture}
              aria-label="Mix texture"
              onChange={event => update({ mixTexture: event.target.value as RoadTexture | '' })}
            >
              <option value="">None</option>
              {(Object.entries(roadTextures) as [RoadTexture, string][]).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          {mixTexture !== '' && (
            <>
              {roadTextureUrls[mixTexture] && (
                <img
                  src={roadTextureUrls[mixTexture]}
                  alt=""
                  className="h-9 w-full rounded bg-[#c6be9f] object-cover object-center"
                />
              )}
              <label className="grid gap-1">
                <div className="flex items-center justify-between">
                  <span>Mix strength</span>
                  <output className="tabular-nums">{mixAmountPct}%</output>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={mixAmountPct}
                  aria-label="Mix strength"
                  onChange={event => update({ mixAmount: event.target.valueAsNumber / 100 })}
                  className="w-full accent-[hsl(var(--brand-green))]"
                />
              </label>
            </>
          )}
        </div>
      </details>
    </>}
    {tool === 'River' && <>
      <label className="grid gap-1 text-xs">
        <span className="text-surface-400">River style</span>
        <select className={cn(control, 'w-full')} value={settings.river} onChange={event => {
          const river = event.target.value as AtlasPathSettings['river']
          update({ river, width: riverPresets[river].width, mouthWidth: riverPresets[river].mouth })
        }}>
          {Object.entries(riverPresets).map(([value, style]) => <option key={value} value={value}>{style.label}</option>)}
        </select>
      </label>
      <details open className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-2.5 text-xs">
        <summary className="cursor-pointer select-none font-medium text-surface-200">
          Blending & Water
        </summary>
        <div className="mt-3 space-y-2.5">
          <label className="grid gap-1">
            <div className="flex items-center justify-between">
              <span>Shore blend</span>
              <output className="tabular-nums">{terrainBlendPct}%</output>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={terrainBlendPct}
              aria-label="Shore blend"
              onChange={event => update({ terrainBlend: event.target.valueAsNumber / 100 })}
              className="w-full accent-[hsl(var(--brand-green))]"
            />
          </label>
          <label className="grid gap-1">
            <div className="flex items-center justify-between">
              <span>Edge softness</span>
              <output className="tabular-nums">{edgeSoftnessPct}%</output>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={edgeSoftnessPct}
              aria-label="Edge softness"
              onChange={event => update({ edgeSoftness: event.target.valueAsNumber / 100 })}
              className="w-full accent-[hsl(var(--brand-green))]"
            />
          </label>
          <label className="grid gap-1">
            <div className="flex items-center justify-between">
              <span>Water detail scale</span>
              <output className="tabular-nums">{textureScalePct}%</output>
            </div>
            <input
              type="range"
              min="50"
              max="200"
              step="5"
              value={textureScalePct}
              aria-label="Water detail scale"
              onChange={event => update({ textureScale: event.target.valueAsNumber / 100 })}
              className="w-full accent-[hsl(var(--brand-green))]"
            />
          </label>
        </div>
      </details>
    </>}
    {tool === 'Border' && <>
      <label className="grid gap-1 text-xs">
        <span className="text-surface-400">Border style</span>
        <select className={cn(control, 'w-full')} value={settings.border}
          onChange={event => update({ border: event.target.value as AtlasPathSettings['border'] })}>
          {Object.entries(borderStyles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="flex items-center justify-between gap-2 text-xs">Border color
        <input type="color" className="h-7 w-8 cursor-pointer" key={id + ':' + settings.color} defaultValue={settings.color}
          onBlur={event => { if (event.target.value !== settings.color) update({ color: event.target.value }) }}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
      </label>
      {['dashed', 'dotted', 'decorative'].includes(settings.border) && number('Spacing', 'spacing', 2, 100)}
      <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={settings.closed || settings.fill}
        disabled={settings.fill || !canClose} onChange={event => update({ closed: event.target.checked })} />Close border</label>
      <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={settings.fill} disabled={!canClose}
        onChange={event => update({ fill: event.target.checked })} />Territory fill</label>
    </>}
    {number(tool === 'River' ? 'Source width' : 'Width', 'width', 1, tool === 'Border' ? 30 : 128)}
    {tool === 'River' && number('Mouth width', 'mouthWidth', 1, 128)}
    {number('Opacity (%)', 'opacity', 0, 100)}
  </>
}
