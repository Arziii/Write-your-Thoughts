import { app, dialog, type IpcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateRawSync, inflateRawSync } from 'node:zlib'
import {
  dbAll,
  dbGet,
  dbTransaction,
  exportSanitizedDbBuffer,
  getDbPath,
  initDatabase,
  isValidSqliteBuffer,
  restoreDbBufferSafely,
  saveDb,
  validateSqliteBufferIntegrity,
} from '../database/init'
import { LOCAL_GUEST_EMAIL, LOCAL_GUEST_USER_ID } from '../../shared/localMode'

const MAX_ZIP_ENTRIES = 2000
const MAX_ZIP_ENTRY_BYTES = 64 * 1024 * 1024 // 64 MiB per entry
const MAX_ZIP_TOTAL_BYTES = 512 * 1024 * 1024 // 512 MiB total decompressed archive

export interface ZipArchiveEntry {
  name: string
  data: Uint8Array
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const UUID_JSON_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/i

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) >>> 0 : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function dosDateTime(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear())
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hours = date.getHours()
  const minutes = date.getMinutes()
  const seconds = Math.floor(date.getSeconds() / 2)
  return {
    dosTime: ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f),
    dosDate: (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f),
  }
}

function isSafeArchiveName(name: string): boolean {
  if (!name || name.startsWith('/') || name.startsWith('\\') || name.includes('\\') || name.includes('\0')) {
    return false
  }
  if (/^[a-zA-Z]:/.test(name)) return false
  const parts = name.split('/')
  return parts.every((part) => part !== '' && part !== '.' && part !== '..')
}

export function buildZipBuffer(entries: ZipArchiveEntry[]): Buffer {
  const localChunks: Buffer[] = []
  const centralChunks: Buffer[] = []
  let offset = 0
  const { dosTime, dosDate } = dosDateTime()

  for (const entry of entries) {
    if (!isSafeArchiveName(entry.name)) {
      throw new Error(`Unsafe archive entry name: ${entry.name}`)
    }
    const nameBytes = Buffer.from(entry.name, 'utf8')
    const raw = Buffer.from(entry.data)
    const crc = crc32(raw)
    const deflated = raw.length > 0 ? deflateRawSync(raw) : raw
    const useDeflate = raw.length > 0 && deflated.length < raw.length
    const method = useDeflate ? 8 : 0
    const payload = useDeflate ? deflated : raw

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4) // version needed
    localHeader.writeUInt16LE(0x0800, 6) // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(dosTime, 10)
    localHeader.writeUInt16LE(dosDate, 12)
    localHeader.writeUInt32LE(crc, 14)
    localHeader.writeUInt32LE(payload.length, 18)
    localHeader.writeUInt32LE(raw.length, 22)
    localHeader.writeUInt16LE(nameBytes.length, 26)
    localHeader.writeUInt16LE(0, 28)

    localChunks.push(localHeader, nameBytes, payload)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(0x0800, 8)
    centralHeader.writeUInt16LE(method, 10)
    centralHeader.writeUInt16LE(dosTime, 12)
    centralHeader.writeUInt16LE(dosDate, 14)
    centralHeader.writeUInt32LE(crc, 16)
    centralHeader.writeUInt32LE(payload.length, 20)
    centralHeader.writeUInt32LE(raw.length, 24)
    centralHeader.writeUInt16LE(nameBytes.length, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)

    centralChunks.push(centralHeader, nameBytes)
    offset += localHeader.length + nameBytes.length + payload.length
  }

  const centralDir = Buffer.concat(centralChunks)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDir.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localChunks, centralDir, eocd])
}

