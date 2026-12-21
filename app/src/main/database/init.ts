import initSqlJs, { BindParams, Database, SqlJsStatic } from 'sql.js'
import { app } from 'electron'
import { dirname, join } from 'path'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'fs'
import { randomUUID } from 'node:crypto'

const SQLITE_HEADER = 'SQLite format 3\0'
const MAX_DAILY_BACKUPS = 5
const DAILY_BACKUP_RE = /^wyt-backup-\d{4}-\d{2}-\d{2}\.db$/
const SECRET_KEY_RE = /api_?key|secret|token|password/i

let db: Database | null = null
let dbPath: string = ''
let sqlModule: SqlJsStatic | null = null

export function getDb(): Database {
  if (!db) throw new Error('Database not initialized')
  return db
}

export function getDbPath(): string {
  return dbPath
}

export function isValidSqliteBuffer(buf: Uint8Array): boolean {
  if (!buf || buf.byteLength < SQLITE_HEADER.length) return false
  return Buffer.from(buf.subarray(0, SQLITE_HEADER.length)).toString('utf8') === SQLITE_HEADER
}

function getBackupDir(targetDbPath = dbPath): string {
  const dir = join(dirname(targetDbPath), 'backups')
  mkdirSync(dir, { recursive: true })
  return dir
}

function formatLocalDateStamp(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function createDailyBackupIfNeeded(sourcePath: string): void {
  if (!sourcePath || !existsSync(sourcePath)) return
  try {
    const backupDir = getBackupDir(sourcePath)
    const dailyBackupPath = join(backupDir, `wyt-backup-${formatLocalDateStamp()}.db`)
    if (!existsSync(dailyBackupPath)) {
      copyFileSync(sourcePath, dailyBackupPath)
    }

    const dailyBackups = readdirSync(backupDir)
      .filter((name) => DAILY_BACKUP_RE.test(name))
      .sort()
      .reverse()
    for (const stale of dailyBackups.slice(MAX_DAILY_BACKUPS)) {
      try {
        unlinkSync(join(backupDir, stale))
      } catch (err) {
        console.warn('[Database] Failed to prune old daily backup:', stale, err)
      }
    }
  } catch (err) {
    console.warn('[Database] Could not create daily backup:', err)
  }
}

export function createPreRestoreBackup(): string | null {
  if (!dbPath || !existsSync(dbPath)) return null
  const backupDir = getBackupDir(dbPath)
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = join(backupDir, `pre-restore-${stamp}.db`)
  copyFileSync(dbPath, backupPath)
  return backupPath
}

export function writeDbFileAtomic(buffer: Uint8Array): void {
  if (!dbPath) throw new Error('Database path not initialized')
  if (!isValidSqliteBuffer(buffer)) throw new Error('Invalid SQLite database buffer')
  const tmpPath = `${dbPath}.tmp`
  writeFileSync(tmpPath, Buffer.from(buffer))
  renameSync(tmpPath, dbPath)
}

const REQUIRED_CORE_TABLES = ['users', 'books', 'chapters'] as const

/** Validate full SQLite integrity and required core schema in memory without touching disk or active DB */
export async function validateSqliteBufferIntegrity(buffer: Uint8Array): Promise<void> {
  if (!isValidSqliteBuffer(buffer)) {
    throw new Error('Invalid SQLite database buffer: missing SQLite header.')
  }
  if (!sqlModule) {
    const wasmPath = join(app.getAppPath(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
    sqlModule = await initSqlJs({ locateFile: () => wasmPath })
  }
  let probe: Database | null = null
  try {
    probe = new sqlModule.Database(buffer)
    const integrityStmt = probe.prepare('PRAGMA integrity_check')
    const hasRow = integrityStmt.step()
    const integrityVal = hasRow ? Object.values(integrityStmt.getAsObject())[0] : null
    integrityStmt.free()
    if (integrityVal !== 'ok') {
      throw new Error(`SQLite integrity check failed: ${String(integrityVal ?? 'corrupt')}`)
    }

    const foundTables = new Set<string>()
    const tableStmt = probe.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('users', 'books', 'chapters')"
    )
    while (tableStmt.step()) {
      const row = tableStmt.getAsObject()
      if (typeof row.name === 'string') foundTables.add(row.name)
    }
    tableStmt.free()
    for (const required of REQUIRED_CORE_TABLES) {
      if (!foundTables.has(required)) {
        throw new Error(`Invalid backup database: missing required table "${required}".`)
      }
    }
  } finally {
    probe?.close()
  }
}

/** Validate a restore buffer in memory, snapshot current DB, apply atomically, and rollback on failure */
export async function restoreDbBufferSafely(buffer: Uint8Array): Promise<string | null> {
  const bytes = new Uint8Array(buffer)
  await validateSqliteBufferIntegrity(bytes)
  const preRestorePath = createPreRestoreBackup()
  try {
    writeDbFileAtomic(bytes)
    await initDatabase()
    return preRestorePath
  } catch (err) {
    if (preRestorePath && existsSync(preRestorePath) && dbPath) {
      try {
        copyFileSync(preRestorePath, dbPath)
        await initDatabase()
      } catch (rollbackErr) {
        console.error('[Database] Rollback after failed restore also failed:', rollbackErr)
      }
    }
    throw err
  }
}

function scrubSecretValues(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrubSecretValues)
  if (!value || typeof value !== 'object') return value
  const cleaned: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_KEY_RE.test(key)) continue
    cleaned[key] = scrubSecretValues(entry)
  }
  return cleaned
}

