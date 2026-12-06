import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Eye,
  Map as MapIcon,
  Moon,
  Palette,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react'
import {
  BUILT_IN_THEMES,
  THEME_HEADING_FONT_OPTIONS,
  THEME_MANUSCRIPT_FONT_OPTIONS,
  THEME_MONO_FONT_OPTIONS,
  THEME_ORNAMENT_MOTIF_OPTIONS,
  THEME_TEXTURE_OPTIONS,
  THEME_UI_FONT_OPTIONS,
  autoFixReadableColor,
  cloneThemeForCustomization,
  evaluatePaletteContrast,
  getContrastGrade,
  resolveThemeOrnamentMotif,
  type MapChromeThemeId,
  type SuggestedShelfTheme,
  type ThemeButtonStyle,
  type ThemeFrameStyle,
  type ThemeMode,
  type ThemeOrnamentMotif,
  type ThemePalette,
  type ThemePanelStyle,
  type ThemeTexturePreset,
  type WorkspaceThemeConfig,
} from '../../../../shared/themes'
import { chapterPaperTexture, themeTextureImage } from '../../services/themeEngine'
import { useThemeStore } from '../../stores/themeStore'
import { useToastStore } from '../../stores/toastStore'
import { Button, Input, SectionCard, Select, Switch } from '../../components/ui/primitives'
import { cn } from '../../utils'
import ThemePreviewCard from './ThemePreviewCard'

const PALETTE_FIELDS: ReadonlyArray<{ key: keyof ThemePalette; label: string }> = [
  { key: 'desk', label: 'Desk / Backdrop' },
  { key: 'paper', label: 'Paper & Cards' },
  { key: 'header', label: 'Header Bar' },
  { key: 'toolbar', label: 'Toolbar' },
  { key: 'tabs', label: 'Tab Strip' },
  { key: 'tabActive', label: 'Active Tab' },
  { key: 'edge', label: 'Borders' },
  { key: 'ink', label: 'Primary Text' },
  { key: 'mutedInk', label: 'Muted Text' },
  { key: 'accent', label: 'Primary Accent' },
  { key: 'accentSoft', label: 'Soft Accent Bg' },
  { key: 'accentText', label: 'Button Text' },
  { key: 'secondaryAccent', label: 'Frame / Ornament' },
]

interface AppearanceSettingsProps {
  onModeChanged?: (mode: ThemeMode) => void
  onSyncPreferencesChanged?: () => void
}