export function parseZipBuffer(buffer: Uint8Array): Map<string, Buffer> {
  const buf = Buffer.from(buffer)
  const minOffset = Math.max(0, buf.length - 65557)
  let eocdOffset = -1
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset === -1) throw new Error('Invalid archive: missing ZIP end-of-central-directory record.')

  const entryCount = buf.readUInt16LE(eocdOffset + 10)
  const cdSize = buf.readUInt32LE(eocdOffset + 12)
  const cdOffset = buf.readUInt32LE(eocdOffset + 16)
  if (entryCount > MAX_ZIP_ENTRIES) {
    throw new Error(`Invalid archive: entry count (${entryCount}) exceeds limit of ${MAX_ZIP_ENTRIES}.`)
  }
  if (cdOffset + cdSize > eocdOffset) throw new Error('Invalid archive: corrupt central directory bounds.')

  const files = new Map<string, Buffer>()
  let totalExtractedBytes = 0
  let cursor = cdOffset
  for (let i = 0; i < entryCount; i++) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('Invalid archive: malformed ZIP central directory entry.')
    }
    const method = buf.readUInt16LE(cursor + 10)
    const expectedCrc = buf.readUInt32LE(cursor + 16)
    const compressedSize = buf.readUInt32LE(cursor + 20)
    const uncompressedSize = buf.readUInt32LE(cursor + 24)
    const nameLen = buf.readUInt16LE(cursor + 28)
    const extraLen = buf.readUInt16LE(cursor + 30)
    const commentLen = buf.readUInt16LE(cursor + 32)
    const localOffset = buf.readUInt32LE(cursor + 42)
    if (cursor + 46 + nameLen + extraLen + commentLen > cdOffset + cdSize) {
      throw new Error('Invalid archive: central directory entry exceeds directory bounds.')
    }
    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8')
    cursor += 46 + nameLen + extraLen + commentLen

    if (name.endsWith('/')) continue
    if (!isSafeArchiveName(name)) {
      throw new Error(`Invalid archive: unsafe entry path "${name}".`)
    }
    if (uncompressedSize > MAX_ZIP_ENTRY_BYTES) {
      throw new Error(`Invalid archive: entry "${name}" exceeds the 64 MiB size limit.`)
    }
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`Invalid archive: missing local header for "${name}".`)
    }

    const localNameLen = buf.readUInt16LE(localOffset + 26)
    const localExtraLen = buf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const dataEnd = dataStart + compressedSize
    if (dataEnd > buf.length) throw new Error(`Invalid archive: truncated data for "${name}".`)

    const compressed = buf.subarray(dataStart, dataEnd)
    let data: Buffer
    if (method === 0) {
      if (compressed.length > MAX_ZIP_ENTRY_BYTES) {
        throw new Error(`Invalid archive: entry "${name}" exceeds the 64 MiB size limit.`)
      }
      data = Buffer.from(compressed)
    } else if (method === 8) {
      try {
        data = inflateRawSync(compressed, { maxOutputLength: MAX_ZIP_ENTRY_BYTES })
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') {
          throw new Error(`Invalid archive: decompressed entry "${name}" exceeds the 64 MiB size limit.`)
        }
        throw err
      }
    } else {
      throw new Error(`Unsupported compression method (${method}) for "${name}".`)
    }

    totalExtractedBytes += data.length
    if (totalExtractedBytes > MAX_ZIP_TOTAL_BYTES) {
      throw new Error('Invalid archive: total decompressed size exceeds the 512 MiB limit.')
    }

    if (data.length !== uncompressedSize || crc32(data) !== expectedCrc) {
      throw new Error(`Archive integrity check failed for "${name}".`)
    }
    files.set(name, data)
  }
  return files
}

function isSupportedImageBytes(bytes: Buffer): boolean {
  if (bytes.length < 12) return false
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return true
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return true
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return true
  return false
}

function writeAtomic(targetPath: string, data: Buffer | string): void {
  const pending = `${targetPath}.tmp`
  try {
    writeFileSync(pending, data)
    renameSync(pending, targetPath)
  } finally {
    rmSync(pending, { force: true })
  }
}

export interface ArchiveExportOptions {
  exportedByUserId?: string | null
}

export interface ArchiveTargetUser {
  id: string
  email?: string | null
  username?: string | null
  displayName?: string | null
  avatarUrl?: string | null
}

