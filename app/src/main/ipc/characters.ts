import { IpcMain } from 'electron'
import { registerBookEntityCrud } from './entityCrud'

export const CHARACTER_UPDATE_COLUMNS = new Set([
  'name',
  'nickname',
  'age',
  'gender',
  'appearance',
  'personality',
  'goals',
  'relationships',
  'notes',
  'image_url',
  'sort_order',
])

export function registerCharacterHandlers(ipcMain: IpcMain): void {
  registerBookEntityCrud(ipcMain, {
    channelPrefix: 'characters',
    tableName: 'characters',
    syncEntityType: 'character',
    primaryField: 'name',
    includeEmptyContentOnCreate: false,
    orderByClause: 'sort_order ASC, name ASC',
    allowedUpdateColumns: CHARACTER_UPDATE_COLUMNS,
  })
}
