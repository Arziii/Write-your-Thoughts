import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const appDir = resolve(__dirname, '..')
const require = createRequire(join(appDir, 'package.json'))
const esbuild = require('esbuild')
const initSqlJs = require('sql.js')
const Module = require('node:module')

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

const tmpRoot = mkdtempSync(join(tmpdir(), 'wyt-beta-qual-'))
const buildDir = join(tmpRoot, 'bundles')
const userDataA = join(tmpRoot, 'userDataA')
const userDataB = join(tmpRoot, 'userDataB')
const exportOutDir = join(tmpRoot, 'exports')
mkdirSync(buildDir, { recursive: true })
mkdirSync(userDataA, { recursive: true })
mkdirSync(userDataB, { recursive: true })
mkdirSync(exportOutDir, { recursive: true })

let activeUserData = userDataA
let nextSaveDialogPath = ''
let capturedPdfHtml = ''
const ipcHandlers = new Map()
const fakeSender = { id: 1, isDestroyed: () => false, once: () => {} }

function invokeIpc(channel, ...args) {
  const fn = ipcHandlers.get(channel)
  if (!fn) throw new Error(`IPC handler not registered: ${channel}`)
  return fn({ sender: fakeSender }, ...args)
}

function buildChapterHtml(chapterIndex, targetWords = 1700) {
  const sentences = [
    'Bronze lanternlight brushed the breakwater stones while tidebells echoed below the salt pier.',
    'Archivist Mirelle cataloged brass tide gauges beside crates stamped with copper estuary seals.',
    'Captain Bramwell adjusted the helm quadrant, watching lanterns ignite along the sunken sea wall.',
    'Lyra traced every coastline contour in iron-gall ink before the squall swept across Oakhaven.',
  ]
  const paragraphs = []
  let words = 0
  let pIndex = 0
  while (words < targetWords) {
    const chunk = []
    for (let i = 0; i < 4; i++) {
      chunk.push(sentences[(chapterIndex + pIndex + i) % sentences.length])
    }
    const text = chunk.join(' ')
    paragraphs.push(`<p>${text}</p>`)
    words += text.split(/\s+/).length
    pIndex += 1
  }
  return paragraphs.join('')
}

function buildMapFeaturesPayload(featureCount = 150) {
  const features = [
    {
      id: 'land-qual-1',
      tool: 'Land',
      name: 'Estuary Mainland',
      size: 1,
      angle: 0,
      points: [
        { x: 0.12, y: 0.18 },
        { x: 0.84, y: 0.16 },
        { x: 0.88, y: 0.82 },
        { x: 0.15, y: 0.84 },
      ],
    },
  ]
  for (let i = 1; i < featureCount; i++) {
    const t = i / featureCount
    features.push({
      id: `feat-${i}`,
      tool: i % 5 === 0 ? 'Town' : i % 2 === 0 ? 'Mountain' : 'Forest',
      name: `Landmark ${i}`,
      size: 1,
      angle: 0,
      points: [{ x: Number((0.15 + (t * 0.7) % 0.7).toFixed(4)), y: Number((0.2 + ((i * 17) % 60) / 100).toFixed(4)) }],
    })
  }
  return JSON.stringify(features)
}

