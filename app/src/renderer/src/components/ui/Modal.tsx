import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../utils'
import { ThemeFrameOverlay } from './ThemeFrameOverlay'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  closeDisabled?: boolean
  title: string
  children: React.ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | 'full'
  className?: string
}

export default function Modal({ isOpen, onClose, closeDisabled = false, title, children, size = 'md', className }: ModalProps) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const closeDisabledRef = useRef(closeDisabled)
  closeDisabledRef.current = closeDisabled

  // Save triggering focus, move focus into modal, trap Tab, and restore focus ONLY when isOpen transitions
  useEffect(() => {
    if (!isOpen) return
    previousFocusRef.current = document.activeElement as HTMLElement | null

    const focusFirst = () => {
      const root = dialogRef.current
      if (!root) return
      if (root.contains(document.activeElement)) return
      const focusables = root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      if (focusables.length > 0) {
        focusables[0].focus()
      } else {
        root.focus()
      }
    }
    const raf = requestAnimationFrame(focusFirst)

    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!closeDisabledRef.current) {
          e.stopPropagation()
          onCloseRef.current()
        }
        return
      }
      if (e.key === 'Tab') {
        const root = dialogRef.current
        if (!root) return
        const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
          (el) => el.offsetParent !== null
        )
        if (focusables.length === 0) {
          e.preventDefault()
          root.focus()
          return
        }
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', handler, true)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', handler, true)
      const prev = previousFocusRef.current
      if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
        prev.focus()
      }
    }
  }, [isOpen])

  if (!isOpen) return null

  const sizeClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
    '5xl': 'max-w-5xl',
    full: 'max-w-[95vw] h-[95vh] flex flex-col',
  }

  const modalContent = (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4"
      onClick={(e) => !closeDisabled && e.target === e.currentTarget && onClose()}
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in"
        onClick={() => !closeDisabled && onClose()}
      />

      {/* Modal */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'theme-modal relative z-10 w-full rounded-xl bg-[hsl(var(--studio-paper))] border border-[hsl(var(--studio-edge))] shadow-2xl animate-slide-up outline-none',
          sizeClasses[size],
          className
        )}
      >
        <ThemeFrameOverlay variant="modal" />
        {/* Header */}
        <div className="theme-modal-header flex items-center justify-between px-6 py-4 border-b border-[hsl(var(--studio-edge))] shrink-0">
          <h2
            id={titleId}
            className="text-base font-semibold text-surface-100"
            style={{ fontFamily: 'var(--theme-font-heading)' }}
          >
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close dialog"
            disabled={closeDisabled}
            onClick={onClose}
            className="text-surface-500 hover:text-surface-100 transition-colors rounded-md p-1 hover:bg-surface-850 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--brand-green))]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex-1 min-h-0 flex flex-col">
          {children}
        </div>
      </div>
    </div>
  )

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body)
  }
  return modalContent
}
