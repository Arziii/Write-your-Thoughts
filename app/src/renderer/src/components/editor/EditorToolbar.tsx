import type { Editor } from '@tiptap/react'
import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bold, Italic, Underline, Strikethrough,
  Heading1, Heading2, Heading3,
  List, ListOrdered, AlignLeft, AlignCenter, AlignRight, AlignJustify,
  Highlighter, Undo, Redo, Minus, Focus, Quote, RemoveFormatting,
  History, Save, Type, Search, ListTree, Download, Keyboard
} from 'lucide-react'
import { cn } from '../../utils'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useUserStore } from '../../stores/userStore'
import { useThemeStore } from '../../stores/themeStore'
import {
  useEditorPrefsStore,
  type EditorPageWidth,
  type EditorParagraphStyle,
} from '../../stores/editorPrefsStore'
import ReadAloudControls from './ReadAloudControls'

interface EditorToolbarProps {
  editor: Editor | null
  saveStatus: 'saved' | 'saving' | 'unsaved'
  onSave: () => void
  showHistory?: boolean
  showReadAloud?: boolean
  showOutline?: boolean
  hideStatus?: boolean
  onExport?: () => void
  onOpenShortcuts?: () => void
  onPopoverOpenChange?: (open: boolean) => void
}

interface OutlineItem {
  pos: number
  kind: 'heading' | 'scene_break'
  level?: number
  label: string
}

interface ToolbarButtonProps {
  onClick: () => void
  isActive?: boolean
  disabled?: boolean
  title: string
  children: React.ReactNode
  id?: string
}

function ToolbarButton({ onClick, isActive, disabled, title, children, id }: ToolbarButtonProps) {
  return (
    <button
      id={id}
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={cn(
        'flex items-center justify-center w-7 h-7 rounded text-sm transition-colors',
        isActive
          ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
          : 'text-surface-400 hover:text-surface-100 hover:bg-surface-850',
        disabled && 'opacity-30 cursor-not-allowed'
      )}
    >
      {children}
    </button>
  )
}

function Divider() {
  return <div className="w-px h-5 bg-[hsl(var(--studio-edge))] mx-0.5" />
}

