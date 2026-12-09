import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'
import Placeholder from '@tiptap/extension-placeholder'
import CharacterCount from '@tiptap/extension-character-count'
import SearchAndReplace from '@sereneinserenade/tiptap-search-and-replace'
import { ArrowUpRight, Link2, Plus, Tag, X } from 'lucide-react'
import { emptyReferenceDetails, referencePages } from '../../../../shared/referencePages'
import type { ReferenceDetails, ReferenceLink, ReferenceLinkKind } from '../../../../shared/referencePages'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useUserStore } from '../../stores/userStore'
import { useEditorSave } from '../../hooks/useEditorSave'
import { cn, formatWordCount } from '../../utils'
import { CommentMark } from '../editor/extensions/CommentMark'
import { SmartTypographyExtension } from '../editor/extensions/SmartTypographyExtension'
import EditorToolbar from '../editor/EditorToolbar'
import EditorFindToolbar from '../editor/EditorFindToolbar'
import { NoteGlyph, STORY_ENTITY_ACCENT, StoryEntityIcon } from '../ui/StoryIcons'
import { ThemeFrameOverlay } from '../ui/ThemeFrameOverlay'

interface NoteTarget {
  id: string
  type: ReferenceLinkKind
  title: string
}

const linkKey = ({ id, type, role }: ReferenceLink) => JSON.stringify([type, id, role])
const targetKey = ({ id, type }: NoteTarget) => JSON.stringify([type, id])

const typeLabels: Record<ReferenceLinkKind, string> = {
  chapter: 'Chapter',
  character: 'Character',
  location: 'Location',
  organization: 'Organization',
  world_rule: 'World rule',
  codex: 'Codex',
  wiki: 'Wiki',
  note: 'Note',
}

const saveMessages = {
  local: 'Saved locally. Tags and links stay on this device.',
  synced: 'Saved locally. Tags and links stay on this device.',
  pending: 'Saved locally. Note text may still be queued for cloud sync.',
}

interface Props {
  entityId: string
  onWordCountChange?: (wordCount: number) => void
}

