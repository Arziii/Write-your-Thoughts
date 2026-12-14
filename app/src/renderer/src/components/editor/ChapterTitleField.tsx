import { useCallback, useLayoutEffect, useRef } from 'react'

export function normalizeChapterTitleInput(value: string): string {
  return value.replace(/[\r\n]+/g, ' ')
}

export default function ChapterTitleField({ value, onChange, onCommit, onCancel, onEnter }: {
  value: string
  onChange: (value: string) => void
  onCommit: (value: string) => void
  onCancel: () => void
  onEnter: () => void
}) {
  const field = useRef<HTMLTextAreaElement>(null)
  const cancelBlur = useRef(false)
  const resize = useCallback(() => {
    const node = field.current
    if (!node) return
    node.style.height = '0px'
    node.style.height = `${node.scrollHeight}px`
  }, [])

  useLayoutEffect(resize, [resize, value])
  useLayoutEffect(() => {
    const node = field.current
    if (!node) return
    let width = -1
    const observer = new ResizeObserver(entries => {
      const nextWidth = entries[0]?.contentRect.width
      if (nextWidth !== undefined && nextWidth !== width) { width = nextWidth; resize() }
    })
    observer.observe(node)
    const themeObserver = new MutationObserver(resize)
    themeObserver.observe(document.documentElement, { attributes: true })
    document.fonts?.addEventListener('loadingdone', resize)
    window.addEventListener('resize', resize)
    return () => {
      observer.disconnect()
      themeObserver.disconnect()
      document.fonts?.removeEventListener('loadingdone', resize)
      window.removeEventListener('resize', resize)
    }
  }, [resize])

  return <textarea
    ref={field}
    id="editor-chapter-title"
    rows={1}
    wrap="soft"
    value={value}
    onChange={event => onChange(normalizeChapterTitleInput(event.target.value))}
    onBlur={event => {
      if (cancelBlur.current) { cancelBlur.current = false; return }
      onCommit(event.currentTarget.value)
    }}
    onKeyDown={event => {
      if (event.nativeEvent.isComposing) return
      if (event.key === 'Enter') {
        event.preventDefault()
        event.currentTarget.blur()
        onEnter()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        cancelBlur.current = true
        onCancel()
        event.currentTarget.blur()
      }
    }}
    placeholder="Untitled Chapter"
    aria-label="Chapter title"
    title="Edit chapter title. Enter saves; Escape cancels."
    style={{ fontFamily: 'var(--theme-font-heading)', overflowWrap: 'anywhere' }}
    className="block w-full min-w-0 resize-none overflow-hidden whitespace-pre-wrap bg-transparent p-0 text-2xl font-bold leading-tight text-surface-50 placeholder-surface-500 outline-none focus-visible:rounded focus-visible:ring-1 focus-visible:ring-[hsl(var(--brand-green))] md:text-3xl"
  />
}
