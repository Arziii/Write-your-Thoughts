import { create } from 'zustand'
import {
  BUILT_IN_THEMES,
  DEFAULT_THEME_ID,
  cloneThemeForCustomization,
  defaultThemePreferences,
  parseThemePreferences,
  serializeThemeForExport,
  validateAndNormalizeTheme,
  validateCloudThemeBundle,
  type CloudThemeBundle,
  type MapChromeThemeId,
  type ThemeMode,
  type ThemePreferencesState,
  type WorkspaceThemeConfig,
} from '../../../shared/themes'
import { applyThemeToDocument, type ResolvedThemeAssetUrls } from '../services/themeEngine'

const STORAGE_KEY = 'wyt_theme_prefs_v1'
const userStorageKey = (userId: string) => `${STORAGE_KEY}_${userId}`

function readStoredPrefs(userId?: string | null): ThemePreferencesState {
  try {
    if (userId) {
      const perUser = localStorage.getItem(userStorageKey(userId))
      if (perUser) return parseThemePreferences(perUser)
    }
    const globalRaw = localStorage.getItem(STORAGE_KEY)
    if (globalRaw) return parseThemePreferences(globalRaw)
  } catch {
    // Ignore storage read failures in headless tests.
  }
  return defaultThemePreferences('light')
}

function persistPrefs(prefs: ThemePreferencesState, userId?: string | null): void {
  const payload = JSON.stringify(prefs)
  try {
    localStorage.setItem(STORAGE_KEY, payload)
    if (userId) localStorage.setItem(userStorageKey(userId), payload)
  } catch {
    // Ignore quota errors in browser mock.
  }
  if (typeof window !== 'undefined' && window.api?.themes?.saveCustom) {
    void window.api.themes.saveCustom(JSON.stringify(prefs.customThemes)).catch(() => {})
  }
}

export function resolveThemeById(
  themeId: string,
  customThemes: WorkspaceThemeConfig[]
): WorkspaceThemeConfig {
  return (
    BUILT_IN_THEMES.find((t) => t.id === themeId) ??
    customThemes.find((t) => t.id === themeId) ??
    BUILT_IN_THEMES.find((t) => t.id === DEFAULT_THEME_ID)!
  )
}

interface ThemeStore extends ThemePreferencesState {
  currentUserId: string | null
  previewTheme: WorkspaceThemeConfig | null
  previewMode: ThemeMode | null
  resolvedAssets: Record<string, string>

  getAllThemes: () => WorkspaceThemeConfig[]
  getActiveTheme: () => WorkspaceThemeConfig
  applyCurrentTheme: () => void
  ensureAssetsLoaded: (theme: WorkspaceThemeConfig) => Promise<void>

  hydrateForUser: (userId: string | null, preferredMode?: ThemeMode) => Promise<void>
  selectTheme: (themeId: string) => void
  setMode: (mode: ThemeMode) => void
  setSyncEditorFont: (enabled: boolean) => void
  setSyncBookshelfTheme: (enabled: boolean) => void
  setMapChromeTheme: (chromeTheme: MapChromeThemeId) => void

  setPreviewTheme: (theme: WorkspaceThemeConfig | null, mode?: ThemeMode | null) => void
  cacheResolvedAsset: (assetId: string, dataUrl: string) => void

  saveCustomTheme: (theme: WorkspaceThemeConfig, selectAfterSave?: boolean) => WorkspaceThemeConfig
  duplicateTheme: (sourceId: string, newName?: string) => WorkspaceThemeConfig
  renameCustomTheme: (themeId: string, newName: string) => void
  deleteCustomTheme: (themeId: string) => void
  resetCustomTheme: (themeId: string) => WorkspaceThemeConfig | null

  importThemeJson: (jsonText: string, selectAfterImport?: boolean) => { ok: true; theme: WorkspaceThemeConfig } | { ok: false; error: string }
  exportThemeJson: (themeId: string) => string | null
  mergeCloudThemeBundle: (raw: unknown) => void
}

const initialPrefs = readStoredPrefs()

function getUrlsForTheme(
  theme: WorkspaceThemeConfig,
  resolvedAssets: Record<string, string>
): ResolvedThemeAssetUrls {
  return {
    textureUrl: theme.textures.customTextureAssetId
      ? resolvedAssets[theme.textures.customTextureAssetId]
      : undefined,
    backgroundUrl: theme.textures.customBackgroundAssetId
      ? resolvedAssets[theme.textures.customBackgroundAssetId]
      : undefined,
  }
}

