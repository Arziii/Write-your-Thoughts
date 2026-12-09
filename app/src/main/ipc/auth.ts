import { IpcMain } from 'electron'
import { dbRun, dbGet, saveDb } from '../database/init'
import { v4 as uuidv4 } from 'uuid'
import { LOCAL_GUEST_USER_ID } from '../../shared/localMode'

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

  const booksRow = dbGet('SELECT COUNT(*) as count FROM books WHERE user_id = ?', [LOCAL_GUEST_USER_ID]) as
    | { count?: number }
    | undefined
  const versionsRow = dbGet('SELECT COUNT(*) as count FROM chapter_versions WHERE user_id = ?', [
    LOCAL_GUEST_USER_ID,
  ]) as { count?: number } | undefined

  const migratedBooks = Number(booksRow?.count ?? 0)
  const migratedVersions = Number(versionsRow?.count ?? 0)

  if (migratedBooks > 0 || migratedVersions > 0) {
    dbRun('UPDATE books SET user_id = ?, synced = 0 WHERE user_id = ?', [
      targetUserId,
      LOCAL_GUEST_USER_ID,
    ])
    dbRun('UPDATE chapter_versions SET user_id = ? WHERE user_id = ?', [
      targetUserId,
      LOCAL_GUEST_USER_ID,
    ])
    saveDb()
  }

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
