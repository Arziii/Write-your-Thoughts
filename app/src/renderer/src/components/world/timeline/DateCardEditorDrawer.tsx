import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  GitBranch,
  ImagePlus,
  Link2,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  VERSE_RIBBON_COLORS,
  type VerseCardConnection,
  type VerseCardMeta,
  type VerseLinkedEntity,
  type VerseRibbonColor,
  type VerseVignetteId,
} from '../../../../../shared/verseTimeline'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import { useToastStore } from '../../../stores/toastStore'
import type { VerseTimelineEvent } from '../../../types'
import { cn } from '../../../utils'
import { Button, Input, Select, Textarea } from '../../ui/primitives'
import {
  TimelineVignette,
  VERSE_RIBBON_STYLES,
  VERSE_VIGNETTE_OPTIONS,
} from './TimelineArtwork'

export interface DateCardEditorDraft {
  title: string
  event_date: string
  description: string
  sort_order: number
  meta: VerseCardMeta
}

interface DateCardEditorDrawerProps {
  event: VerseTimelineEvent | null
  initialMeta: VerseCardMeta | null
  allEvents: ReadonlyArray<{ event: VerseTimelineEvent; meta: VerseCardMeta }>
  isSaving: boolean
  onClose: () => void
  onSave: (eventId: string, draft: DateCardEditorDraft) => Promise<void>
  onDraftChange?: (eventId: string, draft: DateCardEditorDraft) => void
  onCreateBranch: (event: VerseTimelineEvent) => Promise<void>
  onRequestDelete: (event: VerseTimelineEvent) => void
  onOpenLinkedEntity: (entity: VerseLinkedEntity) => void
}

const MAX_CUSTOM_VIGNETTE_FILE_BYTES = 5 * 1024 * 1024 // 5 MB source image cap
const CUSTOM_VIGNETTE_SIZE = 192 // Compact square thumbnail (192x192)

async function resizeCustomVignetteImage(file: File): Promise<string> {
  if (file.size > MAX_CUSTOM_VIGNETTE_FILE_BYTES) {
    throw new Error('Please choose an image smaller than 5 MB.')
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Could not read selected image file'))
    reader.readAsDataURL(file)
  })

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Could not decode image'))
    el.src = dataUrl
  })

  // Center-crop to a clean square so wide/tall uploads always fit the card frame neatly
  const side = Math.min(img.width, img.height)
  const sx = Math.max(0, Math.floor((img.width - side) / 2))
  const sy = Math.max(0, Math.floor((img.height - side) / 2))
  const outSize = Math.min(CUSTOM_VIGNETTE_SIZE, side)
  const canvas = document.createElement('canvas')
  canvas.width = outSize
  canvas.height = outSize
  const ctx = canvas.getContext('2d')
  if (!ctx) return dataUrl
  ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize)
  return canvas.toDataURL('image/webp', 0.86)
}

