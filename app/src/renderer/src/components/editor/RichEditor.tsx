import { useEditor, EditorContent, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'
import Placeholder from '@tiptap/extension-placeholder'
import CharacterCount from '@tiptap/extension-character-count'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Focus, Pause, Plus, SpellCheck2 } from 'lucide-react'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useToastStore } from '../../stores/toastStore'
import { useUserStore } from '../../stores/userStore'
import { useThemeStore } from '../../stores/themeStore'
import { useEditorPrefsStore } from '../../stores/editorPrefsStore'
import { collectBookLoreWords, useGrammarStore } from '../../stores/grammarStore'
import { cn, countWords } from '../../utils'
import { scheduleCloudSync, syncNow } from '../../services/syncService'
import { lintDocumentBlocks, type HarperIssue, type HarperSuggestion } from '../../services/harperService'
import {
  clearRecoveryDraft,
  findRecoverableChapterDraft,
  useEditorSave,
  type RecoverableChapterDraft,
} from '../../hooks/useEditorSave'
import EditorToolbar from './EditorToolbar'
import EditorContextMenu from './EditorContextMenu'
import EditorSelectionBubble from './EditorSelectionBubble'
import EditorShortcutsModal from './EditorShortcutsModal'
import LoreMentionPopover from './LoreMentionPopover'
import HarperPopover from './HarperPopover'
import { CommentMark } from './extensions/CommentMark'
import { HarperGrammarExtension, harperGrammarPluginKey } from './extensions/HarperGrammarExtension'
import { SmartTypographyExtension } from './extensions/SmartTypographyExtension'
import SearchAndReplace from '@sereneinserenade/tiptap-search-and-replace'
import EditorFindToolbar from './EditorFindToolbar'
import VersionHistoryModal from './VersionHistoryModal'
import { ThemeFrameOverlay } from '../ui/ThemeFrameOverlay'
import type { Chapter } from '../../types'

function todayKey() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function readDailyGoalStats(): { progress: number; goal: number } {
  try {
    const today = todayKey()
    const lastDate = localStorage.getItem('wyt-daily-date')
    const progress = lastDate === today ? (parseInt(localStorage.getItem('dailyProgress') || '0', 10) || 0) : 0
    const goal = parseInt(localStorage.getItem('dailyGoal') || '1000', 10) || 1000
    return { progress, goal }
  } catch {
    return { progress: 0, goal: 1000 }
  }
}

function recordDailyWords(delta: number): number {
  const today = todayKey()
  const lastDate = localStorage.getItem('wyt-daily-date')
  let progress = parseInt(localStorage.getItem('dailyProgress') || '0', 10) || 0
  let streak = parseInt(localStorage.getItem('streak') || '0', 10) || 0

  if (lastDate !== today) {
    if (lastDate) {
      const prev = new Date(lastDate + 'T00:00:00')
      const curr = new Date(today + 'T00:00:00')
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000)
      streak = diffDays === 1 ? streak + 1 : 1
    } else {
      streak = Math.max(1, streak)
    }
    progress = 0
    localStorage.setItem('wyt-daily-date', today)
    localStorage.setItem('streak', String(streak))
  }

  const nextProgress = delta > 0 ? progress + delta : progress
  if (delta > 0) {
    localStorage.setItem('dailyProgress', String(nextProgress))
  }
  return nextProgress
}

interface RichEditorProps {
  chapterId: string
  initialContent: string
  onContentChange?: (content: string, wordCount: number) => void
  onExport?: () => void
}

