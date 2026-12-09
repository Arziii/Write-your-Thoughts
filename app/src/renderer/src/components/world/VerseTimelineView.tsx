import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Calendar,
  GitBranch,
  LayoutGrid,
  Link2,
  List,
  Maximize2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  EXAMPLE_DATE_CARD_TIMELINE,
  VERSE_CARD_HEIGHT,
  VERSE_CARD_WIDTH,
  computeAutoLayout,
  computeBranchCurve,
  defaultTiltForIndex,
  defaultVignetteForIndex,
  parseVerseCardMeta,
  removeConnectionsToTarget,
  resolveDisplayConnections,
  serializeVerseCardMeta,
  type VerseCardMeta,
  type VerseLinkedEntity,
} from '../../../../shared/verseTimeline'
import { useOpenBookTab } from '../../hooks/useOpenBookTab'
import { useStoryBibleStore } from '../../stores/storyBibleStore'
import { useToastStore } from '../../stores/toastStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import type { VerseTimelineEvent } from '../../types'
import { cn } from '../../utils'
import Modal from '../ui/Modal'
import { Button } from '../ui/primitives'
import { ThemeFrameOverlay } from '../ui/ThemeFrameOverlay'
import DateCardEditorDrawer, { type DateCardEditorDraft } from './timeline/DateCardEditorDrawer'
import DateCardNode from './timeline/DateCardNode'
import {
  MastheadBookEmblem,
  MastheadSprigDivider,
  TimelineBackdropArt,
  TimelineVignette,
  VERSE_RIBBON_STYLES,
} from './timeline/TimelineArtwork'

type ViewMode = 'board' | 'list'

interface DragCardState {
  eventId: string
  startClientX: number
  startClientY: number
  origX: number
  origY: number
  currX: number
  currY: number
  moved: boolean
}

interface DragConnectState {
  fromId: string
  startX: number
  startY: number
  currWorldX: number
  currWorldY: number
  hoverTargetId: string | null
}

interface PanDragState {
  startClientX: number
  startClientY: number
  origPanX: number
  origPanY: number
}

const MIN_ZOOM = 0.45
const MAX_ZOOM = 1.6

