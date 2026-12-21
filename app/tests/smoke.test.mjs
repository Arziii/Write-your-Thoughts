import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import './save-status.test.mjs'
import './voice-capability.test.mjs'
import './import-safety.test.mjs'
import './tutorial-title.test.mjs'
import './workspace-backups.test.mjs'
import './map-hybrid-renderer.test.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const appDir = resolve(__dirname, '..')
const require = createRequire(import.meta.url)
const esbuild = require(join(appDir, 'node_modules/esbuild'))
const initSqlJs = require(join(appDir, 'node_modules/sql.js'))

const tmpRoot = mkdtempSync(join(tmpdir(), 'wyt-smoke-'))
let activeUserData = join(tmpRoot, 'userDataA')
let dbMod
let mapsMod
let archiveMod
let errorLogMod
let atlasPathsMod
let terrainBlendMod
let docParsersMod
let shelfTypesMod
let aiPrefsMod
let optionalToolsMod
let publishingExportMod
let exportDocxMod
let authMod
let grammarStoreMod
let editorPrefsMod
let smartTypographyMod
let manuscriptSearchMod
let dashboardBgMod
let themesMod
let themesIpcMod
let verseTimelineMod
let databaseIpcMod
let booksIpcMod
let chaptersIpcMod
let charactersIpcMod
let locationsIpcMod
let organizationsIpcMod
let worldRulesIpcMod
let codexIpcMod
let relationshipsIpcMod
let sampleWorldMod
let notesIpcMod
let wikiIpcMod
let timelineIpcMod
let pluginsIpcMod
let settingsIpcMod
let optionalToolsIpcMod
let referencePagesIpcMod
let editorIpcMod
let recoveryDraftMod
let storyWikiModelMod
let aiConfigMod
let updaterSharedMod
let updaterMainMod
let chatStudioMod
let aiServiceMod
const openedExternalUrls = []
const openedPaths = []
let safeStorageAvailable = true

before(async () => {
  await Promise.all([
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/database/init.ts')],
      outfile: join(tmpRoot, 'init.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/maps.ts')],
      outfile: join(tmpRoot, 'maps.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/archive.ts')],
      outfile: join(tmpRoot, 'archive.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/utils/errorLog.ts')],
      outfile: join(tmpRoot, 'errorLog.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/components/world/map-editor/atlasPaths.ts')],
      outfile: join(tmpRoot, 'atlasPaths.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/components/world/map-editor/terrainBlend.ts')],
      outfile: join(tmpRoot, 'terrainBlend.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/services/import/documentParsers.ts')],
      outfile: join(tmpRoot, 'docParsers.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/components/dashboard/shelfTypes.ts')],
      outfile: join(tmpRoot, 'shelfTypes.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/stores/aiPreferencesStore.ts')],
      outfile: join(tmpRoot, 'aiPreferencesStore.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/shared/optionalTools.ts')],
      outfile: join(tmpRoot, 'optionalTools.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/shared/publishingExport.ts')],
      outfile: join(tmpRoot, 'publishingExport.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/exportDocx.ts')],
      outfile: join(tmpRoot, 'exportDocx.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/auth.ts')],
      outfile: join(tmpRoot, 'auth.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/stores/grammarStore.ts')],
      outfile: join(tmpRoot, 'grammarStore.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/stores/editorPrefsStore.ts')],
      outfile: join(tmpRoot, 'editorPrefsStore.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/shared/smartTypography.ts')],
      outfile: join(tmpRoot, 'smartTypography.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/shared/manuscriptSearch.ts')],
      outfile: join(tmpRoot, 'manuscriptSearch.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/services/dashboardBackground.ts')],
      outfile: join(tmpRoot, 'dashboardBackground.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/shared/themes/index.ts')],
      outfile: join(tmpRoot, 'themes.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/themes.ts')],
      outfile: join(tmpRoot, 'themesIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/shared/verseTimeline.ts')],
      outfile: join(tmpRoot, 'verseTimeline.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/database.ts')],
      outfile: join(tmpRoot, 'databaseIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/books.ts')],
      outfile: join(tmpRoot, 'booksIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init', './maps'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/chapters.ts')],
      outfile: join(tmpRoot, 'chaptersIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/characters.ts')],
      outfile: join(tmpRoot, 'charactersIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/locations.ts')],
      outfile: join(tmpRoot, 'locationsIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/organizations.ts')],
      outfile: join(tmpRoot, 'organizationsIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/worldRules.ts')],
      outfile: join(tmpRoot, 'worldRulesIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/codex.ts')],
      outfile: join(tmpRoot, 'codexIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/relationships.ts')],
      outfile: join(tmpRoot, 'relationshipsIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/notes.ts')],
      outfile: join(tmpRoot, 'notesIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/wiki.ts')],
      outfile: join(tmpRoot, 'wikiIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/timeline.ts')],
      outfile: join(tmpRoot, 'timelineIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/plugins.ts')],
      outfile: join(tmpRoot, 'pluginsIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/settings.ts')],
      outfile: join(tmpRoot, 'settingsIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/optionalTools.ts')],
      outfile: join(tmpRoot, 'optionalToolsIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', './kokoro', './studioImageServer'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/referencePages.ts')],
      outfile: join(tmpRoot, 'referencePagesIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/ipc/editor.ts')],
      outfile: join(tmpRoot, 'editorIpc.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron', 'sql.js', '../database/init'],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/shared/recoveryDraft.ts')],
      outfile: join(tmpRoot, 'recoveryDraft.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/components/world/storyWikiModel.ts')],
      outfile: join(tmpRoot, 'storyWikiModel.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/services/sampleWorld.ts')],
      outfile: join(tmpRoot, 'sampleWorld.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      plugins: [
        {
          name: 'stub-parchment',
          setup(build) {
            build.onResolve({ filter: /ParchmentMapTools$/ }, () => ({
              path: 'parchment-stub',
              namespace: 'stub',
            }))
            build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
              contents: 'export async function initializeParchmentMap() { return true }',
              loader: 'js',
            }))
          },
        },
      ],
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/services/ai/configuration.ts')],
      outfile: join(tmpRoot, 'aiConfig.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/shared/updater.ts')],
      outfile: join(tmpRoot, 'updaterShared.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/main/updater.ts')],
      outfile: join(tmpRoot, 'updaterMain.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/services/chatStudio.ts')],
      outfile: join(tmpRoot, 'chatStudio.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
    esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/services/aiService.ts')],
      outfile: join(tmpRoot, 'aiService.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
    }),
  ])

  const ipcHandlersForRelationships = new Map()
  const Module = require('node:module')
  const origLoad = Module._load
  Module._load = function (request) {
    if (request === 'sql.js') return initSqlJs
    if (request === 'electron') {
      return {
        app: {
          getVersion: () => '1.0.0',
          getPath: (name) => (name === 'userData' ? activeUserData : tmpRoot),
          getAppPath: () => appDir,
        },
        ipcMain: {
          handle: (ch, fn) => ipcHandlersForRelationships.set(ch, fn),
        },
        dialog: {},
        shell: {
          openExternal: async (url) => {
            openedExternalUrls.push(url)
          },
          openPath: async (p) => {
            openedPaths.push(p)
            return ''
          },
        },
        safeStorage: {
          isEncryptionAvailable: () => safeStorageAvailable,
          encryptString: (plain) => Buffer.from(`mockenc:${plain}`, 'utf8'),
          decryptString: (buf) => {
            const raw = buf.toString('utf8')
            if (!raw.startsWith('mockenc:')) throw new Error('corrupted ciphertext')
            return raw.slice('mockenc:'.length)
          },
        },
      }
    }
    if (request === './kokoro') {
      return {
        isSherpaRuntimeInstalled: () => false,
        getUserKokoroDir: () => join(activeUserData, 'kokoro'),
        resetKokoroEngine: () => {},
        resolveKokoroModelDir: () => null,
      }
    }
    if (request === './studioImageServer') {
      return {
        inspectManagedComfyUI: async () => ({ installed: false, running: false }),
      }
    }
    if (request === '../database/init' && dbMod) return dbMod
    if (request === './maps' && mapsMod) return mapsMod
    if (request === '../components/world/map-editor/ParchmentMapTools') {
      return { initializeParchmentMap: async () => true }
    }
    return origLoad.apply(this, arguments)
  }

  dbMod = require(join(tmpRoot, 'init.cjs'))
  mapsMod = require(join(tmpRoot, 'maps.cjs'))
  archiveMod = require(join(tmpRoot, 'archive.cjs'))
  errorLogMod = require(join(tmpRoot, 'errorLog.cjs'))
  atlasPathsMod = require(join(tmpRoot, 'atlasPaths.cjs'))
  terrainBlendMod = require(join(tmpRoot, 'terrainBlend.cjs'))
  docParsersMod = require(join(tmpRoot, 'docParsers.cjs'))
  shelfTypesMod = require(join(tmpRoot, 'shelfTypes.cjs'))
  aiPrefsMod = require(join(tmpRoot, 'aiPreferencesStore.cjs'))
  optionalToolsMod = require(join(tmpRoot, 'optionalTools.cjs'))
  publishingExportMod = require(join(tmpRoot, 'publishingExport.cjs'))
  exportDocxMod = require(join(tmpRoot, 'exportDocx.cjs'))
  authMod = require(join(tmpRoot, 'auth.cjs'))
  grammarStoreMod = require(join(tmpRoot, 'grammarStore.cjs'))
  editorPrefsMod = require(join(tmpRoot, 'editorPrefsStore.cjs'))
  smartTypographyMod = require(join(tmpRoot, 'smartTypography.cjs'))
  manuscriptSearchMod = require(join(tmpRoot, 'manuscriptSearch.cjs'))
  dashboardBgMod = require(join(tmpRoot, 'dashboardBackground.cjs'))
  themesMod = require(join(tmpRoot, 'themes.cjs'))
  themesIpcMod = require(join(tmpRoot, 'themesIpc.cjs'))
  verseTimelineMod = require(join(tmpRoot, 'verseTimeline.cjs'))
  databaseIpcMod = require(join(tmpRoot, 'databaseIpc.cjs'))
  booksIpcMod = require(join(tmpRoot, 'booksIpc.cjs'))
  chaptersIpcMod = require(join(tmpRoot, 'chaptersIpc.cjs'))
  charactersIpcMod = require(join(tmpRoot, 'charactersIpc.cjs'))
  locationsIpcMod = require(join(tmpRoot, 'locationsIpc.cjs'))
  organizationsIpcMod = require(join(tmpRoot, 'organizationsIpc.cjs'))
  worldRulesIpcMod = require(join(tmpRoot, 'worldRulesIpc.cjs'))
  codexIpcMod = require(join(tmpRoot, 'codexIpc.cjs'))
  relationshipsIpcMod = require(join(tmpRoot, 'relationshipsIpc.cjs'))
  relationshipsIpcMod._handlers = ipcHandlersForRelationships
  sampleWorldMod = require(join(tmpRoot, 'sampleWorld.cjs'))
  notesIpcMod = require(join(tmpRoot, 'notesIpc.cjs'))
  wikiIpcMod = require(join(tmpRoot, 'wikiIpc.cjs'))
  timelineIpcMod = require(join(tmpRoot, 'timelineIpc.cjs'))
  pluginsIpcMod = require(join(tmpRoot, 'pluginsIpc.cjs'))
  settingsIpcMod = require(join(tmpRoot, 'settingsIpc.cjs'))
  optionalToolsIpcMod = require(join(tmpRoot, 'optionalToolsIpc.cjs'))
  referencePagesIpcMod = require(join(tmpRoot, 'referencePagesIpc.cjs'))
  editorIpcMod = require(join(tmpRoot, 'editorIpc.cjs'))
  recoveryDraftMod = require(join(tmpRoot, 'recoveryDraft.cjs'))
  storyWikiModelMod = require(join(tmpRoot, 'storyWikiModel.cjs'))
  aiConfigMod = require(join(tmpRoot, 'aiConfig.cjs'))
  updaterSharedMod = require(join(tmpRoot, 'updaterShared.cjs'))
  updaterMainMod = require(join(tmpRoot, 'updaterMain.cjs'))
  chatStudioMod = require(join(tmpRoot, 'chatStudio.cjs'))
  aiServiceMod = require(join(tmpRoot, 'aiService.cjs'))
})

after(() => {
  try {
    dbMod?.getDb?.()?.close?.()
  } catch {
    // already closed
  }
  rmSync(tmpRoot, { recursive: true, force: true })
})

