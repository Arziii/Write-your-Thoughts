import { app, type IpcMain } from 'electron'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { THEME_ASSET_LIMIT, THEME_JSON_LIMIT } from '../../shared/themes/types'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function validateAssetUuid(assetId: string): string {
  if (typeof assetId !== 'string' || !UUID_RE.test(assetId)) {
    throw new Error('Invalid theme asset ID.')
  }
  return assetId
}

function getThemesRoot(): string {
  return join(app.getPath('userData'), 'themes')
}

function getAssetsDir(): string {
  return join(getThemesRoot(), 'assets')
}

function assetPath(assetId: string): string {
  return join(getAssetsDir(), validateAssetUuid(assetId))
}

function customThemesPath(): string {
  return join(getThemesRoot(), 'custom-themes.json')
}

function detectImageMime(bytes: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' {
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png'
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg'
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp'
  }
  const gifSig = bytes.toString('ascii', 0, 6)
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') return 'image/gif'
  throw new Error('Choose a valid PNG, JPEG, WebP, or GIF image.')
}

export function saveThemeAssetToDisk(rawBytes: Uint8Array | Buffer): {
  assetId: string
  mime: string
  dataUrl: string
} {
  const bytes = Buffer.from(rawBytes)
  if (!bytes.length) throw new Error('Theme image file is empty.')
  if (bytes.byteLength > THEME_ASSET_LIMIT) {
    throw new Error('Theme image exceeds the 8 MB limit.')
  }
  const mime = detectImageMime(bytes)
  const assetId = randomUUID()
  mkdirSync(getAssetsDir(), { recursive: true })
  const target = assetPath(assetId)
  const tmp = `${target}.tmp`
  writeFileSync(tmp, bytes)
  renameSync(tmp, target)
  const dataUrl = `data:${mime};base64,${bytes.toString('base64')}`
  return { assetId, mime, dataUrl }
}

export function loadThemeAssetFromDisk(assetId: string): string | null {
  try {
    const target = assetPath(assetId)
    const bytes = readFileSync(target)
    const mime = detectImageMime(bytes)
    return `data:${mime};base64,${bytes.toString('base64')}`
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export function deleteThemeAssetFromDisk(assetId: string): void {
  try {
    rmSync(assetPath(assetId), { force: true })
  } catch (error) {
    console.error('Could not delete theme asset:', error)
  }
}

export function loadCustomThemesFromDisk(): string | null {
  try {
    return readFileSync(customThemesPath(), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export function saveCustomThemesToDisk(payload: string): void {
  if (typeof payload !== 'string' || Buffer.byteLength(payload, 'utf8') > THEME_JSON_LIMIT) {
    throw new Error('Custom themes payload exceeds the 5 MB limit.')
  }
  const parsed: unknown = JSON.parse(payload)
  if (!Array.isArray(parsed)) {
    throw new Error('Custom themes payload must be an array.')
  }
  const root = getThemesRoot()
  mkdirSync(root, { recursive: true })
  const target = customThemesPath()
  const tmp = `${target}.tmp`
  writeFileSync(tmp, payload, 'utf8')
  renameSync(tmp, target)
}

export function registerThemeHandlers(ipcMain: IpcMain): void {
  ipcMain.handle('themes:saveAsset', (_event, bytes: Uint8Array) =>
    saveThemeAssetToDisk(bytes)
  )
  ipcMain.handle('themes:loadAsset', (_event, assetId: string) =>
    loadThemeAssetFromDisk(assetId)
  )
  ipcMain.handle('themes:deleteAsset', (_event, assetId: string) =>
    deleteThemeAssetFromDisk(assetId)
  )
  ipcMain.handle('themes:loadCustom', () => loadCustomThemesFromDisk())
  ipcMain.handle('themes:saveCustom', (_event, payload: string) =>
    saveCustomThemesToDisk(payload)
  )
}