export default function VerseTimelineView() {
  const { currentBook } = useWorkspaceStore()
  const {
    verseTimelineEvents,
    setVerseTimelineEvents,
    addVerseTimelineEvent,
    updateVerseTimelineEvent,
    removeVerseTimelineEvent,
  } = useStoryBibleStore()
  const { addToast } = useToastStore()
  const openBookTab = useOpenBookTab()

  const boardRef = useRef<HTMLDivElement>(null)
  const autoFittedBookRef = useRef<string | null>(null)

  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('board')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteCandidate, setDeleteCandidate] = useState<VerseTimelineEvent | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isLoadingTemplate, setIsLoadingTemplate] = useState(false)

  // Pan & zoom state
  const [pan, setPan] = useState({ x: 30, y: 20 })
  const [zoom, setZoom] = useState(0.95)
  const panRef = useRef(pan)
  const zoomRef = useRef(zoom)
  panRef.current = pan
  zoomRef.current = zoom

  // Interactive gesture states
  const [dragCard, setDragCard] = useState<DragCardState | null>(null)
  const [dragConnect, setDragConnect] = useState<DragConnectState | null>(null)
  const [panDrag, setPanDrag] = useState<PanDragState | null>(null)
  const [connectModeSourceId, setConnectModeSourceId] = useState<string | null>(null)
  const [connectModeActive, setConnectModeActive] = useState(false)
  const [liveDraft, setLiveDraft] = useState<{ eventId: string; draft: DateCardEditorDraft } | null>(null)

  const sortedEvents = useMemo(
    () => [...verseTimelineEvents].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    [verseTimelineEvents]
  )

  const parsedEntries = useMemo(
    () =>
      sortedEvents.map((event) => ({
        id: event.id,
        event,
        meta: parseVerseCardMeta(event.notes),
      })),
    [sortedEvents]
  )

  const displayEntries = useMemo(
    () =>
      parsedEntries.map((item) => {
        if (!liveDraft || !editingId || liveDraft.eventId !== editingId || liveDraft.eventId !== item.id) return item
        return {
          id: item.id,
          event: {
            ...item.event,
            title: liveDraft.draft.title,
            event_date: liveDraft.draft.event_date,
            description: liveDraft.draft.description,
            sort_order: liveDraft.draft.sort_order,
          },
          meta: {
            ...liveDraft.draft.meta,
            x: item.meta.x,
            y: item.meta.y,
          },
        }
      }),
    [parsedEntries, liveDraft, editingId]
  )

  const autoLayout = useMemo(
    () => computeAutoLayout(parsedEntries.map((item) => ({ id: item.id, meta: item.meta }))),
    [parsedEntries]
  )

  const positionedCards = useMemo(() => {
    return displayEntries.map((item, idx) => {
      const fallback = autoLayout[item.id] ?? {
        x: 200 + idx * 360,
        y: 220,
        rotation: defaultTiltForIndex(idx),
      }
      const isActivelyDragged = dragCard?.eventId === item.id
      const x = isActivelyDragged ? dragCard.currX : (item.meta.x ?? fallback.x)
      const y = isActivelyDragged ? dragCard.currY : (item.meta.y ?? fallback.y)
      const rotation = item.meta.rotation ?? fallback.rotation
      return {
        ...item,
        x,
        y,
        rotation,
      }
    })
  }, [displayEntries, autoLayout, dragCard])

  const cardById = useMemo(
    () => new Map(positionedCards.map((card) => [card.id, card])),
    [positionedCards]
  )

  const displayConnections = useMemo(
    () => resolveDisplayConnections(displayEntries.map((item) => ({ id: item.id, meta: item.meta }))),
    [displayEntries]
  )

  const searchLower = searchQuery.trim().toLowerCase()
  const matchingCardIds = useMemo(() => {
    if (!searchLower) return null
    const matched = new Set<string>()
    for (const card of positionedCards) {
      const hay = [
        card.event.title,
        card.event.event_date,
        card.event.description,
        card.meta.subtitle,
        card.meta.plainNotes,
        ...card.meta.linkedEntities.map((e) => e.label),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (hay.includes(searchLower)) matched.add(card.id)
    }
    return matched
  }, [positionedCards, searchLower])

  const selectedLineageIds = useMemo(() => {
    if (!selectedId) return new Set<string>()
    const set = new Set<string>([selectedId])
    for (const conn of displayConnections) {
      if (conn.fromId === selectedId) set.add(conn.toId)
      if (conn.toId === selectedId) set.add(conn.fromId)
    }
    return set
  }, [selectedId, displayConnections])

  // Load book events cleanly
  useEffect(() => {
    autoFittedBookRef.current = null
    setSelectedId(null)
    setEditingId(null)
    setLiveDraft(null)
    setConnectModeActive(false)
    setConnectModeSourceId(null)
    if (!currentBook) return

    let active = true
    setLoading(true)
    window.api.verseTimeline
      .getByBook(currentBook.id)
      .then((events: unknown) => {
        if (!active) return
        setVerseTimelineEvents((events as VerseTimelineEvent[]) ?? [])
      })
      .catch((err: unknown) => {
        console.error(err)
        if (active) addToast('Failed to load Date Card Timeline', 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [currentBook?.id])

  const fitToView = useCallback(
    (cardsOverride?: Array<{ x: number; y: number }>) => {
      const el = boardRef.current
      const list = cardsOverride ?? positionedCards
      if (!el || list.length === 0) return

      const vw = el.clientWidth
      const vh = el.clientHeight
      if (vw < 100 || vh < 100) return

      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      for (const c of list) {
        if (c.x < minX) minX = c.x
        if (c.y < minY) minY = c.y
        if (c.x + VERSE_CARD_WIDTH > maxX) maxX = c.x + VERSE_CARD_WIDTH
        if (c.y + VERSE_CARD_HEIGHT > maxY) maxY = c.y + VERSE_CARD_HEIGHT
      }

      const contentW = Math.max(VERSE_CARD_WIDTH, maxX - minX)
      const contentH = Math.max(VERSE_CARD_HEIGHT, maxY - minY)
      const padX = 88
      const topPad = 92
      const bottomPad = 48

      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(1.05, Math.min((vw - padX * 2) / contentW, (vh - topPad - bottomPad) / contentH))
      )
      const scaledW = contentW * nextZoom
      const scaledH = contentH * nextZoom
      const nextPanX = (vw - scaledW) / 2 - minX * nextZoom
      const nextPanY = topPad + (vh - topPad - bottomPad - scaledH) / 2 - minY * nextZoom

      setZoom(Number(nextZoom.toFixed(2)))
      setPan({ x: Math.round(nextPanX), y: Math.round(nextPanY) })
    },
    [positionedCards]
  )

  useEffect(() => {
    if (
      !loading &&
      currentBook &&
      positionedCards.length > 0 &&
      autoFittedBookRef.current !== currentBook.id
    ) {
      autoFittedBookRef.current = currentBook.id
      const raf = requestAnimationFrame(() => fitToView())
      return () => cancelAnimationFrame(raf)
    }
    return undefined
  }, [loading, currentBook?.id, positionedCards.length, fitToView])

  const persistCardUpdate = useCallback(
    async (
      event: VerseTimelineEvent,
      patch: Partial<{ title: string; event_date: string; description: string; sort_order: number }>,
      nextMeta: VerseCardMeta
    ) => {
      const updated = (await window.api.verseTimeline.update({
        id: event.id,
        ...patch,
        notes: serializeVerseCardMeta(nextMeta),
      })) as VerseTimelineEvent
      updateVerseTimelineEvent(updated)
      return updated
    },
    [updateVerseTimelineEvent]
  )

  const handleCreateCard = async () => {
    if (!currentBook) return
    try {
      const idx = sortedEvents.length
      const anchor = positionedCards[positionedCards.length - 1]
      const x = anchor ? Math.round(anchor.x + VERSE_CARD_WIDTH + 90) : 260
      const y = anchor ? Math.round(anchor.y + (idx % 2 === 0 ? -70 : 70)) : 220
      const meta = parseVerseCardMeta('')
      meta.subtitle = `CHAPTER ${idx + 1}`
      meta.x = x
      meta.y = Math.max(95, y)
      meta.rotation = defaultTiltForIndex(idx)
      meta.ribbon = idx % 2 === 0 ? 'olive' : 'gold'
      meta.vignette = defaultVignetteForIndex(idx)

      const created = (await window.api.verseTimeline.create({
        book_id: currentBook.id,
        title: 'A New Moment',
        description: '',
        event_date: `Day ${idx + 1}`,
        sort_order: (sortedEvents[sortedEvents.length - 1]?.sort_order ?? 0) + 10,
        notes: serializeVerseCardMeta(meta),
      })) as VerseTimelineEvent

      addVerseTimelineEvent(created)
      setSelectedId(created.id)
      setEditingId(created.id)
    } catch (err) {
      console.error(err)
      addToast('Failed to create date card', 'error')
    }
  }

  const handleCreateBranchFrom = async (sourceEvent: VerseTimelineEvent) => {
    if (!currentBook) return
    const sourceCard = cardById.get(sourceEvent.id)
    if (!sourceCard) return

    try {
      const idx = sortedEvents.length
      const siblingCount = sourceCard.meta.connections.length
      const nextX = Math.round(sourceCard.x + VERSE_CARD_WIDTH + 115)
      const offsetY = siblingCount === 0 ? -95 : siblingCount === 1 ? 155 : siblingCount * 145
      const nextY = Math.max(85, Math.round(sourceCard.y + offsetY))

      const branchMeta = parseVerseCardMeta('')
      branchMeta.subtitle = 'BRANCHING MOMENT'
      branchMeta.x = nextX
      branchMeta.y = nextY
      branchMeta.rotation = defaultTiltForIndex(idx)
      branchMeta.ribbon = sourceCard.meta.ribbon === 'olive' ? 'gold' : 'olive'
      branchMeta.vignette = defaultVignetteForIndex(idx)

      const created = (await window.api.verseTimeline.create({
        book_id: currentBook.id,
        title: 'Next Turning Point',
        description: '',
        event_date: 'Next Date',
        sort_order: (sourceEvent.sort_order ?? 0) + 10,
        notes: serializeVerseCardMeta(branchMeta),
      })) as VerseTimelineEvent

      addVerseTimelineEvent(created)

      // Also materialize any existing implicit connections on source card before adding new link
      const updatedSourceMeta: VerseCardMeta = {
        ...sourceCard.meta,
        x: sourceCard.x,
        y: sourceCard.y,
        rotation: sourceCard.rotation,
        connections: [...sourceCard.meta.connections, { targetId: created.id }],
      }
      await persistCardUpdate(sourceEvent, {}, updatedSourceMeta)

      setSelectedId(created.id)
      setEditingId(created.id)
      addToast('Branched new date card', 'success')
    } catch (err) {
      console.error(err)
      addToast('Failed to branch card', 'error')
    }
  }

  const handleConnectCards = useCallback(
    async (fromId: string, toId: string) => {
      if (fromId === toId) return
      const fromCard = cardById.get(fromId)
      if (!fromCard) return
      if (fromCard.meta.connections.some((c) => c.targetId === toId)) {
        addToast('Cards are already connected', 'info')
        return
      }
      try {
        await persistCardUpdate(
          fromCard.event,
          {},
          {
            ...fromCard.meta,
            x: fromCard.x,
            y: fromCard.y,
            rotation: fromCard.rotation,
            connections: [...fromCard.meta.connections, { targetId: toId }],
          }
        )
        addToast('Connected date cards', 'success')
      } catch {
        addToast('Could not connect date cards', 'error')
      }
    },
    [cardById, persistCardUpdate, addToast]
  )

  const handleDisconnectEdge = async (fromId: string, toId: string, isImplicit: boolean) => {
    try {
      if (isImplicit) {
        // Materialize explicit connections for current sequence except the removed edge
        for (const edge of displayConnections) {
          if (edge.fromId === fromId && edge.toId === toId) continue
          const card = cardById.get(edge.fromId)
          if (!card) continue
          await persistCardUpdate(
            card.event,
            {},
            {
              ...card.meta,
              x: card.x,
              y: card.y,
              rotation: card.rotation,
              connections: [...card.meta.connections, { targetId: edge.toId }],
            }
          )
        }
      } else {
        const fromCard = cardById.get(fromId)
        if (!fromCard) return
        await persistCardUpdate(
          fromCard.event,
          {},
          removeConnectionsToTarget(fromCard.meta, toId)
        )
      }
      addToast('Branch connection removed', 'info')
    } catch {
      addToast('Could not update connection', 'error')
    }
  }

  const handleAutoArrange = async () => {
    if (positionedCards.length === 0) return
    const layout = computeAutoLayout(
      parsedEntries.map((item) => ({ id: item.id, meta: item.meta }))
    )
    try {
      const updatedCoords: Array<{ x: number; y: number }> = []
      await Promise.all(
        positionedCards.map(async (card) => {
          const target = layout[card.id]
          if (!target) return
          updatedCoords.push({ x: target.x, y: target.y })
          await persistCardUpdate(
            card.event,
            {},
            {
              ...card.meta,
              x: target.x,
              y: target.y,
              rotation: target.rotation,
            }
          )
        })
      )
      fitToView(updatedCoords)
      addToast('Arranged timeline cards', 'success')
    } catch {
      addToast('Failed to arrange cards', 'error')
    }
  }

  const handleLoadExampleTimeline = async () => {
    if (!currentBook || isLoadingTemplate) return
    setIsLoadingTemplate(true)
    try {
      const createdByKey = new Map<string, { event: VerseTimelineEvent; meta: VerseCardMeta }>()

      for (const tpl of EXAMPLE_DATE_CARD_TIMELINE) {
        const meta: VerseCardMeta = {
          subtitle: tpl.subtitle,
          x: tpl.x,
          y: tpl.y,
          rotation: tpl.rotation,
          ribbon: tpl.ribbon,
          vignette: tpl.vignette,
          connections: [],
          linkedEntities: [],
          plainNotes: '',
        }
        const created = (await window.api.verseTimeline.create({
          book_id: currentBook.id,
          title: tpl.title,
          description: tpl.description,
          event_date: tpl.event_date,
          sort_order: tpl.sort_order,
          notes: serializeVerseCardMeta(meta),
        })) as VerseTimelineEvent
        createdByKey.set(tpl.key, { event: created, meta })
      }

      const finalEvents: VerseTimelineEvent[] = []
      for (const tpl of EXAMPLE_DATE_CARD_TIMELINE) {
        const entry = createdByKey.get(tpl.key)
        if (!entry) continue
        if (tpl.branchKeys.length > 0) {
          const nextMeta: VerseCardMeta = {
            ...entry.meta,
            connections: tpl.branchKeys
              .map((k) => createdByKey.get(k)?.event.id)
              .filter((id): id is string => Boolean(id))
              .map((targetId) => ({ targetId })),
          }
          const updated = (await window.api.verseTimeline.update({
            id: entry.event.id,
            notes: serializeVerseCardMeta(nextMeta),
          })) as VerseTimelineEvent
          finalEvents.push(updated)
        } else {
          finalEvents.push(entry.event)
        }
      }

      setVerseTimelineEvents(finalEvents)
      autoFittedBookRef.current = null
      addToast('Loaded example branching Date Card Timeline', 'success')
    } catch (err) {
      console.error(err)
      addToast('Failed to load example timeline', 'error')
    } finally {
      setIsLoadingTemplate(false)
    }
  }

  const handleSaveFromDrawer = async (eventId: string, draft: DateCardEditorDraft) => {
    const card = cardById.get(eventId)
    if (!card) return
    setIsSaving(true)
    try {
      await persistCardUpdate(
        card.event,
        {
          title: draft.title.trim() || 'Untitled Moment',
          event_date: draft.event_date.trim(),
          description: draft.description,
          sort_order: draft.sort_order,
        },
        {
          ...draft.meta,
          x: card.x,
          y: card.y,
        }
      )
      setLiveDraft(null)
      setEditingId(null)
      addToast('Date card saved', 'success')
    } catch {
      addToast('Failed to save date card', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    const target = deleteCandidate
    if (!target) return
    setDeleteCandidate(null)
    try {
      await window.api.verseTimeline.delete(target.id)
      // Clean incoming connections from remaining cards
      await Promise.all(
        positionedCards
          .filter((card) => card.id !== target.id && card.meta.connections.some((c) => c.targetId === target.id))
          .map((card) =>
            persistCardUpdate(card.event, {}, removeConnectionsToTarget(card.meta, target.id))
          )
      )
      removeVerseTimelineEvent(target.id)
      if (selectedId === target.id) setSelectedId(null)
      if (editingId === target.id) {
        setEditingId(null)
        setLiveDraft(null)
      }
      addToast('Date card deleted', 'info')
    } catch {
      addToast('Failed to delete date card', 'error')
    }
  }

  const handleOpenLinkedEntity = (entity: VerseLinkedEntity) => {
    openBookTab(entity.id, entity.type, entity.label)
  }

  // Card Drag Gesture
  useEffect(() => {
    if (!dragCard) return
    const handleMove = (e: PointerEvent) => {
      const z = zoomRef.current
      const dx = (e.clientX - dragCard.startClientX) / z
      const dy = (e.clientY - dragCard.startClientY) / z
      const moved = dragCard.moved || Math.hypot(e.clientX - dragCard.startClientX, e.clientY - dragCard.startClientY) >= 5
      setDragCard((prev) =>
        prev
          ? {
              ...prev,
              currX: Math.round(prev.origX + dx),
              currY: Math.round(prev.origY + dy),
              moved,
            }
          : null
      )
    }

    const handleUp = () => {
      setDragCard((latest) => {
        if (latest && latest.moved) {
          const card = cardById.get(latest.eventId)
          if (card) {
            void persistCardUpdate(
              card.event,
              {},
              {
                ...card.meta,
                x: latest.currX,
                y: latest.currY,
                rotation: card.rotation,
              }
            ).catch(() => addToast('Could not save card position', 'error'))
          }
        }
        return null
      })
    }

    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp, { once: true })
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [dragCard?.eventId, cardById, persistCardUpdate, addToast])

  // Drag-to-Connect Rubber Band Gesture
  useEffect(() => {
    if (!dragConnect) return
    const handleMove = (e: PointerEvent) => {
      const el = boardRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const worldX = (e.clientX - rect.left - panRef.current.x) / zoomRef.current
      const worldY = (e.clientY - rect.top - panRef.current.y) / zoomRef.current
      let hoverTargetId: string | null = null
      for (const card of positionedCards) {
        if (card.id === dragConnect.fromId) continue
        if (
          worldX >= card.x - 10 &&
          worldX <= card.x + VERSE_CARD_WIDTH + 10 &&
          worldY >= card.y - 10 &&
          worldY <= card.y + VERSE_CARD_HEIGHT + 10
        ) {
          hoverTargetId = card.id
          break
        }
      }
      setDragConnect((prev) =>
        prev
          ? { ...prev, currWorldX: worldX, currWorldY: worldY, hoverTargetId }
          : null
      )
    }

    const handleUp = () => {
      setDragConnect((latest) => {
        if (latest?.hoverTargetId && latest.hoverTargetId !== latest.fromId) {
          void handleConnectCards(latest.fromId, latest.hoverTargetId)
        }
        return null
      })
    }

    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp, { once: true })
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [dragConnect?.fromId, positionedCards, handleConnectCards])

  // Canvas Pan Gesture
  useEffect(() => {
    if (!panDrag) return
    const handleMove = (e: PointerEvent) => {
      setPan({
        x: Math.round(panDrag.origPanX + (e.clientX - panDrag.startClientX)),
        y: Math.round(panDrag.origPanY + (e.clientY - panDrag.startClientY)),
      })
    }
    const handleUp = () => setPanDrag(null)

    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp, { once: true })
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [panDrag])

  const startCardDrag = (e: React.PointerEvent<HTMLDivElement>, event: VerseTimelineEvent) => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('button, [data-connect-port], [data-date-card-actions]')) {
      return
    }
    e.stopPropagation()
    const card = cardById.get(event.id)
    if (!card) return
    setSelectedId(event.id)
    setDragCard({
      eventId: event.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: card.x,
      origY: card.y,
      currX: card.x,
      currY: card.y,
      moved: false,
    })
  }

  const startConnectPortDrag = (e: React.PointerEvent<HTMLButtonElement>, event: VerseTimelineEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const el = boardRef.current
    const card = cardById.get(event.id)
    if (!el || !card) return
    const rect = el.getBoundingClientRect()
    const worldX = (e.clientX - rect.left - pan.x) / zoom
    const worldY = (e.clientY - rect.top - pan.y) / zoom
    setSelectedId(event.id)
    setDragConnect({
      fromId: event.id,
      startX: card.x + VERSE_CARD_WIDTH / 2,
      startY: card.y + VERSE_CARD_HEIGHT / 2,
      currWorldX: worldX,
      currWorldY: worldY,
      hoverTargetId: null,
    })
  }

  const handleFinishConnectModeClick = (targetEvent: VerseTimelineEvent) => {
    if (!connectModeActive) return
    if (!connectModeSourceId) {
      setConnectModeSourceId(targetEvent.id)
      setSelectedId(targetEvent.id)
      return
    }
    if (connectModeSourceId === targetEvent.id) {
      setConnectModeSourceId(null)
      return
    }
    void handleConnectCards(connectModeSourceId, targetEvent.id)
    setConnectModeSourceId(null)
    setConnectModeActive(false)
  }

  const editingBaseCard = editingId ? parsedEntries.find((item) => item.id === editingId) ?? null : null

  return (
    <div className="theme-stage relative flex h-full min-h-0 flex-1 overflow-hidden bg-[hsl(var(--studio-desk))] text-[hsl(var(--studio-ink))]">
      <ThemeFrameOverlay variant="viewport" className="theme-frame-soft" />
      <TimelineBackdropArt />

      {/* Main Board / List Stage */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Controls Strip (floating over pan/zoom Board, normal flow above scrollable List) */}
        <div
          className={cn(
            'z-30 flex items-start justify-between gap-4 px-7 pt-5',
            viewMode === 'list' && sortedEvents.length > 0
              ? 'relative shrink-0 pb-4'
              : 'pointer-events-none absolute inset-x-0 top-0'
          )}
        >
          {/* Editorial Storybook Masthead (Top-Left, pointer-events-none) */}
          <div className="max-w-[260px] select-none text-left">
            <div className="flex flex-col items-center text-center">
              <MastheadBookEmblem className="h-7 w-12 text-[hsl(var(--studio-ink))]" />
              <div className="mt-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-surface-400">
                <span aria-hidden="true" className="h-px w-4 bg-current opacity-50" />
                <span className="truncate max-w-[175px]">
                  {currentBook?.title || 'THE UNTOLD STORIES'}
                </span>
                <span aria-hidden="true" className="h-px w-4 bg-current opacity-50" />
              </div>
              <h1
                className="mt-1 text-[27px] font-semibold italic leading-tight text-surface-50"
                style={{ fontFamily: 'var(--theme-font-heading)' }}
              >
                Date Card Timeline
              </h1>
              <MastheadSprigDivider className="mt-1 h-4 w-44 text-[hsl(var(--studio-ink))]" />
              <p className="mt-1 text-[11.5px] leading-snug text-surface-400">
                Follow key dates and branching moments in your story.
              </p>
            </div>
          </div>

          {/* Interactive Toolbar Controls */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.92)] p-1.5 shadow-sm backdrop-blur-md">
            <div className="flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.45)] px-2 py-1">
              <Search className="h-3.5 w-3.5 text-surface-400" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter dates or moments…"
                aria-label="Filter timeline cards"
                className="w-36 bg-transparent text-xs text-surface-100 placeholder:text-surface-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear timeline filter"
                  className="text-surface-400 hover:text-surface-100"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex items-center rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.45)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('board')}
                aria-pressed={viewMode === 'board'}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                  viewMode === 'board'
                    ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))] font-semibold'
                    : 'text-surface-400 hover:text-surface-100'
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Board
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                  viewMode === 'list'
                    ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))] font-semibold'
                    : 'text-surface-400 hover:text-surface-100'
                )}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                List
              </button>
            </div>

            {viewMode === 'board' && sortedEvents.length > 0 && (
              <>
                <Button
                  type="button"
                  variant={connectModeActive ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => {
                    setConnectModeActive((v) => !v)
                    setConnectModeSourceId(null)
                  }}
                  title="Click two date cards in sequence to draw a branch connection"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {connectModeActive ? 'Linking…' : 'Connect'}
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleAutoArrange()}
                  title="Auto-arrange cards neatly into a branching layout"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Auto-Arrange
                </Button>

                <div className="flex items-center gap-0.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.4)] px-1 py-0.5">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - 0.1).toFixed(2))))}
                    className="rounded p-1 text-surface-400 hover:bg-surface-850 hover:text-surface-100"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => fitToView()}
                    title="Fit all cards into view"
                    className="px-1.5 text-[11px] font-semibold tabular-nums text-surface-300 hover:text-surface-100"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.1).toFixed(2))))}
                    className="rounded p-1 text-surface-400 hover:bg-surface-850 hover:text-surface-100"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Fit view"
                    onClick={() => fitToView()}
                    className="rounded p-1 text-surface-400 hover:bg-surface-850 hover:text-surface-100"
                  >
                    <Maximize2 className="h-3 w-3" />
                  </button>
                </div>
              </>
            )}

            <Button
              id="timeline-new-card"
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void handleCreateCard()}
            >
              <Plus className="h-3.5 w-3.5" />
              New Card
            </Button>
          </div>
        </div>

        {/* Connect Mode Status Banner */}
        {connectModeActive && (
          <div className="pointer-events-none absolute inset-x-0 top-20 z-30 flex justify-center">
            <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-[hsl(var(--brand-green))] bg-[hsl(var(--studio-paper)/0.95)] px-4 py-1.5 text-xs font-medium text-surface-100 shadow-lg backdrop-blur-sm">
              <span>
                {connectModeSourceId
                  ? 'Now click the destination date card to create a branch.'
                  : 'Click the starting date card to branch from.'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setConnectModeActive(false)
                  setConnectModeSourceId(null)
                }}
                className="font-semibold text-[hsl(var(--brand-green))] hover:underline"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Loading / Empty / Board / List Body */}
        {loading ? (
          <div className="flex flex-1 items-center justify-center text-sm text-surface-400">
            Loading world history…
          </div>
        ) : sortedEvents.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6 pt-28 pb-12">
            <div className="relative max-w-md rounded-2xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.94)] p-7 text-center shadow-lg backdrop-blur-sm">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]">
                <Calendar className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2
                className="text-xl font-bold text-surface-50"
                style={{ fontFamily: 'var(--theme-font-heading)' }}
              >
                Chart Key Dates &amp; Branching Moments
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-surface-400">
                Create movable illustrated date cards for pivotal turning points, connect branching paths, and link chapters or lore directly on this board.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => void handleCreateCard()}
                >
                  <Plus className="h-4 w-4" />
                  Create First Date Card
                </Button>
                <Button
                  id="timeline-load-example"
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={isLoadingTemplate}
                  onClick={() => void handleLoadExampleTimeline()}
                >
                  <Sparkles className="h-4 w-4 text-[hsl(var(--brand-green))]" />
                  {isLoadingTemplate ? 'Loading…' : 'Load Example Branching Timeline'}
                </Button>
              </div>
            </div>
          </div>
        ) : viewMode === 'board' ? (
          <div
            ref={boardRef}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              if ((e.target as HTMLElement).closest('[data-date-card-id], [data-branch-edge-action]')) {
                return
              }
              setSelectedId(null)
              setPanDrag({
                startClientX: e.clientX,
                startClientY: e.clientY,
                origPanX: pan.x,
                origPanY: pan.y,
              })
            }}
            onWheel={(e) => {
              const el = boardRef.current
              if (!el) return
              const rect = el.getBoundingClientRect()
              const pointerX = e.clientX - rect.left
              const pointerY = e.clientY - rect.top
              const factor = e.deltaY < 0 ? 1.08 : 0.92
              const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((zoom * factor).toFixed(2))))
              if (nextZoom === zoom) return
              const worldX = (pointerX - pan.x) / zoom
              const worldY = (pointerY - pan.y) / zoom
              setZoom(nextZoom)
              setPan({
                x: Math.round(pointerX - worldX * nextZoom),
                y: Math.round(pointerY - worldY * nextZoom),
              })
            }}
            className={cn(
              'relative flex-1 overflow-hidden',
              panDrag ? 'cursor-grabbing' : connectModeActive ? 'cursor-crosshair' : 'cursor-grab'
            )}
          >
            {/* Transformed World Plane */}
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0',
              }}
              className="absolute left-0 top-0 h-0 w-0"
            >
              {/* Curved SVG Branch Connectors Layer */}
              <svg
                overflow="visible"
                className="pointer-events-none absolute left-0 top-0 h-[1px] w-[1px] overflow-visible"
              >
                {displayConnections.map((edge) => {
                  const fromCard = cardById.get(edge.fromId)
                  const toCard = cardById.get(edge.toId)
                  if (!fromCard || !toCard) return null

                  const geom = computeBranchCurve(fromCard, toCard)
                  const isHighlighted =
                    selectedId === edge.fromId || selectedId === edge.toId
                  const isDimmedEdge =
                    Boolean(matchingCardIds) &&
                    !matchingCardIds!.has(edge.fromId) &&
                    !matchingCardIds!.has(edge.toId)

                  return (
                    <g
                      key={`${edge.fromId}->${edge.toId}`}
                      className="group/edge"
                      style={{ opacity: isDimmedEdge ? 0.25 : 1 }}
                    >
                      {/* Invisible wide hover hit-target */}
                      <path
                        d={geom.path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={18}
                        className="pointer-events-auto cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedId(edge.fromId)
                        }}
                      />
                      <path
                        data-branch-curve="true"
                        d={geom.path}
                        fill="none"
                        stroke={
                          isHighlighted
                            ? 'hsl(var(--brand-green))'
                            : 'hsl(var(--theme-secondary) / 0.72)'
                        }
                        strokeWidth={isHighlighted ? 3 : 2.35}
                        strokeLinecap="round"
                        strokeDasharray={edge.implicit ? '6 5' : undefined}
                      />
                      <circle
                        cx={geom.startX}
                        cy={geom.startY}
                        r={3.5}
                        fill={
                          isHighlighted
                            ? 'hsl(var(--brand-green))'
                            : 'hsl(var(--theme-secondary))'
                        }
                      />
                      <circle
                        cx={geom.endX}
                        cy={geom.endY}
                        r={4.2}
                        fill={
                          isHighlighted
                            ? 'hsl(var(--brand-green))'
                            : 'hsl(var(--theme-secondary))'
                        }
                      />

                      {/* Branch Label Pill & Clickable Detach */}
                      <foreignObject
                        x={geom.midX - 70}
                        y={geom.midY - 14}
                        width={140}
                        height={28}
                        className="overflow-visible pointer-events-none"
                      >
                        <div className="flex h-full items-center justify-center">
                          {(edge.label || isHighlighted) && (
                            <div
                              data-branch-edge-action="true"
                              className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.95)] px-2 py-0.5 text-[10px] font-semibold text-surface-200 shadow-sm"
                            >
                              {edge.label && <span>{edge.label}</span>}
                              {isHighlighted && (
                                <button
                                  type="button"
                                  title="Remove branch link"
                                  aria-label="Remove branch connection"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    void handleDisconnectEdge(edge.fromId, edge.toId, edge.implicit)
                                  }}
                                  className="inline-flex items-center gap-0.5 text-surface-400 hover:text-danger-500"
                                >
                                  <X className="h-3 w-3" />
                                  {!edge.label && <span>Unlink</span>}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </foreignObject>
                    </g>
                  )
                })}

                {/* Active Drag-to-Connect Rubber-Band Preview */}
                {dragConnect && (() => {
                  const sourceCard = cardById.get(dragConnect.fromId)
                  if (!sourceCard) return null
                  const startX = sourceCard.x + VERSE_CARD_WIDTH / 2
                  const startY = sourceCard.y + VERSE_CARD_HEIGHT / 2
                  const ctrlX = (startX + dragConnect.currWorldX) / 2
                  return (
                    <path
                      d={`M ${startX} ${startY} Q ${ctrlX} ${startY - 30} ${dragConnect.currWorldX} ${dragConnect.currWorldY}`}
                      fill="none"
                      stroke="hsl(var(--brand-green))"
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                      strokeLinecap="round"
                    />
                  )
                })()}
              </svg>

              {/* Date Cards Layer */}
              {positionedCards.map((card) => (
                <DateCardNode
                  key={card.id}
                  event={card.event}
                  meta={card.meta}
                  x={card.x}
                  y={card.y}
                  rotation={card.rotation}
                  isSelected={selectedId === card.id}
                  isInLineage={selectedLineageIds.has(card.id)}
                  isDragging={dragCard?.eventId === card.id && dragCard.moved}
                  isConnectSource={
                    dragConnect?.fromId === card.id || connectModeSourceId === card.id
                  }
                  isConnectTarget={dragConnect?.hoverTargetId === card.id}
                  connectModeActive={connectModeActive}
                  isDimmed={Boolean(matchingCardIds) && !matchingCardIds!.has(card.id)}
                  onPointerDownCard={startCardDrag}
                  onSelect={(ev) => setSelectedId(ev.id)}
                  onOpenEditor={(ev) => {
                    setSelectedId(ev.id)
                    setEditingId(ev.id)
                  }}
                  onCreateBranch={(ev) => void handleCreateBranchFrom(ev)}
                  onStartConnectDrag={startConnectPortDrag}
                  onFinishConnect={handleFinishConnectModeClick}
                  onOpenLinkedEntity={handleOpenLinkedEntity}
                />
              ))}
            </div>
          </div>
        ) : (
          /* Chronological List Mode */
          <div className="flex-1 overflow-y-auto px-7 pt-2 pb-10">
            <div className="mx-auto max-w-4xl space-y-3.5">
              {positionedCards
                .filter((card) => !matchingCardIds || matchingCardIds.has(card.id))
                .map((card) => {
                  const ribbon = VERSE_RIBBON_STYLES[card.meta.ribbon] ?? VERSE_RIBBON_STYLES.olive
                  return (
                    <div
                      key={card.id}
                      onClick={() => {
                        setSelectedId(card.id)
                        setEditingId(card.id)
                      }}
                      className={cn(
                        'group relative flex cursor-pointer items-center justify-between gap-4 rounded-2xl border bg-[hsl(var(--studio-paper)/0.95)] p-4 shadow-sm transition-all hover:border-[hsl(var(--brand-green))]',
                        selectedId === card.id
                          ? 'border-[hsl(var(--brand-green))] ring-2 ring-[hsl(var(--brand-green)/0.3)]'
                          : 'border-[hsl(var(--studio-edge))]'
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.45)]">
                          {card.meta.customImage ? (
                            <img
                              src={card.meta.customImage}
                              alt=""
                              className="h-full w-full rounded-xl object-cover"
                            />
                          ) : (
                            <TimelineVignette id={card.meta.vignette} className="h-14 w-14" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: ribbon.top }}
                              aria-hidden="true"
                            />
                            <span
                              className="text-base font-bold text-surface-50"
                              style={{ fontFamily: 'var(--theme-font-heading)' }}
                            >
                              {card.event.event_date || 'Undated'}
                            </span>
                            {card.meta.subtitle && (
                              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-surface-400">
                                {card.meta.subtitle}
                              </span>
                            )}
                          </div>
                          <h3
                            className="mt-0.5 truncate text-sm font-medium italic text-surface-100"
                            style={{ fontFamily: 'var(--theme-font-heading)' }}
                          >
                            {card.event.title}
                          </h3>
                          {card.event.description && (
                            <p className="mt-1 line-clamp-1 text-xs text-surface-400">
                              {card.event.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div
                        className="flex shrink-0 items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={() => void handleCreateBranchFrom(card.event)}
                        >
                          <GitBranch className="h-3 w-3" />
                          Branch
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={() => {
                            setSelectedId(card.id)
                            setEditingId(card.id)
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="xs"
                          onClick={() => setDeleteCandidate(card.event)}
                          aria-label={`Delete ${card.event.title}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
            </div>
          </div>
        )}
      </div>

      {/* Right Slide-Over Date Card Editor Drawer */}
      <DateCardEditorDrawer
        event={editingBaseCard?.event ?? null}
        initialMeta={editingBaseCard?.meta ?? null}
        allEvents={parsedEntries.map((item) => ({ event: item.event, meta: item.meta }))}
        isSaving={isSaving}
        onClose={() => {
          setEditingId(null)
          setLiveDraft(null)
        }}
        onDraftChange={(eventId, draft) => setLiveDraft({ eventId, draft })}
        onSave={handleSaveFromDrawer}
        onCreateBranch={handleCreateBranchFrom}
        onRequestDelete={(ev) => setDeleteCandidate(ev)}
        onOpenLinkedEntity={handleOpenLinkedEntity}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteCandidate)}
        onClose={() => setDeleteCandidate(null)}
        title="Delete Date Card"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-surface-300">
            Delete <span className="font-semibold text-surface-50">{deleteCandidate?.title || 'this date card'}</span>?
            Any branch links pointing to this card will also be removed cleanly.
          </p>
          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" size="md" onClick={() => setDeleteCandidate(null)}>
              Cancel
            </Button>
            <Button variant="danger" size="md" onClick={() => void handleConfirmDelete()}>
              Delete Card
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