describe('BETA Smoke Suite', () => {
  it('SQLite keeps PRAGMA foreign_keys = ON after saveDb(), enforces unified timeline_events FKs, and cascades deletes', async () => {
    activeUserData = join(tmpRoot, 'ud-db')
    await dbMod.initDatabase()
    const db = dbMod.getDb()

    assert.equal(dbMod.dbGet('PRAGMA foreign_keys').foreign_keys, 1)
    const fkList = dbMod.dbAll('PRAGMA foreign_key_list(timeline_events)')
    const fkPairs = new Set(fkList.map((row) => `${row.table}:${row.on_delete}`))
    assert.ok(fkPairs.has('books:CASCADE'))
    assert.ok(fkPairs.has('chapters:SET NULL'))

    db.run("INSERT INTO users (id, email) VALUES ('u1', 'author@example.com')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b1', 'u1', 'Smoke Book')")
    db.run("INSERT INTO chapters (id, book_id, title, chapter_order) VALUES ('c1', 'b1', 'Ch 1', 1)")
    db.run("INSERT INTO notes (id, book_id, title) VALUES ('n1', 'b1', 'Lore Note')")
    db.run("INSERT INTO timeline_events (id, book_id, title, chapter_id) VALUES ('t1', 'b1', 'Event 1', 'c1')")
    dbMod.saveDb()

    assert.equal(dbMod.dbGet('PRAGMA foreign_keys').foreign_keys, 1)
    assert.ok(!existsSync(`${dbMod.getDbPath()}.tmp`))

    db.run("DELETE FROM books WHERE id = 'b1'")
    assert.equal(dbMod.dbAll('SELECT id FROM chapters').length, 0)
    assert.equal(dbMod.dbAll('SELECT id FROM notes').length, 0)
    assert.equal(dbMod.dbAll('SELECT id FROM timeline_events').length, 0)

    assert.equal(dbMod.isValidSqliteBuffer(new Uint8Array([1, 2, 3, 4])), false)
  })

  it('scrubs API keys & secrets from cloud SQLite buffers and session error logs without touching live DB', async () => {
    const db = dbMod.getDb()
    db.run(
      "INSERT INTO settings (id, user_id, ai_api_key, ai_settings) VALUES ('s1', 'u1', 'sk-live-local-key', ?)",
      [JSON.stringify({ openai: { apiKey: 'sk-nested-key', model: 'gpt-4o' }, anthropic: { api_key: 'ak-nested' } })]
    )
    dbMod.saveDb()

    const sanitizedBytes = dbMod.exportSanitizedDbBuffer()
    const SQL = await initSqlJs({ locateFile: () => join(appDir, 'node_modules/sql.js/dist/sql-wasm.wasm') })
    const clone = new SQL.Database(sanitizedBytes)
    const stmt = clone.prepare("SELECT ai_api_key, ai_settings FROM settings WHERE id = 's1'")
    stmt.step()
    const row = stmt.getAsObject()
    stmt.free()
    clone.close()

    assert.equal(row.ai_api_key, null)
    const parsed = JSON.parse(row.ai_settings)
    assert.equal(parsed.openai.apiKey, undefined)
    assert.equal(parsed.openai.model, 'gpt-4o')
    assert.equal(parsed.anthropic.api_key, undefined)

    assert.equal(dbMod.dbGet("SELECT ai_api_key FROM settings WHERE id = 's1'").ai_api_key, 'sk-live-local-key')

    const scrubbed = errorLogMod.redactErrorText('Error sk-proj1234567890 AIzaSyTestKey1234567890 Bearer tok_12345 writer@example.com api_key=xyz')
    assert.ok(!scrubbed.includes('sk-proj1234567890'))
    assert.ok(!scrubbed.includes('AIzaSyTestKey1234567890'))
    assert.ok(!scrubbed.includes('tok_12345'))
    assert.ok(!scrubbed.includes('writer@example.com'))
  })

  it('persists and cleans up disk-backed map-data JSON via maps IPC handlers', async () => {
    activeUserData = join(tmpRoot, 'ud-maps')
    await dbMod.initDatabase()
    const handlers = new Map()
    mapsMod.registerMapHandlers({ handle: (ch, fn) => handlers.set(ch, fn) })
    const invoke = (ch, arg) => handlers.get(ch)(null, arg)

    const db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('u1', 'author@example.com')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b1', 'u1', 'Atlas Book')")
    dbMod.saveDb()

    const map = await invoke('maps:create', { bookId: 'b1', name: 'Aethelgard' })
    assert.equal(await invoke('maps:loadFeatures', map.id), null)

    const payload = JSON.stringify([{ id: 'f1', tool: 'Land', name: 'Island', size: 1, angle: 0, points: [{ x: 0.4, y: 0.4 }] }])
    await invoke('maps:saveFeatures', { mapId: map.id, payload })
    assert.equal(await invoke('maps:loadFeatures', map.id), payload)

    assert.throws(() => invoke('maps:saveFeatures', { mapId: map.id, payload: '{"bad":true}' }), /array/)

    await invoke('maps:delete', map.id)
    assert.ok(!existsSync(join(activeUserData, 'map-data', `${map.id}.json`)))
  })

  it('packages and restores portable .wyt ZIP archives securely across workspaces', async () => {
    const dirA = join(tmpRoot, 'ud-arch-a')
    const dirB = join(tmpRoot, 'ud-arch-b')
    activeUserData = dirA
    await dbMod.initDatabase()
    const mapUuid = 'd291a581-78f2-42bb-a2b8-284896bfa438'
    const mapPayload = JSON.stringify([{ id: 'land-1', tool: 'Land', name: 'Bay', size: 1, angle: 0, points: [{ x: 0.2, y: 0.5 }] }])
    const pngStub = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])

    const db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('u1', 'a@b.com')")
    db.run("INSERT INTO settings (id, user_id, ai_api_key) VALUES ('s1', 'u1', 'sk-archive-secret')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b1', 'u1', 'Portable Story')")
    db.run('INSERT INTO book_maps (id, book_id, name) VALUES (?, ?, ?)', [mapUuid, 'b1', 'World Map'])
    dbMod.saveDb()

    mkdirSync(join(dirA, 'map-data'), { recursive: true })
    mkdirSync(join(dirA, 'map-images'), { recursive: true })
    writeFileSync(join(dirA, 'map-data', `${mapUuid}.json`), mapPayload, 'utf8')
    writeFileSync(join(dirA, 'map-images', mapUuid), pngStub)

    const { entries } = archiveMod.buildWorkspaceArchiveEntries()
    const zipBytes = archiveMod.buildZipBuffer(entries)
    assert.throws(() => archiveMod.buildZipBuffer([{ name: '../escape.txt', data: Buffer.from('bad') }]), /Unsafe/)

    activeUserData = dirB
    await dbMod.initDatabase()
    const res = await archiveMod.restoreWorkspaceArchiveFromBuffer(zipBytes)
    assert.equal(res.restoredMapData, 1)
    assert.equal(res.restoredMapImages, 1)
    assert.equal(dbMod.dbGet("SELECT title FROM books WHERE id = 'b1'").title, 'Portable Story')
    assert.equal(dbMod.dbGet("SELECT ai_api_key FROM settings WHERE id = 's1'").ai_api_key, null)
    assert.equal(readFileSync(join(dirB, 'map-data', `${mapUuid}.json`), 'utf8'), mapPayload)
    assert.deepEqual(readFileSync(join(dirB, 'map-images', mapUuid)), pngStub)
  })

  it('computes atlas paths, coastline roughness displacement, and Markdown/HTML parsing', async () => {
    const pts = atlasPathsMod.spline([
      { x: 0.1, y: 0.2 },
      { x: 0.5, y: 0.5 },
      { x: 0.8, y: 0.3 },
    ])
    assert.ok(pts.length > 3)
    const riverPath = atlasPathsMod.riverChannelPath(
      pts,
      atlasPathsMod.pathDefaults('River'),
      (p) => (p.x > atlasPathsMod.atlasWidth * 0.7 ? 'water' : 'dirt')
    )
    assert.ok(riverPath.startsWith('M') && riverPath.includes('Z'))
    assert.equal(atlasPathsMod.terrainFromName('Woodland'), 'forest_trail')
    assert.ok(terrainBlendMod.coastDisplacementScale(20) > terrainBlendMod.coastDisplacementScale(0))

    const parsedDoc = await docParsersMod.parseDocumentBytes(
      Buffer.from('# Chapter 1: Harbor\n\n## Scene 1\n\nA cold mist drifted over the quay.', 'utf8'),
      'harbor.md'
    )
    assert.equal(parsedDoc.format, 'md')
    assert.ok(parsedDoc.html.includes('cold mist drifted over the quay'))
    assert.ok(parsedDoc.wordCount >= 8)
  })

  it('organizes, reconciles, reorders, and safely manages custom dashboard bookshelves', () => {
    const mkBook = (id, title, updated_at) => ({
      id,
      user_id: 'u1',
      title,
      genre: 'Fantasy',
      description: '',
      status: 'writing',
      synced: 0,
      created_at: updated_at,
      updated_at,
    })

    const b1 = mkBook('b1', 'Oldest Tome', '2026-01-01T00:00:00Z')
    const b2 = mkBook('b2', 'Second Tale', '2026-03-01T00:00:00Z')
    const b3 = mkBook('b3', 'Latest Draft', '2026-06-01T00:00:00Z')

    // Initial seed places most recent in Currently Writing and remainder in Library
    let state = shelfTypesMod.createInitialShelfState([b1, b2, b3])
    assert.equal(state.theme, 'global')
    assert.equal(state.viewMode, 'spines')
    assert.deepEqual(state.shelves[0].bookIds, ['b3'])
    assert.deepEqual(state.shelves[1].bookIds, ['b2', 'b1'])

    // Reconcile adds newly created book cleanly and prunes deleted book + deduplicates
    const b4 = mkBook('b4', 'Brand New', '2026-07-01T00:00:00Z')
    const duplicateState = {
      ...state,
      shelves: [
        { id: 'currently-writing', name: 'Currently Writing', bookIds: ['b3', 'b2'] },
        { id: 'library', name: 'Library', bookIds: ['b2', 'deleted-book'], isDefault: true },
      ],
    }
    state = shelfTypesMod.reconcileShelfState(duplicateState, [b2, b3, b4])
    assert.deepEqual(state.shelves[0].bookIds, ['b4', 'b3', 'b2'])
    assert.deepEqual(state.shelves[1].bookIds, [])

    // Add, rename, and move books across shelves + same-shelf reorder
    state = shelfTypesMod.addCustomShelf(state, 'Anthologies')
    assert.equal(state.shelves.length, 3)
    const customShelfId = state.shelves[2].id
    state = shelfTypesMod.renameCustomShelf(state, customShelfId, 'Short Stories')
    assert.equal(state.shelves[2].name, 'Short Stories')

    state = shelfTypesMod.moveBookBetweenShelves(state, 'b4', customShelfId)
    assert.deepEqual(state.shelves[0].bookIds, ['b3', 'b2'])
    assert.deepEqual(state.shelves[2].bookIds, ['b4'])

    // Same-shelf reorder: move index 0 ('b3') after index 1 ('b2') -> ['b2', 'b3']
    state = shelfTypesMod.moveBookBetweenShelves(state, 'b3', 'currently-writing', 2)
    assert.deepEqual(state.shelves[0].bookIds, ['b2', 'b3'])

    // Deleting custom shelf safely relocates 'b4' into default Library shelf
    state = shelfTypesMod.deleteCustomShelf(state, customShelfId)
    assert.equal(state.shelves.length, 2)
    assert.deepEqual(state.shelves[1].bookIds, ['b4'])

    // Deleting down to fewer than 1 shelf is refused
    state = shelfTypesMod.deleteCustomShelf(state, 'currently-writing')
    assert.equal(state.shelves.length, 1)
    const afterBlockedDelete = shelfTypesMod.deleteCustomShelf(state, state.shelves[0].id)
    assert.equal(afterBlockedDelete.shelves.length, 1)
  })

  it('defaults optional AI preferences to AI-Free Mode (OFF) and handles acknowledgment state cleanly', () => {
    assert.deepEqual(aiPrefsMod.parseAIPreferences(null, null), {
      aiEnabled: false,
      warningAcknowledged: false,
    })
    assert.deepEqual(aiPrefsMod.parseAIPreferences('false', 'true'), {
      aiEnabled: false,
      warningAcknowledged: true,
    })
    assert.deepEqual(aiPrefsMod.parseAIPreferences('true', 'true'), {
      aiEnabled: true,
      warningAcknowledged: true,
    })

    const store = aiPrefsMod.useAIPreferencesStore
    assert.equal(store.getState().aiEnabled, false)
    assert.equal(store.getState().warningAcknowledged, false)

    store.getState().acknowledgeWarningAndEnable()
    assert.equal(store.getState().aiEnabled, true)
    assert.equal(store.getState().warningAcknowledged, true)

    store.getState().setAiEnabled(false)
    assert.equal(store.getState().aiEnabled, false)
    assert.equal(store.getState().warningAcknowledged, true)
  })

  it('validates Ollama tags, parses streaming pull progress, and formats download sizes', () => {
    assert.equal(optionalToolsMod.isValidOllamaModelTag('llama3.2:3b'), true)
    assert.equal(optionalToolsMod.isValidOllamaModelTag('hf.co/bartowski/Llama-3.2:Q4_K_M'), true)
    assert.equal(optionalToolsMod.isValidOllamaModelTag(''), false)
    assert.equal(optionalToolsMod.isValidOllamaModelTag('../evil'), false)
    assert.equal(optionalToolsMod.isValidOllamaModelTag('llama3 && rm -rf /'), false)

    assert.equal(optionalToolsMod.formatDownloadBytes(0), '0 B')
    assert.equal(optionalToolsMod.formatDownloadBytes(512), '512 B')
    assert.equal(optionalToolsMod.formatDownloadBytes(2048), '2 KB')
    assert.equal(optionalToolsMod.formatDownloadBytes(346_030_080), '330.0 MB')

    assert.deepEqual(
      optionalToolsMod.parseOllamaPullProgressLine('{"status":"downloading","completed":50,"total":200}'),
      { status: 'downloading', completed: 50, total: 200, percent: 25 }
    )
    assert.deepEqual(
      optionalToolsMod.parseOllamaPullProgressLine('{"error":"pull model manifest: file does not exist"}'),
      { status: 'error', error: 'pull model manifest: file does not exist' }
    )
    assert.equal(optionalToolsMod.parseOllamaPullProgressLine('not-json'), null)
  })

  it('escapes HTML, formats Shunn manuscript headers/word counts, and safely cleans manuscript HTML', () => {
    assert.equal(publishingExportMod.escapeHtml('Salt & <Ash> "2"'), 'Salt &amp; &lt;Ash&gt; &quot;2&quot;')
    assert.equal(publishingExportMod.formatRoundedWordCount(62438), 'About 62,400 words')
    assert.equal(publishingExportMod.formatRoundedWordCount(850), 'About 850 words')
    assert.equal(
      publishingExportMod.buildRunningHeader('Arzi Vern', 'The Lanterns of Oakhaven', true),
      'VERN / THE LANTERNS OF OAKHAVEN'
    )

    // Must NOT delete dialogue matching a substring of the chapter title ("Storm." in "The Storm").
    const keptDialogue = publishingExportMod.cleanManuscriptHTML(
      '<p>Storm.</p><p>The wind tore at the shutters.</p>',
      'The Storm',
      'asterisks'
    )
    assert.ok(keptDialogue.includes('Storm.'))
    assert.ok(keptDialogue.includes('The wind tore at the shutters.'))

    // Must strip duplicated exact heading and convert blank-line / *** / <hr> breaks safely.
    const cleaned = publishingExportMod.cleanManuscriptHTML(
      '<h1>The Storm</h1><p>First line.</p><p></p><p>&nbsp;</p><p>Second scene.</p><p>***</p><hr /><p>Third scene.</p>',
      'The Storm',
      'hash'
    )
    assert.equal(cleaned.includes('<h1>The Storm</h1>'), false)
    assert.equal((cleaned.match(/class="scene-break"/g) || []).length, 3)
    assert.ok(cleaned.includes('>#<'))
  })

  it('builds valid OOXML DOCX archives with Title Page, TOC, Heading1 chapters, and Shunn running headers', async () => {
    const sampleChapters = [
      {
        title: 'Chapter 1: Harbor Mist',
        content:
          '<h1>Chapter 1: Harbor Mist</h1><p>Lanterns swayed over the quay with <strong>bold</strong> resolve and <em>quiet</em> dread.</p><p>***</p><p>Later that night the bell rang.</p>',
      },
      {
        title: 'Chapter 2: The Sea Gate',
        content: '<p>Dawn broke pale over Salt &amp; Ash.</p><h2>Docks</h2><p>Anchors lifted.</p>',
      },
    ]

    const docsBuf = await exportDocxMod.buildDocxBuffer({
      title: 'The Lanterns of Oakhaven',
      subtitle: 'Book One',
      authorName: 'Arzi Vern',
      publisher: 'Oakhaven Press',
      chapters: sampleChapters,
      options: {
        format: 'docx',
        preset: 'docs_editing',
        includeTitlePage: true,
        includeToc: true,
        copyrightNotice: 'Copyright © 2026 Arzi Vern',
        dedication: 'For readers everywhere.',
        aboutAuthor: 'Writes fantasy worlds.',
      },
    })

    const docsZip = archiveMod.parseZipBuffer(docsBuf)
    const docsXml = docsZip.get('word/document.xml')?.toString('utf8') || ''
    const stylesXml = docsZip.get('word/styles.xml')?.toString('utf8') || ''
    assert.ok(docsXml.includes('The Lanterns of Oakhaven'))
    assert.ok(docsXml.includes('TABLE OF CONTENTS'))
    assert.ok(docsXml.includes('Copyright © 2026 Arzi Vern'))
    assert.ok(docsXml.includes('For readers everywhere.'))
    assert.ok(docsXml.includes('Chapter 1: Harbor Mist'))
    assert.ok(docsXml.includes('Lanterns swayed over the quay'))
    assert.ok(docsXml.includes('Chapter 2: The Sea Gate'))
    assert.ok(docsXml.includes('About the Author'))
    assert.ok(docsXml.includes('w:pStyle w:val="Heading1"'))
    assert.ok(docsXml.includes('w:pageBreakBefore'))
    assert.ok(stylesXml.includes('w:styleId="Heading1"'))

    const shunnBuf = await exportDocxMod.buildDocxBuffer({
      title: 'The Lanterns of Oakhaven',
      authorName: 'Arzi Vern',
      chapters: sampleChapters,
      options: {
        format: 'docx',
        preset: 'shunn_manuscript',
        contactInfo: 'Arzi Vern\n123 Ink St',
        includeTitlePage: true,
        includeToc: false,
        includeEndMark: true,
      },
    })

    const shunnZip = archiveMod.parseZipBuffer(shunnBuf)
    const shunnDocXml = shunnZip.get('word/document.xml')?.toString('utf8') || ''
    const headerEntries = [...shunnZip.entries()]
      .filter(([name]) => /^word\/header\d*\.xml$/.test(name))
      .map(([, buf]) => buf.toString('utf8'))
      .join('\n')
    assert.ok(shunnDocXml.includes('123 Ink St'))
    assert.ok(shunnDocXml.includes('THE LANTERNS OF OAKHAVEN'))
    assert.ok(shunnDocXml.includes('by Arzi Vern'))
    assert.ok(shunnDocXml.includes('###'))
    assert.ok(headerEntries.includes('VERN / THE LANTERNS OF OAKHAVEN'))
  })

  it('counts and migrates local-guest books and chapter versions cleanly into a cloud user account', async () => {
    activeUserData = join(tmpRoot, 'ud-guest-migrate')
    await dbMod.initDatabase()
    const db = dbMod.getDb()

    db.run("INSERT INTO users (id, email, display_name) VALUES ('local-guest', 'local@device', 'Local Writer')")
    db.run("INSERT INTO users (id, email, display_name) VALUES ('u-cloud', 'writer@example.com', 'Cloud Writer')")
    db.run("INSERT INTO books (id, user_id, title, synced) VALUES ('b-local-1', 'local-guest', 'Offline Novel', 1)")
    db.run("INSERT INTO chapters (id, book_id, title, content, word_count, chapter_order) VALUES ('c-local-1', 'b-local-1', 'Ch 1', '<p>Draft</p>', 1, 0)")
    db.run("INSERT INTO chapter_versions (id, chapter_id, user_id, content, word_count, snapshot_type) VALUES ('v-local-1', 'c-local-1', 'local-guest', '<p>Draft</p>', 1, 'auto')")
    dbMod.saveDb()

    assert.equal(authMod.countGuestBooksInDb(), 1)
    assert.throws(() => authMod.migrateGuestBooksInDb('local-guest'), /cloud account/i)
    assert.throws(() => authMod.migrateGuestBooksInDb('missing-user'), /not found/i)

    const result = authMod.migrateGuestBooksInDb('u-cloud')
    assert.deepEqual(result, { migratedBooks: 1, migratedVersions: 1 })
    assert.equal(authMod.countGuestBooksInDb(), 0)

    const migratedBook = dbMod.dbGet("SELECT user_id, synced FROM books WHERE id = 'b-local-1'")
    assert.equal(migratedBook.user_id, 'u-cloud')
    assert.equal(migratedBook.synced, 0)

    const migratedVersion = dbMod.dbGet("SELECT user_id FROM chapter_versions WHERE id = 'v-local-1'")
    assert.equal(migratedVersion.user_id, 'u-cloud')
  })

  it('extracts unique Story-Bible lore tokens and defaults Harper grammar preferences cleanly', () => {
    const defaults = grammarStoreMod.parseGrammarPreferences(null, null, null, null)
    assert.equal(defaults.enabled, true)
    assert.equal(defaults.dialect, 'American')
    assert.deepEqual(defaults.ignoredRules, [])
    assert.deepEqual(defaults.customWordsByBook, {})

    const words = grammarStoreMod.collectBookLoreWords({
      characters: [{ name: 'Kaelen Vane-Storm', nickname: 'Kael' }],
      locations: [{ name: 'Oakhaven Harbor' }],
      organizations: [{ title: 'Order of the Silver Lantern!' }],
      worldRules: [{ title: 'Aetherflux Binding' }],
      codex: [{ title: 'Starstone (Rare)' }],
      wiki: [{ title: 'Oakhaven Archive' }],
    })

    assert.ok(words.includes('Kaelen'))
    assert.ok(words.includes('Vane-Storm'))
    assert.ok(words.includes('Kael'))
    assert.ok(words.includes('Oakhaven'))
    assert.ok(words.includes('Aetherflux'))
    assert.ok(words.includes('Starstone'))
    assert.equal(words.filter((w) => w === 'Oakhaven').length, 1)
  })

  it('validates editor drafting preferences, smart typography replacements, and whole-word find patterns (EDIT-002)', () => {
    const defaults = editorPrefsMod.parseEditorPrefs(null)
    assert.deepEqual(defaults, {
      paragraphStyle: 'spaced',
      pageWidth: 'comfortable',
      smartTypography: true,
      typewriterMode: false,
    })

    const corrupted = editorPrefsMod.parseEditorPrefs('{bad-json')
    assert.deepEqual(corrupted, defaults)

    const valid = editorPrefsMod.parseEditorPrefs(JSON.stringify({
      paragraphStyle: 'indented',
      pageWidth: 'narrow',
      smartTypography: false,
      typewriterMode: true,
    }))
    assert.deepEqual(valid, {
      paragraphStyle: 'indented',
      pageWidth: 'narrow',
      smartTypography: false,
      typewriterMode: true,
    })

    assert.deepEqual(smartTypographyMod.resolveSmartTypographyInput('word-', '-'), {
      replaceCharsBefore: 1,
      replacement: '—',
    })
    assert.equal(smartTypographyMod.resolveSmartTypographyInput('-', '-'), null)
    assert.deepEqual(smartTypographyMod.resolveSmartTypographyInput('Wait..', '.'), {
      replaceCharsBefore: 2,
      replacement: '…',
    })
    assert.deepEqual(smartTypographyMod.resolveSmartTypographyInput('He said ', '"'), {
      replaceCharsBefore: 0,
      replacement: '“',
    })
    assert.deepEqual(smartTypographyMod.resolveSmartTypographyInput('“Hello', '"'), {
      replaceCharsBefore: 0,
      replacement: '”',
    })
    assert.deepEqual(smartTypographyMod.resolveSmartTypographyInput('don', "'"), {
      replaceCharsBefore: 0,
      replacement: '’',
    })
    assert.deepEqual(smartTypographyMod.resolveSmartTypographyInput('—', '"'), {
      replaceCharsBefore: 0,
      replacement: '“',
    })

    const wholeCat = new RegExp(manuscriptSearchMod.buildEditorFindPattern('cat', { wholeWord: true }), 'gui')
    assert.equal(Array.from('the cat, a caterpillar, and cat.'.matchAll(wholeCat)).length, 2)

    const wholeAccented = new RegExp(manuscriptSearchMod.buildEditorFindPattern('Élan', { wholeWord: true }), 'gu')
    assert.equal(Array.from('Pure Élan and ÉlanVital'.matchAll(wholeAccented)).length, 1)

    const escaped = new RegExp(manuscriptSearchMod.buildEditorFindPattern('v1.0 (draft)?'), 'gui')
    assert.equal(Array.from('See v1.0 (draft)? yes'.matchAll(escaped)).length, 1)
  })

  it('resolves Dashboard background storage keys and explicit reset-to-default overrides cleanly (UI-007)', () => {
    assert.equal(dashboardBgMod.dashboardCoverStorageKey('u-1'), 'dashboardCover_u-1')
    assert.equal(
      dashboardBgMod.resolveDashboardCover('data:image/jpeg;base64,abc', 'https://cdn.example.com/cloud.jpg'),
      'data:image/jpeg;base64,abc'
    )
    assert.equal(
      dashboardBgMod.resolveDashboardCover('', 'https://cdn.example.com/cloud.jpg'),
      ''
    )
    assert.equal(
      dashboardBgMod.resolveDashboardCover(null, 'https://cdn.example.com/cloud.jpg'),
      'https://cdn.example.com/cloud.jpg'
    )
    assert.equal(dashboardBgMod.resolveDashboardCover(null, null), '')
  })

  it('provides 9 offline themes with light & dark WCAG AA palettes, safe JSON validation, and cloud scrubbing (THEME-001)', () => {
    assert.equal(themesMod.BUILT_IN_THEMES.length, 9)

    for (const theme of themesMod.BUILT_IN_THEMES) {
      for (const mode of ['light', 'dark']) {
        const palette = theme.palettes[mode]
        const report = themesMod.evaluatePaletteContrast(palette)
        assert.ok(
          report.inkOnPaper >= 4.5,
          `${theme.id}.${mode} inkOnPaper contrast ${report.inkOnPaper.toFixed(2)} < 4.5`
        )
        assert.ok(
          report.inkOnDesk >= 4.5,
          `${theme.id}.${mode} inkOnDesk contrast ${report.inkOnDesk.toFixed(2)} < 4.5`
        )
        assert.ok(
          report.accentTextOnAccent >= 4.5,
          `${theme.id}.${mode} accentTextOnAccent contrast ${report.accentTextOnAccent.toFixed(2)} < 4.5`
        )
      }
      if (theme.textures.preset !== 'none') {
        const uri = themesMod.getTextureDataUri(
          theme.textures.preset,
          'dark',
          theme.palettes.dark.secondaryAccent
        )
        assert.ok(uri.startsWith('url("data:image/svg+xml,'))
      }
    }

    const exported = themesMod.serializeThemeForExport(themesMod.BUILT_IN_THEMES[1])
    const imported = themesMod.validateAndNormalizeTheme(exported)
    assert.equal(imported.ok, true)
    assert.equal(imported.theme.builtIn, false)
    assert.equal(imported.theme.name, 'Ancient Chronicle')
    assert.equal(imported.theme.baseThemeId, 'ancient-chronicle')
    assert.equal(imported.theme.components.frameStyle, 'chapter-ornament')
    assert.equal(imported.theme.textures.preset, 'parchment')

    const badJson = themesMod.validateAndNormalizeTheme('{not valid json')
    assert.equal(badJson.ok, false)

    const parsedEvil = JSON.parse(exported)
    parsedEvil.textures.customTextureDataUrl = 'javascript:alert(1)'
    parsedEvil.textures.customBackgroundDataUrl = 'https://evil.example.com/bg.png'
    parsedEvil.components.borderRadius = 999
    const sanitized = themesMod.validateAndNormalizeTheme(parsedEvil)
    assert.equal(sanitized.ok, true)
    assert.equal(sanitized.theme.textures.customTextureDataUrl, undefined)
    assert.equal(sanitized.theme.textures.customBackgroundDataUrl, undefined)
    assert.equal(sanitized.theme.components.borderRadius, 20)

    const scrubbedCloud = themesMod.sanitizeThemesForCloudSync({
      activeThemeId: 'ancient-chronicle',
      mode: 'dark',
      syncEditorFont: true,
      syncBookshelfTheme: true,
      mapTheme: { chromeTheme: 'cartographer-dark', isolateMapArtwork: true },
      customThemes: [
        {
          ...imported.theme,
          textures: {
            preset: 'custom',
            opacity: 0.4,
            backgroundOpacity: 0.3,
            customTextureAssetId: '11111111-1111-4111-8111-111111111111',
            customBackgroundDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
          },
        },
      ],
    })
    assert.equal(scrubbedCloud.customThemes[0].textures.customTextureAssetId, undefined)
    assert.equal(scrubbedCloud.customThemes[0].textures.customBackgroundDataUrl, undefined)
    assert.equal(scrubbedCloud.customThemes[0].textures.preset, 'none')
  })

  it('persists, validates, and cleans up custom theme disk assets and theme JSON in userData (THEME-001)', () => {
    activeUserData = join(tmpRoot, 'ud-themes-ipc')
    mkdirSync(activeUserData, { recursive: true })

    assert.throws(() => themesIpcMod.saveThemeAssetToDisk(Buffer.from('not-an-image')), /valid PNG, JPEG, WebP, or GIF/i)

    const tinyPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ])
    const saved = themesIpcMod.saveThemeAssetToDisk(tinyPng)
    assert.ok(/^[0-9a-f-]{36}$/i.test(saved.assetId))
    assert.equal(saved.mime, 'image/png')
    assert.ok(saved.dataUrl.startsWith('data:image/png;base64,'))

    const loaded = themesIpcMod.loadThemeAssetFromDisk(saved.assetId)
    assert.equal(loaded, saved.dataUrl)

    themesIpcMod.deleteThemeAssetFromDisk(saved.assetId)
    assert.equal(themesIpcMod.loadThemeAssetFromDisk(saved.assetId), null)

    const payload = JSON.stringify([themesMod.BUILT_IN_THEMES[2]])
    themesIpcMod.saveCustomThemesToDisk(payload)
    assert.equal(themesIpcMod.loadCustomThemesFromDisk(), payload)
  })

  it('wires Ancient Chronicle SVG ornaments via data-URI CSS custom properties without fragile relative URLs (THEME-004)', () => {
    const rendererSrc = join(appDir, 'src', 'renderer', 'src')
    const flourishPath = join(rendererSrc, 'styles', 'chronicle-flourish.svg')
    const cornerPath = join(rendererSrc, 'styles', 'chronicle-corner.svg')
    const ornamentsTsPath = join(rendererSrc, 'styles', 'chronicleOrnaments.ts')
    const mainTsxPath = join(rendererSrc, 'main.tsx')
    const indexCssPath = join(rendererSrc, 'index.css')

    assert.equal(existsSync(flourishPath), true)
    assert.equal(existsSync(cornerPath), true)
    assert.equal(existsSync(ornamentsTsPath), true)

    const flourishSvg = readFileSync(flourishPath, 'utf8')
    const cornerSvg = readFileSync(cornerPath, 'utf8')
    assert.match(flourishSvg, /<svg[^>]+viewBox=/)
    assert.match(cornerSvg, /<svg[^>]+viewBox=/)

    const ornamentsTs = readFileSync(ornamentsTsPath, 'utf8')
    assert.match(ornamentsTs, /chronicle-flourish\.svg\?raw/)
    assert.match(ornamentsTs, /chronicle-corner\.svg\?raw/)
    assert.match(ornamentsTs, /--theme-chronicle-flourish-mask/)
    assert.match(ornamentsTs, /--theme-chronicle-corner-mask/)

    const mainTsx = readFileSync(mainTsxPath, 'utf8')
    assert.match(mainTsx, /import ['"]\.\/styles\/chronicleOrnaments['"]/)

    const indexCss = readFileSync(indexCssPath, 'utf8')
    assert.match(indexCss, /var\(--theme-ornament-flourish-mask/)
    assert.match(indexCss, /var\(--theme-ornament-corner-mask/)
    assert.equal(/url\(['"]?\.\/styles\/chronicle-/.test(indexCss), false)
  })

  it('gives each atmospheric built-in preset distinct illustrated SVGs and round-trips ornamentMotif safely (THEME-005)', () => {
    const ornamentedIds = [
      'ancient-chronicle',
      'dark-academia',
      'midnight-kingdom',
      'elven-sanctuary',
      'celestial-archive',
      'crimson-empire',
      'oceanic-kingdom',
    ]
    const seenMotifs = new Set()
    const rendererSrc = join(appDir, 'src', 'renderer', 'src')
    const indexCss = readFileSync(join(rendererSrc, 'index.css'), 'utf8')

    for (const id of ornamentedIds) {
      const theme = themesMod.BUILT_IN_THEMES.find((t) => t.id === id)
      assert.ok(theme, `Missing built-in theme ${id}`)
      assert.equal(theme.components.decorativeFrames, true)
      assert.equal(theme.components.frameStyle, 'chapter-ornament')
      const motif = themesMod.resolveThemeOrnamentMotif(theme)
      assert.equal(seenMotifs.has(motif), false, `Duplicate ornament motif ${motif}`)
      seenMotifs.add(motif)

      const flourishFile =
        motif === 'chronicle'
          ? join(rendererSrc, 'styles', 'chronicle-flourish.svg')
          : join(rendererSrc, 'styles', 'ornaments', `${motif}-flourish.svg`)
      const cornerFile =
        motif === 'chronicle'
          ? join(rendererSrc, 'styles', 'chronicle-corner.svg')
          : join(rendererSrc, 'styles', 'ornaments', `${motif}-corner.svg`)
      assert.equal(existsSync(flourishFile), true, `Missing flourish SVG for ${motif}`)
      assert.equal(existsSync(cornerFile), true, `Missing corner SVG for ${motif}`)
      assert.match(readFileSync(flourishFile, 'utf8'), /<svg[^>]+viewBox=/)
      assert.match(readFileSync(cornerFile, 'utf8'), /<svg[^>]+viewBox=/)
      assert.ok(indexCss.includes(`[data-ornament-motif='${motif}']`), `Missing CSS rule for ${motif}`)
    }

    for (const plainId of ['current-default', 'minimal-writer']) {
      const plain = themesMod.BUILT_IN_THEMES.find((t) => t.id === plainId)
      assert.equal(plain.components.decorativeFrames, false)
      assert.equal(plain.components.frameStyle, 'none')
    }

    const exportedCelestial = JSON.parse(
      themesMod.serializeThemeForExport(themesMod.BUILT_IN_THEMES.find((t) => t.id === 'celestial-archive'))
    )
    exportedCelestial.components.ornamentMotif = 'oceanic'
    const roundTrip = themesMod.validateAndNormalizeTheme(exportedCelestial)
    assert.equal(roundTrip.ok, true)
    assert.equal(roundTrip.theme.components.ornamentMotif, 'oceanic')

    exportedCelestial.components.ornamentMotif = 'invalid-motif'
    const fallbackTrip = themesMod.validateAndNormalizeTheme(exportedCelestial)
    assert.equal(fallbackTrip.ok, true)
    assert.equal(fallbackTrip.theme.components.ornamentMotif, 'celestial')
  })

  it('extends theme frames, corners, and chrome app-wide while isolating Focus Mode and Map Studio (THEME-006)', () => {
    const rendererSrc = join(appDir, 'src', 'renderer', 'src')
    const overlayPath = join(rendererSrc, 'components', 'ui', 'ThemeFrameOverlay.tsx')
    assert.equal(existsSync(overlayPath), true)

    const overlaySrc = readFileSync(overlayPath, 'utf8')
    assert.match(overlaySrc, /export function ThemeFrameOverlay/)
    assert.match(overlaySrc, /export function ThemeMiniFlourish/)
    assert.match(overlaySrc, /aria-hidden="true"/)

    const appLayoutSrc = readFileSync(join(rendererSrc, 'layouts', 'AppLayout.tsx'), 'utf8')
    assert.match(appLayoutSrc, /theme-app-shell/)
    assert.match(appLayoutSrc, /data-focus-mode=/)
    assert.match(appLayoutSrc, /data-map-editor-focused=/)

    const titleBarSrc = readFileSync(join(rendererSrc, 'components', 'ui', 'TitleBar.tsx'), 'utf8')
    assert.match(titleBarSrc, /theme-titlebar/)

    const sidebarSrc = readFileSync(join(rendererSrc, 'components', 'layout', 'Sidebar.tsx'), 'utf8')
    assert.match(sidebarSrc, /theme-sidebar/)
    assert.equal(sidebarSrc.includes("'DM Sans'"), false)

    for (const relPath of [
      join('components', 'ui', 'Modal.tsx'),
      join('pages', 'workspace', 'Dashboard.tsx'),
      join('components', 'editor', 'RichEditor.tsx'),
      join('pages', 'workspace', 'EditorView.tsx'),
      join('components', 'world', 'CharacterManager.tsx'),
      join('components', 'world', 'LocationManager.tsx'),
      join('components', 'world', 'ReferencePageEditor.tsx'),
      join('pages', 'settings', 'SettingsPage.tsx'),
      join('pages', 'workspace', 'ChatStudioPage.tsx'),
    ]) {
      const src = readFileSync(join(rendererSrc, relPath), 'utf8')
      assert.match(src, /ThemeFrameOverlay/, `Missing ThemeFrameOverlay wiring in ${relPath}`)
    }

    const indexCss = readFileSync(join(rendererSrc, 'index.css'), 'utf8')
    assert.match(indexCss, /\.theme-app-shell/)
    assert.match(indexCss, /\.theme-frame-overlay/)
    assert.match(indexCss, /\.theme-mini-flourish/)
    assert.match(indexCss, /\.theme-titlebar/)
    assert.match(indexCss, /\.theme-sidebar/)
    assert.match(indexCss, /\[data-focus-mode='true'\]\s+\.theme-frame-overlay/)
    assert.match(indexCss, /\[data-map-editor-focused='true'\]\s+\.theme-frame-overlay/)
    assert.match(indexCss, /\.map-studio-shell\s+\.theme-frame-overlay/)

    const bookMapsSrc = readFileSync(join(rendererSrc, 'components', 'world', 'map-editor', 'BookMaps.tsx'), 'utf8')
    assert.equal(bookMapsSrc.includes('ThemeFrameOverlay'), false)
  })

  it('round-trips Date Card Timeline metadata, sanitizes art, computes branching curves, and whitelists IPC updates (TIME-001)', () => {
    // 1. Legacy plain-text notes preserved verbatim with safe defaults
    const legacy = verseTimelineMod.parseVerseCardMeta('First Age reckoning before the schism.')
    assert.equal(legacy.plainNotes, 'First Age reckoning before the schism.')
    assert.equal(legacy.ribbon, 'olive')
    assert.equal(legacy.vignette, 'lantern')
    assert.equal(legacy.x, null)
    assert.equal(legacy.connections.length, 0)

    // 2. Serialization round-trip + unsafe customImage rejection + safe data URI acceptance
    const serialized = verseTimelineMod.serializeVerseCardMeta({
      subtitle: 'MONDAY',
      x: 240,
      y: 190,
      rotation: -7,
      ribbon: 'gold',
      vignette: 'scroll',
      customImage: 'data:image/png;base64,iVBORw0KGgo=',
      connections: [
        { targetId: 'c2', label: 'Lead' },
        { targetId: 'c2', label: 'Duplicate ignored' },
      ],
      linkedEntities: [{ id: 'ch-1', type: 'chapter', label: 'Prologue' }],
      plainNotes: 'Keep lantern secret.',
    })
    const parsed = verseTimelineMod.parseVerseCardMeta(serialized)
    assert.equal(parsed.subtitle, 'MONDAY')
    assert.equal(parsed.x, 240)
    assert.equal(parsed.y, 190)
    assert.equal(parsed.rotation, -7)
    assert.equal(parsed.ribbon, 'gold')
    assert.equal(parsed.vignette, 'scroll')
    assert.equal(parsed.customImage, 'data:image/png;base64,iVBORw0KGgo=')
    assert.deepEqual(parsed.connections, [{ targetId: 'c2', label: 'Lead' }])
    assert.deepEqual(parsed.linkedEntities, [{ id: 'ch-1', type: 'chapter', label: 'Prologue' }])
    assert.equal(parsed.plainNotes, 'Keep lantern secret.')

    const unsafe = verseTimelineMod.parseVerseCardMeta(
      JSON.stringify({
        __wytCardV: 1,
        customImage: 'javascript:alert(1)',
        rotation: 99,
        ribbon: 'invalid-ribbon',
      })
    )
    assert.equal(unsafe.customImage, undefined)
    assert.equal(unsafe.rotation, 16)
    assert.equal(unsafe.ribbon, 'olive')

    // 3. Auto-layout & organic cubic Bezier branch curve
    const sampleItems = [
      { id: 'c1', meta: verseTimelineMod.parseVerseCardMeta(verseTimelineMod.serializeVerseCardMeta({ connections: [{ targetId: 'c2' }, { targetId: 'c3' }] })) },
      { id: 'c2', meta: verseTimelineMod.parseVerseCardMeta('') },
      { id: 'c3', meta: verseTimelineMod.parseVerseCardMeta('') },
    ]
    const layout = verseTimelineMod.computeAutoLayout(sampleItems)
    assert.ok(Number.isFinite(layout.c1.x) && Number.isFinite(layout.c2.x) && Number.isFinite(layout.c3.x))
    assert.notEqual(layout.c2.y, layout.c3.y)

    const curve = verseTimelineMod.computeBranchCurve(
      { x: layout.c1.x, y: layout.c1.y },
      { x: layout.c2.x, y: layout.c2.y }
    )
    assert.match(curve.path, /^M\s+[\d.-]+\s+[\d.-]+\s+C\s+/)
    assert.ok(Number.isFinite(curve.midX) && Number.isFinite(curve.midY))

    // 4. Connection cleanup when card deleted
    const cleaned = verseTimelineMod.removeConnectionsToTarget(sampleItems[0].meta, 'c2')
    assert.deepEqual(cleaned.connections, [{ targetId: 'c3' }])

    // 5. IPC column whitelist in verseTimeline.ts
    const ipcSrc = readFileSync(join(appDir, 'src', 'main', 'ipc', 'verseTimeline.ts'), 'utf8')
    assert.match(ipcSrc, /VERSE_TIMELINE_UPDATE_COLUMNS/)
  })

  it('fills upright book spines with full-bleed cover art, wraps vertical titles cleanly, renders tapered 3D top pages, places previews below all shelves, and isolates popover z-index (UI-008 / SHELF-003 / SHELF-005)', () => {
    const dashDir = join(appDir, 'src', 'renderer', 'src', 'components', 'dashboard')
    const bookOnShelfSrc = readFileSync(join(dashDir, 'BookOnShelf.tsx'), 'utf8')
    const shelfRowSrc = readFileSync(join(dashDir, 'ShelfRow.tsx'), 'utf8')
    const dashCss = readFileSync(join(appDir, 'src', 'renderer', 'src', 'pages', 'workspace', 'Dashboard.css'), 'utf8')

    assert.match(bookOnShelfSrc, /function spineTitleClass/)
    assert.match(bookOnShelfSrc, /function BookTopPages/)
    assert.match(bookOnShelfSrc, /shelf-book-top-pages/)
    assert.match(bookOnShelfSrc, /popoverPlacement = 'bottom'/)
    assert.match(bookOnShelfSrc, /pointer-events-none absolute inset-0 h-full w-full object-cover/)
    assert.equal(bookOnShelfSrc.includes('h-6 w-6 overflow-hidden rounded-[3px]'), false)
    assert.equal(bookOnShelfSrc.includes('whitespace-nowrap font-serif'), false)
    assert.match(shelfRowSrc, /shelf-section/)
    assert.match(shelfRowSrc, /popoverPlacement="bottom"/)
    assert.match(shelfRowSrc, /has-\[\.shelf-book:hover\]:z-40/)
    assert.match(dashCss, /\.shelf-book-top-pages/)
    assert.match(dashCss, /\.shelf-section,\r?\n\.shelf-row-wrap\s*\{\r?\n\s*isolation:\s*isolate;/)
    assert.match(dashCss, /\.shelf-section:has\(\.shelf-book:hover\)/)

    const shelfTypesSrc = readFileSync(join(dashDir, 'shelfTypes.ts'), 'utf8')
    const dashboardSrc = readFileSync(join(appDir, 'src', 'renderer', 'src', 'pages', 'workspace', 'Dashboard.tsx'), 'utf8')
    assert.match(shelfTypesSrc, /export type ShelfThemeId = 'global' \| 'oak' \| 'walnut' \| 'studio' \| 'slate'/)
    assert.match(shelfTypesSrc, /export function resolveShelfTheme/)
    assert.match(dashboardSrc, /resolveShelfTheme\(shelfState\.theme/)
    assert.match(dashboardSrc, /bookshelf-theme-frame/)
    assert.match(dashboardSrc, /theme-dashboard-content[^"]*pb-32/)
    assert.match(dashCss, /\.bookshelf-backwall\[data-global-shelf='true'\]::before/)
  })

  it('hides all AI-dependent controls across Chronology, Profiles, Map Draft, Search, and Intelligence views in AI-Free Mode (AI-004)', () => {
    const rendererSrc = join(appDir, 'src', 'renderer', 'src')
    const gatedFiles = [
      join('components', 'world', 'SidebarTimeline.tsx'),
      join('components', 'world', 'CharacterManager.tsx'),
      join('components', 'world', 'LocationManager.tsx'),
      join('components', 'world', 'LocationSummaryPanel.tsx'),
      join('components', 'world', 'StoryIntelligenceView.tsx'),
      join('components', 'world', 'map-editor', 'MapDraftImportModal.tsx'),
      join('components', 'ui', 'SearchModal.tsx'),
    ]
    for (const relPath of gatedFiles) {
      const src = readFileSync(join(rendererSrc, relPath), 'utf8')
      assert.match(src, /useAIPreferencesStore/, `Expected useAIPreferencesStore guard in ${relPath}`)
      assert.match(src, /aiEnabled/, `Expected aiEnabled check in ${relPath}`)
    }
  })

  it('provides 6 starter map presets with SVG preview wiring in BookMaps (MAP-002)', () => {
    const mapDir = join(appDir, 'src', 'renderer', 'src', 'components', 'world', 'map-editor')
    const presetsSrc = readFileSync(join(mapDir, 'mapStarterPresets.ts'), 'utf8')
    const bookMapsSrc = readFileSync(join(mapDir, 'BookMaps.tsx'), 'utf8')
    const parchmentSrc = readFileSync(join(mapDir, 'ParchmentMapTools.tsx'), 'utf8')

    for (const presetId of ['open-ocean', 'continental-realm', 'archipelago', 'twin-continents', 'inland-sea', 'river-peninsula']) {
      assert.ok(presetsSrc.includes(`'${presetId}'`), `Missing starter map preset ${presetId}`)
    }
    assert.match(bookMapsSrc, /MAP_STARTER_PRESETS/)
    assert.match(bookMapsSrc, /StarterPresetPreview/)
    assert.match(parchmentSrc, /buildStarterFeatures\(starter\)/)
  })

  it('supports Word/ISO/Book/Custom trim sizes and paginates Title, TOC, and Chapters into distinct preview pages (PUB-002)', () => {
    for (const id of ['letter', 'legal', 'executive', 'tabloid', 'a3', 'a4', 'a5', 'a6', 'b5', 'b6', '6x9', '5.5x8.5', '5.25x8', '5x8', '4.25x6.87', '6.14x9.21', '7x10', '8.5x8.5', 'custom']) {
      assert.ok(publishingExportMod.TRIM_SIZES[id], `Missing trim size ${id}`)
    }
    const customSpec = publishingExportMod.resolveTrimSizeSpec('custom', 5.83, 8.27)
    assert.equal(customSpec.widthIn, 5.83)
    assert.equal(customSpec.heightIn, 8.27)
    const clampedSpec = publishingExportMod.resolveTrimSizeSpec('custom', 1, 99)
    assert.equal(clampedSpec.widthIn, 3)
    assert.equal(clampedSpec.heightIn, 20)

    const paginatorSrc = readFileSync(
      join(appDir, 'src', 'renderer', 'src', 'components', 'export', 'exportPaginator.ts'),
      'utf8'
    )
    const exportModalSrc = readFileSync(
      join(appDir, 'src', 'renderer', 'src', 'components', 'export', 'ExportModal.tsx'),
      'utf8'
    )
    assert.match(paginatorSrc, /export function paginateExportPreview/)
    assert.match(exportModalSrc, /paginateExportPreview\(/)
    assert.match(exportModalSrc, /Document Sizes \(Word & ISO\)/)
    assert.match(exportModalSrc, /Print Book Trims \(KDP & Trade\)/)
    assert.match(exportModalSrc, /Publishing Standards \(Recommended\)/)
    assert.equal(exportModalSrc.includes('Output Format'), false)
    assert.equal(publishingExportMod.isPublishingStandardFont('Garamond'), true)
    assert.equal(publishingExportMod.isPublishingStandardFont('Inter'), false)
    assert.ok(publishingExportMod.PUBLISHER_FONTS.length >= 18)

    const exportIpcSrc = readFileSync(join(appDir, 'src', 'main', 'ipc', 'export.ts'), 'utf8')
    assert.match(exportIpcSrc, /@page cover/)
    assert.match(exportIpcSrc, /object-fit:\s*cover/)
  })

  it('portals Modal to document.body and structures Sidebar into Book Actions, Story Studios, Story Bible, and Calendar (UI-011)', () => {
    const rendererSrc = join(appDir, 'src', 'renderer', 'src')
    const modalSrc = readFileSync(join(rendererSrc, 'components', 'ui', 'Modal.tsx'), 'utf8')
    const sidebarSrc = readFileSync(join(rendererSrc, 'components', 'layout', 'Sidebar.tsx'), 'utf8')
    const entityTreeSrc = readFileSync(join(rendererSrc, 'components', 'world', 'EntityTree.tsx'), 'utf8')
    const chapterTreeSrc = readFileSync(join(rendererSrc, 'components', 'chapters', 'ChapterTree.tsx'), 'utf8')

    assert.match(modalSrc, /createPortal\(modalContent,\s*document\.body\)/)
    assert.match(modalSrc, /z-\[130\]/)
    assert.match(sidebarSrc, /aria-label="Book actions"/)
    assert.match(sidebarSrc, /Story Studios/)
    assert.match(sidebarSrc, /Story Bible/)
    assert.match(sidebarSrc, /Calendar/)
    assert.match(entityTreeSrc, /group\/sec/)
    assert.match(chapterTreeSrc, /group\/sec/)
  })

  it('recovers from cloud schema drift / FK ordering and surfaces sync errors in CloudSyncStatus (SYNC-001)', () => {
    const rendererSrc = join(appDir, 'src', 'renderer', 'src')
    const syncServiceSrc = readFileSync(join(rendererSrc, 'services', 'syncService.ts'), 'utf8')
    const cloudSyncStoreSrc = readFileSync(join(rendererSrc, 'stores', 'cloudSyncStore.ts'), 'utf8')
    const cloudSyncStatusSrc = readFileSync(join(rendererSrc, 'components', 'ui', 'CloudSyncStatus.tsx'), 'utf8')

    assert.match(syncServiceSrc, /export function extractMissingColumnFromPostgrestError/)
    assert.match(syncServiceSrc, /export function getSyncEntityPriority/)
    assert.match(syncServiceSrc, /export function isSyncRowOwnedByGuest/)
    assert.match(syncServiceSrc, /export function formatSyncError/)
    assert.match(syncServiceSrc, /async function upsertCloudRowResilient/)
    assert.match(syncServiceSrc, /isSyncRowOwnedByGuest\(task\.entity_type,\s*task\.entity_id,\s*localRow,\s*parentBookUserId\)/)
    assert.match(syncServiceSrc, /isLocalGuestId\(task\.entity_id\)/)
    assert.match(syncServiceSrc, /supabase\.auth\.refreshSession\(\)/)
    assert.match(syncServiceSrc, /error\?\.code === '23503'/)
    assert.match(syncServiceSrc, /lastError:\s*result\.success \? null :/)

    assert.match(cloudSyncStoreSrc, /lastError:\s*string \| null/)
    assert.match(cloudSyncStatusSrc, /createPortal\(/)
    assert.match(cloudSyncStatusSrc, /Last sync error/)
    assert.match(cloudSyncStatusSrc, /\{lastError\}/)
  })

  it('preserves child records during cloud/entity upserts and handles conflicts & pending deletes cleanly (S1-2 / BL-002 / A01)', async () => {
    activeUserData = join(tmpRoot, 'ud-s1-upsert')
    await dbMod.initDatabase()
    const db = dbMod.getDb()

    const handlers = new Map()
    databaseIpcMod.registerDatabaseHandlers({ handle: (ch, fn) => handlers.set(ch, fn) })
    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)

    db.run("INSERT INTO users (id, email) VALUES ('u1', 'author@example.com')")
    db.run("INSERT INTO books (id, user_id, title, created_at, updated_at) VALUES ('b1', 'u1', 'Original Book', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')")
    db.run("INSERT INTO chapters (id, book_id, title, content, word_count, chapter_order, updated_at) VALUES ('c1', 'b1', 'Chapter 1', '<p>Hello</p>', 1, 0, '2026-01-01T00:00:00.000Z')")
    db.run("INSERT INTO chapter_versions (id, chapter_id, user_id, content, word_count, snapshot_type) VALUES ('v1', 'c1', 'u1', '<p>Hello</p>', 1, 'milestone')")
    db.run("INSERT INTO comments (id, chapter_id, content) VALUES ('cm1', 'c1', 'Keep this note')")
    db.run("INSERT INTO characters (id, book_id, name) VALUES ('char1', 'b1', 'Lyra')")
    db.run("INSERT INTO locations (id, book_id, name) VALUES ('loc1', 'b1', 'Harbor')")
    db.run("INSERT INTO book_maps (id, book_id, name) VALUES ('map1', 'b1', 'Coast Map')")
    db.run("INSERT INTO map_pins (map_id, location_id, x, y) VALUES ('map1', 'loc1', 0.4, 0.5)")
    db.run("INSERT INTO organizations (id, book_id, title) VALUES ('org1', 'b1', 'Guild')")
    db.run("INSERT INTO reference_page_details (kind, entity_id, book_id, details) VALUES ('organizations', 'org1', 'b1', '{\"fields\":{\"seat\":\"Harbor\"}}')")
    dbMod.saveDb()

    // 1. Cloud update to existing book must NOT cascade-delete children
    const bookUpsert = await invoke('database:upsertCloudRow', {
      entityType: 'book',
      row: { id: 'b1', user_id: 'u1', title: 'Updated From Cloud', updated_at: '2026-02-01T00:00:00.000Z' },
    })
    assert.deepEqual(bookUpsert, { inserted: true, conflict: false })
    const updatedBook = dbMod.dbGet("SELECT title, created_at FROM books WHERE id = 'b1'")
    assert.equal(updatedBook.title, 'Updated From Cloud')
    assert.equal(updatedBook.created_at, '2026-01-01T00:00:00.000Z')
    assert.equal(dbMod.dbGet("SELECT COUNT(*) AS n FROM chapters WHERE book_id = 'b1'").n, 1)
    assert.equal(dbMod.dbGet("SELECT COUNT(*) AS n FROM characters WHERE book_id = 'b1'").n, 1)
    assert.equal(dbMod.dbGet("SELECT COUNT(*) AS n FROM book_maps WHERE book_id = 'b1'").n, 1)
    assert.equal(dbMod.dbGet("SELECT COUNT(*) AS n FROM map_pins WHERE map_id = 'map1'").n, 1)
    assert.equal(dbMod.dbGet("SELECT COUNT(*) AS n FROM reference_page_details WHERE entity_id = 'org1'").n, 1)

    // 2. Entity upsert on chapter must preserve chapter_versions and comments
    const chapUpsert = await invoke('database:upsertEntityRow', {
      entityType: 'chapter',
      row: { id: 'c1', book_id: 'b1', title: 'Chapter 1 Cloud', content: '<p>Updated</p>', word_count: 1, chapter_order: 0, updated_at: '2026-02-01T00:00:00.000Z' },
    })
    assert.equal(chapUpsert, true)
    assert.equal(dbMod.dbGet("SELECT COUNT(*) AS n FROM chapter_versions WHERE chapter_id = 'c1'").n, 1)
    assert.equal(dbMod.dbGet("SELECT COUNT(*) AS n FROM comments WHERE chapter_id = 'c1'").n, 1)

    // 3. Idempotent repeat payload
    const repeat = await invoke('database:upsertCloudRow', {
      entityType: 'book',
      row: { id: 'b1', user_id: 'u1', title: 'Updated From Cloud', updated_at: '2026-02-01T00:00:00.000Z' },
    })
    assert.deepEqual(repeat, { inserted: true, conflict: false })
    assert.equal(dbMod.dbGet("SELECT COUNT(*) AS n FROM books WHERE id = 'b1'").n, 1)

    // 4. Pending local edit + newer cloud row creates conflict copy without deleting local children
    db.run("INSERT INTO sync_queue (id, entity_type, entity_id, operation, status) VALUES ('sq1', 'book', 'b1', 'update', 'pending')")
    const conflictRes = await invoke('database:upsertCloudRow', {
      entityType: 'book',
      row: { id: 'b1', user_id: 'u1', title: 'Remote Edit', updated_at: '2026-03-01T00:00:00.000Z' },
    })
    assert.deepEqual(conflictRes, { inserted: true, conflict: true })
    assert.equal(dbMod.dbGet("SELECT title FROM books WHERE id = 'b1'").title, 'Updated From Cloud')
    assert.equal(dbMod.dbGet("SELECT COUNT(*) AS n FROM books WHERE id LIKE 'b1_conflict_%'").n, 1)

    // 5. Pending local delete prevents remote resurrection
    db.run("DELETE FROM sync_queue")
    db.run("DELETE FROM characters WHERE id = 'char1'")
    db.run("INSERT INTO sync_queue (id, entity_type, entity_id, operation, status) VALUES ('sq-del', 'character', 'char1', 'delete', 'pending')")
    const delRes = await invoke('database:upsertCloudRow', {
      entityType: 'character',
      row: { id: 'char1', book_id: 'b1', name: 'Zombie Lyra', updated_at: '2026-04-01T00:00:00.000Z' },
    })
    assert.deepEqual(delRes, { inserted: false, conflict: false })
    assert.equal(dbMod.dbGet("SELECT COUNT(*) AS n FROM characters WHERE id = 'char1'").n, 0)

    // 6. Foreign keys remain ON after persist + reopen
    await dbMod.initDatabase()
    assert.equal(dbMod.dbGet('PRAGMA foreign_keys').foreign_keys, 1)
  })

  it('validates restore buffers with rollback, bounds ZIP decompression, and guards account snapshot scope (S1-3 / BL-010 / A03 / A06)', async () => {
    activeUserData = join(tmpRoot, 'ud-s1-restore')
    await dbMod.initDatabase()
    const db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('u-cloud', 'cloud@example.com')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-keep', 'u-cloud', 'Keep Me Safe')")
    dbMod.saveDb()

    const handlers = new Map()
    databaseIpcMod.registerDatabaseHandlers({ handle: (ch, fn) => handlers.set(ch, fn) })
    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)

    // 1. Corrupt buffer with valid 16-byte SQLite header must be rejected without hurting live DB
    const fakeHeaderCorrupt = Buffer.concat([Buffer.from('SQLite format 3\0', 'utf8'), Buffer.alloc(128, 0xde)])
    await assert.rejects(() => invoke('database:restoreBuffer', fakeHeaderCorrupt))
    assert.equal(dbMod.dbGet("SELECT title FROM books WHERE id = 'b-keep'").title, 'Keep Me Safe')

    // 2. Corrupt DB inside a .wyt archive must also be rejected without hurting live DB
    const corruptArchive = archiveMod.buildZipBuffer([
      { name: 'database/write-your-thoughts.db', data: fakeHeaderCorrupt },
    ])
    await assert.rejects(() => archiveMod.restoreWorkspaceArchiveFromBuffer(corruptArchive))
    assert.equal(dbMod.dbGet("SELECT title FROM books WHERE id = 'b-keep'").title, 'Keep Me Safe')

    // 3. Oversized ZIP bomb (> 64 MiB single entry) must be rejected by parseZipBuffer
    const bombPayload = Buffer.alloc(65 * 1024 * 1024, 0)
    const bombZip = archiveMod.buildZipBuffer([{ name: 'database/bomb.bin', data: bombPayload }])
    assert.ok(bombZip.length < 1024 * 1024, 'Synthetic bomb should compress tightly')
    assert.throws(() => archiveMod.parseZipBuffer(bombZip), /size|limit|exceeds|large/i)

    // 4. Account snapshot scope: mixed guest + cloud records block canAutoBackup
    assert.equal(await invoke('database:canAutoBackup', 'u-cloud'), true)
    db.run("INSERT INTO users (id, email) VALUES ('local-guest', 'local@device')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-guest', 'local-guest', 'Private Local Draft')")
    dbMod.saveDb()
    assert.equal(await invoke('database:canAutoBackup', 'u-cloud'), false)

    // 5. Verify authService auto-restore and syncService manual backup both enforce canAutoBackup
    const authServiceSrc = readFileSync(join(appDir, 'src/renderer/src/services/authService.ts'), 'utf8')
    const syncServiceSrc = readFileSync(join(appDir, 'src/renderer/src/services/syncService.ts'), 'utf8')
    assert.match(authServiceSrc, /canAutoBackup\(data\.user\.id\)/)
    assert.match(syncServiceSrc, /backupDatabaseToCloud[\s\S]{0,600}canAutoBackup\(userData\.user\.id\)/)
  })

  it('creates Sample World cleanly against real SQLite IPC handlers with valid columns and 1-10 relationship scores (S1-4 / BL-005 / A32)', async () => {
    activeUserData = join(tmpRoot, 'ud-s1-sample')
    await dbMod.initDatabase()
    const db = dbMod.getDb()
    db.run("INSERT INTO users (id, email, display_name) VALUES ('local-guest', 'local@device', 'Local Writer')")
    dbMod.saveDb()

    const handlers = new Map()
    const fakeIpc = { handle: (ch, fn) => handlers.set(ch, fn) }
    booksIpcMod.registerBookHandlers(fakeIpc)
    chaptersIpcMod.registerChapterHandlers(fakeIpc)
    charactersIpcMod.registerCharacterHandlers(fakeIpc)
    locationsIpcMod.registerLocationHandlers(fakeIpc)
    organizationsIpcMod.registerOrganizationsHandlers(fakeIpc)
    worldRulesIpcMod.registerWorldRulesHandlers(fakeIpc)
    codexIpcMod.registerCodexHandlers(fakeIpc)
    mapsMod.registerMapHandlers(fakeIpc)
    relationshipsIpcMod._handlers.clear()
    relationshipsIpcMod.setupRelationshipHandlers()
    for (const [ch, fn] of relationshipsIpcMod._handlers.entries()) handlers.set(ch, fn)

    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)
    const prevWindow = globalThis.window
    globalThis.window = {
      api: {
        books: { create: (d) => invoke('books:create', d) },
        characters: { create: (d) => invoke('characters:create', d), update: (d) => invoke('characters:update', d) },
        locations: { create: (d) => invoke('locations:create', d), update: (d) => invoke('locations:update', d) },
        organizations: { create: (d) => invoke('organizations:create', d), update: (d) => invoke('organizations:update', d) },
        worldRules: { create: (d) => invoke('worldRules:create', d), update: (d) => invoke('worldRules:update', d) },
        codex: { create: (d) => invoke('codex:create', d), update: (d) => invoke('codex:update', d) },
        relationships: { upsert: (d) => invoke('relationships:upsert', d) },
        chapters: { create: (d) => invoke('chapters:create', d), save: (d) => invoke('chapters:save', d) },
        maps: { create: (d) => invoke('maps:create', d), savePin: (d) => invoke('maps:savePin', d) },
      },
    }
    try {
      const book = await sampleWorldMod.createSampleWorld('local-guest')
      assert.equal(book.title, 'The Lanterns of Oakhaven')
      const chars = dbMod.dbAll('SELECT name, nickname, notes FROM characters WHERE book_id = ?', [book.id])
      assert.equal(chars.length, 3)
      assert.ok(chars.every((c) => typeof c.notes === 'string' && c.notes.length > 20))
      const locs = dbMod.dbAll('SELECT name, description FROM locations WHERE book_id = ?', [book.id])
      assert.equal(locs.length, 3)
      assert.ok(locs.every((l) => typeof l.description === 'string' && l.description.length > 20))
      const rels = dbMod.dbAll('SELECT trust_level, affection_level FROM character_relationships WHERE book_id = ?', [book.id])
      assert.equal(rels.length, 2)
      for (const r of rels) {
        assert.ok(r.trust_level >= 1 && r.trust_level <= 10, `trust_level ${r.trust_level} out of 1-10 range`)
        assert.ok(r.affection_level >= 1 && r.affection_level <= 10, `affection_level ${r.affection_level} out of 1-10 range`)
      }
      assert.equal(dbMod.dbGet('SELECT COUNT(*) AS n FROM chapters WHERE book_id = ?', [book.id]).n, 2)
      assert.equal(dbMod.dbGet('SELECT COUNT(*) AS n FROM map_pins').n, 3)
    } finally {
      globalThis.window = prevWindow
    }
  })

  it('enforces React hook order and flushes/merges unsaved editor drafts in ExportModal (S1-5 / BL-012a / A17)', () => {
    const exportModalSrc = readFileSync(
      join(appDir, 'src/renderer/src/components/export/ExportModal.tsx'),
      'utf8'
    )
    // No early return before hooks in the component that declares hooks
    assert.equal(
      /export default function ExportModal\([^)]*\)\s*\{\s*if\s*\(!book\)\s*return null\s*\r?\n\s*const\s*\{/.test(exportModalSrc),
      false,
      'ExportModal must not call hooks conditionally after an early return'
    )
    assert.match(exportModalSrc, /flushEditorSaves/)
    assert.match(exportModalSrc, /useWorkspaceStore/)
    assert.match(exportModalSrc, /drafts/)
  })

  it('retains failed map saves for retry and awaits flushMapSaves on window close (S1-6 / A02)', async () => {
    const queuePath = join(appDir, 'src/renderer/src/components/world/map-editor/mapSaveQueue.ts')
    assert.equal(existsSync(queuePath), true, 'Expected mapSaveQueue.ts helper to exist')

    const outFile = join(tmpRoot, 'mapSaveQueue.cjs')
    await esbuild.build({
      entryPoints: [queuePath],
      outfile: outFile,
      bundle: true,
      platform: 'node',
      format: 'cjs',
    })
    const qMod = require(outFile)
    const calls = []
    let shouldFail = true
    const queue = qMod.createMapSaveQueue(async (payload) => {
      calls.push(payload)
      if (shouldFail) throw new Error('disk full')
    })

    // Failed write must retain payload as dirty instead of discarding it
    queue.enqueue('["stroke-1"]')
    const firstOk = await queue.flush()
    assert.equal(firstOk, false)
    assert.equal(queue.hasPending(), true)

    // Retry succeeds and persists the retained payload
    shouldFail = false
    const secondOk = await queue.flush()
    assert.equal(secondOk, true)
    assert.equal(queue.hasPending(), false)
    assert.deepEqual(calls, ['["stroke-1"]', '["stroke-1"]'])

    const appSrc = readFileSync(join(appDir, 'src/renderer/src/App.tsx'), 'utf8')
    const parchmentSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/map-editor/ParchmentMapTools.tsx'), 'utf8')
    assert.match(appSrc, /flushMapSaves/)
    assert.match(parchmentSrc, /registerMapSaveFlusher|createMapSaveQueue/)
  })

  it('configures relative file:// renderer base and wraps long ErrorBoundary messages (S1-1 / BL-001 / A31)', () => {
    const viteCfg = readFileSync(join(appDir, 'electron.vite.config.ts'), 'utf8')
    const errBoundarySrc = readFileSync(join(appDir, 'src/renderer/src/components/ui/ErrorBoundary.tsx'), 'utf8')
    assert.match(viteCfg, /renderer:\s*\{[\s\S]*base:\s*['"]\.\/['"]/)
    assert.match(errBoundarySrc, /break-words/)
    assert.match(errBoundarySrc, /overflow-hidden/)
  })

  it('provides an ESLint config and runs npm run lint in CI (S2-1 / BL-026a / A28)', () => {
    const eslintCfgPath = join(appDir, '.eslintrc.cjs')
    assert.equal(existsSync(eslintCfgPath), true, 'Expected app/.eslintrc.cjs to exist')
    const ciYaml = readFileSync(join(appDir, '..', '.github/workflows/ci.yml'), 'utf8')
    assert.match(ciYaml, /npm run lint/)
  })

  it('enforces SQL update column allowlists across all 8 entity IPC handlers (S2-2 / BL-004 / A33)', async () => {
    activeUserData = join(tmpRoot, 'ud-s2-allowlist')
    await dbMod.initDatabase()
    const handlers = new Map()
    const fakeIpc = { handle: (ch, fn) => handlers.set(ch, fn) }
    booksIpcMod.registerBookHandlers(fakeIpc)
    charactersIpcMod.registerCharacterHandlers(fakeIpc)
    locationsIpcMod.registerLocationHandlers(fakeIpc)
    notesIpcMod.registerNoteHandlers(fakeIpc)
    codexIpcMod.registerCodexHandlers(fakeIpc)
    wikiIpcMod.registerWikiHandlers(fakeIpc)
    organizationsIpcMod.registerOrganizationsHandlers(fakeIpc)
    worldRulesIpcMod.registerWorldRulesHandlers(fakeIpc)
    timelineIpcMod.registerTimelineHandlers(fakeIpc)

    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)
    dbMod.dbRun(`INSERT INTO users (id, email, created_at) VALUES ('u1', 'u1@example.com', datetime('now'))`)
    const bookA = await invoke('books:create', { userId: 'u1', title: 'Book A' })
    const bookB = await invoke('books:create', { userId: 'u1', title: 'Book B' })

    const cases = [
      { ch: 'characters', create: { bookId: bookA.id, name: 'Aria' }, validField: 'nickname', validVal: 'Blade' },
      { ch: 'locations', create: { bookId: bookA.id, name: 'Citadel' }, validField: 'description', validVal: 'High stone keep' },
      { ch: 'notes', create: { bookId: bookA.id, title: 'Draft Note' }, validField: 'content', validVal: '<p>Memo</p>' },
      { ch: 'codex', create: { bookId: bookA.id, title: 'Rune' }, validField: 'content', validVal: '<p>Arcane</p>' },
      { ch: 'wiki', create: { bookId: bookA.id, title: 'Era I' }, validField: 'content', validVal: '<p>History</p>' },
      { ch: 'organizations', create: { bookId: bookA.id, title: 'Guild' }, validField: 'content', validVal: '<p>Charter</p>' },
      { ch: 'worldRules', create: { bookId: bookA.id, title: 'Gravity' }, validField: 'content', validVal: '<p>Law</p>' },
      { ch: 'timeline', create: { book_id: bookA.id, title: 'Battle', story_day: 1 }, validField: 'description', validVal: 'Dawn clash' },
    ]

    for (const tc of cases) {
      const created = await invoke(`${tc.ch}:create`, tc.create)
      const updated = await invoke(`${tc.ch}:update`, {
        id: created.id,
        [tc.validField]: tc.validVal,
        book_id: bookB.id,
        ["name = 'pwned', synced"]: 1,
        unknown_injected_col: 'bad',
      })
      assert.equal(updated[tc.validField], tc.validVal, `${tc.ch}: valid field should update`)
      assert.equal(updated.book_id, bookA.id, `${tc.ch}: book_id must NOT be overwritable via update`)
    }
  })

  it('sanitizes rich HTML for exports and renderer previews and hardens PDF/EPUB export (S2-3 / BL-007 / A04)', async () => {
    const sanitizerPath = join(appDir, 'src/shared/htmlSanitizer.ts')
    assert.equal(existsSync(sanitizerPath), true, 'Expected src/shared/htmlSanitizer.ts to exist')

    const outFile = join(tmpRoot, 'htmlSanitizer.cjs')
    await esbuild.build({
      entryPoints: [sanitizerPath],
      outfile: outFile,
      bundle: true,
      platform: 'node',
      format: 'cjs',
    })
    const san = require(outFile)

    const dirty = [
      '<p style="text-align: center; background-image: url(javascript:alert(1))" onclick="alert(1)">Hello <strong>World</strong></p>',
      '<script>window.pwned=true</script>',
      '<iframe src="https://evil.example"></iframe>',
      '<svg onload="alert(1)"><circle r="10"/></svg>',
      '<img src="x" onerror="alert(1)" />',
      '<a href="javascript:alert(1)">bad link</a>',
      '<a href="https://example.com/ok">good link</a>',
      '<img src="data:image/png;base64,iVBORw0KGgo=" alt="cover" />',
    ].join('')

    const clean = san.sanitizeRichHtml(dirty)
    assert.doesNotMatch(clean, /<script/i)
    assert.doesNotMatch(clean, /window\.pwned/i)
    assert.doesNotMatch(clean, /<iframe/i)
    assert.doesNotMatch(clean, /<svg/i)
    assert.doesNotMatch(clean, /\bonclick\s*=/i)
    assert.doesNotMatch(clean, /\bonerror\s*=/i)
    assert.doesNotMatch(clean, /\bonload\s*=/i)
    assert.doesNotMatch(clean, /javascript:/i)
    assert.match(clean, /<strong>World<\/strong>/i)
    assert.match(clean, /href="https:\/\/example\.com\/ok"/i)
    assert.match(clean, /data:image\/png;base64,iVBORw0KGgo=/i)

    // cleanManuscriptHTML must sanitize dangerous chapter markup
    const cleanedChapter = publishingExportMod.cleanManuscriptHTML(
      '<p>Safe prose</p><script>evil()</script><img src=x onerror=alert(1)>',
      'Chapter 1',
      'asterisks'
    )
    assert.doesNotMatch(cleanedChapter, /<script/i)
    assert.doesNotMatch(cleanedChapter, /onerror/i)
    assert.match(cleanedChapter, /Safe prose/)

    // CSS font family sanitizer blocks CSS breakout
    assert.equal(san.sanitizeCssFontFamily(`Georgia'; }</style><script>alert(1)</script>`).includes('<'), false)
    assert.equal(san.sanitizeCssFontFamily(`Georgia'; }</style>`).includes(';'), false)

    // PDF export BrowserWindow & EPUB cover hardening + renderer preview sanitization
    const exportSrc = readFileSync(join(appDir, 'src/main/ipc/export.ts'), 'utf8')
    assert.match(exportSrc, /javascript:\s*false/)
    assert.match(exportSrc, /Content-Security-Policy/)
    assert.match(exportSrc, /onBeforeRequest/)
    assert.match(exportSrc, /isSafeRemoteCoverUrl/)

    for (const rel of [
      'src/renderer/src/components/ai/AIPanel.tsx',
      'src/renderer/src/components/editor/VersionHistoryModal.tsx',
      'src/renderer/src/components/export/ExportModal.tsx',
    ]) {
      const src = readFileSync(join(appDir, rel), 'utf8')
      assert.match(src, /sanitizeRichHtml/, `${rel} must sanitize dangerouslySetInnerHTML content`)
    }
  })

  it('validates external URLs, remote covers, CSP headers, and window guards (S2-4 / BL-008 / A04)', async () => {
    const secPath = join(appDir, 'src/shared/security.ts')
    assert.equal(existsSync(secPath), true, 'Expected src/shared/security.ts to exist')

    const outFile = join(tmpRoot, 'security.cjs')
    await esbuild.build({
      entryPoints: [secPath],
      outfile: outFile,
      bundle: true,
      platform: 'node',
      format: 'cjs',
    })
    const sec = require(outFile)

    assert.equal(sec.isAllowedExternalUrl('https://ollama.com/download'), true)
    assert.equal(sec.isAllowedExternalUrl('http://example.com'), true)
    assert.equal(sec.isAllowedExternalUrl('mailto:support@example.com'), true)
    assert.equal(sec.isAllowedExternalUrl('file:///C:/Windows/System32/calc.exe'), false)
    assert.equal(sec.isAllowedExternalUrl('javascript:alert(1)'), false)
    assert.equal(sec.isAllowedExternalUrl('ms-msdt:/id'), false)
    assert.equal(sec.isAllowedExternalUrl('data:text/html,<script>alert(1)</script>'), false)

    assert.equal(sec.isSafeRemoteCoverUrl('https://cdn.example.com/cover.png'), true)
    assert.equal(sec.isSafeRemoteCoverUrl('http://127.0.0.1:8080/secret'), false)
    assert.equal(sec.isSafeRemoteCoverUrl('https://169.254.169.254/latest/meta-data'), false)
    assert.equal(sec.isSafeRemoteCoverUrl('https://10.0.0.1/internal.png'), false)
    assert.equal(sec.isSafeRemoteCoverUrl('https://192.168.1.5/a.jpg'), false)
    assert.equal(sec.isSafeRemoteCoverUrl('https://localhost/a.jpg'), false)
    assert.equal(sec.isSafeRemoteCoverUrl('file:///etc/passwd'), false)

    const prodCsp = sec.buildRendererCsp(false)
    assert.match(prodCsp, /default-src 'self'/)
    assert.match(prodCsp, /script-src 'self' 'wasm-unsafe-eval'/)
    assert.match(prodCsp, /worker-src 'self' blob:/)
    assert.equal(prodCsp.includes("'unsafe-eval'"), false)

    const prodMetaCsp = sec.buildRendererMetaCsp(false)
    assert.match(prodMetaCsp, /script-src 'self' 'wasm-unsafe-eval'/)
    assert.match(prodMetaCsp, /connect-src 'self' data: blob:/)
    assert.equal(prodMetaCsp.includes('frame-ancestors'), false)
    assert.equal(prodMetaCsp.includes("'unsafe-eval'"), false)
    const viteCfgSrc = readFileSync(join(appDir, 'electron.vite.config.ts'), 'utf8')
    assert.match(viteCfgSrc, /buildRendererMetaCsp/)

    const mainSrc = readFileSync(join(appDir, 'src/main/index.ts'), 'utf8')
    assert.match(mainSrc, /isAllowedExternalUrl/)
    assert.match(mainSrc, /will-navigate/)
    assert.match(mainSrc, /onHeadersReceived/)
    assert.match(mainSrc, /Content-Security-Policy/)
    assert.match(mainSrc, /render-process-gone/)
  })

  it('blocks path traversal and enforces plugin name/size limits in plugins IPC (S2-5 / BL-003 / A05)', async () => {
    activeUserData = join(tmpRoot, 'ud-s2-plugins')
    mkdirSync(activeUserData, { recursive: true })
    const secretFile = join(activeUserData, 'database.sqlite')
    writeFileSync(secretFile, 'SENSITIVE-DB-CONTENT', 'utf8')

    const handlers = new Map()
    pluginsIpcMod.registerPluginHandlers({ handle: (ch, fn) => handlers.set(ch, fn) })
    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)

    // Path traversal deletion attempts must be rejected and leave outside files intact
    for (const badId of ['../database.sqlite', '..\\database.sqlite', secretFile, 'foo/bar.js', 'evil.exe', '.js', '']) {
      const res = await invoke('plugins:delete', badId)
      assert.equal(res.success, false, `Expected plugins:delete(${JSON.stringify(badId)}) to fail`)
      assert.equal(existsSync(secretFile), true, `File outside pluginsDir must survive delete(${JSON.stringify(badId)})`)
    }

    // Invalid names and oversized payloads must be rejected
    const badName = await invoke('plugins:save', { name: '!!!', code: 'export default {}' })
    assert.equal(badName.success, false)
    const tooLarge = await invoke('plugins:save', { name: 'huge', code: 'x'.repeat(300 * 1024) })
    assert.equal(tooLarge.success, false)

    // Valid plugin save and delete succeed within pluginsDir
    const saved = await invoke('plugins:save', { name: 'Word Counter', code: '// safe plugin' })
    assert.equal(saved.success, true)
    assert.equal(saved.id, 'word_counter.js')
    const deleted = await invoke('plugins:delete', saved.id)
    assert.equal(deleted.success, true)
    assert.equal(existsSync(join(activeUserData, 'plugins', 'word_counter.js')), false)
  })

  it('opens official Ollama download page instead of auto-executing .exe and requires HTTPS downloads (S2-6 / BL-009 / A34)', async () => {
    openedExternalUrls.length = 0
    openedPaths.length = 0
    const handlers = new Map()
    optionalToolsIpcMod.registerOptionalToolHandlers({ handle: (ch, fn) => handlers.set(ch, fn) })

    const fakeEvent = {
      sender: {
        id: 1,
        isDestroyed: () => false,
        send: () => {},
        once: () => {},
        removeListener: () => {},
      },
    }
    const res = await handlers.get('optionalTools:downloadOllamaInstaller')(fakeEvent)
    assert.equal(res.success, true)
    assert.deepEqual(openedExternalUrls, ['https://ollama.com/download'])
    assert.equal(openedPaths.length, 0, 'Must never auto-launch an unverified downloaded executable via shell.openPath')

    const optionalToolsSrc = readFileSync(join(appDir, 'src/main/ipc/optionalTools.ts'), 'utf8')
    assert.equal(optionalToolsSrc.includes('shell.openPath'), false, 'optionalTools.ts must not call shell.openPath')
    assert.match(optionalToolsSrc, /protocol\s*!==\s*['"]https:['"]/)
  })

  it('encrypts local SQLite AI secrets with safeStorage and keeps secrets out of sessionStorage drafts (S2-7 / BL-019 / A23)', async () => {
    activeUserData = join(tmpRoot, 'ud-s2-secrets')
    safeStorageAvailable = true
    await dbMod.initDatabase()
    const handlers = new Map()
    settingsIpcMod.registerSettingsHandlers({ handle: (ch, fn) => handlers.set(ch, fn) })
    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)
    dbMod.dbRun(`INSERT INTO users (id, email, created_at) VALUES ('u-sec', 'usec@example.com', datetime('now'))`)

    const updated = await invoke('settings:update', {
      userId: 'u-sec',
      aiProvider: 'openai',
      aiApiKey: 'sk-test-top-secret-1234',
      aiSettings: JSON.stringify({
        openai: { model: 'gpt-4o', apiKey: 'sk-nested-secret-5678' },
        ollama: { baseUrl: 'http://localhost:11434', model: 'llama3.2' },
      }),
    })

    // Returned settings to renderer contain decrypted values
    assert.equal(updated.ai_api_key, 'sk-test-top-secret-1234')
    assert.equal(updated.ai_settings.openai.apiKey, 'sk-nested-secret-5678')
    assert.equal(updated.ai_settings.ollama.baseUrl, 'http://localhost:11434')

    // Raw SQLite row must NOT contain plaintext secrets
    const rawRow = dbMod.dbGet('SELECT ai_api_key, ai_settings FROM settings WHERE user_id = ?', ['u-sec'])
    assert.equal(rawRow.ai_api_key.includes('sk-test-top-secret-1234'), false)
    assert.match(rawRow.ai_api_key, /^enc:v1:/)
    assert.equal(rawRow.ai_settings.includes('sk-nested-secret-5678'), false)
    assert.match(rawRow.ai_settings, /enc:v1:/)

    // settings:get decrypts transparently
    const fetched = await invoke('settings:get', 'u-sec')
    assert.equal(fetched.ai_api_key, 'sk-test-top-secret-1234')
    assert.equal(fetched.ai_settings.openai.apiKey, 'sk-nested-secret-5678')

    // Legacy plaintext rows remain readable without error
    dbMod.dbRun(
      `UPDATE settings SET ai_api_key = ?, ai_settings = ? WHERE user_id = ?`,
      ['sk-legacy-plain', JSON.stringify({ openai: { apiKey: 'sk-legacy-nested' } }), 'u-sec']
    )
    const legacy = await invoke('settings:get', 'u-sec')
    assert.equal(legacy.ai_api_key, 'sk-legacy-plain')
    assert.equal(legacy.ai_settings.openai.apiKey, 'sk-legacy-nested')

    // Corrupted ciphertext recovers gracefully as empty string instead of throwing
    dbMod.dbRun(`UPDATE settings SET ai_api_key = ? WHERE user_id = ?`, ['enc:v1:bm90LXZhbGlk', 'u-sec'])
    const recovered = await invoke('settings:get', 'u-sec')
    assert.equal(recovered.ai_api_key, '')

    // SettingsPage must not persist aiApiKey or aiSettingsObj in sessionStorage
    const settingsPageSrc = readFileSync(join(appDir, 'src/renderer/src/pages/settings/SettingsPage.tsx'), 'utf8')
    const draftLineMatch = settingsPageSrc.match(/const draftObj\s*=\s*\{[^}]*\}/)
    assert.ok(draftLineMatch, 'Expected draftObj in SettingsPage.tsx')
    assert.equal(draftLineMatch[0].includes('aiApiKey'), false, 'draftObj must not store aiApiKey in sessionStorage')
    assert.equal(draftLineMatch[0].includes('aiSettingsObj'), false, 'draftObj must not store aiSettingsObj in sessionStorage')
  })

  it('restores Book Edit Metadata, Delete Book, and Author Name UI and removes dead BookList components (S3-1 / BL-006)', () => {
    assert.equal(existsSync(join(appDir, 'src/renderer/src/components/books/BookList.tsx')), false, 'Dead BookList.tsx should be removed')
    assert.equal(existsSync(join(appDir, 'src/renderer/src/components/books/SharedBookList.tsx')), false, 'Dead SharedBookList.tsx should be removed')

    const drawerSrc = readFileSync(join(appDir, 'src/renderer/src/components/dashboard/BookInspectDrawer.tsx'), 'utf8')
    assert.match(drawerSrc, /onUpdateBook/)
    assert.match(drawerSrc, /onDeleteBook/)
    assert.match(drawerSrc, /author_name|authorName/)

    const dashSrc = readFileSync(join(appDir, 'src/renderer/src/pages/workspace/Dashboard.tsx'), 'utf8')
    assert.match(dashSrc, /onUpdateBook=/)
    assert.match(dashSrc, /onDeleteBook=/)
    assert.match(dashSrc, /newBookAuthor/)

    const sidebarSrc = readFileSync(join(appDir, 'src/renderer/src/components/layout/Sidebar.tsx'), 'utf8')
    assert.match(sidebarSrc, /Delete Book/i)
  })

  it('fixes VerifyEmailPage auth callback/resend and mapExporter scale bar math (S3-2 / BL-011 / BL-012b)', () => {
    const verifySrc = readFileSync(join(appDir, 'src/renderer/src/pages/auth/VerifyEmailPage.tsx'), 'utf8')
    assert.match(verifySrc, /onAuthStateChange\(\(_event,\s*user\)/)
    assert.match(verifySrc, /resendVerificationEmail/)

    const authSvcSrc = readFileSync(join(appDir, 'src/renderer/src/services/authService.ts'), 'utf8')
    assert.match(authSvcSrc, /resendVerificationEmail/)
    assert.match(authSvcSrc, /supabase\.auth\.resend/)

    const mapExpSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/map-editor/mapExporter.ts'), 'utf8')
    assert.equal(
      mapExpSrc.includes('pixelWidth * (outW / 1280)'),
      false,
      'mapExporter must not double-scale pixelWidth by outW / 1280 after computeScaleBar(outW, ...)'
    )
  })

  it('creates missing SQLite FK indexes, tracks PRAGMA user_version, and batches multi-row writes (S3-3 / BL-015 / A10)', async () => {
    activeUserData = join(tmpRoot, 'ud-s3-indexes')
    await dbMod.initDatabase()

    const userVersion = dbMod.dbGet('PRAGMA user_version')?.user_version
    assert.ok(typeof userVersion === 'number' && userVersion >= 1, `Expected PRAGMA user_version >= 1, got ${userVersion}`)
    assert.equal(typeof dbMod.dbTransaction, 'function', 'Expected dbTransaction helper in init.ts')
    assert.equal(typeof dbMod.flushSaveDb, 'function', 'Expected flushSaveDb helper in init.ts')

    const allIndexes = new Set(
      dbMod.dbAll("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'").map((r) => r.name)
    )
    for (const expectedIdx of [
      'idx_books_user_id',
      'idx_chapters_book_id',
      'idx_characters_book_id',
      'idx_locations_book_id',
      'idx_notes_book_id',
      'idx_codex_book_id',
      'idx_wiki_book_id',
      'idx_organizations_book_id',
      'idx_world_rules_book_id',
      'idx_timeline_events_book_id',
      'idx_verse_timeline_book_id',
      'idx_chapter_versions_chapter_id',
      'idx_comments_chapter_id',
      'idx_book_maps_book_id',
      'idx_char_rel_book_id',
      'idx_settings_user_id',
    ]) {
      assert.ok(allIndexes.has(expectedIdx), `Missing SQLite index ${expectedIdx}`)
    }

    // Batch-write benchmark: 50 chapters reordered in a single transaction
    const handlers = new Map()
    const fakeIpc = { handle: (ch, fn) => handlers.set(ch, fn) }
    booksIpcMod.registerBookHandlers(fakeIpc)
    chaptersIpcMod.registerChapterHandlers(fakeIpc)
    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)

    dbMod.dbRun(`INSERT INTO users (id, email, created_at) VALUES ('u-bench', 'bench@example.com', datetime('now'))`)
    const book = await invoke('books:create', { userId: 'u-bench', title: 'Bench Book' })
    const chapterIds = []
    for (let i = 0; i < 50; i++) {
      const ch = await invoke('chapters:create', { bookId: book.id, title: `Ch ${i + 1}` })
      chapterIds.push(ch.id)
    }
    const reversed = chapterIds.map((id, idx) => ({ id, order: chapterIds.length - 1 - idx }))
    const t0 = performance.now()
    await invoke('chapters:reorder', reversed)
    dbMod.flushSaveDb()
    const elapsedMs = performance.now() - t0
    assert.ok(elapsedMs < 1000, `Expected 50-chapter transactional reorder < 1000ms, took ${elapsedMs.toFixed(1)}ms`)
    const first = dbMod.dbGet('SELECT chapter_order FROM chapters WHERE id = ?', [chapterIds[0]])
    assert.equal(first.chapter_order, 49)
    const reorderQueued = dbMod.dbGet(
      "SELECT COUNT(*) AS n FROM sync_queue WHERE entity_type = 'chapter' AND operation = 'update' AND status = 'pending'"
    )
    assert.ok(reorderQueued.n >= 50, 'chapters:reorder should enqueue chapter sync updates')
  })

  it('optimizes Map Studio memoization/hit-testing and Story Web idle rAF + bulk referencePages:loadByBook (S3-4 / BL-016 / A11 / A12)', async () => {
    const mapStampSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/map-editor/MapStamp.tsx'), 'utf8')
    assert.match(mapStampSrc, /\bmemo\s*\(/)

    const atlasPathsSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/map-editor/atlasPaths.ts'), 'utf8')
    assert.match(atlasPathsSrc, /minX[\s\S]*maxX[\s\S]*minY[\s\S]*maxY/)

    const atlasPaintSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/map-editor/atlasPathPaint.ts'), 'utf8')
    assert.match(atlasPaintSrc, /scratchCanvas|reuseCanvas|getScratchCanvas/)

    const graphViewSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/RelationshipGraphView.tsx'), 'utf8')
    assert.match(graphViewSrc, /loadByBook/)
    assert.match(graphViewSrc, /wakeAnimation|scheduleFrame|isSettled/)

    // Test real referencePages:loadByBook bulk IPC
    activeUserData = join(tmpRoot, 'ud-s3-refpages')
    await dbMod.initDatabase()
    const handlers = new Map()
    const fakeIpc = { handle: (ch, fn) => handlers.set(ch, fn) }
    booksIpcMod.registerBookHandlers(fakeIpc)
    codexIpcMod.registerCodexHandlers(fakeIpc)
    referencePagesIpcMod.registerReferencePageHandlers(fakeIpc)
    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)

    assert.equal(typeof handlers.get('referencePages:loadByBook'), 'function', 'Expected referencePages:loadByBook IPC handler')
    dbMod.dbRun(`INSERT INTO users (id, email, created_at) VALUES ('u-rp', 'rp@example.com', datetime('now'))`)
    const book = await invoke('books:create', { userId: 'u-rp', title: 'Atlas' })
    const c1 = await invoke('codex:create', { bookId: book.id, title: 'Magic' })
    await invoke('referencePages:save', {
      kind: 'codex',
      id: c1.id,
      title: 'Magic',
      content: '<p>Arcane</p>',
      details: { fields: { Summary: 'Aether' }, links: [] },
    })
    const bulk = await invoke('referencePages:loadByBook', book.id)
    assert.equal(Array.isArray(bulk), true)
    assert.equal(bulk.length, 1)
    assert.equal(bulk[0].entity_id, c1.id)
    assert.equal(bulk[0].details.fields.Summary, 'Aether')
  })

  it('fixes sync echo loop, cold deep links, preload event leaks, archive themes, and mock parity (S3-5 / BL-018 / A07 / A22)', () => {
    const mainSrc = readFileSync(join(appDir, 'src/main/index.ts'), 'utf8')
    assert.match(mainSrc, /pendingDeepLink/)
    assert.match(mainSrc, /system:deepLinkReady|consumePendingDeepLink/)

    const preloadSrc = readFileSync(join(appDir, 'src/preload/index.ts'), 'utf8')
    assert.equal(preloadSrc.includes("ipcRenderer.on('window:maximized', cb)"), false, 'Must wrap listener to avoid leaking IpcRendererEvent')
    assert.match(preloadSrc, /loadByBook/)
    assert.match(preloadSrc, /quitAndInstall/)

    const mockSrc = readFileSync(join(appDir, 'src/renderer/src/services/browserApiMock.ts'), 'utf8')
    assert.match(mockSrc, /loadByBook/)

    const syncSrc = readFileSync(join(appDir, 'src/renderer/src/services/syncService.ts'), 'utf8')
    assert.match(syncSrc, /isApplyingCloudUpdate|suppressWorkspaceSync/)

    const appSrc = readFileSync(join(appDir, 'src/renderer/src/App.tsx'), 'utf8')
    assert.match(appSrc, /eventType\s*===\s*['"]DELETE['"]/)

    const archiveSrc = readFileSync(join(appDir, 'src/main/ipc/archive.ts'), 'utf8')
    assert.match(archiveSrc, /custom-themes\.json|themes/)
  })

  it('restricts electron-builder packaging whitelist, removes bundled Kokoro, cleans smoke profiles, and adds Windows CI (S3-6 / BL-026b / A28)', () => {
    const pkg = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8'))
    assert.equal(pkg.build.files.includes('**/*'), false, 'build.files must use an explicit runtime whitelist instead of **/*')
    assert.ok(pkg.build.files.includes('out/main/**'))
    assert.ok(pkg.build.files.includes('out/preload/**'))
    assert.ok(pkg.build.files.includes('out/renderer/**'))
    const winExtra = JSON.stringify(pkg.build.win?.extraResources || [])
    assert.equal(winExtra.includes('build/voices/kokoro'), false, 'Kokoro voices must not bloat base installer')
    assert.equal(Boolean(pkg.dependencies['sherpa-onnx-node']), false, 'Default MIT build must not bundle GPL-bearing sherpa-onnx-node')
    assert.equal(String(pkg.scripts['dist:win'] || '').includes('setup:kokoro'), false, 'dist:win must not download Kokoro models')
    const rootExtra = JSON.stringify(pkg.build.extraResources || [])
    assert.ok(rootExtra.includes('LICENSE'), 'Packaged builds must bundle LICENSE')
    assert.ok(rootExtra.includes('THIRD_PARTY_NOTICES.md'), 'Packaged builds must bundle THIRD_PARTY_NOTICES.md')
    assert.ok(existsSync(join(appDir, 'build/icon.ico')), 'Tracked Windows packaging icon must exist')
    assert.ok(existsSync(join(appDir, 'build/icon.png')), 'Tracked cross-platform packaging icon must exist')
    assert.ok(existsSync(join(appDir, '..', 'THIRD_PARTY_NOTICES.md')), 'Root THIRD_PARTY_NOTICES.md must exist')

    const ciYaml = readFileSync(join(appDir, '..', '.github/workflows/ci.yml'), 'utf8')
    assert.match(ciYaml, /windows-latest/)

    const mainSrc = readFileSync(join(appDir, 'src/main/index.ts'), 'utf8')
    assert.match(mainSrc, /updater:quitAndInstall/)
    assert.match(mainSrc, /on\(['"]context-menu['"]/)
    assert.match(mainSrc, /role:\s*['"]copy['"]/)
    assert.match(mainSrc, /role:\s*['"]paste['"]/)
  })

  it('adds editor crash-recovery journal, strips DOCX w:delText, triggers import sync, and aligns PDF/EPUB export (S3-7 / BL-020 / BL-023 / BL-028)', () => {
    const recoveryDraftSrc = readFileSync(join(appDir, 'src/shared/recoveryDraft.ts'), 'utf8')
    const editorSaveSrc = readFileSync(join(appDir, 'src/renderer/src/hooks/useEditorSave.ts'), 'utf8')
    assert.match(recoveryDraftSrc, /wyt_recovery_draft_/)
    assert.match(editorSaveSrc, /readRecoveryDraft/)
    assert.match(editorSaveSrc, /findRecoverableChapterDraft/)

    const docParserSrc = readFileSync(join(appDir, 'src/renderer/src/services/import/documentParsers.ts'), 'utf8')
    assert.match(docParserSrc, /w:del\b|delText/)

    const importerSrc = readFileSync(join(appDir, 'src/renderer/src/services/import/projectImporter.ts'), 'utf8')
    assert.match(importerSrc, /scheduleCloudSync/)

    const exportSrc = readFileSync(join(appDir, 'src/main/ipc/export.ts'), 'utf8')
    assert.match(exportSrc, /includeEndMark[\s\S]*epubChapters|epubChapters[\s\S]*includeEndMark/)

    const richEditorSrc = readFileSync(join(appDir, 'src/renderer/src/components/editor/RichEditor.tsx'), 'utf8')
    assert.match(richEditorSrc, /spellcheck:\s*!grammarEnabled|spellcheck.*grammarEnabled/)
    assert.match(richEditorSrc, /EditorContextMenu/)
    const ctxMenuSrc = readFileSync(join(appDir, 'src/renderer/src/components/editor/EditorContextMenu.tsx'), 'utf8')
    assert.match(ctxMenuSrc, /editor-context-menu/)
    assert.match(ctxMenuSrc, /Select All/)
  })

  it('enforces WCAG AA dark-mode contrast, Modal ARIA/focus trap, ToastContainer live region, and ConfirmModal (S4-1 / BL-013 / BL-025 / A14)', () => {
    const modalSrc = readFileSync(join(appDir, 'src/renderer/src/components/ui/Modal.tsx'), 'utf8')
    assert.match(modalSrc, /role="dialog"/)
    assert.match(modalSrc, /aria-modal="true"/)
    assert.match(modalSrc, /aria-labelledby=/)
    assert.match(modalSrc, /useId/)
    assert.match(modalSrc, /stopPropagation/)
    assert.match(modalSrc, /key\s*===\s*['"]Tab['"]/)
    assert.match(modalSrc, /onCloseRef/)
    assert.match(modalSrc, /\}, \[isOpen\]\)/)

    const toastSrc = readFileSync(join(appDir, 'src/renderer/src/components/ui/ToastContainer.tsx'), 'utf8')
    assert.match(toastSrc, /aria-live="polite"/)
    assert.match(toastSrc, /z-\[140\]/)
    assert.match(toastSrc, /Dismiss notification/)

    const primSrc = readFileSync(join(appDir, 'src/renderer/src/components/ui/primitives.tsx'), 'utf8')
    assert.match(primSrc, /export function ConfirmModal/)
    assert.match(primSrc, /brand-green-fg/)

    const vhModalSrc = readFileSync(join(appDir, 'src/renderer/src/components/editor/VersionHistoryModal.tsx'), 'utf8')
    assert.equal(vhModalSrc.includes('window.confirm('), false, 'VersionHistoryModal must use ConfirmModal instead of window.confirm')

    const graphSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/RelationshipGraphView.tsx'), 'utf8')
    assert.equal(
      /bg-\[hsl\(var\(--brand-green\)\)\][^"']*text-white/.test(graphSrc),
      false,
      'RelationshipGraphView must use brand-green-fg instead of text-white on brand-green buttons'
    )
  })

  it('removes duplicate AI VersionHistory, saves pre-restore snapshot, fixes CommentMark unset, and fixes Timeline UTC/dark colors (S4-2 / BL-021 / BL-022 / BL-017)', async () => {
    assert.equal(existsSync(join(appDir, 'src/renderer/src/components/ai/VersionHistory.tsx')), false, 'Duplicate ai/VersionHistory.tsx should be removed')
    const aiPanelSrc = readFileSync(join(appDir, 'src/renderer/src/components/ai/AIPanel.tsx'), 'utf8')
    assert.equal(aiPanelSrc.includes("from './VersionHistory'"), false)

    // Real SQLite test: chapters:restoreVersion automatically saves a pre-restore safety snapshot
    activeUserData = join(tmpRoot, 'ud-s4-restore-snap')
    await dbMod.initDatabase()
    const handlers = new Map()
    const fakeIpc = { handle: (ch, fn) => handlers.set(ch, fn) }
    booksIpcMod.registerBookHandlers(fakeIpc)
    chaptersIpcMod.registerChapterHandlers(fakeIpc)
    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)

    dbMod.dbRun(`INSERT INTO users (id, email, created_at) VALUES ('u-vh', 'vh@example.com', datetime('now'))`)
    const book = await invoke('books:create', { userId: 'u-vh', title: 'Drafts' })
    const ch = await invoke('chapters:create', { bookId: book.id, title: 'Ch 1' })
    await invoke('chapters:save', { id: ch.id, content: '<p>Older version</p>', wordCount: 2 })
    const v1 = await invoke('chapters:saveVersion', {
      chapterId: ch.id,
      userId: 'u-vh',
      content: '<p>Older version</p>',
      wordCount: 2,
      snapshotType: 'milestone',
      milestoneName: 'V1',
    })
    await invoke('chapters:save', { id: ch.id, content: '<p>Current unsaved-milestone draft</p>', wordCount: 4 })

    const restored = await invoke('chapters:restoreVersion', { chapterId: ch.id, versionId: v1.id, userId: 'u-vh' })
    assert.equal(restored.success, true)
    const updatedCh = dbMod.dbGet('SELECT content FROM chapters WHERE id = ?', [ch.id])
    assert.equal(updatedCh.content, '<p>Older version</p>')
    const versions = await invoke('chapters:getVersions', ch.id)
    assert.ok(
      versions.some((v) => v.content === '<p>Current unsaved-milestone draft</p>'),
      'chapters:restoreVersion must preserve current chapter text in an automatic pre-restore snapshot'
    )

    const commentMarkSrc = readFileSync(join(appDir, 'src/renderer/src/components/editor/extensions/CommentMark.ts'), 'utf8')
    assert.match(commentMarkSrc, /commentId\?: string/)

    const calSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/CalendarView.tsx'), 'utf8')
    assert.equal(calSrc.includes('#1a2e18'), false, 'CalendarView must not hardcode dark-unfriendly #1a2e18')
    assert.match(calSrc, /parseLocalCalendarDate/)
  })

  it('gates remaining AI-Free Mode surfaces, defaults shelf theme to global, and adds direct Settings rail icon (S4-3 / BL-024 / BL-031)', () => {
    const audioExpSrc = readFileSync(join(appDir, 'src/renderer/src/components/export/AudiobookExport.tsx'), 'utf8')
    assert.match(audioExpSrc, /useAIPreferencesStore|aiEnabled/)

    const readAloudSrc = readFileSync(join(appDir, 'src/renderer/src/components/editor/ReadAloudControls.tsx'), 'utf8')
    assert.match(readAloudSrc, /useAIPreferencesStore|aiEnabled/)

    const sidebarSrc = readFileSync(join(appDir, 'src/renderer/src/components/layout/Sidebar.tsx'), 'utf8')
    assert.match(sidebarSrc, /id="nav-settings"/)

    const shelfSrc = readFileSync(join(appDir, 'src/renderer/src/components/dashboard/shelfTypes.ts'), 'utf8')
    assert.match(shelfSrc, /theme:\s*'global'/)
  })

  it('adds global prefers-reduced-motion, enforces >= 4.5:1 mutedOnPaper contrast across all 18 themes, and unsyncs toolbar font picks (S4-4 / BL-033 / A15)', () => {
    const cssSrc = readFileSync(join(appDir, 'src/renderer/src/index.css'), 'utf8')
    assert.match(cssSrc, /@media\s*\(prefers-reduced-motion:\s*reduce\)/)

    const colorUtilsSrc = readFileSync(join(appDir, 'src/shared/themes/colorUtils.ts'), 'utf8')
    assert.match(colorUtilsSrc, /mutedOnPaper\s*>=\s*4\.5/)

    for (const preset of themesMod.BUILT_IN_THEMES) {
      for (const mode of ['light', 'dark']) {
        const report = themesMod.evaluatePaletteContrast(preset.palettes[mode])
        assert.equal(
          report.passingAA,
          true,
          `Theme ${preset.id} (${mode}) failed WCAG AA: mutedOnPaper=${report.mutedOnPaper.toFixed(2)}, inkOnPaper=${report.inkOnPaper.toFixed(2)}, accent=${report.accentTextOnAccent.toFixed(2)}`
        )
      }
    }

    const toolbarSrc = readFileSync(join(appDir, 'src/renderer/src/components/editor/EditorToolbar.tsx'), 'utf8')
    assert.match(toolbarSrc, /setSyncEditorFont\(false\)/)
  })

  it('eliminates raw SQLite credential residue across active, overwritten, nested, and deleted settings rows (AUD-001)', async () => {
    activeUserData = join(tmpRoot, 'ud-aud-001')
    await dbMod.initDatabase()
    const db = dbMod.getDb()

    const shortKey = 'SYNTH_KEY_53_' + 'A'.repeat(40) // 53 bytes
    const medKey = 'SYNTH_KEY_533_' + 'B'.repeat(519) // 533 bytes
    const longKey = 'SYNTH_KEY_12021_' + 'C'.repeat(12005) // 12,021 bytes
    const overwrittenKey = 'SYNTH_OVERWRITTEN_KEY_' + 'D'.repeat(80)
    const deletedKey = 'SYNTH_DELETED_ROW_KEY_' + 'E'.repeat(120)
    const nestedKey = 'SYNTH_NESTED_SECRET_' + 'F'.repeat(90)

    db.run("INSERT INTO users (id, email) VALUES ('u1', 'a@example.com')")
    db.run("INSERT INTO users (id, email) VALUES ('u2', 'b@example.com')")
    db.run("INSERT INTO users (id, email) VALUES ('u3', 'c@example.com')")
    db.run("INSERT INTO settings (id, user_id, ai_api_key, ai_settings) VALUES ('s1', 'u1', ?, ?)", [
      overwrittenKey,
      JSON.stringify({ openai: { apiKey: nestedKey, model: 'gpt-4o' } }),
    ])
    db.run("UPDATE settings SET ai_api_key = ? WHERE id = 's1'", [shortKey])
    db.run("INSERT INTO settings (id, user_id, ai_api_key, ai_settings) VALUES ('s2', 'u2', ?, '{}')", [medKey])
    db.run("INSERT INTO settings (id, user_id, ai_api_key, ai_settings) VALUES ('s3', 'u3', ?, '{}')", [longKey])
    db.run("INSERT INTO settings (id, user_id, ai_api_key, ai_settings) VALUES ('s-del', 'u3', ?, '{}')", [deletedKey])
    db.run("DELETE FROM settings WHERE id = 's-del'")
    dbMod.saveDb()

    const sanitized = Buffer.from(dbMod.exportSanitizedDbBuffer())
    for (const marker of [shortKey, medKey, longKey, overwrittenKey, deletedKey, nestedKey]) {
      assert.equal(
        sanitized.includes(Buffer.from(marker, 'utf8')),
        false,
        `Exported SQLite buffer still contained raw bytes of marker prefix ${marker.slice(0, 24)}`
      )
    }

    // Live DB must remain untouched
    assert.equal(dbMod.dbGet("SELECT ai_api_key FROM settings WHERE id = 's1'").ai_api_key, shortKey)
    assert.equal(dbMod.dbGet("SELECT ai_api_key FROM settings WHERE id = 's2'").ai_api_key, medKey)
  })

  it('resolves workspace_state rows in database:getEntityRow and database:upsertCloudRow and skips local-guest queueing (AUD-009)', async () => {
    activeUserData = join(tmpRoot, 'ud-aud-009')
    await dbMod.initDatabase()
    const db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('u-ws', 'ws@example.com')")
    db.run("INSERT INTO users (id, email) VALUES ('local-guest', 'local@device')")
    dbMod.saveDb()

    const handlers = new Map()
    const fakeIpc = { handle: (ch, fn) => handlers.set(ch, fn) }
    databaseIpcMod.registerDatabaseHandlers(fakeIpc)
    editorIpcMod.registerEditorHandlers(fakeIpc)
    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)

    // Local guest must not enqueue workspace_state sync jobs
    await invoke('editor:saveWorkspaceState', {
      userId: 'local-guest',
      currentBookId: 'b-guest',
      openTabs: ['c-guest'],
    })
    assert.equal(
      dbMod.dbAll("SELECT * FROM sync_queue WHERE entity_type = 'workspace_state' AND entity_id = 'local-guest'").length,
      0
    )

    // Cloud user enqueues deduplicated workspace_state job and getEntityRow resolves it by user_id
    await invoke('editor:saveWorkspaceState', {
      userId: 'u-ws',
      currentBookId: 'b-1',
      openTabs: ['c-1'],
    })
    await invoke('editor:saveWorkspaceState', {
      userId: 'u-ws',
      currentBookId: 'b-2',
      openTabs: ['c-2'],
    })
    const queued = dbMod.dbAll("SELECT * FROM sync_queue WHERE entity_type = 'workspace_state' AND entity_id = 'u-ws'")
    assert.equal(queued.length, 1)

    const fetched = await invoke('database:getEntityRow', { entityType: 'workspace_state', entityId: 'u-ws' })
    assert.ok(fetched, 'database:getEntityRow must return the local workspace_state row')
    assert.equal(fetched.user_id, 'u-ws')
    assert.equal(fetched.current_book_id, 'b-2')

    // Stale cloud row must not overwrite newer pending local workspace_state
    const staleRes = await invoke('database:upsertCloudRow', {
      entityType: 'workspace_state',
      row: {
        user_id: 'u-ws',
        current_book_id: 'b-old',
        open_tabs: '[]',
        panel_state: '{}',
        updated_at: '2020-01-01T00:00:00.000Z',
      },
    })
    assert.equal(staleRes.inserted, false)
    assert.equal(dbMod.dbGet("SELECT current_book_id FROM workspace_state WHERE user_id = 'u-ws'").current_book_id, 'b-2')

    // Newer cloud row (with no id field, matching syncService.ts pull) updates existing local row in-place
    const newerRes = await invoke('database:upsertCloudRow', {
      entityType: 'workspace_state',
      row: {
        user_id: 'u-ws',
        current_book_id: 'b-cloud',
        current_chapter_id: 'c-cloud',
        open_tabs: '["c-cloud"]',
        panel_state: '{"sidebarOpen":false,"aiPanelOpen":false}',
        updated_at: '2099-01-01T00:00:00.000Z',
      },
    })
    assert.equal(newerRes.inserted, true)
    const wsRows = dbMod.dbAll("SELECT * FROM workspace_state WHERE user_id = 'u-ws'")
    assert.equal(wsRows.length, 1)
    assert.equal(wsRows[0].current_book_id, 'b-cloud')

    // Synthetic non-UUID studio tab IDs (maps-<uuid>, relationships-<uuid>) must be nulled before Postgres UUID upload
    const syncSrc = readFileSync(join(appDir, 'src/renderer/src/services/syncService.ts'), 'utf8')
    assert.match(syncSrc, /export function formatWorkspaceStateForCloud/)
    assert.match(syncSrc, /!UUID_RE\.test\(cloudRow\.current_chapter_id\)/)
  })

  it('rolls back both SQLite DB and sidecar assets atomically when .wyt archive restore fails mid-commit (AUD-007)', async () => {
    const dirOld = join(tmpRoot, 'ud-aud-007-old')
    const dirSrc = join(tmpRoot, 'ud-aud-007-src')
    const mapUuidA = '11111111-1111-4111-8111-111111111111'
    const mapUuidB = '22222222-2222-4222-8222-222222222222'
    const pngStub = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])

    // Build a valid source archive from dirSrc
    activeUserData = dirSrc
    await dbMod.initDatabase()
    let db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('u-new', 'new@example.com')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-new', 'u-new', 'New Archive Book')")
    dbMod.saveDb()
    mkdirSync(join(dirSrc, 'map-data'), { recursive: true })
    mkdirSync(join(dirSrc, 'map-images'), { recursive: true })
    mkdirSync(join(dirSrc, 'themes'), { recursive: true })
    writeFileSync(join(dirSrc, 'map-data', `${mapUuidA}.json`), '[{"id":"new-a"}]', 'utf8')
    writeFileSync(join(dirSrc, 'map-data', `${mapUuidB}.json`), '[{"id":"new-b"}]', 'utf8')
    writeFileSync(join(dirSrc, 'map-images', mapUuidA), pngStub)
    writeFileSync(join(dirSrc, 'themes', 'custom-themes.json'), '{"themes":[{"id":"t-new"}]}', 'utf8')
    const { entries } = archiveMod.buildWorkspaceArchiveEntries()
    const validZip = archiveMod.buildZipBuffer(entries)

    // Prepare live workspace in dirOld with existing DB + sidecar files
    activeUserData = dirOld
    await dbMod.initDatabase()
    db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('u-old', 'old@example.com')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-old', 'u-old', 'Original Live Book')")
    dbMod.saveDb()
    mkdirSync(join(dirOld, 'map-data'), { recursive: true })
    mkdirSync(join(dirOld, 'themes'), { recursive: true })
    writeFileSync(join(dirOld, 'map-data', `${mapUuidA}.json`), '[{"id":"old-a"}]', 'utf8')
    writeFileSync(join(dirOld, 'themes', 'custom-themes.json'), '{"themes":[{"id":"t-old"}]}', 'utf8')

    // Inject a failure on the 2nd sidecar commit write (after DB was replaced)
    let writeCount = 0
    await assert.rejects(
      () =>
        archiveMod.restoreWorkspaceArchiveFromBuffer(validZip, {
          writeSidecarFile: (targetPath, data) => {
            writeCount += 1
            if (writeCount === 2) throw new Error('Simulated ENOSPC during sidecar restore')
            writeFileSync(targetPath, data)
          },
        }),
      /ENOSPC/
    )

    // Both DB and sidecar files must be fully rolled back to dirOld's pre-restore state
    assert.equal(dbMod.dbGet("SELECT title FROM books WHERE id = 'b-old'")?.title, 'Original Live Book')
    assert.equal(dbMod.dbGet("SELECT title FROM books WHERE id = 'b-new'"), undefined)
    assert.equal(readFileSync(join(dirOld, 'map-data', `${mapUuidA}.json`), 'utf8'), '[{"id":"old-a"}]')
    assert.equal(existsSync(join(dirOld, 'map-data', `${mapUuidB}.json`)), false)
    assert.equal(readFileSync(join(dirOld, 'themes', 'custom-themes.json'), 'utf8'), '{"themes":[{"id":"t-old"}]}')

    // Malformed map-data JSON inside an archive must reject instead of silently skipping
    const badEntries = entries.map((e) =>
      e.name === `map-data/${mapUuidA}.json` ? { name: e.name, data: Buffer.from('{not-json', 'utf8') } : e
    )
    const badZip = archiveMod.buildZipBuffer(badEntries)
    await assert.rejects(() => archiveMod.restoreWorkspaceArchiveFromBuffer(badZip), /malformed JSON/i)
    assert.equal(dbMod.dbGet("SELECT title FROM books WHERE id = 'b-old'")?.title, 'Original Live Book')
  })

  it('reconciles .wyt archive ownership across Cloud -> Local, mixed DB -> Local, Local -> Cloud, same-account isolation, and rollback', async () => {
    const mapUuid = '33333333-3333-4333-8333-333333333333'
    const mapUuid2 = '44444444-4444-4444-8444-444444444444'
    const pngStub = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])

    const registerWorkspaceHandlers = () => {
      const handlers = new Map()
      const fakeIpc = { handle: (ch, fn) => handlers.set(ch, fn) }
      booksIpcMod.registerBookHandlers(fakeIpc)
      chaptersIpcMod.registerChapterHandlers(fakeIpc)
      databaseIpcMod.registerDatabaseHandlers(fakeIpc)
      return (ch, ...args) => handlers.get(ch)({}, ...args)
    }

    // 1. Cloud -> Local (both legacy without exportedByUserId and new with exportedByUserId)
    const dirCloud = join(tmpRoot, 'ud-arch-cloud-src')
    activeUserData = dirCloud
    await dbMod.initDatabase()
    let db = dbMod.getDb()
    db.run("INSERT INTO users (id, email, display_name) VALUES ('cloud-uuid-1', 'cloud@example.com', 'Cloud Author')")
    db.run("INSERT INTO settings (id, user_id, theme) VALUES ('set-c1', 'cloud-uuid-1', 'dark')")
    db.run("INSERT INTO books (id, user_id, title, synced, cloud_id) VALUES ('b-active', 'cloud-uuid-1', 'Cloud Novel', 1, 'cb-1')")
    db.run("INSERT INTO books (id, user_id, title, deleted_at, synced, cloud_id) VALUES ('b-trash', 'cloud-uuid-1', 'Trashed Novel', '2026-12-01T00:00:00Z', 1, 'cb-2')")
    db.run("INSERT INTO chapters (id, book_id, title, content, word_count, chapter_order, synced, cloud_id) VALUES ('ch-1', 'b-active', 'Chapter 1', '<p>Hello</p>', 1, 0, 1, 'cc-1')")
    db.run("INSERT INTO characters (id, book_id, name) VALUES ('char-1', 'b-active', 'Aria')")
    db.run("INSERT INTO locations (id, book_id, name) VALUES ('loc-1', 'b-active', 'Harbor')")
    db.run("INSERT INTO notes (id, book_id, title, content) VALUES ('note-1', 'b-active', 'Outline', '<p>Beat</p>')")
    db.run("INSERT INTO chapter_versions (id, chapter_id, user_id, content, word_count) VALUES ('cv-1', 'ch-1', 'cloud-uuid-1', '<p>V1</p>', 1)")
    db.run("INSERT INTO workspace_state (id, user_id, current_book_id, current_chapter_id) VALUES ('ws-1', 'cloud-uuid-1', 'b-active', 'ch-1')")
    db.run("INSERT INTO sync_queue (id, entity_type, entity_id, operation, status) VALUES ('sq-1', 'book', 'b-active', 'update', 'pending')")
    dbMod.saveDb()
    mkdirSync(join(dirCloud, 'map-data'), { recursive: true })
    mkdirSync(join(dirCloud, 'map-images'), { recursive: true })
    writeFileSync(join(dirCloud, 'map-data', `${mapUuid}.json`), '[{"id":"land-c"}]', 'utf8')
    writeFileSync(join(dirCloud, 'map-images', mapUuid), pngStub)

    const legacyEntries = archiveMod.buildWorkspaceArchiveEntries().entries
    const legacyManifest = JSON.parse(legacyEntries.find((e) => e.name === 'manifest.json').data.toString('utf8'))
    assert.equal(legacyManifest.exportedByUserId, undefined)
    const legacyZip = archiveMod.buildZipBuffer(legacyEntries)

    const taggedEntries = archiveMod.buildWorkspaceArchiveEntries({ exportedByUserId: 'cloud-uuid-1' }).entries
    const taggedManifest = JSON.parse(taggedEntries.find((e) => e.name === 'manifest.json').data.toString('utf8'))
    assert.equal(taggedManifest.exportedByUserId, 'cloud-uuid-1')
    const taggedZip = archiveMod.buildZipBuffer(taggedEntries)

    for (const [idx, zipBytes] of [legacyZip, taggedZip].entries()) {
      const dirLocal = join(tmpRoot, `ud-arch-local-${idx}`)
      activeUserData = dirLocal
      await dbMod.initDatabase()
      const invoke = registerWorkspaceHandlers()

      const res = await archiveMod.restoreWorkspaceArchiveFromBuffer(zipBytes, {
        targetUser: { id: 'local-guest', email: 'local@device', displayName: 'Local Writer' },
      })
      assert.equal(res.restoredBooks, 1)
      assert.equal(res.reassignedBooks, 2)
      assert.equal(res.restoredMapData, 1)
      assert.equal(res.restoredMapImages, 1)

      const activeBooks = await invoke('books:getAll', 'local-guest')
      assert.deepEqual(activeBooks.map((b) => b.id), ['b-active'])
      assert.equal(activeBooks[0].synced, 0)
      assert.equal(activeBooks[0].cloud_id, null)

      const deletedBooks = await invoke('books:getDeleted', 'local-guest')
      assert.deepEqual(deletedBooks.map((b) => b.id), ['b-trash'])

      const chapters = await invoke('chapters:getByBook', 'b-active')
      assert.equal(chapters.length, 1)
      assert.equal(chapters[0].synced, 0)
      assert.equal(chapters[0].cloud_id, null)

      assert.equal(dbMod.dbGet("SELECT name FROM characters WHERE id = 'char-1'")?.name, 'Aria')
      assert.equal(dbMod.dbGet("SELECT name FROM locations WHERE id = 'loc-1'")?.name, 'Harbor')
      assert.equal(dbMod.dbGet("SELECT title FROM notes WHERE id = 'note-1'")?.title, 'Outline')
      assert.equal(dbMod.dbGet("SELECT user_id FROM chapter_versions WHERE id = 'cv-1'")?.user_id, 'local-guest')
      assert.equal(dbMod.dbGet("SELECT theme FROM settings WHERE user_id = 'local-guest'")?.theme, 'dark')
      assert.equal(
        dbMod.dbGet("SELECT current_book_id FROM workspace_state WHERE user_id = 'local-guest'")?.current_book_id,
        'b-active'
      )
      assert.equal(dbMod.dbAll('SELECT id FROM sync_queue').length, 0)
      assert.deepEqual(
        dbMod.dbAll('SELECT id FROM users').map((u) => u.id),
        ['local-guest']
      )
      assert.equal(readFileSync(join(dirLocal, 'map-data', `${mapUuid}.json`), 'utf8'), '[{"id":"land-c"}]')
      assert.deepEqual(readFileSync(join(dirLocal, 'map-images', mapUuid)), pngStub)
    }

    // 2. Mixed DB (cloud + existing local book) -> Local .wyt restore
    const dirMixed = join(tmpRoot, 'ud-arch-mixed')
    activeUserData = dirMixed
    await dbMod.initDatabase()
    db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('cloud-uuid-2', 'c2@example.com')")
    db.run("INSERT INTO users (id, email) VALUES ('local-guest', 'local@device')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-cloud-mix', 'cloud-uuid-2', 'Cloud Mix')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-local-mix', 'local-guest', 'Local Mix')")
    dbMod.saveDb()
    const mixedZip = archiveMod.buildZipBuffer(
      archiveMod.buildWorkspaceArchiveEntries({ exportedByUserId: 'cloud-uuid-2' }).entries
    )

    activeUserData = join(tmpRoot, 'ud-arch-mixed-dest')
    await dbMod.initDatabase()
    const invokeMixed = registerWorkspaceHandlers()
    const mixedRes = await archiveMod.restoreWorkspaceArchiveFromBuffer(mixedZip, {
      targetUser: { id: 'local-guest', email: 'local@device', displayName: 'Local Writer' },
    })
    assert.equal(mixedRes.reassignedBooks, 1)
    assert.equal(mixedRes.restoredBooks, 2)
    const mixedBooks = await invokeMixed('books:getAll', 'local-guest')
    assert.deepEqual(mixedBooks.map((b) => b.id).sort(), ['b-cloud-mix', 'b-local-mix'])
    assert.deepEqual(
      dbMod.dbAll('SELECT id FROM users').map((u) => u.id),
      ['local-guest']
    )

    // 3. Local -> Cloud .wyt restore
    const dirGuestSrc = join(tmpRoot, 'ud-arch-guest-src')
    activeUserData = dirGuestSrc
    await dbMod.initDatabase()
    db = dbMod.getDb()
    db.run("INSERT INTO users (id, email, display_name) VALUES ('local-guest', 'local@device', 'Local Writer')")
    db.run("INSERT INTO settings (id, user_id, theme) VALUES ('set-g1', 'local-guest', 'dark')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-guest', 'local-guest', 'Guest Manuscript')")
    db.run("INSERT INTO chapters (id, book_id, title) VALUES ('ch-g1', 'b-guest', 'Prologue')")
    db.run("INSERT INTO chapter_versions (id, chapter_id, user_id, content) VALUES ('cv-g1', 'ch-g1', 'local-guest', '<p>Draft</p>')")
    db.run("INSERT INTO workspace_state (id, user_id, current_book_id) VALUES ('ws-g1', 'local-guest', 'b-guest')")
    db.run("INSERT INTO sync_queue (id, entity_type, entity_id, operation, status) VALUES ('sq-g1', 'book', 'b-guest', 'create', 'pending')")
    dbMod.saveDb()
    const guestZip = archiveMod.buildZipBuffer(
      archiveMod.buildWorkspaceArchiveEntries({ exportedByUserId: 'local-guest' }).entries
    )

    activeUserData = join(tmpRoot, 'ud-arch-cloud-dest')
    await dbMod.initDatabase()
    const invokeCloudDest = registerWorkspaceHandlers()
    const cloudDestRes = await archiveMod.restoreWorkspaceArchiveFromBuffer(guestZip, {
      targetUser: { id: 'cloud-target-1', email: 'writer@example.com', displayName: 'Cloud Writer' },
    })
    assert.equal(cloudDestRes.restoredBooks, 1)
    assert.equal(cloudDestRes.reassignedBooks, 1)
    const cloudDestBooks = await invokeCloudDest('books:getAll', 'cloud-target-1')
    assert.deepEqual(cloudDestBooks.map((b) => b.id), ['b-guest'])
    assert.equal(dbMod.dbGet("SELECT user_id FROM chapter_versions WHERE id = 'cv-g1'")?.user_id, 'cloud-target-1')
    assert.equal(dbMod.dbGet("SELECT theme FROM settings WHERE user_id = 'cloud-target-1'")?.theme, 'dark')
    assert.equal(
      dbMod.dbGet("SELECT current_book_id FROM workspace_state WHERE user_id = 'cloud-target-1'")?.current_book_id,
      'b-guest'
    )
    assert.equal(dbMod.dbAll('SELECT id FROM sync_queue').length, 0)
    assert.equal(await invokeCloudDest('database:canAutoBackup', 'cloud-target-1'), true)

    // 4. Same-account Cloud restore with separate local-guest book preserves isolation
    const dirSame = join(tmpRoot, 'ud-arch-same-src')
    activeUserData = dirSame
    await dbMod.initDatabase()
    db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('cloud-same', 'same@example.com')")
    db.run("INSERT INTO users (id, email) VALUES ('local-guest', 'local@device')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-mine', 'cloud-same', 'Cloud Owned')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-separate-guest', 'local-guest', 'Separate Guest')")
    dbMod.saveDb()
    const sameZip = archiveMod.buildZipBuffer(
      archiveMod.buildWorkspaceArchiveEntries({ exportedByUserId: 'cloud-same' }).entries
    )

    activeUserData = join(tmpRoot, 'ud-arch-same-dest')
    await dbMod.initDatabase()
    const invokeSame = registerWorkspaceHandlers()
    const sameRes = await archiveMod.restoreWorkspaceArchiveFromBuffer(sameZip, {
      targetUser: { id: 'cloud-same', email: 'same@example.com' },
    })
    assert.equal(sameRes.reassignedBooks, 0)
    assert.equal(sameRes.restoredBooks, 1)
    assert.deepEqual(
      (await invokeSame('books:getAll', 'cloud-same')).map((b) => b.id),
      ['b-mine']
    )
    assert.equal(dbMod.dbGet("SELECT user_id FROM books WHERE id = 'b-separate-guest'")?.user_id, 'local-guest')

    // 5. Atomic rollback when sidecar write fails after DB replacement + ownership reconciliation
    const dirRbSrc = join(tmpRoot, 'ud-arch-rb-src')
    activeUserData = dirRbSrc
    await dbMod.initDatabase()
    db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('cloud-uuid-rb', 'rb@example.com')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-cloud-rb', 'cloud-uuid-rb', 'Cloud Rollback Book')")
    dbMod.saveDb()
    mkdirSync(join(dirRbSrc, 'map-data'), { recursive: true })
    writeFileSync(join(dirRbSrc, 'map-data', `${mapUuid}.json`), '[{"id":"new-a"}]', 'utf8')
    writeFileSync(join(dirRbSrc, 'map-data', `${mapUuid2}.json`), '[{"id":"new-b"}]', 'utf8')
    const rbZip = archiveMod.buildZipBuffer(
      archiveMod.buildWorkspaceArchiveEntries({ exportedByUserId: 'cloud-uuid-rb' }).entries
    )

    const dirRbLive = join(tmpRoot, 'ud-arch-rb-live')
    activeUserData = dirRbLive
    await dbMod.initDatabase()
    db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('local-guest', 'local@device')")
    db.run("INSERT INTO books (id, user_id, title) VALUES ('b-live-local', 'local-guest', 'Live Local Book')")
    dbMod.saveDb()
    mkdirSync(join(dirRbLive, 'map-data'), { recursive: true })
    writeFileSync(join(dirRbLive, 'map-data', `${mapUuid}.json`), '[{"id":"old-a"}]', 'utf8')

    let sidecarWrites = 0
    await assert.rejects(
      () =>
        archiveMod.restoreWorkspaceArchiveFromBuffer(rbZip, {
          targetUser: { id: 'local-guest', email: 'local@device' },
          writeSidecarFile: (targetPath, data) => {
            sidecarWrites += 1
            if (sidecarWrites === 2) throw new Error('Simulated ENOSPC after reconciliation')
            writeFileSync(targetPath, data)
          },
        }),
      /ENOSPC/
    )
    assert.equal(dbMod.dbGet("SELECT title FROM books WHERE id = 'b-live-local'")?.title, 'Live Local Book')
    assert.equal(dbMod.dbGet("SELECT title FROM books WHERE id = 'b-cloud-rb'"), undefined)
    assert.equal(readFileSync(join(dirRbLive, 'map-data', `${mapUuid}.json`), 'utf8'), '[{"id":"old-a"}]')
    assert.equal(existsSync(join(dirRbLive, 'map-data', `${mapUuid2}.json`)), false)
  })

  it('recovers newer crash-recovery drafts bound to account/book, clears stale drafts, and wires UI restore (AUD-008)', () => {
    const store = new Map()
    const storage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, v) },
      removeItem: (k) => { store.delete(k) },
    }

    const baseTime = Date.parse('2026-12-06T12:00:00.000Z')
    recoveryDraftMod.writeRecoveryDraftRecord(
      storage,
      'chap-1',
      { content: '<p>Unsaved crash paragraph</p>', wordCount: 3 },
      { userId: 'user-a', bookId: 'book-1' },
      baseTime + 10_000
    )

    // Different user must not see or delete user-a's draft
    assert.equal(
      recoveryDraftMod.findRecoverableChapterDraft(storage, 'chap-1', '<p>Saved</p>', '2026-12-06 12:00:00', {
        userId: 'user-b',
        bookId: 'book-1',
      }),
      null
    )
    assert.ok(recoveryDraftMod.readRecoveryDraftRecord(storage, 'chap-1'))

    // Matching user/book recovers newer draft
    const recovered = recoveryDraftMod.findRecoverableChapterDraft(
      storage,
      'chap-1',
      '<p>Saved</p>',
      '2026-12-06 12:00:00',
      { userId: 'user-a', bookId: 'book-1' }
    )
    assert.ok(recovered)
    assert.equal(recovered.content, '<p>Unsaved crash paragraph</p>')
    assert.equal(recovered.wordCount, 3)

    // Stale draft (DB updated_at newer than savedAt) is discarded automatically
    assert.equal(
      recoveryDraftMod.findRecoverableChapterDraft(storage, 'chap-1', '<p>Newer DB save</p>', '2026-12-06 12:05:00', {
        userId: 'user-a',
        bookId: 'book-1',
      }),
      null
    )
    assert.equal(recoveryDraftMod.readRecoveryDraftRecord(storage, 'chap-1'), null)

    // Verify continuous-typing max-wait cap and RichEditor restore UI wiring
    const editorSaveSrc = readFileSync(join(appDir, 'src/renderer/src/hooks/useEditorSave.ts'), 'utf8')
    const richEditorSrc = readFileSync(join(appDir, 'src/renderer/src/components/editor/RichEditor.tsx'), 'utf8')
    assert.match(editorSaveSrc, /journalDeadline/)
    assert.match(richEditorSrc, /findRecoverableChapterDraft/)
    assert.match(richEditorSrc, /recovery-draft-banner/)
    assert.match(richEditorSrc, /Restore draft/)
  })

  it('soft-deletes books into the Recycle Bin, restores with chapters and maps intact, and permanently deletes on demand', async () => {
    activeUserData = join(tmpRoot, 'ud-recycle-bin')
    await dbMod.initDatabase()
    const db = dbMod.getDb()
    db.run("INSERT INTO users (id, email) VALUES ('u-trash', 'trash@example.com')")
    db.run("INSERT INTO users (id, email) VALUES ('local-guest', 'local@device')")
    dbMod.saveDb()

    const handlers = new Map()
    const fakeIpc = { handle: (ch, fn) => handlers.set(ch, fn) }
    booksIpcMod.registerBookHandlers(fakeIpc)
    chaptersIpcMod.registerChapterHandlers(fakeIpc)
    mapsMod.registerMapHandlers(fakeIpc)
    databaseIpcMod.registerDatabaseHandlers(fakeIpc)
    const invoke = (ch, ...args) => handlers.get(ch)({}, ...args)

    const bookA = await invoke('books:create', { userId: 'u-trash', title: 'Accidental Delete', genre: 'Fantasy' })
    const bookB = await invoke('books:create', { userId: 'u-trash', title: 'Second Trash Book', genre: 'Sci-Fi' })
    const chapA = await invoke('chapters:create', { bookId: bookA.id, title: 'Chapter One' })
    await invoke('chapters:save', { id: chapA.id, content: '<p>Keep this prose safe.</p>', wordCount: 4 })
    const mapA = await invoke('maps:create', { bookId: bookA.id, name: 'World Map' })
    await invoke('maps:saveFeatures', { mapId: mapA.id, payload: JSON.stringify([{ id: 's1', type: 'stamp' }]) })
    const mapFileA = join(activeUserData, 'map-data', `${mapA.id}.json`)
    assert.equal(existsSync(mapFileA), true)

    // Soft-delete bookA -> disappears from active books, appears in Recycle Bin, keeps chapters + map file
    await invoke('books:delete', bookA.id)
    const activeAfterSoftDelete = await invoke('books:getAll', 'u-trash')
    assert.equal(activeAfterSoftDelete.some((b) => b.id === bookA.id), false)
    assert.equal(activeAfterSoftDelete.some((b) => b.id === bookB.id), true)
    assert.equal(await invoke('books:getById', bookA.id), undefined)

    const deletedRows = await invoke('books:getDeleted', 'u-trash')
    assert.equal(deletedRows.length, 1)
    assert.equal(deletedRows[0].id, bookA.id)
    assert.equal(Number(deletedRows[0].chapter_count), 1)
    assert.equal(Number(deletedRows[0].word_count), 4)
    assert.ok(deletedRows[0].deleted_at)
    assert.equal(existsSync(mapFileA), true, 'Soft-delete must preserve disk-backed map files')

    // Cloud pull must not overwrite or resurrect a locally trashed book
    const pullRes = await invoke('database:upsertCloudRow', {
      entityType: 'book',
      row: {
        id: bookA.id,
        user_id: 'u-trash',
        title: 'Cloud Version',
        updated_at: '2099-01-01T00:00:00.000Z',
      },
    })
    assert.equal(pullRes.inserted, false)

    // Restore bookA -> returns to active books with chapters & map file intact and re-queues cloud sync
    const restored = await invoke('books:restore', bookA.id)
    assert.ok(restored)
    assert.equal(restored.deleted_at, null)
    const activeAfterRestore = await invoke('books:getAll', 'u-trash')
    assert.equal(activeAfterRestore.some((b) => b.id === bookA.id), true)
    assert.equal((await invoke('books:getDeleted', 'u-trash')).length, 0)
    const chaptersAfterRestore = await invoke('chapters:getByBook', bookA.id)
    assert.equal(chaptersAfterRestore.length, 1)
    assert.equal(chaptersAfterRestore[0].content, '<p>Keep this prose safe.</p>')
    assert.equal(existsSync(mapFileA), true)
    const queuedCreates = dbMod.dbAll(
      "SELECT entity_type, entity_id, operation FROM sync_queue WHERE entity_id IN (?, ?) AND operation = 'create'",
      [bookA.id, chapA.id]
    )
    assert.equal(queuedCreates.length, 2, 'Restore must re-enqueue book and chapters for cloud sync')

    // Soft-delete both books, permanently delete bookA (removes chapter + map file), then emptyTrash for bookB
    await invoke('books:delete', bookA.id)
    await invoke('books:delete', bookB.id)
    assert.equal((await invoke('books:getDeleted', 'u-trash')).length, 2)

    await invoke('books:permanentDelete', bookA.id)
    assert.equal(existsSync(mapFileA), false, 'Permanent delete must remove disk map-data files')
    assert.equal(dbMod.dbGet('SELECT id FROM books WHERE id = ?', [bookA.id]), undefined)
    assert.equal(dbMod.dbAll('SELECT id FROM chapters WHERE book_id = ?', [bookA.id]).length, 0)

    const emptyRes = await invoke('books:emptyTrash', 'u-trash')
    assert.deepEqual(emptyRes, { success: true, deletedCount: 1 })
    assert.equal((await invoke('books:getDeleted', 'u-trash')).length, 0)

    // Verify standardized destructive-action UX (Undo toast, type-to-confirm, no native confirm() in Settings)
    const settingsSrc = readFileSync(join(appDir, 'src/renderer/src/pages/settings/SettingsPage.tsx'), 'utf8')
    const dashboardSrc = readFileSync(join(appDir, 'src/renderer/src/pages/workspace/Dashboard.tsx'), 'utf8')
    const sidebarSrc = readFileSync(join(appDir, 'src/renderer/src/components/layout/Sidebar.tsx'), 'utf8')
    assert.equal(/\bconfirm\(/.test(settingsSrc), false, 'SettingsPage must use styled ConfirmModal instead of native confirm()')
    assert.match(settingsSrc, /permanentDeleteConfirmText/)
    assert.match(settingsSrc, /emptyTrashConfirmText/)
    assert.match(dashboardSrc, /label:\s*'Undo'/)
    assert.match(sidebarSrc, /label:\s*'Undo'/)
  })

  it('aggregates all Story Bible lore into the single-tab Story Wiki hub with filtering, tags, thumbnails, and Studio routing', () => {
    const entries = storyWikiModelMod.buildStoryWikiEntries({
      bookId: 'book-1',
      wiki: [
        {
          id: 'w1',
          book_id: 'book-1',
          title: 'The Shattering',
          content: '<p>A cataclysm that split the <strong>eastern</strong> sea.</p>',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-05T00:00:00Z',
        },
        {
          id: 'w-other',
          book_id: 'book-2',
          title: 'Foreign Book Article',
          content: '<p>Should be excluded</p>',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-05T00:00:00Z',
        },
      ],
      characters: [
        {
          id: 'c1',
          book_id: 'book-1',
          name: 'Lyra Vance',
          nickname: 'The Navigator',
          age: '28',
          gender: 'Female',
          appearance: 'Silver cloak',
          personality: 'Resolute cartographer',
          goals: 'Chart the sunken archipelago',
          relationships: '',
          notes: '',
          image_url: 'data:image/png;base64,AAAA',
          created_at: '2026-01-02T00:00:00Z',
          updated_at: '2026-01-06T00:00:00Z',
        },
      ],
      locations: [
        {
          id: 'l1',
          book_id: 'book-1',
          name: 'Oakhaven',
          description: 'Misty cliffside port.',
          culture: 'Guild-run maritime republic',
          history: '',
          notes: '',
          created_at: '2026-01-02T00:00:00Z',
          updated_at: '2026-01-03T00:00:00Z',
        },
      ],
      organizations: [
        {
          id: 'o1',
          book_id: 'book-1',
          title: 'Cartographers Guild',
          content: '<p>Keepers of sea charts.</p>',
          created_at: '2026-01-02T00:00:00Z',
          updated_at: '2026-01-04T00:00:00Z',
        },
      ],
      worldRules: [
        {
          id: 'r1',
          book_id: 'book-1',
          title: 'Tidebinding',
          content: '<p>Requires lunar salt.</p>',
          created_at: '2026-01-02T00:00:00Z',
          updated_at: '2026-01-02T00:00:00Z',
        },
      ],
      codex: [
        {
          id: 'x1',
          book_id: 'book-1',
          title: 'Astrolabe of Dawn',
          content: '<p>Ancient brass instrument.</p>',
          created_at: '2026-01-02T00:00:00Z',
          updated_at: '2026-01-07T00:00:00Z',
        },
      ],
      chapters: [{ id: 'ch1', book_id: 'book-1', title: 'Chapter 1' }],
      notes: [],
      referenceDetailsByKey: {
        'wiki:w1': {
          fields: { Summary: 'The great coastal cataclysm.', Tags: 'History, Cataclysm' },
          links: [{ id: 'c1', type: 'character', role: 'Related' }],
          artwork: 'data:image/webp;base64,BBBB',
        },
        'codex:x1': {
          fields: { Category: 'Relic', Summary: 'Navigates storms.' },
          links: [],
        },
      },
    })

    assert.equal(entries.length, 6, 'Should include all 6 lore types for book-1 and exclude book-2')
    const counts = storyWikiModelMod.countStoryWikiByCategory(entries)
    assert.deepEqual(counts, {
      all: 6,
      wiki: 1,
      character: 1,
      location: 1,
      organization: 1,
      world_rule: 1,
      codex: 1,
    })

    const wikiCard = entries.find((e) => e.id === 'w1')
    assert.equal(wikiCard.thumbnail, 'data:image/webp;base64,BBBB')
    assert.deepEqual(wikiCard.tags, ['History', 'Cataclysm'])
    assert.equal(wikiCard.links.length, 1)
    assert.equal(wikiCard.links[0].title, 'Lyra Vance')

    const byTag = storyWikiModelMod.filterStoryWikiEntries(entries, {
      query: '',
      category: 'all',
      tag: 'cataclysm',
      sort: 'updated',
    })
    assert.equal(byTag.length, 1)
    assert.equal(byTag[0].id, 'w1')

    const alpha = storyWikiModelMod.filterStoryWikiEntries(entries, {
      query: '',
      category: 'all',
      tag: null,
      sort: 'alpha',
    })
    assert.equal(alpha[0].title, 'Astrolabe of Dawn')

    // Verify single-tab Story Wiki wiring in Sidebar, EditorView, and workspaceStore
    const sidebarSrc = readFileSync(join(appDir, 'src/renderer/src/components/layout/Sidebar.tsx'), 'utf8')
    const editorViewSrc = readFileSync(join(appDir, 'src/renderer/src/pages/workspace/EditorView.tsx'), 'utf8')
    const storeSrc = readFileSync(join(appDir, 'src/renderer/src/stores/workspaceStore.ts'), 'utf8')
    assert.match(sidebarSrc, /openBookTab\(`wiki-\$\{currentBook\.id\}`, 'wiki', 'Wiki'\)/)
    assert.doesNotMatch(sidebarSrc, /<EntityTree[\s\S]*?title="Wiki"/)
    assert.match(editorViewSrc, /StoryWikiView/)
    assert.match(editorViewSrc, /NoteEditor/)
    assert.match(storeSrc, /wikiSelection/)
    const noteEditorSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/NoteEditor.tsx'), 'utf8')
    assert.match(noteEditorSrc, /Start writing your note/)
    assert.match(noteEditorSrc, /Add tag/)
  })

  it('activates local AI without an API key, normalizes stored provider config, and auto-saves on Test Connection', () => {
    assert.equal(
      aiConfigMod.getAIConfigurationError({ ai_provider: 'ollama', ai_api_key: '', ai_settings: {} }),
      undefined
    )
    assert.equal(
      aiConfigMod.getAIConfigurationError({ ai_provider: '  Ollama ', ai_api_key: '', ai_settings: JSON.stringify({ ollama: { model: 'qwen2.5:7b' } }) }),
      undefined
    )
    assert.equal(
      aiConfigMod.getAIConfigurationError({ ai_provider: 'lmstudio', ai_api_key: '', ai_settings: {} }),
      undefined
    )
    assert.equal(
      aiConfigMod.getAIConfigurationError({
        ai_provider: 'custom',
        ai_api_key: '',
        ai_settings: JSON.stringify({ custom: { baseUrl: 'http://127.0.0.1:8080/v1' } }),
      }),
      undefined
    )
    assert.equal(
      aiConfigMod.getAIConfigurationError({ ai_provider: 'openai', ai_api_key: '', ai_settings: {} }),
      'Set an AI API key in Settings first.'
    )

    const resolved = aiConfigMod.resolveAISettings(
      'Ollama',
      'sk-legacy-should-not-leak',
      JSON.stringify({ ollama: { model: 'qwen2.5:7b' } })
    )
    assert.equal(resolved.model, 'qwen2.5:7b')
    assert.equal(resolved.apiKey, undefined)

    const settingsSrc = readFileSync(join(appDir, 'src/renderer/src/pages/settings/SettingsPage.tsx'), 'utf8')
    assert.match(settingsSrc, /normalizeProviderSettingsMap/)
    assert.match(settingsSrc, /Not active yet — click Test Connection or Save Settings to activate this provider\./)
    assert.match(settingsSrc, /Connected & saved\\nUsing: \$\{modelToUse\}\\nReady to use\./)
    assert.match(settingsSrc, /const updated = await window\.api\.settings\.update\(\{\s*userId: user\.id,\s*aiProvider,/s)

    const voiceSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/VoiceIntelligenceTab.tsx'), 'utf8')
    assert.doesNotMatch(voiceSrc, /Check your API key or try again\./)
    assert.match(voiceSrc, /Check your AI provider settings or try again\./)

    const chatStudioSrc = readFileSync(join(appDir, 'src/renderer/src/pages/workspace/ChatStudioPage.tsx'), 'utf8')
    assert.match(chatStudioSrc, /id="chat-ai-model-picker"/)
    assert.match(chatStudioSrc, /id="chat-ai-provider-select"/)
    assert.match(chatStudioSrc, /persistAiSelection/)
  })

  it('checks GitHub Releases updates safely, handles auto-update and fallback flows, and wires Settings -> Updates UI', async () => {
    const { EventEmitter } = require('node:events')

    // Shared semver, release notes & URL containment helpers
    assert.equal(updaterSharedMod.compareSemver('v1.2.0', '1.1.9'), 1)
    assert.equal(updaterSharedMod.compareSemver('1.0.0', 'v1.0.0'), 0)
    assert.equal(updaterSharedMod.compareSemver('1.0.0-beta.1', '1.0.0'), -1)
    assert.equal(updaterSharedMod.compareSemver('1.0.0-beta.2', '1.0.0-beta.1'), 1)

    const notes = updaterSharedMod.formatReleaseNotes('<p>Fixed <b>Local AI</b></p><li>Added updater</li>')
    assert.equal(notes, 'Fixed Local AI\n- Added updater')

    assert.equal(updaterSharedMod.isAllowedGitHubReleaseUrl('https://github.com/Arziii/Write-your-Thoughts/releases/tag/v1.1.0'), true)
    assert.equal(updaterSharedMod.isAllowedGitHubReleaseUrl('https://github.com/other/repo/releases'), false)
    assert.equal(updaterSharedMod.isAllowedGitHubReleaseUrl('http://github.com/Arziii/Write-your-Thoughts/releases'), false)

    // Packaged electron-updater happy path: check -> available -> download progress -> downloaded -> quitAndInstall
    const emitter = new EventEmitter()
    let feedConfig = null
    let flushed = 0
    let closeApproved = 0
    let installedArgs = null
    const statuses = []
    const mockUpdater = {
      autoDownload: true,
      autoInstallOnAppQuit: false,
      allowPrerelease: true,
      setFeedURL: (cfg) => { feedConfig = cfg },
      on: (event, fn) => emitter.on(event, fn),
      checkForUpdates: async () => {
        emitter.emit('checking-for-update')
        emitter.emit('update-available', { version: '1.2.0', releaseDate: '2026-12-20T00:00:00Z', releaseNotes: '<p>Big update</p>' })
      },
      downloadUpdate: async () => {
        emitter.emit('download-progress', { percent: 50, transferred: 500, total: 1000, bytesPerSecond: 100 })
        emitter.emit('update-downloaded', { version: '1.2.0' })
      },
      quitAndInstall: (isSilent, isForceRunAfter) => {
        installedArgs = [isSilent, isForceRunAfter]
      },
    }

    const controller = updaterMainMod.createAppUpdaterController({
      autoUpdater: mockUpdater,
      currentVersion: '1.0.0',
      isPackaged: true,
      isDev: false,
      sendStatus: (s) => statuses.push(s),
      openExternal: async (url) => { openedExternalUrls.push(url) },
      flushBeforeInstall: () => { flushed += 1 },
      approveWindowClose: () => { closeApproved += 1 },
    })

    assert.equal(feedConfig.provider, 'github')
    assert.equal(feedConfig.owner, 'Arziii')
    assert.equal(feedConfig.repo, 'Write-your-Thoughts')
    assert.equal(mockUpdater.autoDownload, false)

    const afterCheck = await controller.checkForUpdates()
    assert.equal(afterCheck.status, 'available')
    assert.equal(afterCheck.availableVersion, '1.2.0')
    assert.equal(afterCheck.canAutoInstall, true)
    assert.equal(afterCheck.releaseNotes, 'Big update')

    const dlRes = await controller.downloadUpdate()
    assert.equal(dlRes.success, true)
    assert.ok(statuses.some((s) => s.status === 'downloading' && s.progress?.percent === 50))
    assert.equal(controller.getState().status, 'downloaded')

    const installRes = controller.quitAndInstall()
    assert.equal(installRes.success, true)
    assert.equal(flushed, 1)
    assert.equal(closeApproved, 1)
    assert.deepEqual(installedArgs, [false, true])

    // URL validation in openReleases falls back safely on untrusted URLs
    openedExternalUrls.length = 0
    await controller.openReleases('https://evil.example/installer.exe')
    assert.equal(openedExternalUrls[0], updaterSharedMod.GITHUB_RELEASES_URL)

    // Fallback to GitHub Releases API when latest.yml is missing (404)
    const fallbackEmitter = new EventEmitter()
    const fallbackController = updaterMainMod.createAppUpdaterController({
      autoUpdater: {
        autoDownload: false,
        autoInstallOnAppQuit: true,
        allowPrerelease: false,
        setFeedURL: () => {},
        on: (e, fn) => fallbackEmitter.on(e, fn),
        checkForUpdates: async () => {
          const err = new Error('Cannot find latest.yml in the latest release artifacts (404)')
          fallbackEmitter.emit('error', err)
          throw err
        },
        downloadUpdate: async () => {},
        quitAndInstall: () => {},
      },
      currentVersion: '1.0.0',
      isPackaged: true,
      isDev: false,
      sendStatus: () => {},
      openExternal: async () => {},
      flushBeforeInstall: () => {},
      approveWindowClose: () => {},
      fetchFn: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          tag_name: 'v1.3.0',
          name: 'Release 1.3.0',
          body: 'Fixed updater and local AI',
          published_at: '2026-12-20T06:00:00Z',
          html_url: 'https://github.com/Arziii/Write-your-Thoughts/releases/tag/v1.3.0',
          assets: [
            {
              name: 'Write-Your-Thoughts-Setup-1.3.0.exe',
              browser_download_url: 'https://github.com/Arziii/Write-your-Thoughts/releases/download/v1.3.0/Write-Your-Thoughts-Setup-1.3.0.exe',
            },
          ],
        }),
      }),
    })
    const fbAvailable = await fallbackController.checkForUpdates()
    assert.equal(fbAvailable.status, 'available')
    assert.equal(fbAvailable.availableVersion, '1.3.0')
    assert.equal(fbAvailable.canAutoInstall, false)
    assert.match(fbAvailable.downloadUrl, /Write-Your-Thoughts-Setup-1\.3\.0\.exe$/)

    // Dev mode with 404 (no releases published yet) returns not-available
    const dev404Controller = updaterMainMod.createAppUpdaterController({
      autoUpdater: {
        autoDownload: false,
        autoInstallOnAppQuit: true,
        allowPrerelease: false,
        setFeedURL: () => {},
        on: () => {},
        checkForUpdates: async () => { throw new Error('Should not run in dev') },
        downloadUpdate: async () => {},
        quitAndInstall: () => {},
      },
      currentVersion: '1.0.0',
      isPackaged: false,
      isDev: true,
      sendStatus: () => {},
      openExternal: async () => {},
      flushBeforeInstall: () => {},
      approveWindowClose: () => {},
      fetchFn: async () => ({ ok: false, status: 404, json: async () => ({}) }),
    })
    const devRes = await dev404Controller.checkForUpdates()
    assert.equal(devRes.status, 'not-available')
    assert.match(devRes.message, /No published GitHub releases/i)

    // Verify preload, mock, AppLayout banner, SearchModal, and Settings -> Updates UI wiring
    const preloadSrc = readFileSync(join(appDir, 'src/preload/index.ts'), 'utf8')
    const mockSrc = readFileSync(join(appDir, 'src/renderer/src/services/browserApiMock.ts'), 'utf8')
    const layoutSrc = readFileSync(join(appDir, 'src/renderer/src/layouts/AppLayout.tsx'), 'utf8')
    const searchSrc = readFileSync(join(appDir, 'src/renderer/src/components/ui/SearchModal.tsx'), 'utf8')
    const settingsSrc = readFileSync(join(appDir, 'src/renderer/src/pages/settings/SettingsPage.tsx'), 'utf8')

    for (const channel of ['updater:getState', 'updater:checkForUpdates', 'updater:downloadUpdate', 'updater:quitAndInstall', 'updater:openReleases']) {
      assert.ok(preloadSrc.includes(channel), `Missing preload channel ${channel}`)
    }
    assert.match(mockSrc, /checkForUpdates/)
    assert.match(mockSrc, /openReleases/)
    assert.match(layoutSrc, /App update available/)
    assert.match(searchSrc, /action-updates/)
    assert.match(settingsSrc, /id: 'updates', label: 'Updates'/)
    assert.match(settingsSrc, /id="settings-check-updates"/)
    assert.match(settingsSrc, /id="settings-install-update"/)

    // Verify frameless window controls are mounted on public auth routes and release workflow forwards Supabase secrets
    const appSrc = readFileSync(join(appDir, 'src/renderer/src/App.tsx'), 'utf8')
    const authBarSrc = readFileSync(join(appDir, 'src/renderer/src/components/ui/AuthWindowBar.tsx'), 'utf8')
    const releaseYml = readFileSync(join(appDir, '..', '.github/workflows/release.yml'), 'utf8')
    assert.match(appSrc, /<Route element=\{<AuthLayout \/>\}>/)
    assert.match(authBarSrc, /id="auth-titlebar-minimize"/)
    assert.match(authBarSrc, /id="auth-titlebar-maximize"/)
    assert.match(authBarSrc, /id="auth-titlebar-close"/)
    assert.match(releaseYml, /VITE_SUPABASE_URL:\s*\$\{\{\s*secrets\.VITE_SUPABASE_URL\s*\}\}/)
    assert.match(releaseYml, /VITE_SUPABASE_ANON_KEY:\s*\$\{\{\s*secrets\.VITE_SUPABASE_ANON_KEY\s*\}\}/)
  })

  it('builds budget-aware AI Chat book context and wires the Book Context picker', () => {
    const sampleContext = {
      book: {
        id: 'book-1',
        title: 'Untold Stories',
        genre: 'Fantasy',
        description: 'A quiet village hides an ancient secret beneath the salt marshes.',
      },
      chapters: [
        {
          id: 'ch-1',
          title: 'The Lantern at Dusk',
          chapter_order: 0,
          content: '<h1>The Lantern at Dusk</h1><p>Mara stepped onto the pier &amp; listened to the tide.</p>',
          word_count: 11,
        },
        {
          id: 'ch-2',
          title: 'Salt and Ash',
          chapter_order: 1,
          content: '<p>Beneath the pier, an iron bell tolled once.</p>',
          word_count: 8,
        },
      ],
      characters: [
        {
          name: 'Mara',
          nickname: 'Lightkeeper',
          age: '28',
          personality: 'Quiet and observant',
          goals: 'Protect the harbor',
        },
      ],
      locations: [
        {
          name: 'Salt Marsh Pier',
          description: 'Weathered planks stretching into fog.',
        },
      ],
      focusChapterId: null,
    }

    const whole = chatStudioMod.buildBookContextText(sampleContext, 5800)
    assert.equal(whole.truncated, false)
    assert.ok(whole.text.includes('BOOK: Untold Stories'))
    assert.ok(whole.text.includes('- Mara: aka Lightkeeper; Quiet and observant; Protect the harbor'))
    assert.ok(whole.text.includes('- Salt Marsh Pier: Weathered planks stretching into fog.'))
    assert.ok(whole.text.includes('Mara stepped onto the pier & listened to the tide.'))
    assert.ok(whole.text.includes('Beneath the pier, an iron bell tolled once.'))
    assert.ok(!whole.text.includes('<p>'), 'HTML tags must be stripped from chapter text')

    // Focused single-chapter scope omits other chapters
    const focused = chatStudioMod.buildBookContextText({ ...sampleContext, focusChapterId: 'ch-2' }, 5800)
    assert.ok(focused.text.includes('Salt and Ash'))
    assert.ok(focused.text.includes('an iron bell tolled once'))
    assert.ok(!focused.text.includes('Mara stepped onto the pier'))

    // Local AI budget strictly caps long manuscripts and marks truncated
    const longChapter = '<p>' + 'The lantern burned through the long winter night. '.repeat(250) + '</p>'
    const capped = chatStudioMod.buildBookContextText(
      {
        ...sampleContext,
        chapters: [{ ...sampleContext.chapters[0], content: longChapter }],
      },
      1200
    )
    assert.equal(capped.truncated, true)
    assert.ok(capped.text.length <= 1200, `Expected <= 1200 chars, got ${capped.text.length}`)

    // Verify ChatStudioPage wires the Book Context picker and chapter scope selector
    const chatPageSrc = readFileSync(join(appDir, 'src/renderer/src/pages/workspace/ChatStudioPage.tsx'), 'utf8')
    assert.match(chatPageSrc, /id="chat-book-context-picker"/)
    assert.match(chatPageSrc, /id="chat-book-chapter-scope"/)
    assert.match(chatPageSrc, /replyInStudio\(\s*settings,\s*pending,\s*controller\.signal,\s*attachedBookContext/)
  })

  it('targets the selected character in AI Voice Analysis and wires the inline correction chat', () => {
    const prompt = aiServiceMod.buildVoiceAnalysisPrompt({
      characterName: 'Andrew Quelch',
      characterNickname: 'Andy',
      otherCharacterNames: ['Andrew Quelch', 'Lanz Marrow', 'Lara'],
      storyContext: 'A quiet coastal town.',
      currentPatterns: ['Uses filler words like umm'],
      userCorrection: 'Those quotes belong to Lanz, not Andrew. Re-analyze Andrew only.',
    })
    assert.ok(prompt.includes('TARGET CHARACTER: Andrew Quelch (also known as "Andy")'))
    assert.ok(prompt.includes('OTHER CHARACTERS IN THIS BOOK'))
    assert.ok(prompt.includes('Lanz Marrow, Lara'))
    assert.ok(prompt.includes('LATEST AUTHOR CORRECTION / INSTRUCTION'))
    assert.ok(prompt.includes('Those quotes belong to Lanz, not Andrew'))

    const voiceTabSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/VoiceIntelligenceTab.tsx'), 'utf8')
    const charMgrSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/CharacterManager.tsx'), 'utf8')
    assert.match(voiceTabSrc, /id="voice-ai-correction-chat"/)
    assert.match(voiceTabSrc, /id="voice-ai-correction-input"/)
    assert.match(voiceTabSrc, /id="voice-ai-correction-send"/)
    assert.match(voiceTabSrc, /characterName:\s*resolvedName/)
    assert.match(voiceTabSrc, /otherCharacterNames/)
    assert.match(charMgrSrc, /characterName=\{formData\.name\}/)
  })

  it('tracks @-mentions in AI Chat (e.g. @chapter1), prioritizes referenced context, and wires autocomplete UI', () => {
    // Active @-mention extraction
    assert.deepEqual(chatStudioMod.extractActiveAtMention('check @chapter1', 15), {
      start: 6,
      end: 15,
      query: 'chapter1',
    })
    assert.deepEqual(chatStudioMod.extractActiveAtMention('@', 1), { start: 0, end: 1, query: '' })
    assert.equal(chatStudioMod.extractActiveAtMention('email@example.com', 17), null)

    // Space-insensitive matching: @chapter1 -> Chapter 1 : Great Linen
    const candidates = [
      { kind: 'chapter', id: 'ch-1', label: 'Chapter 1 : Great Linen', subtitle: '1095 words · Chapter' },
      { kind: 'chapter', id: 'ch-2', label: 'Chapter 2: Part-time Job', subtitle: '5 words · Chapter' },
      { kind: 'character', id: 'c-1', label: 'Andrew Quelch', subtitle: 'Character' },
      { kind: 'character', id: 'c-2', label: 'Lanz Marrow', subtitle: 'Character' },
    ]
    const chMatches = chatStudioMod.filterChatMentionCandidates(candidates, 'chapter1')
    assert.equal(chMatches.length, 1)
    assert.equal(chMatches[0].id, 'ch-1')

    const charMatches = chatStudioMod.filterChatMentionCandidates(candidates, 'andrew')
    assert.equal(charMatches[0].id, 'c-1')

    // Mention context builder extracts exact chapter & character details within budget
    const bookCtx = {
      book: { id: 'b-1', title: 'The Untold Stories', genre: 'Fantasy', description: 'A quiet town.' },
      chapters: [
        { id: 'ch-1', title: 'Chapter 1 : Great Linen', chapter_order: 0, word_count: 12, content: '<p>Andrew opened the linen shop door.</p>' },
        { id: 'ch-2', title: 'Chapter 2: Part-time Job', chapter_order: 1, word_count: 5, content: '<p>Lanz arrived late.</p>' },
      ],
      characters: [
        { id: 'c-1', name: 'Andrew Quelch', nickname: 'Andy', personality: 'Calm and observant', goals: 'Keep the shop running' },
      ],
      locations: [],
    }
    const built = chatStudioMod.buildMentionContextText(
      [
        { kind: 'chapter', id: 'ch-1', label: 'Chapter 1 : Great Linen' },
        { kind: 'character', id: 'c-1', label: 'Andrew Quelch' },
      ],
      bookCtx,
      3000
    )
    assert.equal(built.truncated, false)
    assert.ok(built.text.includes('REFERENCED STORY ITEMS'))
    assert.ok(built.text.includes('[CHAPTER: Chapter 1 : Great Linen (12 words)]'))
    assert.ok(built.text.includes('Andrew opened the linen shop door.'))
    assert.ok(built.text.includes('[CHARACTER: Andrew Quelch]'))
    assert.ok(!built.text.includes('Lanz arrived late'), 'Unmentioned chapters must not leak into mention-only block')

    // Verify ChatStudioPage wires #chat-mention-menu and #chat-mention-pills
    const chatPageSrc = readFileSync(join(appDir, 'src/renderer/src/pages/workspace/ChatStudioPage.tsx'), 'utf8')
    assert.match(chatPageSrc, /id="chat-mention-menu"/)
    assert.match(chatPageSrc, /id="chat-mention-pills"/)
    assert.match(chatPageSrc, /extractActiveAtMention/)
    assert.match(chatPageSrc, /filterChatMentionCandidates/)
  })

  it('enforces full-audit data integrity, sync safety, minification, and schema v2 fixes', async () => {
    activeUserData = join(tmpRoot, 'ud-audit-fixes')
    await dbMod.initDatabase()
    const db = dbMod.getDb()

    // 1. Schema version 2, new FK indexes, and duplicate book_maps index removed
    const userVersion = dbMod.dbGet('PRAGMA user_version')?.user_version
    assert.equal(userVersion, 2)
    const indexNames = new Set(
      dbMod.dbAll("SELECT name FROM sqlite_master WHERE type = 'index'").map((r) => String(r.name))
    )
    assert.ok(indexNames.has('idx_workspace_state_user_id'))
    assert.ok(indexNames.has('idx_speech_patterns_character_id'))
    assert.ok(indexNames.has('idx_dialogue_samples_character_id'))
    assert.ok(indexNames.has('idx_book_maps_book_id'))
    assert.ok(!indexNames.has('book_maps_by_book'), 'Duplicate legacy book_maps_by_book index should be dropped')

    // Register real IPC handlers on a disposable map
    const auditHandlers = new Map()
    const fakeIpc = { handle: (ch, fn) => auditHandlers.set(ch, fn) }
    booksIpcMod.registerBookHandlers(fakeIpc)
    chaptersIpcMod.registerChapterHandlers(fakeIpc)
    databaseIpcMod.registerDatabaseHandlers(fakeIpc)
    const invoke = (ch, ...args) => auditHandlers.get(ch)({}, ...args)

    // 2. Local-only guest chapter writes must NOT bloat sync_queue
    db.run(`INSERT INTO users (id, email) VALUES ('local-guest', 'local@localhost')`)
    db.run(`INSERT INTO users (id, email) VALUES ('u-cloud-audit', 'cloud@example.com')`)
    const guestBook = await invoke('books:create', { userId: 'local-guest', title: 'Guest Draft' })
    const guestChap = await invoke('chapters:create', { bookId: guestBook.id, title: 'Ch 1' })
    await invoke('chapters:save', { id: guestChap.id, content: '<p>Draft text</p>', wordCount: 2 })
    const guestQueueCount = Number(dbMod.dbGet('SELECT COUNT(*) AS c FROM sync_queue')?.c ?? 0)
    assert.equal(guestQueueCount, 0, 'Local-only guest edits must not enqueue sync_queue rows')

    // 3. Guest-to-Cloud migration removes empty local-guest user (keeping canAutoBackup true) and enqueues book + children
    const mig = authMod.migrateGuestBooksInDb('u-cloud-audit')
    assert.equal(mig.migratedBooks, 1)
    assert.equal(await invoke('database:canAutoBackup', 'u-cloud-audit'), true)
    const queuedAfterMig = dbMod.dbAll('SELECT entity_type, entity_id FROM sync_queue')
    assert.ok(queuedAfterMig.some((r) => r.entity_type === 'book' && r.entity_id === guestBook.id))
    assert.ok(queuedAfterMig.some((r) => r.entity_type === 'chapter' && r.entity_id === guestChap.id))

    // 4. Soft-deleting a book clears pending child create/update sync_queue entries
    await invoke('books:delete', guestBook.id)
    const pendingChapAfterDelete = dbMod.dbAll(
      `SELECT id FROM sync_queue WHERE entity_type = 'chapter' AND entity_id = ? AND operation IN ('create', 'update')`,
      [guestChap.id]
    )
    assert.equal(pendingChapAfterDelete.length, 0)

    // 5. database:deleteCloudRow removes locally without enqueueing an outbound delete
    const cloudBook = await invoke('books:create', { userId: 'u-cloud-audit', title: 'Cloud Book' })
    db.run('DELETE FROM sync_queue')
    const delRes = await invoke('database:deleteCloudRow', { entityType: 'book', entityId: cloudBook.id })
    assert.equal(delRes.deleted, true)
    assert.equal(dbMod.dbGet('SELECT id FROM books WHERE id = ?', [cloudBook.id]), undefined)
    assert.equal(Number(dbMod.dbGet('SELECT COUNT(*) AS c FROM sync_queue')?.c ?? 0), 0)

    // 6. Verify build minification, ExportModal closed short-circuit, and no Realtime payload logging
    const viteCfg = readFileSync(join(appDir, 'electron.vite.config.ts'), 'utf8')
    const exportModalSrc = readFileSync(join(appDir, 'src/renderer/src/components/export/ExportModal.tsx'), 'utf8')
    const syncSrc = readFileSync(join(appDir, 'src/renderer/src/services/syncService.ts'), 'utf8')
    assert.match(viteCfg, /minify:\s*'esbuild'/)
    assert.match(exportModalSrc, /if\s*\(!isOpen\s*\|\|\s*!book\)\s*return\s*null/)
    assert.ok(!syncSrc.includes('[Realtime] ${payload.eventType}'), 'Private Realtime payloads must not be logged')
  })
})
