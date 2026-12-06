import { IpcMain } from 'electron'
import { registerBookEntityCrud } from './entityCrud'

export const NOTE_UPDATE_COLUMNS = new Set(['title', 'content', 'sort_order'])

export function registerNoteHandlers(ipcMain: IpcMain): void {
  registerBookEntityCrud(ipcMain, {
    channelPrefix: 'notes',
    tableName: 'notes',
    syncEntityType: 'note',
    primaryField: 'title',
    includeEmptyContentOnCreate: true,
    orderByClause: 'sort_order ASC, updated_at DESC',
    allowedUpdateColumns: NOTE_UPDATE_COLUMNS,
  })
}
