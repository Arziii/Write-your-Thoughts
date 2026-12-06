import {
  deriveAccentScale,
  deriveSurfaceScale,
  getTextureDataUri,
  hexToHslTriplet,
  hexToRgb,
  resolveThemeOrnamentMotif,
  type ThemeMode,
  type WorkspaceThemeConfig,
} from '../../../shared/themes'

const EXACT_DEFAULT_LIGHT_VARS: Record<string, string> = {
  '--surface-50': '38 22% 8%',
  '--surface-100': '38 20% 12%',
  '--surface-200': '38 18% 16%',
  '--surface-300': '38 16% 22%',
  '--surface-400': '38 14% 30%',
  '--surface-500': '38 12% 40%',
  '--surface-600': '38 11% 52%',
  '--surface-700': '40 14% 68%',
  '--surface-800': '42 16% 80%',
  '--surface-850': '42 20% 89%',
  '--surface-900': '43 26% 94%',
  '--surface-950': '44 36% 97%',
  '--brand-green': '113 39% 25%',
  '--brand-green-bg': '104 30% 92%',
  '--brand-green-fg': '0 0% 100%',
  '--studio-desk': '42 21% 90%',
  '--studio-paper': '45 49% 97%',
  '--studio-header': '43 32% 95%',
  '--studio-toolbar': '43 23% 92%',
  '--studio-tabs': '100 12% 90%',
  '--studio-tab-active': '43 32% 97%',
  '--studio-edge': '42 16% 76%',
  '--studio-shadow': '35 33% 24%',
  '--studio-ink': '38 18% 15%',
}

const EXACT_DEFAULT_DARK_VARS: Record<string, string> = {
  '--surface-950': '42 8% 13%',
  '--surface-900': '42 8% 16%',
  '--surface-850': '42 7% 20%',
  '--surface-800': '42 7% 25%',
  '--surface-700': '42 7% 32%',
  '--surface-600': '42 7% 45%',
  '--surface-500': '42 8% 58%',
  '--surface-400': '42 10% 70%',
  '--surface-300': '42 12% 79%',
  '--surface-200': '42 14% 86%',
  '--surface-100': '42 16% 91%',
  '--surface-50': '42 18% 95%',
  '--brand-green': '106 23% 69%',
  '--brand-green-bg': '105 13% 26%',
  '--brand-green-fg': '42 8% 13%',
  '--studio-desk': '46 6% 17%',
  '--studio-paper': '42 8% 23%',
  '--studio-header': '45 7% 22%',
  '--studio-toolbar': '44 7% 19%',
  '--studio-tabs': '48 7% 16%',
  '--studio-tab-active': '46 8% 26%',
  '--studio-edge': '46 7% 31%',
  '--studio-shadow': '0 0% 0%',
  '--studio-ink': '42 18% 84%',
}

export interface ResolvedThemeAssetUrls {
  textureUrl?: string
  backgroundUrl?: string
}

export function themeTextureImage(theme: WorkspaceThemeConfig, mode: ThemeMode, resolvedUrl?: string): string {
  if (theme.textures.preset === 'custom') {
    const url = resolvedUrl || theme.textures.customTextureDataUrl
    return url ? `url("${url}")` : 'none'
  }
  return getTextureDataUri(theme.textures.preset, mode, theme.palettes[mode].secondaryAccent)
}

export function chapterPaperTexture(theme: WorkspaceThemeConfig, mode: ThemeMode, textureImage: string): string {
  const family = theme.baseThemeId ?? theme.id
  if (family === 'current-default' || family === 'minimal-writer') return 'none'
  if (theme.textures.preset === 'none' || textureImage === 'none' || theme.textures.opacity <= 0) {
    return 'none'
  }
  const intensity = family === 'ancient-chronicle' ? 54 : 38
  const textureShare = Math.min(1, theme.textures.opacity) * intensity
  const veil = `color-mix(in srgb, ${theme.palettes[mode].paper} ${100 - textureShare}%, transparent)`
  return `linear-gradient(${veil}, ${veil}), ${textureImage}`
}

function buildShadowTokens(
  shadowHex: string,
  intensity: number,
  mode: ThemeMode
): { card: string; paper: string } {
  const [r, g, b] = hexToRgb(shadowHex)
  const scale = Math.max(0, Math.min(1, intensity / 100))
  const baseAlpha = (mode === 'dark' ? 0.55 : 0.18) * scale
  const farAlpha = (mode === 'dark' ? 0.42 : 0.14) * scale
  if (scale <= 0.02) {
    return { card: 'none', paper: 'none' }
  }
  return {
    card: `0 2px 8px rgba(${r}, ${g}, ${b}, ${baseAlpha.toFixed(3)})`,
    paper: `0 3px 10px rgba(${r}, ${g}, ${b}, ${(baseAlpha * 0.9).toFixed(3)}), 0 18px 44px rgba(${r}, ${g}, ${b}, ${farAlpha.toFixed(3)})`,
  }
}

