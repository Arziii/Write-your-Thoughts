import manifest from '../../../../../../../assets/maps/manifest.json'
import licenses from '../../../../../../../assets/maps/LICENSES.md?url'
import originalReadme from '../../../../../../../assets/maps/ORIGINAL_README.txt?url'

export const stampCredits = { licenses, originalReadme }

export const stampCategories = [
  { id: 'mountains', label: 'Mountains', shortLabel: 'Mountains', group: 'core' },
  { id: 'forests', label: 'Forests', shortLabel: 'Forests', group: 'core' },
  { id: 'settlements', label: 'Settlements', shortLabel: 'Settlements', group: 'core' },
  { id: 'maritime', label: 'Maritime', shortLabel: 'Maritime', group: 'world' },
  { id: 'monsters', label: 'Monsters', shortLabel: 'Monsters', group: 'world' },
  { id: 'mythical_creatures', label: 'Mythical Creatures', shortLabel: 'Mythical', group: 'world' },
  { id: 'landmarks', label: 'Landmarks', shortLabel: 'Landmarks', group: 'world' },
  { id: 'magical_landmarks', label: 'Magical Landmarks', shortLabel: 'Magical', group: 'world' },
  { id: 'ruins', label: 'Ruins', shortLabel: 'Ruins', group: 'world' },
  { id: 'buildings', label: 'Settlements & Buildings', shortLabel: 'Buildings', group: 'world' },
  { id: 'outposts', label: 'Trade Routes & Outposts', shortLabel: 'Outposts', group: 'world' },
  { id: 'infrastructure', label: 'Infrastructure & Transport', shortLabel: 'Infrastructure', group: 'world' },
  { id: 'terrain_features', label: 'Terrain Features', shortLabel: 'Terrain', group: 'world' },
  { id: 'weather', label: 'Weather & Effects', shortLabel: 'Weather', group: 'world' },
  { id: 'decorations', label: 'Map Decorations', shortLabel: 'Decorations', group: 'world' },
] as const

export const worldStampCategories = stampCategories.filter(category => category.group === 'world')

const paths = import.meta.glob<string>('../../../../../../../assets/maps/stamps/**/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
})
const directory = '../../../../../../../assets/maps/'

export const stampAssets = manifest.flatMap(entry => {
  const url = paths[directory + entry.path]
  if (!url || !stampCategories.some(category => category.id === entry.category)) return []

  const label = entry.label ?? entry.id.replace(/_/g, ' ').replace(/^./, letter => letter.toUpperCase())
  return [{ ...entry, label, url }]
})

export type StampAsset = typeof stampAssets[number]
export const stampsById = new Map(stampAssets.map(asset => [asset.id, asset]))

export function isSettlementStamp(asset: StampAsset | undefined): boolean {
  return Boolean(asset && (asset.category === 'settlements' || (asset as { settlement?: boolean }).settlement === true))
}