export default function DateCardEditorDrawer({
  event,
  initialMeta,
  allEvents,
  isSaving,
  onClose,
  onSave,
  onDraftChange,
  onCreateBranch,
  onRequestDelete,
  onOpenLinkedEntity,
}: DateCardEditorDrawerProps) {
  const { chapters, characters, locations } = useWorkspaceStore()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [draft, setDraft] = useState<DateCardEditorDraft | null>(null)
  const [connectTargetId, setConnectTargetId] = useState('')
  const [linkChoice, setLinkChoice] = useState('')
  const [uploadingImage, setUploadingImage] = useState(false)
  const onDraftChangeRef = useRef(onDraftChange)
  onDraftChangeRef.current = onDraftChange

  useEffect(() => {
    if (!event || !draft) return
    onDraftChangeRef.current?.(event.id, draft)
  }, [event?.id, draft])

  useEffect(() => {
    if (!event || !initialMeta) {
      setDraft(null)
      return
    }
    setDraft({
      title: event.title || '',
      event_date: event.event_date || '',
      description: event.description || '',
      sort_order: event.sort_order ?? 0,
      meta: {
        ...initialMeta,
        connections: initialMeta.connections.map((c) => ({ ...c })),
        linkedEntities: initialMeta.linkedEntities.map((e) => ({ ...e })),
      },
    })
    setConnectTargetId('')
    setLinkChoice('')
  }, [event?.id, initialMeta])

  useEffect(() => {
    if (!event) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [event, onClose])

  const availableBranchTargets = useMemo(() => {
    if (!event || !draft) return []
    const existing = new Set(draft.meta.connections.map((c) => c.targetId))
    return allEvents.filter(
      (item) => item.event.id !== event.id && !existing.has(item.event.id)
    )
  }, [allEvents, event, draft])

  const availableStoryLinks = useMemo(() => {
    const out: VerseLinkedEntity[] = []
    for (const ch of chapters) out.push({ id: ch.id, type: 'chapter', label: ch.title })
    for (const ch of characters) out.push({ id: ch.id, type: 'character', label: ch.name })
    for (const loc of locations) out.push({ id: loc.id, type: 'location', label: loc.name })
    return out
  }, [chapters, characters, locations])

  if (!event || !draft) return null

  const updateMeta = (patch: Partial<VerseCardMeta>) => {
    setDraft((prev) => (prev ? { ...prev, meta: { ...prev.meta, ...patch } } : prev))
  }

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0]
    e.currentTarget.value = ''
    if (!file) return
    setUploadingImage(true)
    try {
      const encoded = await resizeCustomVignetteImage(file)
      updateMeta({ customImage: encoded })
    } catch (err) {
      useToastStore.getState().addToast(
        err instanceof Error ? err.message : 'Could not load image.',
        'error'
      )
    } finally {
      setUploadingImage(false)
    }
  }

  const addConnection = () => {
    if (!connectTargetId) return
    if (draft.meta.connections.some((c) => c.targetId === connectTargetId)) return
    updateMeta({
      connections: [...draft.meta.connections, { targetId: connectTargetId }],
    })
    setConnectTargetId('')
  }

  const updateConnectionLabel = (targetId: string, label: string) => {
    updateMeta({
      connections: draft.meta.connections.map((c): VerseCardConnection =>
        c.targetId === targetId ? { targetId, ...(label ? { label } : {}) } : c
      ),
    })
  }

  const removeConnection = (targetId: string) => {
    updateMeta({
      connections: draft.meta.connections.filter((c) => c.targetId !== targetId),
    })
  }

  const addLinkedStoryItem = () => {
    if (!linkChoice) return
    const [type, id] = linkChoice.split('::')
    const match = availableStoryLinks.find((item) => item.type === type && item.id === id)
    if (!match) return
    if (
      draft.meta.linkedEntities.some(
        (existing) => existing.type === match.type && existing.id === match.id
      )
    ) {
      setLinkChoice('')
      return
    }
    updateMeta({
      linkedEntities: [...draft.meta.linkedEntities, match],
    })
    setLinkChoice('')
  }

  return (
    <aside
      aria-label="Edit Date Card"
      className="relative z-40 flex h-full w-full max-w-[390px] shrink-0 flex-col border-l border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-header))] px-5 py-3.5">
        <div className="min-w-0">
          <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-surface-400">
            Date Card Details
          </span>
          <h2
            className="truncate text-base font-semibold text-surface-50"
            style={{ fontFamily: 'var(--theme-font-heading)' }}
          >
            {draft.title || 'Untitled Moment'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close card editor"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Form Body */}
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-surface-300">Date / Year</span>
            <Input
              value={draft.event_date}
              onChange={(e) => setDraft({ ...draft, event_date: e.target.value })}
              placeholder="e.g. 21st, Year 412"
            />
          </label>
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-surface-300">Subtitle / Day / Era</span>
            <Input
              value={draft.meta.subtitle}
              onChange={(e) => updateMeta({ subtitle: e.target.value })}
              placeholder="e.g. MONDAY, FIRST AGE"
            />
          </label>
        </div>

        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-surface-300">Moment Title</span>
          <Input
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="What happened on this date?"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-surface-300">Summary / Impact</span>
          <Textarea
            rows={3}
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            placeholder="Describe this turning point and how it shapes your world..."
          />
        </label>

        {/* Bookmark Ribbon Picker */}
        <div>
          <span className="mb-2 block text-xs font-semibold text-surface-300">Bookmark Ribbon</span>
          <div className="flex flex-wrap gap-2">
            {VERSE_RIBBON_COLORS.map((color: VerseRibbonColor) => {
              const info = VERSE_RIBBON_STYLES[color]
              const active = draft.meta.ribbon === color
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => updateMeta({ ribbon: color })}
                  aria-label={`Ribbon color ${info.label}`}
                  title={info.label}
                  className={cn(
                    'relative flex h-8 w-8 items-center justify-center rounded-lg border transition-transform hover:scale-105',
                    active
                      ? 'border-[hsl(var(--brand-green))] ring-2 ring-[hsl(var(--brand-green)/0.4)]'
                      : 'border-[hsl(var(--studio-edge))]'
                  )}
                  style={{ background: `linear-gradient(160deg, ${info.top}, ${info.bottom})` }}
                >
                  {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                </button>
              )
            })}
          </div>
        </div>

        {/* Vignette Illustration Picker */}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-surface-300">Card Artwork</span>
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleImageFile}
              />
              <Button
                type="button"
                variant="secondary"
                size="xs"
                disabled={uploadingImage}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3 w-3" />
                {uploadingImage ? 'Loading…' : 'Upload Art'}
              </Button>
              {draft.meta.customImage && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => updateMeta({ customImage: undefined })}
                >
                  Clear Photo
                </Button>
              )}
            </div>
          </div>
          <p className="mb-2.5 text-[11px] leading-snug text-surface-400">
            Best fit: 1:1 square PNG or WebP with a transparent background (JPG also supported; 192×192 px+, max 5 MB, auto center-cropped).
          </p>

          {draft.meta.customImage && (
            <div className="mb-2.5 flex items-center gap-3 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.45)] p-2">
              <img
                src={draft.meta.customImage}
                alt="Custom vignette"
                className="h-12 w-12 rounded-md object-cover border border-[hsl(var(--studio-edge))]"
              />
              <div className="min-w-0 flex-1 text-[11px] text-surface-300">
                Custom artwork active. Clear Photo above to switch back to a built-in vignette.
              </div>
            </div>
          )}

          <div className="grid grid-cols-4 gap-1.5">
            {VERSE_VIGNETTE_OPTIONS.map((opt) => {
              const selected = !draft.meta.customImage && draft.meta.vignette === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateMeta({
                      vignette: opt.id as VerseVignetteId,
                      customImage: undefined,
                    })
                  }
                  title={opt.label}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 rounded-lg border p-1.5 text-[10px] transition-colors',
                    selected
                      ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg)/0.55)] text-[hsl(var(--brand-green))] font-semibold'
                      : 'border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.3)] text-surface-400 hover:text-surface-100'
                  )}
                >
                  {opt.id === 'none' ? (
                    <ImagePlus className="my-1.5 h-5 w-5 opacity-45" />
                  ) : (
                    <TimelineVignette id={opt.id} className="h-9 w-9" />
                  )}
                  <span className="w-full truncate text-center leading-tight">{opt.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Tilt & Sort Order */}
        <div className="grid grid-cols-[minmax(0,1fr)_90px] gap-3 items-end">
          <div className="rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.35)] p-2.5 text-xs">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-semibold text-surface-300">Card Tilt</span>
              <span className="tabular-nums text-surface-400">
                {draft.meta.rotation ?? 0}°
              </span>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={draft.meta.rotation ?? 0}
              onChange={(e) => updateMeta({ rotation: Number(e.target.value) })}
              className="w-full accent-[hsl(var(--brand-green))]"
            />
            <div className="mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => updateMeta({ rotation: 0 })}
                className="text-[10px] font-medium text-surface-400 hover:text-surface-100"
              >
                Straighten
              </button>
              <button
                type="button"
                onClick={() => updateMeta({ rotation: null })}
                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[hsl(var(--brand-green))] hover:underline"
              >
                <RotateCcw className="h-2.5 w-2.5" /> Auto
              </button>
            </div>
          </div>

          <label className="text-xs">
            <span className="mb-1 block font-semibold text-surface-300">Sort Order</span>
            <Input
              type="number"
              value={draft.sort_order}
              onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) || 0 })}
            />
          </label>
        </div>

        {/* Branching Connections */}
        <div className="space-y-2 border-t border-[hsl(var(--studio-edge))] pt-4">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-surface-300">
            <GitBranch className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" />
            Branch Connections (Branches To)
          </span>

          {draft.meta.connections.length === 0 ? (
            <p className="text-[11px] text-surface-400">
              No outgoing branch links yet. Connect to another card below or drag from a card handle.
            </p>
          ) : (
            <div className="space-y-1.5">
              {draft.meta.connections.map((conn) => {
                const target = allEvents.find((item) => item.event.id === conn.targetId)
                return (
                  <div
                    key={conn.targetId}
                    className="flex items-center gap-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.35)] p-1.5"
                  >
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-surface-100">
                      → {target?.event.event_date ? `${target.event.event_date}: ` : ''}
                      {target?.event.title ?? 'Missing card'}
                    </span>
                    <input
                      type="text"
                      value={conn.label ?? ''}
                      onChange={(e) => updateConnectionLabel(conn.targetId, e.target.value)}
                      placeholder="Label…"
                      className="w-24 rounded border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-1.5 py-0.5 text-[11px] text-surface-200 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeConnection(conn.targetId)}
                      aria-label="Remove branch connection"
                      className="rounded p-1 text-surface-400 hover:bg-danger-500/15 hover:text-danger-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          {availableBranchTargets.length > 0 && (
            <div className="flex gap-1.5">
              <Select
                value={connectTargetId}
                onChange={(e) => setConnectTargetId(e.target.value)}
                aria-label="Choose card to branch to"
                className="text-xs py-1.5"
              >
                <option value="">Connect to card…</option>
                {availableBranchTargets.map((item) => (
                  <option key={item.event.id} value={item.event.id}>
                    {item.event.event_date ? `${item.event.event_date} — ` : ''}
                    {item.event.title}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!connectTargetId}
                onClick={addConnection}
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            </div>
          )}
        </div>

        {/* Linked Story Elements */}
        <div className="space-y-2 border-t border-[hsl(var(--studio-edge))] pt-4">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-surface-300">
            <Link2 className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" />
            Linked Story Items
          </span>

          {draft.meta.linkedEntities.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {draft.meta.linkedEntities.map((entity) => (
                <span
                  key={`${entity.type}:${entity.id}`}
                  className="inline-flex items-center gap-1 rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk)/0.5)] px-2 py-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => onOpenLinkedEntity(entity)}
                    className="font-medium text-surface-100 hover:text-[hsl(var(--brand-green))] hover:underline"
                  >
                    {entity.label}
                  </button>
                  <button
                    type="button"
                    aria-label={`Unlink ${entity.label}`}
                    onClick={() =>
                      updateMeta({
                        linkedEntities: draft.meta.linkedEntities.filter(
                          (item) => !(item.type === entity.type && item.id === entity.id)
                        ),
                      })
                    }
                    className="text-surface-400 hover:text-danger-500"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {availableStoryLinks.length > 0 && (
            <div className="flex gap-1.5">
              <Select
                value={linkChoice}
                onChange={(e) => setLinkChoice(e.target.value)}
                aria-label="Link chapter, character, or location"
                className="text-xs py-1.5"
              >
                <option value="">Attach chapter, character, or location…</option>
                {availableStoryLinks.map((item) => (
                  <option key={`${item.type}::${item.id}`} value={`${item.type}::${item.id}`}>
                    [{item.type}] {item.label}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!linkChoice}
                onClick={addLinkedStoryItem}
              >
                Attach
              </Button>
            </div>
          )}
        </div>

        {/* Author Notes */}
        <label className="block border-t border-[hsl(var(--studio-edge))] pt-4 text-xs">
          <span className="mb-1 block font-semibold text-surface-300">Private Author Notes</span>
          <Textarea
            rows={2}
            value={draft.meta.plainNotes}
            onChange={(e) => updateMeta({ plainNotes: e.target.value })}
            placeholder="Optional continuity reminders, hidden motives..."
          />
        </label>
      </div>

      {/* Drawer Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-header))] px-5 py-3.5">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => onRequestDelete(event)}
            title="Delete date card"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void onCreateBranch(event)}
          >
            <GitBranch className="h-3.5 w-3.5" />
            + Branch
          </Button>
        </div>

        <Button
          id="date-card-save"
          type="button"
          variant="primary"
          size="md"
          disabled={isSaving}
          onClick={() => void onSave(event.id, draft)}
        >
          {isSaving ? 'Saving…' : 'Save Changes'}
        </Button>
      </div>
    </aside>
  )
}
