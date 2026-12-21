import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { X, Circle } from 'lucide-react'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { cn } from '../../utils'
import { StoryEntityIcon } from '../ui/StoryIcons'
import type { TabType } from '../../types'

const TypeIcon = ({ type, className }: { type: TabType; className?: string }) => (
  <StoryEntityIcon kind={type} colored className={className} />
)

export default function EditorTabs() {
  const tabs = useWorkspaceStore(s => s.tabs)
  const activeTabId = useWorkspaceStore(s => s.activeTabId)
  const closeTab = useWorkspaceStore(s => s.closeTab)
  const openTab = useWorkspaceStore(s => s.openTab)
  const currentBook = useWorkspaceStore(s => s.currentBook)
  const navigate = useNavigate()
  const stripRef = useRef<HTMLDivElement>(null)
  const activeTabRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const strip = stripRef.current
    const tab = activeTabRef.current
    if (!strip || !tab) return
    const viewport = strip.getBoundingClientRect()
    const bounds = tab.getBoundingClientRect()
    if (bounds.left < viewport.left) strip.scrollLeft += bounds.left - viewport.left
    else if (bounds.right > viewport.right) strip.scrollLeft += bounds.right - viewport.right
  }, [activeTabId, tabs.length])

  // Convert vertical mouse-wheel scrolling over the tab bar into smooth horizontal scrolling
  useEffect(() => {
    const strip = stripRef.current
    if (!strip) return
    const handleWheel = (event: WheelEvent) => {
      if (strip.scrollWidth <= strip.clientWidth) return
      // Let native trackpad horizontal swipes work directly when deltaX dominates
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      if (event.deltaY === 0) return

      event.preventDefault()
      const multiplier =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientWidth : 1
      strip.scrollLeft += event.deltaY * multiplier
    }
    strip.addEventListener('wheel', handleWheel, { passive: false })
    return () => strip.removeEventListener('wheel', handleWheel)
  }, [tabs.length])

  if (tabs.length === 0) return null

  const handleTabClick = (tab: typeof tabs[number]) => {
    openTab(tab.id, tab.type, tab.title)
    if (currentBook?.id) navigate(`/book/${currentBook.id}`)
  }

  const handleClose = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation()
    closeTab(tabId)
    if (currentBook?.id) navigate(`/book/${currentBook.id}`)
  }

  return (
    <div ref={stripRef} role="group" className="studio-tab-strip flex min-w-0 shrink-0 items-center gap-1 overflow-x-auto px-2 py-1" aria-label="Open workspace tabs">
      {tabs.map(tab => {
        const active = tab.id === activeTabId
        return (
          <div
            key={tab.id}
            id={`tab-${tab.id}`}
            ref={active ? activeTabRef : undefined}
            data-active={active}
            className="studio-tab group flex h-8 min-w-[7.5rem] max-w-[15rem] flex-1 items-center rounded-lg border border-transparent text-surface-400 transition-colors"
          >
            <button type="button" onClick={() => handleTabClick(tab)} title={tab.title}
              aria-current={active ? 'page' : undefined}
              className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-lg pl-2.5 text-left text-xs focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-current">
              <span className={cn('relative flex shrink-0 items-center', active ? 'opacity-100' : 'opacity-85')}>
                <TypeIcon type={tab.type} className="h-3.5 w-3.5" />
                {tab.isDirty && <Circle aria-label="Unsaved changes" className="absolute -right-1 -top-0.5 h-1.5 w-1.5 fill-amber-600 text-amber-600" />}
              </span>
              <span className="truncate pr-1">{tab.title}</span>
            </button>
            <button type="button" onClick={event => handleClose(event, tab.id)} aria-label={`Close ${tab.title}`}
              className={cn('mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-surface-400 hover:bg-surface-800 hover:text-surface-100 focus-visible:opacity-100',
                !active && 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100')}>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
