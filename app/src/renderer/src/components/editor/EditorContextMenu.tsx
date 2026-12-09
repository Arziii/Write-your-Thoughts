import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Editor } from '@tiptap/react'
import { Clipboard, Copy, Redo2, Scissors, TextSelect, Undo2 } from 'lucide-react'

interface EditorContextMenuProps {
  editor: Editor | null
  position: { x: number; y: number } | null
  onClose: () => void
}

export default function EditorContextMenu({ editor, position, onClose }: EditorContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    if (!position) {
      setCoords(null)
      return
    }
    const menu = menuRef.current
    const width = menu?.offsetWidth || 216
    const height = menu?.offsetHeight || 260
    const pad = 8
    const left = Math.max(pad, Math.min(position.x, window.innerWidth - width - pad))
    const top = Math.max(pad, Math.min(position.y, window.innerHeight - height - pad))
    setCoords({ left, top })
  }, [position])

  useEffect(() => {
    if (!position) return
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('mousedown', handlePointerDown, true)
    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('blur', onClose)
    return () => {
      window.removeEventListener('mousedown', handlePointerDown, true)
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('blur', onClose)
    }
  }, [position, onClose])

  if (!position || !editor || editor.isDestroyed) return null

  const { from, to } = editor.state.selection
  const hasSelection = from !== to
  const selectedText = hasSelection ? editor.state.doc.textBetween(from, to, '\n') : ''
  const canUndo = editor.can().undo()
  const canRedo = editor.can().redo()

  const handleCopy = async () => {
    if (!hasSelection) return
    editor.commands.focus()
    let copied = false
    try {
      copied = document.execCommand('copy')
    } catch {
      copied = false
    }
    if (!copied && selectedText) {
      try {
        await navigator.clipboard.writeText(selectedText)
      } catch {
        // Ignore clipboard errors
      }
    }
    onClose()
  }

  const handleCut = async () => {
    if (!hasSelection) return
    editor.commands.focus()
    let cutOk = false
    try {
      cutOk = document.execCommand('cut')
    } catch {
      cutOk = false
    }
    if (!cutOk && selectedText) {
      try {
        await navigator.clipboard.writeText(selectedText)
      } catch {
        // Ignore clipboard errors
      }
      editor.chain().focus().deleteSelection().run()
    }
    onClose()
  }

  const handlePaste = async () => {
    editor.commands.focus()
    try {
      if (document.execCommand('paste')) {
        onClose()
        return
      }
    } catch {
      // Fall through to async clipboard read
    }
    try {
      const text = await navigator.clipboard.readText()
      if (text) {
        editor.chain().focus().insertContent(text).run()
      }
    } catch {
      // Ignore clipboard permission errors
    }
    onClose()
  }

  const menuItemClass =
    'flex w-full items-center justify-between gap-4 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-[hsl(var(--studio-ink))] transition-colors hover:bg-[hsl(var(--studio-accent)/0.14)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'

  const menu = (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Editor actions"
      data-testid="editor-context-menu"
      style={{
        left: coords?.left ?? position.x,
        top: coords?.top ?? position.y,
        visibility: coords ? 'visible' : 'hidden',
      }}
      className="fixed z-[140] min-w-[210px] rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1.5 shadow-xl"
    >
      <button
        type="button"
        role="menuitem"
        disabled={!hasSelection}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void handleCut()}
        className={menuItemClass}
      >
        <span className="flex items-center gap-2">
          <Scissors className="h-3.5 w-3.5 text-[hsl(var(--studio-muted))]" />
          Cut
        </span>
        <span className="text-[11px] text-[hsl(var(--studio-muted))]">Ctrl+X</span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={!hasSelection}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void handleCopy()}
        className={menuItemClass}
      >
        <span className="flex items-center gap-2">
          <Copy className="h-3.5 w-3.5 text-[hsl(var(--studio-muted))]" />
          Copy
        </span>
        <span className="text-[11px] text-[hsl(var(--studio-muted))]">Ctrl+C</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void handlePaste()}
        className={menuItemClass}
      >
        <span className="flex items-center gap-2">
          <Clipboard className="h-3.5 w-3.5 text-[hsl(var(--studio-muted))]" />
          Paste
        </span>
        <span className="text-[11px] text-[hsl(var(--studio-muted))]">Ctrl+V</span>
      </button>

      <div className="my-1 h-px bg-[hsl(var(--studio-edge)/0.7)]" role="separator" />

      <button
        type="button"
        role="menuitem"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          editor.chain().focus().selectAll().run()
          onClose()
        }}
        className={menuItemClass}
      >
        <span className="flex items-center gap-2">
          <TextSelect className="h-3.5 w-3.5 text-[hsl(var(--studio-muted))]" />
          Select All
        </span>
        <span className="text-[11px] text-[hsl(var(--studio-muted))]">Ctrl+A</span>
      </button>

      <div className="my-1 h-px bg-[hsl(var(--studio-edge)/0.7)]" role="separator" />

      <button
        type="button"
        role="menuitem"
        disabled={!canUndo}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          editor.chain().focus().undo().run()
          onClose()
        }}
        className={menuItemClass}
      >
        <span className="flex items-center gap-2">
          <Undo2 className="h-3.5 w-3.5 text-[hsl(var(--studio-muted))]" />
          Undo
        </span>
        <span className="text-[11px] text-[hsl(var(--studio-muted))]">Ctrl+Z</span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={!canRedo}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          editor.chain().focus().redo().run()
          onClose()
        }}
        className={menuItemClass}
      >
        <span className="flex items-center gap-2">
          <Redo2 className="h-3.5 w-3.5 text-[hsl(var(--studio-muted))]" />
          Redo
        </span>
        <span className="text-[11px] text-[hsl(var(--studio-muted))]">Ctrl+Y</span>
      </button>
    </div>
  )

  return createPortal(menu, document.body)
}
