import { useState, useMemo } from 'react'
import { useOpenBookTab } from '../../hooks/useOpenBookTab'
import { Clock, RefreshCw, Calendar } from 'lucide-react'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useUserStore } from '../../stores/userStore'
import { useAIPreferencesStore } from '../../stores/aiPreferencesStore'
import { analyzeTimeline, makeTimelineInput, timelineInputKey } from '../../services/timelineAnalysis'
import { getAIConfigurationError } from '../../services/ai/configuration'
import { useToastStore } from '../../stores/toastStore'
import Modal from '../ui/Modal'
import { Button } from '../ui/primitives'
import type { TimelineEvent } from '../../types'

function formatLocalIsoDate(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseLocalIsoDate(raw: string): Date | null {
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const analyzingBooks = new Set<string>()

export default function SidebarTimeline() {
  const { currentBook, timelineEvents, setTimelineEvents, timelineSettings, setTimelineSettings } = useWorkspaceStore()
  const aiEnabled = useAIPreferencesStore((state) => state.aiEnabled)
  const openBookTab = useOpenBookTab()
  const { addToast } = useToastStore()
  
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState<{ bookId: string; message: string }>()
  const [showFirstDayModal, setShowFirstDayModal] = useState(false)
  const [firstDayInput, setFirstDayInput] = useState('')

  const sortedEvents = useMemo(() => {
    return [...timelineEvents].sort((a, b) => (b.story_day ?? 1) - (a.story_day ?? 1))
  }, [timelineEvents])

  const handleAnalyzeAll = async () => {
    const { user, settings } = useUserStore.getState()
    const workspace = useWorkspaceStore.getState()
    const book = workspace.currentBook
    if (!user || !book || analyzingBooks.has(book.id)) return
    const isCurrentBook = () => useWorkspaceStore.getState().currentBook?.id === book.id && useUserStore.getState().user?.id === user.id
    analyzingBooks.add(book.id)
    setIsAnalyzing(true)
    setAnalysisError(undefined)
    try {
      const input = makeTimelineInput(book.id, workspace.chapters, workspace.drafts, book.story_context || '')
      if (!input.chapters.length) throw new Error('No chapter content to analyze.')
      const inputKey = await timelineInputKey(input)
      const cached: TimelineEvent[] | null = await window.api.timelineEvents.getAnalysis(book.id, inputKey)
      if (!isCurrentBook()) return
      if (cached !== null) {
        setTimelineEvents(cached)
        addToast('Manuscript unchanged. Showing the saved timeline.', 'info')
        return
      }

      const configurationError = getAIConfigurationError(settings)
      if (!settings || configurationError) {
        throw new Error(configurationError ?? 'Open Settings to configure an AI provider.')
      }

      const events = await analyzeTimeline(input, settings)
      if (!isCurrentBook()) return
      const latest = useWorkspaceStore.getState()
      const latestInput = makeTimelineInput(book.id, latest.chapters, latest.drafts, latest.currentBook?.story_context || '')
      if (JSON.stringify(input) !== JSON.stringify(latestInput)) {
        addToast('The manuscript changed during analysis. Run it again to use the latest text.', 'info')
        return
      }
      if (!events.length) {
        addToast('No on-page timeline events were found.', 'info')
        return
      }

      const saved: TimelineEvent[] = await window.api.timelineEvents.saveAnalysis(book.id, inputKey, events)
      if (isCurrentBook()) {
        setTimelineEvents(saved)
        addToast('Timeline updated with ' + saved.length + (saved.length === 1 ? ' entry.' : ' entries.'), 'success')
      }
    } catch (error) {
      if (isCurrentBook()) {
        const message = (error instanceof Error ? error.message : 'Failed to analyze timeline.')
          .replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '')
        setAnalysisError({ bookId: book.id, message })
        addToast(message, 'error')
      }
    } finally {
      analyzingBooks.delete(book.id)
      setIsAnalyzing(false)
    }
  }

  const handleSaveFirstDay = async () => {
    if (!currentBook || !firstDayInput) return
    try {
      const updated = await window.api.timelineSettings.upsert({
        book_id: currentBook.id,
        start_date_string: firstDayInput,
        calendar_system: 'gregorian'
      })
      setTimelineSettings(updated as any)
      setShowFirstDayModal(false)
      addToast('First day set!', 'success')
    } catch (e) {
      console.error(e)
      addToast('Failed to set first day', 'error')
    }
  }

  const calculateDate = (storyDay: number) => {
    if (!timelineSettings?.start_date_string) return `Day ${storyDay}`
    const base = parseLocalIsoDate(timelineSettings.start_date_string)
    if (!base) return `Day ${storyDay}`
    base.setDate(base.getDate() + (storyDay - 1))
    return base.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  }

  const openFirstDayModal = () => {
    setFirstDayInput(timelineSettings?.start_date_string || formatLocalIsoDate())
    setShowFirstDayModal(true)
  }

  return (
    <div className="flex flex-col h-full bg-transparent overflow-hidden">
      {/* Action Bar */}
      <div className="p-3 border-b border-[hsl(var(--studio-edge))] flex flex-col gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            if (currentBook) {
              openBookTab(`calendar-${currentBook.id}`, 'timeline', 'Calendar')
            }
          }}
          className="w-full py-2 bg-[hsl(var(--studio-paper))] hover:bg-surface-850 text-surface-100 text-xs font-semibold rounded-lg transition-colors border border-[hsl(var(--studio-edge))] flex items-center justify-center gap-2 shadow-sm"
        >
          <Calendar className="w-3.5 h-3.5 text-[hsl(var(--brand-green))]" />
          Open Calendar View
        </button>

        {aiEnabled && (
          <button
            type="button"
            onClick={() => handleAnalyzeAll()}
            disabled={isAnalyzing}
            className="flex items-center justify-center gap-2 bg-[hsl(var(--brand-green))] hover:opacity-90 disabled:opacity-50 text-white dark:text-surface-950 w-full py-1.5 rounded-lg text-xs font-semibold transition-opacity"
          >
            {isAnalyzing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
            {isAnalyzing ? 'Analyzing...' : 'AI Analyze Timeline'}
          </button>
        )}

        <button
          type="button"
          onClick={openFirstDayModal}
          className="flex w-full items-center justify-center gap-1.5 bg-[hsl(var(--studio-paper)/0.6)] hover:bg-surface-850 text-surface-300 border border-[hsl(var(--studio-edge))] py-1.5 rounded-lg text-xs font-medium transition-colors"
        >
          <Calendar className="w-3.5 h-3.5 text-surface-400" />
          {timelineSettings?.start_date_string ? 'Change First Day' : 'Set First Day'}
        </button>

        {timelineSettings?.start_date_string && (() => {
          const parsed = parseLocalIsoDate(timelineSettings.start_date_string)
          const formatted = parsed
            ? parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
            : timelineSettings.start_date_string
          return (
            <div className="flex items-center justify-between rounded-md border border-[hsl(var(--brand-green)/0.3)] bg-[hsl(var(--brand-green-bg)/0.45)] px-2.5 py-1 text-[11px] text-surface-200">
              <span className="font-semibold text-[hsl(var(--brand-green))]">Day 1</span>
              <span className="font-medium tabular-nums">{formatted}</span>
            </div>
          )
        })()}
      </div>

      {analysisError?.bookId === currentBook?.id && analysisError && (
        <p role="alert" className="px-4 pt-3 text-xs text-warning-400">{analysisError.message}{timelineEvents.length > 0 && ' Showing the last saved timeline.'}</p>
      )}

      {/* Timeline List */}
      <div className="flex-1 overflow-y-auto p-4">
        {sortedEvents.length === 0 ? (
          <div className="text-center py-8">
            <Calendar className="w-7 h-7 text-surface-500/60 mx-auto mb-2" />
            <p className="text-surface-400 text-xs">No story-day events yet.</p>
          </div>
        ) : (
          <div className="relative border-l border-[hsl(var(--studio-edge))] ml-2 space-y-5">
            {sortedEvents.map((event) => {
              const storyDay = event.story_day ?? 1
              return (
                <div key={event.id} className="relative pl-4">
                  <div className="absolute -left-[5px] top-1 h-2.5 w-2.5 rounded-full bg-[hsl(var(--brand-green))] ring-2 ring-[hsl(var(--studio-paper))]" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentBook) return
                      openBookTab(`calendar-${currentBook.id}`, 'timeline', 'Calendar')
                    }}
                    className="block w-full rounded-md text-left transition-colors hover:bg-surface-850/60"
                  >
                    <div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--brand-green))]">
                      {calculateDate(storyDay)}{storyDay >= 1 ? ` (Day ${storyDay})` : ''}
                    </div>
                    <div className="mb-1 text-sm font-medium leading-snug text-surface-100">
                      {event.title}
                    </div>
                    {event.description && (
                      <div className="line-clamp-3 text-xs italic leading-relaxed text-surface-400">
                        {event.description}
                      </div>
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <Modal
        isOpen={showFirstDayModal}
        onClose={() => setShowFirstDayModal(false)}
        title="Set First Day"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-xs text-surface-400">
            Pick the real-world date for &ldquo;Day 1&rdquo; of your story timeline.
          </p>
          <input
            type="date"
            value={firstDayInput}
            onChange={(e) => setFirstDayInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && firstDayInput && void handleSaveFirstDay()}
            className="w-full rounded-[var(--theme-radius-sm)] border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-3 py-2 text-sm text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowFirstDayModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleSaveFirstDay()} disabled={!firstDayInput}>
              Save
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
