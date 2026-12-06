import { IpcMain } from 'electron'
import { registerBookEntityCrud } from './entityCrud'

export const ORGANIZATION_UPDATE_COLUMNS = new Set(['title', 'content', 'sort_order'])

export function registerOrganizationsHandlers(ipcMain: IpcMain): void {
  registerBookEntityCrud(ipcMain, {
    channelPrefix: 'organizations',
    tableName: 'organizations',
    syncEntityType: 'organizations',
    primaryField: 'title',
    includeEmptyContentOnCreate: true,
    orderByClause: 'sort_order ASC, updated_at DESC',
    allowedUpdateColumns: ORGANIZATION_UPDATE_COLUMNS,
  })
}
