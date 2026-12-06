import { useEffect, useMemo, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import type { Editor } from '@tiptap/react'
import { ArrowUpRight } from 'lucide-react'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useOpenBookTab } from '../../hooks/useOpenBookTab'
import { StoryEntityIcon, type StoryEntityKind } from '../ui/StoryIcons'
import type { TabType } from '../../types'
import { cn } from '../../utils'

interface LoreSuggestion {
  id: string
  name: string
  kindLabel: string
  entityType: StoryEntityKind
  tabType: TabType
}

interface ActiveTrigger {
  from: number
  to: number
  query: string
  left: number
  top: number
}

const TRIGGER_RE = /(?:^|[\s([{"'—–-])@([A-Za-z0-9' -]{0,28})$/

export default function LoreMentionPopover({
  editor,
  containerRef,
  keyHandlerRef,
}: {
  editor: Editor | null
  containerRef: MutableRefObject<HTMLDivElement | null>
  keyHandlerRef: MutableRefObject<((event: KeyboardEvent) => boolean) | null>
}) {
  const {
    currentBook,
    characters,
    locations,
    organizations,
    worldRules,
    codex,
    wiki,
    notes,
  } = useWorkspaceStore()
  const openTab = useOpenBookTab()

  const [trigger, setTrigger] = useState<ActiveTrigger | null>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)

  const allLore = useMemo<LoreSuggestion[]>(() => {
    const bookId = currentBook?.id
    if (!bookId) return []
    return [
      ...characters.filter((c) => c.book_id === bookId).map((c) => ({
        id: c.id, name: c.name, kindLabel: 'Character', entityType: 'character' as const, tabType: 'character' as const,
      })),
      ...locations.filter((l) => l.book_id === bookId).map((l) => ({
        id: l.id, name: l.name, kindLabel: 'Location', entityType: 'location' as const, tabType: 'location' as const,
      })),
      ...organizations.filter((o) => o.book_id === bookId).map((o) => ({
        id: o.id, name: o.title, kindLabel: 'Organization', entityType: 'organization' as const, tabType: 'organization' as const,
      })),
      ...worldRules.filter((w) => w.book_id === bookId).map((w) => ({
        id: w.id, name: w.title, kindLabel: 'World Rule', entityType: 'world_rule' as const, tabType: 'world_rule' as const,
      })),
      ...codex.filter((c) => c.book_id === bookId).map((c) => ({
        id: c.id, name: c.title, kindLabel: 'Codex', entityType: 'codex' as const, tabType: 'codex' as const,
      })),
      ...wiki.filter((w) => w.book_id === bookId).map((w) => ({
        id: w.id, name: w.title, kindLabel: 'Wiki', entityType: 'wiki' as const, tabType: 'wiki' as const,
      })),
      ...notes.filter((n) => n.book_id === bookId).map((n) => ({
        id: n.id, name: n.title, kindLabel: 'Note', entityType: 'note' as const, tabType: 'note' as const,
      })),
    ].filter((item) => Boolean(item.name?.trim()))
  }, [currentBook?.id, characters, locations, organizations, worldRules, codex, wiki, notes])

  const matches = useMemo(() => {
    if (!trigger) return []
    const q = trigger.query.trim().toLowerCase()
    const filtered = allLore.filter((item) => !q || item.name.toLowerCase().includes(q))
    filtered.sort((a, b) => {
      if (q) {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1
        const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1
        if (aStarts !== bStarts) return aStarts - bStarts
      }
      return a.name.localeCompare(b.name)
    })
    return filtered.slice(0, 8)
  }, [trigger, allLore])

  useEffect(() => {
    setSelectedIndex(0)
  }, [trigger?.query, matches.length])

  useEffect(() => {
    if (!editor) return
    const detect = () => {
      const { selection } = editor.state
      if (!selection.empty) {
        setTrigger(null)
        return
      }
      const { $from } = selection
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\uFFFC')
      const match = TRIGGER_RE.exec(textBefore)
      if (!match) {
        setTrigger(null)
        return
      }
      const query = match[1]
      const atOffset = query.length + 1
      const from = selection.from - atOffset
      const to = selection.from
      const container = containerRef.current
      if (!container) {
        setTrigger(null)
        return
      }
      try {
        const coords = editor.view.coordsAtPos(selection.from)
        const box = container.getBoundingClientRect()
        const left = Math.max(12, Math.min(box.width - 280, coords.left - box.left))
        const top = Math.max(48, Math.min(box.height - 220, coords.bottom - box.top + 6))
        setTrigger({ from, to, query, left, top })
      } catch {
        setTrigger(null)
      }
    }

    editor.on('update', detect)
    editor.on('selectionUpdate', detect)
    return () => {
      editor.off('update', detect)
      editor.off('selectionUpdate', detect)
    }
  }, [editor, containerRef])

  const commit = (item: LoreSuggestion) => {
    if (!editor || !trigger) return
    editor
      .chain()
      .focus()
      .insertContentAt({ from: trigger.from, to: trigger.to }, `${item.name} `)
      .run()
    setTrigger(null)
  }

  const latestRef = useRef({ trigger, matches, selectedIndex, commit })
  latestRef.current = { trigger, matches, selectedIndex, commit }

  useEffect(() => {
    keyHandlerRef.current = (event: KeyboardEvent) => {
      const state = latestRef.current
      if (!state.trigger || state.matches.length === 0) {
        if (state.trigger && event.key === 'Escape') {
          event.preventDefault()
          setTrigger(null)
          return true
        }
        return false
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setSelectedIndex((idx) => (idx + 1) % state.matches.length)
        return true
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        setSelectedIndex((idx) => (idx - 1 + state.matches.length) % state.matches.length)
        return true
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        const pick = state.matches[state.selectedIndex] ?? state.matches[0]
        if (pick) state.commit(pick)
        return true
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setTrigger(null)
        return true
      }
      return false
    }
    return () => {
      keyHandlerRef.current = null
    }
  }, [keyHandlerRef])

  if (!trigger || matches.length === 0) return null

  return (
    <div
      role="listbox"
      aria-label="Insert lore mention"
      style={{ left: trigger.left, top: trigger.top }}
      className="absolute z-40 w-68 overflow-hidden rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1 shadow-xl"
    >
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-surface-400">
        Mention Lore {trigger.query ? `· "${trigger.query}"` : ''}
      </div>
      <div className="max-h-56 overflow-y-auto space-y-0.5">
        {matches.map((item, idx) => {
          const active = idx === selectedIndex
          return (
            <div
              key={`${item.tabType}:${item.id}`}
              className={cn(
                'flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs transition-colors',
                active
                  ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                  : 'text-surface-200 hover:bg-surface-850'
              )}
            >
              <button
                type="button"
                role="option"
                aria-selected={active}
                onMouseDown={(e) => {
                  e.preventDefault()
                  commit(item)
                }}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <StoryEntityIcon kind={item.entityType} colored className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                <span className="shrink-0 rounded bg-surface-900/70 px-1.5 py-0.5 text-[10px] text-surface-400">
                  {item.kindLabel}
                </span>
              </button>
              <button
                type="button"
                title={`Open ${item.name} in new tab`}
                aria-label={`Open ${item.name}`}
                onMouseDown={(e) => {
                  e.preventDefault()
                  openTab(item.id, item.tabType, item.name)
                  setTrigger(null)
                }}
                className="shrink-0 rounded p-1 text-surface-400 hover:bg-surface-800 hover:text-surface-100"
              >
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