/** Return an in-memory copy of rawBuffer with stored AI API keys/secrets scrubbed and compacted */
export function scrubDbBufferSecrets(rawBuffer: Uint8Array, SQL: SqlJsStatic): Uint8Array {
  const clone = new SQL.Database(rawBuffer)
  try {
    // Overwrite freed B-tree cells with zeros and rebuild pages via VACUUM so no residual secret bytes survive
    clone.run('PRAGMA secure_delete = ON')

    const tableStmt = clone.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'settings'")
    const hasSettings = tableStmt.step()
    tableStmt.free()

    if (hasSettings) {
      const rows: Array<{ id: string; ai_settings: unknown }> = []
      const selectStmt = clone.prepare('SELECT id, ai_settings FROM settings')
      while (selectStmt.step()) {
        const row = selectStmt.getAsObject()
        if (typeof row.id === 'string') {
          rows.push({ id: row.id, ai_settings: row.ai_settings })
        }
      }
      selectStmt.free()

      for (const row of rows) {
        let scrubbedAiSettings = '{}'
        if (typeof row.ai_settings === 'string' && row.ai_settings.trim()) {
          try {
            const parsed = JSON.parse(row.ai_settings)
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              scrubbedAiSettings = JSON.stringify(scrubSecretValues(parsed))
            }
          } catch {
            scrubbedAiSettings = '{}'
          }
        }
        clone.run('UPDATE settings SET ai_api_key = NULL, ai_settings = ? WHERE id = ?', [scrubbedAiSettings, row.id])
      }
    }

    clone.run('VACUUM')
    return clone.export()
  } finally {
    clone.close()
  }
}

let pendingSaveTimer: ReturnType<typeof setTimeout> | null = null
let pendingSaveDirty = false

/** Flush any coalesced pending save immediately to disk. */
export function flushSaveDb(): void {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer)
    pendingSaveTimer = null
  }
  if (pendingSaveDirty) {
    pendingSaveDirty = false
    saveDb()
  }
}

/** Schedule a coalesced disk write (useful for rapid bursts) without losing durability on quit/backup. */
export function scheduleSaveDb(delayMs = 150): void {
  pendingSaveDirty = true
  if (pendingSaveTimer) return
  pendingSaveTimer = setTimeout(() => {
    pendingSaveTimer = null
    if (pendingSaveDirty) {
      pendingSaveDirty = false
      saveDb()
    }
  }, delayMs)
}

export function exportSanitizedDbBuffer(): Uint8Array {
  flushSaveDb()
  const database = getDb()
  if (!sqlModule) throw new Error('SQL module not initialized')
  const raw = database.export()
  database.run('PRAGMA foreign_keys = ON')
  return scrubDbBufferSecrets(raw, sqlModule)
}