export default function AppearanceSettings({
  onModeChanged,
  onSyncPreferencesChanged,
}: AppearanceSettingsProps) {
  const { addToast } = useToastStore()
  const {
    activeThemeId,
    mode,
    syncEditorFont,
    syncBookshelfTheme,
    mapTheme,
    customThemes,
    resolvedAssets,
    selectTheme,
    setMode,
    setSyncEditorFont,
    setSyncBookshelfTheme,
    setMapChromeTheme,
    setPreviewTheme,
    cacheResolvedAsset,
    saveCustomTheme,
    duplicateTheme,
    renameCustomTheme,
    deleteCustomTheme,
    resetCustomTheme,
    importThemeJson,
    exportThemeJson,
  } = useThemeStore()

  const importInputRef = useRef<HTMLInputElement>(null)
  const textureUploadRef = useRef<HTMLInputElement>(null)
  const bgUploadRef = useRef<HTMLInputElement>(null)

  const [editingDraft, setEditingDraft] = useState<WorkspaceThemeConfig | null>(null)
  const [editMode, setEditMode] = useState<ThemeMode>(mode)
  const [liveApplyDraft, setLiveApplyDraft] = useState(true)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [uploadingAsset, setUploadingAsset] = useState<'texture' | 'background' | null>(null)

  const activeTheme = useMemo(
    () =>
      BUILT_IN_THEMES.find((t) => t.id === activeThemeId) ??
      customThemes.find((t) => t.id === activeThemeId) ??
      BUILT_IN_THEMES[0],
    [activeThemeId, customThemes]
  )

  useEffect(() => {
    if (editingDraft && liveApplyDraft) {
      setPreviewTheme(editingDraft, editMode)
    } else {
      setPreviewTheme(null, null)
    }
  }, [editingDraft, editMode, liveApplyDraft, setPreviewTheme])

  useEffect(() => {
    return () => {
      useThemeStore.getState().setPreviewTheme(null, null)
    }
  }, [])

  const handleToggleMode = (nextDark: boolean) => {
    const nextMode: ThemeMode = nextDark ? 'dark' : 'light'
    setMode(nextMode)
    if (editingDraft) setEditMode(nextMode)
    onModeChanged?.(nextMode)
  }

  const handleSelectPreset = (theme: WorkspaceThemeConfig) => {
    setEditingDraft(null)
    setPreviewTheme(null, null)
    selectTheme(theme.id)
    onSyncPreferencesChanged?.()
    addToast(`Applied "${theme.name}" theme`, 'success')
  }

  const openCustomizer = (source: WorkspaceThemeConfig) => {
    const draft: WorkspaceThemeConfig = source.builtIn
      ? cloneThemeForCustomization(source, { name: `${source.name} Custom` })
      : {
          ...source,
          palettes: {
            light: { ...source.palettes.light },
            dark: { ...source.palettes.dark },
          },
          typography: { ...source.typography },
          textures: { ...source.textures },
          components: { ...source.components },
        }
    setEditMode(mode)
    setEditingDraft(draft)
  }

  const updateDraftPalette = (key: keyof ThemePalette, value: string) => {
    setEditingDraft((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        palettes: {
          ...prev.palettes,
          [editMode]: {
            ...prev.palettes[editMode],
            [key]: value,
          },
        },
      }
    })
  }

  const handleAutoFixContrast = () => {
    if (!editingDraft) return
    const current = editingDraft.palettes[editMode]
    const fixedInk = autoFixReadableColor(current.ink, current.paper, 4.8)
    const fixedDeskInk = autoFixReadableColor(fixedInk, current.desk, 4.6)
    const fixedMuted = autoFixReadableColor(current.mutedInk, current.paper, 3.2)
    const fixedAccentText = autoFixReadableColor(current.accentText, current.accent, 4.6)
    setEditingDraft({
      ...editingDraft,
      palettes: {
        ...editingDraft.palettes,
        [editMode]: {
          ...current,
          ink: fixedDeskInk,
          mutedInk: fixedMuted,
          accentText: fixedAccentText,
        },
      },
    })
    addToast(`Adjusted ${editMode} palette for WCAG AA contrast`, 'success')
  }

  const handleUploadAsset = async (
    kind: 'texture' | 'background',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !editingDraft) return
    if (file.size > 8 * 1024 * 1024) {
      addToast('Theme image must be under 8 MB', 'error')
      return
    }
    setUploadingAsset(kind)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const saved = await window.api.themes.saveAsset(bytes)
      cacheResolvedAsset(saved.assetId, saved.dataUrl)
      setEditingDraft((prev) => {
        if (!prev) return prev
        if (kind === 'texture') {
          return {
            ...prev,
            textures: {
              ...prev.textures,
              preset: 'custom',
              opacity: prev.textures.opacity > 0 ? prev.textures.opacity : 0.35,
              customTextureAssetId: saved.assetId,
              customTextureDataUrl: undefined,
            },
          }
        }
        return {
          ...prev,
          textures: {
            ...prev.textures,
            customBackgroundAssetId: saved.assetId,
            customBackgroundDataUrl: undefined,
            backgroundOpacity:
              prev.textures.backgroundOpacity > 0 ? prev.textures.backgroundOpacity : 0.35,
          },
        }
      })
      addToast(
        kind === 'texture' ? 'Custom texture uploaded' : 'Custom workspace background uploaded',
        'success'
      )
    } catch (err: any) {
      addToast(err?.message || 'Could not upload theme image', 'error')
    } finally {
      setUploadingAsset(null)
    }
  }

  const handleSaveCustomDraft = (asNewCopy = false) => {
    if (!editingDraft) return
    const trimmedName = editingDraft.name.trim() || 'Custom Theme'
    const payload = asNewCopy
      ? cloneThemeForCustomization(editingDraft, { name: `${trimmedName} Copy` })
      : { ...editingDraft, name: trimmedName }
    const saved = saveCustomTheme(payload, true)
    setEditingDraft(null)
    setPreviewTheme(null, null)
    onSyncPreferencesChanged?.()
    addToast(`Saved "${saved.name}"`, 'success')
  }

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const res = importThemeJson(text, true)
      if (!res.ok) {
        addToast(res.error, 'error')
        return
      }
      onSyncPreferencesChanged?.()
      addToast(`Imported "${res.theme.name}"`, 'success')
    } catch {
      addToast('Could not read theme JSON file', 'error')
    }
  }

  const handleExportTheme = (theme: WorkspaceThemeConfig) => {
    const json = exportThemeJson(theme.id)
    if (!json) return
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${theme.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'theme'}.wyt-theme.json`
    link.click()
    URL.revokeObjectURL(url)
    addToast(`Exported "${theme.name}"`, 'success')
  }

  const draftPalette = editingDraft?.palettes[editMode]
  const draftTextureId = editingDraft?.textures.customTextureAssetId
  const draftTexture = editingDraft
    ? themeTextureImage(editingDraft, editMode, draftTextureId ? resolvedAssets[draftTextureId] : undefined)
    : 'none'
  const hasChapterOrnament = editingDraft?.components.decorativeFrames && editingDraft.components.frameStyle === 'chapter-ornament'
  const contrastReport = useMemo(
    () => (draftPalette ? evaluatePaletteContrast(draftPalette) : null),
    [draftPalette]
  )

  return (
    <div className="space-y-6">
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json,.wyt-theme.json"
        className="hidden"
        onChange={handleImportJson}
      />
      <input
        ref={textureUploadRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => handleUploadAsset('texture', e)}
      />
      <input
        ref={bgUploadRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => handleUploadAsset('background', e)}
      />

      {/* Mode, Sync & Import/Export Controls */}
      <SectionCard
        title="Workspace Atmosphere & Theme Engine"
        description="Every built-in theme supports both Light and Dark modes, works 100% offline, and updates the entire app immediately."
        icon={Palette}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => importInputRef.current?.click()}
              title="Import a theme JSON file"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleExportTheme(editingDraft ?? activeTheme)}
              title="Export current theme configuration as JSON"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </Button>
            {!editingDraft && (
              <Button variant="primary" size="sm" onClick={() => openCustomizer(activeTheme)}>
                <Sliders className="h-3.5 w-3.5" />
                Customize Theme
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {mode === 'dark' ? (
                <Moon className="h-4 w-4 text-[hsl(var(--brand-green))]" />
              ) : (
                <Sun className="h-4 w-4 text-[hsl(var(--brand-green))]" />
              )}
              <div>
                <p className="text-sm font-medium text-surface-100">Dark Mode</p>
                <p className="text-xs text-surface-400">
                  Switches the active theme between its Light and Dark palette (18 built-in presets total).
                </p>
              </div>
            </div>
            <Switch
              id="settings-dark-mode"
              checked={mode === 'dark'}
              onCheckedChange={handleToggleMode}
              aria-label="Toggle Dark Mode"
            />
          </div>

          <div className="grid gap-3 border-t border-[hsl(var(--studio-edge)/0.75)] pt-4 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-[hsl(var(--studio-edge)/0.65)] bg-surface-950/60 p-3">
              <div>
                <span className="block text-xs font-semibold text-surface-100">
                  Sync Manuscript Font with Theme
                </span>
                <span className="mt-0.5 block text-[11px] text-surface-400">
                  Automatically use the active theme&apos;s serif/sans font for chapter prose (or toggle off to keep your Aa picker choice).
                </span>
              </div>
              <Switch
                checked={syncEditorFont}
                onCheckedChange={(next) => {
                  setSyncEditorFont(next)
                  onSyncPreferencesChanged?.()
                }}
                aria-label="Sync Manuscript Font with Theme"
              />
            </label>

            <label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-[hsl(var(--studio-edge)/0.65)] bg-surface-950/60 p-3">
              <div>
                <span className="block text-xs font-semibold text-surface-100">
                  Use Global Theme on Dashboard Bookshelf
                </span>
                <span className="mt-0.5 block text-[11px] text-surface-400">
                  Style the Dashboard bookcase with your active workspace theme colors and mode. You can also choose Global Theme or a fixed wood/slate finish from the Dashboard shelf menu.
                </span>
              </div>
              <Switch
                checked={syncBookshelfTheme}
                onCheckedChange={(next) => {
                  setSyncBookshelfTheme(next)
                  onSyncPreferencesChanged?.()
                }}
                aria-label="Sync Dashboard Bookshelf with Theme"
              />
            </label>
          </div>

          {/* Separate Map Theme Config */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[hsl(var(--studio-edge)/0.75)] pt-4">
            <div className="flex items-start gap-2.5">
              <MapIcon className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--brand-green))]" />
              <div>
                <p className="text-sm font-medium text-surface-100">Map Studio Chrome Theme</p>
                <p className="text-xs text-surface-400">
                  Separate UI chrome setting for Fantasy Map Studio. Painted terrain, ocean colors, and stamps stay 100% untouched.
                </p>
              </div>
            </div>
            <Select
              aria-label="Map Studio Chrome Theme"
              value={mapTheme.chromeTheme}
              onChange={(e) => {
                setMapChromeTheme(e.target.value as MapChromeThemeId)
                onSyncPreferencesChanged?.()
              }}
              className="w-52"
            >
              <option value="follow-workspace">Follow Workspace Theme</option>
              <option value="cartographer-dark">Cartographer Dark (Isolated)</option>
              <option value="parchment-light">Parchment Light (Isolated)</option>
            </Select>
          </div>
        </div>
      </SectionCard>

      {/* Live Theme Customizer Panel */}
      {editingDraft && draftPalette && contrastReport && (
        <SectionCard
          title={`Customizing: ${editingDraft.name}`}
          description="Edit colors, fonts, textures, shadows, radius, and frames with real-time live preview."
          icon={Sparkles}
          action={
            <div className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[hsl(var(--studio-edge))] px-2.5 py-1 text-xs text-surface-200">
                <Eye className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" />
                <span>Live preview</span>
                <input
                  type="checkbox"
                  checked={liveApplyDraft}
                  onChange={(e) => setLiveApplyDraft(e.target.checked)}
                  className="ml-1 accent-[hsl(var(--brand-green))]"
                />
              </label>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditingDraft(null)
                  setPreviewTheme(null, null)
                }}
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </Button>
            </div>
          }
        >
          <div className="space-y-6">
            {/* Name & Light/Dark Edit Selector */}
            <div className="grid gap-4 sm:grid-cols-[1fr_auto] items-end">
              <div>
                <label className="mb-1 block text-xs font-medium text-surface-300">Theme Name</label>
                <Input
                  value={editingDraft.name}
                  maxLength={60}
                  onChange={(e) => setEditingDraft({ ...editingDraft, name: e.target.value })}
                  placeholder="My Custom Atmosphere"
                />
              </div>
              <div>
                <span className="mb-1 block text-xs font-medium text-surface-300">Editing Palette</span>
                <div className="inline-flex rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 p-0.5">
                  {(['light', 'dark'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setEditMode(m)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors',
                        editMode === m
                          ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))] font-semibold'
                          : 'text-surface-400 hover:text-surface-100'
                      )}
                    >
                      {m === 'light' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Stage Preview & WCAG Contrast Audit */}
            <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
              <div
                className="relative overflow-hidden rounded-[var(--theme-radius-lg)] border p-4"
                style={{
                  backgroundColor: draftPalette.desk,
                  borderColor: draftPalette.edge,
                }}
              >
                {editingDraft.textures.preset !== 'none' && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage: draftTexture,
                      backgroundRepeat: 'repeat',
                      opacity: editingDraft.textures.opacity,
                    }}
                  />
                )}
                <div
                  className="relative p-4 shadow"
                  style={{
                    backgroundColor: draftPalette.paper,
                    backgroundImage: chapterPaperTexture(editingDraft, editMode, draftTexture),
                    color: draftPalette.ink,
                    border: `1px solid ${
                      editingDraft.components.decorativeFrames && !hasChapterOrnament
                        ? draftPalette.secondaryAccent
                        : draftPalette.edge
                    }`,
                    borderRadius: `${editingDraft.components.borderRadius}px`,
                  }}
                >
                  {hasChapterOrnament && (
                    <span
                      className="theme-page-corners"
                      data-preview="true"
                      data-ornament-motif={resolveThemeOrnamentMotif(editingDraft)}
                      style={{ color: draftPalette.secondaryAccent }}
                      aria-hidden="true"
                    />
                  )}
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span
                      className="text-base font-bold"
                      style={{ fontFamily: editingDraft.typography.headingFont }}
                    >
                      The Candlelit Chronicle
                    </span>
                    <span
                      className="rounded px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: draftPalette.accent,
                        color: draftPalette.accentText,
                        borderRadius: `${Math.min(8, editingDraft.components.borderRadius)}px`,
                      }}
                    >
                      Save Chapter
                    </span>
                  </div>
                  {hasChapterOrnament && (
                    <span
                      className="theme-chapter-ornament mb-2"
                      data-preview="true"
                      data-ornament-motif={resolveThemeOrnamentMotif(editingDraft)}
                      style={{ color: draftPalette.secondaryAccent }}
                      aria-hidden="true"
                    />
                  )}
                  <p
                    className="text-xs leading-relaxed"
                    style={{ fontFamily: editingDraft.typography.manuscriptFont }}
                  >
                    Ink dried gently on the page as twilight settled over the valley.
                  </p>
                  <p
                    className="mt-2 text-[11px]"
                    style={{
                      color: draftPalette.mutedInk,
                      fontFamily: editingDraft.typography.uiFont,
                    }}
                  >
                    UI sample · 1,240 words · Auto-saved
                  </p>
                </div>
              </div>

              {/* WCAG Contrast Checker */}
              <div className="flex flex-col justify-between rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950/70 p-3.5 text-xs">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-surface-100">Accessibility Contrast ({editMode})</span>
                    {contrastReport.passingAA ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> WCAG AA Pass
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-warning-400">
                        <AlertTriangle className="h-3.5 w-3.5" /> Low Contrast
                      </span>
                    )}
                  </div>
                  <div className="space-y-1 text-[11px] text-surface-300">
                    <div className="flex justify-between">
                      <span>Prose on Paper:</span>
                      <span className="font-mono font-semibold">
                        {contrastReport.inkOnPaper.toFixed(1)}:1 ({getContrastGrade(contrastReport.inkOnPaper)})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Text on Desk:</span>
                      <span className="font-mono font-semibold">
                        {contrastReport.inkOnDesk.toFixed(1)}:1 ({getContrastGrade(contrastReport.inkOnDesk)})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Button Text on Accent:</span>
                      <span className="font-mono font-semibold">
                        {contrastReport.accentTextOnAccent.toFixed(1)}:1 ({getContrastGrade(contrastReport.accentTextOnAccent)})
                      </span>
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  className="mt-3 w-full"
                  onClick={handleAutoFixContrast}
                >
                  <Wand2 className="h-3 w-3" />
                  Auto-Fix Readability Contrast
                </Button>
              </div>
            </div>

            {/* Color Pickers */}
            <div>
              <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-surface-400">
                Color Palette ({editMode} mode)
              </h4>
              <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                {PALETTE_FIELDS.map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/60 px-2.5 py-1.5"
                  >
                    <input
                      type="color"
                      value={draftPalette[key]}
                      onChange={(e) => updateDraftPalette(key, e.target.value)}
                      className="h-6 w-6 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-medium text-surface-200">{label}</span>
                      <span className="block font-mono text-[10px] uppercase text-surface-400">
                        {draftPalette[key]}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Typography Selectors */}
            <div>
              <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-surface-400">
                Typography (Offline Bundled)
              </h4>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-xs">
                  <span className="mb-1 block font-medium text-surface-300">Workspace UI Font</span>
                  <Select
                    value={editingDraft.typography.uiFont}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        typography: { ...editingDraft.typography, uiFont: e.target.value },
                      })
                    }
                  >
                    {THEME_UI_FONT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </label>

                <label className="text-xs">
                  <span className="mb-1 block font-medium text-surface-300">Heading Font</span>
                  <Select
                    value={editingDraft.typography.headingFont}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        typography: { ...editingDraft.typography, headingFont: e.target.value },
                      })
                    }
                  >
                    {THEME_HEADING_FONT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </label>

                <label className="text-xs">
                  <span className="mb-1 block font-medium text-surface-300">Manuscript Font</span>
                  <Select
                    value={editingDraft.typography.manuscriptFont}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        typography: { ...editingDraft.typography, manuscriptFont: e.target.value },
                      })
                    }
                  >
                    {THEME_MANUSCRIPT_FONT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </label>

                <label className="text-xs">
                  <span className="mb-1 block font-medium text-surface-300">Monospace Font</span>
                  <Select
                    value={editingDraft.typography.monoFont}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        typography: { ...editingDraft.typography, monoFont: e.target.value },
                      })
                    }
                  >
                    {THEME_MONO_FONT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>
            </div>

            {/* Textures & Custom Background Images */}
            <div>
              <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-surface-400">
                Background Textures &amp; Custom Artwork
              </h4>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950/60 p-3.5">
                  <label className="block text-xs">
                    <span className="mb-1 block font-medium text-surface-300">Surface Texture Preset</span>
                    <Select
                      value={editingDraft.textures.preset}
                      onChange={(e) => {
                        const nextPreset = e.target.value as ThemeTexturePreset
                        setEditingDraft({
                          ...editingDraft,
                          textures: {
                            ...editingDraft.textures,
                            preset: nextPreset,
                            opacity:
                              nextPreset === 'none'
                                ? 0
                                : editingDraft.textures.opacity === 0
                                  ? 0.35
                                  : editingDraft.textures.opacity,
                          },
                        })
                      }}
                    >
                      {THEME_TEXTURE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label} — {opt.description}
                        </option>
                      ))}
                    </Select>
                  </label>

                  <label className="block text-xs">
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-surface-300">Texture Opacity</span>
                      <span className="tabular-nums text-surface-400">
                        {Math.round(editingDraft.textures.opacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={editingDraft.textures.opacity}
                      onChange={(e) =>
                        setEditingDraft({
                          ...editingDraft,
                          textures: { ...editingDraft.textures, opacity: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-[hsl(var(--brand-green))]"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      disabled={uploadingAsset === 'texture'}
                      onClick={() => textureUploadRef.current?.click()}
                    >
                      <Upload className="h-3 w-3" />
                      {uploadingAsset === 'texture' ? 'Uploading…' : 'Upload Custom Texture'}
                    </Button>
                    {(editingDraft.textures.customTextureAssetId ||
                      editingDraft.textures.customTextureDataUrl) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          setEditingDraft({
                            ...editingDraft,
                            textures: {
                              ...editingDraft.textures,
                              preset: 'none',
                              customTextureAssetId: undefined,
                              customTextureDataUrl: undefined,
                            },
                          })
                        }
                      >
                        <Trash2 className="h-3 w-3" /> Clear
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950/60 p-3.5">
                  <div>
                    <span className="block text-xs font-medium text-surface-300">
                      Theme Workspace Background Image
                    </span>
                    <p className="mt-0.5 text-[11px] text-surface-400">
                      Stored locally on disk (&lt;userData&gt;/themes/). Shown behind the manuscript desk &amp; library.
                    </p>
                  </div>

                  <label className="block text-xs">
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-surface-300">Background Image Opacity</span>
                      <span className="tabular-nums text-surface-400">
                        {Math.round(editingDraft.textures.backgroundOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={editingDraft.textures.backgroundOpacity}
                      onChange={(e) =>
                        setEditingDraft({
                          ...editingDraft,
                          textures: {
                            ...editingDraft.textures,
                            backgroundOpacity: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-[hsl(var(--brand-green))]"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      disabled={uploadingAsset === 'background'}
                      onClick={() => bgUploadRef.current?.click()}
                    >
                      <Upload className="h-3 w-3" />
                      {uploadingAsset === 'background' ? 'Uploading…' : 'Upload Background Image'}
                    </Button>
                    {(editingDraft.textures.customBackgroundAssetId ||
                      editingDraft.textures.customBackgroundDataUrl) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          setEditingDraft({
                            ...editingDraft,
                            textures: {
                              ...editingDraft.textures,
                              customBackgroundAssetId: undefined,
                              customBackgroundDataUrl: undefined,
                            },
                          })
                        }
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Component Shapes, Shadows & Decorative Frames */}
            <div>
              <h4 className="mb-1 text-xs font-bold uppercase tracking-wider text-surface-400">
                Panels, Buttons &amp; Decorative Frames
              </h4>
              <p className="mb-2.5 text-[11px] text-surface-400">
                Frame Ornament and Ornament Artwork style both the app workspace corners and chapter pages (hidden automatically in Focus Mode and Map Studio).
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/60 p-2.5 text-xs">
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-surface-300">Border Radius</span>
                    <span className="tabular-nums text-surface-400">
                      {editingDraft.components.borderRadius}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={editingDraft.components.borderRadius}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        components: {
                          ...editingDraft.components,
                          borderRadius: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-[hsl(var(--brand-green))]"
                  />
                </label>

                <label className="rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/60 p-2.5 text-xs">
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-surface-300">Shadow Depth</span>
                    <span className="tabular-nums text-surface-400">
                      {editingDraft.components.shadowIntensity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={editingDraft.components.shadowIntensity}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        components: {
                          ...editingDraft.components,
                          shadowIntensity: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-[hsl(var(--brand-green))]"
                  />
                </label>

                <label className="text-xs">
                  <span className="mb-1 block font-medium text-surface-300">Panel Style</span>
                  <Select
                    value={editingDraft.components.panelStyle}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        components: {
                          ...editingDraft.components,
                          panelStyle: e.target.value as ThemePanelStyle,
                        },
                      })
                    }
                  >
                    <option value="solid">Solid Paper</option>
                    <option value="elevated">Elevated Depth</option>
                    <option value="bordered">Crisp Bordered</option>
                    <option value="translucent">Translucent Glass</option>
                  </Select>
                </label>

                <label className="text-xs">
                  <span className="mb-1 block font-medium text-surface-300">Button Style</span>
                  <Select
                    value={editingDraft.components.buttonStyle}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        components: {
                          ...editingDraft.components,
                          buttonStyle: e.target.value as ThemeButtonStyle,
                        },
                      })
                    }
                  >
                    <option value="filled">Filled Solid</option>
                    <option value="soft">Soft Tinted</option>
                    <option value="outlined">Outlined Minimal</option>
                    <option value="ornate">Ornate Framed</option>
                  </Select>
                </label>

                <label className="text-xs">
                  <span className="mb-1 block font-medium text-surface-300">Frame Ornament</span>
                  <Select
                    value={editingDraft.components.frameStyle}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        components: {
                          ...editingDraft.components,
                          frameStyle: e.target.value as ThemeFrameStyle,
                          decorativeFrames: e.target.value !== 'none',
                        },
                      })
                    }
                  >
                    <option value="none">None</option>
                    <option value="hairline">Inset Hairline</option>
                    <option value="chapter-ornament">Illustrated Ornaments (App &amp; Chapter)</option>
                    <option value="corner-filigree">Corner Filigree</option>
                    <option value="double-rule">Imperial Double-Rule</option>
                  </Select>
                </label>

                <label className="text-xs">
                  <span className="mb-1 block font-medium text-surface-300">Ornament Artwork</span>
                  <Select
                    value={resolveThemeOrnamentMotif(editingDraft)}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        components: {
                          ...editingDraft.components,
                          ornamentMotif: e.target.value as ThemeOrnamentMotif,
                          frameStyle: 'chapter-ornament',
                          decorativeFrames: true,
                        },
                      })
                    }
                  >
                    {THEME_ORNAMENT_MOTIF_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </label>

                <label className="text-xs">
                  <span className="mb-1 block font-medium text-surface-300">Paired Bookshelf</span>
                  <Select
                    value={editingDraft.components.suggestedShelfTheme}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        components: {
                          ...editingDraft.components,
                          suggestedShelfTheme: e.target.value as SuggestedShelfTheme,
                        },
                      })
                    }
                  >
                    <option value="oak">Warm Oak</option>
                    <option value="walnut">Dark Walnut</option>
                    <option value="studio">Studio Minimal</option>
                    <option value="slate">Slate &amp; Glass</option>
                  </Select>
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/60 px-3 py-2 text-xs">
                  <span className="font-medium text-surface-200">Decorative Frames</span>
                  <Switch
                    checked={editingDraft.components.decorativeFrames}
                    onCheckedChange={(checked) =>
                      setEditingDraft({
                        ...editingDraft,
                        components: {
                          ...editingDraft.components,
                          decorativeFrames: checked,
                          frameStyle:
                            checked && editingDraft.components.frameStyle === 'none'
                              ? 'hairline'
                              : editingDraft.components.frameStyle,
                        },
                      })
                    }
                    aria-label="Toggle Decorative Frames"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/60 px-3 py-2 text-xs">
                  <span className="font-medium text-surface-200">Paper Rim Glow</span>
                  <Switch
                    checked={editingDraft.components.manuscriptPaperGlow}
                    onCheckedChange={(checked) =>
                      setEditingDraft({
                        ...editingDraft,
                        components: {
                          ...editingDraft.components,
                          manuscriptPaperGlow: checked,
                        },
                      })
                    }
                    aria-label="Toggle Paper Rim Glow"
                  />
                </label>
              </div>
            </div>

            {/* Footer Save Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[hsl(var(--studio-edge))] pt-4">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const base =
                    BUILT_IN_THEMES.find((t) => t.id === editingDraft.baseThemeId) ??
                    BUILT_IN_THEMES[0]
                  setEditingDraft(cloneThemeForCustomization(base, { id: editingDraft.id, name: editingDraft.name }))
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Draft
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleSaveCustomDraft(true)}
                >
                  Save as New Copy
                </Button>
                <Button
                  id="settings-save-custom-theme"
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => handleSaveCustomDraft(false)}
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Custom Theme
                </Button>
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Custom Themes Section */}
      {customThemes.length > 0 && (
        <SectionCard
          title="Custom Themes"
          description="Your saved, duplicated, and imported workspace themes."
          icon={Sparkles}
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {customThemes.map((theme) => (
              <div key={theme.id} className="space-y-2">
                {renamingId === theme.id && (
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          renameCustomTheme(theme.id, renameDraft)
                          setRenamingId(null)
                        }
                        if (e.key === 'Escape') setRenamingId(null)
                      }}
                      className="h-8 text-xs"
                      autoFocus
                    />
                    <Button
                      size="xs"
                      variant="primary"
                      onClick={() => {
                        renameCustomTheme(theme.id, renameDraft)
                        setRenamingId(null)
                      }}
                    >
                      <Check className="h-3 w-3" />
                    </Button>
                  </div>
                )}
                <ThemePreviewCard
                  theme={theme}
                  mode={mode}
                  isActive={activeThemeId === theme.id}
                  resolvedTextureUrl={
                    theme.textures.customTextureAssetId
                      ? resolvedAssets[theme.textures.customTextureAssetId]
                      : undefined
                  }
                  onSelect={() => handleSelectPreset(theme)}
                  onCustomize={() => openCustomizer(theme)}
                  onDuplicate={() => {
                    const copy = duplicateTheme(theme.id)
                    addToast(`Duplicated as "${copy.name}"`, 'success')
                  }}
                  onRename={() => {
                    setRenamingId(theme.id)
                    setRenameDraft(theme.name)
                  }}
                  onReset={() => {
                    const reset = resetCustomTheme(theme.id)
                    if (reset) addToast(`Reset "${reset.name}" to base preset`, 'info')
                  }}
                  onDelete={() => {
                    deleteCustomTheme(theme.id)
                    addToast(`Deleted "${theme.name}"`, 'info')
                  }}
                />
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Built-in Theme Gallery (9 Themes × Light/Dark = 18 Presets) */}
      <SectionCard
        title="Built-in Theme Library"
        description={`Showing ${mode} mode variants for all 9 offline themes. Toggle Light / Dark above to preview all 18 presets.`}
        icon={Palette}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BUILT_IN_THEMES.map((theme) => (
            <ThemePreviewCard
              key={theme.id}
              theme={theme}
              mode={mode}
              isActive={activeThemeId === theme.id}
              onSelect={() => handleSelectPreset(theme)}
              onCustomize={() => openCustomizer(theme)}
              onDuplicate={() => {
                const copy = duplicateTheme(theme.id)
                addToast(`Saved "${copy.name}" under Custom Themes`, 'success')
              }}
            />
          ))}
        </div>
      </SectionCard>
    </div>
  )
}
