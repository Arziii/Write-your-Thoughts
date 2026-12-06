import { cn } from '../../utils'

export interface ThemeFrameOverlayProps {
  variant?: 'viewport' | 'card' | 'modal'
  className?: string
}

export function ThemeFrameOverlay({ variant = 'viewport', className }: ThemeFrameOverlayProps) {
  return (
    <span
      aria-hidden="true"
      data-theme-frame={variant}
      className={cn('theme-frame-overlay', className)}
    >
      <span className="theme-frame-top" />
      <span className="theme-frame-bottom" />
    </span>
  )
}

export function ThemeMiniFlourish({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('theme-mini-flourish', className)} />
}
