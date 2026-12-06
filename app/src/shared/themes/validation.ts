import { BUILT_IN_THEMES, DEFAULT_THEME_ID } from './builtInThemes'
import { isValidHex } from './colorUtils'
import type {
  BuiltInThemeId,
  CloudThemeBundle,
  MapChromeThemeId,
  MapThemeConfig,
  SuggestedShelfTheme,
  ThemeButtonStyle,
  ThemeComponentAppearance,
  ThemeFrameStyle,
  ThemeMode,
  ThemeOrnamentMotif,
  ThemePalette,
  ThemePanelStyle,
  ThemePreferencesState,
  ThemeTexturePreset,
  ThemeTextures,
  ThemeTypography,
  WorkspaceThemeConfig,
} from './types'

const VALID_TEXTURES: ReadonlySet<string> = new Set([
  'none',
  'paper-grain',
  'parchment',
  'linen',
  'starfield',
  'marble-vein',
  'ocean-wave',
  'botanical',
  'custom',
])

const VALID_PANEL_STYLES: ReadonlySet<string> = new Set([
  'solid',
  'elevated',
  'bordered',
  'translucent',
])

const VALID_BUTTON_STYLES: ReadonlySet<string> = new Set([
  'filled',
  'soft',
  'outlined',
  'ornate',
])

const VALID_FRAME_STYLES: ReadonlySet<string> = new Set([
  'none',
  'hairline',
  'corner-filigree',
  'double-rule',
  'chapter-ornament',
])

const VALID_ORNAMENT_MOTIFS: ReadonlySet<string> = new Set([
  'chronicle',
  'academia',
  'midnight',
  'elven',
  'celestial',
  'crimson',
  'oceanic',
])

const VALID_SHELF_THEMES: ReadonlySet<string> = new Set([
  'oak',
  'walnut',
  'studio',
  'slate',
])

const VALID_MAP_CHROME: ReadonlySet<string> = new Set([
  'follow-workspace',
  'cartographer-dark',
  'parchment-light',
])

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/
const MAX_EMBEDDED_DATA_URL_LENGTH = 2_500_000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const PALETTE_KEYS: ReadonlyArray<keyof ThemePalette> = [
  'desk',
  'paper',
  'header',
  'toolbar',
  'tabs',
  'tabActive',
  'edge',
  'ink',
  'mutedInk',
  'accent',
  'accentSoft',
  'accentText',
  'secondaryAccent',
]

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(min, Math.min(max, value))
}

function sanitizeImageDataUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  const trimmed = value.trim()
  if (trimmed.length > MAX_EMBEDDED_DATA_URL_LENGTH) return undefined
  return SAFE_DATA_IMAGE_RE.test(trimmed) ? trimmed : undefined
}

function sanitizeAssetId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return UUID_RE.test(trimmed) ? trimmed : undefined
}

function validatePalette(
  raw: unknown,
  fallback: ThemePalette,
  label: string
): { ok: true; palette: ThemePalette } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: `Theme ${label} palette is missing or invalid.` }
  }
  const obj = raw as Record<string, unknown>
  const out = { ...fallback }
  for (const key of PALETTE_KEYS) {
    const val = obj[key]
    if (typeof val !== 'string' || !isValidHex(val)) {
      return { ok: false, error: `Invalid hex color for ${label}.${key}.` }
    }
    out[key] = val.trim().toLowerCase()
  }
  return { ok: true, palette: out }
}

function normalizeFont(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.replace(/[;{}<>]/g, '').trim()
  return trimmed.length > 0 && trimmed.length <= 120 ? trimmed : fallback
}

