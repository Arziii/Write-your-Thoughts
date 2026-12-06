import { IpcMain } from 'electron'
import { registerBookEntityCrud } from './entityCrud'

export const CODEX_UPDATE_COLUMNS = new Set(['title', 'content', 'sort_order'])

export function registerCodexHandlers(ipcMain: IpcMain): void {
  registerBookEntityCrud(ipcMain, {
    channelPrefix: 'codex',
    tableName: 'codex',
    syncEntityType: 'codex',
    primaryField: 'title',
    includeEmptyContentOnCreate: true,
    orderByClause: 'sort_order ASC, updated_at DESC',
    allowedUpdateColumns: CODEX_UPDATE_COLUMNS,
  })
}
