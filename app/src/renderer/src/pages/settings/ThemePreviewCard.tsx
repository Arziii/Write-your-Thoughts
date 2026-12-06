import { Check, Copy, Pencil, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import {
  resolveThemeOrnamentMotif,
  type ThemeMode,
  type WorkspaceThemeConfig,
} from '../../../../shared/themes'
import { chapterPaperTexture, themeTextureImage } from '../../services/themeEngine'
import { cn } from '../../utils'

interface ThemePreviewCardProps {
  theme: WorkspaceThemeConfig
  mode: ThemeMode
  isActive: boolean
  resolvedTextureUrl?: string
  onSelect: () => void
  onCustomize: () => void
  onDuplicate?: () => void
  onRename?: () => void
  onReset?: () => void
  onDelete?: () => void
}

export default function ThemePreviewCard({
  theme,
  mode,
  isActive,
  resolvedTextureUrl,
  onSelect,
  onCustomize,
  onDuplicate,
  onRename,
  onReset,
  onDelete,
}: ThemePreviewCardProps) {
  const palette = theme.palettes[mode]
  const textureBg = themeTextureImage(theme, mode, resolvedTextureUrl)
  const hasChapterOrnament = theme.components.decorativeFrames && theme.components.frameStyle === 'chapter-ornament'
  const ornamentMotif = resolveThemeOrnamentMotif(theme)

  const frameBorder =
    theme.components.decorativeFrames && theme.components.frameStyle !== 'none' && !hasChapterOrnament
      ? `1px solid ${palette.secondaryAccent}`
      : `1px solid ${palette.edge}`

  return (
    <div
      className={cn(
        'group flex flex-col overflow-hidden rounded-[var(--theme-radius-lg)] border bg-[hsl(var(--studio-paper))] transition-all',
        isActive
          ? 'border-[hsl(var(--brand-green))] ring-2 ring-[hsl(var(--brand-green)/0.35)] shadow-md'
          : 'border-[hsl(var(--studio-edge))] hover:border-surface-500 hover:shadow-sm'
      )}
    >
      {/* Visual Mini Workspace Preview */}
      <button
        type="button"
        onClick={onSelect}
        className="relative block h-28 w-full overflow-hidden text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--brand-green))]"
        style={{ backgroundColor: palette.desk }}
      >
        {textureBg !== 'none' && theme.textures.opacity > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: textureBg,
              backgroundRepeat: 'repeat',
              opacity: Math.min(0.65, theme.textures.opacity),
            }}
          />
        )}

        {/* Top Chrome Strip */}
        <div
          className="relative flex h-5 items-center justify-between border-b px-2"
          style={{
            backgroundColor: palette.header,
            borderColor: theme.components.decorativeFrames && theme.components.frameStyle !== 'none'
              ? palette.secondaryAccent
              : palette.edge,
          }}
        >
          <div className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: palette.accent }} />
            <span
              className="h-1.5 w-8 rounded-full opacity-60"
              style={{ backgroundColor: palette.mutedInk }}
            />
          </div>
          <span
            className="rounded px-1.5 py-0.5 text-[8px] font-semibold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentText,
              borderRadius: `${Math.min(6, theme.components.borderRadius)}px`,
            }}
          >
            Draft
          </span>
        </div>

        {/* Mini Sidebar + Paper Sheet */}
        <div className="relative flex h-[calc(100%-1.25rem)] gap-2 p-2">
          {hasChapterOrnament && (
            <span
              className="theme-page-corners pointer-events-none"
              data-preview="true"
              data-ornament-motif={ornamentMotif}
              style={{ inset: '0.2rem', color: palette.secondaryAccent, opacity: 0.78 }}
              aria-hidden="true"
            />
          )}
          <div
            className="flex w-9 shrink-0 flex-col gap-1 rounded border p-1"
            style={{
              backgroundColor: palette.toolbar,
              borderColor: palette.edge,
              borderRadius: `${Math.max(3, Math.round(theme.components.borderRadius * 0.5))}px`,
            }}
          >
            <div className="h-1.5 w-full rounded-sm" style={{ backgroundColor: palette.accentSoft }} />
            <div className="h-1 w-4/5 rounded-sm opacity-55" style={{ backgroundColor: palette.mutedInk }} />
            <div className="h-1 w-3/5 rounded-sm opacity-40" style={{ backgroundColor: palette.mutedInk }} />
          </div>

          <div
            className="flex flex-1 flex-col justify-between p-2 shadow-sm"
            style={{
              backgroundColor: palette.paper,
              backgroundImage: chapterPaperTexture(theme, mode, textureBg),
              border: frameBorder,
              borderRadius: `${Math.max(2, Math.round(theme.components.borderRadius * 0.65))}px`,
            }}
          >
            <div className="space-y-1">
              <div
                className="truncate text-[11px] font-bold leading-none"
                style={{
                  color: palette.ink,
                  fontFamily: theme.typography.headingFont,
                }}
              >
                Chapter I
              </div>
              {hasChapterOrnament && (
                <span
                  className="theme-chapter-ornament"
                  data-preview="true"
                  data-ornament-motif={ornamentMotif}
                  style={{ color: palette.secondaryAccent }}
                  aria-hidden="true"
                />
              )}
              <div
                className="text-[9px] leading-tight opacity-85"
                style={{
                  color: palette.mutedInk,
                  fontFamily: theme.typography.manuscriptFont,
                }}
              >
                Once upon a midnight quiet…
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full border border-black/15" style={{ backgroundColor: palette.paper }} />
                <span className="h-2 w-2 rounded-full border border-black/15" style={{ backgroundColor: palette.accent }} />
                <span className="h-2 w-2 rounded-full border border-black/15" style={{ backgroundColor: palette.secondaryAccent }} />
              </div>
              <span
                className="text-[8px] font-medium"
                style={{ color: palette.accent }}
              >
                {theme.textures.preset !== 'none' ? theme.textures.preset : 'clean'}
              </span>
            </div>
          </div>
        </div>

        {isActive && (
          <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-[hsl(var(--brand-green))] px-2 py-0.5 text-[10px] font-semibold text-[hsl(var(--brand-green-fg))] shadow">
            <Check className="h-2.5 w-2.5" /> Active
          </span>
        )}
      </button>

      {/* Card Footer */}
      <div className="flex flex-1 flex-col justify-between gap-2 p-3">
        <div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onSelect}
              className="truncate text-left text-sm font-semibold text-surface-50 hover:text-[hsl(var(--brand-green))]"
            >
              {theme.name}
            </button>
            <span className="shrink-0 rounded-full border border-[hsl(var(--studio-edge))] bg-surface-900 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-surface-400">
              {theme.builtIn ? 'Built-in' : 'Custom'}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-surface-400">
            {theme.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[hsl(var(--studio-edge)/0.6)] pt-2">
          <button
            type="button"
            onClick={onCustomize}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-surface-300 transition-colors hover:bg-surface-850 hover:text-surface-50"
          >
            <Sparkles className="h-3 w-3 text-[hsl(var(--brand-green))]" />
            <span>{theme.builtIn ? 'Customize' : 'Edit'}</span>
          </button>

          <div className="flex items-center gap-0.5">
            {onDuplicate && (
              <button
                type="button"
                onClick={onDuplicate}
                title="Duplicate theme"
                aria-label={`Duplicate ${theme.name}`}
                className="rounded p-1 text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100"
              >
                <Copy className="h-3 w-3" />
              </button>
            )}
            {!theme.builtIn && onRename && (
              <button
                type="button"
                onClick={onRename}
                title="Rename custom theme"
                aria-label={`Rename ${theme.name}`}
                className="rounded p-1 text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100"
              >
                <Pencil className="h-3 w-3" />
              </button>
            )}
            {!theme.builtIn && onReset && (
              <button
                type="button"
                onClick={onReset}
                title="Reset custom theme to base preset"
                aria-label={`Reset ${theme.name}`}
                className="rounded p-1 text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
            {!theme.builtIn && onDelete && (
              <button
                type="button"
                onClick={onDelete}
                title="Delete custom theme"
                aria-label={`Delete ${theme.name}`}
                className="rounded p-1 text-surface-400 transition-colors hover:bg-danger-500/15 hover:text-danger-500"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
