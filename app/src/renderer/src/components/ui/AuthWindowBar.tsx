import { useEffect, useState } from 'react'
import { Minus, Square, X } from 'lucide-react'
import { Outlet } from 'react-router-dom'

function RestoreWindowIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      className={className}
      aria-hidden="true"
    >
      <rect x="1.5" y="3.5" width="7" height="7" rx="1" />
      <path d="M3.5 3.5V2.5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H8.5" />
    </svg>
  )
}

export function AuthWindowBar() {
  const [isMaximized, setIsMaximized] = useState(false)

  useEffect(() => {
    const offMax = window.api.window.onMaximized?.(() => setIsMaximized(true))
    const offUnmax = window.api.window.onUnmaximized?.(() => setIsMaximized(false))
    return () => {
      offMax?.()
      offUnmax?.()
    }
  }, [])

  return (
    <div
      data-testid="auth-window-bar"
      className="titlebar-drag fixed top-0 left-0 right-0 z-50 flex h-9 items-center justify-end select-none"
    >
      <div className="titlebar-no-drag flex h-full items-center">
        <button
          id="auth-titlebar-minimize"
          type="button"
          onClick={() => window.api.window.minimize()}
          className="flex h-full w-11 items-center justify-center text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          title="Minimize"
          aria-label="Minimize window"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          id="auth-titlebar-maximize"
          type="button"
          onClick={() => window.api.window.maximize()}
          className="flex h-full w-11 items-center justify-center text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          title={isMaximized ? 'Restore' : 'Maximize'}
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
        >
          {isMaximized ? <RestoreWindowIcon className="h-3.5 w-3.5" /> : <Square className="h-3 w-3" />}
        </button>
        <button
          id="auth-titlebar-close"
          type="button"
          onClick={() => window.api.window.close()}
          className="flex h-full w-11 items-center justify-center text-white/80 transition-colors hover:bg-danger-500 hover:text-white"
          title="Close"
          aria-label="Close window"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

export default function AuthLayout() {
  return (
    <div className="relative h-full w-full overflow-hidden">
      <AuthWindowBar />
      <Outlet />
    </div>
  )
}
