import { supabase } from './supabase'
import { useUserStore } from '../stores/userStore'
import { recordCloudSync, refreshPendingSync, useCloudSyncStore } from '../stores/cloudSyncStore'
import { isLocalGuestId, isLocalGuestUser } from '../../../shared/localMode'
import { sanitizeThemesForCloudSync } from '../../../shared/themes'
import { useThemeStore } from '../stores/themeStore'

const SYNC_INTERVAL = 60_000
const BACKUP_INTERVAL = 24 * 60 * 60_000
const BACKUP_IDLE = 5 * 60_000
const SECRET_KEY_RE = /api_?key|secret|token|password/i

function stripSecretFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSecretFields)
  if (!value || typeof value !== 'object') return value
  const cleaned: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_KEY_RE.test(key)) continue
    cleaned[key] = stripSecretFields(entry)
  }
  return cleaned
}

export function scrubSettingsForCloud<T extends import('../types').Settings>(settings: T): T {
  const cleanedAiSettings = settings.ai_settings && typeof settings.ai_settings === 'object'
    ? (stripSecretFields(settings.ai_settings) as T['ai_settings'])
    : {}
  return {
    ...settings,
    ai_api_key: null,
    ai_settings: cleanedAiSettings,
  }
}
let inFlight: Promise<{ success: boolean; error?: string }> | undefined
const settingsSync = new Map<string, Promise<void>>()
const settingsQueueKey = (userId: string) => 'wyt-pending-settings-' + userId
let isApplyingCloudUpdate = false

export function setApplyingCloudUpdate(active: boolean) {
  isApplyingCloudUpdate = active
}

export function scheduleCloudSync(changedAt = Date.now(), userId = useUserStore.getState().user?.id) {
  if (isApplyingCloudUpdate || !userId || isLocalGuestId(userId) || !Number.isFinite(changedAt)) return
  try {
    const key = 'wyt-db-last-change-' + userId
    if (changedAt > (Number(localStorage.getItem(key)) || 0)) localStorage.setItem(key, String(changedAt))
  } catch (error) {
    console.error('[Sync] Could not record backup schedule', error)
  }
}

const PROTECTED_SYNC_COLUMNS = new Set(['id', 'book_id', 'chapter_id', 'owner_id', 'user_id'])

export function extractMissingColumnFromPostgrestError(
  error: { code?: string; message?: string } | null | undefined
): string | null {
  if (!error) return null
  const msg = String(error.message || '')
  const match = msg.match(/Could not find the ['"]([^'"]+)['"] column/i)
  return match?.[1] ?? null
}

export function getSyncEntityPriority(entityType: string): number {
  if (entityType === 'book') return 0
  if (entityType === 'chapter') return 1
  if (entityType === 'workspace_state') return 3
  return 2
}

export function isSyncRowOwnedByGuest(
  entityType: string,
  entityId: string,
  localRow?: Record<string, any> | null,
  parentBookUserId?: string | null
): boolean {
  if (isLocalGuestId(entityId)) return true
  if (localRow && (isLocalGuestId(localRow.user_id) || isLocalGuestId(localRow.owner_id))) return true
  if (entityType !== 'book' && isLocalGuestId(parentBookUserId)) return true
  return false
}

export function formatSyncError(
  cloudTable: string,
  error: { code?: string; message?: string; details?: string } | null | undefined
): string {
  if (!error) return `${cloudTable}: Sync failed`
  const code = String(error.code || '')
  const message = String(error.message || '').trim()
  if (code === 'PGRST205' || code === '42P01' || /could not find the table/i.test(message)) {
    return `Cloud table "${cloudTable}" is not set up in Supabase.`
  }
  if (code === '42501' || /row-level security/i.test(message)) {
    return `Permission denied for ${cloudTable} (check sign-in or Supabase RLS policy).`
  }
  if (code === '23503') {
    return `Missing parent record in cloud for ${cloudTable}.`
  }
  const detail = message || code || 'Unknown error'
  const summary = `${cloudTable}: ${detail}`
  return summary.length > 160 ? `${summary.slice(0, 157)}...` : summary
}

