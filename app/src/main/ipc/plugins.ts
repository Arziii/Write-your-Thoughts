import { IpcMain, app } from 'electron'
import { isAbsolute, join, relative, resolve, sep } from 'path'
import { readdirSync, readFileSync, writeFileSync, unlinkSync, mkdirSync, existsSync } from 'fs'

export interface PluginInfo {
  id: string
  name: string
  description: string
  version: string
  code: string
  enabled: boolean
}

const PLUGIN_FILENAME_RE = /^[a-z0-9][a-z0-9_-]*\.(js|ts)$/i
const MAX_PLUGIN_BYTES = 256 * 1024

function resolveContainedPluginPath(baseDir: string, filename: string): string | null {
  if (typeof filename !== 'string' || !PLUGIN_FILENAME_RE.test(filename)) {
    return null
  }
  const resolvedBase = resolve(baseDir)
  const resolvedTarget = resolve(resolvedBase, filename)
  const rel = relative(resolvedBase, resolvedTarget)
  if (!rel || rel.startsWith('..') || isAbsolute(rel) || rel.includes(sep) || rel.includes('/') || rel.includes('\\')) {
    return null
  }
  return resolvedTarget
}

let pluginsDir = ''

export function registerPluginHandlers(ipcMain: IpcMain): void {
  pluginsDir = join(app.getPath('userData'), 'plugins')
  if (!existsSync(pluginsDir)) {
    mkdirSync(pluginsDir, { recursive: true })
  }

  ipcMain.handle('plugins:getAll', async () => {
    try {
      const files = readdirSync(pluginsDir).filter((f) => PLUGIN_FILENAME_RE.test(f))
      const plugins: PluginInfo[] = []

      for (const file of files) {
        const filePath = resolveContainedPluginPath(pluginsDir, file)
        if (!filePath) continue
        const code = readFileSync(filePath, 'utf-8')
        plugins.push({
          id: file,
          name: file.replace(/\.(js|ts)$/, ''),
          description: 'Local plugin',
          version: '1.0.0',
          code,
          enabled: true,
        })
      }
      return plugins
    } catch (err) {
      console.error('[Plugins Error]', err)
      return []
    }
  })

  ipcMain.handle('plugins:save', async (_event, data: { name: string; code: string }) => {
    try {
      const safeName = String(data?.name ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
      if (!safeName || !/^[a-z0-9]/.test(safeName)) {
        return { success: false, error: 'Plugin name must include letters or numbers.' }
      }
      if (typeof data?.code !== 'string') {
        return { success: false, error: 'Plugin source code must be a string.' }
      }
      if (Buffer.byteLength(data.code, 'utf-8') > MAX_PLUGIN_BYTES) {
        return { success: false, error: 'Plugin exceeds the 256 KB size limit.' }
      }

      const filename = `${safeName}.js`
      const filePath = resolveContainedPluginPath(pluginsDir, filename)
      if (!filePath) {
        return { success: false, error: 'Invalid plugin filename.' }
      }

      writeFileSync(filePath, data.code, 'utf-8')
      return { success: true, id: filename }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to save plugin.' }
    }
  })

  ipcMain.handle('plugins:delete', async (_event, id: string) => {
    try {
      const filePath = resolveContainedPluginPath(pluginsDir, id)
      if (!filePath) {
        return { success: false, error: 'Invalid plugin identifier.' }
      }
      if (existsSync(filePath)) {
        unlinkSync(filePath)
      }
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to delete plugin.' }
    }
  })
}
