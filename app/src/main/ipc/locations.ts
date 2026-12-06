import { IpcMain } from 'electron'
import { registerBookEntityCrud } from './entityCrud'

export const LOCATION_UPDATE_COLUMNS = new Set([
  'name',
  'description',
  'culture',
  'history',
  'notes',
  'image_url',
  'sort_order',
])

export function registerLocationHandlers(ipcMain: IpcMain): void {
  registerBookEntityCrud(ipcMain, {
    channelPrefix: 'locations',
    tableName: 'locations',
    syncEntityType: 'location',
    primaryField: 'name',
    includeEmptyContentOnCreate: false,
    orderByClause: 'sort_order ASC, name ASC',
    allowedUpdateColumns: LOCATION_UPDATE_COLUMNS,
  })
}
