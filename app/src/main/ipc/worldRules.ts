import { IpcMain } from 'electron'
import { registerBookEntityCrud } from './entityCrud'

export const WORLD_RULE_UPDATE_COLUMNS = new Set(['title', 'content', 'sort_order'])

export function registerWorldRulesHandlers(ipcMain: IpcMain): void {
  registerBookEntityCrud(ipcMain, {
    channelPrefix: 'worldRules',
    tableName: 'world_rules',
    syncEntityType: 'world_rules',
    primaryField: 'title',
    includeEmptyContentOnCreate: true,
    orderByClause: 'sort_order ASC, updated_at DESC',
    allowedUpdateColumns: WORLD_RULE_UPDATE_COLUMNS,
  })
}