/** Persist the in-memory database back to disk atomically while keeping foreign keys enabled */
export function saveDb(): void {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer)
    pendingSaveTimer = null
  }
  pendingSaveDirty = false
  if (!db || !dbPath) return
  const data = db.export()
  // sql.js resets connection PRAGMAs during db.export(); immediately re-enable FKs.
  db.run('PRAGMA foreign_keys = ON')
  const tmpPath = `${dbPath}.tmp`
  writeFileSync(tmpPath, Buffer.from(data))
  renameSync(tmpPath, dbPath)
}

/** Execute multiple statements atomically inside a single SQLite transaction with one disk write. */
export function dbTransaction<T>(fn: (database: Database) => T): T {
  const database = getDb()
  database.run('BEGIN')
  try {
    const result = fn(database)
    database.run('COMMIT')
    saveDb()
    return result
  } catch (error) {
    try {
      database.run('ROLLBACK')
    } catch {
      // Ignore rollback error if transaction already aborted
    }
    throw error
  }
}

/** Execute multiple statements atomically inside a single SQLite transaction with a coalesced disk write. */
export function dbTransactionDeferred<T>(fn: (database: Database) => T, delayMs = 150): T {
  const database = getDb()
  database.run('BEGIN')
  try {
    const result = fn(database)
    database.run('COMMIT')
    scheduleSaveDb(delayMs)
    return result
  } catch (error) {
    try {
      database.run('ROLLBACK')
    } catch {
      // Ignore rollback error if transaction already aborted
    }
    throw error
  }
}

const SYNC_ENTITY_BOOK_TABLES: Record<string, string> = {
  chapter: 'chapters',
  character: 'characters',
  location: 'locations',
  note: 'notes',
  codex: 'codex',
  wiki: 'wiki',
  organizations: 'organizations',
  world_rules: 'world_rules',
}

/** Returns true when the given book is owned by the local-only guest profile (no cloud sync). */
export function isBookOwnedByLocalGuest(bookId: string | null | undefined): boolean {
  if (!bookId) return false
  const row = dbGet('SELECT user_id FROM books WHERE id = ?', [bookId])
  return row?.user_id === 'local-guest'
}

/** Returns true when a syncable entity belongs to the local-only guest profile. */
export function isEntityOwnedByLocalGuest(entityType: string, entityId: string): boolean {
  if (!entityId) return false
  if (entityType === 'book') return isBookOwnedByLocalGuest(entityId)
  if (entityType === 'workspace_state') return entityId === 'local-guest'
  const tableName = SYNC_ENTITY_BOOK_TABLES[entityType]
  if (!tableName) return false
  const row = dbGet(
    `SELECT b.user_id FROM ${tableName} e JOIN books b ON b.id = e.book_id WHERE e.id = ?`,
    [entityId]
  )
  return row?.user_id === 'local-guest'
}

// ── Thin helpers that mimic better-sqlite3's synchronous API ────────

/** Run a statement with no return value, then auto-save */
export function dbRun(sql: string, params?: unknown[]): void {
  const database = getDb()
  database.run(sql, params as BindParams | undefined)
  saveDb()
}

export function dbRunQueuedEdit(sql: string, params: unknown[], entityType: string, entityId: string, now: string, writeRelated?: () => void): void {
  const skipSyncQueue = isEntityOwnedByLocalGuest(entityType, entityId)
  const database = getDb()
  database.run('BEGIN')
  try {
    database.run(sql, params as Parameters<Database['run']>[1])
    if (!database.getRowsModified()) {
      database.run('ROLLBACK')
      return
    }
    if (!skipSyncQueue) {
      database.run("DELETE FROM sync_queue WHERE entity_type = ? AND entity_id = ? AND status = 'pending' AND operation != 'delete'", [entityType, entityId])
      database.run("INSERT INTO sync_queue (id, entity_type, entity_id, operation, status, created_at) VALUES (?, ?, ?, 'update', 'pending', ?)", [randomUUID(), entityType, entityId, now])
    }
    writeRelated?.()
    database.run('COMMIT')
  } catch (error) {
    database.run('ROLLBACK')
    throw error
  }
  saveDb()
}

