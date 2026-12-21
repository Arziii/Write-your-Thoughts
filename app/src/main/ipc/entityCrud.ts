import { IpcMain } from 'electron'
import { dbRunQueuedEdit, dbGet, dbAll, dbTransaction, isBookOwnedByLocalGuest, isEntityOwnedByLocalGuest } from '../database/init'
import { v4 as uuidv4 } from 'uuid'

export interface BookEntityCrudConfig {
  channelPrefix: string
  tableName: string
  syncEntityType: string
  primaryField: 'name' | 'title'
  includeEmptyContentOnCreate: boolean
  orderByClause: string
  allowedUpdateColumns: ReadonlySet<string>
}

export function registerBookEntityCrud(ipcMain: IpcMain, config: BookEntityCrudConfig): void {
  const {
    channelPrefix,
    tableName,
    syncEntityType,
    primaryField,
    includeEmptyContentOnCreate,
    orderByClause,
    allowedUpdateColumns,
  } = config

  ipcMain.handle(`${channelPrefix}:getByBook`, async (_event, bookId: string) => {
    return dbAll(`SELECT * FROM ${tableName} WHERE book_id = ? ORDER BY ${orderByClause}`, [bookId])
  })

  ipcMain.handle(`${channelPrefix}:getById`, async (_event, id: string) => {
    return dbGet(`SELECT * FROM ${tableName} WHERE id = ?`, [id])
  })

  ipcMain.handle(`${channelPrefix}:create`, async (_event, data: Record<string, unknown>) => {
    const id = uuidv4()
    const now = new Date().toISOString()
    const bookId = String(data.bookId || '')
    const primaryValue = String(data[primaryField] ?? '')
    const skipSync = isBookOwnedByLocalGuest(bookId)

    dbTransaction((database) => {
      if (includeEmptyContentOnCreate) {
        database.run(
          `INSERT INTO ${tableName} (id, book_id, ${primaryField}, content, created_at, updated_at) VALUES (?, ?, ?, '', ?, ?)`,
          [id, bookId, primaryValue, now, now]
        )
      } else {
        database.run(
          `INSERT INTO ${tableName} (id, book_id, ${primaryField}, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
          [id, bookId, primaryValue, now, now]
        )
      }

      if (!skipSync) {
        database.run(
          `INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at) VALUES (?, ?, ?, 'create', 'pending', ?)`,
          [uuidv4(), syncEntityType, id, now]
        )
      }
    })
    return dbGet(`SELECT * FROM ${tableName} WHERE id = ?`, [id])
  })

  ipcMain.handle(`${channelPrefix}:update`, async (_event, data: Record<string, unknown>) => {
    const now = new Date().toISOString()
    const { id, ...fields } = data || {}
    const updates: string[] = ['updated_at = ?', 'synced = 0']
    const params: unknown[] = [now]

    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined && allowedUpdateColumns.has(key)) {
        updates.unshift(`${key} = ?`)
        params.unshift(value)
      }
    }

    params.push(id)
    dbRunQueuedEdit(
      `UPDATE ${tableName} SET ${updates.join(', ')} WHERE id = ?`,
      params,
      syncEntityType,
      String(id),
      now
    )

    return dbGet(`SELECT * FROM ${tableName} WHERE id = ?`, [id])
  })

  ipcMain.handle(`${channelPrefix}:delete`, async (_event, id: string) => {
    const now = new Date().toISOString()
    const skipSync = isEntityOwnedByLocalGuest(syncEntityType, id)
    dbTransaction((database) => {
      if (!skipSync) {
        database.run(
          `INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at) VALUES (?, ?, ?, 'delete', 'pending', ?)`,
          [uuidv4(), syncEntityType, id, now]
        )
      }
      database.run(`DELETE FROM ${tableName} WHERE id = ?`, [id])
    })
    return { success: true }
  })
}