export function buildWorkspaceArchiveEntries(options?: ArchiveExportOptions): {
  entries: ZipArchiveEntry[]
  mapDataCount: number
  mapImageCount: number
} {
  saveDb()
  const sanitizedDb = exportSanitizedDbBuffer()
  const userDataPath = app.getPath('userData')
  const mapDataDir = join(userDataPath, 'map-data')
  const mapImagesDir = join(userDataPath, 'map-images')
  const themesDir = join(userDataPath, 'themes')
  const themeAssetsDir = join(themesDir, 'assets')

  const entries: ZipArchiveEntry[] = []
  let mapDataCount = 0
  let mapImageCount = 0

  try {
    for (const file of readdirSync(mapDataDir)) {
      if (!UUID_JSON_RE.test(file)) continue
      entries.push({ name: `map-data/${file}`, data: readFileSync(join(mapDataDir, file)) })
      mapDataCount += 1
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
  }

  try {
    for (const file of readdirSync(mapImagesDir)) {
      if (!UUID_RE.test(file)) continue
      entries.push({ name: `map-images/${file}`, data: readFileSync(join(mapImagesDir, file)) })
      mapImageCount += 1
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
  }

  try {
    const customThemesPath = join(themesDir, 'custom-themes.json')
    entries.push({ name: 'themes/custom-themes.json', data: readFileSync(customThemesPath) })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
  }

  try {
    for (const file of readdirSync(themeAssetsDir)) {
      if (!UUID_RE.test(file)) continue
      entries.push({ name: `themes/assets/${file}`, data: readFileSync(join(themeAssetsDir, file)) })
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
  }

  const exportedByUserId =
    typeof options?.exportedByUserId === 'string' && options.exportedByUserId.trim()
      ? options.exportedByUserId.trim()
      : undefined

  const manifest: Record<string, unknown> = {
    format: 'wyt-workspace-archive',
    version: 1,
    appVersion: app.getVersion(),
    exportedAt: new Date().toISOString(),
    counts: { mapDataFiles: mapDataCount, mapImageFiles: mapImageCount },
  }
  if (exportedByUserId) {
    manifest.exportedByUserId = exportedByUserId
  }

  entries.unshift(
    { name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') },
    { name: 'database/write-your-thoughts.db', data: sanitizedDb }
  )

  return { entries, mapDataCount, mapImageCount }
}

export interface RestoreWorkspaceOptions {
  /** Optional override for atomic sidecar writes (used for fault-injection tests). */
  writeSidecarFile?: (targetPath: string, data: Buffer | string) => void
  /** Active profile receiving the restored archive so books/settings remain visible across Local/Cloud switches. */
  targetUser?: ArchiveTargetUser
}

function parseManifestExportedUserId(manifestBytes?: Uint8Array): string | null {
  if (!manifestBytes) return null
  try {
    const parsed = JSON.parse(Buffer.from(manifestBytes).toString('utf8')) as { exportedByUserId?: unknown }
    return typeof parsed?.exportedByUserId === 'string' && parsed.exportedByUserId.trim()
      ? parsed.exportedByUserId.trim()
      : null
  } catch {
    return null
  }
}

function reconcileRestoredDatabaseOwnership(
  targetUser: ArchiveTargetUser,
  preRestoreUser: Record<string, unknown> | undefined,
  exportedByUserId: string | null
): { restoredBooks: number; reassignedBooks: number } {
  const targetId = targetUser.id.trim()
  const isTargetLocalGuest = targetId === LOCAL_GUEST_USER_ID
  const now = new Date().toISOString()

  const bookOwners = dbAll(
    'SELECT DISTINCT user_id FROM books WHERE user_id IS NOT NULL AND user_id != ?',
    [targetId]
  )
    .map((row) => (typeof row.user_id === 'string' ? row.user_id : ''))
    .filter(Boolean)

  const otherUsers = dbAll('SELECT id FROM users WHERE id != ?', [targetId])
    .map((row) => (typeof row.id === 'string' ? row.id : ''))
    .filter(Boolean)

  const targetBookCount = Number(
    (dbGet('SELECT COUNT(*) AS count FROM books WHERE user_id = ?', [targetId]) as { count?: number } | undefined)
      ?.count ?? 0
  )

  let sourceUserIds: string[] = []
  if (isTargetLocalGuest) {
    sourceUserIds = Array.from(new Set([...bookOwners, ...otherUsers]))
  } else if (exportedByUserId && exportedByUserId !== targetId) {
    if (bookOwners.includes(exportedByUserId)) {
      sourceUserIds = [exportedByUserId]
    } else if (targetBookCount === 0 && bookOwners.length > 0) {
      sourceUserIds = bookOwners
    } else if (targetBookCount === 0 && otherUsers.includes(exportedByUserId)) {
      sourceUserIds = [exportedByUserId]
    }
  } else if (!exportedByUserId && targetBookCount === 0 && bookOwners.length > 0) {
    sourceUserIds = bookOwners
  }

  const preferredSourceId =
    (exportedByUserId && sourceUserIds.includes(exportedByUserId) ? exportedByUserId : null) ??
    bookOwners.find((id) => sourceUserIds.includes(id)) ??
    sourceUserIds[0] ??
    null

  let reassignedBooks = 0
  let restoredBooks = 0

  dbTransaction((database) => {
    const existingTargetUser = dbGet('SELECT id FROM users WHERE id = ?', [targetId])
    if (!existingTargetUser) {
      const email =
        targetUser.email?.trim() ||
        (typeof preRestoreUser?.email === 'string' && preRestoreUser.email.trim()) ||
        (isTargetLocalGuest ? LOCAL_GUEST_EMAIL : `${targetId}@local`)
      const username =
        targetUser.username ??
        (typeof preRestoreUser?.username === 'string' ? preRestoreUser.username : null)
      const displayName =
        targetUser.displayName ??
        (typeof preRestoreUser?.display_name === 'string'
          ? preRestoreUser.display_name
          : isTargetLocalGuest
            ? 'Local Writer'
            : null)
      const avatarUrl =
        targetUser.avatarUrl ??
        (typeof preRestoreUser?.avatar_url === 'string' ? preRestoreUser.avatar_url : null)

      database.run(
        `INSERT INTO users (id, email, username, display_name, avatar_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [targetId, email, username, displayName, avatarUrl, now, now]
      )
    }

    if (sourceUserIds.length > 0) {
      const placeholders = sourceUserIds.map(() => '?').join(', ')
      const countRow = dbGet(
        `SELECT COUNT(*) AS count FROM books WHERE user_id IN (${placeholders})`,
        sourceUserIds
      ) as { count?: number } | undefined
      reassignedBooks = Number(countRow?.count ?? 0)

      if (reassignedBooks > 0) {
        database.run(
          `UPDATE chapters SET synced = 0, cloud_id = NULL WHERE book_id IN (SELECT id FROM books WHERE user_id IN (${placeholders}))`,
          sourceUserIds
        )
        database.run(
          `UPDATE books SET user_id = ?, synced = 0, cloud_id = NULL WHERE user_id IN (${placeholders})`,
          [targetId, ...sourceUserIds]
        )
      }

      database.run(
        `UPDATE chapter_versions SET user_id = ? WHERE user_id IN (${placeholders})`,
        [targetId, ...sourceUserIds]
      )

      const targetSettings = dbGet('SELECT id FROM settings WHERE user_id = ? LIMIT 1', [targetId])
      if (!targetSettings) {
        const sourceSettings =
          (preferredSourceId
            ? dbGet('SELECT id FROM settings WHERE user_id = ? LIMIT 1', [preferredSourceId])
            : undefined) ??
          dbGet(`SELECT id FROM settings WHERE user_id IN (${placeholders}) LIMIT 1`, sourceUserIds)
        if (typeof sourceSettings?.id === 'string') {
          database.run('UPDATE settings SET user_id = ? WHERE id = ?', [targetId, sourceSettings.id])
        }
      }
      database.run(`DELETE FROM settings WHERE user_id IN (${placeholders})`, sourceUserIds)

      const targetWs = dbGet('SELECT id, current_book_id FROM workspace_state WHERE user_id = ? LIMIT 1', [targetId])
      const shouldAdoptWorkspaceState =
        !targetWs || (targetBookCount === 0 && reassignedBooks > 0 && !targetWs.current_book_id)
      if (shouldAdoptWorkspaceState) {
        const sourceWs =
          (preferredSourceId
            ? dbGet('SELECT id FROM workspace_state WHERE user_id = ? LIMIT 1', [preferredSourceId])
            : undefined) ??
          dbGet(`SELECT id FROM workspace_state WHERE user_id IN (${placeholders}) LIMIT 1`, sourceUserIds)
        if (typeof sourceWs?.id === 'string') {
          if (typeof targetWs?.id === 'string') {
            database.run('DELETE FROM workspace_state WHERE id = ?', [targetWs.id])
          }
          database.run('UPDATE workspace_state SET user_id = ? WHERE id = ?', [targetId, sourceWs.id])
        }
      }
      database.run(`DELETE FROM workspace_state WHERE user_id IN (${placeholders})`, sourceUserIds)

      database.run('DELETE FROM sync_queue')
      database.run(`DELETE FROM users WHERE id IN (${placeholders})`, sourceUserIds)
    }

    const ensuredSettings = dbGet('SELECT id FROM settings WHERE user_id = ? LIMIT 1', [targetId])
    if (!ensuredSettings) {
      database.run('INSERT INTO settings (id, user_id, created_at) VALUES (?, ?, ?)', [
        randomUUID(),
        targetId,
        now,
      ])
    }

    if (isTargetLocalGuest) {
      database.run('DELETE FROM sync_queue')
    }

    const restoredRow = dbGet(
      'SELECT COUNT(*) AS count FROM books WHERE user_id = ? AND deleted_at IS NULL',
      [targetId]
    ) as { count?: number } | undefined
    restoredBooks = Number(restoredRow?.count ?? 0)
  })

  return { restoredBooks, reassignedBooks }
}

const SIDECAR_DIRS = ['map-data', 'map-images', 'themes'] as const

function snapshotSidecarDirs(userDataPath: string, backupRoot: string): Set<string> {
  const existingDirs = new Set<string>()
  mkdirSync(backupRoot, { recursive: true })
  for (const dirName of SIDECAR_DIRS) {
    const src = join(userDataPath, dirName)
    if (existsSync(src)) {
      existingDirs.add(dirName)
      cpSync(src, join(backupRoot, dirName), { recursive: true })
    }
  }
  return existingDirs
}

function rollbackSidecarDirs(userDataPath: string, backupRoot: string, existingDirs: Set<string>): void {
  for (const dirName of SIDECAR_DIRS) {
    const liveDir = join(userDataPath, dirName)
    rmSync(liveDir, { recursive: true, force: true })
    if (existingDirs.has(dirName)) {
      const backupDir = join(backupRoot, dirName)
      if (existsSync(backupDir)) {
        cpSync(backupDir, liveDir, { recursive: true })
      }
    }
  }
}

export async function restoreWorkspaceArchiveFromBuffer(
  archiveBytes: Uint8Array,
  options?: RestoreWorkspaceOptions
): Promise<{
  restoredBooks: number
  reassignedBooks: number
  restoredMapData: number
  restoredMapImages: number
}> {
  const files = parseZipBuffer(archiveBytes)
  const dbBytes = files.get('database/write-your-thoughts.db')
  if (!dbBytes || !isValidSqliteBuffer(dbBytes)) {
    throw new Error('Archive does not contain a valid SQLite database (database/write-your-thoughts.db).')
  }

  // Validate full SQLite integrity + core schema BEFORE touching disk or sidecar files
  await validateSqliteBufferIntegrity(dbBytes)

  const exportedByUserId = parseManifestExportedUserId(files.get('manifest.json'))
  const targetUser = options?.targetUser?.id?.trim()
    ? { ...options.targetUser, id: options.targetUser.id.trim() }
    : undefined
  let preRestoreUser: Record<string, unknown> | undefined
  if (targetUser) {
    try {
      preRestoreUser = dbGet('SELECT * FROM users WHERE id = ?', [targetUser.id])
    } catch {
      preRestoreUser = undefined
    }
  }

  // Validate all map and theme payloads in memory first — reject malformed entries instead of silently dropping them
  const stagedMapData: Array<{ file: string; data: Buffer }> = []
  const stagedMapImages: Array<{ file: string; data: Buffer }> = []
  let stagedCustomThemes: Buffer | null = null
  const stagedThemeAssets: Array<{ file: string; data: Buffer }> = []
  for (const [name, data] of files.entries()) {
    if (name.startsWith('map-data/')) {
      const file = name.slice('map-data/'.length)
      if (!UUID_JSON_RE.test(file)) {
        throw new Error(`Invalid archive: unexpected map-data entry "${name}".`)
      }
      try {
        const parsed = JSON.parse(data.toString('utf8'))
        if (!Array.isArray(parsed)) {
          throw new Error(`Invalid archive: map-data entry "${name}" is not a JSON array.`)
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('Invalid archive:')) throw err
        throw new Error(`Invalid archive: malformed JSON in "${name}".`)
      }
      stagedMapData.push({ file, data })
    } else if (name.startsWith('map-images/')) {
      const file = name.slice('map-images/'.length)
      if (!UUID_RE.test(file) || !isSupportedImageBytes(data)) {
        throw new Error(`Invalid archive: unsupported or malformed map image "${name}".`)
      }
      stagedMapImages.push({ file, data })
    } else if (name === 'themes/custom-themes.json') {
      try {
        JSON.parse(data.toString('utf8'))
        stagedCustomThemes = data
      } catch {
        throw new Error('Invalid archive: malformed themes/custom-themes.json.')
      }
    } else if (name.startsWith('themes/assets/')) {
      const file = name.slice('themes/assets/'.length)
      if (!UUID_RE.test(file) || !isSupportedImageBytes(data)) {
        throw new Error(`Invalid archive: unsupported or malformed theme asset "${name}".`)
      }
      stagedThemeAssets.push({ file, data })
    }
  }

  const userDataPath = app.getPath('userData')
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const backupRoot = join(userDataPath, `.restore-backup-${stamp}`)
  const stageRoot = join(userDataPath, `.restore-stage-${stamp}`)
  const writeSidecar = options?.writeSidecarFile ?? writeAtomic

  // 1. Stage all new sidecar payloads to disk BEFORE modifying the live DB or live sidecar directories
  let existingSidecars = new Set<string>()
  let sidecarsSnapshotted = false
  let preRestoreDbPath: string | null = null
  let dbReplaced = false

  try {
    mkdirSync(stageRoot, { recursive: true })
    if (stagedCustomThemes || stagedThemeAssets.length > 0) {
      const stageThemeAssetsDir = join(stageRoot, 'themes', 'assets')
      mkdirSync(stageThemeAssetsDir, { recursive: true })
      if (stagedCustomThemes) {
        writeAtomic(join(stageRoot, 'themes', 'custom-themes.json'), stagedCustomThemes)
      }
      for (const { file, data } of stagedThemeAssets) {
        writeAtomic(join(stageThemeAssetsDir, file), data)
      }
    }
    if (stagedMapData.length > 0) {
      const stageMapDataDir = join(stageRoot, 'map-data')
      mkdirSync(stageMapDataDir, { recursive: true })
      for (const { file, data } of stagedMapData) {
        writeAtomic(join(stageMapDataDir, file), data)
      }
    }
    if (stagedMapImages.length > 0) {
      const stageMapImagesDir = join(stageRoot, 'map-images')
      mkdirSync(stageMapImagesDir, { recursive: true })
      for (const { file, data } of stagedMapImages) {
        writeAtomic(join(stageMapImagesDir, file), data)
      }
    }

    // 2. Snapshot existing sidecar folders so any failure during commit can roll back both DB and sidecars
    existingSidecars = snapshotSidecarDirs(userDataPath, backupRoot)
    sidecarsSnapshotted = true

    // 3. Replace SQLite DB (validates & creates pre-restore DB snapshot)
    preRestoreDbPath = await restoreDbBufferSafely(dbBytes)
    dbReplaced = true

    // 3b. Reconcile restored DB ownership with active target user (if specified)
    let restoredBooks = 0
    let reassignedBooks = 0
    if (targetUser) {
      const reconciled = reconcileRestoredDatabaseOwnership(targetUser, preRestoreUser, exportedByUserId)
      restoredBooks = reconciled.restoredBooks
      reassignedBooks = reconciled.reassignedBooks
    } else {
      const countRow = dbGet('SELECT COUNT(*) AS count FROM books WHERE deleted_at IS NULL') as
        | { count?: number }
        | undefined
      restoredBooks = Number(countRow?.count ?? 0)
    }

    // 4. Commit sidecar files into live userData directories (clearing stale pre-restore sidecars first;
    //    existingSidecars was already snapshotted above for atomic rollback on failure)
    const themesDir = join(userDataPath, 'themes')
    const themeAssetsDir = join(themesDir, 'assets')
    const mapDataDir = join(userDataPath, 'map-data')
    const mapImagesDir = join(userDataPath, 'map-images')

    rmSync(themesDir, { recursive: true, force: true })
    rmSync(mapDataDir, { recursive: true, force: true })
    rmSync(mapImagesDir, { recursive: true, force: true })

    if (stagedCustomThemes || stagedThemeAssets.length > 0) {
      mkdirSync(themeAssetsDir, { recursive: true })
      if (stagedCustomThemes) {
        writeSidecar(join(themesDir, 'custom-themes.json'), stagedCustomThemes)
      }
      for (const { file, data } of stagedThemeAssets) {
        writeSidecar(join(themeAssetsDir, file), data)
      }
    }
    for (const { file, data } of stagedMapData) {
      mkdirSync(mapDataDir, { recursive: true })
      writeSidecar(join(mapDataDir, file), data)
    }
    for (const { file, data } of stagedMapImages) {
      mkdirSync(mapImagesDir, { recursive: true })
      writeSidecar(join(mapImagesDir, file), data)
    }

    return {
      restoredBooks,
      reassignedBooks,
      restoredMapData: stagedMapData.length,
      restoredMapImages: stagedMapImages.length,
    }
  } catch (err) {
    // Atomic rollback across sidecar directories AND database
    if (sidecarsSnapshotted) {
      try {
        rollbackSidecarDirs(userDataPath, backupRoot, existingSidecars)
      } catch (sidecarRollbackErr) {
        console.error('[Archive] Failed to roll back sidecar directories:', sidecarRollbackErr)
      }
    }
    if (dbReplaced && preRestoreDbPath && existsSync(preRestoreDbPath)) {
      const liveDbPath = getDbPath()
      if (liveDbPath) {
        try {
          copyFileSync(preRestoreDbPath, liveDbPath)
          await initDatabase()
        } catch (dbRollbackErr) {
          console.error('[Archive] Failed to roll back database after sidecar failure:', dbRollbackErr)
        }
      }
    }
    throw err
  } finally {
    rmSync(stageRoot, { recursive: true, force: true })
    rmSync(backupRoot, { recursive: true, force: true })
  }
}

export function registerArchiveHandlers(ipcMain: IpcMain): void {
  ipcMain.handle('archive:exportWorkspace', async (_event, options?: ArchiveExportOptions) => {
    const today = new Date().toISOString().slice(0, 10)
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export Portable Workspace Backup (.wyt)',
      defaultPath: join(app.getPath('documents'), `write-your-thoughts-backup-${today}.wyt`),
      filters: [{ name: 'Write Your Thoughts Archive', extensions: ['wyt', 'zip'] }],
    })
    if (canceled || !filePath) return { success: false, canceled: true }

    const exportedByUserId =
      typeof options?.exportedByUserId === 'string' && options.exportedByUserId.trim()
        ? options.exportedByUserId.trim()
        : undefined
    const { entries, mapDataCount, mapImageCount } = buildWorkspaceArchiveEntries({ exportedByUserId })
    const zipBuffer = buildZipBuffer(entries)
    writeAtomic(filePath, zipBuffer)
    return {
      success: true,
      filePath,
      bytes: zipBuffer.length,
      mapDataCount,
      mapImageCount,
    }
  })

  ipcMain.handle('archive:importWorkspace', async (_event, options?: { targetUser?: ArchiveTargetUser }) => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Restore Portable Workspace Backup (.wyt)',
      properties: ['openFile'],
      filters: [{ name: 'Write Your Thoughts Archive', extensions: ['wyt', 'zip'] }],
    })
    if (canceled || !filePaths.length) return { success: false, canceled: true }

    const rawTarget = options?.targetUser
    const targetUser =
      rawTarget && typeof rawTarget.id === 'string' && rawTarget.id.trim()
        ? {
            id: rawTarget.id.trim(),
            email: typeof rawTarget.email === 'string' ? rawTarget.email : null,
            username: typeof rawTarget.username === 'string' ? rawTarget.username : null,
            displayName: typeof rawTarget.displayName === 'string' ? rawTarget.displayName : null,
            avatarUrl: typeof rawTarget.avatarUrl === 'string' ? rawTarget.avatarUrl : null,
          }
        : undefined

    const archiveBytes = readFileSync(filePaths[0])
    const result = await restoreWorkspaceArchiveFromBuffer(archiveBytes, { targetUser })
    return { success: true, ...result }
  })
}
