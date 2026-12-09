import { CheckCircle, Info, AlertTriangle, AlertCircle, X } from 'lucide-react'
import { useToastStore } from '../../stores/toastStore'
import { cn } from '../../utils'
import type { ToastType } from '../../types'

const icons: Record<ToastType, typeof CheckCircle> = {
  success: CheckCircle,
  info: Info,
  warning: AlertTriangle,
  error: AlertCircle,
}

const colors: Record<ToastType, string> = {
  success: 'text-success-400 bg-success-400/10 border-success-400/20',
  info: 'text-accent-400 bg-accent-500/10 border-accent-500/20',
  warning: 'text-warning-400 bg-warning-400/10 border-warning-400/20',
  error: 'text-danger-400 bg-danger-400/10 border-danger-400/20',
}

export default function ToastContainer() {
  const { toasts, removeToast } = useToastStore()

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-5 right-5 z-[140] flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon = icons[toast.type]
        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={cn(
              'toast-enter flex items-center gap-3 px-4 py-3 rounded-lg border shadow-xl pointer-events-auto max-w-sm',
              'bg-surface-850/95 backdrop-blur-sm',
              colors[toast.type]
            )}
          >
            <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            <p className="text-sm text-surface-200 flex-1">{toast.message}</p>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  const action = toast.action
                  removeToast(toast.id)
                  if (action) void action.onClick()
                }}
                className="shrink-0 rounded-md border border-current/30 bg-current/10 px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-current/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--brand-green))]"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => removeToast(toast.id)}
              className="text-surface-500 hover:text-surface-300 transition-colors flex-shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--brand-green))] rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
