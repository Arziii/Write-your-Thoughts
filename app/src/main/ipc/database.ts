import { IpcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { BindParams } from 'sql.js'
import { exportSanitizedDbBuffer, getDbPath, getDb, saveDb, dbRun, dbGet, dbAll, restoreDbBufferSafely } from '../database/init'

const SYNC_ENTITY_TABLES: Record<string, string> = {
  book: 'books',
  chapter: 'chapters',
  chapter_version: 'chapter_versions',
  character: 'characters',
  location: 'locations',
  note: 'notes',
  codex: 'codex',
  wiki: 'wiki',
  organizations: 'organizations',
  world_rules: 'world_rules',
  workspace_state: 'workspace_state',
}

const UPSERT_ENTITY_TABLES: Record<string, string> = {
  book: 'books',
  chapter: 'chapters',
  character: 'characters',
  location: 'locations',
  note: 'notes',
  codex: 'codex',
  wiki: 'wiki',
  organizations: 'organizations',
  world_rules: 'world_rules',
  workspace_state: 'workspace_state',
}

/**
 * Perform a child-preserving upsert using ON CONFLICT(id) DO UPDATE inside a transaction.
 * Unlike INSERT OR REPLACE, this never deletes the existing parent row and therefore
 * never triggers ON DELETE CASCADE or AFTER DELETE cleanup triggers on child records.
 */
function runChildPreservingUpsert(
  tableName: string,
  row: Record<string, unknown>,
  validColumns: string[],
  excludeKeys: string[] = []
): boolean {
  const excluded = new Set(excludeKeys)
  const keys = Object.keys(row).filter((k) => !excluded.has(k) && validColumns.includes(k))
  if (!keys.includes('id')) return false

  const columns = keys.join(', ')
  const placeholders = keys.map(() => '?').join(', ')
  const values = keys.map((k) => row[k])

  // Preserve primary key and original created_at on conflict updates
  const updateCols = keys.filter((k) => k !== 'id' && k !== 'created_at')
  const conflictClause =
    updateCols.length > 0
      ? `ON CONFLICT(id) DO UPDATE SET ${updateCols.map((k) => `${k} = excluded.${k}`).join(', ')}`
      : 'ON CONFLICT(id) DO NOTHING'

  const database = getDb()
  database.run('BEGIN')
  try {
    database.run(`INSERT INTO ${tableName} (${columns}) VALUES (${placeholders}) ${conflictClause}`, values as BindParams)
    database.run('COMMIT')
  } catch (err) {
    database.run('ROLLBACK')
    throw err
  }
  saveDb()
  return true
}

export function registerDatabaseHandlers(ipcMain: IpcMain): void {
  ipcMain.handle('database:canAutoBackup', (_event, userId: string) => {
    if (!userId) return false
    return !dbGet('SELECT id FROM users WHERE id != ? LIMIT 1', [userId]) &&
      !dbGet('SELECT id FROM books WHERE user_id != ? LIMIT 1', [userId])
  })

  ipcMain.handle('database:getBuffer', async () => {
    saveDb() // ensure latest memory state is on disk
    const dbPath = getDbPath()
    if (!dbPath) throw new Error('Database path not initialized')
    return exportSanitizedDbBuffer()
  })

  ipcMain.handle('database:restoreBuffer', async (_event, buffer: Uint8Array) => {
    const dbPath = getDbPath()
    if (!dbPath) throw new Error('Database path not initialized')

    await restoreDbBufferSafely(new Uint8Array(buffer))
    return { success: true }
  })

  ipcMain.handle('database:getPendingSync', async () => {
    return dbAll("SELECT * FROM sync_queue WHERE status = 'pending' ORDER BY created_at ASC, rowid ASC")
  })

  ipcMain.handle('database:getPendingSyncCount', () =>
    Number(dbGet("SELECT COUNT(*) AS count FROM sync_queue WHERE status = 'pending'")?.count ?? 0)
  )

  ipcMain.handle('database:markSyncComplete', async (_event, id: string) => {
    // Delete the task so the queue stays small
    dbRun("DELETE FROM sync_queue WHERE id = ?", [id])
    return { success: true }
  })

  ipcMain.handle('database:markSyncBatchComplete', (_event, ids: string[]) => {
    if (Array.isArray(ids) && ids.length && ids.every(id => typeof id === 'string')) {
      dbRun('DELETE FROM sync_queue WHERE id IN (SELECT value FROM json_each(?))', [JSON.stringify(ids)])
    }
  })

  ipcMain.handle('database:getEntityRow', async (_event, data: { entityType: string, entityId: string }) => {
    const tableName = SYNC_ENTITY_TABLES[data.entityType]
    if (!tableName) return null
    if (data.entityType === 'workspace_state') {
      return dbGet('SELECT * FROM workspace_state WHERE user_id = ? OR id = ? LIMIT 1', [data.entityId, data.entityId])
    }
    return dbGet(`SELECT * FROM ${tableName} WHERE id = ?`, [data.entityId])
  })

  ipcMain.handle('database:upsertEntityRow', async (_event, data: { entityType: string, row: any }) => {
    const tableName = UPSERT_ENTITY_TABLES[data.entityType]
    if (!tableName || !data.row) return false

    const row: Record<string, unknown> = { ...data.row }
    if (data.entityType === 'workspace_state') {
      if (typeof row.user_id !== 'string' || !row.user_id) return false
      const existingWs = dbGet('SELECT id FROM workspace_state WHERE user_id = ? LIMIT 1', [row.user_id])
      row.id = (typeof existingWs?.id === 'string' && existingWs.id) || (typeof row.id === 'string' && row.id) || randomUUID()
    } else if (!row.id) {
      return false
    }

    const tableInfo = dbAll(`PRAGMA table_info(${tableName})`) as { name: string }[]
    const validColumns = tableInfo.map(col => col.name)

    return runChildPreservingUpsert(tableName, row, validColumns, ['cloud_id'])
  })

  /**
   * Conflict-aware, child-preserving upsert for incoming cloud rows.
   */
  ipcMain.handle('database:upsertCloudRow', async (_event, data: { entityType: string, row: any }) => {
    const tableName = UPSERT_ENTITY_TABLES[data.entityType]
    if (!tableName || !data.row) return { inserted: false, conflict: false }

    const cloudRow: Record<string, unknown> = { ...data.row }

    if (data.entityType === 'workspace_state') {
      const userId = typeof cloudRow.user_id === 'string' ? cloudRow.user_id : ''
      if (!userId) return { inserted: false, conflict: false }
      const existingWs = dbGet('SELECT id, updated_at FROM workspace_state WHERE user_id = ? LIMIT 1', [userId])
      if (existingWs && cloudRow.updated_at && existingWs.updated_at) {
        const pendingSync = dbGet(
          `SELECT id FROM sync_queue WHERE entity_type = 'workspace_state' AND entity_id = ? AND status = 'pending' AND operation IN ('create', 'update', 'upsert') LIMIT 1`,
          [userId]
        )
        const localTime = new Date(existingWs.updated_at as string).getTime()
        const cloudTime = new Date(cloudRow.updated_at as string).getTime()
        if (pendingSync && cloudTime <= localTime) {
          return { inserted: false, conflict: false }
        }
      }
      cloudRow.id = (typeof existingWs?.id === 'string' && existingWs.id) || (typeof cloudRow.id === 'string' && cloudRow.id) || randomUUID()
      const tableInfo = dbAll(`PRAGMA table_info(${tableName})`) as { name: string }[]
      const validColumns = tableInfo.map(col => col.name)
      const applied = runChildPreservingUpsert(tableName, cloudRow, validColumns, ['cloud_id'])
      return { inserted: applied, conflict: false }
    }

    if (!cloudRow.id) return { inserted: false, conflict: false }

    // Never resurrect a row that has a pending local delete queued for sync
    const pendingDelete = dbGet(
      `SELECT id FROM sync_queue WHERE entity_type = ? AND entity_id = ? AND status = 'pending' AND operation = 'delete' LIMIT 1`,
      [data.entityType, cloudRow.id]
    )
    if (pendingDelete) {
      return { inserted: false, conflict: false }
    }

    // Never overwrite or resurrect a book currently in the local Recycle Bin
    if (data.entityType === 'book') {
      const trashedLocal = dbGet('SELECT deleted_at FROM books WHERE id = ?', [cloudRow.id])
      if (trashedLocal?.deleted_at) {
        return { inserted: false, conflict: false }
      }
    } else if (typeof cloudRow.book_id === 'string' && cloudRow.book_id) {
      const trashedParent = dbGet('SELECT deleted_at FROM books WHERE id = ?', [cloudRow.book_id])
      if (trashedParent?.deleted_at) {
        return { inserted: false, conflict: false }
      }
    }

    const tableInfo = dbAll(`PRAGMA table_info(${tableName})`) as { name: string }[]
    const validColumns = tableInfo.map(col => col.name)

    // Check if row exists locally
    const existing = dbGet(`SELECT updated_at FROM ${tableName} WHERE id = ?`, [cloudRow.id])

    if (existing && cloudRow.updated_at && existing.updated_at) {
      const pendingSync = dbGet(
        `SELECT id FROM sync_queue WHERE entity_type = ? AND entity_id = ? AND status = 'pending' AND operation IN ('create', 'update') LIMIT 1`,
        [data.entityType, cloudRow.id]
      )

      const localTime = new Date(existing.updated_at as string).getTime()
      const cloudTime = new Date(cloudRow.updated_at as string).getTime()

      if (pendingSync) {
        if (cloudTime > localTime) {
          // Create a conflict-copy with a new ID so both survive without touching local row/children
          const conflictId = `${String(cloudRow.id)}_conflict_${Date.now()}`
          const conflictRow: Record<string, unknown> = { ...cloudRow, id: conflictId }
          if ('title' in conflictRow) conflictRow.title = `${String(conflictRow.title)} [Cloud Conflict]`
          if ('name' in conflictRow) conflictRow.name = `${String(conflictRow.name)} [Cloud Conflict]`

          const conflictKeys = Object.keys(conflictRow).filter(k => validColumns.includes(k))
          const conflictCols = conflictKeys.join(', ')
          const conflictPlaceholders = conflictKeys.map(() => '?').join(', ')
          const conflictValues = conflictKeys.map(k => conflictRow[k])
          dbRun(`INSERT OR IGNORE INTO ${tableName} (${conflictCols}) VALUES (${conflictPlaceholders})`, conflictValues)
          return { inserted: true, conflict: true }
        } else {
          // Local unsynced version is newer; ignore stale cloud row
          return { inserted: false, conflict: false }
        }
      }
    }

    // No conflict — apply child-preserving ON CONFLICT(id) DO UPDATE
    const applied = runChildPreservingUpsert(tableName, cloudRow, validColumns, ['cloud_id'])
    return { inserted: applied, conflict: false }
  })

  // Apply a remote Realtime DELETE locally without re-enqueueing an outbound cloud delete
  ipcMain.handle('database:deleteCloudRow', async (_event, data: { entityType: string; entityId: string }) => {
    const tableName = UPSERT_ENTITY_TABLES[data?.entityType]
    if (!tableName || !data?.entityId || typeof data.entityId !== 'string') {
      return { deleted: false }
    }
    dbRun(`DELETE FROM ${tableName} WHERE id = ?`, [data.entityId])
    return { deleted: true }
  })
}
