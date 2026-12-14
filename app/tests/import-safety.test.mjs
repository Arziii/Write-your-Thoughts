import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync, deflateSync } from 'node:zlib'

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(appDir, 'package.json'))
const esbuild = require('esbuild')
const temp = mkdtempSync(join(tmpdir(), 'wyt-import-safety-'))
const prior = { window: globalThis.window, DOMParser: globalThis.DOMParser }
let mod
const harness = { workspace: { books: [], addBook(book) { this.books.push(book) }, addChapter() {} }, syncCalls: 0, pdf: null }

function deferred() {
  let resolve, reject
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail })
  return { promise, resolve, reject }
}

function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  return (crc ^ 0xffffffff) >>> 0
}

function zip(files) {
  const locals = [], central = []
  let offset = 0
  for (const file of files) {
    const name = Buffer.from(file.name)
    const data = Buffer.from(file.data)
    const method = file.method ?? 8
    const compressed = method === 8 ? deflateRawSync(data) : data
    const flags = file.flags ?? 0x800
    const expandedSize = file.advertisedSize ?? data.length
    const crc = file.crc ?? crc32(data)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4)
    header.writeUInt16LE(flags, 6); header.writeUInt16LE(method, 8)
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(compressed.length, 18)
    header.writeUInt32LE(expandedSize, 22); header.writeUInt16LE(name.length, 26)
    locals.push(header, name, compressed)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6)
    entry.writeUInt16LE(flags, 8); entry.writeUInt16LE(method, 10)
    entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(compressed.length, 20)
    entry.writeUInt32LE(expandedSize, 24); entry.writeUInt16LE(name.length, 28)
    entry.writeUInt32LE(offset, 42)
    central.push(entry, name)
    offset += header.length + name.length + compressed.length
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, directory, end])
}

function candidate(id, title = 'Same title') {
  return { id, title, selected: true, kind: 'chapter', html: '<p>Fixture prose</p>', plainText: 'Fixture prose',
    wordCount: 2, sourceFile: id + '.txt', format: 'txt', warnings: [], metadataFields: {}, preview: '', sortHint: 0 }
}

before(async () => {
  globalThis.__wytImportHarness = harness
  const { DOMParser } = require('@xmldom/xmldom')
  const elementProto = Object.getPrototypeOf(new DOMParser().parseFromString('<root/>', 'application/xml').documentElement)
  // xmldom lacks the browser Element.children convenience property.
  if (!Object.getOwnPropertyDescriptor(elementProto, 'children')) {
    Object.defineProperty(elementProto, 'children', { configurable: true, get() {
      return Array.from(this.childNodes).filter(node => node.nodeType === 1)
    } })
  }
  globalThis.DOMParser = DOMParser
  const replacements = {
    '../../stores/workspaceStore': 'const h = globalThis.__wytImportHarness; export const useWorkspaceStore = { getState: () => h.workspace };',
    '../../stores/storyBibleStore': 'export const useStoryBibleStore = { getState: () => ({ addVerseTimelineEvent() {} }) };',
    '../syncService': 'export const scheduleCloudSync = () => { globalThis.__wytImportHarness.syncCalls++ };',
    'pdfjs-dist/legacy/build/pdf.mjs': 'export const getDocument = () => globalThis.__wytImportHarness.pdf();',
    'pdfjs-dist/legacy/build/pdf.worker.mjs': 'export const WorkerMessageHandler = {};',
  }
  await esbuild.build({
    stdin: { contents: `export * from './importControl'; export * from './zipReader'; export * from './documentParsers'; export * from './projectImporter';`,
      resolveDir: join(appDir, 'src/renderer/src/services/import'), loader: 'ts' },
    outfile: join(temp, 'import.cjs'), bundle: true, platform: 'node', format: 'cjs',
    plugins: [{ name: 'import-test-boundaries', setup(build) {
      build.onResolve({ filter: /.*/ }, args => Object.hasOwn(replacements, args.path) ? { path: args.path, namespace: 'import-test' } : undefined)
      build.onLoad({ filter: /.*/, namespace: 'import-test' }, args => ({ contents: replacements[args.path], loader: 'js' }))
    } }],
  })
  mod = require(join(temp, 'import.cjs'))
})

after(() => {
  for (const key of Object.keys(prior)) {
    if (prior[key] === undefined) delete globalThis[key]
    else globalThis[key] = prior[key]
  }
  delete globalThis.__wytImportHarness
  assert.equal(dirname(temp), tmpdir())
  rmSync(temp, { recursive: true, force: true })
})

