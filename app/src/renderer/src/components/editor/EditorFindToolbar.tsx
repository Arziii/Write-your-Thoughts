import { useCallback, useEffect, useRef, useState } from 'react'
import { Editor } from '@tiptap/react'
import { ChevronDown, ChevronRight, ChevronUp, Replace, Search, X } from 'lucide-react'
import { buildEditorFindPattern } from '../../../../shared/manuscriptSearch'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useToastStore } from '../../stores/toastStore'
import { cn } from '../../utils'

interface EditorFindToolbarProps {
  editor: Editor | null
  chapterId?: string
}

function isBlockingModalOpen(): boolean {
  return Boolean(document.querySelector('dialog[open], .fixed.inset-0.z-50'))
}

function scrollToCurrent(editor: Editor | null) {
  requestAnimationFrame(() => {
    if (!editor || editor.isDestroyed) return
    editor.view.dom.querySelector('.search-result-current')?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
  })
}

export default function EditorFindToolbar({ editor, chapterId }: EditorFindToolbarProps) {
  const searchTarget = useWorkspaceStore(state => chapterId ? state.searchTarget : null)
  const clearSearchTarget = useWorkspaceStore(state => state.clearSearchTarget)
  const addToast = useToastStore(state => state.addToast)

  const [isOpen, setIsOpen] = useState(false)
  const [showReplace, setShowReplace] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [replaceTerm, setReplaceTerm] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  const [multiSpaceJump, setMultiSpaceJump] = useState(false)
  const [resultCount, setResultCount] = useState(0)
  const [currentIndex, setCurrentIndex] = useState(0)

  const findInputRef = useRef<HTMLInputElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)

  const focusFindInput = useCallback(() => {
    requestAnimationFrame(() => {
      findInputRef.current?.focus()
      findInputRef.current?.select()
    })
  }, [])

  const seedFromSelection = useCallback(() => {
    if (!editor) return
    const { from, to } = editor.state.selection
    if (from === to) return
    const selected = editor.state.doc.textBetween(from, to, ' ').trim()
    if (selected && !selected.includes('\n') && selected.length <= 80) {
      setMultiSpaceJump(false)
      setSearchTerm(selected)
    }
  }, [editor])

  useEffect(() => {
    if (!editor || searchTarget?.type !== 'chapter' || searchTarget.chapterId !== chapterId) return
    setMultiSpaceJump(true)
    setShowReplace(false)
    setSearchTerm(searchTarget.query)
    setIsOpen(true)
    editor.commands.resetIndex()
    scrollToCurrent(editor)
    clearSearchTarget(searchTarget)
  }, [editor, chapterId, searchTarget, clearSearchTarget])

  useEffect(() => {
    if (!editor) return

    const updateCounts = () => {
      const storage = editor.storage.searchAndReplace
      if (!storage) return
      const results = storage.results || []
      const count = results.length
      const index = Math.min(Math.max(0, storage.resultIndex || 0), Math.max(0, count - 1))
      const current = count > 0 ? index + 1 : 0

      setResultCount(prev => (prev === count ? prev : count))
      setCurrentIndex(prev => (prev === current ? prev : current))
    }

    editor.on('transaction', updateCounts)
    updateCounts()

    return () => {
      editor.off('transaction', updateCounts)
    }
  }, [editor])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'f') {
        e.preventDefault()
        if (!searchTerm) seedFromSelection()
        setIsOpen(true)
        focusFindInput()
        return
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'h') {
        e.preventDefault()
        if (!searchTerm) seedFromSelection()
        setIsOpen(true)
        setShowReplace(true)
        requestAnimationFrame(() => {
          if (searchTerm || findInputRef.current?.value) {
            replaceInputRef.current?.focus()
            replaceInputRef.current?.select()
          } else {
            findInputRef.current?.focus()
            findInputRef.current?.select()
          }
        })
        return
      }
      if (e.key === 'Escape' && isOpen && !isBlockingModalOpen()) {
        e.preventDefault()
        setIsOpen(false)
        editor?.commands.focus()
      }
    }

    const handleOpenEvent = (event: Event) => {
      const custom = event as CustomEvent<{ replace?: boolean }>
      if (!searchTerm) seedFromSelection()
      setIsOpen(true)
      if (custom.detail?.replace) setShowReplace(true)
      focusFindInput()
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('open-editor-find', handleOpenEvent)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('open-editor-find', handleOpenEvent)
    }
  }, [isOpen, editor, searchTerm, seedFromSelection, focusFindInput])

  useEffect(() => {
    if (!isOpen && editor && !editor.isDestroyed) {
      editor.commands.setSearchTerm('')
      setMultiSpaceJump(false)
    }
  }, [isOpen, editor])

  useEffect(() => {
    if (!editor || editor.isDestroyed || !isOpen) return
    const pattern = buildEditorFindPattern(searchTerm, {
      wholeWord,
      multiSpace: Boolean(chapterId && multiSpaceJump),
    })
    editor
      .chain()
      .setCaseSensitive(matchCase)
      .resetIndex()
      .setSearchTerm(pattern)
      .run()
    scrollToCurrent(editor)
  }, [searchTerm, matchCase, wholeWord, multiSpaceJump, editor, isOpen, chapterId])

  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    editor.commands.setReplaceTerm(replaceTerm)
  }, [editor, replaceTerm])

  if (!isOpen) return null

  const handleNext = () => {
    editor?.commands.nextSearchResult()
    scrollToCurrent(editor)
  }

  const handlePrev = () => {
    editor?.commands.previousSearchResult()
    scrollToCurrent(editor)
  }

  const handleClose = () => {
    setIsOpen(false)
    editor?.commands.focus()
  }

  // Replace the currently highlighted occurrence (`results[resultIndex]`) directly
  // because the upstream extension's `replace()` hardcodes `results[0]`.
  const handleReplaceCurrent = () => {
    if (!editor || editor.isDestroyed) return
    const storage = editor.storage.searchAndReplace
    const results = storage?.results ?? []
    if (results.length === 0) return

    const idx = Math.min(Math.max(0, storage.resultIndex || 0), results.length - 1)
    const match = results[idx]
    if (!match) return

    const nextLength = results.length - 1
    const nextIndex = nextLength > 0 ? idx % nextLength : 0
    editor.view.dispatch(editor.state.tr.insertText(replaceTerm, match.from, match.to))
    editor.storage.searchAndReplace.resultIndex = nextIndex
    editor.view.dispatch(editor.state.tr)
    scrollToCurrent(editor)
  }

  // Replace all occurrences in reverse document order inside one undoable transaction.
  const handleReplaceAll = () => {
    if (!editor || editor.isDestroyed) return
    const storage = editor.storage.searchAndReplace
    const results = storage?.results ?? []
    if (results.length === 0) return

    const count = results.length
    const tr = editor.state.tr
    for (let i = results.length - 1; i >= 0; i -= 1) {
      const { from, to } = results[i]
      tr.insertText(replaceTerm, from, to)
    }
    editor.view.dispatch(tr)
    editor.commands.resetIndex()
    addToast(`Replaced ${count} ${count === 1 ? 'occurrence' : 'occurrences'}`, 'success')
  }

  const hasMatches = resultCount > 0

  return (
    <div
      data-editor-find-open="true"
      role="region"
      aria-label="Find and Replace"
      className="absolute top-12 right-5 z-40 w-fit max-w-[calc(100%-2.5rem)] rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1.5 shadow-xl animate-fade-in"
    >
      {/* Row 1: Find */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setShowReplace(prev => !prev)}
          title={showReplace ? 'Hide replace (Ctrl+H)' : 'Show replace (Ctrl+H)'}
          aria-expanded={showReplace}
          aria-label="Toggle Replace"
          className="flex h-7 w-6 shrink-0 items-center justify-center rounded text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100"
        >
          {showReplace ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>

        <div className="flex items-center rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950 px-2 focus-within:border-[hsl(var(--brand-green))]">
          <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
          <input
            ref={findInputRef}
            id="editor-find-input"
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setMultiSpaceJump(false)
              setSearchTerm(e.target.value)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (e.shiftKey) handlePrev()
                else handleNext()
              }
            }}
            placeholder="Find in text…"
            aria-label="Find text"
            className="h-7 w-40 min-w-20 bg-transparent text-xs text-surface-100 placeholder-surface-500 border-none focus:outline-none focus:ring-0"
          />
          {searchTerm && (
            <span className="ml-1.5 select-none whitespace-nowrap text-[11px] tabular-nums text-surface-400">
              {hasMatches ? `${currentIndex} of ${resultCount}` : '0 of 0'}
            </span>
          )}
        </div>

        <button
          id="editor-find-match-case"
          type="button"
          onClick={() => setMatchCase(prev => !prev)}
          aria-pressed={matchCase}
          title="Match case"
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded text-[11px] font-semibold transition-colors',
            matchCase
              ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
              : 'text-surface-400 hover:bg-surface-850 hover:text-surface-100'
          )}
        >
          Aa
        </button>

        <button
          id="editor-find-whole-word"
          type="button"
          onClick={() => setWholeWord(prev => !prev)}
          aria-pressed={wholeWord}
          title="Whole word"
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded text-[11px] font-semibold underline decoration-dotted underline-offset-2 transition-colors',
            wholeWord
              ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
              : 'text-surface-400 hover:bg-surface-850 hover:text-surface-100'
          )}
        >
          W
        </button>

        <div className="mx-0.5 h-4 w-px bg-[hsl(var(--studio-edge))]" />

        <button
          type="button"
          onClick={handlePrev}
          disabled={!hasMatches}
          title="Previous match (Shift+Enter)"
          aria-label="Previous match"
          className="flex h-7 w-7 items-center justify-center rounded text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100 disabled:opacity-30"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleNext}
          disabled={!hasMatches}
          title="Next match (Enter)"
          aria-label="Next match"
          className="flex h-7 w-7 items-center justify-center rounded text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100 disabled:opacity-30"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleClose}
          title="Close (Esc)"
          aria-label="Close Find and Replace"
          className="flex h-7 w-7 items-center justify-center rounded text-surface-400 transition-colors hover:bg-surface-850 hover:text-surface-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Row 2: Replace */}
      {showReplace && (
        <div className="mt-1.5 flex items-center gap-1 pl-7">
          <div className="flex flex-1 items-center rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950 px-2 focus-within:border-[hsl(var(--brand-green))]">
            <Replace className="mr-1.5 h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
            <input
              ref={replaceInputRef}
              id="editor-replace-input"
              type="text"
              value={replaceTerm}
              onChange={(e) => setReplaceTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleReplaceCurrent()
                }
              }}
              placeholder="Replace with…"
              aria-label="Replace with"
              className="h-7 w-40 min-w-20 flex-1 bg-transparent text-xs text-surface-100 placeholder-surface-500 border-none focus:outline-none focus:ring-0"
            />
          </div>

          <button
            id="editor-replace-one"
            type="button"
            onClick={handleReplaceCurrent}
            disabled={!hasMatches || !searchTerm}
            title="Replace current match (Enter)"
            className="h-7 rounded-md border border-[hsl(var(--studio-edge))] bg-surface-900 px-2.5 text-xs font-medium text-surface-200 transition-colors hover:bg-surface-850 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Replace
          </button>

          <button
            id="editor-replace-all"
            type="button"
            onClick={handleReplaceAll}
            disabled={!hasMatches || !searchTerm}
            title="Replace all matches in document"
            className="h-7 rounded-md bg-[hsl(var(--brand-green-bg))] px-2.5 text-xs font-semibold text-[hsl(var(--brand-green))] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            All
          </button>
        </div>
      )}
    </div>
  )
}
