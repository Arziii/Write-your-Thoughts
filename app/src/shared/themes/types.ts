export type ThemeMode = 'light' | 'dark'

export type BuiltInThemeId =
  | 'current-default'
  | 'ancient-chronicle'
  | 'dark-academia'
  | 'midnight-kingdom'
  | 'elven-sanctuary'
  | 'celestial-archive'
  | 'crimson-empire'
  | 'oceanic-kingdom'
  | 'minimal-writer'

export type ThemeTexturePreset =
  | 'none'
  | 'paper-grain'
  | 'parchment'
  | 'linen'
  | 'starfield'
  | 'marble-vein'
  | 'ocean-wave'
  | 'botanical'
  | 'custom'

export type ThemePanelStyle = 'solid' | 'elevated' | 'bordered' | 'translucent'
export type ThemeButtonStyle = 'filled' | 'soft' | 'outlined' | 'ornate'
export type ThemeFrameStyle = 'none' | 'hairline' | 'corner-filigree' | 'double-rule' | 'chapter-ornament'
export type ThemeOrnamentMotif =
  | 'chronicle'
  | 'academia'
  | 'midnight'
  | 'elven'
  | 'celestial'
  | 'crimson'
  | 'oceanic'
export type MapChromeThemeId = 'follow-workspace' | 'cartographer-dark' | 'parchment-light'
export type SuggestedShelfTheme = 'oak' | 'walnut' | 'studio' | 'slate'

export interface ThemePalette {
  desk: string
  paper: string
  header: string
  toolbar: string
  tabs: string
  tabActive: string
  edge: string
  ink: string
  mutedInk: string
  accent: string
  accentSoft: string
  accentText: string
  secondaryAccent: string
}

export interface ThemeTypography {
  uiFont: string
  headingFont: string
  manuscriptFont: string
  monoFont: string
}

export interface ThemeTextures {
  preset: ThemeTexturePreset
  opacity: number // 0..1
  customTextureAssetId?: string
  customTextureDataUrl?: string
  customBackgroundAssetId?: string
  customBackgroundDataUrl?: string
  backgroundOpacity: number // 0..1
}

export interface ThemeComponentAppearance {
  borderRadius: number // 0..20 (px)
  shadowIntensity: number // 0..100
  panelStyle: ThemePanelStyle
  buttonStyle: ThemeButtonStyle
  decorativeFrames: boolean
  frameStyle: ThemeFrameStyle
  ornamentMotif?: ThemeOrnamentMotif
  manuscriptPaperGlow: boolean
  suggestedShelfTheme: SuggestedShelfTheme
}

export interface WorkspaceThemeConfig {
  schemaVersion: 1
  id: string
  name: string
  description: string
  builtIn: boolean
  baseThemeId?: BuiltInThemeId
  palettes: {
    light: ThemePalette
    dark: ThemePalette
  }
  typography: ThemeTypography
  textures: ThemeTextures
  components: ThemeComponentAppearance
  createdAt?: string
  updatedAt?: string
}

export interface MapThemeConfig {
  chromeTheme: MapChromeThemeId
  isolateMapArtwork: true
}

export interface ThemePreferencesState {
  activeThemeId: string
  mode: ThemeMode
  syncEditorFont: boolean
  syncBookshelfTheme: boolean
  mapTheme: MapThemeConfig
  customThemes: WorkspaceThemeConfig[]
}

export interface CloudThemeBundle {
  schemaVersion: 1
  activeThemeId: string
  mode: ThemeMode
  syncEditorFont: boolean
  syncBookshelfTheme: boolean
  mapTheme: MapThemeConfig
  customThemes: WorkspaceThemeConfig[]
}

export const THEME_ASSET_LIMIT = 8 * 1024 * 1024 // 8 MB
export const THEME_JSON_LIMIT = 5 * 1024 * 1024 // 5 MB
