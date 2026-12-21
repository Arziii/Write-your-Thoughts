import { IpcMain } from 'electron'
import { dbGet, dbAll, dbTransaction } from '../database/init'
import { LOCAL_GUEST_USER_ID } from '../../shared/localMode'
import { v4 as uuidv4 } from 'uuid'
import { getBookMapIds, removeMapData, removeMapImage } from './maps'

const SYNC_CHILD_TABLES: ReadonlyArray<{ entityType: string; tableName: string }> = [
  { entityType: 'chapter', tableName: 'chapters' },
  { entityType: 'character', tableName: 'characters' },
  { entityType: 'location', tableName: 'locations' },
  { entityType: 'note', tableName: 'notes' },
  { entityType: 'codex', tableName: 'codex' },
  { entityType: 'wiki', tableName: 'wiki' },
  { entityType: 'organizations', tableName: 'organizations' },
  { entityType: 'world_rules', tableName: 'world_rules' },
]

export function registerBookHandlers(ipcMain: IpcMain): void {
  ipcMain.handle('books:getAll', async (_event, userId: string) => {
    return dbAll(
      'SELECT * FROM books WHERE user_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC',
      [userId]
    )
  })

  ipcMain.handle('books:getDeleted', async (_event, userId: string) => {
    return dbAll(
      `SELECT b.*,
        (SELECT COUNT(*) FROM chapters c WHERE c.book_id = b.id) AS chapter_count,
        (SELECT COALESCE(SUM(c.word_count), 0) FROM chapters c WHERE c.book_id = b.id) AS word_count
       FROM books b
       WHERE b.user_id = ? AND b.deleted_at IS NOT NULL
       ORDER BY b.deleted_at DESC`,
      [userId]
    )
  })

  ipcMain.handle('books:getById', async (_event, bookId: string) => {
    return dbGet('SELECT * FROM books WHERE id = ? AND deleted_at IS NULL', [bookId])
  })

  ipcMain.handle('books:create', async (_event, data: {
    userId: string; title: string; authorName?: string; genre?: string; description?: string
  }) => {
    const id = uuidv4()
    const now = new Date().toISOString()
    dbTransaction((database) => {
      database.run(
        `INSERT INTO books (id, user_id, title, author_name, genre, description, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'writing', ?, ?)`,
        [id, data.userId, data.title, data.authorName || '', data.genre || '', data.description || '', now, now]
      )
      if (data.userId !== LOCAL_GUEST_USER_ID) {
        database.run(
          `INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at)
           VALUES (?, 'book', ?, 'create', 'pending', ?)`,
          [uuidv4(), id, now]
        )
      }
    })
    return dbGet('SELECT * FROM books WHERE id = ?', [id])
  })

  ipcMain.handle('books:update', async (_event, data: {
    id: string; title?: string; authorName?: string; genre?: string; description?: string; status?: string; coverImage?: string; cloudId?: string
  }) => {
    const now = new Date().toISOString()
    const updates: string[] = ['updated_at = ?', 'synced = 0']
    const params: unknown[] = [now]

    if (data.title !== undefined) { updates.push('title = ?'); params.push(data.title); }
    if (data.authorName !== undefined) { updates.push('author_name = ?'); params.push(data.authorName); }
    if (data.genre !== undefined) { updates.push('genre = ?'); params.push(data.genre); }
    if (data.description !== undefined) { updates.push('description = ?'); params.push(data.description); }
    if (data.status !== undefined) { updates.push('status = ?'); params.push(data.status); }
    if (data.coverImage !== undefined) { updates.push('cover_image = ?'); params.push(data.coverImage); }
    if (data.cloudId !== undefined) { updates.push('cloud_id = ?'); params.push(data.cloudId); }

    const existingBook = dbGet('SELECT user_id FROM books WHERE id = ?', [data.id])
    params.push(data.id)
    dbTransaction((database) => {
      database.run(`UPDATE books SET ${updates.join(', ')} WHERE id = ?`, params as any)
      if (existingBook?.user_id !== LOCAL_GUEST_USER_ID) {
        database.run(
          `INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at)
           VALUES (?, 'book', ?, 'update', 'pending', ?)`,
          [uuidv4(), data.id, now]
        )
      }
    })
    return dbGet('SELECT * FROM books WHERE id = ?', [data.id])
  })

  // Soft-delete: move book to Recycle Bin, preserving chapters, Story Bible, timelines, and disk maps
  ipcMain.handle('books:delete', async (_event, bookId: string) => {
    const now = new Date().toISOString()
    const existingBook = dbGet('SELECT id, user_id, deleted_at FROM books WHERE id = ?', [bookId])
    if (!existingBook || existingBook.deleted_at) {
      return { success: true }
    }

    const childIdsToDequeue: Array<{ entityType: string; id: string }> = []
    if (existingBook.user_id !== LOCAL_GUEST_USER_ID) {
      for (const { entityType, tableName } of SYNC_CHILD_TABLES) {
        const rows = dbAll(`SELECT id FROM ${tableName} WHERE book_id = ?`, [bookId]) as Array<{ id: string }>
        for (const row of rows) {
          childIdsToDequeue.push({ entityType, id: row.id })
        }
      }
    }

    dbTransaction((database) => {
      database.run(
        'UPDATE books SET deleted_at = ?, updated_at = ?, synced = 0 WHERE id = ?',
        [now, now, bookId]
      )
      if (existingBook.user_id !== LOCAL_GUEST_USER_ID) {
        database.run(
          `DELETE FROM sync_queue WHERE entity_type = 'book' AND entity_id = ? AND status = 'pending' AND operation IN ('create', 'update')`,
          [bookId]
        )
        for (const child of childIdsToDequeue) {
          database.run(
            `DELETE FROM sync_queue WHERE entity_type = ? AND entity_id = ? AND status = 'pending' AND operation IN ('create', 'update')`,
            [child.entityType, child.id]
          )
        }
        database.run(
          `INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at)
           VALUES (?, 'book', ?, 'delete', 'pending', ?)`,
          [uuidv4(), bookId, now]
        )
      }
    })
    return { success: true }
  })

  // Restore a soft-deleted book from the Recycle Bin
  ipcMain.handle('books:restore', async (_event, bookId: string) => {
    const now = new Date().toISOString()
    const existingBook = dbGet('SELECT id, user_id FROM books WHERE id = ?', [bookId])
    if (!existingBook) return null

    const childEntries: Array<{ entityType: string; id: string }> = []
    if (existingBook.user_id !== LOCAL_GUEST_USER_ID) {
      for (const { entityType, tableName } of SYNC_CHILD_TABLES) {
        const rows = dbAll(`SELECT id FROM ${tableName} WHERE book_id = ?`, [bookId]) as Array<{ id: string }>
        for (const row of rows) {
          childEntries.push({ entityType, id: row.id })
        }
      }
    }

    dbTransaction((database) => {
      database.run(
        'UPDATE books SET deleted_at = NULL, updated_at = ?, synced = 0 WHERE id = ?',
        [now, bookId]
      )
      if (existingBook.user_id !== LOCAL_GUEST_USER_ID) {
        database.run(
          `DELETE FROM sync_queue WHERE entity_type = 'book' AND entity_id = ? AND status = 'pending'`,
          [bookId]
        )
        database.run(
          `INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at)
           VALUES (?, 'book', ?, 'create', 'pending', ?)`,
          [uuidv4(), bookId, now]
        )
        for (const child of childEntries) {
          database.run(
            `INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at)
             VALUES (?, ?, ?, 'create', 'pending', ?)`,
            [uuidv4(), child.entityType, child.id, now]
          )
        }
      }
    })
    return dbGet('SELECT * FROM books WHERE id = ?', [bookId])
  })

  // Permanently delete a book and clean up its disk-backed map files
  ipcMain.handle('books:permanentDelete', async (_event, bookId: string) => {
    const now = new Date().toISOString()
    const existingBook = dbGet('SELECT id, user_id, deleted_at FROM books WHERE id = ?', [bookId])
    if (!existingBook) return { success: true }

    const mapIds = getBookMapIds(bookId)
    dbTransaction((database) => {
      if (existingBook.user_id !== LOCAL_GUEST_USER_ID && !existingBook.deleted_at) {
        database.run(
          `INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at)
           VALUES (?, 'book', ?, 'delete', 'pending', ?)`,
          [uuidv4(), bookId, now]
        )
      }
      database.run('DELETE FROM books WHERE id = ?', [bookId])
    })
    mapIds.forEach(removeMapImage)
    mapIds.forEach(removeMapData)
    return { success: true }
  })

  // Permanently delete all books in a user's Recycle Bin
  ipcMain.handle('books:emptyTrash', async (_event, userId: string) => {
    const trashedBooks = dbAll(
      'SELECT id FROM books WHERE user_id = ? AND deleted_at IS NOT NULL',
      [userId]
    ) as Array<{ id: string }>

    if (trashedBooks.length === 0) {
      return { success: true, deletedCount: 0 }
    }

    const allMapIds: string[] = []
    for (const book of trashedBooks) {
      allMapIds.push(...getBookMapIds(book.id))
    }

    dbTransaction((database) => {
      for (const book of trashedBooks) {
        database.run('DELETE FROM books WHERE id = ?', [book.id])
      }
    })

    allMapIds.forEach(removeMapImage)
    allMapIds.forEach(removeMapData)
    return { success: true, deletedCount: trashedBooks.length }
  })
}
