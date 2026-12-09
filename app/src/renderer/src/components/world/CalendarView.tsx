import { useState, useMemo, useEffect } from 'react'
import { ChevronLeft, ChevronRight, Plus, StickyNote, Trash2 } from 'lucide-react'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useToastStore } from '../../stores/toastStore'
import Modal from '../ui/Modal'
import { Button, Input, Select, Textarea } from '../ui/primitives'
import type { TimelineEvent } from '../../types'

const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function parseLocalCalendarDate(raw: string): Date {
  const trimmed = raw.trim()
  const isoDateOnly = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoDateOnly) {
    return new Date(Number(isoDateOnly[1]), Number(isoDateOnly[2]) - 1, Number(isoDateOnly[3]), 0, 0, 0, 0)
  }
  const d = new Date(trimmed)
  if (isNaN(d.getTime())) {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return today
  }
  d.setHours(0, 0, 0, 0)
  return d
}

export default function CalendarView() {
  const {
    currentBook,
    chapters,
    timelineEvents,
    timelineSettings,
    addTimelineEvent,
    updateTimelineEvent,
    removeTimelineEvent,
  } = useWorkspaceStore()
  const { addToast } = useToastStore()
  const searchTarget = useWorkspaceStore(state => state.searchTarget)
  const clearSearchTarget = useWorkspaceStore(state => state.clearSearchTarget)
  const [highlightedEventId, setHighlightedEventId] = useState<string>()
  const [editorState, setEditorState] = useState<{
    date: Date
    storyDay: number
    editingEvent: TimelineEvent | null
  } | null>(null)
  const [noteTitle, setNoteTitle] = useState('')
  const [noteBody, setNoteBody] = useState('')
  const [noteDuration, setNoteDuration] = useState(1)
  const [noteChapterId, setNoteChapterId] = useState('')
  const [savingNote, setSavingNote] = useState(false)
  const [confirmDeleteNote, setConfirmDeleteNote] = useState(false)
  
  // Parse base date without UTC off-by-one shift
  const hasExplicitFirstDay = Boolean(timelineSettings?.start_date_string)
  const baseDate = useMemo(
    () => parseLocalCalendarDate(timelineSettings?.start_date_string || ''),
    [timelineSettings?.start_date_string]
  )
  const firstDayKey = useMemo(() => {
    const y = baseDate.getFullYear()
    const m = String(baseDate.getMonth() + 1).padStart(2, '0')
    const d = String(baseDate.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }, [baseDate])
  const formattedFirstDay = useMemo(
    () => baseDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    [baseDate]
  )

  const [currentDate, setCurrentDate] = useState(baseDate)

  // Reset view to base date if base date changes drastically, 
  // but let's just initialize it once or when the user wants.
  useEffect(() => {
    setCurrentDate(baseDate)
  }, [baseDate.getTime()])

  useEffect(() => {
    if (searchTarget?.type !== 'timeline') return
    const event = timelineEvents.find(item => item.id === searchTarget.eventId)
    if (!event) return
    const storyDay = event.story_day != null && Number.isFinite(Number(event.story_day)) ? Number(event.story_day) : 1
    setCurrentDate(new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + storyDay - 1))
    setHighlightedEventId(event.id)
    clearSearchTarget(searchTarget)
  }, [searchTarget, timelineEvents, baseDate, clearSearchTarget])

  const prevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))
  }

  const nextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))
  }

  const goToToday = () => {
    setCurrentDate(baseDate)
  }

  // Calculate grid days
  const calendarDays = useMemo(() => {
    const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)
    const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0)
    
    const startDate = new Date(startOfMonth)
    startDate.setDate(startDate.getDate() - startDate.getDay()) // Rewind to Sunday
    
    const endDate = new Date(endOfMonth)
    if (endDate.getDay() !== 6) {
      endDate.setDate(endDate.getDate() + (6 - endDate.getDay())) // Forward to Saturday
    }

    const days: Date[] = []
    let curr = new Date(startDate)
    while (curr <= endDate) {
      days.push(new Date(curr))
      curr.setDate(curr.getDate() + 1)
    }
    return days
  }, [currentDate])

  // Map events to date strings (YYYY-MM-DD)
  const eventsByDate = useMemo(() => {
    const map = new Map<string, typeof timelineEvents>()
    timelineEvents.forEach(ev => {
      const duration = Math.max(1, Number(ev.duration_days) || 1)
      const storyDay = ev.story_day != null && Number.isFinite(Number(ev.story_day)) ? Number(ev.story_day) : 1
      for (let i = 0; i < duration; i++) {
        const evDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + storyDay - 1 + i)
        const y = evDate.getFullYear()
        const m = String(evDate.getMonth() + 1).padStart(2, '0')
        const d = String(evDate.getDate()).padStart(2, '0')
        const key = `${y}-${m}-${d}`
        
        if (!map.has(key)) map.set(key, [])
        map.get(key)!.push(ev)
      }
    })
    return map
  }, [timelineEvents, baseDate])

  const openCreateNoteForDate = (date: Date) => {
    if (!currentBook) return
    const dayDiff = Math.round((date.getTime() - baseDate.getTime()) / 86_400_000)
    const storyDay = dayDiff + 1
    setNoteTitle('')
    setNoteBody('')
    setNoteDuration(1)
    setNoteChapterId('')
    setConfirmDeleteNote(false)
    setEditorState({ date, storyDay, editingEvent: null })
  }

  const openEditNote = (ev: TimelineEvent, date: Date) => {
    const storyDay = ev.story_day != null && Number.isFinite(Number(ev.story_day)) ? Number(ev.story_day) : 1
    setNoteTitle(ev.title || '')
    setNoteBody(ev.description || '')
    setNoteDuration(Math.max(1, Number(ev.duration_days) || 1))
    setNoteChapterId(ev.chapter_id || '')
    setConfirmDeleteNote(false)
    setEditorState({ date, storyDay, editingEvent: ev })
  }

  const handleSaveNote = async () => {
    if (!currentBook || !editorState || !noteTitle.trim() || savingNote) return
    setSavingNote(true)
    const safeDuration = Math.max(1, Math.min(365, Math.round(Number(noteDuration) || 1)))
    try {
      if (editorState.editingEvent) {
        const updated = await window.api.timelineEvents.update({
          id: editorState.editingEvent.id,
          title: noteTitle.trim(),
          description: noteBody.trim(),
          story_day: editorState.storyDay,
          duration_days: safeDuration,
          chapter_id: noteChapterId || null,
        })
        updateTimelineEvent(updated as TimelineEvent)
        addToast('Plot note updated', 'success')
      } else {
        const created = await window.api.timelineEvents.create({
          book_id: currentBook.id,
          title: noteTitle.trim(),
          description: noteBody.trim(),
          story_day: editorState.storyDay,
          duration_days: safeDuration,
          chapter_id: noteChapterId || null,
        })
        addTimelineEvent(created as TimelineEvent)
        addToast('Plot note added to calendar', 'success')
      }
      setEditorState(null)
    } catch (err) {
      console.error('Failed to save calendar plot note:', err)
      addToast('Failed to save plot note', 'error')
    } finally {
      setSavingNote(false)
    }
  }

  const handleDeleteNote = async () => {
    if (!editorState?.editingEvent || savingNote) return
    setSavingNote(true)
    try {
      await window.api.timelineEvents.delete(editorState.editingEvent.id)
      removeTimelineEvent(editorState.editingEvent.id)
      addToast('Plot note deleted', 'info')
      setEditorState(null)
    } catch (err) {
      console.error('Failed to delete calendar plot note:', err)
      addToast('Failed to delete plot note', 'error')
    } finally {
      setSavingNote(false)
    }
  }

  const formatMonthYear = (date: Date) => {
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  }

  return (
    <div className="flex flex-col h-full bg-surface-950 text-surface-50">
      {/* Header toolbar matching reference */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[hsl(var(--studio-edge))] bg-surface-950 px-4 py-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goToToday}
            title={`Jump to Day 1 (${formattedFirstDay})`}
            className="rounded bg-[hsl(var(--brand-green-bg))] px-3 py-1 text-xs font-semibold text-[hsl(var(--brand-green))] transition-opacity hover:opacity-90"
          >
            First Day
          </button>
          <div className="flex items-center">
            <button type="button" onClick={prevMonth} aria-label="Previous month" className="rounded p-1 text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={nextMonth} aria-label="Next month" className="rounded p-1 text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <span className="ml-2 text-sm font-semibold text-surface-100" style={{ fontFamily: 'var(--theme-font-heading)' }}>
            {formatMonthYear(currentDate)}
            {timelineSettings?.start_date_string && isNaN(new Date(timelineSettings.start_date_string).getTime()) && ` (${timelineSettings.start_date_string})`}
          </span>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2.5 py-1 text-[11px] text-surface-300">
          <span className="h-2 w-2 rounded-full bg-[hsl(var(--brand-green))]" aria-hidden="true" />
          <span>
            Day 1: <strong className="font-semibold text-surface-100">{formattedFirstDay}</strong>
            {!hasExplicitFirstDay && <span className="text-surface-500"> (default)</span>}
          </span>
        </div>
      </div>

      {/* Days of week header */}
      <div className="grid grid-cols-7 border-b border-[hsl(var(--studio-edge))] flex-shrink-0 bg-surface-900">
        {DAYS_OF_WEEK.map(day => (
          <div key={day} className="px-2 py-2 text-xs font-bold text-center text-surface-400 border-r border-[hsl(var(--studio-edge))] last:border-r-0 uppercase tracking-widest">
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="flex-1 overflow-y-auto">
        <div className="grid grid-cols-7 h-full min-h-[600px] auto-rows-fr">
          {calendarDays.map((date, idx) => {
            const isCurrentMonth = date.getMonth() === currentDate.getMonth()
            
            const y = date.getFullYear()
            const m = String(date.getMonth() + 1).padStart(2, '0')
            const d = String(date.getDate()).padStart(2, '0')
            const key = `${y}-${m}-${d}`
            
            const dayEvents = eventsByDate.get(key) || []
            const isFirstDay = key === firstDayKey
            const dayDiff = Math.round((date.getTime() - baseDate.getTime()) / 86_400_000)
            const storyDayNumber = dayDiff >= 0 ? dayDiff + 1 : null

            return (
              <div 
                key={idx}
                onClick={() => openCreateNoteForDate(date)}
                title={`Click to add a plot note for ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`}
                className={`group flex cursor-pointer flex-col border-b border-r border-surface-800 p-1.5 transition-colors ${
                  isFirstDay
                    ? 'bg-[hsl(var(--brand-green-bg)/0.55)] ring-2 ring-inset ring-[hsl(var(--brand-green)/0.7)] hover:bg-[hsl(var(--brand-green-bg)/0.7)]'
                    : !isCurrentMonth
                      ? 'bg-surface-950 opacity-60 hover:bg-surface-900'
                      : 'bg-surface-950 hover:bg-surface-900'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-1 px-0.5">
                  <div className="flex items-center gap-1">
                    {isFirstDay ? (
                      <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[hsl(var(--brand-green))] px-1 text-[11px] font-bold text-[hsl(var(--brand-green-fg))]">
                        {date.getDate()}
                      </span>
                    ) : (
                      <span className={`text-xs font-semibold ${isCurrentMonth ? 'text-surface-200' : 'text-surface-600'}`}>
                        {date.getDate()}
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Add plot note for ${key}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        openCreateNoteForDate(date)
                      }}
                      className="flex h-4 w-4 items-center justify-center rounded text-surface-400 opacity-0 transition-opacity hover:bg-surface-850 hover:text-[hsl(var(--brand-green))] group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                  {isFirstDay ? (
                    <span className="rounded-full bg-[hsl(var(--brand-green))] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[hsl(var(--brand-green-fg))]">
                      Day 1
                    </span>
                  ) : hasExplicitFirstDay && isCurrentMonth && storyDayNumber !== null ? (
                    <span className="text-[10px] font-medium tabular-nums text-surface-500">
                      Day {storyDayNumber}
                    </span>
                  ) : null}
                </div>
                
                <div className="flex-1 overflow-y-auto space-y-1 custom-scrollbar">
                  {dayEvents.map(ev => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        openEditNote(ev, date)
                      }}
                      className={`block w-full rounded border border-[hsl(var(--brand-green)/0.3)] bg-[hsl(var(--brand-green-bg))] px-2 py-1 text-left text-[11px] font-medium text-[hsl(var(--brand-green))] shadow-sm transition-opacity hover:opacity-90 ${highlightedEventId === ev.id ? 'ring-2 ring-inset ring-[hsl(var(--brand-green))]' : ''}`}
                      title={ev.description ? `${ev.title}\n\n${ev.description}` : ev.title}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[hsl(var(--brand-green))]" aria-hidden="true" />
                        <span className="truncate">{ev.title}</span>
                        {ev.description && <StickyNote className="ml-auto h-2.5 w-2.5 shrink-0 opacity-65" aria-hidden="true" />}
                      </div>
                      {ev.description && (
                        <p className="mt-0.5 truncate pl-3 text-[10px] font-normal text-surface-300">
                          {ev.description}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Add / Edit Plot Note Modal */}
      <Modal
        isOpen={Boolean(editorState)}
        onClose={() => { if (!savingNote) setEditorState(null) }}
        title={editorState ? `${editorState.editingEvent ? 'Edit Plot Note' : 'Add Plot Note'} — ${editorState.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : 'Plot Note'}
        size="md"
      >
        {editorState && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.65)] px-3 py-1.5 text-xs text-surface-300">
              <span>
                {editorState.storyDay >= 1
                  ? <>Story <strong className="text-surface-100">Day {editorState.storyDay}</strong></>
                  : <>Pre-story (<strong className="text-surface-100">{Math.abs(editorState.storyDay - 1)} day{Math.abs(editorState.storyDay - 1) === 1 ? '' : 's'} before Day 1</strong>)</>}
              </span>
              {editorState.editingEvent && (
                <button
                  type="button"
                  onClick={() => openCreateNoteForDate(editorState.date)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[hsl(var(--brand-green))] hover:underline"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  Add another on this date
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-surface-300">Beat / Event Title</label>
              <Input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="e.g. Arrival at Oakhaven Harbor"
                autoFocus
                maxLength={140}
                onKeyDown={(e) => e.key === 'Enter' && noteTitle.trim() && void handleSaveNote()}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-surface-300">Plotting Notes / Comments</label>
              <Textarea
                rows={4}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Scene beats, clues to plant, character motivations, or reminders for this day..."
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[120px_1fr]">
              <div>
                <label className="mb-1 block text-xs font-medium text-surface-300">Duration (days)</label>
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={noteDuration}
                  onChange={(e) => setNoteDuration(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-surface-300">Linked Chapter (optional)</label>
                <Select value={noteChapterId} onChange={(e) => setNoteChapterId(e.target.value)}>
                  <option value="">None</option>
                  {chapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>{ch.title}</option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {editorState.editingEvent ? (
                confirmDeleteNote ? (
                  <div className="flex items-center gap-1.5">
                    <Button variant="danger" size="sm" disabled={savingNote} onClick={() => void handleDeleteNote()}>
                      Confirm Delete
                    </Button>
                    <Button variant="secondary" size="sm" disabled={savingNote} onClick={() => setConfirmDeleteNote(false)}>
                      Keep
                    </Button>
                  </div>
                ) : (
                  <Button variant="danger" size="sm" disabled={savingNote} onClick={() => setConfirmDeleteNote(true)}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </Button>
                )
              ) : <span />}
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" disabled={savingNote} onClick={() => setEditorState(null)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" disabled={!noteTitle.trim() || savingNote} onClick={() => void handleSaveNote()}>
                  {editorState.editingEvent ? 'Save Changes' : 'Add Note'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