export default function NoteEditor({ entityId, onWordCountChange }: Props) {
  const workspace = useWorkspaceStore()
  const { chapters, characters, locations, organizations, worldRules, codex, wiki, notes } = workspace
  const settings = useUserStore((state) => state.settings)
  const item = notes.find((record) => record.id === entityId)
  const draft = workspace.drafts[entityId]
  const initialDraftDetails = useRef(draft?.details as ReferenceDetails | undefined)

  const current = useRef({
    content: (draft?.content ?? item?.content ?? '') as string,
    title: (draft?.title ?? item?.title ?? '') as string,
    details: (draft?.details ?? emptyReferenceDetails) as ReferenceDetails,
  })

  const [title, setTitle] = useState(current.current.title)
  const [details, setDetails] = useState<ReferenceDetails>(current.current.details)
  const [detailsReady, setDetailsReady] = useState(Boolean(window.api.isMock))
  const [localWordCount, setLocalWordCount] = useState(0)

  // Compact inline tag input
  const [isAddingTag, setIsAddingTag] = useState(false)
  const [tagInput, setTagInput] = useState('')

  // Compact collapsible inline linker
  const [isLinking, setIsLinking] = useState(false)
  const [linkRole, setLinkRole] = useState<string>(referencePages.note.linkRoles[0])
  const [selectedTarget, setSelectedTarget] = useState('')

  const bookId = item?.book_id

  const targets = useMemo(() => {
    const all: NoteTarget[] = []
    function add(
      type: ReferenceLinkKind,
      records: Array<{ id: string; book_id: string; name?: string; title?: string }>
    ) {
      for (const record of records) {
        if (record.book_id === bookId && !(record.id === entityId && type === 'note')) {
          all.push({ id: record.id, type, title: record.title ?? record.name ?? 'Untitled' })
        }
      }
    }
    add('chapter', chapters)
    add('character', characters)
    add('location', locations)
    add('organization', organizations)
    add('world_rule', worldRules)
    add('codex', codex)
    add('wiki', wiki)
    add('note', notes)
    return all
  }, [bookId, entityId, chapters, characters, locations, organizations, worldRules, codex, wiki, notes])

  const saving = useEditorSave(
    entityId,
    async (change: typeof current.current) => {
      const updated = await window.api.referencePages.save({ id: entityId, kind: 'note', ...change })
      if (!updated?.id) throw new Error('Note could not be saved')
      useWorkspaceStore.getState().updateNote(updated)
    },
    saveMessages
  )

  useEffect(() => {
    if (!item || window.api.isMock) return
    let cancelled = false
    window.api.referencePages
      .load({ id: entityId, kind: 'note' })
      .then((stored: ReferenceDetails) => {
        if (cancelled) return
        const pending = useWorkspaceStore.getState().drafts[entityId]
        const resolved = pending?.details ?? initialDraftDetails.current ?? stored ?? emptyReferenceDetails
        current.current.details = resolved
        setDetails(resolved)
        setDetailsReady(true)
      })
      .catch(() => {
        if (!cancelled) setDetailsReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [entityId, Boolean(item)])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Highlight.configure({ multicolor: false }),
      Placeholder.configure({ placeholder: 'Start writing your note…' }),
      CharacterCount,
      CommentMark,
      SmartTypographyExtension,
      SearchAndReplace.configure({ disableRegex: false }),
    ],
    content: current.current.content,
    editorProps: {
      attributes: {
        class: 'editor-content outline-none min-h-[55vh]',
        spellcheck: 'true',
        'aria-label': 'Note content',
      },
    },
    onCreate: ({ editor }) => {
      const wc = editor.storage.characterCount.words()
      setLocalWordCount(wc)
      onWordCountChange?.(wc)
      // Auto-focus empty newly created notes so writers can type immediately
      if (editor.isEmpty) {
        setTimeout(() => editor.commands.focus('end'), 40)
      }
    },
    onUpdate: ({ editor }) => {
      current.current.content = editor.getHTML()
      saving.stage({ ...current.current })
      const wc = editor.storage.characterCount.words()
      setLocalWordCount(wc)
      onWordCountChange?.(wc)
    },
    onSelectionUpdate: ({ editor }) => {
      const { from, to } = editor.state.selection
      workspace.setSelectedText(from === to ? '' : editor.state.doc.textBetween(from, to, ' '))
    },
  })

  useEffect(() => {
    if (!editor || !item || useWorkspaceStore.getState().drafts[entityId]) return
    const storedContent = item.content ?? ''
    if (storedContent !== current.current.content) {
      current.current.content = storedContent
      editor.commands.setContent(storedContent, false)
    }
    if (item.title !== current.current.title) {
      current.current.title = item.title
      setTitle(item.title)
    }
    const wc = editor.storage.characterCount.words()
    setLocalWordCount(wc)
    onWordCountChange?.(wc)
  }, [editor, entityId, item?.title, item?.content])

  const updateDetails = (updater: (prev: ReferenceDetails) => ReferenceDetails) => {
    const next = updater(current.current.details)
    current.current.details = next
    setDetails(next)
    saving.stage({ ...current.current })
  }

  const tags = useMemo(
    () =>
      [...new Set((details.fields.Tags ?? '').split(',').map((t) => t.trim()).filter(Boolean))],
    [details.fields.Tags]
  )

  const commitTags = (raw: string) => {
    const incoming = raw
      .split(',')
      .map((t) => t.trim().replace(/^#+/, ''))
      .filter(Boolean)
    if (incoming.length === 0) {
      setTagInput('')
      setIsAddingTag(false)
      return
    }
    const existingLower = new Set(tags.map((t) => t.toLowerCase()))
    const merged = [...tags]
    for (const candidate of incoming) {
      if (!existingLower.has(candidate.toLowerCase())) {
        existingLower.add(candidate.toLowerCase())
        merged.push(candidate)
      }
    }
    updateDetails((prev) => ({
      ...prev,
      fields: { ...prev.fields, Tags: merged.join(', ') },
    }))
    setTagInput('')
    setIsAddingTag(false)
  }

  const removeTag = (tagToRemove: string) => {
    const remaining = tags.filter((t) => t !== tagToRemove)
    updateDetails((prev) => ({
      ...prev,
      fields: { ...prev.fields, Tags: remaining.join(', ') },
    }))
  }

  const eligibleTargets = useMemo(
    () =>
      targets.filter((target) => {
        if (linkRole === 'Source chapter') return target.type === 'chapter'
        return true
      }),
    [targets, linkRole]
  )

  const matchedTarget = eligibleTargets.find((t) => targetKey(t) === selectedTarget)
  const candidateLink = matchedTarget ? { id: matchedTarget.id, type: matchedTarget.type, role: linkRole } : null
  const canAddLink =
    Boolean(candidateLink) &&
    !details.links.some((existing) => linkKey(existing) === linkKey(candidateLink!)) &&
    details.links.length < 40

  const handleAddLink = (event: FormEvent) => {
    event.preventDefault()
    if (!candidateLink || !canAddLink) return
    updateDetails((prev) => ({
      ...prev,
      links: [...prev.links, candidateLink],
    }))
    setSelectedTarget('')
    setIsLinking(false)
  }

  const removeLink = (targetLink: ReferenceLink) => {
    updateDetails((prev) => ({
      ...prev,
      links: prev.links.filter((existing) => linkKey(existing) !== linkKey(targetLink)),
    }))
  }

  if (!item) return <p className="p-6 text-surface-400">Note could not be found.</p>

  const accent = STORY_ENTITY_ACCENT.note
  const legacySummary = details.fields.Summary?.trim()
  const updatedLabel = item.updated_at
    ? new Date(item.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : ''

  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorFindToolbar editor={editor} />
      <div className="studio-chapter-toolbar shrink-0">
        <EditorToolbar editor={editor} saveStatus={saving.status} onSave={saving.save} showHistory={false} />
      </div>

      <div className="theme-stage relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[hsl(var(--studio-desk))]">
        <ThemeFrameOverlay variant="viewport" className="theme-frame-soft" />
        <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7">
          <div className="relative mx-auto max-w-3xl rounded-2xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-6 py-6 shadow-sm sm:px-10 sm:py-8">
            <ThemeFrameOverlay variant="card" />

            {/* Eyebrow meta: Note badge · word count · updated date */}
            <div className="relative z-10 mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-surface-400">
              <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-semibold', accent.badge, accent.text)}>
                <NoteGlyph className="h-3 w-3" aria-hidden="true" />
                Note
              </span>
              <span className="tabular-nums">
                {formatWordCount(localWordCount)}
                {updatedLabel ? ` · Updated ${updatedLabel}` : ''}
              </span>
            </div>

            {/* Borderless Writing-First Title */}
            <input
              type="text"
              value={title}
              placeholder="Untitled Note"
              aria-label="Note title"
              className="relative z-10 w-full bg-transparent font-serif text-2xl font-bold tracking-tight text-surface-50 placeholder:text-surface-500/70 focus:outline-none sm:text-3xl"
              style={{ fontFamily: 'var(--theme-font-heading)' }}
              onChange={(event) => {
                const value = event.target.value
                setTitle(value)
                current.current.title = value
                saving.stage({ ...current.current })
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  editor?.commands.focus('start')
                }
              }}
            />

            {/* Compact Single-Line Tags & Linked Records Strip */}
            {detailsReady && (
              <div className="relative z-10 mt-3 space-y-2.5 border-b border-[hsl(var(--studio-edge)/0.65)] pb-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Tags */}
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border border-[hsl(var(--brand-green)/0.25)] bg-[hsl(var(--brand-green-bg))] px-2 py-0.5 text-[11px] font-medium text-[hsl(var(--brand-green))]"
                    >
                      <span>#{tag}</span>
                      <button
                        type="button"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => removeTag(tag)}
                        className="rounded-full p-0.5 opacity-70 transition-opacity hover:opacity-100"
                      >
                        <X className="h-2.5 w-2.5" aria-hidden="true" />
                      </button>
                    </span>
                  ))}

                  {isAddingTag ? (
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onBlur={() => commitTags(tagInput)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault()
                          commitTags(tagInput)
                        } else if (e.key === 'Escape') {
                          setTagInput('')
                          setIsAddingTag(false)
                        }
                      }}
                      placeholder="tag name…"
                      aria-label="Add tag"
                      autoFocus
                      className="h-6 w-28 rounded-full border border-[hsl(var(--brand-green))] bg-surface-950/60 px-2.5 text-[11px] text-surface-100 placeholder:text-surface-500 focus:outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsAddingTag(true)}
                      className="inline-flex items-center gap-1 rounded-full border border-dashed border-[hsl(var(--studio-edge))] px-2 py-0.5 text-[11px] font-medium text-surface-400 transition-colors hover:border-[hsl(var(--brand-green)/0.5)] hover:text-surface-200"
                    >
                      <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>Add tag</span>
                    </button>
                  )}

                  {/* Subtle separator between tags and links */}
                  <span className="mx-0.5 h-3.5 w-px bg-[hsl(var(--studio-edge))]" aria-hidden="true" />

                  {/* Linked Record Pills */}
                  {details.links.map((link) => {
                    const target = targets.find((candidate) => candidate.type === link.type && candidate.id === link.id)
                    return (
                      <span
                        key={linkKey(link)}
                        className="inline-flex items-center gap-1 rounded-full border border-[hsl(var(--studio-edge))] bg-surface-950/55 px-2 py-0.5 text-[11px] text-surface-200"
                      >
                        <StoryEntityIcon kind={link.type} colored className="h-3 w-3 shrink-0" />
                        {target ? (
                          <button
                            type="button"
                            onClick={() => workspace.openTab(target.id, target.type, target.title)}
                            className="inline-flex items-center gap-0.5 font-medium transition-colors hover:text-[hsl(var(--brand-green))]"
                            title={`${link.role}: Open ${target.title}`}
                          >
                            <span className="max-w-[140px] truncate">{target.title}</span>
                            <ArrowUpRight className="h-2.5 w-2.5 opacity-60" aria-hidden="true" />
                          </button>
                        ) : (
                          <span className="text-surface-500">Unavailable</span>
                        )}
                        <button
                          type="button"
                          aria-label={`Remove link to ${target?.title ?? 'record'}`}
                          onClick={() => removeLink(link)}
                          className="rounded-full p-0.5 text-surface-400 hover:text-surface-100"
                        >
                          <X className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      </span>
                    )
                  })}

                  <button
                    type="button"
                    onClick={() => setIsLinking((prev) => !prev)}
                    aria-expanded={isLinking}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
                      isLinking
                        ? 'border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                        : 'border-dashed border-[hsl(var(--studio-edge))] text-surface-400 hover:border-[hsl(var(--brand-green)/0.5)] hover:text-surface-200'
                    )}
                  >
                    <Link2 className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>Link</span>
                  </button>
                </div>

                {/* Collapsible Inline Linker (only shown when clicking "+ Link") */}
                {isLinking && (
                  <form
                    onSubmit={handleAddLink}
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/55 p-2"
                  >
                    <select
                      aria-label="Link role"
                      value={linkRole}
                      onChange={(e) => {
                        setLinkRole(e.target.value)
                        setSelectedTarget('')
                      }}
                      className="rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2 py-1 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                    >
                      {referencePages.note.linkRoles.map((roleOption) => (
                        <option key={roleOption} value={roleOption}>
                          {roleOption}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Record to link"
                      value={selectedTarget}
                      onChange={(e) => setSelectedTarget(e.target.value)}
                      className="min-w-[160px] flex-1 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2 py-1 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                    >
                      <option value="">{eligibleTargets.length ? 'Choose a chapter or lore record…' : 'No matching records'}</option>
                      {eligibleTargets.map((entry) => (
                        <option key={targetKey(entry)} value={targetKey(entry)}>
                          {entry.title} ({typeLabels[entry.type]})
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={!canAddLink}
                      className="inline-flex items-center gap-1 rounded-md border border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] px-2.5 py-1 text-xs font-semibold text-[hsl(var(--brand-green))] disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      Add
                    </button>
                  </form>
                )}

                {/* Preserve visibility of any legacy Summary text saved on older notes */}
                {legacySummary && (
                  <details className="rounded-lg border border-[hsl(var(--studio-edge)/0.7)] bg-surface-950/35 px-3 py-1.5 text-xs text-surface-300">
                    <summary className="cursor-pointer select-none font-medium text-surface-400">
                      Previous note summary
                    </summary>
                    <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-surface-200">{legacySummary}</p>
                  </details>
                )}
              </div>
            )}

            {/* Primary Writing Canvas — Immediately Above the Fold */}
            <div className="relative z-10 pt-5">
              <EditorContent
                editor={editor}
                className="min-h-[55vh] cursor-text text-surface-100"
                style={{
                  fontFamily: settings?.editor_font || 'Georgia, serif',
                  fontSize: `${settings?.font_size || 16}px`,
                  lineHeight: settings?.line_spacing || 1.8,
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