export default function EditorToolbar({
  editor,
  saveStatus,
  onSave,
  showHistory = true,
  showReadAloud = false,
  showOutline = false,
  hideStatus = false,
  onExport,
  onOpenShortcuts,
  onPopoverOpenChange,
}: EditorToolbarProps) {
  const { focusMode, setFocusMode } = useWorkspaceStore()
  const { user, settings, setSettings } = useUserStore()
  const syncEditorFont = useThemeStore((state) => state.syncEditorFont)
  const {
    paragraphStyle,
    pageWidth,
    smartTypography,
    typewriterMode,
    setParagraphStyle,
    setPageWidth,
    setSmartTypography,
    setTypewriterMode,
  } = useEditorPrefsStore()

  const [typographyOpen, setTypographyOpen] = useState(false)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const typographyRef = useRef<HTMLDivElement>(null)
  const outlineRef = useRef<HTMLDivElement>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    onPopoverOpenChange?.(typographyOpen || outlineOpen)
  }, [typographyOpen, outlineOpen, onPopoverOpenChange])

  useEffect(() => {
    if (!typographyOpen && !outlineOpen) return
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node
      if (typographyOpen && typographyRef.current && !typographyRef.current.contains(target)) {
        setTypographyOpen(false)
      }
      if (outlineOpen && outlineRef.current && !outlineRef.current.contains(target)) {
        setOutlineOpen(false)
      }
    }
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTypographyOpen(false)
        setOutlineOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [typographyOpen, outlineOpen])

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
  }, [])

  const outlineItems = useMemo<OutlineItem[]>(() => {
    if (!outlineOpen || !editor) return []
    const items: OutlineItem[] = []
    const topNodes: Array<{ pos: number; name: string; level?: number; text: string }> = []
    editor.state.doc.forEach((node, offset) => {
      topNodes.push({
        pos: offset,
        name: node.type.name,
        level: typeof node.attrs?.level === 'number' ? node.attrs.level : undefined,
        text: node.textContent.trim(),
      })
    })
    for (let i = 0; i < topNodes.length; i += 1) {
      const node = topNodes[i]
      if (node.name === 'heading' && node.text) {
        items.push({
          pos: node.pos + 1,
          kind: 'heading',
          level: node.level ?? 1,
          label: node.text,
        })
      } else if (node.name === 'horizontalRule') {
        let preview = ''
        for (let j = i + 1; j < topNodes.length; j += 1) {
          if (topNodes[j].text) {
            preview = topNodes[j].text
            break
          }
        }
        items.push({
          pos: preview ? topNodes.find((_n, idx) => idx > i && topNodes[idx].text)?.pos ?? node.pos : node.pos,
          kind: 'scene_break',
          label: preview ? `Scene break — ${preview.slice(0, 48)}${preview.length > 48 ? '…' : ''}` : 'Scene break',
        })
      }
    }
    return items
  }, [outlineOpen, editor, editor?.state.doc])

  const jumpToOutlineItem = (item: OutlineItem) => {
    if (!editor || editor.isDestroyed) return
    const targetPos = Math.min(item.pos + (item.kind === 'scene_break' ? 1 : 0), editor.state.doc.content.size)
    editor.chain().focus().setTextSelection(targetPos).run()
    requestAnimationFrame(() => {
      if (editor.isDestroyed) return
      try {
        const domAt = editor.view.domAtPos(targetPos)
        const el = domAt.node instanceof HTMLElement ? domAt.node : domAt.node.parentElement
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      } catch {
        // Ignore non-DOM edge positions.
      }
    })
    setOutlineOpen(false)
  }

  const updateSetting = (key: string, value: string | number) => {
    if (!user || !settings) return
    if (key === 'editor_font') {
      if (value === 'theme') {
        useThemeStore.getState().setSyncEditorFont(true)
      } else {
        useThemeStore.getState().setSyncEditorFont(false)
      }
    }
    const newSettings = { ...settings, [key]: value }
    setSettings(newSettings as never)

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(async () => {
      try {
        await window.api.settings.update({
          userId: user.id,
          aiProvider: newSettings.ai_provider,
          aiApiKey: newSettings.ai_api_key,
          aiStylePrompt: newSettings.ai_style_prompt,
          preserveFormatting: newSettings.preserve_formatting ?? true,
          editorFont: newSettings.editor_font,
          fontSize: newSettings.font_size,
          lineSpacing: newSettings.line_spacing,
        })
      } catch (e) {
        console.error('Failed to update setting', e)
      }
    }, 350)
  }

  if (!editor) return null

  return (
    <div className="flex items-center gap-0.5 px-3 py-1.5 flex-wrap">
      {/* Undo / Redo */}
      <ToolbarButton
        id="toolbar-undo"
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!editor.can().undo()}
        title="Undo (Ctrl+Z)"
      >
        <Undo className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-redo"
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!editor.can().redo()}
        title="Redo (Ctrl+Y)"
      >
        <Redo className="w-3.5 h-3.5" />
      </ToolbarButton>

      <Divider />

      {/* Typography Popover */}
      <div className="relative" ref={typographyRef}>
        <button
          id="toolbar-typography"
          type="button"
          onClick={() => {
            setOutlineOpen(false)
            setTypographyOpen(open => !open)
          }}
          aria-expanded={typographyOpen}
          title="Typography & Drafting Preferences"
          className={cn(
            'flex h-7 items-center gap-1 rounded px-2 text-xs font-medium transition-colors',
            typographyOpen
              ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
              : 'text-surface-300 hover:bg-surface-850 hover:text-surface-100'
          )}
        >
          <Type className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Aa</span>
        </button>

        {typographyOpen && (
          <div className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3.5 shadow-xl animate-fade-in">
            <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-surface-400">Typography & Canvas</p>
            <div className="space-y-3">
              <label className="block text-xs">
                <span className="mb-1 block font-medium text-surface-300">Font Family</span>
                <select
                  value={syncEditorFont ? 'theme' : (settings?.editor_font || 'Georgia')}
                  onChange={(e) => updateSetting('editor_font', e.target.value)}
                  className="w-full rounded-md border border-[hsl(var(--studio-edge))] bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 focus:border-[hsl(var(--brand-green))] focus:outline-none"
                >
                  <option value="theme">Match Workspace Theme</option>
                  <option value="Georgia">Georgia</option>
                  <option value="'Crimson Pro', Georgia, serif">Crimson Pro</option>
                  <option value="'Lora', Georgia, serif">Lora</option>
                  <option value="'Cormorant Garamond', Georgia, serif">Cormorant Garamond</option>
                  <option value="'Times New Roman', serif">Times New Roman</option>
                  <option value="'DM Sans', sans-serif">DM Sans</option>
                  <option value="'Inter', sans-serif">Inter</option>
                  <option value="'JetBrains Mono', monospace">JetBrains Mono</option>
                </select>
              </label>

              <label className="block text-xs">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-surface-300">Font Size</span>
                  <span className="tabular-nums text-surface-400">{settings?.font_size || 16}px</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={24}
                  step={1}
                  value={settings?.font_size || 16}
                  onChange={(e) => updateSetting('font_size', Number(e.target.value))}
                  className="w-full accent-[hsl(var(--brand-green))]"
                />
              </label>

              <label className="block text-xs">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-surface-300">Line Spacing</span>
                  <span className="tabular-nums text-surface-400">{(settings?.line_spacing || 1.8).toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={1.2}
                  max={3.0}
                  step={0.1}
                  value={settings?.line_spacing || 1.8}
                  onChange={(e) => updateSetting('line_spacing', Number(e.target.value))}
                  className="w-full accent-[hsl(var(--brand-green))]"
                />
              </label>

              {/* Paragraph Style */}
              <div className="text-xs">
                <span className="mb-1 block font-medium text-surface-300">Paragraphs</span>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 p-0.5">
                  {([
                    { value: 'spaced', label: 'Spaced' },
                    { value: 'indented', label: 'Book Indent' },
                  ] as ReadonlyArray<{ value: EditorParagraphStyle; label: string }>).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setParagraphStyle(opt.value)}
                      className={cn(
                        'rounded-md py-1 text-[11px] font-medium transition-colors',
                        paragraphStyle === opt.value
                          ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))] font-semibold'
                          : 'text-surface-400 hover:text-surface-100'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Page Width */}
              <div className="text-xs">
                <span className="mb-1 block font-medium text-surface-300">Page Width</span>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 p-0.5">
                  {([
                    { value: 'narrow', label: 'Narrow' },
                    { value: 'comfortable', label: 'Normal' },
                    { value: 'wide', label: 'Wide' },
                  ] as ReadonlyArray<{ value: EditorPageWidth; label: string }>).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPageWidth(opt.value)}
                      className={cn(
                        'rounded-md py-1 text-[11px] font-medium transition-colors',
                        pageWidth === opt.value
                          ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))] font-semibold'
                          : 'text-surface-400 hover:text-surface-100'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2 border-t border-[hsl(var(--studio-edge))] pt-2.5 text-xs">
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <div>
                    <span className="block font-medium text-surface-200">Smart Typography</span>
                    <span className="text-[11px] text-surface-400">Curly quotes, — and …</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={smartTypography}
                    onChange={(e) => setSmartTypography(e.target.checked)}
                    className="h-4 w-4 accent-[hsl(var(--brand-green))]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <div>
                    <span className="block font-medium text-surface-200">Typewriter Scrolling</span>
                    <span className="text-[11px] text-surface-400">Keep active line centered</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={typewriterMode}
                    onChange={(e) => setTypewriterMode(e.target.checked)}
                    className="h-4 w-4 accent-[hsl(var(--brand-green))]"
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Scene & Heading Outline Popover */}
      {showOutline && (
        <div className="relative" ref={outlineRef}>
          <ToolbarButton
            id="toolbar-outline"
            onClick={() => {
              setTypographyOpen(false)
              setOutlineOpen(open => !open)
            }}
            isActive={outlineOpen}
            title="Chapter outline & scenes"
          >
            <ListTree className="w-3.5 h-3.5" />
          </ToolbarButton>

          {outlineOpen && (
            <div className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-2 shadow-xl animate-fade-in">
              <div className="px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider text-surface-400">
                Chapter Outline
              </div>
              {outlineItems.length === 0 ? (
                <p className="px-2 py-3 text-xs leading-relaxed text-surface-400">
                  Add Headings (H1–H3) or Scene Breaks to jump between scenes in long chapters.
                </p>
              ) : (
                <ul className="max-h-64 space-y-0.5 overflow-y-auto py-1">
                  {outlineItems.map((item, index) => (
                    <li key={`${item.kind}-${item.pos}-${index}`}>
                      <button
                        type="button"
                        onClick={() => jumpToOutlineItem(item)}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-surface-200 transition-colors hover:bg-surface-850 hover:text-surface-50',
                          item.kind === 'heading' && item.level === 2 && 'pl-4',
                          item.kind === 'heading' && item.level === 3 && 'pl-6'
                        )}
                      >
                        {item.kind === 'heading' ? (
                          <span className="shrink-0 rounded bg-[hsl(var(--brand-green-bg))] px-1 py-0.5 text-[10px] font-semibold text-[hsl(var(--brand-green))]">
                            H{item.level}
                          </span>
                        ) : (
                          <span className="shrink-0 text-[11px] text-surface-400">* * *</span>
                        )}
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      <Divider />

      {/* Headings */}
      <ToolbarButton
        id="toolbar-h1"
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        isActive={editor.isActive('heading', { level: 1 })}
        title="Heading 1 (Ctrl+Alt+1)"
      >
        <Heading1 className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-h2"
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        isActive={editor.isActive('heading', { level: 2 })}
        title="Heading 2 (Ctrl+Alt+2)"
      >
        <Heading2 className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-h3"
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        isActive={editor.isActive('heading', { level: 3 })}
        title="Heading 3 (Ctrl+Alt+3)"
      >
        <Heading3 className="w-3.5 h-3.5" />
      </ToolbarButton>

      <Divider />

      {/* Text styles */}
      <ToolbarButton
        id="toolbar-bold"
        onClick={() => editor.chain().focus().toggleBold().run()}
        isActive={editor.isActive('bold')}
        title="Bold (Ctrl+B)"
      >
        <Bold className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-italic"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        isActive={editor.isActive('italic')}
        title="Italic (Ctrl+I)"
      >
        <Italic className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-underline"
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        isActive={editor.isActive('underline')}
        title="Underline (Ctrl+U)"
      >
        <Underline className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-strike"
        onClick={() => editor.chain().focus().toggleStrike().run()}
        isActive={editor.isActive('strike')}
        title="Strikethrough (Ctrl+Shift+S)"
      >
        <Strikethrough className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-highlight"
        onClick={() => editor.chain().focus().toggleHighlight().run()}
        isActive={editor.isActive('highlight')}
        title="Highlight"
      >
        <Highlighter className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-blockquote"
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        isActive={editor.isActive('blockquote')}
        title="Blockquote (Ctrl+Shift+B)"
      >
        <Quote className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-clear-formatting"
        onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        title="Clear formatting"
      >
        <RemoveFormatting className="w-3.5 h-3.5" />
      </ToolbarButton>

      <Divider />

      {/* Alignment */}
      <ToolbarButton
        id="toolbar-align-left"
        onClick={() => editor.chain().focus().setTextAlign('left').run()}
        isActive={editor.isActive({ textAlign: 'left' })}
        title="Align left"
      >
        <AlignLeft className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-align-center"
        onClick={() => editor.chain().focus().setTextAlign('center').run()}
        isActive={editor.isActive({ textAlign: 'center' })}
        title="Align center"
      >
        <AlignCenter className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-align-right"
        onClick={() => editor.chain().focus().setTextAlign('right').run()}
        isActive={editor.isActive({ textAlign: 'right' })}
        title="Align right"
      >
        <AlignRight className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-align-justify"
        onClick={() => editor.chain().focus().setTextAlign('justify').run()}
        isActive={editor.isActive({ textAlign: 'justify' })}
        title="Justify"
      >
        <AlignJustify className="w-3.5 h-3.5" />
      </ToolbarButton>

      <Divider />

      {/* Lists & Scene break */}
      <ToolbarButton
        id="toolbar-bullet-list"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        isActive={editor.isActive('bulletList')}
        title="Bullet list (Ctrl+Shift+8)"
      >
        <List className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-ordered-list"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        isActive={editor.isActive('orderedList')}
        title="Numbered list (Ctrl+Shift+7)"
      >
        <ListOrdered className="w-3.5 h-3.5" />
      </ToolbarButton>
      <ToolbarButton
        id="toolbar-hr"
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        title="Scene break (* * *)"
      >
        <Minus className="w-3.5 h-3.5" />
      </ToolbarButton>

      <Divider />

      <ToolbarButton
        id="toolbar-find"
        onClick={() => window.dispatchEvent(new CustomEvent('open-editor-find'))}
        title="Find & Replace (Ctrl+F / Ctrl+H)"
      >
        <Search className="w-3.5 h-3.5" />
      </ToolbarButton>

      {/* Spacer */}
      <div className="flex-1" />

      {showReadAloud && <ReadAloudControls editor={editor} />}

      {/* Version History, Export, Save, Shortcuts */}
      {showHistory && (
        <ToolbarButton
          id="toolbar-history"
          onClick={() => window.dispatchEvent(new CustomEvent('open-version-history'))}
          title="Version History"
        >
          <History className="w-3.5 h-3.5" />
        </ToolbarButton>
      )}
      {onExport && (
        <button
          id="toolbar-export"
          type="button"
          onClick={onExport}
          title="Export book (DOCX, PDF, EPUB, Markdown, Audiobook)"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-2 text-xs font-medium text-surface-200 transition-colors hover:bg-surface-850"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Export</span>
        </button>
      )}
      <ToolbarButton
        id="toolbar-save"
        onClick={onSave}
        title="Save (Ctrl+S)"
      >
        <Save className="w-3.5 h-3.5" />
      </ToolbarButton>
      {onOpenShortcuts && (
        <ToolbarButton
          id="toolbar-shortcuts"
          onClick={onOpenShortcuts}
          title="Keyboard shortcuts (Ctrl+/)"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </ToolbarButton>
      )}

      {!hideStatus && (
        <>
          <Divider />
          <span role="status" className={cn('text-xs mr-2', saveStatus === 'saved' ? 'text-success-400' : 'text-warning-400')}>
            {saveStatus === 'saved' ? 'Saved locally' : saveStatus === 'saving' ? 'Saving…' : 'Unsaved'}
          </span>
          <ToolbarButton
            id="toolbar-focus-mode"
            onClick={() => setFocusMode(!focusMode)}
            isActive={focusMode}
            title="Focus mode (Ctrl+Shift+F)"
          >
            <Focus className="w-3.5 h-3.5" />
          </ToolbarButton>
        </>
      )}
    </div>
  )
}
