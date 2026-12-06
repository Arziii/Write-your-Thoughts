import { useEffect, useRef } from 'react'
import { BookPlus, EyeOff, SpellCheck2, X } from 'lucide-react'
import type { HarperIssue, HarperSuggestion } from '../../services/harperService'

interface HarperPopoverProps {
  issue: HarperIssue
  anchorRect: { top: number; left: number; bottom: number }
  canAddToDictionary: boolean
  onApplySuggestion: (issue: HarperIssue, suggestion: HarperSuggestion) => void
  onAddCustomWord: (word: string) => void
  onIgnoreRule: (rule: string) => void
  onClose: () => void
}

export default function HarperPopover({
  issue,
  anchorRect,
  canAddToDictionary,
  onApplySuggestion,
  onAddCustomWord,
  onIgnoreRule,
  onClose,
}: HarperPopoverProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose()
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [onClose])

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 768
  const left = Math.max(12, Math.min(anchorRect.left, viewportW - 332))
  const openAbove = anchorRect.bottom + 210 > viewportH
  const top = openAbove ? Math.max(12, anchorRect.top - 10) : anchorRect.bottom + 8

  const isSpelling = issue.lintKind.toLowerCase().includes('spell')

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Offline grammar suggestion"
      className="fixed z-50 w-80 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3.5 shadow-xl"
      style={{
        left: `${left}px`,
        top: `${top}px`,
        transform: openAbove ? 'translateY(-100%)' : undefined,
      }}
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[hsl(var(--studio-edge))]">
        <div className="flex items-center gap-1.5 min-w-0">
          <SpellCheck2 className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--brand-green))]" />
          <span className="truncate text-xs font-semibold text-surface-100">
            {issue.lintKindPretty}
          </span>
          <span className="shrink-0 rounded-full border border-[hsl(var(--studio-edge))] bg-surface-900 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-surface-400">
            Offline · No AI
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close suggestion"
          className="rounded p-1 text-surface-400 hover:bg-surface-850 hover:text-surface-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-surface-200">{issue.message}</p>

      {issue.suggestions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {issue.suggestions.slice(0, 5).map((suggestion, idx) => (
            <button
              key={`${suggestion.kind}-${suggestion.label}-${idx}`}
              type="button"
              onClick={() => onApplySuggestion(issue, suggestion)}
              className="rounded-lg border border-[hsl(var(--brand-green)/0.35)] bg-[hsl(var(--brand-green-bg))] px-2.5 py-1 text-xs font-semibold text-[hsl(var(--brand-green))] transition-colors hover:brightness-95"
            >
              {suggestion.label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[hsl(var(--studio-edge))] pt-2.5 text-[11px]">
        {isSpelling && canAddToDictionary && issue.problemText.trim() ? (
          <button
            type="button"
            onClick={() => onAddCustomWord(issue.problemText)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-surface-300 hover:bg-surface-850 hover:text-surface-100"
          >
            <BookPlus className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" />
            Add &ldquo;{issue.problemText}&rdquo; to Book Dictionary
          </button>
        ) : (
          <span />
        )}

        <button
          type="button"
          onClick={() => onIgnoreRule(issue.lintKind)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-surface-400 hover:bg-surface-850 hover:text-surface-200"
        >
          <EyeOff className="h-3 w-3" />
          Ignore {issue.lintKindPretty}
        </button>
      </div>
    </div>
  )
}