/** Return the first row as a plain object, or undefined */
export function dbGet(sql: string, params?: unknown[]): Record<string, unknown> | undefined {
  const database = getDb()
  const stmt = database.prepare(sql)
  if (params) stmt.bind(params as BindParams)
  const found = stmt.step()
  const row = found ? (stmt.getAsObject() as Record<string, unknown>) : undefined
  stmt.free()
  return row
}

/** Return all matching rows as plain objects */
export function dbAll(sql: string, params?: unknown[]): Record<string, unknown>[] {
  const database = getDb()
  const stmt = database.prepare(sql)
  if (params) stmt.bind(params as BindParams)
  const rows: Record<string, unknown>[] = []
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as Record<string, unknown>)
  }
  stmt.free()
  return rows
}

// ── Init ─────────────────────────────────────────────────────────────

export async function initDatabase(): Promise<void> {
  const userDataPath = app.getPath('userData')
  const dbDir = join(userDataPath, 'database')
  mkdirSync(dbDir, { recursive: true })
  dbPath = join(dbDir, 'write-your-thoughts.db')

  // sql.js needs its WASM file – locate it from node_modules
  const wasmPath = join(
    app.getAppPath(),
    'node_modules',
    'sql.js',
    'dist',
    'sql-wasm.wasm'
  )

  if (!sqlModule) {
    sqlModule = await initSqlJs({ locateFile: () => wasmPath })
  }
  const SQL = sqlModule

  if (db) {
    db.close()
    db = null
  }

  const dbExisted = existsSync(dbPath)
  if (dbExisted) {
    createDailyBackupIfNeeded(dbPath)
    const fileBuffer = readFileSync(dbPath)
    db = new SQL.Database(fileBuffer)
  } else {
    db = new SQL.Database()
  }

  db.run('PRAGMA foreign_keys = ON')
  const schemaChanged = createTables()
  if (!dbExisted || schemaChanged) {
    saveDb()
  }
}

// ── Schema ────────────────────────────────────────────────────────────

const CURRENT_SCHEMA_VERSION = 2

