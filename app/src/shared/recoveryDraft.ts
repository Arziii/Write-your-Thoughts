export const RECOVERY_DRAFT_PREFIX = 'wyt_recovery_draft_'

export interface RecoveryDraftStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface RecoveryDraftContext {
  userId?: string | null
  bookId?: string | null
}

export interface StoredRecoveryDraft<T = Record<string, unknown>> {
  draft: T
  savedAt: number
  userId?: string
  bookId?: string
}

export interface RecoverableChapterDraft {
  content: string
  wordCount: number
  savedAt: number
}

export function writeRecoveryDraftRecord(
  storage: RecoveryDraftStorage,
  id: string,
  draft: Record<string, unknown>,
  context?: RecoveryDraftContext,
  now = Date.now()
): void {
  try {
    const record: StoredRecoveryDraft = {
      draft,
      savedAt: now,
      ...(context?.userId ? { userId: context.userId } : {}),
      ...(context?.bookId ? { bookId: context.bookId } : {}),
    }
    storage.setItem(`${RECOVERY_DRAFT_PREFIX}${id}`, JSON.stringify(record))
  } catch {
    // Ignore quota or storage errors
  }
}

export function readRecoveryDraftRecord<T = Record<string, unknown>>(
  storage: RecoveryDraftStorage,
  id: string
): StoredRecoveryDraft<T> | null {
  try {
    const raw = storage.getItem(`${RECOVERY_DRAFT_PREFIX}${id}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && parsed.draft && typeof parsed.savedAt === 'number') {
      return parsed as StoredRecoveryDraft<T>
    }
  } catch {
    // Ignore malformed or unavailable storage entries
  }
  return null
}

export function clearRecoveryDraftRecord(storage: RecoveryDraftStorage, id: string): void {
  try {
    storage.removeItem(`${RECOVERY_DRAFT_PREFIX}${id}`)
  } catch {
    // Ignore storage errors
  }
}

function parseTimestampMs(raw?: string | number | null): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw !== 'string' || !raw.trim()) return null
  // SQLite datetime('now') produces 'YYYY-MM-DD HH:MM:SS' in UTC without a trailing 'Z'
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(raw.trim())
    ? `${raw.trim().replace(' ', 'T')}Z`
    : raw.trim()
  const ms = Date.parse(normalized)
  return Number.isFinite(ms) ? ms : null
}

/**
 * Inspects stored crash-recovery drafts for a chapter and returns a recoverable draft
 * only if it belongs to the same account/book, differs from persisted content, and is newer than DB updated_at.
 * Stale or identical drafts for the active account/book are cleaned up automatically.
 */
export function findRecoverableChapterDraft(
  storage: RecoveryDraftStorage,
  chapterId: string,
  savedContent: string,
  savedUpdatedAt?: string | number | null,
  context?: RecoveryDraftContext
): RecoverableChapterDraft | null {
  const stored = readRecoveryDraftRecord<{ content?: unknown; wordCount?: unknown }>(storage, chapterId)
  if (!stored) return null

  if (stored.userId && context?.userId && stored.userId !== context.userId) {
    return null
  }
  if (stored.bookId && context?.bookId && stored.bookId !== context.bookId) {
    return null
  }

  const draftContent = typeof stored.draft?.content === 'string' ? stored.draft.content : null
  if (draftContent === null || draftContent === savedContent) {
    clearRecoveryDraftRecord(storage, chapterId)
    return null
  }

  const persistedMs = parseTimestampMs(savedUpdatedAt)
  if (persistedMs !== null && stored.savedAt <= persistedMs) {
    clearRecoveryDraftRecord(storage, chapterId)
    return null
  }

  const wordCount = typeof stored.draft?.wordCount === 'number' && Number.isFinite(stored.draft.wordCount)
    ? stored.draft.wordCount
    : 0

  return {
    content: draftContent,
    wordCount,
    savedAt: stored.savedAt,
  }
}
