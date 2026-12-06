export type MapStarterPresetId =
  | 'open-ocean'
  | 'continental-realm'
  | 'archipelago'
  | 'twin-continents'
  | 'inland-sea'
  | 'river-peninsula'

export interface StarterMapPoint {
  x: number
  y: number
}

export interface StarterMapFeature {
  id: string
  tool: 'Land' | 'Water' | 'Mountain' | 'Forest' | 'Town' | 'River' | 'Route'
  name: string
  size: number
  angle: number
  points: StarterMapPoint[]
}

export interface MapStarterPreset {
  id: MapStarterPresetId
  label: string
  description: string
  build: () => StarterMapFeature[]
}

function town(id: string, x: number, y: number, name: string): StarterMapFeature {
  return { id, tool: 'Town', name, size: 1, angle: 0, points: [{ x, y }] }
}

function stamp(id: string, tool: 'Mountain' | 'Forest', x: number, y: number, size = 1): StarterMapFeature {
  return { id, tool, name: '', size, angle: 0, points: [{ x, y }] }
}

export const MAP_STARTER_PRESETS: MapStarterPreset[] = [
  {
    id: 'open-ocean',
    label: 'Open Ocean',
    description: 'Blank sea canvas for painting from scratch or importing an image.',
    build: () => [],
  },
  {
    id: 'continental-realm',
    label: 'Continental Realm',
    description: 'Broad central continent with northern peaks, river, woods, and trade road.',
    build: () => [
      {
        id: 'land-main',
        tool: 'Land',
        name: 'Mainland',
        size: 1,
        angle: 0,
        points: [
          { x: 0.14, y: 0.36 }, { x: 0.24, y: 0.22 }, { x: 0.37, y: 0.17 }, { x: 0.49, y: 0.21 },
          { x: 0.61, y: 0.13 }, { x: 0.77, y: 0.21 }, { x: 0.86, y: 0.37 }, { x: 0.8, y: 0.5 },
          { x: 0.84, y: 0.67 }, { x: 0.71, y: 0.8 }, { x: 0.56, y: 0.78 }, { x: 0.45, y: 0.72 },
          { x: 0.31, y: 0.83 }, { x: 0.18, y: 0.68 }, { x: 0.22, y: 0.53 },
        ],
      },
      stamp('m1', 'Mountain', 0.47, 0.31),
      stamp('m2', 'Mountain', 0.54, 0.28),
      stamp('m3', 'Mountain', 0.61, 0.26),
      stamp('f1', 'Forest', 0.3, 0.51),
      stamp('f2', 'Forest', 0.35, 0.55),
      stamp('f3', 'Forest', 0.67, 0.4),
      stamp('f4', 'Forest', 0.72, 0.43),
      town('t1', 0.33, 0.38, 'Astron'),
      town('t2', 0.58, 0.56, 'Linen'),
      town('t3', 0.73, 0.62, 'Novus'),
      {
        id: 'river-1',
        tool: 'River',
        name: 'Silverrun River',
        size: 1,
        angle: 0,
        points: [
          { x: 0.55, y: 0.32 }, { x: 0.54, y: 0.4 }, { x: 0.58, y: 0.49 },
          { x: 0.56, y: 0.6 }, { x: 0.61, y: 0.71 }, { x: 0.63, y: 0.8 },
        ],
      },
      {
        id: 'road-1',
        tool: 'Route',
        name: 'King’s Road',
        size: 1,
        angle: 0,
        points: [
          { x: 0.33, y: 0.38 }, { x: 0.44, y: 0.46 }, { x: 0.58, y: 0.56 },
          { x: 0.66, y: 0.57 }, { x: 0.73, y: 0.62 },
        ],
      },
    ],
  },
  {
    id: 'archipelago',
    label: 'Shattered Archipelago',
    description: 'Cluster of five islands with volcanic peaks, harbors, and sea lanes.',
    build: () => [
      {
        id: 'isle-central',
        tool: 'Land',
        name: 'Crown Isle',
        size: 1,
        angle: 0,
        points: [
          { x: 0.38, y: 0.34 }, { x: 0.51, y: 0.28 }, { x: 0.63, y: 0.36 },
          { x: 0.61, y: 0.54 }, { x: 0.47, y: 0.61 }, { x: 0.36, y: 0.49 },
        ],
      },
      {
        id: 'isle-nw',
        tool: 'Land',
        name: 'Mistfall',
        size: 1,
        angle: 0,
        points: [
          { x: 0.14, y: 0.2 }, { x: 0.26, y: 0.16 }, { x: 0.32, y: 0.28 },
          { x: 0.24, y: 0.38 }, { x: 0.13, y: 0.31 },
        ],
      },
      {
        id: 'isle-ne',
        tool: 'Land',
        name: 'Ember Atoll',
        size: 1,
        angle: 0,
        points: [
          { x: 0.69, y: 0.18 }, { x: 0.83, y: 0.22 }, { x: 0.86, y: 0.35 },
          { x: 0.75, y: 0.39 }, { x: 0.67, y: 0.29 },
        ],
      },
      {
        id: 'isle-sw',
        tool: 'Land',
        name: 'Coral Reach',
        size: 1,
        angle: 0,
        points: [
          { x: 0.17, y: 0.64 }, { x: 0.3, y: 0.6 }, { x: 0.35, y: 0.74 },
          { x: 0.25, y: 0.84 }, { x: 0.15, y: 0.76 },
        ],
      },
      {
        id: 'isle-se',
        tool: 'Land',
        name: 'Driftwood Cay',
        size: 1,
        angle: 0,
        points: [
          { x: 0.66, y: 0.63 }, { x: 0.8, y: 0.59 }, { x: 0.85, y: 0.73 },
          { x: 0.74, y: 0.83 }, { x: 0.63, y: 0.75 },
        ],
      },
      stamp('m1', 'Mountain', 0.49, 0.39),
      stamp('m2', 'Mountain', 0.77, 0.28),
      stamp('f1', 'Forest', 0.22, 0.26),
      stamp('f2', 'Forest', 0.55, 0.48),
      stamp('f3', 'Forest', 0.25, 0.71),
      town('t1', 0.45, 0.5, 'Port Haven'),
      town('t2', 0.25, 0.32, 'Galewatch'),
      town('t3', 0.74, 0.71, 'Saltspire'),
      {
        id: 'route-sea-1',
        tool: 'Route',
        name: 'Western Passage',
        size: 1,
        angle: 0,
        points: [{ x: 0.25, y: 0.32 }, { x: 0.35, y: 0.42 }, { x: 0.45, y: 0.5 }],
      },
      {
        id: 'route-sea-2',
        tool: 'Route',
        name: 'Southern Crossing',
        size: 1,
        angle: 0,
        points: [{ x: 0.45, y: 0.5 }, { x: 0.6, y: 0.61 }, { x: 0.74, y: 0.71 }],
      },
    ],
  },
  {
    id: 'twin-continents',
    label: 'Twin Continents',
    description: 'Two rival realms divided by a narrow sea strait and highland ranges.',
    build: () => [
      {
        id: 'land-west',
        tool: 'Land',
        name: 'Western Reach',
        size: 1,
        angle: 0,
        points: [
          { x: 0.08, y: 0.24 }, { x: 0.24, y: 0.14 }, { x: 0.4, y: 0.22 }, { x: 0.44, y: 0.42 },
          { x: 0.38, y: 0.64 }, { x: 0.42, y: 0.8 }, { x: 0.23, y: 0.86 }, { x: 0.1, y: 0.71 },
          { x: 0.12, y: 0.48 },
        ],
      },
      {
        id: 'land-east',
        tool: 'Land',
        name: 'Eastern Empire',
        size: 1,
        angle: 0,
        points: [
          { x: 0.57, y: 0.18 }, { x: 0.76, y: 0.13 }, { x: 0.91, y: 0.28 }, { x: 0.88, y: 0.54 },
          { x: 0.9, y: 0.76 }, { x: 0.72, y: 0.85 }, { x: 0.56, y: 0.73 }, { x: 0.6, y: 0.5 },
          { x: 0.54, y: 0.33 },
        ],
      },
      stamp('m1', 'Mountain', 0.22, 0.33),
      stamp('m2', 'Mountain', 0.27, 0.42),
      stamp('m3', 'Mountain', 0.75, 0.31),
      stamp('m4', 'Mountain', 0.8, 0.4),
      stamp('f1', 'Forest', 0.21, 0.63),
      stamp('f2', 'Forest', 0.68, 0.58),
      town('t1', 0.34, 0.49, 'Westgate'),
      town('t2', 0.64, 0.46, 'Eastwatch'),
      town('t3', 0.76, 0.7, 'Solstice'),
      {
        id: 'river-w',
        tool: 'River',
        name: 'Westbrook',
        size: 1,
        angle: 0,
        points: [{ x: 0.25, y: 0.43 }, { x: 0.31, y: 0.54 }, { x: 0.38, y: 0.64 }],
      },
      {
        id: 'route-strait',
        tool: 'Route',
        name: 'Strait Crossing',
        size: 1,
        angle: 0,
        points: [{ x: 0.34, y: 0.49 }, { x: 0.49, y: 0.47 }, { x: 0.64, y: 0.46 }, { x: 0.76, y: 0.7 }],
      },
    ],
  },
  {
    id: 'inland-sea',
    label: 'Crescent Inland Sea',
    description: 'Sweeping horseshoe landmass enclosing a sheltered central bay.',
    build: () => [
      {
        id: 'land-crescent',
        tool: 'Land',
        name: 'Crescent Rim',
        size: 1,
        angle: 0,
        points: [
          { x: 0.16, y: 0.78 }, { x: 0.1, y: 0.52 }, { x: 0.16, y: 0.24 }, { x: 0.36, y: 0.12 },
          { x: 0.64, y: 0.12 }, { x: 0.84, y: 0.25 }, { x: 0.9, y: 0.54 }, { x: 0.82, y: 0.8 },
          { x: 0.66, y: 0.82 }, { x: 0.62, y: 0.67 }, { x: 0.71, y: 0.54 }, { x: 0.68, y: 0.36 },
          { x: 0.5, y: 0.3 }, { x: 0.32, y: 0.37 }, { x: 0.29, y: 0.55 }, { x: 0.37, y: 0.69 },
          { x: 0.31, y: 0.82 },
        ],
      },
      stamp('m1', 'Mountain', 0.44, 0.2),
      stamp('m2', 'Mountain', 0.53, 0.19),
      stamp('m3', 'Mountain', 0.61, 0.21),
      stamp('f1', 'Forest', 0.2, 0.45),
      stamp('f2', 'Forest', 0.79, 0.44),
      town('t1', 0.26, 0.66, 'Moonharbor'),
      town('t2', 0.5, 0.26, 'Highcrown'),
      town('t3', 0.74, 0.67, 'Sunport'),
      {
        id: 'river-north',
        tool: 'River',
        name: 'Crownfall',
        size: 1,
        angle: 0,
        points: [{ x: 0.52, y: 0.21 }, { x: 0.5, y: 0.26 }, { x: 0.5, y: 0.31 }],
      },
      {
        id: 'route-rim',
        tool: 'Route',
        name: 'Rim Road',
        size: 1,
        angle: 0,
        points: [
          { x: 0.26, y: 0.66 }, { x: 0.23, y: 0.38 }, { x: 0.5, y: 0.26 },
          { x: 0.76, y: 0.38 }, { x: 0.74, y: 0.67 },
        ],
      },
    ],
  },
  {
    id: 'river-peninsula',
    label: 'Frontier Peninsula',
    description: 'Coastal peninsula carved by a grand river valley and eastern forests.',
    build: () => [
      {
        id: 'land-peninsula',
        tool: 'Land',
        name: 'Frontier Coast',
        size: 1,
        angle: 0,
        points: [
          { x: 0.06, y: 0.1 }, { x: 0.76, y: 0.1 }, { x: 0.86, y: 0.26 }, { x: 0.78, y: 0.46 },
          { x: 0.66, y: 0.65 }, { x: 0.48, y: 0.84 }, { x: 0.28, y: 0.86 }, { x: 0.14, y: 0.72 },
          { x: 0.06, y: 0.48 },
        ],
      },
      stamp('m1', 'Mountain', 0.24, 0.22),
      stamp('m2', 'Mountain', 0.35, 0.19),
      stamp('m3', 'Mountain', 0.46, 0.21),
      stamp('f1', 'Forest', 0.62, 0.3),
      stamp('f2', 'Forest', 0.68, 0.36),
      stamp('f3', 'Forest', 0.56, 0.46),
      town('t1', 0.22, 0.42, 'Oakhaven'),
      town('t2', 0.45, 0.48, 'Riverford'),
      town('t3', 0.38, 0.75, 'Cape Lantern'),
      {
        id: 'river-grand',
        tool: 'River',
        name: 'Grand Vale River',
        size: 1,
        angle: 0,
        points: [
          { x: 0.36, y: 0.22 }, { x: 0.41, y: 0.35 }, { x: 0.45, y: 0.48 },
          { x: 0.43, y: 0.63 }, { x: 0.38, y: 0.75 }, { x: 0.35, y: 0.85 },
        ],
      },
      {
        id: 'route-valley',
        tool: 'Route',
        name: 'Vale Road',
        size: 1,
        angle: 0,
        points: [{ x: 0.22, y: 0.42 }, { x: 0.45, y: 0.48 }, { x: 0.38, y: 0.75 }],
      },
    ],
  },
]

export function getMapStarterPreset(id: MapStarterPresetId): MapStarterPreset {
  return MAP_STARTER_PRESETS.find((preset) => preset.id === id) ?? MAP_STARTER_PRESETS[0]
}

export function buildStarterFeatures(
  starter: boolean | MapStarterPresetId
): StarterMapFeature[] {
  if (starter === false || starter === 'open-ocean') return []
  if (starter === true) return getMapStarterPreset('continental-realm').build()
  return getMapStarterPreset(starter).build()
}