export function buildThemeCssVariables(
  theme: WorkspaceThemeConfig,
  mode: ThemeMode,
  resolvedUrls?: ResolvedThemeAssetUrls
): Record<string, string> {
  const palette = theme.palettes[mode]
  const isUnmodifiedDefault = theme.id === 'current-default' && theme.builtIn
  const surfaceScale = isUnmodifiedDefault
    ? mode === 'dark'
      ? EXACT_DEFAULT_DARK_VARS
      : EXACT_DEFAULT_LIGHT_VARS
    : deriveSurfaceScale(palette, mode)
  const accentScale = deriveAccentScale(palette.accent)
  const shadowColor = mode === 'dark' ? '#000000' : palette.edge
  const shadows = buildShadowTokens(shadowColor, theme.components.shadowIntensity, mode)

  const textureUri = themeTextureImage(theme, mode, resolvedUrls?.textureUrl)

  const rawBgUrl =
    resolvedUrls?.backgroundUrl || theme.textures.customBackgroundDataUrl || ''
  const bgUri = rawBgUrl ? `url("${rawBgUrl}")` : 'none'

  const radiusMd = Math.max(0, Math.min(20, theme.components.borderRadius))
  const radiusSm = Math.max(0, Math.round(radiusMd * 0.7))
  const radiusLg = Math.round(radiusMd * 1.25)
  const radiusXl = Math.round(radiusMd * 1.6)

  const studioVars: Record<string, string> = isUnmodifiedDefault
    ? {}
    : {
        '--studio-desk': hexToHslTriplet(palette.desk),
        '--studio-paper': hexToHslTriplet(palette.paper),
        '--studio-header': hexToHslTriplet(palette.header),
        '--studio-toolbar': hexToHslTriplet(palette.toolbar),
        '--studio-tabs': hexToHslTriplet(palette.tabs),
        '--studio-tab-active': hexToHslTriplet(palette.tabActive),
        '--studio-edge': hexToHslTriplet(palette.edge),
        '--studio-shadow': mode === 'dark' ? '0 0% 0%' : hexToHslTriplet(palette.edge),
        '--studio-ink': hexToHslTriplet(palette.ink),
        '--brand-green': hexToHslTriplet(palette.accent),
        '--brand-green-bg': hexToHslTriplet(palette.accentSoft),
        '--brand-green-fg': hexToHslTriplet(palette.accentText),
      }

  return {
    ...surfaceScale,
    ...accentScale,
    ...studioVars,
    '--theme-secondary': hexToHslTriplet(palette.secondaryAccent),
    '--theme-font-ui': theme.typography.uiFont,
    '--theme-font-heading': theme.typography.headingFont,
    '--theme-font-manuscript': theme.typography.manuscriptFont,
    '--theme-font-mono': theme.typography.monoFont,
    '--theme-radius-sm': `${radiusSm}px`,
    '--theme-radius-md': `${radiusMd}px`,
    '--theme-radius-lg': `${radiusLg}px`,
    '--theme-radius-xl': `${radiusXl}px`,
    '--theme-shadow-card': shadows.card,
    '--theme-shadow-paper': shadows.paper,
    '--theme-texture-image': textureUri,
    '--theme-texture-size': theme.textures.preset === 'custom' ? '320px 320px' : 'auto',
    '--theme-texture-opacity': String(
      theme.textures.preset === 'none' ? 0 : Math.max(0, Math.min(1, theme.textures.opacity))
    ),
    '--theme-chapter-paper-image': chapterPaperTexture(theme, mode, textureUri),
    '--theme-bg-image': bgUri,
    '--theme-bg-opacity': String(
      rawBgUrl ? Math.max(0, Math.min(1, theme.textures.backgroundOpacity)) : 0
    ),
    '--theme-paper-glow': theme.components.manuscriptPaperGlow
      ? `0 0 0 1px hsl(var(--theme-secondary) / 0.16), ${shadows.paper}`
      : shadows.paper,
  }
}

export function applyThemeToDocument(
  theme: WorkspaceThemeConfig,
  mode: ThemeMode,
  resolvedUrls?: ResolvedThemeAssetUrls
): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.toggle('dark', mode === 'dark')
  root.dataset.workspaceTheme = theme.id
  root.dataset.workspaceThemeFamily = theme.baseThemeId ?? theme.id
  root.dataset.panelStyle = theme.components.panelStyle
  root.dataset.buttonStyle = theme.components.buttonStyle
  root.dataset.frameStyle = theme.components.decorativeFrames
    ? theme.components.frameStyle
    : 'none'
  root.dataset.ornamentMotif = resolveThemeOrnamentMotif(theme)

  const vars = buildThemeCssVariables(theme, mode, resolvedUrls)
  for (const [prop, val] of Object.entries(vars)) {
    root.style.setProperty(prop, val)
  }
}