export function validateAndNormalizeTheme(
  raw: unknown,
  options?: { preserveId?: boolean }
): { ok: true; theme: WorkspaceThemeConfig } | { ok: false; error: string } {
  let parsed = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { ok: false, error: 'Theme file is not valid JSON.' }
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Theme configuration must be a JSON object.' }
  }

  const obj = parsed as Record<string, unknown>
  const baseTheme =
    BUILT_IN_THEMES.find((t) => t.id === obj.baseThemeId) ?? BUILT_IN_THEMES[0]

  const rawName = typeof obj.name === 'string' ? obj.name.trim() : ''
  if (!rawName || rawName.length > 60) {
    return { ok: false, error: 'Theme name must be between 1 and 60 characters.' }
  }

  const palettesObj = obj.palettes as Record<string, unknown> | undefined
  if (!palettesObj || typeof palettesObj !== 'object') {
    return { ok: false, error: 'Theme must include both light and dark palettes.' }
  }

  const lightRes = validatePalette(palettesObj.light, baseTheme.palettes.light, 'light')
  if (!lightRes.ok) return lightRes

  const darkRes = validatePalette(palettesObj.dark, baseTheme.palettes.dark, 'dark')
  if (!darkRes.ok) return darkRes

  const rawTypo = (obj.typography && typeof obj.typography === 'object'
    ? obj.typography
    : {}) as Record<string, unknown>
  const typography: ThemeTypography = {
    uiFont: normalizeFont(rawTypo.uiFont, baseTheme.typography.uiFont),
    headingFont: normalizeFont(rawTypo.headingFont, baseTheme.typography.headingFont),
    manuscriptFont: normalizeFont(rawTypo.manuscriptFont, baseTheme.typography.manuscriptFont),
    monoFont: normalizeFont(rawTypo.monoFont, baseTheme.typography.monoFont),
  }

  const rawTex = (obj.textures && typeof obj.textures === 'object'
    ? obj.textures
    : {}) as Record<string, unknown>
  const preset: ThemeTexturePreset =
    typeof rawTex.preset === 'string' && VALID_TEXTURES.has(rawTex.preset)
      ? (rawTex.preset as ThemeTexturePreset)
      : baseTheme.textures.preset

  const textures: ThemeTextures = {
    preset,
    opacity: clampNumber(rawTex.opacity, 0, 1, baseTheme.textures.opacity),
    backgroundOpacity: clampNumber(
      rawTex.backgroundOpacity,
      0,
      1,
      baseTheme.textures.backgroundOpacity
    ),
    customTextureAssetId: sanitizeAssetId(rawTex.customTextureAssetId),
    customTextureDataUrl: sanitizeImageDataUrl(rawTex.customTextureDataUrl),
    customBackgroundAssetId: sanitizeAssetId(rawTex.customBackgroundAssetId),
    customBackgroundDataUrl: sanitizeImageDataUrl(rawTex.customBackgroundDataUrl),
  }

  const rawComp = (obj.components && typeof obj.components === 'object'
    ? obj.components
    : {}) as Record<string, unknown>
  const components: ThemeComponentAppearance = {
    borderRadius: Math.round(
      clampNumber(rawComp.borderRadius, 0, 20, baseTheme.components.borderRadius)
    ),
    shadowIntensity: Math.round(
      clampNumber(rawComp.shadowIntensity, 0, 100, baseTheme.components.shadowIntensity)
    ),
    panelStyle:
      typeof rawComp.panelStyle === 'string' && VALID_PANEL_STYLES.has(rawComp.panelStyle)
        ? (rawComp.panelStyle as ThemePanelStyle)
        : baseTheme.components.panelStyle,
    buttonStyle:
      typeof rawComp.buttonStyle === 'string' && VALID_BUTTON_STYLES.has(rawComp.buttonStyle)
        ? (rawComp.buttonStyle as ThemeButtonStyle)
        : baseTheme.components.buttonStyle,
    decorativeFrames:
      typeof rawComp.decorativeFrames === 'boolean'
        ? rawComp.decorativeFrames
        : baseTheme.components.decorativeFrames,
    frameStyle:
      typeof rawComp.frameStyle === 'string' && VALID_FRAME_STYLES.has(rawComp.frameStyle)
        ? (rawComp.frameStyle as ThemeFrameStyle)
        : baseTheme.components.frameStyle,
    ornamentMotif:
      typeof rawComp.ornamentMotif === 'string' && VALID_ORNAMENT_MOTIFS.has(rawComp.ornamentMotif)
        ? (rawComp.ornamentMotif as ThemeOrnamentMotif)
        : baseTheme.components.ornamentMotif,
    manuscriptPaperGlow:
      typeof rawComp.manuscriptPaperGlow === 'boolean'
        ? rawComp.manuscriptPaperGlow
        : baseTheme.components.manuscriptPaperGlow,
    suggestedShelfTheme:
      typeof rawComp.suggestedShelfTheme === 'string' &&
      VALID_SHELF_THEMES.has(rawComp.suggestedShelfTheme)
        ? (rawComp.suggestedShelfTheme as SuggestedShelfTheme)
        : baseTheme.components.suggestedShelfTheme,
  }

  const rawId = typeof obj.id === 'string' ? obj.id.trim() : ''
  const builtInIds = new Set(BUILT_IN_THEMES.map((t) => t.id))
  const safeId =
    options?.preserveId && rawId && !builtInIds.has(rawId) && /^[a-z0-9_-]{3,64}$/i.test(rawId)
      ? rawId
      : `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

  const description =
    typeof obj.description === 'string'
      ? obj.description.trim().slice(0, 160)
      : 'Custom imported workspace theme.'

  return {
    ok: true,
    theme: {
      schemaVersion: 1,
      id: safeId,
      name: rawName,
      description,
      builtIn: false,
      baseThemeId: baseTheme.id as BuiltInThemeId,
      palettes: {
        light: lightRes.palette,
        dark: darkRes.palette,
      },
      typography,
      textures,
      components,
      createdAt:
        typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  }
}

export function serializeThemeForExport(
  theme: WorkspaceThemeConfig,
  resolvedAssets?: Record<string, string>
): string {
  const customTextureDataUrl =
    theme.textures.customTextureDataUrl ||
    (theme.textures.customTextureAssetId
      ? resolvedAssets?.[theme.textures.customTextureAssetId]
      : undefined)
  const customBackgroundDataUrl =
    theme.textures.customBackgroundDataUrl ||
    (theme.textures.customBackgroundAssetId
      ? resolvedAssets?.[theme.textures.customBackgroundAssetId]
      : undefined)

  const exportable: WorkspaceThemeConfig = {
    ...theme,
    builtIn: false,
    textures: {
      ...theme.textures,
      customTextureAssetId: undefined,
      customBackgroundAssetId: undefined,
      customTextureDataUrl: sanitizeImageDataUrl(customTextureDataUrl),
      customBackgroundDataUrl: sanitizeImageDataUrl(customBackgroundDataUrl),
    },
  }
  return JSON.stringify(exportable, null, 2)
}

export function defaultThemePreferences(mode: ThemeMode = 'light'): ThemePreferencesState {
  return {
    activeThemeId: DEFAULT_THEME_ID,
    mode,
    syncEditorFont: false,
    syncBookshelfTheme: false,
    mapTheme: {
      chromeTheme: 'follow-workspace',
      isolateMapArtwork: true,
    },
    customThemes: [],
  }
}

export function parseThemePreferences(raw: unknown): ThemePreferencesState {
  const fallback = defaultThemePreferences('light')
  let parsed = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return fallback
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback

  const obj = parsed as Record<string, unknown>
  const mode: ThemeMode = obj.mode === 'dark' ? 'dark' : 'light'
  const syncEditorFont = typeof obj.syncEditorFont === 'boolean' ? obj.syncEditorFont : false
  const syncBookshelfTheme =
    typeof obj.syncBookshelfTheme === 'boolean' ? obj.syncBookshelfTheme : false

  const rawMap = (obj.mapTheme && typeof obj.mapTheme === 'object'
    ? obj.mapTheme
    : {}) as Record<string, unknown>
  const mapTheme: MapThemeConfig = {
    chromeTheme:
      typeof rawMap.chromeTheme === 'string' && VALID_MAP_CHROME.has(rawMap.chromeTheme)
        ? (rawMap.chromeTheme as MapChromeThemeId)
        : 'follow-workspace',
    isolateMapArtwork: true,
  }

  const customThemes: WorkspaceThemeConfig[] = []
  if (Array.isArray(obj.customThemes)) {
    const seen = new Set<string>()
    for (const candidate of obj.customThemes.slice(0, 40)) {
      const res = validateAndNormalizeTheme(candidate, { preserveId: true })
      if (res.ok && !seen.has(res.theme.id)) {
        seen.add(res.theme.id)
        customThemes.push(res.theme)
      }
    }
  }

  const allIds = new Set([
    ...BUILT_IN_THEMES.map((t) => t.id),
    ...customThemes.map((t) => t.id),
  ])
  const activeThemeId =
    typeof obj.activeThemeId === 'string' && allIds.has(obj.activeThemeId)
      ? obj.activeThemeId
      : DEFAULT_THEME_ID

  return {
    activeThemeId,
    mode,
    syncEditorFont,
    syncBookshelfTheme,
    mapTheme,
    customThemes,
  }
}

export function sanitizeThemesForCloudSync(prefs: ThemePreferencesState): CloudThemeBundle {
  return {
    schemaVersion: 1,
    activeThemeId: prefs.activeThemeId,
    mode: prefs.mode,
    syncEditorFont: prefs.syncEditorFont,
    syncBookshelfTheme: prefs.syncBookshelfTheme,
    mapTheme: { ...prefs.mapTheme, isolateMapArtwork: true },
    customThemes: prefs.customThemes.map((theme) => ({
      ...theme,
      textures: {
        preset: theme.textures.preset === 'custom' ? 'none' : theme.textures.preset,
        opacity: theme.textures.opacity,
        backgroundOpacity: theme.textures.backgroundOpacity,
      },
    })),
  }
}

export function validateCloudThemeBundle(raw: unknown): CloudThemeBundle | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const parsed = parseThemePreferences(raw)
  return sanitizeThemesForCloudSync(parsed)
}
