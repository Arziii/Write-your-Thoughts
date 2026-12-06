import type { ThemeMode, ThemeTexturePreset } from './types'

export interface TextureOptionMeta {
  id: ThemeTexturePreset
  label: string
  description: string
}

export const THEME_TEXTURE_OPTIONS: ReadonlyArray<TextureOptionMeta> = [
  { id: 'none', label: 'Clean Surface', description: 'Smooth solid desk canvas' },
  { id: 'paper-grain', label: 'Fine Paper Grain', description: 'Subtle organic stationery tooth' },
  { id: 'parchment', label: 'Ancient Parchment', description: 'Weathered fiber and aged mottled patina' },
  { id: 'linen', label: 'Linen & Tweed', description: 'Fine woven bookcloth crosshatch' },
  { id: 'starfield', label: 'Astral Starfield', description: 'Delicate celestial constellations and dust' },
  { id: 'marble-vein', label: 'Imperial Marble', description: 'Faint architectural mineral veining' },
  { id: 'ocean-wave', label: 'Charted Currents', description: 'Soft cartographic coastal ripples' },
  { id: 'botanical', label: 'Sanctuary Leaf', description: 'Quiet organic filigree leaf motif' },
  { id: 'custom', label: 'Custom Image', description: 'User-uploaded repeatable texture' },
]

function encodeSvgDataUri(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg.trim())}")`
}

/**
 * Generates deterministic, 100% offline CSS background-image SVG data URIs
 * for all bundled workspace textures.
 */
export function getTextureDataUri(
  preset: ThemeTexturePreset,
  mode: ThemeMode,
  tintHex: string
): string {
  if (preset === 'none' || preset === 'custom') return 'none'
  const inkOpacity = mode === 'dark' ? 0.35 : 0.25

  switch (preset) {
    case 'paper-grain':
      return encodeSvgDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
          <filter id="g">
            <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="160" height="160" filter="url(#g)" opacity="${inkOpacity}" />
        </svg>
      `)

    case 'parchment':
      return encodeSvgDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
          <filter id="p">
            <feTurbulence type="fractalNoise" baseFrequency="0.036 0.057" numOctaves="3" seed="7" stitchTiles="stitch" />
            <feColorMatrix type="matrix" values="0.45 0 0 0 0.48  0.35 0 0 0 0.32  0.3 0 0 0 0.16  0 0 0 1 0" />
          </filter>
          <filter id="fibers">
            <feTurbulence type="fractalNoise" baseFrequency="0.68 0.91" numOctaves="2" seed="11" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="220" height="220" filter="url(#p)" opacity="${mode === 'dark' ? 0.26 : 0.43}" />
          <rect width="220" height="220" filter="url(#fibers)" opacity="0.21" />
        </svg>
      `)

    case 'linen':
      return encodeSvgDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
          <path d="M0 8h32M0 24h32M8 0v32M24 0v32" stroke="${tintHex}" stroke-width="0.75" opacity="${inkOpacity}" />
          <path d="M0 16h32M16 0v32" stroke="${tintHex}" stroke-width="0.4" stroke-dasharray="2 2" opacity="${inkOpacity * 0.8}" />
        </svg>
      `)

    case 'starfield':
      return encodeSvgDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
          <g fill="${tintHex}">
            <circle cx="28" cy="34" r="1.1" opacity="0.7" />
            <circle cx="96" cy="22" r="0.8" opacity="0.45" />
            <circle cx="178" cy="48" r="1.3" opacity="0.8" />
            <circle cx="212" cy="116" r="0.9" opacity="0.5" />
            <circle cx="64" cy="108" r="1.2" opacity="0.65" />
            <circle cx="142" cy="136" r="0.8" opacity="0.4" />
            <circle cx="38" cy="196" r="1" opacity="0.55" />
            <circle cx="122" cy="208" r="1.4" opacity="0.75" />
            <circle cx="198" cy="194" r="0.8" opacity="0.45" />
          </g>
          <path d="M28 34 L96 22 L178 48 M64 108 L142 136 L122 208" fill="none" stroke="${tintHex}" stroke-width="0.45" opacity="0.22" />
          <circle cx="178" cy="48" r="5" fill="none" stroke="${tintHex}" stroke-width="0.5" opacity="0.25" />
        </svg>
      `)

    case 'marble-vein':
      return encodeSvgDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" width="260" height="260" viewBox="0 0 260 260">
          <path d="M-10 40 C 60 15, 110 85, 175 55 S 240 15, 275 45" fill="none" stroke="${tintHex}" stroke-width="0.9" opacity="0.26" />
          <path d="M-10 140 C 75 165, 125 95, 195 145 S 250 185, 275 160" fill="none" stroke="${tintHex}" stroke-width="0.7" opacity="0.2" />
          <path d="M20 260 C 65 200, 120 220, 165 165" fill="none" stroke="${tintHex}" stroke-width="0.6" opacity="0.18" />
        </svg>
      `)

    case 'ocean-wave':
      return encodeSvgDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" width="120" height="48" viewBox="0 0 120 48">
          <path d="M0 16 Q 15 8, 30 16 T 60 16 T 90 16 T 120 16" fill="none" stroke="${tintHex}" stroke-width="0.85" opacity="${inkOpacity}" />
          <path d="M0 36 Q 15 28, 30 36 T 60 36 T 90 36 T 120 36" fill="none" stroke="${tintHex}" stroke-width="0.6" opacity="${inkOpacity * 0.75}" />
        </svg>
      `)

    case 'botanical':
      return encodeSvgDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
          <g fill="none" stroke="${tintHex}" stroke-width="0.75" opacity="${inkOpacity}">
            <path d="M28 52 C 36 32, 54 24, 66 24 C 60 40, 44 52, 28 52 Z" />
            <path d="M28 52 L 58 30" opacity="0.6" />
            <path d="M104 118 C 118 106, 134 108, 140 116 C 128 128, 114 128, 104 118 Z" />
            <path d="M104 118 L 134 116" opacity="0.6" />
            <circle cx="92" cy="42" r="2.2" opacity="0.35" />
            <circle cx="46" cy="126" r="1.8" opacity="0.35" />
          </g>
        </svg>
      `)
  }
}