export default function RichEditor({ chapterId, initialContent, onContentChange, onExport }: RichEditorProps) {
  const navigate = useNavigate()
  const {
    currentBook,
    chapters,
    activeChapter,
    characters,
    locations,
    organizations,
    worldRules,
    codex,
    wiki,
    setSelectedText,
    focusMode,
    setFocusMode,
    updateChapter,
    addChapter,
    openTab,
  } = useWorkspaceStore()
  const { settings, user } = useUserStore()
  const syncEditorFont = useThemeStore(state => state.syncEditorFont)
  const { addToast } = useToastStore()
  const { paragraphStyle, pageWidth, typewriterMode } = useEditorPrefsStore()
  const {
    enabled: grammarEnabled,
    dialect: grammarDialect,
    ignoredRules,
    customWordsByBook,
    setEnabled: setGrammarEnabled,
    addCustomWord,
    ignoreRule,
  } = useGrammarStore()

  const lastSnapshotTimeRef = useRef<number>(Date.now())
  const prevWcRef = useRef<number>(countWords(initialContent || ''))
  const [liveWordCount, setLiveWordCount] = useState<number>(() => countWords(initialContent || ''))
  const [selectedWordCount, setSelectedWordCount] = useState(0)
  const [dailyStats, setDailyStats] = useState<{ progress: number; goal: number }>(() => readDailyGoalStats())

  const editorContainerRef = useRef<HTMLDivElement>(null)
  const deskRef = useRef<HTMLDivElement>(null)
  const mentionKeyHandlerRef = useRef<((event: KeyboardEvent) => boolean) | null>(null)
  const harperNavIndexRef = useRef(0)

  const [harperIssues, setHarperIssues] = useState<HarperIssue[]>([])
  const [harperChecking, setHarperChecking] = useState(false)
  const [lintRevision, setLintRevision] = useState(0)
  const [activeHarperPopover, setActiveHarperPopover] = useState<{
    issue: HarperIssue
    anchorRect: { top: number; left: number; bottom: number }
  } | null>(null)

  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false)
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false)
  const [toolbarPopoverOpen, setToolbarPopoverOpen] = useState(false)
  const [focusToolbarHovered, setFocusToolbarHovered] = useState(false)
  const [chapterTitle, setChapterTitle] = useState(() => activeChapter?.title ?? '')
  const [creatingNextChapter, setCreatingNextChapter] = useState(false)
  const [pendingRecovery, setPendingRecovery] = useState<RecoverableChapterDraft | null>(null)
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    setChapterTitle(activeChapter?.title ?? '')
  }, [chapterId, activeChapter?.title])

  useEffect(() => {
    harperNavIndexRef.current = 0
  }, [chapterId])

  const chapterIndex = useMemo(
    () => chapters.findIndex(item => item.id === chapterId),
    [chapters, chapterId]
  )
  const prevChapter = chapterIndex > 0 ? chapters[chapterIndex - 1] : null
  const nextChapter = chapterIndex >= 0 && chapterIndex < chapters.length - 1 ? chapters[chapterIndex + 1] : null

  const centerCursorIfNeeded = useCallback((ed: Editor | null) => {
    if (!useEditorPrefsStore.getState().typewriterMode) return
    if (!ed || ed.isDestroyed || !ed.isFocused) return
    const desk = deskRef.current
    if (!desk) return
    try {
      const coords = ed.view.coordsAtPos(ed.state.selection.head)
      const deskRect = desk.getBoundingClientRect()
      const targetY = deskRect.top + deskRect.height * 0.45
      const delta = coords.top - targetY
      if (Math.abs(delta) > 12) {
        desk.scrollBy({ top: delta, behavior: 'smooth' })
      }
    } catch {
      // Ignore transient selection positions while switching documents.
    }
  }, [])

  const bookId = currentBook?.id
  const customBookWords = useMemo(
    () => (bookId ? customWordsByBook[bookId] ?? [] : []),
    [bookId, customWordsByBook]
  )
  const allDictionaryWords = useMemo(() => {
    const loreWords = collectBookLoreWords({
      characters,
      locations,
      organizations,
      worldRules,
      codex,
      wiki,
    })
    return [...new Set([...loreWords, ...customBookWords])]
  }, [characters, locations, organizations, worldRules, codex, wiki, customBookWords])

  const draftContent = useWorkspaceStore(state => state.drafts[chapterId]?.content as string | undefined)
  const saving = useEditorSave(
    chapterId,
    async (change: { content: string; wordCount: number }) => {
      const result = await window.api.chapters.save({ id: chapterId, ...change })
      if (!result.success) throw new Error('Chapter could not be saved')
      const store = useWorkspaceStore.getState()
      const chapter = store.chapters.find(item => item.id === chapterId)
      if (chapter) store.updateChapter({ ...chapter, content: change.content, word_count: change.wordCount, updated_at: result.savedAt })
    },
    undefined,
    { userId: user?.id, bookId }
  )

  // Check for a newer crash-recovery draft whenever a chapter opens without an active in-memory draft
  useEffect(() => {
    if (draftContent !== undefined) {
      setPendingRecovery(null)
      return
    }
    const found = findRecoverableChapterDraft(
      chapterId,
      initialContent || '',
      activeChapter?.updated_at,
      { userId: user?.id, bookId }
    )
    setPendingRecovery(found)
  }, [chapterId, initialContent, activeChapter?.updated_at, draftContent, user?.id, bookId])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Highlight.configure({ multicolor: false }),
      Placeholder.configure({ placeholder: 'Start writing your story...' }),
      CharacterCount,
      CommentMark,
      SmartTypographyExtension,
      HarperGrammarExtension,
      SearchAndReplace.configure({ disableRegex: false }),
    ],
    content: draftContent ?? initialContent ?? '',
    editorProps: {
      attributes: {
        class: 'editor-content outline-none',
        spellcheck: String(!grammarEnabled),
      },
      handleKeyDown: (_view, event) => mentionKeyHandlerRef.current?.(event) ?? false,
      handleClick: (view, _pos, event) => {
        const target = event.target as HTMLElement | null
        const harperSpan = target?.closest?.('[data-harper-issue-id]') as HTMLElement | null
        if (harperSpan) {
          const issueId = harperSpan.getAttribute('data-harper-issue-id')
          const currentIssues = harperGrammarPluginKey.getState(view.state)?.issues ?? []
          const matched = currentIssues.find((item) => item.id === issueId)
          if (matched) {
            const rect = harperSpan.getBoundingClientRect()
            setActiveHarperPopover({
              issue: matched,
              anchorRect: { top: rect.top, left: rect.left, bottom: rect.bottom },
            })
            return true
          }
        }
        if (target && target.hasAttribute('data-comment-id')) {
          const commentId = target.getAttribute('data-comment-id')
          window.dispatchEvent(new CustomEvent('open-comment-sidebar', { detail: { action: 'view', id: commentId } }))
          return true
        }
        return false
      }
    },
    onUpdate: ({ editor }) => {
      const html = editor.getHTML()
      const wc = countWords(html)
      setLiveWordCount(wc)
      setLintRevision((r) => r + 1)
      setActiveHarperPopover(null)
      setPendingRecovery(null)
      onContentChange?.(html, wc)
      saving.stage({ content: html, wordCount: wc })

      // Update Daily Progress with calendar rollover
      const diff = wc - prevWcRef.current
      if (diff > 0) {
        const nextProgress = recordDailyWords(diff)
        setDailyStats((prev) => ({ ...prev, progress: nextProgress }))
      }
      prevWcRef.current = wc

      centerCursorIfNeeded(editor)

      // 15-minute background snapshots (Phase 5)
      const now = Date.now()
      if (now - lastSnapshotTimeRef.current > 15 * 60 * 1000) {
        lastSnapshotTimeRef.current = now
        if (user) {
          window.api.chapters.saveVersion({
            chapterId,
            userId: user.id,
            content: html,
            wordCount: wc,
            snapshotType: 'auto'
          }).catch((e: unknown) => console.error('Failed to save background snapshot', e))
        }
      }
    },
    onSelectionUpdate: ({ editor }) => {
      const { from, to } = editor.state.selection
      if (from !== to) {
        const text = editor.state.doc.textBetween(from, to, ' ')
        setSelectedText(text)
        setSelectedWordCount(countWords(text))
      } else {
        setSelectedText('')
        setSelectedWordCount(0)
      }
      centerCursorIfNeeded(editor)
    },
  })

  // Sync native browser spellcheck dynamically whenever Harper grammar is toggled
  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    editor.view.dom.setAttribute('spellcheck', String(!grammarEnabled))
  }, [editor, grammarEnabled])

  // Refresh daily goal if changed in Dashboard or another view
  useEffect(() => {
    const refreshGoal = () => setDailyStats(readDailyGoalStats())
    window.addEventListener('focus', refreshGoal)
    return () => window.removeEventListener('focus', refreshGoal)
  }, [])

  // Global editor shortcuts (Focus Mode, Shortcuts Help, Esc exit)
  useEffect(() => {
    const handleGlobalShortcuts = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && key === 'f') {
        event.preventDefault()
        setFocusMode(!focusMode)
        return
      }
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key === '/') {
        event.preventDefault()
        setIsShortcutsOpen(open => !open)
        return
      }
      if (event.key === 'Escape' && focusMode) {
        const hasBlockingModal = Boolean(document.querySelector('dialog[open], .fixed.inset-0.z-50'))
        const hasFindOpen = Boolean(document.querySelector('[data-editor-find-open="true"]'))
        if (hasBlockingModal || hasFindOpen || activeHarperPopover) return
        event.preventDefault()
        setFocusMode(false)
      }
    }
    window.addEventListener('keydown', handleGlobalShortcuts)
    return () => window.removeEventListener('keydown', handleGlobalShortcuts)
  }, [focusMode, setFocusMode, activeHarperPopover])

  // Update content when chapter changes
  useEffect(() => {
    if (editor && draftContent === undefined && initialContent !== editor.getHTML()) {
      editor.commands.setContent(initialContent || '', false)
      const wc = countWords(initialContent || '')
      prevWcRef.current = wc
      setLiveWordCount(wc)
    }
  }, [chapterId, initialContent])

  // Debounced offline Harper grammar & spell check pass
  useEffect(() => {
    if (!editor) return
    if (!grammarEnabled) {
      setHarperIssues([])
      setHarperChecking(false)
      setActiveHarperPopover(null)
      const tr = editor.state.tr.setMeta(harperGrammarPluginKey, { issues: [] })
      editor.view.dispatch(tr)
      return
    }

    let cancelled = false
    const timer = window.setTimeout(async () => {
      if (cancelled || editor.isDestroyed) return
      setHarperChecking(true)
      try {
        const blocks: Array<{ text: string; from: number }> = []
        editor.state.doc.descendants((node, pos) => {
          if (node.isTextblock) {
            blocks.push({ text: node.textContent, from: pos + 1 })
            return false
          }
          return true
        })

        const issues = await lintDocumentBlocks(blocks, {
          dialect: grammarDialect,
          customWords: allDictionaryWords,
          ignoredRules,
        })

        if (cancelled || editor.isDestroyed) return
        setHarperIssues(issues)
        editor.view.dispatch(editor.state.tr.setMeta(harperGrammarPluginKey, { issues }))
      } catch (err) {
        if (!cancelled) {
          console.error('[Harper] Linting failed:', err)
        }
      } finally {
        if (!cancelled) setHarperChecking(false)
      }
    }, 550)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [editor, chapterId, lintRevision, grammarEnabled, grammarDialect, ignoredRules, allDictionaryWords])

  const handleApplyHarperSuggestion = (issue: HarperIssue, suggestion: HarperSuggestion) => {
    if (!editor) return
    const currentIssues = harperGrammarPluginKey.getState(editor.state)?.issues ?? []
    const latest = currentIssues.find((item) => item.id === issue.id) ?? issue
    const docSize = editor.state.doc.content.size
    if (latest.from < 0 || latest.to <= latest.from || latest.to > docSize) {
      setActiveHarperPopover(null)
      return
    }

    if (suggestion.kind === 'insert_after') {
      editor
        .chain()
        .focus()
        .insertContentAt({ from: latest.to, to: latest.to }, suggestion.replacement)
        .run()
    } else {
      editor
        .chain()
        .focus()
        .insertContentAt({ from: latest.from, to: latest.to }, suggestion.replacement)
        .run()
    }
    setActiveHarperPopover(null)
    setLintRevision((r) => r + 1)
  }

  // Handle comment created/removed and toolbar events
  useEffect(() => {
    const handleCommentCreated = (e: any) => {
      if (e.detail?.id && editor) {
        editor.chain().focus().setComment(e.detail.id).run()
      }
    }
    const handleCommentRemoved = (e: any) => {
      if (e.detail?.id && editor) {
        editor.chain().focus().unsetComment(e.detail.id).run()
      }
    }
    const handleOpenHistory = () => {
      setIsHistoryModalOpen(true)
    }
    window.addEventListener('comment-created', handleCommentCreated)
    window.addEventListener('comment-removed', handleCommentRemoved)
    window.addEventListener('open-version-history', handleOpenHistory)
    return () => {
      window.removeEventListener('comment-created', handleCommentCreated)
      window.removeEventListener('comment-removed', handleCommentRemoved)
      window.removeEventListener('open-version-history', handleOpenHistory)
    }
  }, [editor, chapterId, user])

  const commitChapterTitle = async () => {
    const trimmed = chapterTitle.trim()
    const currentTitle = activeChapter?.title ?? ''
    if (!trimmed) {
      setChapterTitle(currentTitle)
      return
    }
    if (trimmed === currentTitle) return
    try {
      const updated = await window.api.chapters.rename({ id: chapterId, title: trimmed })
      if (updated) {
        updateChapter(updated as Chapter)
        scheduleCloudSync()
      }
    } catch {
      addToast('Could not rename chapter', 'error')
      setChapterTitle(currentTitle)
    }
  }

  const handleOpenAdjacentChapter = (target: Chapter) => {
    if (!currentBook) return
    openTab(target.id, 'chapter', target.title)
    navigate(`/book/${currentBook.id}/chapter/${target.id}`)
  }

  const handleStartNextChapter = async () => {
    if (!currentBook || creatingNextChapter) return
    setCreatingNextChapter(true)
    try {
      const maxNumbered = chapters.reduce((max, item) => {
        const match = item.title.trim().match(/^chapter\s+(\d+)\b/i)
        if (!match) return max
        const num = Number.parseInt(match[1], 10)
        return Number.isFinite(num) && num > max ? num : max
      }, 0)
      const nextNum = maxNumbered > 0 ? maxNumbered + 1 : chapters.length + 1
      const created = await window.api.chapters.create({
        bookId: currentBook.id,
        title: `Chapter ${nextNum}`,
      }) as Chapter
      addChapter(created)
      openTab(created.id, 'chapter', created.title)
      navigate(`/book/${currentBook.id}/chapter/${created.id}`)
      scheduleCloudSync()
    } catch {
      addToast('Failed to create next chapter', 'error')
    } finally {
      setCreatingNextChapter(false)
    }
  }

  const handleCycleHarperIssue = () => {
    if (!grammarEnabled) {
      setGrammarEnabled(true)
      addToast('Offline Grammar Checker enabled (Harper · Zero AI)', 'info')
      return
    }
    if (harperIssues.length > 0 && editor) {
      const idx = harperNavIndexRef.current % harperIssues.length
      harperNavIndexRef.current = idx + 1
      const issue = harperIssues[idx]
      editor.chain().focus().setTextSelection({ from: issue.from, to: issue.to }).run()
      requestAnimationFrame(() => {
        if (editor.isDestroyed) return
        const span = editor.view.dom.querySelector(`[data-harper-issue-id="${issue.id}"]`) as HTMLElement | null
        span?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        if (span) {
          const rect = span.getBoundingClientRect()
          setActiveHarperPopover({
            issue,
            anchorRect: { top: rect.top, left: rect.left, bottom: rect.bottom },
          })
        } else {
          const coords = editor.view.coordsAtPos(issue.from)
          setActiveHarperPopover({
            issue,
            anchorRect: { top: coords.top, left: coords.left, bottom: coords.bottom },
          })
        }
      })
      return
    }
    setGrammarEnabled(false)
    addToast('Offline Grammar Checker paused', 'info')
  }

  const readMinutes = Math.max(1, Math.ceil(liveWordCount / 225))
  const toolbarPinnedOpen = !focusMode || focusToolbarHovered || toolbarPopoverOpen

  return (
    <div ref={editorContainerRef} className="flex flex-col h-full bg-surface-950 relative">
      <EditorFindToolbar editor={editor} chapterId={chapterId} />

      {/* Focus mode hover reveal trigger */}
      {focusMode && (
        <div
          aria-hidden="true"
          onMouseEnter={() => setFocusToolbarHovered(true)}
          className="absolute inset-x-0 top-0 z-20 h-4"
        />
      )}

      {/* Toolbar */}
      <div
        onMouseEnter={() => focusMode && setFocusToolbarHovered(true)}
        onMouseLeave={() => focusMode && setFocusToolbarHovered(false)}
        className={cn(
          'studio-chapter-toolbar shrink-0 transition-all duration-200',
          focusMode && 'absolute inset-x-0 top-0 z-30 shadow-md',
          focusMode && !toolbarPinnedOpen && 'pointer-events-none -translate-y-2 opacity-0',
          focusMode && toolbarPinnedOpen && 'pointer-events-auto translate-y-0 opacity-100'
        )}
      >
        <EditorToolbar
          editor={editor}
          saveStatus={saving.status}
          onSave={saving.save}
          showReadAloud
          showOutline
          hideStatus
          onExport={onExport}
          onOpenShortcuts={() => setIsShortcutsOpen(true)}
          onPopoverOpenChange={setToolbarPopoverOpen}
        />
      </div>

      <EditorSelectionBubble editor={editor} containerRef={editorContainerRef} />
      <EditorContextMenu editor={editor} position={contextMenuPos} onClose={() => setContextMenuPos(null)} />
      <LoreMentionPopover editor={editor} containerRef={editorContainerRef} keyHandlerRef={mentionKeyHandlerRef} />
      {activeHarperPopover && (
        <HarperPopover
          issue={activeHarperPopover.issue}
          anchorRect={activeHarperPopover.anchorRect}
          canAddToDictionary={Boolean(bookId)}
          onApplySuggestion={handleApplyHarperSuggestion}
          onAddCustomWord={(word) => {
            if (!bookId) return
            addCustomWord(bookId, word)
            setActiveHarperPopover(null)
            addToast(`Added "${word}" to Book Dictionary`, 'success')
          }}
          onIgnoreRule={(rule) => {
            ignoreRule(rule)
            setActiveHarperPopover(null)
          }}
          onClose={() => setActiveHarperPopover(null)}
        />
      )}

      {/* Editor canvas */}
      <div
        className="theme-desk-shell relative flex min-h-0 flex-1 flex-col overflow-hidden"
        data-focus-mode={focusMode ? 'true' : undefined}
      >
        {pendingRecovery && (
          <div
            role="status"
            data-testid="recovery-draft-banner"
            className="z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-panel))] px-4 py-2.5 text-sm text-[hsl(var(--studio-ink))] shadow-sm"
          >
            <div className="min-w-0">
              <span className="font-medium">Unsaved draft recovered</span>
              <span className="ml-2 text-xs text-[hsl(var(--studio-muted))]">
                Saved locally at{' '}
                {new Date(pendingRecovery.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                {pendingRecovery.wordCount > 0 ? ` (${pendingRecovery.wordCount.toLocaleString()} words)` : ''}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!editor || editor.isDestroyed) return
                  const recovered = pendingRecovery
                  const wc = countWords(recovered.content)
                  editor.commands.setContent(recovered.content, false)
                  prevWcRef.current = wc
                  setLiveWordCount(wc)
                  onContentChange?.(recovered.content, wc)
                  setPendingRecovery(null)
                  saving.stage({ content: recovered.content, wordCount: wc })
                  void saving.flushLocal()
                  addToast('Recovered unsaved draft and saved locally.', 'success')
                }}
                className="rounded-md bg-[hsl(var(--brand-green))] px-3 py-1 text-xs font-medium text-[hsl(var(--brand-green-fg))] hover:opacity-90 transition-opacity"
              >
                Restore draft
              </button>
              <button
                type="button"
                onClick={() => {
                  clearRecoveryDraft(chapterId)
                  setPendingRecovery(null)
                  addToast('Discarded recovery draft.', 'info')
                }}
                className="rounded-md border border-[hsl(var(--studio-edge))] px-3 py-1 text-xs font-medium text-[hsl(var(--studio-muted))] hover:text-[hsl(var(--studio-ink))] transition-colors"
              >
                Discard
              </button>
            </div>
          </div>
        )}
        <ThemeFrameOverlay variant="viewport" className="theme-frame-soft" />
        <div
          ref={deskRef}
          data-typewriter={typewriterMode ? 'true' : undefined}
          className="studio-desk min-h-0 flex-1 overflow-y-auto"
        >
        <div
          className="studio-paper"
          data-page-width={pageWidth}
          data-paragraph-style={paragraphStyle}
          data-focus-mode={focusMode ? 'true' : undefined}
        >
          <span className="theme-page-corners" aria-hidden="true" />
          {/* Inline Editable Chapter Masthead */}
          <div className="studio-chapter-masthead mb-6 border-b border-[hsl(var(--studio-edge)/0.65)] pb-4">
            <input
              id="editor-chapter-title"
              type="text"
              value={chapterTitle}
              onChange={(e) => setChapterTitle(e.target.value)}
              onBlur={commitChapterTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void commitChapterTitle()
                  editor?.commands.focus('start')
                } else if (e.key === 'Escape') {
                  setChapterTitle(activeChapter?.title ?? '')
                  ;(e.target as HTMLInputElement).blur()
                }
              }}
              placeholder="Untitled Chapter"
              aria-label="Chapter title"
              style={{ fontFamily: 'var(--theme-font-heading)' }}
              className="w-full bg-transparent text-2xl font-bold leading-tight text-surface-50 placeholder-surface-500 outline-none focus-visible:rounded focus-visible:ring-1 focus-visible:ring-[hsl(var(--brand-green))] md:text-3xl"
            />
            <span className="theme-chapter-ornament" aria-hidden="true" />
          </div>

          <div
            onContextMenu={(e) => {
              e.preventDefault()
              setActiveHarperPopover(null)
              setContextMenuPos({ x: e.clientX, y: e.clientY })
            }}
          >
            <EditorContent
              editor={editor}
              style={{
                fontFamily:
                  syncEditorFont || settings?.editor_font === 'theme'
                    ? 'var(--theme-font-manuscript)'
                    : settings?.editor_font || 'Georgia, serif',
                fontSize: `${settings?.font_size || 16}px`,
                lineHeight: `${settings?.line_spacing || 1.8}`,
              }}
            />
          </div>
        </div>

        {/* End-of-Chapter Flow */}
        {!focusMode && currentBook && (
          <nav
            aria-label="Chapter navigation"
            data-page-width={pageWidth}
            className="studio-paper-footer-nav mt-5 flex items-center justify-between gap-3 pb-4"
          >
            <div>
              {prevChapter && (
                <button
                  type="button"
                  onClick={() => handleOpenAdjacentChapter(prevChapter)}
                  className="inline-flex max-w-xs items-center gap-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-3 py-2 text-xs font-medium text-surface-200 shadow-sm transition-colors hover:bg-surface-850"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-surface-400" />
                  <span className="truncate">Previous: {prevChapter.title}</span>
                </button>
              )}
            </div>
            <div>
              {nextChapter ? (
                <button
                  type="button"
                  onClick={() => handleOpenAdjacentChapter(nextChapter)}
                  className="inline-flex max-w-xs items-center gap-2 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-3 py-2 text-xs font-medium text-surface-200 shadow-sm transition-colors hover:bg-surface-850"
                >
                  <span className="truncate">Next: {nextChapter.title}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-surface-400" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={creatingNextChapter}
                  onClick={handleStartNextChapter}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(var(--brand-green-bg))] px-3.5 py-2 text-xs font-semibold text-[hsl(var(--brand-green))] shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{creatingNextChapter ? 'Creating…' : 'Start Next Chapter'}</span>
                </button>
              )}
            </div>
          </nav>
        )}
        </div>
      </div>

      {/* Quiet bottom status bar */}
      <footer
        className={cn(
          'theme-statusbar flex h-7 shrink-0 items-center justify-between border-t border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-header))] px-4 text-[11px] text-surface-400 transition-opacity duration-200',
          focusMode && 'opacity-40 hover:opacity-100'
        )}
      >
        <div className="flex items-center gap-3 tabular-nums">
          <span>
            {selectedWordCount > 0
              ? `${selectedWordCount.toLocaleString()} / ${liveWordCount.toLocaleString()} words`
              : `${liveWordCount.toLocaleString()} ${liveWordCount === 1 ? 'word' : 'words'}`}
          </span>
          <span aria-hidden="true" className="text-surface-600">·</span>
          <span>~{readMinutes} min read</span>
          {dailyStats.goal > 0 && (
            <>
              <span aria-hidden="true" className="text-surface-600 hidden sm:inline">·</span>
              <span className="hidden sm:inline" title="Daily writing goal progress">
                Today {dailyStats.progress.toLocaleString()}/{dailyStats.goal.toLocaleString()}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          <span role="status" className="inline-flex items-center gap-1.5">
            <span className={cn('h-1.5 w-1.5 rounded-full', saving.status === 'saved' ? 'bg-success-400' : 'bg-warning-400')} aria-hidden="true" />
            <span className={saving.status === 'saved' ? 'text-surface-400' : 'text-warning-400'}>
              {saving.status === 'saved' ? 'Saved locally' : saving.status === 'saving' ? 'Saving…' : 'Unsaved'}
            </span>
          </span>
          <div className="inline-flex items-center gap-0.5">
            <button
              id="toolbar-harper-grammar"
              type="button"
              onClick={handleCycleHarperIssue}
              title={
                !grammarEnabled
                  ? 'Enable Offline Grammar Checker (Harper · Zero AI)'
                  : harperIssues.length > 0
                    ? 'Click to step through Harper grammar notes'
                    : 'Offline Pro-Human Grammar & Spelling (Harper · Zero AI)'
              }
              className={cn(
                'inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors',
                grammarEnabled
                  ? harperIssues.length > 0
                    ? 'text-warning-500 hover:bg-surface-850'
                    : 'text-[hsl(var(--brand-green))] hover:bg-[hsl(var(--brand-green-bg))]'
                  : 'text-surface-500 hover:bg-surface-850 hover:text-surface-200'
              )}
            >
              <SpellCheck2 className="h-3 w-3" aria-hidden="true" />
              <span>
                {!grammarEnabled
                  ? 'Grammar Off'
                  : harperChecking
                    ? 'Checking…'
                    : harperIssues.length > 0
                      ? `${harperIssues.length} ${harperIssues.length === 1 ? 'note' : 'notes'}`
                      : 'Grammar Clean'}
              </span>
            </button>
            {grammarEnabled && (
              <button
                id="toolbar-harper-toggle-off"
                type="button"
                onClick={() => {
                  setGrammarEnabled(false)
                  setActiveHarperPopover(null)
                  addToast('Offline Grammar Checker paused', 'info')
                }}
                title="Pause offline grammar checker"
                aria-label="Pause offline grammar checker"
                className="inline-flex h-4 w-4 items-center justify-center rounded text-surface-500 transition-colors hover:bg-surface-850 hover:text-surface-200"
              >
                <Pause className="h-2.5 w-2.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            id="toolbar-focus-mode"
            type="button"
            onClick={() => setFocusMode(!focusMode)}
            aria-pressed={focusMode}
            title={focusMode ? 'Exit focus mode (Esc)' : 'Toggle focus mode (Ctrl+Shift+F)'}
            className={cn(
              'inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors',
              focusMode
                ? 'bg-[hsl(var(--brand-green-bg))] font-medium text-[hsl(var(--brand-green))]'
                : 'hover:bg-surface-850 hover:text-surface-100'
            )}
          >
            <Focus className="h-3 w-3" aria-hidden="true" />
            <span>{focusMode ? 'Exit focus (Esc)' : 'Focus'}</span>
          </button>
        </div>
      </footer>

      <EditorShortcutsModal isOpen={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} />

      <VersionHistoryModal
        chapterId={chapterId}
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        onBeforeRestore={saving.flushLocal}
        onCreateMilestone={async name => {
          if (!editor || !user || !await saving.flushLocal()) throw new Error('Could not save the chapter')
          const content = editor.getHTML()
          await window.api.chapters.saveVersion({
            chapterId, userId: user.id, content, wordCount: countWords(content),
            snapshotType: 'milestone', milestoneName: name,
          })
          scheduleCloudSync()
          const result = await syncNow()
          addToast(result.success ? 'Milestone saved and synced.' : 'Milestone saved locally. Cloud sync is pending.', result.success ? 'success' : 'info')
        }}
        onRestore={(html, wc) => {
          if (editor) {
            editor.commands.setContent(html, false)
            const store = useWorkspaceStore.getState()
            const chapter = store.chapters.find(item => item.id === chapterId)
            if (chapter) store.updateChapter({ ...chapter, content: html, word_count: wc })
            prevWcRef.current = wc
            setLiveWordCount(wc)
            onContentChange?.(html, wc)
            scheduleCloudSync()
          }
        }}
      />
    </div>
  )
}
