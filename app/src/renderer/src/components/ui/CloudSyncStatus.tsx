import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Archive, Check, Cloud, CloudOff, HardDrive, RefreshCw } from 'lucide-react'
import { authService } from '../../services/authService'
import { flushEditorSaves } from '../../hooks/useEditorSave'
import { syncNow, syncService } from '../../services/syncService'
import { loadCloudSyncHistory, refreshPendingSync, useCloudSyncStore } from '../../stores/cloudSyncStore'
import { useUserStore } from '../../stores/userStore'
import { cn } from '../../utils'

const formatTime = (time: number | null) => time
  ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(time)
  : 'None recorded'

export default function CloudSyncStatus({ online }: { online: boolean }) {
  const navigate = useNavigate()
  const userId = useUserStore(state => state.user?.id)
  const isGuest = useUserStore(state => state.isGuest)
  const { pending, syncing, failed, lastError, countUnavailable, lastSync, lastBackup } = useCloudSyncStore()
  const [open, setOpen] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const lastBackupLookup = useRef(0)
  const detailsId = useId()
  const available = Boolean(userId && !isGuest && !window.api.isMock)

  useEffect(() => {
    loadCloudSyncHistory(userId)
    lastBackupLookup.current = 0
    if (!available) return
    const refresh = () => { void refreshPendingSync() }
    refresh()
    const timer = window.setInterval(refresh, 10_000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [userId, available])

  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target) &&
        !popoverRef.current?.contains(event.target)
      ) {
        setOpen(false)
      }
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      if (
        container.current?.contains(document.activeElement) ||
        popoverRef.current?.contains(document.activeElement)
      ) {
        trigger.current?.focus()
      }
    }
    window.addEventListener('pointerdown', dismiss)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('pointerdown', dismiss)
      window.removeEventListener('keydown', escape)
    }
  }, [open])

  async function connectCloudAccount() {
    if (!await flushEditorSaves()) return
    authService.exitGuestMode()
    useUserStore.getState().setUser(null)
    useUserStore.getState().setLocalUser(null)
    useUserStore.getState().setSettings(null)
    setOpen(false)
    navigate('/login')
  }

  if (isGuest) {
    return (
      <div ref={container} className="titlebar-no-drag relative mr-1 shrink-0">
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          aria-controls={open ? detailsId : undefined}
          onClick={() => setOpen(!open)}
          title="Local-Only Mode — no cloud account connected"
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-surface-400 hover:bg-surface-800 hover:text-surface-200"
        >
          <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
          <span role="status">Local only</span>
        </button>

        {open && typeof document !== 'undefined' && createPortal(
          <section
            ref={popoverRef}
            id={detailsId}
            aria-label="Local storage details"
            className="fixed right-3 top-11 z-[120] w-80 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3.5 text-sm text-surface-100 shadow-2xl"
          >
            <h2 className="font-semibold">Local-Only Workspace</h2>
            <p className="mt-2 text-xs leading-relaxed text-surface-300">
              All manuscripts, worldbuilding records, maps, and images stay privately on this device. Nothing is sent to a cloud server.
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-surface-400">
              Export a complete portable <strong>.wyt</strong> backup (database, painted maps, map images, and custom themes; API keys excluded) anytime in <strong>Settings → Local Backups</strong>.
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[hsl(var(--studio-edge))] pt-3">
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  navigate('/settings', { state: { category: 'backups' } })
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[hsl(var(--studio-edge))] bg-surface-900/60 px-2.5 py-1.5 text-xs font-semibold text-surface-100 hover:bg-surface-850"
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                Local Backups
              </button>
              <button
                type="button"
                onClick={() => void connectCloudAccount()}
                className="rounded-md bg-[hsl(var(--brand-green))] px-2.5 py-1.5 text-xs font-medium text-white hover:brightness-110"
              >
                Connect Cloud
              </button>
            </div>
          </section>,
          document.body
        )}
      </div>
    )
  }

  if (!available) return null

  const working = syncing || retrying
  const label = working ? 'Syncing…'
    : failed && online ? 'Retry sync'
    : pending !== null && pending > 0 ? 'Sync pending'
    : countUnavailable ? 'Sync unavailable'
    : pending === null ? 'Checking sync…'
    : lastSync ? 'Synced' : 'Up to date'
  const Icon = working ? RefreshCw : !online || failed ? CloudOff : pending === 0 ? Check : Cloud

  function toggleDetails() {
    setOpen(!open)
    if (open) return
    void refreshPendingSync()
    if (!online || Date.now() - lastBackupLookup.current < 60_000) return
    lastBackupLookup.current = Date.now()
    void syncService.getCloudBackupInfo().then(info => {
      const time = info?.updatedAt?.getTime()
      if (time && useUserStore.getState().user?.id === userId) {
        useCloudSyncStore.setState(state => ({ lastBackup: Math.max(state.lastBackup ?? 0, time) }))
      }
    }).catch(() => { /* Keep the last recorded backup time. */ })
  }

  async function retry() {
    setRetrying(true)
    try {
      await syncNow()
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div ref={container} className="titlebar-no-drag relative mr-1 shrink-0">
      <button ref={trigger} type="button" aria-expanded={open} aria-controls={open ? detailsId : undefined}
        onClick={toggleDetails} title="Cloud sync details"
        className={cn(
          'flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors',
          failed || pending
            ? 'border border-warning-500/35 bg-warning-500/15 text-warning-600 dark:text-warning-300 hover:bg-warning-500/25'
            : 'text-surface-400 hover:bg-surface-800 hover:text-surface-200',
        )}>
        <Icon className={cn('h-3.5 w-3.5', working && 'animate-spin')} aria-hidden="true" />
        <span role="status">{label}</span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <section ref={popoverRef} id={detailsId} aria-label="Cloud sync details"
          className="fixed right-3 top-11 z-[120] w-80 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3.5 text-sm text-surface-100 shadow-2xl">
          <h2 className="font-semibold">Cloud sync</h2>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between gap-3"><dt className="text-surface-400">Queued changes</dt><dd>{pending ?? 'Unavailable'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-surface-400">Last sync on this device</dt><dd className="text-right">{formatTime(lastSync)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-surface-400">Last backup</dt><dd className="text-right">{formatTime(lastBackup)}</dd></div>
          </dl>
          <div className="mt-3 rounded-md border border-[hsl(var(--studio-edge))] bg-surface-900/50 p-2.5 text-[11px] leading-relaxed text-surface-300">
            <p className="font-medium text-surface-100">Sync coverage</p>
            <p className="mt-1"><span className="font-medium text-surface-200">Synced to cloud:</span> Manuscripts, worldbuilding records, and non-secret preferences (relationships &amp; timelines are included in full DB snapshots).</p>
            <p className="mt-1"><span className="font-medium text-surface-200">Local only (this device):</span> Painted map layers &amp; images, AI Chat history, and AI API keys (never uploaded).</p>
          </div>
          {online && failed && lastError && (
            <div className="mt-3 rounded-md border border-warning-500/35 bg-warning-500/10 p-2.5 text-[11px] leading-relaxed text-warning-700 dark:text-warning-300">
              <p className="font-semibold">Last sync error</p>
              <p className="mt-0.5 break-words">{lastError}</p>
            </div>
          )}
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[hsl(var(--studio-edge))] pt-3">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                navigate('/settings', { state: { category: 'backups' } })
              }}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-surface-300 hover:text-surface-100 hover:underline"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              Local Backups (.wyt)
            </button>
            <button type="button" disabled={!online || working} onClick={() => void retry()}
              className="shrink-0 rounded-md border border-[hsl(var(--studio-edge))] bg-surface-900/60 px-2.5 py-1.5 text-xs font-semibold text-surface-100 hover:bg-surface-850 disabled:opacity-50">
              {working ? 'Syncing…' : failed ? 'Retry sync' : 'Sync now'}
            </button>
          </div>
          {(!online || failed) && (
            <p className="mt-1.5 text-[11px] text-surface-400">
              {!online ? 'Sync resumes when you reconnect.' : 'Changes stay queued until sync succeeds.'}
            </p>
          )}
        </section>,
        document.body
      )}
    </div>
  )
}