export const useThemeStore = create<ThemeStore>((set, get) => ({
  ...initialPrefs,
  currentUserId: null,
  previewTheme: null,
  previewMode: null,
  resolvedAssets: {},

  getAllThemes: () => [...BUILT_IN_THEMES, ...get().customThemes],

  getActiveTheme: () => {
    const state = get()
    return state.previewTheme ?? resolveThemeById(state.activeThemeId, state.customThemes)
  },

  applyCurrentTheme: () => {
    const state = get()
    const effectiveTheme =
      state.previewTheme ?? resolveThemeById(state.activeThemeId, state.customThemes)
    const effectiveMode = state.previewMode ?? state.mode
    applyThemeToDocument(
      effectiveTheme,
      effectiveMode,
      getUrlsForTheme(effectiveTheme, state.resolvedAssets)
    )
  },

  ensureAssetsLoaded: async (theme) => {
    const loader = typeof window !== 'undefined' ? window.api?.themes?.loadAsset : undefined
    if (!loader) return
    const needed = [
      theme.textures.customTextureAssetId,
      theme.textures.customBackgroundAssetId,
    ].filter((id): id is string => Boolean(id && !get().resolvedAssets[id]))

    if (needed.length === 0) return

    const entries = await Promise.all(
      needed.map(async (id) => {
        const dataUrl = await loader(id).catch(() => null)
        return dataUrl ? ([id, dataUrl] as const) : null
      })
    )

    const valid = entries.filter((e): e is readonly [string, string] => e !== null)
    if (valid.length === 0) return

    set((state) => ({
      resolvedAssets: {
        ...state.resolvedAssets,
        ...Object.fromEntries(valid),
      },
    }))
    get().applyCurrentTheme()
  },

  hydrateForUser: async (userId, preferredMode) => {
    const stored = readStoredPrefs(userId)
    let customThemes = stored.customThemes

    if (typeof window !== 'undefined' && window.api?.themes?.loadCustom) {
      try {
        const rawDisk = await window.api.themes.loadCustom()
        if (rawDisk) {
          const parsedDisk: unknown = JSON.parse(rawDisk)
          if (Array.isArray(parsedDisk)) {
            const byId = new Map<string, WorkspaceThemeConfig>()
            for (const t of customThemes) byId.set(t.id, t)
            for (const candidate of parsedDisk) {
              const res = validateAndNormalizeTheme(candidate, { preserveId: true })
              if (res.ok) byId.set(res.theme.id, res.theme)
            }
            customThemes = [...byId.values()]
          }
        }
      } catch {
        // Ignore corrupt disk theme file.
      }
    }

    const mode = preferredMode ?? stored.mode
    const activeThemeId =
      BUILT_IN_THEMES.some((t) => t.id === stored.activeThemeId) ||
      customThemes.some((t) => t.id === stored.activeThemeId)
        ? stored.activeThemeId
        : DEFAULT_THEME_ID

    const nextPrefs: ThemePreferencesState = {
      activeThemeId,
      mode,
      syncEditorFont: stored.syncEditorFont,
      syncBookshelfTheme: stored.syncBookshelfTheme,
      mapTheme: stored.mapTheme,
      customThemes,
    }

    persistPrefs(nextPrefs, userId)
    set({ ...nextPrefs, currentUserId: userId, previewTheme: null, previewMode: null })
    const active = resolveThemeById(activeThemeId, customThemes)
    get().applyCurrentTheme()
    void get().ensureAssetsLoaded(active)
  },

  selectTheme: (themeId) => {
    const state = get()
    const resolved = resolveThemeById(themeId, state.customThemes)
    const nextPrefs: ThemePreferencesState = {
      activeThemeId: resolved.id,
      mode: state.mode,
      syncEditorFont: state.syncEditorFont,
      syncBookshelfTheme: state.syncBookshelfTheme,
      mapTheme: state.mapTheme,
      customThemes: state.customThemes,
    }
    persistPrefs(nextPrefs, state.currentUserId)
    set({ activeThemeId: resolved.id })
    get().applyCurrentTheme()
    void get().ensureAssetsLoaded(resolved)
  },

  setMode: (mode) => {
    const state = get()
    const nextPrefs: ThemePreferencesState = {
      activeThemeId: state.activeThemeId,
      mode,
      syncEditorFont: state.syncEditorFont,
      syncBookshelfTheme: state.syncBookshelfTheme,
      mapTheme: state.mapTheme,
      customThemes: state.customThemes,
    }
    persistPrefs(nextPrefs, state.currentUserId)
    set({ mode })
    get().applyCurrentTheme()
  },

  setSyncEditorFont: (syncEditorFont) => {
    const state = get()
    const nextPrefs: ThemePreferencesState = {
      activeThemeId: state.activeThemeId,
      mode: state.mode,
      syncEditorFont,
      syncBookshelfTheme: state.syncBookshelfTheme,
      mapTheme: state.mapTheme,
      customThemes: state.customThemes,
    }
    persistPrefs(nextPrefs, state.currentUserId)
    set({ syncEditorFont })
  },

  setSyncBookshelfTheme: (syncBookshelfTheme) => {
    const state = get()
    const nextPrefs: ThemePreferencesState = {
      activeThemeId: state.activeThemeId,
      mode: state.mode,
      syncEditorFont: state.syncEditorFont,
      syncBookshelfTheme,
      mapTheme: state.mapTheme,
      customThemes: state.customThemes,
    }
    persistPrefs(nextPrefs, state.currentUserId)
    set({ syncBookshelfTheme })
  },

  setMapChromeTheme: (chromeTheme) => {
    const state = get()
    const mapTheme = { chromeTheme, isolateMapArtwork: true as const }
    const nextPrefs: ThemePreferencesState = {
      activeThemeId: state.activeThemeId,
      mode: state.mode,
      syncEditorFont: state.syncEditorFont,
      syncBookshelfTheme: state.syncBookshelfTheme,
      mapTheme,
      customThemes: state.customThemes,
    }
    persistPrefs(nextPrefs, state.currentUserId)
    set({ mapTheme })
  },

  setPreviewTheme: (previewTheme, previewMode = null) => {
    set({ previewTheme, previewMode })
    get().applyCurrentTheme()
    if (previewTheme) void get().ensureAssetsLoaded(previewTheme)
  },

  cacheResolvedAsset: (assetId, dataUrl) => {
    set((state) => ({
      resolvedAssets: {
        ...state.resolvedAssets,
        [assetId]: dataUrl,
      },
    }))
    get().applyCurrentTheme()
  },

  saveCustomTheme: (theme, selectAfterSave = true) => {
    const state = get()
    const safeTheme: WorkspaceThemeConfig = {
      ...theme,
      builtIn: false,
      updatedAt: new Date().toISOString(),
      createdAt: theme.createdAt ?? new Date().toISOString(),
    }
    const exists = state.customThemes.some((t) => t.id === safeTheme.id)
    const customThemes = exists
      ? state.customThemes.map((t) => (t.id === safeTheme.id ? safeTheme : t))
      : [...state.customThemes, safeTheme]

    const activeThemeId = selectAfterSave ? safeTheme.id : state.activeThemeId
    const nextPrefs: ThemePreferencesState = {
      activeThemeId,
      mode: state.mode,
      syncEditorFont: state.syncEditorFont,
      syncBookshelfTheme: state.syncBookshelfTheme,
      mapTheme: state.mapTheme,
      customThemes,
    }
    persistPrefs(nextPrefs, state.currentUserId)
    set({ customThemes, activeThemeId, previewTheme: null, previewMode: null })
    get().applyCurrentTheme()
    return safeTheme
  },

  duplicateTheme: (sourceId, newName) => {
    const state = get()
    const source = resolveThemeById(sourceId, state.customThemes)
    const copy = cloneThemeForCustomization(source, {
      name: newName?.trim() || `${source.name} Copy`,
    })
    return state.saveCustomTheme(copy, true)
  },

  renameCustomTheme: (themeId, newName) => {
    const trimmed = newName.trim().slice(0, 60)
    if (!trimmed) return
    const state = get()
    const customThemes = state.customThemes.map((t) =>
      t.id === themeId ? { ...t, name: trimmed, updatedAt: new Date().toISOString() } : t
    )
    const nextPrefs: ThemePreferencesState = {
      activeThemeId: state.activeThemeId,
      mode: state.mode,
      syncEditorFont: state.syncEditorFont,
      syncBookshelfTheme: state.syncBookshelfTheme,
      mapTheme: state.mapTheme,
      customThemes,
    }
    persistPrefs(nextPrefs, state.currentUserId)
    set({ customThemes })
  },

  deleteCustomTheme: (themeId) => {
    const state = get()
    const deleted = state.customThemes.find((t) => t.id === themeId)
    if (!deleted) return
    const customThemes = state.customThemes.filter((t) => t.id !== themeId)
    const activeThemeId =
      state.activeThemeId === themeId ? DEFAULT_THEME_ID : state.activeThemeId
    const nextPrefs: ThemePreferencesState = {
      activeThemeId,
      mode: state.mode,
      syncEditorFont: state.syncEditorFont,
      syncBookshelfTheme: state.syncBookshelfTheme,
      mapTheme: state.mapTheme,
      customThemes,
    }
    persistPrefs(nextPrefs, state.currentUserId)
    set({ customThemes, activeThemeId, previewTheme: null, previewMode: null })
    get().applyCurrentTheme()

    const deleter = typeof window !== 'undefined' ? window.api?.themes?.deleteAsset : undefined
    if (deleter) {
      if (deleted.textures.customTextureAssetId) {
        void deleter(deleted.textures.customTextureAssetId).catch(() => {})
      }
      if (deleted.textures.customBackgroundAssetId) {
        void deleter(deleted.textures.customBackgroundAssetId).catch(() => {})
      }
    }
  },

  resetCustomTheme: (themeId) => {
    const state = get()
    const existing = state.customThemes.find((t) => t.id === themeId)
    if (!existing) return null
    const base =
      BUILT_IN_THEMES.find((t) => t.id === existing.baseThemeId) ?? BUILT_IN_THEMES[0]
    const resetTheme: WorkspaceThemeConfig = {
      ...cloneThemeForCustomization(base, { id: existing.id, name: existing.name }),
      createdAt: existing.createdAt,
    }
    return state.saveCustomTheme(resetTheme, state.activeThemeId === existing.id)
  },

  importThemeJson: (jsonText, selectAfterImport = true) => {
    const res = validateAndNormalizeTheme(jsonText, { preserveId: false })
    if (!res.ok) return res
    const saved = get().saveCustomTheme(res.theme, selectAfterImport)
    return { ok: true, theme: saved }
  },

  exportThemeJson: (themeId) => {
    const state = get()
    const theme = resolveThemeById(themeId, state.customThemes)
    return serializeThemeForExport(theme, state.resolvedAssets)
  },

  mergeCloudThemeBundle: (raw) => {
    const bundle: CloudThemeBundle | null = validateCloudThemeBundle(raw)
    if (!bundle) return
    const state = get()
    const mergedById = new Map<string, WorkspaceThemeConfig>()
    for (const localTheme of state.customThemes) {
      mergedById.set(localTheme.id, localTheme)
    }
    for (const cloudTheme of bundle.customThemes) {
      const localExisting = mergedById.get(cloudTheme.id)
      // Preserve local disk-backed asset references if cloud stripped them.
      if (localExisting) {
        mergedById.set(cloudTheme.id, {
          ...cloudTheme,
          textures: {
            ...cloudTheme.textures,
            preset:
              localExisting.textures.preset === 'custom'
                ? 'custom'
                : cloudTheme.textures.preset,
            customTextureAssetId: localExisting.textures.customTextureAssetId,
            customBackgroundAssetId: localExisting.textures.customBackgroundAssetId,
          },
        })
      } else {
        mergedById.set(cloudTheme.id, cloudTheme)
      }
    }
    const customThemes = [...mergedById.values()]
    const activeThemeId =
      BUILT_IN_THEMES.some((t) => t.id === bundle.activeThemeId) ||
      customThemes.some((t) => t.id === bundle.activeThemeId)
        ? bundle.activeThemeId
        : state.activeThemeId

    const nextPrefs: ThemePreferencesState = {
      activeThemeId,
      mode: bundle.mode,
      syncEditorFont: bundle.syncEditorFont,
      syncBookshelfTheme: bundle.syncBookshelfTheme,
      mapTheme: bundle.mapTheme,
      customThemes,
    }
    persistPrefs(nextPrefs, state.currentUserId)
    set(nextPrefs)
    get().applyCurrentTheme()
  },
}))

// Apply saved theme immediately before React mounts to avoid initial style flash.
const bootTheme = resolveThemeById(initialPrefs.activeThemeId, initialPrefs.customThemes)
applyThemeToDocument(bootTheme, initialPrefs.mode)
