import { IpcMain } from 'electron'
import { registerBookEntityCrud } from './entityCrud'

export const WIKI_UPDATE_COLUMNS = new Set(['title', 'content', 'sort_order'])

export function registerWikiHandlers(ipcMain: IpcMain): void {
  registerBookEntityCrud(ipcMain, {
    channelPrefix: 'wiki',
    tableName: 'wiki',
    syncEntityType: 'wiki',
    primaryField: 'title',
    includeEmptyContentOnCreate: true,
    orderByClause: 'sort_order ASC, updated_at DESC',
    allowedUpdateColumns: WIKI_UPDATE_COLUMNS,
  })
}