describe('Bounded and cancellable document import', () => {
  it('reads valid stored/deflated ZIP and DOCX content with a shared budget', async () => {
    assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926)
    const entries = await mod.readZipEntries(zip([
      { name: 'Chapter 1.txt', data: 'A lantern appeared at low tide.', method: 0 },
      { name: 'Chapter 2.md', data: '# Chapter 2\n\nThe harbor was quiet.' },
    ]))
    assert.equal(entries.length, 2)
    assert.equal(new TextDecoder().decode(entries[0].bytes), 'A lantern appeared at low tide.')
    const xml = '<w:document xmlns:w="urn:w"><w:body><w:p><w:r><w:t>A lantern appeared.</w:t></w:r></w:p></w:body></w:document>'
    const docx = zip([{ name: 'word/document.xml', data: xml }])
    const parsed = await mod.parseDocumentBytes(docx, 'Story.docx')
    assert.match(parsed.plainText, /A lantern appeared/)
    const batch = await mod.prepareImportFiles([new File([zip([{ name: 'Story.docx', data: docx }])], 'Story.zip')], { smartSplit: false })
    assert.equal(batch.candidates.length, 1)
    assert.match(batch.candidates[0].plainText, /A lantern appeared/)
  })

  it('rejects advertised and actual expansion beyond the entry limit without trusting ZIP metadata', async () => {
    const data = 'x'.repeat(8192)
    await assert.rejects(mod.readZipEntries(zip([{ name: 'bomb.txt', data }]), new mod.ImportContext(undefined, { maxEntryBytes: 1024 })), /expanded-entry limit/)
    await assert.rejects(mod.readZipEntries(zip([{ name: 'forged.txt', data, advertisedSize: 16 }]), new mod.ImportContext(undefined, { maxEntryBytes: 1024 })), /byte limit/)
    await assert.rejects(mod.inflateRaw(deflateRawSync(data), new mod.ImportContext(undefined, { maxExpandedBytes: 1024 })), /total expanded-data limit/)
  })

  it('shares aggregate bytes and entry counts across nested project ZIPs and DOCX files', async () => {
    const xml = '<w:document xmlns:w="urn:w"><w:body><w:p><w:r><w:t>Shared budget.</w:t></w:r></w:p></w:body></w:document>'
    const docx = zip([{ name: 'word/document.xml', data: xml }])
    const outer = zip([{ name: 'Story.docx', data: docx }])
    await assert.rejects(mod.prepareImportFiles([new File([outer], 'Project.zip')], {
      smartSplit: false, limits: { maxExpandedBytes: docx.length + Buffer.byteLength(xml) - 1 },
    }), /total expanded-data limit/)
    await assert.rejects(mod.prepareImportFiles([new File([outer], 'Project.zip')], {
      smartSplit: false, limits: { maxEntries: 1 },
    }), /too many entries/)
  })

  it('rejects corrupt CRC, sizes and truncated directories instead of returning a partial archive', async () => {
    await assert.rejects(mod.readZipEntries(zip([{ name: 'bad.txt', data: 'text', crc: 0 }])), /checksum mismatch/)
    await assert.rejects(mod.readZipEntries(zip([{ name: 'bad.txt', data: 'text', advertisedSize: 1, method: 0 }])), /size mismatch/)
    const bad = zip([{ name: 'a.txt', data: 'a' }])
    bad.writeUInt16LE(0xffff, bad.length - 22 - Buffer.byteLength('a.txt') - 46 + 28)
    await assert.rejects(mod.readZipEntries(bad), /Truncated ZIP/)
    const missingEntry = zip([{ name: 'a.txt', data: 'a' }])
    missingEntry.writeUInt16LE(2, missingEntry.length - 22 + 8)
    missingEntry.writeUInt16LE(2, missingEntry.length - 22 + 10)
    await assert.rejects(mod.readZipEntries(missingEntry), /truncated ZIP Central Directory/)
  })

  it('checks selected input limits before reading and bounds actual streamed bytes', async () => {
    const fake = size => ({ name: 'Too large.txt', size, stream() { throw new Error('Should not read') } })
    await assert.rejects(mod.prepareImportFiles([fake(11)], { smartSplit: false, limits: { maxFileBytes: 10 } }), /input limit/)
    await assert.rejects(mod.prepareImportFiles([fake(8), fake(8)], { smartSplit: false, limits: { maxInputBytes: 15 } }), /total input limit/)
    await assert.rejects(mod.prepareImportFiles([fake(1), fake(1)], { smartSplit: false, limits: { maxFiles: 1 } }), /Too many input files/)
    let canceled = false
    const file = { name: 'Underreported.txt', size: 1, stream: () => new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(8)) }, cancel() { canceled = true },
    }) }
    await assert.rejects(mod.readImportFile(file, new mod.ImportContext(undefined, { maxFileBytes: 4 })), /byte limit/)
    assert.equal(canceled, true)
  })

  it('cancels pending file reads and decompression without treating cancellation as a recoverable ZIP warning', async () => {
    assert.equal(mod.isImportStopError({ name: 'AbortError' }), true, 'Cross-realm/DOM cancellation must propagate too')
    assert.equal(mod.isImportStopError({ name: 'ImportLimitError' }), true)
    assert.equal(mod.isImportStopError(new Error('Malformed file')), false)
    const controller = new AbortController(), started = deferred()
    let canceled = false
    const stream = new ReadableStream({ pull() { started.resolve(); return new Promise(() => {}) }, cancel() { canceled = true } })
    const reading = mod.readBoundedStream(stream.getReader(), new mod.ImportContext(controller.signal), 1024, () => {})
    await started.promise
    controller.abort()
    await assert.rejects(reading, { name: 'AbortError' })
    assert.equal(canceled, true)
    const inflater = new AbortController()
    const inflating = mod.inflateRaw(deflateRawSync('x'.repeat(128 * 1024)), new mod.ImportContext(inflater.signal))
    queueMicrotask(() => inflater.abort())
    await assert.rejects(inflating, { name: 'AbortError' })
    await assert.rejects(mod.prepareImportFiles([new File(['text'], 'A.txt')], { smartSplit: false, signal: inflater.signal }), { name: 'AbortError' })
  })

  it('does not retry the alternate deflate format after hitting a resource limit', async () => {
    const Original = globalThis.DecompressionStream
    let formats = []
    globalThis.DecompressionStream = class extends Original { constructor(format) { super(format); formats.push(format) } }
    try {
      await assert.rejects(mod.inflateZlib(deflateSync('x'.repeat(8192)), new mod.ImportContext(undefined, { maxEntryBytes: 1024 })), /byte limit/)
      assert.deepEqual(formats, ['deflate'])
    } finally { globalThis.DecompressionStream = Original }
  })

  it('keeps valid documents with explicit skip warnings, and enforces document/section limits', async () => {
    const input = zip([{ name: 'valid.txt', data: 'Valid prose.' }, { name: 'encrypted.txt', data: 'Hidden', flags: 1 }])
    const batch = await mod.prepareImportFiles([new File([input], 'Mixed.zip')], { smartSplit: false })
    assert.equal(batch.candidates.length, 1)
    assert.match(batch.warnings.join(' '), /Encrypted ZIP entry skipped/)
    await assert.rejects(mod.prepareImportFiles([new File(['A'], 'A.txt'), new File(['B'], 'B.txt')], {
      smartSplit: false, limits: { maxDocuments: 1 },
    }), /too many documents/)
    await assert.rejects(mod.prepareImportFiles([new File(['# Chapter 1\n\nFirst.\n\n# Chapter 2\n\nSecond.'], 'Chapters.md')], {
      smartSplit: true, limits: { maxCandidates: 1 },
    }), /too many sections/)
  })

  it('bounds PDF pages and destroys the loading task when page extraction is canceled', async () => {
    let destroyed = 0, pageReads = 0
    harness.pdf = () => ({ promise: Promise.resolve({ numPages: 2, getPage() { pageReads++ } }), async destroy() { destroyed++ } })
    await assert.rejects(mod.parseDocumentBytes(new Uint8Array([1]), 'Fixture.pdf', 'Fixture.pdf', new mod.ImportContext(undefined, { maxPdfPages: 1 })), /too many PDF pages/)
    assert.equal(pageReads, 0)
    assert.equal(destroyed, 1)
    const text = deferred(), started = deferred(), controller = new AbortController()
    harness.pdf = () => ({
      promise: Promise.resolve({ numPages: 1, async getPage() { return {
        getOperatorList: async () => [], getTextContent() { started.resolve(); return text.promise }, cleanup() {},
      } } }),
      async destroy() { text.reject(new Error('Destroyed loading task')) },
    })
    const parsing = mod.parseDocumentBytes(new Uint8Array([1]), 'Cancel.pdf', 'Cancel.pdf', new mod.ImportContext(controller.signal))
    await started.promise
    controller.abort()
    await assert.rejects(parsing, { name: 'AbortError' })
  })

  it('finishes the current record on stop and resumes only never-started IDs, even with duplicate titles', async () => {
    const controller = new AbortController(), started = deferred(), release = deferred()
    const calls = []
    globalThis.window = { api: { chapters: {
      async create() { calls.push('create'); started.resolve(); await release.promise; return { id: 'created-1' } },
      async save() { calls.push('save'); return { success: true } },
    } } }
    const items = [candidate('first'), candidate('second')]
    const importing = mod.commitImportBatch({ bookId: 'book', items, syncToActiveWorkspace: false, signal: controller.signal })
    await started.promise
    controller.abort(); release.resolve()
    const result = await importing
    assert.deepEqual(calls, ['create', 'save'])
    assert.equal(result.totalImported, 1)
    assert.equal(result.canceled, true)
    assert.deepEqual(result.remainingIds, ['second'])
    assert.deepEqual(mod.getPendingImportCandidates(items, result).map(item => item.id), ['second'])
    assert.match(mod.formatImportSummaryToast(result), /Stopped: 1 completed, 0 failed, 1 not started/)
    await assert.rejects(mod.commitImportBatch({ bookId: 'book', items, signal: controller.signal }), { name: 'AbortError' })
    assert.deepEqual(calls, ['create', 'save'])
  })

  it('reports created-but-unsaved records and unknown creation outcomes without automatically retrying either', async () => {
    let creates = 0
    globalThis.window = { api: { chapters: {
      async create() { if (++creates === 2) throw new Error('No response'); return { id: 'partial-record' } },
      async save() { return { success: false } },
    } } }
    const items = [candidate('a'), candidate('b')]
    const result = await mod.commitImportBatch({ bookId: 'book', items, syncToActiveWorkspace: false })
    assert.equal(result.totalImported, 0)
    assert.deepEqual(result.failed.map(item => [item.id, item.createdId]), [['a', 'partial-record'], ['b', undefined]])
    assert.deepEqual(mod.getPendingImportCandidates(items, result), [])
    assert.match(mod.formatImportSummaryToast(result), /0 completed, 2 failed/)
    const next = { ...result, totalImported: 1, importedCounts: { chapter: 1 }, failed: [] }
    const merged = mod.mergeImportResults(result, next)
    assert.equal(merged.totalImported, 1)
    assert.equal(merged.failed.length, 2)
    assert.equal(mod.mergeImportResults(result, { ...next, bookId: 'other' }).failed.length, 0)
  })

  it('does not add a completed import record to another book after navigation', async () => {
    const started = deferred(), release = deferred()
    const originalAdd = harness.workspace.addChapter
    let added = 0
    harness.workspace.currentBook = { id: 'original' }
    harness.workspace.addChapter = () => { added++ }
    globalThis.window = { api: { chapters: {
      async create() { started.resolve(); await release.promise; return { id: 'created' } },
      async save() { return { success: true } },
    } } }
    try {
      const importing = mod.commitImportBatch({ bookId: 'original', items: [candidate('one')], syncToActiveWorkspace: true })
      await started.promise
      harness.workspace.currentBook = { id: 'another' }
      release.resolve()
      assert.equal((await importing).totalImported, 1)
      assert.equal(added, 0)
    } finally {
      harness.workspace.addChapter = originalAdd
      delete harness.workspace.currentBook
    }
  })

  it('guides users to Settings -> Local Backups when a .wyt workspace archive is dropped into document import', async () => {
    const wytBatch = await mod.prepareImportFiles([new File(['stub'], 'backup.wyt')], { smartSplit: false })
    assert.equal(wytBatch.candidates.length, 0)
    assert.match(wytBatch.warnings.join(' '), /Settings → Local Backups/)

    const renamedZip = zip([
      { name: 'manifest.json', data: '{"format":"wyt-workspace-archive"}' },
      { name: 'database/write-your-thoughts.db', data: 'SQLite format 3\0' },
    ])
    const zipBatch = await mod.prepareImportFiles([new File([renamedZip], 'backup.zip')], { smartSplit: false })
    assert.equal(zipBatch.candidates.length, 0)
    assert.match(zipBatch.warnings.join(' '), /Settings → Local Backups/)
  })
})
