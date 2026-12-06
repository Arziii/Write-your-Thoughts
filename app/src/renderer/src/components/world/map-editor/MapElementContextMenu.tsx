import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Layers,
  Move,
  Plus,
  RotateCw,
  Trash2,
  Waypoints,
} from 'lucide-react'
import { cn } from '../../../utils'

export type ContextMenuFeature = {
  id: string
  tool: string
  name: string
  hidden?: boolean
  stampId?: string
  stampOrder?: 'auto' | 'front' | 'back'
  flipX?: boolean
  brush?: unknown
}

export default function MapElementContextMenu({
  x,
  y,
  feature,
  onClose,
  onDelete,
  onDuplicate,
  onFlip,
  onRotate90,
  onReorder,
  onToggleHide,
  onEditPoints,
  onContinuePath,
  onMove,
}: {
  x: number
  y: number
  feature: ContextMenuFeature
  onClose: () => void
  onDelete: () => void
  onDuplicate?: () => void
  onFlip?: () => void
  onRotate90?: () => void
  onReorder?: (order: 'auto' | 'front' | 'back') => void
  onToggleHide: () => void
  onEditPoints?: () => void
  onContinuePath?: () => void
  onMove?: () => void
}) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ left: x, top: y })

  useLayoutEffect(() => {
    const element = menuRef.current
    if (!element) {
      setPosition({ left: x, top: y })
      return
    }
    const rect = element.getBoundingClientRect()
    const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8))
    const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8))
    setPosition({ left, top })
  }, [x, y, feature.id])

  useEffect(() => {
    function handlePointerDown(event: globalThis.PointerEvent) {
      if (menuRef.current && event.target instanceof Node && !menuRef.current.contains(event.target)) {
        onClose()
      }
    }
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }
    }
    function handleDismiss() {
      onClose()
    }
    window.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('blur', handleDismiss)
    window.addEventListener('resize', handleDismiss)
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('blur', handleDismiss)
      window.removeEventListener('resize', handleDismiss)
    }
  }, [onClose])

  const isStamp = feature.tool === 'Stamp' && Boolean(feature.stampId)
  const isPath = feature.tool === 'Route' || feature.tool === 'River' || feature.tool === 'Border'
  const isMovable = !feature.brush && !isStamp && !isPath
  const kindLabel = isStamp ? 'Stamp' : feature.brush ? 'Terrain' : feature.tool
  const title = feature.name || feature.tool
  const order = feature.stampOrder ?? 'auto'
  const itemClass =
    'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-surface-100 transition-colors hover:bg-surface-850'

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Actions for ${title}`}
      onContextMenu={event => event.preventDefault()}
      onPointerDown={event => event.stopPropagation()}
      style={{ left: position.left, top: position.top }}
      className="fixed z-50 w-52 rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1.5 shadow-xl ring-1 ring-black/10"
    >
      <div className="mb-1 flex items-center justify-between gap-2 border-b border-[hsl(var(--studio-edge))] px-2 py-1">
        <span className="min-w-0 truncate text-xs font-medium text-surface-100">{title}</span>
        <span className="shrink-0 text-[10px] uppercase tracking-wide text-surface-400">{kindLabel}</span>
      </div>

      {isStamp && (
        <>
          {onDuplicate && (
            <button type="button" role="menuitem" className={itemClass} onClick={() => { onDuplicate(); onClose() }}>
              <Copy className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
              <span>Duplicate</span>
            </button>
          )}
          {onFlip && (
            <button type="button" role="menuitem" className={itemClass} onClick={() => { onFlip(); onClose() }}>
              <FlipHorizontal2 className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
              <span className="flex-1">Flip horizontally</span>
              {feature.flipX && <Check className="h-3.5 w-3.5 text-[hsl(var(--brand-green))]" aria-hidden="true" />}
            </button>
          )}
          {onRotate90 && (
            <button type="button" role="menuitem" className={itemClass} onClick={() => { onRotate90(); onClose() }}>
              <RotateCw className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
              <span>Rotate +90°</span>
            </button>
          )}
          {onReorder && (
            <>
              {order !== 'front' && (
                <button type="button" role="menuitem" className={itemClass} onClick={() => { onReorder('front'); onClose() }}>
                  <ArrowUpToLine className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
                  <span>Bring to front</span>
                </button>
              )}
              {order !== 'back' && (
                <button type="button" role="menuitem" className={itemClass} onClick={() => { onReorder('back'); onClose() }}>
                  <ArrowDownToLine className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
                  <span>Send to back</span>
                </button>
              )}
              {(order === 'front' || order === 'back') && (
                <button type="button" role="menuitem" className={itemClass} onClick={() => { onReorder('auto'); onClose() }}>
                  <Layers className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
                  <span>Auto depth</span>
                </button>
              )}
            </>
          )}
        </>
      )}

      {isPath && (
        <>
          {onEditPoints && (
            <button type="button" role="menuitem" className={itemClass} onClick={() => { onEditPoints(); onClose() }}>
              <Waypoints className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
              <span>Edit points</span>
            </button>
          )}
          {onContinuePath && (
            <button type="button" role="menuitem" className={itemClass} onClick={() => { onContinuePath(); onClose() }}>
              <Plus className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
              <span>Continue path</span>
            </button>
          )}
        </>
      )}

      {isMovable && onMove && (
        <button type="button" role="menuitem" className={itemClass} onClick={() => { onMove(); onClose() }}>
          <Move className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
          <span>Move</span>
        </button>
      )}

      <button type="button" role="menuitem" className={itemClass} onClick={() => { onToggleHide(); onClose() }}>
        {feature.hidden
          ? <Eye className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />
          : <EyeOff className="h-3.5 w-3.5 shrink-0 text-surface-400" aria-hidden="true" />}
        <span>{feature.hidden ? 'Show' : 'Hide'}</span>
      </button>

      <div className="my-1 border-t border-[hsl(var(--studio-edge))]" />

      <button
        type="button"
        role="menuitem"
        className={cn(itemClass, 'font-medium text-danger-500 hover:bg-danger-500/10 hover:text-danger-500')}
        onClick={() => { onDelete(); onClose() }}
      >
        <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Delete</span>
      </button>
    </div>
  )
}