async function upsertCloudRowResilient(
  cloudTable: string,
  initialRow: Record<string, any>
): Promise<{ error: any | null }> {
  const payload = { ...initialRow }
  for (let attempt = 0; attempt < 8; attempt++) {
    const { error } = await supabase.from(cloudTable).upsert(payload)
    if (!error) return { error: null }

    const missingCol = extractMissingColumnFromPostgrestError(error)
    if (missingCol && missingCol in payload && !PROTECTED_SYNC_COLUMNS.has(missingCol)) {
      console.warn(`[Sync] Stripping unsupported cloud column "${missingCol}" for ${cloudTable} and retrying`)
      delete payload[missingCol]
      continue
    }

    if (error.code === '22P02' && 'synced' in payload) {
      console.warn(`[Sync] Stripping local "synced" column for ${cloudTable} after type mismatch and retrying`)
      delete payload.synced
      continue
    }

    return { error }
  }
  return { error: { message: 'Too many schema retries' } }
}

export async function syncNow(immediate = true): Promise<{ success: boolean; error?: string }> {
  if (!navigator.onLine || window.api.isMock || isLocalGuestUser(useUserStore.getState().user)) {
    return { success: false, error: 'Offline' }
  }
  if (inFlight) {
    const running = inFlight
    const result = await running
    return immediate ? syncNow(false) : result
  }
  const userId = useUserStore.getState().user?.id
  inFlight = syncService.processSyncQueue().catch((err: any) => ({ success: false, error: err?.message || 'Sync failed' })).then(async result => {
    if (useUserStore.getState().user?.id !== userId) return result
    useCloudSyncStore.setState({
      failed: !result.success,
      lastError: result.success ? null : (result.error ?? 'Sync failed'),
    })
    await refreshPendingSync()
    return result
  }).finally(() => {
    inFlight = undefined
    useCloudSyncStore.setState({ syncing: false })
  })
  return inFlight
}

export function startCloudSyncScheduler() {
  if (window.api.isMock) return
  let running = false
  async function tick() {
    if (running || !navigator.onLine || isLocalGuestUser(useUserStore.getState().user)) return
    running = true
    try {
      await syncNow(false)
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user) return
      await syncService.flushPendingSettings(session.user.id)
      const key = `wyt-db-last-backup-${session.user.id}`
      const lastBackup = Number(localStorage.getItem(key)) || 0
      const lastChange = Number(localStorage.getItem('wyt-db-last-change-' + session.user.id)) || 0
      const now = Date.now()
      if (lastChange > lastBackup && now - lastChange >= BACKUP_IDLE && now - lastBackup >= BACKUP_INTERVAL &&
          await window.api.database.canAutoBackup(session.user.id)) {
        await syncService.backupDatabaseToCloud()
      }
    } catch (error) {
      console.error('[Sync] Scheduled sync failed', error)
    } finally {
      running = false
    }
  }
  const timer = setInterval(() => { void tick() }, SYNC_INTERVAL)
  const reconnect = () => { void tick() }
  window.addEventListener('online', reconnect)
  return () => {
    clearInterval(timer)
    window.removeEventListener('online', reconnect)
  }
}
// ── Main service ────────────────────────────────────────────────────────────

