import Modal from '../ui/Modal'

interface ShortcutItem {
  label: string
  keys: string[]
}

const SHORTCUT_GROUPS: ReadonlyArray<{ title: string; items: ShortcutItem[] }> = [
  {
    title: 'Formatting',
    items: [
      { label: 'Bold', keys: ['Ctrl', 'B'] },
      { label: 'Italic', keys: ['Ctrl', 'I'] },
      { label: 'Underline', keys: ['Ctrl', 'U'] },
      { label: 'Strikethrough', keys: ['Ctrl', 'Shift', 'S'] },
      { label: 'Blockquote', keys: ['Ctrl', 'Shift', 'B'] },
      { label: 'Headings 1 / 2 / 3', keys: ['Ctrl', 'Alt', '1–3'] },
      { label: 'Bullet / Numbered list', keys: ['Ctrl', 'Shift', '8 / 7'] },
    ],
  },
  {
    title: 'Writing & Smart Typography',
    items: [
      { label: 'Em-dash (—)', keys: ['--', '→', '—'] },
      { label: 'Ellipsis (…)', keys: ['...', '→', '…'] },
      { label: 'Smart curly quotes', keys: ['"', "'"] },
      { label: 'Story Bible @mention', keys: ['@'] },
      { label: 'Undo / Redo', keys: ['Ctrl', 'Z / Y'] },
    ],
  },
  {
    title: 'Navigation & Studio',
    items: [
      { label: 'Find in chapter', keys: ['Ctrl', 'F'] },
      { label: 'Find & Replace', keys: ['Ctrl', 'H'] },
      { label: 'Search or jump anywhere', keys: ['Ctrl', 'K'] },
      { label: 'Toggle Focus Mode', keys: ['Ctrl', 'Shift', 'F'] },
      { label: 'Exit Focus Mode', keys: ['Esc'] },
      { label: 'Save chapter', keys: ['Ctrl', 'S'] },
      { label: 'Keyboard shortcuts', keys: ['Ctrl', '/'] },
    ],
  },
]

export default function EditorShortcutsModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean
  onClose: () => void
}) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Editor Keyboard Shortcuts" size="lg">
      <div className="grid gap-5 sm:grid-cols-2">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title} className="space-y-2.5 last:sm:col-span-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-surface-400">
              {group.title}
            </h3>
            <ul className="space-y-1.5 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950/60 p-3">
              {group.items.map((item) => (
                <li key={item.label} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-surface-200">{item.label}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {item.keys.map((key, idx) =>
                      key === '→' ? (
                        <span key={`${item.label}-${idx}`} className="text-[11px] text-surface-500">
                          →
                        </span>
                      ) : (
                        <kbd
                          key={`${item.label}-${idx}`}
                          className="rounded border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] px-1.5 py-0.5 font-mono text-[10px] font-medium text-surface-200 shadow-sm"
                        >
                          {key}
                        </kbd>
                      )
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-4 text-[11px] text-surface-400">
        Smart Typography auto-replacements can be toggled anytime from the <strong className="text-surface-200">Aa</strong> menu in the toolbar.
      </p>
    </Modal>
  )
}
