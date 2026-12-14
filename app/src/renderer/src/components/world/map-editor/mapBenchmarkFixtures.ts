import type { MapFeature } from './ParchmentMapTools'
import { defaultTerrainBlend, type TerrainBrush } from './terrainBlend'

export type MapBenchmarkTier = 'small' | 'typical' | 'dense'

function mulberry32(seed: number) {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const BIOMES = [
  'Grassland',
  'Plains',
  'Woodland',
  'Highlands',
  'Snow',
  'Desert',
  'Marsh',
  'Ashlands',
] as const

const STAMPS = [
  'peak_01',
  'peak_02',
  'ridge_01',
  'alpine_range',
  'foothills',
  'ancient_oak',
  'dense_forest',
  'mixed_forest',
  'oak_grove',
  'pine_grove',
  'coastal_castle',
  'painted_castle',
  'painted_town',
] as const

function clamp01(n: number) {
  return Math.max(0.03, Math.min(0.97, Number(n.toFixed(4))))
}

function makeContinentBrush(terrain: string, rand: () => number): TerrainBrush {
  return {
    diameter: 140,
    roughness: 10 + Math.floor(rand() * 14),
    smooth: true,
    subtract: false,
    opacity: 1,
    terrain,
    textureScale: 100,
    rotation: 0,
    shape: 'Polygon',
    blend: { ...defaultTerrainBlend, relief: true },
  }
}

function makeBiomeStroke(
  id: string,
  terrain: string,
  rand: () => number,
  options: { clipToLand?: boolean; shape?: 'Ellipse' | 'Rectangle'; subtract?: boolean } = {}
): MapFeature {
  const blend = {
    ...defaultTerrainBlend,
    hardness: 20 + Math.floor(rand() * 45),
    strength: 70 + Math.floor(rand() * 30),
    noise: 20 + Math.floor(rand() * 35),
    harmonize: true,
    relief: true,
  }
  if (options.shape) {
    const cx = 0.14 + rand() * 0.72
    const cy = 0.16 + rand() * 0.68
    const hw = 0.04 + rand() * 0.07
    const hh = 0.04 + rand() * 0.08
    return {
      id,
      tool: 'Land',
      name: `${terrain} basin`,
      size: 1,
      angle: 0,
      points: [
        { x: clamp01(cx - hw), y: clamp01(cy - hh) },
        { x: clamp01(cx + hw), y: clamp01(cy + hh) },
      ],
      brush: {
        diameter: 110,
        roughness: options.subtract ? 8 : 6,
        smooth: true,
        subtract: Boolean(options.subtract),
        clipToLand: options.clipToLand,
        opacity: 0.9,
        terrain: options.subtract ? undefined : terrain,
        textureScale: 95 + Math.floor(rand() * 30),
        rotation: Math.floor(rand() * 90),
        shape: options.shape,
        blend,
      },
    }
  }

  const startX = 0.12 + rand() * 0.72
  const startY = 0.15 + rand() * 0.68
  const pointCount = 8 + Math.floor(rand() * 10)
  const points = []
  let x = startX
  let y = startY
  let heading = rand() * Math.PI * 2
  for (let i = 0; i < pointCount; i++) {
    points.push({ x: clamp01(x), y: clamp01(y) })
    heading += (rand() - 0.5) * 0.8
    x += Math.cos(heading) * 0.018
    y += Math.sin(heading) * 0.024
  }
  const erasures = rand() < 0.25
    ? [
        {
          id: `${id}-er-1`,
          diameter: 36,
          points: [
            { x: clamp01(points[Math.floor(pointCount / 2)].x - 0.01), y: clamp01(points[Math.floor(pointCount / 2)].y) },
            { x: clamp01(points[Math.floor(pointCount / 2)].x + 0.015), y: clamp01(points[Math.floor(pointCount / 2)].y + 0.012) },
          ],
        },
      ]
    : undefined

  return {
    id,
    tool: 'Land',
    name: `${terrain} region`,
    size: 1,
    angle: 0,
    points,
    erasures,
    brush: {
      diameter: 95 + Math.floor(rand() * 130),
      roughness: 8 + Math.floor(rand() * 12),
      smooth: true,
      subtract: Boolean(options.subtract),
      clipToLand: options.clipToLand,
      opacity: 0.78 + rand() * 0.22,
      terrain: options.subtract ? undefined : terrain,
      textureScale: 80 + Math.floor(rand() * 50),
      rotation: Math.floor(rand() * 180) - 90,
      blend,
    },
  }
}

export function createMapBenchmarkFixture(tier: MapBenchmarkTier): MapFeature[] {
  const specs = {
    small: { continents: 1, biomeStrokes: 4, shapeStrokes: 0, rivers: 1, roads: 1, borders: 0, stamps: 8, seed: 101 },
    typical: { continents: 4, biomeStrokes: 14, shapeStrokes: 4, rivers: 4, roads: 4, borders: 2, stamps: 40, seed: 202 },
    dense: { continents: 12, biomeStrokes: 53, shapeStrokes: 12, rivers: 10, roads: 10, borders: 4, stamps: 120, seed: 303 },
  }[tier]

  const rand = mulberry32(specs.seed)
  const features: MapFeature[] = []

  // Landmass polygons arranged across grid cells so strokes & relief overlap realistically
  const cols = Math.max(1, Math.ceil(Math.sqrt(specs.continents * 1.5)))
  const gridRows = Math.max(1, Math.ceil(specs.continents / cols))
  const continentCenters: Array<{ x: number; y: number }> = []

  for (let c = 0; c < specs.continents; c++) {
    const gx = c % cols
    const gy = Math.floor(c / cols)
    const cx = specs.continents === 1 ? 0.5 : 0.14 + (gx + 0.5) * (0.72 / cols)
    const cy = specs.continents === 1 ? 0.5 : 0.16 + (gy + 0.5) * (0.68 / gridRows)
    continentCenters.push({ x: cx, y: cy })
    const rx = (specs.continents === 1 ? 0.28 : 0.34 / cols) * (0.85 + rand() * 0.25)
    const ry = (specs.continents === 1 ? 0.28 : 0.34 / gridRows) * (0.85 + rand() * 0.25)
    const vertices = 14
    const pts = []
    for (let v = 0; v < vertices; v++) {
      const a = (v / vertices) * Math.PI * 2
      const jitter = 0.72 + rand() * 0.45
      pts.push({ x: clamp01(cx + Math.cos(a) * rx * jitter), y: clamp01(cy + Math.sin(a) * ry * jitter) })
    }
    const baseTerrain = BIOMES[c % 3]
    features.push({
      id: `bench-${tier}-land-${c}`,
      tool: 'Land',
      name: `Continent ${c + 1}`,
      size: 1,
      angle: 0,
      points: pts,
      brush: makeContinentBrush(baseTerrain, rand),
    })
  }

  for (let s = 0; s < specs.biomeStrokes; s++) {
    const terrain = BIOMES[s % BIOMES.length]
    features.push(
      makeBiomeStroke(`bench-${tier}-stroke-${s}`, terrain, rand, {
        clipToLand: s % 3 !== 0,
      })
    )
  }

  for (let sh = 0; sh < specs.shapeStrokes; sh++) {
    const subtract = sh % 4 === 3
    features.push(
      makeBiomeStroke(`bench-${tier}-shape-${sh}`, BIOMES[(sh + 3) % BIOMES.length], rand, {
        clipToLand: !subtract && sh % 2 === 0,
        subtract,
        shape: sh % 2 === 0 ? 'Ellipse' : 'Rectangle',
      })
    )
  }

  for (let r = 0; r < specs.rivers; r++) {
    const base = continentCenters[r % continentCenters.length]
    features.push({
      id: `bench-${tier}-river-${r}`,
      tool: 'River',
      name: `River ${r + 1}`,
      size: 1,
      angle: 0,
      points: [
        { x: clamp01(base.x - 0.06), y: clamp01(base.y - 0.05) },
        { x: clamp01(base.x - 0.02 + rand() * 0.03), y: clamp01(base.y) },
        { x: clamp01(base.x + 0.04), y: clamp01(base.y + 0.06) },
      ],
      path: { river: r % 2 === 0 ? 'river' : 'stream', width: 16, mouthWidth: 27, opacity: 1, terrainMode: 'auto' },
    })
  }

  for (let rd = 0; rd < specs.roads; rd++) {
    const base = continentCenters[rd % continentCenters.length]
    features.push({
      id: `bench-${tier}-route-${rd}`,
      tool: 'Route',
      name: `King Road ${rd + 1}`,
      size: 1,
      angle: 0,
      points: [
        { x: clamp01(base.x - 0.08), y: clamp01(base.y + 0.03) },
        { x: clamp01(base.x), y: clamp01(base.y - 0.02 + rand() * 0.04) },
        { x: clamp01(base.x + 0.08), y: clamp01(base.y - 0.04) },
      ],
      path: { width: 14, opacity: 0.95, terrainMode: 'auto', texture: 'dirt' },
    })
  }

  for (let b = 0; b < specs.borders; b++) {
    const base = continentCenters[b % continentCenters.length]
    features.push({
      id: `bench-${tier}-border-${b}`,
      tool: 'Border',
      name: `Border ${b + 1}`,
      size: 1,
      angle: 0,
      points: [
        { x: clamp01(base.x - 0.09), y: clamp01(base.y - 0.07) },
        { x: clamp01(base.x + 0.09), y: clamp01(base.y - 0.07) },
        { x: clamp01(base.x + 0.09), y: clamp01(base.y + 0.07) },
        { x: clamp01(base.x - 0.09), y: clamp01(base.y + 0.07) },
      ],
      path: { border: 'dashed', closed: true, fill: true, color: '#823c2e', width: 3, opacity: 0.85 },
    })
  }

  for (let i = 0; i < specs.stamps; i++) {
    const base = continentCenters[i % continentCenters.length]
    const stampId = STAMPS[i % STAMPS.length]
    features.push({
      id: `bench-${tier}-stamp-${i}`,
      tool: 'Stamp',
      stampId,
      name: `Landmark ${i + 1}`,
      size: Number((0.45 + rand() * 0.55).toFixed(2)),
      angle: Math.floor(rand() * 20) - 10,
      blend: 0.6,
      opacity: 1,
      points: [
        {
          x: clamp01(base.x + (rand() - 0.5) * (specs.continents === 1 ? 0.42 : 0.16)),
          y: clamp01(base.y + (rand() - 0.5) * (specs.continents === 1 ? 0.42 : 0.16)),
        },
      ],
    })
  }

  return features
}
