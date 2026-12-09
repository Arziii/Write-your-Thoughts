import { useEffect, useRef, useState } from 'react'
import { useToastStore } from '../stores/toastStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useUserStore } from '../stores/userStore'
import { isLocalGuestUser } from '../../../shared/localMode'
import { scheduleCloudSync, syncNow } from '../services/syncService'
import { refreshPendingSync } from '../stores/cloudSyncStore'
import {
  clearRecoveryDraftRecord,
  findRecoverableChapterDraft as findRecoverableDraftFromStorage,
  readRecoveryDraftRecord,
  writeRecoveryDraftRecord,
  type RecoverableChapterDraft,
  type RecoveryDraftContext,
  type StoredRecoveryDraft,
} from '../../../shared/recoveryDraft'

export type { RecoverableChapterDraft, RecoveryDraftContext, StoredRecoveryDraft }

export function readRecoveryDraft<T = Record<string, unknown>>(id: string): StoredRecoveryDraft<T> | null {
  return readRecoveryDraftRecord<T>(localStorage, id)
}

export function clearRecoveryDraft(id: string): void {
  clearRecoveryDraftRecord(localStorage, id)
}

export function findRecoverableChapterDraft(
  chapterId: string,
  savedContent: string,
  savedUpdatedAt?: string | number | null,
  context?: RecoveryDraftContext
): RecoverableChapterDraft | null {
  return findRecoverableDraftFromStorage(localStorage, chapterId, savedContent, savedUpdatedAt, context)
}

function writeRecoveryDraft(id: string, draft: Record<string, unknown>, context?: RecoveryDraftContext): void {
  writeRecoveryDraftRecord(localStorage, id, draft, context)
}

type Status = 'saved' | 'saving' | 'unsaved'
interface SaveMessages {
  local?: string
  synced: string
  pending: string
}
type Write = { persist: () => Promise<void>; status: (status: Status) => void }
interface Job {
  pending?: Write
  active?: Promise<boolean>
  idle?: ReturnType<typeof setTimeout>
  deadline?: ReturnType<typeof setTimeout>
  journal?: ReturnType<typeof setTimeout>
  journalDeadline?: ReturnType<typeof setTimeout>
  latestDraft?: Record<string, unknown>
  latestContext?: RecoveryDraftContext
}

const jobs = new Map<string, Job>()

function flush(id: string, drain = false): Promise<boolean> {
  const job = jobs.get(id)
  if (!job) return Promise.resolve(true)
  if (job.active) return job.active.then(ok => drain && ok ? flush(id, true) : ok)
  if (!job.pending) return Promise.resolve(true)

  clearTimeout(job.idle)
  clearTimeout(job.deadline)
  clearTimeout(job.journal)
  clearTimeout(job.journalDeadline)
  job.deadline = undefined
  job.journal = undefined
  job.journalDeadline = undefined
  const write = job.pending
  job.pending = undefined
  write.status('saving')

  job.active = Promise.resolve().then(write.persist).then(() => {
    scheduleCloudSync()
    void refreshPendingSync()
    if (!job.pending) {
      write.status('saved')
      useWorkspaceStore.getState().clearDraft(id)
      clearRecoveryDraft(id)
      jobs.delete(id)
    }
    return true
  }).catch(() => {
    if (!job.pending) {
      job.pending = write
      write.status('unsaved')
    }
    useToastStore.getState().addToast('Could not save locally. Press Ctrl+S to retry.', 'error')
    return false
  }).finally(() => { job.active = undefined })

  return job.active.then(ok => drain && ok ? flush(id, true) : ok)
}

export async function flushEditorSaves(): Promise<boolean> {
  const results = await Promise.all([...jobs.keys()].map(id => flush(id, true)))
  return results.every(Boolean)
}

export function discardEditorSaves(ids: Iterable<string>): void {
  const store = useWorkspaceStore.getState()
  for (const id of ids) {
    const job = jobs.get(id)
    if (job) {
      clearTimeout(job.idle)
      clearTimeout(job.deadline)
      clearTimeout(job.journal)
      clearTimeout(job.journalDeadline)
      job.pending = undefined
      jobs.delete(id)
    }
    clearRecoveryDraft(id)
    store.clearDraft(id)
  }
}

export function useEditorSave<T extends Record<string, unknown>>(
  id: string,
  persist: (draft: T) => Promise<void>,
  messages: SaveMessages = { synced: 'Saved and synced.', pending: 'Saved locally. Cloud sync is pending.' },
  context?: RecoveryDraftContext,
) {
  const [status, setStatus] = useState<Status>(() => jobs.has(id) ? 'unsaved' : 'saved')
  const hasDraft = useWorkspaceStore(state => Boolean(state.drafts[id]))
  const currentPersist = useRef(persist)
  currentPersist.current = persist
  const currentContext = useRef(context)
  currentContext.current = context

  function updateStatus(value: Status) {
    setStatus(value)
    useWorkspaceStore.getState().markTabDirty(id, value !== 'saved')
  }

  function commitJournal(job: Job) {
    clearTimeout(job.journal)
    clearTimeout(job.journalDeadline)
    job.journal = undefined
    job.journalDeadline = undefined
    if (job.latestDraft) {
      writeRecoveryDraft(id, job.latestDraft, job.latestContext)
    }
  }

  function stage(draft: T) {
    const job = jobs.get(id) ?? {}
    jobs.set(id, job)
    job.latestDraft = draft
    job.latestContext = currentContext.current
    useWorkspaceStore.getState().setDraft(id, draft)
    updateStatus('unsaved')
    job.pending = { persist: () => currentPersist.current(draft), status: updateStatus }
    clearTimeout(job.idle)
    clearTimeout(job.journal)
    // Debounce 2.5s after pause, with a 5s max-wait cap during continuous typing
    job.journal = setTimeout(() => { commitJournal(job) }, 2_500)
    job.journalDeadline ??= setTimeout(() => { commitJournal(job) }, 5_000)
    job.idle = setTimeout(() => { void flush(id, true) }, 10_000)
    job.deadline ??= setTimeout(() => { void flush(id, true) }, 30_000)
  }

  async function save() {
    if (!await flush(id, true)) return
    const user = useUserStore.getState().user
    if (!user || isLocalGuestUser(user) || window.api.isMock) {
      useToastStore.getState().addToast(messages.local ?? 'Saved locally.', 'success')
      return
    }
    const result = await syncNow()
    // A completed sync must not acknowledge newer edits or a different account.
    if (jobs.has(id) || useUserStore.getState().user?.id !== user.id) return
    useToastStore.getState().addToast(
      result.success ? messages.synced : messages.pending,
      result.success ? 'success' : 'info',
    )
  }

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's' || event.shiftKey || event.altKey) return
      event.preventDefault()
      if (!event.repeat) void save()
    }
    window.addEventListener('keydown', keydown)
    return () => {
      window.removeEventListener('keydown', keydown)
      void flush(id, true)
    }
  }, [id, messages.local, messages.synced, messages.pending])

  return { stage, save, status: hasDraft ? status : 'saved', flushLocal: () => flush(id, true) }
}
