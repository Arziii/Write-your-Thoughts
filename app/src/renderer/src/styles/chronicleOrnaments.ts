import type { ThemeOrnamentMotif } from '../../../shared/themes'
import chronicleFlourishSvg from './chronicle-flourish.svg?raw'
import chronicleCornerSvg from './chronicle-corner.svg?raw'
import academiaFlourishSvg from './ornaments/academia-flourish.svg?raw'
import academiaCornerSvg from './ornaments/academia-corner.svg?raw'
import midnightFlourishSvg from './ornaments/midnight-flourish.svg?raw'
import midnightCornerSvg from './ornaments/midnight-corner.svg?raw'
import elvenFlourishSvg from './ornaments/elven-flourish.svg?raw'
import elvenCornerSvg from './ornaments/elven-corner.svg?raw'
import celestialFlourishSvg from './ornaments/celestial-flourish.svg?raw'
import celestialCornerSvg from './ornaments/celestial-corner.svg?raw'
import crimsonFlourishSvg from './ornaments/crimson-flourish.svg?raw'
import crimsonCornerSvg from './ornaments/crimson-corner.svg?raw'
import oceanicFlourishSvg from './ornaments/oceanic-flourish.svg?raw'
import oceanicCornerSvg from './ornaments/oceanic-corner.svg?raw'

export function encodeSvgMaskDataUri(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg.trim())}")`
}

export const CHRONICLE_FLOURISH_MASK_URI = encodeSvgMaskDataUri(chronicleFlourishSvg)
export const CHRONICLE_CORNER_MASK_URI = encodeSvgMaskDataUri(chronicleCornerSvg)

export const THEME_ORNAMENT_MASKS: Record<ThemeOrnamentMotif, { flourish: string; corner: string }> = {
  chronicle: {
    flourish: CHRONICLE_FLOURISH_MASK_URI,
    corner: CHRONICLE_CORNER_MASK_URI,
  },
  academia: {
    flourish: encodeSvgMaskDataUri(academiaFlourishSvg),
    corner: encodeSvgMaskDataUri(academiaCornerSvg),
  },
  midnight: {
    flourish: encodeSvgMaskDataUri(midnightFlourishSvg),
    corner: encodeSvgMaskDataUri(midnightCornerSvg),
  },
  elven: {
    flourish: encodeSvgMaskDataUri(elvenFlourishSvg),
    corner: encodeSvgMaskDataUri(elvenCornerSvg),
  },
  celestial: {
    flourish: encodeSvgMaskDataUri(celestialFlourishSvg),
    corner: encodeSvgMaskDataUri(celestialCornerSvg),
  },
  crimson: {
    flourish: encodeSvgMaskDataUri(crimsonFlourishSvg),
    corner: encodeSvgMaskDataUri(crimsonCornerSvg),
  },
  oceanic: {
    flourish: encodeSvgMaskDataUri(oceanicFlourishSvg),
    corner: encodeSvgMaskDataUri(oceanicCornerSvg),
  },
}

export function applyChronicleOrnamentMasks(root?: HTMLElement | null): void {
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : null)
  if (!target) return
  target.style.setProperty('--theme-chronicle-flourish-mask', CHRONICLE_FLOURISH_MASK_URI)
  target.style.setProperty('--theme-chronicle-corner-mask', CHRONICLE_CORNER_MASK_URI)
  for (const [motif, masks] of Object.entries(THEME_ORNAMENT_MASKS)) {
    target.style.setProperty(`--theme-ornament-${motif}-flourish`, masks.flourish)
    target.style.setProperty(`--theme-ornament-${motif}-corner`, masks.corner)
  }
}

applyChronicleOrnamentMasks()