export const syncService = {

  /**
   * Returns metadata for the user's cloud backup file, including its
   * last-modified timestamp. Returns null if no backup exists yet.
   */
  async getCloudBackupInfo(): Promise<{ updatedAt: Date | null; size: number } | null> {
    const { data: { session } } = await supabase.auth.getSession()
    const userData = { user: session?.user }
    if (!userData.user) return null

    try {
      // List the user's backup directory — file is named write-your-thoughts.db
      const { data, error } = await supabase.storage
        .from('user_backups')
        .list(userData.user.id, { search: 'write-your-thoughts.db' })

      if (error || !data || data.length === 0) return null

      const file = data[0]
      // Supabase storage metadata uses updated_at or last_modified
      const rawDate = (file as any).updated_at || (file as any).last_modified || null
      return {
        updatedAt: rawDate ? new Date(rawDate) : null,
        size: (file.metadata as any)?.size ?? 0,
      }
    } catch {
      return null
    }
  },

  async publishBook(localBookId: string) {
    try {
      const book = await window.api.books.getById(localBookId)
      if (!book) throw new Error('Local book not found')

      const chapters = await window.api.chapters.getByBook(localBookId)
      
      const { data: { session } } = await supabase.auth.getSession()
      const userData = { user: session?.user }
      const userError = !session?.user ? new Error('Not logged in') : null
      if (userError || !userData.user) throw new Error('Must be logged in to publish')

      // 1. Create cloud book
      const { data: cloudBook, error: bookError } = await supabase
        .from('cloud_books')
        .insert({
          owner_id: userData.user.id,
          title: book.title,
          genre: book.genre,
          description: book.description
        })
        .select()
        .single()

      if (bookError) throw bookError

      // 2. Create cloud chapters
      if (chapters.length > 0) {
        const cloudChaptersData = chapters.map((c: any) => ({
          book_id: cloudBook.id,
          title: c.title,
          content: c.content,
          chapter_order: c.chapter_order
        }))

        const { data: cloudChapters, error: chaptersError } = await supabase
          .from('cloud_chapters')
          .insert(cloudChaptersData)
          .select()

        if (chaptersError) throw chaptersError

        // 3. Update local chapters with cloud_id
        for (let i = 0; i < chapters.length; i++) {
          const localChapter = chapters[i]
          const cloudChapter = cloudChapters.find(cc => cc.chapter_order === localChapter.chapter_order)
          if (cloudChapter) {
            await window.api.chapters.update({ ...localChapter, cloud_id: cloudChapter.id, synced: 1 })
          }
        }
      }

      // 4. Update local book with cloud_id
      await window.api.books.update({ ...book, cloud_id: cloudBook.id, synced: 1 })

      return { success: true, cloudId: cloudBook.id }
    } catch (err: any) {
      console.error('Publish error:', err)
      return { success: false, error: err.message }
    }
  },

  async lockChapter(cloudChapterId: string) {
    const { data: { session } } = await supabase.auth.getSession()
    const userData = { user: session?.user }
    if (!userData.user) return false

    const { error } = await supabase
      .from('cloud_chapters')
      .update({ locked_by: userData.user.id, locked_at: new Date().toISOString() })
      .eq('id', cloudChapterId)
      // Only lock if it's not locked by someone else
      .is('locked_by', null)
      
    return !error
  },

  async unlockChapter(cloudChapterId: string) {
    const { data: { session } } = await supabase.auth.getSession()
    const userData = { user: session?.user }
    if (!userData.user) return false

    const { error } = await supabase
      .from('cloud_chapters')
      .update({ locked_by: null, locked_at: null })
      .eq('id', cloudChapterId)
      .eq('locked_by', userData.user.id) // Only unlock if we hold the lock

    return !error
  },

  async getSharedBooks() {
    if (!navigator.onLine) return []
    const { data: { session } } = await supabase.auth.getSession()
    const userData = { user: session?.user }
    if (!userData.user) return []

    // Step 1: Get book IDs where the user is a collaborator
    const { data: collabs, error: collabError } = await supabase
      .from('project_collaborators')
      .select('book_id')
      .eq('user_id', userData.user.id)

    if (collabError) {
      console.error('Failed to get shared books (collaborators step):', collabError.message || collabError)
      return []
    }

    if (!collabs || collabs.length === 0) return []

    const bookIds = collabs.map((c) => c.book_id)

    // Step 2: Fetch the actual books
    const { data, error } = await supabase
      .from('cloud_books')
      .select('*')
      .in('id', bookIds)

    if (error) {
      console.error('Failed to get shared books (books step):', error.message || error)
      return []
    }
    return data || []
  },

  async syncSettingsToCloud(localSettings: import('../types').Settings) {
    localStorage.setItem(settingsQueueKey(localSettings.user_id), crypto.randomUUID())
    await this.flushPendingSettings(localSettings.user_id)
  },

  hasPendingSettings(userId: string) {
    return localStorage.getItem(settingsQueueKey(userId)) !== null
  },

  async flushPendingSettings(userId: string) {
    if (!navigator.onLine || window.api.isMock || !this.hasPendingSettings(userId)) return
    const running = settingsSync.get(userId)
    if (running) return running
    const task = this.pushPendingSettings(userId).finally(() => settingsSync.delete(userId))
    settingsSync.set(userId, task)
    return task
  },

  async pushPendingSettings(userId: string) {
    const { data: { session } } = await supabase.auth.getSession()
    if (session?.user.id !== userId) return

    const key = settingsQueueKey(userId)
    while (navigator.onLine) {
      const revision = localStorage.getItem(key)
      if (!revision) return
      const localSettings = await window.api.settings.get(userId)
      if (!localSettings) return

      const { error } = await supabase.from('cloud_settings').upsert({
        user_id: userId,
        settings: { ...scrubSettingsForCloud(localSettings), theme_bundle: sanitizeThemesForCloudSync({ activeThemeId: useThemeStore.getState().activeThemeId, mode: useThemeStore.getState().mode, syncEditorFont: useThemeStore.getState().syncEditorFont, syncBookshelfTheme: useThemeStore.getState().syncBookshelfTheme, mapTheme: useThemeStore.getState().mapTheme, customThemes: useThemeStore.getState().customThemes }) },
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })
      if (error) {
        console.error('Failed to sync settings to cloud:', error)
        return
      }
      if (localStorage.getItem(key) === revision) localStorage.removeItem(key)
    }
  },

  async fetchCloudSettings() {
    const { data: { session } } = await supabase.auth.getSession()
    const userData = { user: session?.user }
    if (!userData.user) return { success: false, settings: null }

    const { data, error } = await supabase
      .from('cloud_settings')
      .select('settings')
      .eq('user_id', userData.user.id)
      .maybeSingle()

    if (error) {
      console.error('Failed to fetch cloud settings:', error)
      return { success: false, error: error.message, settings: null }
    }

    return { success: true, settings: data?.settings || null }
  },

  async backupDatabaseToCloud() {
    const { data: { session } } = await supabase.auth.getSession()
    const userData = { user: session?.user }
    if (!userData.user) return { success: false, error: 'Not logged in' }

    const canBackup = await window.api.database.canAutoBackup(userData.user.id)
    if (!canBackup) {
      return {
        success: false,
        error: 'Cannot upload a full database snapshot while local guest or another account’s books exist on this device.',
      }
    }

    try {
      const snapshotTime = Date.now()
      const buffer = await window.api.database.getBuffer()
      // Create a Blob from the Uint8Array buffer
      const blob = new Blob([buffer], { type: 'application/x-sqlite3' })

      const { error } = await supabase.storage
        .from('user_backups')
        .upload(`${userData.user.id}/write-your-thoughts.db`, blob, {
          upsert: true,
          contentType: 'application/x-sqlite3'
        })

      if (error) throw error
      localStorage.setItem('wyt-db-last-backup-' + userData.user.id, String(snapshotTime))
      if (useUserStore.getState().user?.id === userData.user.id) {
        useCloudSyncStore.setState({ lastBackup: snapshotTime })
      }
      return { success: true }
    } catch (e: any) {
      console.error('Failed to backup database:', e)
      return { success: false, error: e.message }
    }
  },

  async restoreDatabaseFromCloud() {
    const { data: { session } } = await supabase.auth.getSession()
    const userData = { user: session?.user }
    if (!userData.user) return { success: false, error: 'Not logged in' }

    try {
      const { data, error } = await supabase.storage
        .from('user_backups')
        .download(`${userData.user.id}/write-your-thoughts.db`)

      if (error) throw error

      const arrayBuffer = await data.arrayBuffer()
      const buffer = new Uint8Array(arrayBuffer)

      await window.api.database.restoreBuffer(buffer)
      
      return { success: true }
    } catch (e: any) {
      console.error('Failed to restore database:', e)
      return { success: false, error: e.message }
    }
  },

  async processSyncQueue() {
    let { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) {
      const refreshed = await supabase.auth.refreshSession().catch(() => ({ data: { session: null } }))
      session = refreshed.data.session
    }
    const userData = { user: session?.user }
    if (!userData.user) return { success: false, error: 'Cloud session expired — sign in again to sync.' }

    const completed: string[] = []
    let uploaded = false
    try {
      const pendingTasks: any[] = await window.api.database.getPendingSync()
      if (!pendingTasks || pendingTasks.length === 0) return { success: true }
      useCloudSyncStore.setState({ syncing: true })

      const newestChange = pendingTasks.reduce((newest, task) => Math.max(newest, Date.parse(task.created_at) || 0), 0)
      scheduleCloudSync(newestChange, userData.user.id)
      const groups = new Map<string, { task: typeof pendingTasks[number]; ids: string[] }>()
      for (const task of pendingTasks) {
        const key = JSON.stringify([task.entity_type, task.entity_id])
        const group = groups.get(key)
        if (group) {
          group.task = task
          group.ids.push(task.id)
        } else {
          groups.set(key, { task, ids: [task.id] })
        }
      }
      const orderedGroups = Array.from(groups.values()).sort((a, b) => {
        const aDel = a.task.operation === 'delete' ? 1 : 0
        const bDel = b.task.operation === 'delete' ? 1 : 0
        if (aDel !== bDel) return aDel - bDel
        const aPrio = getSyncEntityPriority(a.task.entity_type)
        const bPrio = getSyncEntityPriority(b.task.entity_type)
        return aDel ? bPrio - aPrio : aPrio - bPrio
      })
      let failed = false
      let firstError: string | null = null
      const parentBookOwnerCache = new Map<string, string | null>()

      const getParentBookOwner = async (bookId: string): Promise<string | null> => {
        if (parentBookOwnerCache.has(bookId)) {
          return parentBookOwnerCache.get(bookId) ?? null
        }
        const parentBook = await window.api.database.getEntityRow({ entityType: 'book', entityId: bookId })
        const owner = typeof parentBook?.user_id === 'string' ? parentBook.user_id : null
        parentBookOwnerCache.set(bookId, owner)
        return owner
      }

      for (const { task, ids } of orderedGroups) {
        const typeToTable: Record<string, string> = {
          'book': 'cloud_books',
          'chapter': 'cloud_chapters',
          'chapter_version': 'cloud_chapter_versions',
          'character': 'cloud_characters',
          'location': 'cloud_locations',
          'note': 'cloud_notes',
          'codex': 'cloud_codex',
          'wiki': 'cloud_wiki',
          'organizations': 'cloud_organizations',
          'world_rules': 'cloud_world_rules',
          'workspace_state': 'cloud_workspace_state' // Phase 4
        }
        
        const cloudTable = typeToTable[task.entity_type]
        if (!cloudTable) {
          // Unknown entity type, remove from queue
          completed.push(...ids)
          continue
        }

        // Conflict copies (ending with _conflict_<timestamp>) and Local-Only Guest entities are local-only.
        // Supabase expects a UUID for id/owner_id/user_id columns, so pushing these fails with HTTP 400 (22P02).
        if (task.entity_id.includes('_conflict_') || isLocalGuestId(task.entity_id)) {
          completed.push(...ids)
          continue
        }

        if (task.operation === 'delete') {
          const { error } = await supabase.from(cloudTable).delete().eq('id', task.entity_id)
          if (!error) {
            uploaded = true
            completed.push(...ids)
            
            // Clean up associated images from storage to save space
            if (['cloud_books', 'cloud_characters', 'cloud_locations'].includes(cloudTable)) {
              import('./storageService').then(({ deleteImage }) => {
                const typeMap: Record<string, 'books' | 'characters' | 'locations'> = {
                  'cloud_books': 'books',
                  'cloud_characters': 'characters',
                  'cloud_locations': 'locations'
                }
                deleteImage(typeMap[cloudTable], task.entity_id, 'unknown').catch(() => {})
              })
            }
          } else {
            failed = true
            firstError ??= formatSyncError(cloudTable, error)
            console.error(`[Sync] Error deleting from ${cloudTable}:`, JSON.stringify(error, null, 2))
          }
          continue
        }

        // Handle Upsert / Create / Update
        const localRow = await window.api.database.getEntityRow({ entityType: task.entity_type, entityId: task.entity_id })
        
        if (!localRow) {
          // Row was deleted locally before we could sync it, mark complete
          completed.push(...ids)
          continue
        }

        const parentBookUserId =
          task.entity_type !== 'book' && typeof localRow.book_id === 'string'
            ? await getParentBookOwner(localRow.book_id)
            : null

        // Local-Only Guest records (user_id = 'local-guest') stay on-device and must never be pushed to Supabase UUID columns.
        if (isSyncRowOwnedByGuest(task.entity_type, task.entity_id, localRow, parentBookUserId)) {
          completed.push(...ids)
          continue
        }

        // Do not push another cloud account's rows under the current session.
        const rowOwnerId =
          task.entity_type === 'book' || task.entity_type === 'workspace_state' || task.entity_type === 'chapter_version'
            ? (typeof localRow.user_id === 'string' ? localRow.user_id : null)
            : parentBookUserId
        if (rowOwnerId && rowOwnerId !== userData.user.id) {
          continue
        }

        const cloudRow = { ...localRow }
        // Strip legacy columns that might be lingering in old SQLite databases
        if ('lexical_json' in cloudRow) delete cloudRow.lexical_json
        if (task.entity_type === 'chapter_version') {
          delete cloudRow.version_number
          delete cloudRow.source
        }
        
        // Map user_id to owner_id for books
        if (cloudTable === 'cloud_books' && cloudRow.user_id) {
          cloudRow.owner_id = cloudRow.user_id
          delete cloudRow.user_id
        }

        // Phase 4: Format workspace_state for Supabase (JSONB requires parsed objects, not strings if inserted via JS client)
        if (cloudTable === 'cloud_workspace_state') {
          if (typeof cloudRow.open_tabs === 'string') {
            try { cloudRow.open_tabs = JSON.parse(cloudRow.open_tabs) } catch { cloudRow.open_tabs = [] }
          }
          if (typeof cloudRow.panel_state === 'string') {
            try { cloudRow.panel_state = JSON.parse(cloudRow.panel_state) } catch { cloudRow.panel_state = {} }
          }
          delete cloudRow.id // In Supabase, user_id is the PK, no need for the local SQLite uuid
        }

        let { error } = await upsertCloudRowResilient(cloudTable, cloudRow)

        // If a child row fails with FK 23503 (parent book missing in cloud_books), backfill the parent book once and retry.
        if (error?.code === '23503' && cloudTable !== 'cloud_books' && typeof cloudRow.book_id === 'string') {
          const parentBook = await window.api.database.getEntityRow({ entityType: 'book', entityId: cloudRow.book_id })
          if (parentBook && !isLocalGuestId(parentBook.user_id) && (!parentBook.user_id || parentBook.user_id === userData.user.id)) {
            const parentCloudBook = { ...parentBook }
            if ('lexical_json' in parentCloudBook) delete parentCloudBook.lexical_json
            if (parentCloudBook.user_id) {
              parentCloudBook.owner_id = parentCloudBook.user_id
              delete parentCloudBook.user_id
            }
            const parentResult = await upsertCloudRowResilient('cloud_books', parentCloudBook)
            if (!parentResult.error) {
              const retryResult = await upsertCloudRowResilient(cloudTable, cloudRow)
              error = retryResult.error
            }
          }
        }

        if (!error) {
          uploaded = true
          completed.push(...ids)
        } else {
          failed = true
          firstError ??= formatSyncError(cloudTable, error)
          console.error(`[Sync] Error upserting to ${cloudTable}:`, JSON.stringify(error, null, 2))
        }
      }
      
      if (uploaded && !failed && useUserStore.getState().user?.id === userData.user.id) {
        recordCloudSync(userData.user.id, Date.now())
      }
      return failed ? { success: false, error: firstError || 'Some changes are still queued' } : { success: true }
    } catch (e: any) {
      console.error('[Sync] Failed to process sync queue:', e)
      return { success: false, error: e.message }
    } finally {
      if (completed.length) await window.api.database.markSyncBatchComplete(completed)
    }
  },

  /**
   * Phase 3 — Pull all user data from Supabase into local SQLite.
   * Strategy:
   *   - No conflict  → silently merge (cloud wins for new-device scenario)
   *   - Conflict detected (both local & cloud modified since last sync) → keep both,
   *     return a list of conflict notices to display as toasts.
   */
  async performInitialPull(): Promise<{ success: boolean; conflicts: string[]; recordsPulled: number }> {
    const { data: { session } } = await supabase.auth.getSession()
    const userData = { user: session?.user }
    if (!userData.user) return { success: false, conflicts: [], recordsPulled: 0 }

    const conflicts: string[] = []
    let totalPulled = 0

    try {
      console.log('[Sync] Starting initial pull from cloud...')

      // ── 1. Pull books first (others depend on book_id) ───────────────────────
      const { data: cloudBooks, error: booksErr } = await supabase
        .from('cloud_books')
        .select('*')
        .eq('owner_id', userData.user.id)

      if (!booksErr && cloudBooks) {
        for (const cloudBook of cloudBooks) {
          // Map cloud field names → local field names
          const localRow = {
            id: cloudBook.id,
            user_id: userData.user.id,
            title: cloudBook.title,
            author_name: cloudBook.author_name ?? '',
            genre: cloudBook.genre ?? '',
            description: cloudBook.description ?? '',
            cover_image: cloudBook.cover_image ?? '',
            status: cloudBook.status ?? 'writing',
            synced: 1,
            cloud_id: cloudBook.cloud_id ?? cloudBook.id,
            created_at: cloudBook.created_at,
            updated_at: cloudBook.updated_at,
          }
          const result = await window.api.database.upsertCloudRow({ entityType: 'book', row: localRow })
          if (result?.conflict) conflicts.push(`📖 Book conflict: "${cloudBook.title}" — both versions preserved`)
          totalPulled++
        }
      }

      // ── 2. Pull child entities ────────────────────────────────────────────────
      const childTables = [
        { cloud: 'cloud_chapters',    local: 'chapter',      labelField: 'title' },
        { cloud: 'cloud_characters',  local: 'character',    labelField: 'name' },
        { cloud: 'cloud_locations',   local: 'location',     labelField: 'name' },
        { cloud: 'cloud_notes',       local: 'note',         labelField: 'title' },
        { cloud: 'cloud_codex',       local: 'codex',        labelField: 'title' },
        { cloud: 'cloud_wiki',        local: 'wiki',         labelField: 'title' },
        { cloud: 'cloud_organizations', local: 'organizations', labelField: 'name' },
        { cloud: 'cloud_world_rules', local: 'world_rules',  labelField: 'title' },
      ]

      for (const table of childTables) {
        const { data, error } = await supabase.from(table.cloud).select('*')
        if (error) { console.error(`[Sync] Pull error for ${table.cloud}:`, error); continue }
        if (!data || data.length === 0) continue

        for (const cloudRow of data) {
          // Strip cloud-only fields that don't exist in local SQLite
          const localRow = { ...cloudRow }
          delete localRow.owner_id   // cloud_books only, already handled

          const result = await window.api.database.upsertCloudRow({ entityType: table.local, row: localRow })
          if (result?.conflict) {
            const label = cloudRow[table.labelField] || cloudRow.id
            conflicts.push(`⚡ Conflict in "${label}" — both versions preserved`)
          }
          totalPulled++
        }
      }

      console.log(`[Sync] Pull complete. ${totalPulled} records, ${conflicts.length} conflicts.`)

      // ── 3. Pull Workspace State (Phase 4) ───────────────────────────────────
      const { data: wsData, error: wsError } = await supabase
        .from('cloud_workspace_state')
        .select('*')
        .eq('user_id', userData.user.id)
        .maybeSingle()

      if (!wsError && wsData) {
        isApplyingCloudUpdate = true
        try {
          await window.api.database.upsertCloudRow({
            entityType: 'workspace_state',
            row: {
              user_id: userData.user.id,
              current_book_id: wsData.current_book_id ?? null,
              current_chapter_id: wsData.current_chapter_id ?? null,
              open_tabs: typeof wsData.open_tabs === 'string' ? wsData.open_tabs : JSON.stringify(wsData.open_tabs ?? []),
              panel_state: typeof wsData.panel_state === 'string' ? wsData.panel_state : JSON.stringify(wsData.panel_state ?? {}),
              updated_at: wsData.updated_at || new Date().toISOString(),
            },
          })
          console.log('[Sync] Workspace state restored from cloud')
        } finally {
          isApplyingCloudUpdate = false
        }
      }

      return { success: true, conflicts, recordsPulled: totalPulled }
    } catch (e: any) {
      console.error('[Sync] Initial pull failed:', e)
      return { success: false, conflicts: [], recordsPulled: 0 }
    }
  },

  // ── Realtime subscriptions ───────────────────────────────────────────────────
  _realtimeChannel: null as ReturnType<typeof supabase.channel> | null,

  /**
   * Subscribe to Supabase Realtime changes.
   * When another device pushes a change to cloud tables, the callback fires
   * so the local DB + React store can be updated instantly.
   */
  subscribeToRealtime(onRemoteChange: (entityType: string, row: any, eventType: 'INSERT' | 'UPDATE' | 'DELETE') => void) {
    if (this._realtimeChannel) return // already subscribed

    const tables = [
      { cloud: 'cloud_books',         local: 'book' },
      { cloud: 'cloud_chapters',      local: 'chapter' },
      { cloud: 'cloud_characters',    local: 'character' },
      { cloud: 'cloud_locations',     local: 'location' },
      { cloud: 'cloud_notes',         local: 'note' },
      { cloud: 'cloud_codex',         local: 'codex' },
      { cloud: 'cloud_workspace_state', local: 'workspace_state' }
    ]

    // Use a unique channel name to prevent HMR crashes where the old channel is still subscribed
    let channel = supabase.channel(`wyt-realtime-${Date.now()}`)

    for (const t of tables) {
      channel = channel.on(
        'postgres_changes' as any,
        { event: '*', schema: 'public', table: t.cloud },
        (payload: any) => {
          console.log(`[Realtime] ${payload.eventType} on ${t.cloud}`, payload)
          onRemoteChange(t.local, payload.new ?? payload.old, payload.eventType)
        }
      )
    }

    this._realtimeChannel = channel.subscribe((status) => {
      console.log('[Realtime] Status:', status)
    })
  },

  unsubscribeFromRealtime() {
    if (this._realtimeChannel) {
      supabase.removeChannel(this._realtimeChannel)
      this._realtimeChannel = null
      console.log('[Realtime] Unsubscribed.')
    }
  },

  // Keep old pullFromCloud as alias for backwards compat
  async pullFromCloud() {
    return this.performInitialPull()
  }
}
