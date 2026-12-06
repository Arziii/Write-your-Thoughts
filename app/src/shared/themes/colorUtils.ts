import type { ThemeMode, ThemePalette } from './types'

const HEX_RE = /^#[0-9a-fA-F]{6}$/

export function isValidHex(hex: string): boolean {
  return typeof hex === 'string' && HEX_RE.test(hex.trim())
}

export function normalizeHex(hex: string, fallback = '#2d5a27'): string {
  if (typeof hex !== 'string') return fallback
  const trimmed = hex.trim()
  return HEX_RE.test(trimmed) ? trimmed.toLowerCase() : fallback
}

export function hexToRgb(hex: string): [number, number, number] {
  const safe = normalizeHex(hex, '#000000')
  const r = Number.parseInt(safe.slice(1, 3), 16)
  const g = Number.parseInt(safe.slice(3, 5), 16)
  const b = Number.parseInt(safe.slice(5, 7), 16)
  return [r, g, b]
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
  )
}

export function hexToHsl(hex: string): [number, number, number] {
  const [rRaw, gRaw, bRaw] = hexToRgb(hex)
  const r = rRaw / 255
  const g = gRaw / 255
  const b = bRaw / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      default:
        h = (r - g) / d + 4
        break
    }
    h /= 6
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)]
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360
  const sat = Math.max(0, Math.min(100, s)) / 100
  const lig = Math.max(0, Math.min(100, l)) / 100
  const k = (n: number) => (n + hue / 30) % 12
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return rgbToHex(255 * f(0), 255 * f(8), 255 * f(4))
}

export function hexToHslTriplet(hex: string): string {
  const [h, s, l] = hexToHsl(hex)
  return `${h} ${s}% ${l}%`
}

export function mixHex(hexA: string, hexB: string, t: number): string {
  const ratio = Math.max(0, Math.min(1, t))
  const [r1, g1, b1] = hexToRgb(hexA)
  const [r2, g2, b2] = hexToRgb(hexB)
  return rgbToHex(r1 + (r2 - r1) * ratio, g1 + (g2 - g1) * ratio, b1 + (b2 - b1) * ratio)
}

function relativeLuminance(hex: string): number {
  const toLinear = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  const [r, g, b] = hexToRgb(hex)
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex)
  const l2 = relativeLuminance(bgHex)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

export type ContrastGrade = 'AAA' | 'AA' | 'AA-Large' | 'Fail'

export function getContrastGrade(ratio: number): ContrastGrade {
  if (ratio >= 7) return 'AAA'
  if (ratio >= 4.5) return 'AA'
  if (ratio >= 3) return 'AA-Large'
  return 'Fail'
}

export function autoFixReadableColor(
  fgHex: string,
  bgHex: string,
  minRatio = 4.6
): string {
  if (contrastRatio(fgHex, bgHex) >= minRatio) return normalizeHex(fgHex)
  const bgLum = relativeLuminance(bgHex)
  const targetEnd = bgLum > 0.35 ? '#0f1114' : '#f9f8f6'
  for (let step = 1; step <= 20; step += 1) {
    const candidate = mixHex(fgHex, targetEnd, step / 20)
    if (contrastRatio(candidate, bgHex) >= minRatio) return candidate
  }
  return targetEnd
}

export interface PaletteContrastReport {
  inkOnPaper: number
  mutedOnPaper: number
  inkOnDesk: number
  accentTextOnAccent: number
  accentOnSoft: number
  passingAA: boolean
}

export function evaluatePaletteContrast(palette: ThemePalette): PaletteContrastReport {
  const inkOnPaper = contrastRatio(palette.ink, palette.paper)
  const mutedOnPaper = contrastRatio(palette.mutedInk, palette.paper)
  const inkOnDesk = contrastRatio(palette.ink, palette.desk)
  const accentTextOnAccent = contrastRatio(palette.accentText, palette.accent)
  const accentOnSoft = contrastRatio(palette.accent, palette.accentSoft)
  const passingAA =
    inkOnPaper >= 4.5 &&
    mutedOnPaper >= 4.5 &&
    inkOnDesk >= 4.5 &&
    accentTextOnAccent >= 4.5
  return {
    inkOnPaper,
    mutedOnPaper,
    inkOnDesk,
    accentTextOnAccent,
    accentOnSoft,
    passingAA,
  }
}

/**
 * Derives Tailwind's `surface-50`..`surface-950` scale in HSL triplets where
 * `surface-50` is high-contrast foreground text and `surface-950` is base canvas,
 * preserving the existing light/dark surface inversion contract.
 */
export function deriveSurfaceScale(
  palette: ThemePalette,
  mode: ThemeMode
): Record<string, string> {
  const fg = palette.ink
  const muted = palette.mutedInk
  const edge = palette.edge
  const card = palette.paper
  const base = mode === 'dark' ? palette.desk : palette.paper
  const elevated = mode === 'dark' ? mixHex(palette.desk, palette.paper, 0.38) : palette.header
  const hover = mode === 'dark' ? mixHex(palette.paper, edge, 0.32) : palette.toolbar

  return {
    '--surface-50': hexToHslTriplet(fg),
    '--surface-100': hexToHslTriplet(mixHex(fg, muted, 0.16)),
    '--surface-200': hexToHslTriplet(mixHex(fg, muted, 0.34)),
    '--surface-300': hexToHslTriplet(mixHex(fg, muted, 0.56)),
    '--surface-400': hexToHslTriplet(mixHex(muted, fg, 0.12)),
    '--surface-500': hexToHslTriplet(muted),
    '--surface-600': hexToHslTriplet(mixHex(muted, edge, 0.45)),
    '--surface-700': hexToHslTriplet(edge),
    '--surface-800': hexToHslTriplet(mixHex(edge, hover, 0.48)),
    '--surface-850': hexToHslTriplet(hover),
    '--surface-900': hexToHslTriplet(elevated),
    '--surface-950': hexToHslTriplet(mode === 'light' ? mixHex(card, palette.desk, 0.25) : base),
  }
}

export function deriveAccentScale(accentHex: string): Record<string, string> {
  const [h, s, l] = hexToHsl(accentHex)
  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(val)))
  const sat = clamp(s, 14, 88)
  return {
    '--accent-50': `${h} ${sat}% 96%`,
    '--accent-100': `${h} ${sat}% 91%`,
    '--accent-200': `${h} ${sat}% 84%`,
    '--accent-300': `${h} ${sat}% 74%`,
    '--accent-400': `${h} ${sat}% ${clamp(l + 10, 46, 76)}%`,
    '--accent-500': `${h} ${sat}% ${clamp(l + 4, 38, 68)}%`,
    '--accent-600': `${h} ${sat}% ${clamp(l, 28, 60)}%`,
    '--accent-700': `${h} ${sat}% ${clamp(l - 8, 22, 52)}%`,
    '--accent-800': `${h} ${sat}% ${clamp(l - 16, 16, 42)}%`,
    '--accent-900': `${h} ${sat}% ${clamp(l - 24, 10, 32)}%`,
  }
}
