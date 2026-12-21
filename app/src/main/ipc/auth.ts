import { IpcMain } from 'electron'
import { dbAll, dbRun, dbGet, dbTransaction } from '../database/init'
import { v4 as uuidv4 } from 'uuid'
import { LOCAL_GUEST_USER_ID } from '../../shared/localMode'

const MIGRATE_CHILD_TABLES: ReadonlyArray<{ entityType: string; tableName: string }> = [
  { entityType: 'chapter', tableName: 'chapters' },
  { entityType: 'character', tableName: 'characters' },
  { entityType: 'location', tableName: 'locations' },
  { entityType: 'note', tableName: 'notes' },
  { entityType: 'codex', tableName: 'codex' },
  { entityType: 'wiki', tableName: 'wiki' },
  { entityType: 'organizations', tableName: 'organizations' },
  { entityType: 'world_rules', tableName: 'world_rules' },
]

export function countGuestBooksInDb(): number {
  const row = dbGet('SELECT COUNT(*) as count FROM books WHERE user_id = ? AND deleted_at IS NULL', [LOCAL_GUEST_USER_ID]) as
    | { count?: number }
    | undefined
  return Number(row?.count ?? 0)
}

export function migrateGuestBooksInDb(targetUserId: string): {
  migratedBooks: number
  migratedVersions: number
} {
  if (!targetUserId || targetUserId === LOCAL_GUEST_USER_ID) {
    throw new Error('A cloud account is required to migrate local books.')
  }
  const targetUser = dbGet('SELECT id FROM users WHERE id = ?', [targetUserId])
  if (!targetUser) {
    throw new Error('Target user not found in local database.')
  }

  const guestBooks = dbAll('SELECT id, deleted_at FROM books WHERE user_id = ?', [LOCAL_GUEST_USER_ID]) as Array<{
    id: string
    deleted_at: string | null
  }>
  const versionsRow = dbGet('SELECT COUNT(*) as count FROM chapter_versions WHERE user_id = ?', [
    LOCAL_GUEST_USER_ID,
  ]) as { count?: number } | undefined

  const migratedBooks = guestBooks.length
  const migratedVersions = Number(versionsRow?.count ?? 0)

  const activeBookIds = guestBooks.filter((b) => !b.deleted_at).map((b) => b.id)
  const childEntries: Array<{ entityType: string; id: string }> = []
  for (const bookId of activeBookIds) {
    for (const { entityType, tableName } of MIGRATE_CHILD_TABLES) {
      const rows = dbAll(`SELECT id FROM ${tableName} WHERE book_id = ?`, [bookId]) as Array<{ id: string }>
      for (const row of rows) {
        childEntries.push({ entityType, id: row.id })
      }
    }
  }

  const now = new Date().toISOString()
  dbTransaction((database) => {
    if (migratedBooks > 0 || migratedVersions > 0) {
      database.run('UPDATE books SET user_id = ?, synced = 0, updated_at = ? WHERE user_id = ?', [
        targetUserId,
        now,
        LOCAL_GUEST_USER_ID,
      ])
      database.run('UPDATE chapter_versions SET user_id = ? WHERE user_id = ?', [
        targetUserId,
        LOCAL_GUEST_USER_ID,
      ])

      for (const bookId of activeBookIds) {
        database.run(
          `DELETE FROM sync_queue WHERE entity_type = 'book' AND entity_id = ? AND status = 'pending'`,
          [bookId]
        )
        database.run(
          `INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at)
           VALUES (?, 'book', ?, 'create', 'pending', ?)`,
          [uuidv4(), bookId, now]
        )
      }
      for (const child of childEntries) {
        database.run(
          `DELETE FROM sync_queue WHERE entity_type = ? AND entity_id = ? AND status = 'pending'`,
          [child.entityType, child.id]
        )
        database.run(
          `INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at)
           VALUES (?, ?, ?, 'create', 'pending', ?)`,
          [uuidv4(), child.entityType, child.id, now]
        )
      }
    }

    // Remove the empty local-guest profile row so cloud auto-backups remain enabled for the cloud account.
    database.run('DELETE FROM settings WHERE user_id = ?', [LOCAL_GUEST_USER_ID])
    database.run('DELETE FROM workspace_state WHERE user_id = ?', [LOCAL_GUEST_USER_ID])
    database.run('DELETE FROM users WHERE id = ?', [LOCAL_GUEST_USER_ID])
  })

  return { migratedBooks, migratedVersions }
}

export function registerAuthHandlers(ipcMain: IpcMain): void {
  ipcMain.handle('auth:storeUser', async (_event, user: {
    id: string; email: string; username?: string; displayName?: string; avatarUrl?: string
  }) => {
    const now = new Date().toISOString()
    const existing = dbGet('SELECT id FROM users WHERE id = ?', [user.id])

    if (existing) {
      // Fetch existing user to preserve avatar if not provided in the update
      const existingUser = dbGet('SELECT avatar_url FROM users WHERE id = ?', [user.id]);
      const newAvatarUrl = user.avatarUrl !== undefined ? user.avatarUrl : (existingUser?.avatar_url ?? null);

      dbRun(
        'UPDATE users SET email = ?, username = ?, display_name = ?, avatar_url = ?, updated_at = ? WHERE id = ?',
        [user.email, user.username ?? null, user.displayName ?? null, newAvatarUrl, now, user.id]
      )
    } else {
      dbRun(
        `INSERT INTO users (id, email, username, display_name, avatar_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [user.id, user.email, user.username ?? null, user.displayName ?? null, user.avatarUrl ?? null, now, now]
      )
      // Initialize settings row
      const settingsExists = dbGet('SELECT id FROM settings WHERE user_id = ?', [user.id])
      if (!settingsExists) {
        dbRun(
          'INSERT INTO settings (id, user_id, created_at) VALUES (?, ?, ?)',
          [uuidv4(), user.id, now]
        )
      }
    }

    return dbGet('SELECT * FROM users WHERE id = ?', [user.id])
  })

  ipcMain.handle('auth:getStoredUser', async (_event, userId: string) => {
    return dbGet('SELECT * FROM users WHERE id = ?', [userId])
  })

  ipcMain.handle('auth:countGuestBooks', async () => {
    return countGuestBooksInDb()
  })

  ipcMain.handle('auth:migrateGuestBooks', async (_event, targetUserId: string) => {
    return migrateGuestBooksInDb(targetUserId)
  })
}