function createTables(): boolean {
  const database = getDb()
  const versionRow = dbGet('PRAGMA user_version')
  const existingVersion = Number(versionRow?.user_version ?? 0)

  database.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      username TEXT,
      display_name TEXT,
      avatar_url TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS settings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      theme TEXT DEFAULT 'dark',
      accent_color TEXT DEFAULT 'indigo',
      editor_font TEXT DEFAULT 'Georgia',
      font_size INTEGER DEFAULT 16,
      line_spacing REAL DEFAULT 1.8,
      ai_provider TEXT DEFAULT 'openai',
      ai_api_key TEXT,
      ai_settings TEXT DEFAULT '{}',
      ai_style_prompt TEXT DEFAULT '',
      preserve_formatting INTEGER DEFAULT 0,
      autosave_interval INTEGER DEFAULT 3000,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      author_name TEXT DEFAULT '',
      genre TEXT DEFAULT '',
      description TEXT DEFAULT '',
      cover_image TEXT,
      status TEXT DEFAULT 'writing',
      synced INTEGER DEFAULT 0,
      cloud_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      deleted_at TEXT DEFAULT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT DEFAULT '',
      word_count INTEGER DEFAULT 0,
      chapter_order INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0,
      cloud_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS chapter_versions (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL,
      user_id TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      word_count INTEGER DEFAULT 0,
      snapshot_type TEXT DEFAULT 'auto',
      milestone_name TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS workspace_state (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      current_book_id TEXT,
      current_chapter_id TEXT,
      cursor_position INTEGER DEFAULT 0,
      scroll_position INTEGER DEFAULT 0,
      open_tabs TEXT DEFAULT '[]',
      panel_state TEXT DEFAULT '{"sidebarOpen":true,"aiPanelOpen":true}',
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      name TEXT NOT NULL,
      nickname TEXT DEFAULT '',
      age TEXT DEFAULT '',
      gender TEXT DEFAULT '',
      appearance TEXT DEFAULT '',
      personality TEXT DEFAULT '',
      goals TEXT DEFAULT '',
      relationships TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      image_url TEXT,
      sort_order INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS locations (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      culture TEXT DEFAULT '',
      history TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      image_url TEXT,
      sort_order INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  // sql.js resets foreign_keys when exporting the database, so map cleanup also uses triggers.
  database.run(`
    CREATE TABLE IF NOT EXISTS book_maps (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS map_pins (
      map_id TEXT NOT NULL REFERENCES book_maps(id) ON DELETE CASCADE,
      location_id TEXT NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
      x REAL NOT NULL CHECK (x BETWEEN 0 AND 1),
      y REAL NOT NULL CHECK (y BETWEEN 0 AND 1),
      PRIMARY KEY (map_id, location_id)
    );
    CREATE INDEX IF NOT EXISTS map_pins_by_location ON map_pins(location_id);
    CREATE TRIGGER IF NOT EXISTS book_delete_maps AFTER DELETE ON books BEGIN
      DELETE FROM book_maps WHERE book_id = OLD.id;
    END;
    CREATE TRIGGER IF NOT EXISTS map_delete_pins AFTER DELETE ON book_maps BEGIN
      DELETE FROM map_pins WHERE map_id = OLD.id;
    END;
    CREATE TRIGGER IF NOT EXISTS location_delete_pins AFTER DELETE ON locations BEGIN
      DELETE FROM map_pins WHERE location_id = OLD.id;
    END;
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS codex (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS wiki (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS timeline_events (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      event_date TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      story_day INTEGER DEFAULT 1,
      chapter_id TEXT,
      characters_involved TEXT DEFAULT '[]',
      duration_days INTEGER DEFAULT 1,
      notes TEXT DEFAULT '',
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS verse_timeline_events (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      event_date TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      notes TEXT DEFAULT '',
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL,
      content TEXT NOT NULL,
      quote TEXT DEFAULT '',
      resolved INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
    )
  `)

  // --- PHASE 7 User Facing Tables ---
  database.run(`
    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS world_rules (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  // --- PHASE 7 AI Intelligence Layer Tables ---
  database.run(`
    CREATE TABLE IF NOT EXISTS story_bibles (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL UNIQUE,
      global_context TEXT DEFAULT '',
      themes TEXT DEFAULT '',
      indexed_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS character_profiles (
      id TEXT PRIMARY KEY,
      character_id TEXT NOT NULL UNIQUE,
      traits TEXT DEFAULT '',
      personality TEXT DEFAULT '',
      motivations TEXT DEFAULT '',
      speech_style TEXT DEFAULT '',
      indexed_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS location_profiles (
      id TEXT PRIMARY KEY,
      location_id TEXT NOT NULL UNIQUE,
      geography TEXT DEFAULT '',
      history TEXT DEFAULT '',
      culture TEXT DEFAULT '',
      indexed_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS organization_profiles (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL UNIQUE,
      hierarchy TEXT DEFAULT '',
      goals TEXT DEFAULT '',
      relationships TEXT DEFAULT '',
      indexed_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS lore_entries (
      id TEXT PRIMARY KEY,
      codex_id TEXT NOT NULL UNIQUE,
      summary TEXT DEFAULT '',
      facts TEXT DEFAULT '',
      indexed_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (codex_id) REFERENCES codex(id) ON DELETE CASCADE
    )
  `)

  // --- PHASE 8 AI Voice Intelligence Tables ---
  database.run(`
    CREATE TABLE IF NOT EXISTS character_voice_profiles (
      id TEXT PRIMARY KEY,
      character_id TEXT NOT NULL UNIQUE,
      vocabulary TEXT DEFAULT '',
      sentence_length TEXT DEFAULT '',
      formality TEXT DEFAULT '',
      personality TEXT DEFAULT '',
      mood TEXT DEFAULT '',
      emotional_state TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS speech_patterns (
      id TEXT PRIMARY KEY,
      character_id TEXT NOT NULL,
      pattern_description TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS dialogue_samples (
      id TEXT PRIMARY KEY,
      character_id TEXT NOT NULL,
      sample_text TEXT NOT NULL,
      context TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
    )
  `)

  // --- PHASE 9 EMOTIONAL INTELLIGENCE Tables ---
  database.run(`
    CREATE TABLE IF NOT EXISTS chapter_emotions (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL UNIQUE,
      primary_emotion TEXT DEFAULT '',
      secondary_emotion TEXT DEFAULT '',
      intensity INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS scene_emotions (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL,
      scene_description TEXT DEFAULT '',
      primary_emotion TEXT DEFAULT '',
      intensity INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
    )
  `)

  // --- PHASE 10 CONTINUITY ENGINE Tables ---
  database.run(`
    CREATE TABLE IF NOT EXISTS continuity_events (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL,
      description TEXT NOT NULL,
      event_type TEXT DEFAULT 'General',
      entity_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS continuity_warnings (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL,
      warning_description TEXT NOT NULL,
      severity TEXT DEFAULT 'Medium',
      resolved INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
    )
  `)

  // --- PHASE 11 STYLE INTELLIGENCE Tables ---
  database.run(`
    CREATE TABLE IF NOT EXISTS style_profiles (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL UNIQUE,
      sentence_length TEXT DEFAULT '',
      dialogue_ratio TEXT DEFAULT '',
      vocabulary TEXT DEFAULT '',
      tone TEXT DEFAULT '',
      prose_density TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS chapter_metrics (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL UNIQUE,
      sentence_length TEXT DEFAULT '',
      dialogue_ratio TEXT DEFAULT '',
      vocabulary TEXT DEFAULT '',
      tone TEXT DEFAULT '',
      prose_density TEXT DEFAULT '',
      warning TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
    )
  `)
  // --- PHASE 12 RELATIONSHIP INTELLIGENCE Tables ---
  database.run(`
    CREATE TABLE IF NOT EXISTS character_relationships (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      source_character_id TEXT NOT NULL,
      target_character_id TEXT NOT NULL,
      relationship_type TEXT DEFAULT 'Neutral',
      trust_level INTEGER DEFAULT 5,
      affection_level INTEGER DEFAULT 5,
      history TEXT DEFAULT '',
      current_state TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
      FOREIGN KEY (source_character_id) REFERENCES characters(id) ON DELETE CASCADE,
      FOREIGN KEY (target_character_id) REFERENCES characters(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS relationship_events (
      id TEXT PRIMARY KEY,
      relationship_id TEXT NOT NULL,
      chapter_id TEXT,
      event_description TEXT NOT NULL,
      impact_on_trust INTEGER DEFAULT 0,
      impact_on_affection INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (relationship_id) REFERENCES character_relationships(id) ON DELETE CASCADE,
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS relationship_states (
      id TEXT PRIMARY KEY,
      relationship_id TEXT NOT NULL,
      chapter_id TEXT NOT NULL,
      trust_level_at_chapter INTEGER DEFAULT 5,
      affection_level_at_chapter INTEGER DEFAULT 5,
      state_notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (relationship_id) REFERENCES character_relationships(id) ON DELETE CASCADE,
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE,
      UNIQUE(relationship_id, chapter_id)
    )
  `)

  // --- PHASE 13 TIMELINE INTELLIGENCE Tables ---
  database.run(`
    CREATE TABLE IF NOT EXISTS timeline_settings (
      book_id TEXT PRIMARY KEY,
      start_date_string TEXT DEFAULT '',
      calendar_system TEXT DEFAULT 'gregorian',
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS timeline_analyses (
      book_id TEXT PRIMARY KEY,
      input_key TEXT NOT NULL,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  // --- PHASE 14 STORY INTELLIGENCE Tables ---
  database.run(`
    CREATE TABLE IF NOT EXISTS story_analysis (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL UNIQUE,
      fatigue_warning TEXT DEFAULT '',
      repetition_warning TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS arc_analysis (
      id TEXT PRIMARY KEY,
      character_id TEXT NOT NULL,
      book_id TEXT NOT NULL,
      arc_status TEXT DEFAULT '',
      emotional_change TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS pacing_analysis (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL UNIQUE,
      pacing_status TEXT DEFAULT '',
      conflict_density TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS emotion_analysis (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL UNIQUE,
      emotional_flow_status TEXT DEFAULT '',
      warning TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS chapter_statistics (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL UNIQUE,
      repetition_warnings TEXT DEFAULT '',
      scene_density TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
    )
  `)

  // Migrations for existing databases (only run when upgrading from older schema versions)
  if (existingVersion < CURRENT_SCHEMA_VERSION) {
    try {
      database.run(`ALTER TABLE settings ADD COLUMN ai_settings TEXT DEFAULT '{}'`)
    } catch {
      // Column might already exist
    }

    try {
      database.run(`ALTER TABLE settings ADD COLUMN ai_style_prompt TEXT DEFAULT ''`)
    } catch {
      // Column might already exist
    }

    try {
      database.run(`ALTER TABLE settings ADD COLUMN preserve_formatting INTEGER DEFAULT 0`)
    } catch {
      // Column might already exist
    }

    try {
      database.run(`ALTER TABLE books ADD COLUMN author_name TEXT DEFAULT ''`)
    } catch {
      // Column might already exist
    }

    try {
      database.run(`ALTER TABLE books ADD COLUMN deleted_at TEXT DEFAULT NULL`)
    } catch (e: any) {
      if (!e?.message?.includes('duplicate column name')) {
        console.error('Migration error adding books.deleted_at:', e)
      }
    }

    // Phase 13 Migrations for timeline_events
    try {
      database.run(`ALTER TABLE timeline_events ADD COLUMN story_day INTEGER DEFAULT 1`)
    } catch (e: any) {
      if (!e?.message?.includes('duplicate column name')) {
        console.error('Migration error adding story_day:', e)
      }
    }

    try {
      database.run(`ALTER TABLE timeline_events ADD COLUMN chapter_id TEXT`)
    } catch (e: any) {
      if (!e?.message?.includes('duplicate column name')) {
        console.error('Migration error adding chapter_id:', e)
      }
    }

    try {
      database.run(`ALTER TABLE timeline_events ADD COLUMN characters_involved TEXT DEFAULT '[]'`)
    } catch (e: any) {
      if (!e?.message?.includes('duplicate column name')) {
        console.error('Migration error adding characters_involved:', e)
      }
    }

    try {
      database.run(`ALTER TABLE timeline_events ADD COLUMN duration_days INTEGER DEFAULT 1`)
    } catch (e: any) {
      if (!e?.message?.includes('duplicate column name')) {
        console.error('Migration error adding duration_days:', e)
      }
    }

    // Phase 15 Migrations for sort_order
    const tablesWithSortOrder = ['codex', 'characters', 'locations', 'notes', 'organizations', 'world_rules', 'wiki']
    for (const table of tablesWithSortOrder) {
      try {
        database.run(`ALTER TABLE ${table} ADD COLUMN sort_order INTEGER DEFAULT 0`)
      } catch (e: any) {
        if (!e?.message?.includes('duplicate column name')) {
          console.error(`Migration error adding sort_order to ${table}:`, e)
        }
      }
    }
  }

  // Restore sync_queue
  database.run(`
    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      operation TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now'))
    )
  `)

  database.run(`
    CREATE TABLE IF NOT EXISTS reference_page_details (
      kind TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      book_id TEXT NOT NULL,
      details TEXT NOT NULL,
      PRIMARY KEY (kind, entity_id)
    );
    CREATE INDEX IF NOT EXISTS reference_page_details_book ON reference_page_details(book_id);
    CREATE TRIGGER IF NOT EXISTS book_delete_reference_details AFTER DELETE ON books BEGIN
      DELETE FROM reference_page_details WHERE book_id = OLD.id;
    END;
  `)
  const referenceTables = [
    ['organization', 'organizations'], ['world_rule', 'world_rules'], ['codex', 'codex'], ['wiki', 'wiki'], ['note', 'notes'],
  ]
  for (const [kind, table] of referenceTables) {
    database.run(`
      CREATE TRIGGER IF NOT EXISTS ${table}_delete_reference_details AFTER DELETE ON ${table} BEGIN
        DELETE FROM reference_page_details WHERE kind = '${kind}' AND entity_id = OLD.id;
      END;
    `)
  }

  // Migrate chapter_versions table for existing databases
  database.run('CREATE INDEX IF NOT EXISTS sync_queue_entity_status ON sync_queue(entity_type, entity_id, status)')

  try {
    database.run(`ALTER TABLE chapter_versions ADD COLUMN user_id TEXT NOT NULL DEFAULT ''`)
  } catch (e: any) {
    if (!e.message.includes('duplicate column name')) {
      console.error('Migration error adding user_id to chapter_versions:', e)
    }
  }
  
  try {
    database.run(`ALTER TABLE chapter_versions ADD COLUMN word_count INTEGER DEFAULT 0`)
  } catch (e: any) {
    if (!e.message.includes('duplicate column name')) {
      console.error('Migration error adding word_count to chapter_versions:', e)
    }
  }

  try {
    database.run(`ALTER TABLE chapter_versions ADD COLUMN snapshot_type TEXT DEFAULT 'auto'`)
  } catch (e: any) {
    if (!e?.message?.includes('duplicate column name')) {
      console.error('Migration error adding snapshot_type to chapter_versions:', e)
    }
  }

  try {
    database.run(`ALTER TABLE chapter_versions ADD COLUMN milestone_name TEXT`)
  } catch (e: any) {
    if (!e?.message?.includes('duplicate column name')) {
      console.error('Migration error adding milestone_name to chapter_versions:', e)
    }
  }

  // Foreign-key and query hot-path indexes
  database.run(`
    CREATE INDEX IF NOT EXISTS idx_books_user_id ON books(user_id);
    CREATE INDEX IF NOT EXISTS idx_chapters_book_id ON chapters(book_id, chapter_order);
    CREATE INDEX IF NOT EXISTS idx_characters_book_id ON characters(book_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_locations_book_id ON locations(book_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_notes_book_id ON notes(book_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_codex_book_id ON codex(book_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_wiki_book_id ON wiki(book_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_organizations_book_id ON organizations(book_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_world_rules_book_id ON world_rules(book_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_timeline_events_book_id ON timeline_events(book_id, story_day);
    CREATE INDEX IF NOT EXISTS idx_verse_timeline_book_id ON verse_timeline_events(book_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_chapter_versions_chapter_id ON chapter_versions(chapter_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_chapter_versions_user_id ON chapter_versions(user_id);
    CREATE INDEX IF NOT EXISTS idx_comments_chapter_id ON comments(chapter_id);
    CREATE INDEX IF NOT EXISTS idx_char_rel_book_id ON character_relationships(book_id);
    CREATE INDEX IF NOT EXISTS idx_settings_user_id ON settings(user_id);
    CREATE INDEX IF NOT EXISTS idx_workspace_state_user_id ON workspace_state(user_id);
    CREATE INDEX IF NOT EXISTS idx_speech_patterns_character_id ON speech_patterns(character_id);
    CREATE INDEX IF NOT EXISTS idx_dialogue_samples_character_id ON dialogue_samples(character_id);
    CREATE INDEX IF NOT EXISTS idx_continuity_events_chapter_id ON continuity_events(chapter_id);
    CREATE INDEX IF NOT EXISTS idx_continuity_warnings_chapter_id ON continuity_warnings(chapter_id);
    CREATE INDEX IF NOT EXISTS idx_relationship_events_rel_id ON relationship_events(relationship_id);
    CREATE INDEX IF NOT EXISTS idx_arc_analysis_book_id ON arc_analysis(book_id);
    CREATE INDEX IF NOT EXISTS idx_book_maps_book_id ON book_maps(book_id);
    DROP INDEX IF EXISTS book_maps_by_book;
  `)

  // Track schema version for future migrations
  if (existingVersion < CURRENT_SCHEMA_VERSION) {
    database.run(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION}`)
    return true
  }
  return false
}