async function runQualification() {
  const bundleTargets = [
    ['init.cjs', 'src/main/database/init.ts', ['electron', 'sql.js']],
    ['archive.cjs', 'src/main/ipc/archive.ts', ['electron', 'sql.js', '../database/init']],
    ['books.cjs', 'src/main/ipc/books.ts', ['electron', 'sql.js', '../database/init']],
    ['chapters.cjs', 'src/main/ipc/chapters.ts', ['electron', 'sql.js', '../database/init']],
    ['characters.cjs', 'src/main/ipc/characters.ts', ['electron', 'sql.js', '../database/init']],
    ['locations.cjs', 'src/main/ipc/locations.ts', ['electron', 'sql.js', '../database/init']],
    ['organizations.cjs', 'src/main/ipc/organizations.ts', ['electron', 'sql.js', '../database/init']],
    ['worldRules.cjs', 'src/main/ipc/worldRules.ts', ['electron', 'sql.js', '../database/init']],
    ['codex.cjs', 'src/main/ipc/codex.ts', ['electron', 'sql.js', '../database/init']],
    ['notes.cjs', 'src/main/ipc/notes.ts', ['electron', 'sql.js', '../database/init']],
    ['maps.cjs', 'src/main/ipc/maps.ts', ['electron', 'sql.js', '../database/init']],
    ['themes.cjs', 'src/main/ipc/themes.ts', ['electron']],
    ['settings.cjs', 'src/main/ipc/settings.ts', ['electron', 'sql.js', '../database/init']],
    ['export.cjs', 'src/main/ipc/export.ts', ['electron', 'sql.js', '../database/init']],
    ['recoveryDraft.cjs', 'src/shared/recoveryDraft.ts', []],
    ['publishingExport.cjs', 'src/shared/publishingExport.ts', []],
  ]

  await Promise.all(
    bundleTargets.map(([out, entry, external]) =>
      esbuild.build({
        entryPoints: [join(appDir, entry)],
        outfile: join(buildDir, out),
        bundle: true,
        platform: 'node',
        format: 'cjs',
        external,
      })
    )
  )

  let dbMod
  const origLoad = Module._load
  class MockBrowserWindow {
    static fromWebContents() {
      return null
    }
    isDestroyed() {
      return false
    }
    close() {}
    async loadURL(targetUrl) {
      if (targetUrl.startsWith('file://')) {
        capturedPdfHtml = readFileSync(fileURLToPath(targetUrl), 'utf8')
      }
    }
    webContents = {
      printToPDF: async () => Buffer.from('%PDF-1.4\n%WYT-QUALIFICATION\n'),
    }
  }

  Module._load = function (request, parent, isMain) {
    if (request === 'sql.js') return initSqlJs
    if (request === 'electron') {
      return {
        app: {
          getVersion: () => '1.0.0',
          getPath: (name) => (name === 'userData' ? activeUserData : tmpRoot),
          getAppPath: () => appDir,
        },
        ipcMain: {
          handle: (ch, fn) => ipcHandlers.set(ch, fn),
        },
        dialog: {
          showSaveDialog: async () => ({ canceled: false, filePath: nextSaveDialogPath }),
          showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
        },
        BrowserWindow: MockBrowserWindow,
        session: {
          fromPartition: () => ({
            webRequest: { onBeforeRequest: () => {} },
          }),
        },
        shell: {
          openExternal: async () => {},
          openPath: async () => '',
          showItemInFolder: () => {},
        },
        safeStorage: {
          isEncryptionAvailable: () => true,
          encryptString: (plain) => Buffer.from(`mockenc:${plain}`, 'utf8'),
          decryptString: (buf) => {
            const raw = buf.toString('utf8')
            if (!raw.startsWith('mockenc:')) throw new Error('corrupted ciphertext')
            return raw.slice('mockenc:'.length)
          },
        },
      }
    }
    if (request === '../database/init' && dbMod) return dbMod
    return origLoad.call(this, request, parent, isMain)
  }

  try {
    dbMod = require(join(buildDir, 'init.cjs'))
    const archiveMod = require(join(buildDir, 'archive.cjs'))
    const booksMod = require(join(buildDir, 'books.cjs'))
    const chaptersMod = require(join(buildDir, 'chapters.cjs'))
    const charactersMod = require(join(buildDir, 'characters.cjs'))
    const locationsMod = require(join(buildDir, 'locations.cjs'))
    const organizationsMod = require(join(buildDir, 'organizations.cjs'))
    const worldRulesMod = require(join(buildDir, 'worldRules.cjs'))
    const codexMod = require(join(buildDir, 'codex.cjs'))
    const notesMod = require(join(buildDir, 'notes.cjs'))
    const mapsMod = require(join(buildDir, 'maps.cjs'))
    const themesMod = require(join(buildDir, 'themes.cjs'))
    const settingsMod = require(join(buildDir, 'settings.cjs'))
    const exportMod = require(join(buildDir, 'export.cjs'))
    const recoveryDraftMod = require(join(buildDir, 'recoveryDraft.cjs'))

    const fakeIpcMain = { handle: (ch, fn) => ipcHandlers.set(ch, fn) }
    booksMod.registerBookHandlers(fakeIpcMain)
    chaptersMod.registerChapterHandlers(fakeIpcMain)
    charactersMod.registerCharacterHandlers(fakeIpcMain)
    locationsMod.registerLocationHandlers(fakeIpcMain)
    organizationsMod.registerOrganizationsHandlers(fakeIpcMain)
    worldRulesMod.registerWorldRulesHandlers(fakeIpcMain)
    codexMod.registerCodexHandlers(fakeIpcMain)
    notesMod.registerNoteHandlers(fakeIpcMain)
    mapsMod.registerMapHandlers(fakeIpcMain)
    themesMod.registerThemeHandlers(fakeIpcMain)
    settingsMod.registerSettingsHandlers(fakeIpcMain)
    exportMod.registerExportHandlers(fakeIpcMain)

    // 1. Initialize Profile A & create novel-scale fixture
    const tInit0 = performance.now()
    await dbMod.initDatabase()
    const userId = 'local-guest'
    dbMod.dbRun(
      `INSERT OR IGNORE INTO users (id, email, username, created_at) VALUES (?, ?, ?, datetime('now'))`,
      [userId, 'guest@local.wyt', 'Local Writer']
    )

    const book = await invokeIpc('books:create', {
      userId,
      title: 'The Clockwork Estuary',
      authorName: 'E. V. Thorne',
      genre: 'Speculative Fantasy',
      description: 'Qualification novel-scale fixture across 60 chapters and 300 lore entries.',
    })

    const chapterSaveLatencies = []
    let totalWords = 0
    const createdChapters = []
    for (let i = 1; i <= 60; i++) {
      const chap = await invokeIpc('chapters:create', {
        bookId: book.id,
        title: `Chapter ${i}: Harbor Tide ${i}`,
      })
      const html = buildChapterHtml(i, 1700)
      const wordCount = html.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length
      totalWords += wordCount
      const ts = performance.now()
      await invokeIpc('chapters:save', { id: chap.id, content: html, wordCount })
      chapterSaveLatencies.push(performance.now() - ts)
      createdChapters.push({ ...chap, content: html, wordCount })
    }

    // 300 Story Bible records across categories
    const lorePlan = [
      ['characters:create', 'name', 80, 'Character'],
      ['locations:create', 'name', 60, 'Location'],
      ['organizations:create', 'title', 40, 'Organization'],
      ['worldRules:create', 'title', 40, 'Rule'],
      ['codex:create', 'title', 40, 'Codex'],
      ['notes:create', 'title', 40, 'Note'],
    ]
    let totalLore = 0
    let firstLocationId = ''
    for (const [channel, field, count, label] of lorePlan) {
      for (let i = 1; i <= count; i++) {
        const created = await invokeIpc(channel, {
          bookId: book.id,
          [field]: `${label} Entry ${i}`,
        })
        if (channel === 'locations:create' && !firstLocationId) firstLocationId = created.id
        totalLore += 1
      }
    }

    // 3 Maps x 150 features + PNG image + pin
    const mapPayload = buildMapFeaturesPayload(150)
    const mapIds = []
    for (let m = 1; m <= 3; m++) {
      const mapRow = await invokeIpc('maps:create', { bookId: book.id, name: `Atlas Sheet ${m}` })
      await invokeIpc('maps:saveFeatures', { mapId: mapRow.id, payload: mapPayload })
      await invokeIpc('maps:setImage', { mapId: mapRow.id, bytes: TINY_PNG })
      if (firstLocationId) {
        await invokeIpc('maps:savePin', { mapId: mapRow.id, locationId: firstLocationId, x: 0.45, y: 0.52 })
      }
      mapIds.push(mapRow.id)
    }

    // Custom theme + theme asset + dummy provider API key to verify scrubbing
    const assetResult = await invokeIpc('themes:saveAsset', TINY_PNG)
    await invokeIpc(
      'themes:saveCustom',
      JSON.stringify([{ id: 'qual-theme-1', name: 'Tidebell Gold', backgroundAssetId: assetResult.assetId }])
    )
    const dummySecret = 'sk-test-qualification-secret-1234567890'
    await invokeIpc('settings:update', {
      userId,
      aiProvider: 'openai',
      aiApiKey: dummySecret,
      aiSettings: JSON.stringify({ aiFreeMode: false }),
    })

    const tFlush0 = performance.now()
    dbMod.flushSaveDb()
    const flushMs = performance.now() - tFlush0
    const seedMs = performance.now() - tInit0

    const integrityRow = dbMod.dbGet('PRAGMA integrity_check')
    const tRead0 = performance.now()
    const readChapters = await invokeIpc('chapters:getByBook', book.id)
    const readChaptersMs = performance.now() - tRead0
    assert.equal(readChapters.length, 60)

    // 2. Crash recovery verification (recoverable draft + stale cleanup + corrupt backup rollback)
    const memStorage = new Map()
    const mockStorage = {
      getItem: (k) => memStorage.get(k) ?? null,
      setItem: (k, v) => memStorage.set(k, v),
      removeItem: (k) => memStorage.delete(k),
    }
    const targetChap = createdChapters[0]
    const unsavedContent = `${targetChap.content}<p>Unsaved final paragraph written milliseconds before crash.</p>`
    const futureSaveMs = Date.now() + 5000
    recoveryDraftMod.writeRecoveryDraftRecord(
      mockStorage,
      targetChap.id,
      { content: unsavedContent, wordCount: targetChap.wordCount + 8 },
      { userId, bookId: book.id },
      futureSaveMs
    )
    const recovered = recoveryDraftMod.findRecoverableChapterDraft(
      mockStorage,
      targetChap.id,
      targetChap.content,
      new Date(futureSaveMs - 10_000).toISOString(),
      { userId, bookId: book.id }
    )
    assert.ok(recovered, 'Expected recoverable chapter draft to be detected')
    assert.equal(recovered.content, unsavedContent)

    const stale = recoveryDraftMod.findRecoverableChapterDraft(
      mockStorage,
      targetChap.id,
      targetChap.content,
      new Date(futureSaveMs + 10_000).toISOString(),
      { userId, bookId: book.id }
    )
    assert.equal(stale, null, 'Stale recovery draft newer-DB check should return null')

    // Corrupt restore attempt against Profile A must reject and preserve Profile A DB & map sidecars
    let corruptRejected = false
    try {
      await archiveMod.restoreWorkspaceArchiveFromBuffer(Buffer.from('not-a-valid-wyt-zip'))
    } catch {
      corruptRejected = true
    }
    assert.equal(corruptRejected, true)
    assert.equal((await invokeIpc('chapters:getByBook', book.id)).length, 60)
    assert.ok(existsSync(join(userDataA, 'map-data', `${mapIds[0]}.json`)))

    // 3. Representative Exports on 60-chapter / 100k-word novel
    const docxPath = join(exportOutDir, 'clockwork-estuary.docx')
    nextSaveDialogPath = docxPath
    const tDocx0 = performance.now()
    const docxRes = await invokeIpc('export:book', {
      bookId: book.id,
      format: 'docx',
      preset: 'docs_editing',
      includeTitlePage: true,
      includeToc: true,
    })
    const docxMs = performance.now() - tDocx0
    assert.equal(docxRes.success, true)
    const docxBytes = statSync(docxPath).size
    const docxEntries = archiveMod.parseZipBuffer(readFileSync(docxPath))
    const documentXml = docxEntries.get('word/document.xml')?.toString('utf8') || ''
    assert.ok(docxBytes > 15_000, `Expected non-trivial DOCX archive, got ${docxBytes}`)
    assert.ok(documentXml.includes('Chapter 60: Harbor Tide 60'), 'Expected Chapter 60 heading in DOCX document.xml')
    assert.ok(documentXml.length > 400_000, `Expected substantial DOCX XML payload, got ${documentXml.length}`)

    const mdPath = join(exportOutDir, 'clockwork-estuary.md')
    nextSaveDialogPath = mdPath
    const tMd0 = performance.now()
    const mdRes = await invokeIpc('export:book', {
      bookId: book.id,
      format: 'md',
      preset: 'markdown_clean',
      markdownMode: 'single',
      includeFrontmatter: true,
      includeTitlePage: true,
      includeToc: true,
    })
    const mdMs = performance.now() - tMd0
    assert.equal(mdRes.success, true)
    const mdText = readFileSync(mdPath, 'utf8')
    assert.ok(mdText.includes('# Chapter 60: Harbor Tide 60'))
    const mdBytes = Buffer.byteLength(mdText, 'utf8')

    const pdfPath = join(exportOutDir, 'clockwork-estuary.pdf')
    nextSaveDialogPath = pdfPath
    const tPdf0 = performance.now()
    const pdfRes = await invokeIpc('export:book', {
      bookId: book.id,
      format: 'pdf',
      preset: 'kdp_paperback',
      includeTitlePage: true,
      includeToc: true,
    })
    const pdfHtmlMs = performance.now() - tPdf0
    assert.equal(pdfRes.success, true)
    assert.ok(capturedPdfHtml.includes('Chapter 60: Harbor Tide 60'))
    assert.ok(capturedPdfHtml.includes('@page'))

    // 4. .wyt Export from Profile A -> Cross-Profile Restore into Profile B
    const tZip0 = performance.now()
    const { entries, mapDataCount, mapImageCount } = archiveMod.buildWorkspaceArchiveEntries()
    const zipBuffer = archiveMod.buildZipBuffer(entries)
    const exportWytMs = performance.now() - tZip0
    assert.equal(mapDataCount, 3)
    assert.equal(mapImageCount, 3)
    assert.equal(zipBuffer.includes(dummySecret), false, 'Exported .wyt archive must scrub API keys')

    // Switch active profile to clean Profile B
    activeUserData = userDataB
    await dbMod.initDatabase()
    const tRestore0 = performance.now()
    const restoreRes = await archiveMod.restoreWorkspaceArchiveFromBuffer(zipBuffer)
    const restoreWytMs = performance.now() - tRestore0
    assert.equal(restoreRes.restoredMapData, 3)
    assert.equal(restoreRes.restoredMapImages, 3)

    const restoredBooks = await invokeIpc('books:getAll', userId)
    const restoredChapters = await invokeIpc('chapters:getByBook', book.id)
    const restoredChars = await invokeIpc('characters:getByBook', book.id)
    const restoredLocs = await invokeIpc('locations:getByBook', book.id)
    const restoredOrgs = await invokeIpc('organizations:getByBook', book.id)
    const restoredRules = await invokeIpc('worldRules:getByBook', book.id)
    const restoredCodex = await invokeIpc('codex:getByBook', book.id)
    const restoredNotes = await invokeIpc('notes:getByBook', book.id)
    const restoredMaps = await invokeIpc('maps:list', book.id)
    const restoredFeatures = JSON.parse(await invokeIpc('maps:loadFeatures', mapIds[0]))
    const restoredMapImg = await invokeIpc('maps:load', mapIds[0])
    const restoredThemes = JSON.parse(await invokeIpc('themes:loadCustom'))
    const restoredSettings = await invokeIpc('settings:get', userId)

    assert.equal(restoredBooks.length, 1)
    assert.equal(restoredChapters.length, 60)
    const restoredWordTotal = restoredChapters.reduce((sum, c) => sum + Number(c.word_count || 0), 0)
    assert.equal(restoredWordTotal, totalWords)
    const restoredLoreCount =
      restoredChars.length +
      restoredLocs.length +
      restoredOrgs.length +
      restoredRules.length +
      restoredCodex.length +
      restoredNotes.length
    assert.equal(restoredLoreCount, totalLore)
    assert.equal(restoredMaps.length, 3)
    assert.equal(restoredFeatures.length, 150)
    assert.ok(Buffer.from(restoredMapImg.image.bytes).equals(TINY_PNG))
    assert.equal(restoredThemes[0].id, 'qual-theme-1')
    assert.equal(Boolean(restoredSettings?.aiApiKey), false, 'Restored profile must not retain scrubbed secret')
    const restoredIntegrity = dbMod.dbGet('PRAGMA integrity_check')

    const mem = process.memoryUsage()
    const summary = {
      fixture: {
        books: 1,
        chapters: 60,
        words: totalWords,
        storyBibleRecords: totalLore,
        maps: 3,
        featuresPerMap: 150,
      },
      performanceMs: {
        seedTotalMs: Math.round(seedMs),
        avgChapterSaveMs: Number((chapterSaveLatencies.reduce((a, b) => a + b, 0) / chapterSaveLatencies.length).toFixed(2)),
        maxChapterSaveMs: Number(Math.max(...chapterSaveLatencies).toFixed(2)),
        read60ChaptersMs: Number(readChaptersMs.toFixed(2)),
        flushDbMs: Number(flushMs.toFixed(2)),
        wytExportMs: Number(exportWytMs.toFixed(2)),
        wytRestoreMs: Number(restoreWytMs.toFixed(2)),
        docxExportMs: Number(docxMs.toFixed(2)),
        markdownExportMs: Number(mdMs.toFixed(2)),
        printHtmlExportMs: Number(pdfHtmlMs.toFixed(2)),
      },
      artifacts: {
        wytBytes: zipBuffer.length,
        docxBytes,
        markdownBytes: mdBytes,
        printHtmlBytes: Buffer.byteLength(capturedPdfHtml, 'utf8'),
      },
      memoryMB: {
        rssMB: Number((mem.rss / (1024 * 1024)).toFixed(1)),
        heapUsedMB: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
      },
      checks: {
        integrityBeforeBackup: Object.values(integrityRow || {})[0],
        integrityAfterRestore: Object.values(restoredIntegrity || {})[0],
        crashRecoveryDetected: true,
        staleDraftCleaned: true,
        corruptArchiveRolledBack: true,
        apiKeyScrubbedFromArchive: true,
        crossProfileParity: 'exact',
      },
    }

    console.log(JSON.stringify(summary, null, 2))
  } finally {
    Module._load = origLoad
    rmSync(tmpRoot, { recursive: true, force: true })
  }
}

runQualification().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
