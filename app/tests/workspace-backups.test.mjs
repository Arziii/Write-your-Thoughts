import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(appDir, 'package.json'))
const esbuild = require('esbuild')
const temp = mkdtempSync(join(tmpdir(), 'wyt-workspace-backups-'))
let tabsMod
let presetsMod

before(async () => {
  const outfile = join(temp, 'workspaceTabs.cjs')
  await esbuild.build({
    entryPoints: [join(appDir, 'src/renderer/src/pages/workspace/workspaceTabs.ts')],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
  })
  tabsMod = require(outfile)

  const presetsOutfile = join(temp, 'mapStarterPresets.cjs')
  await esbuild.build({
    entryPoints: [join(appDir, 'src/renderer/src/components/world/map-editor/mapStarterPresets.ts')],
    outfile: presetsOutfile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
  })
  presetsMod = require(presetsOutfile)
})

after(() => {
  assert.equal(dirname(temp), tmpdir())
  rmSync(temp, { recursive: true, force: true })
})

function makeFixtures() {
  const bookId = 'book-1'
  const chapters = [
    { id: 'ch-1', book_id: bookId, title: 'Chapter 1: Embers on the Breakwater', content: '<p>Prose</p>', word_count: 1, sort_order: 0, created_at: '', updated_at: '' },
    { id: 'ch-2', book_id: bookId, title: 'Chapter 2: The Chalk Cliff Vaults', content: '<p>More</p>', word_count: 1, sort_order: 1, created_at: '', updated_at: '' },
  ]
  const wikiHubTab = { id: `wiki-${bookId}`, entityId: `wiki-${bookId}`, type: 'wiki', title: 'Wiki', isDirty: false }
  const availableTabs = [
    { id: 'ch-1', entityId: 'ch-1', type: 'chapter', title: chapters[0].title, isDirty: false },
    { id: 'ch-2', entityId: 'ch-2', type: 'chapter', title: chapters[1].title, isDirty: false },
    wikiHubTab,
    { id: `maps-${bookId}`, entityId: `maps-${bookId}`, type: 'maps', title: 'Maps', isDirty: false },
  ]
  return { bookId, chapters, wikiHubTab, availableTabs }
}

describe('First-open writing surface and local backups route (PA-008 / PA-009)', () => {
  it('opens the first chapter automatically when entering a book with chapters for the first time', () => {
    const { chapters, wikiHubTab, availableTabs } = makeFixtures()
    const result = tabsMod.resolveInitialBookTabs({
      chapters,
      availableTabs,
      legacyWikiIds: new Set(),
      wikiHubTab,
      cached: undefined,
      matchingSession: null,
      routeChapterId: undefined,
    })
    assert.deepEqual(result.tabs.map(t => t.id), ['ch-1'])
    assert.equal(result.activeTabId, 'ch-1')
  })

  it('preserves saved session tabs, cached tabs, and explicit empty tab strips on reopen', () => {
    const { bookId, chapters, wikiHubTab, availableTabs } = makeFixtures()

    // Persisted session with Chapter 2 active
    const fromSession = tabsMod.resolveInitialBookTabs({
      chapters,
      availableTabs,
      legacyWikiIds: new Set(),
      wikiHubTab,
      cached: undefined,
      matchingSession: {
        user_id: 'local-guest',
        current_book_id: bookId,
        current_chapter_id: 'ch-2',
        open_tabs: JSON.stringify(['ch-1', 'ch-2']),
        panel_state: '{}',
        updated_at: '',
      },
    })
    assert.deepEqual(fromSession.tabs.map(t => t.id), ['ch-1', 'ch-2'])
    assert.equal(fromSession.activeTabId, 'ch-2')

    // User intentionally closed all tabs in an active session -> keep empty, do not force-open Chapter 1
    const closedAll = tabsMod.resolveInitialBookTabs({
      chapters,
      availableTabs,
      legacyWikiIds: new Set(),
      wikiHubTab,
      cached: { tabs: [], activeTabId: null },
      matchingSession: null,
    })
    assert.deepEqual(closedAll.tabs, [])
    assert.equal(closedAll.activeTabId, null)
  })

  it('returns an empty activeTabId for brand-new books without chapters and honors explicit route chapters', () => {
    const { chapters, wikiHubTab, availableTabs } = makeFixtures()

    const emptyBook = tabsMod.resolveInitialBookTabs({
      chapters: [],
      availableTabs: [wikiHubTab],
      legacyWikiIds: new Set(),
      wikiHubTab,
      cached: undefined,
      matchingSession: null,
    })
    assert.deepEqual(emptyBook.tabs, [])
    assert.equal(emptyBook.activeTabId, null)

    const routed = tabsMod.resolveInitialBookTabs({
      chapters,
      availableTabs,
      legacyWikiIds: new Set(),
      wikiHubTab,
      cached: undefined,
      matchingSession: null,
      routeChapterId: 'ch-2',
    })
    assert.deepEqual(routed.tabs.map(t => t.id), ['ch-2'])
    assert.equal(routed.activeTabId, 'ch-2')
  })

  it('exposes a dedicated Local Backups route separate from optional Cloud Sync across library, title bar, palette, and Settings', () => {
    const settingsSrc = readFileSync(join(appDir, 'src/renderer/src/pages/settings/SettingsPage.tsx'), 'utf8')
    const statusSrc = readFileSync(join(appDir, 'src/renderer/src/components/ui/CloudSyncStatus.tsx'), 'utf8')
    const dashboardSrc = readFileSync(join(appDir, 'src/renderer/src/pages/workspace/Dashboard.tsx'), 'utf8')
    const searchSrc = readFileSync(join(appDir, 'src/renderer/src/components/ui/SearchModal.tsx'), 'utf8')

    assert.match(settingsSrc, /id: 'backups', label: 'Local Backups'/)
    assert.match(settingsSrc, /id: 'cloud', label: 'Cloud Sync', Icon: Cloud, badge: 'Optional'/)
    assert.match(settingsSrc, /Included in \.wyt backup:/)
    assert.match(settingsSrc, /pre-restore SQLite safety copy/)
    assert.match(settingsSrc, /Cloud Database Snapshot \(DB Only\)/)

    assert.match(statusSrc, /category: 'backups'/)
    assert.match(statusSrc, /Local Backups/)
    assert.doesNotMatch(statusSrc, /Cloud Sync &amp; Backup/)

    assert.match(dashboardSrc, /id="dashboard-local-backups"/)
    assert.match(dashboardSrc, /category: 'backups'/)
    assert.match(searchSrc, /key: 'action-local-backups'/)
  })

  it('provides an idempotent central Create First Chapter action on empty books in EditorView', () => {
    const editorSrc = readFileSync(join(appDir, 'src/renderer/src/pages/workspace/EditorView.tsx'), 'utf8')
    assert.match(editorSrc, /id="workspace-create-first-chapter"/)
    assert.match(editorSrc, /id="workspace-open-first-chapter"/)
    assert.match(editorSrc, /creatingChapterRef\.current/)
    assert.match(editorSrc, /if \(firstOnly && latestChapters\.length > 0\)/)
  })

  it('opens Chapter 1 automatically right after creating a New Story from the dashboard', () => {
    const dashboardSrc = readFileSync(join(appDir, 'src/renderer/src/pages/workspace/Dashboard.tsx'), 'utf8')
    assert.match(dashboardSrc, /window\.api\.chapters\.create\(\{\s*bookId:\s*book\.id,\s*title:\s*'Chapter 1'/)
    assert.match(dashboardSrc, /navigate\(`\/book\/\$\{book\.id\}\/chapter\/\$\{firstChapter\.id\}`\)/)
    assert.match(dashboardSrc, /catch \{\s*openBook\(book\)\s*\}/)
  })

  it('aligns Sample World map feature names with Oakhaven while preserving generic starter presets and World History naming', () => {
    const sampleSrc = readFileSync(join(appDir, 'src/renderer/src/services/sampleWorld.ts'), 'utf8')
    const parchmentToolsSrc = readFileSync(
      join(appDir, 'src/renderer/src/components/world/map-editor/ParchmentMapTools.tsx'),
      'utf8'
    )
    const workspaceSrc = readFileSync(join(appDir, 'src/renderer/src/pages/workspace/WorkspacePage.tsx'), 'utf8')
    const timelineSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/VerseTimelineView.tsx'), 'utf8')

    assert.match(parchmentToolsSrc, /labelOverrides\?:\s*Record<string, string>/)
    assert.match(sampleSrc, /initializeParchmentMap\(atlas\.id,\s*'continental-realm'/)
    assert.match(sampleSrc, /'land-main':\s*'Oakhaven Coast'/)
    assert.match(sampleSrc, /t1:\s*'The Salt Archive'/)
    assert.match(sampleSrc, /t2:\s*'Oakhaven Harbor'/)
    assert.match(sampleSrc, /t3:\s*'Sunken Spire of Vael'/)
    assert.match(sampleSrc, /'river-1':\s*'Tidewatch Run'/)
    assert.match(sampleSrc, /'road-1':\s*'Breakwater Road'/)

    // Generic continental-realm preset remains intact for non-sample books
    const genericFeatures = presetsMod.buildStarterFeatures('continental-realm')
    const byId = Object.fromEntries(genericFeatures.map((f) => [f.id, f.name]))
    assert.equal(byId.t1, 'Astron')
    assert.equal(byId.t2, 'Linen')
    assert.equal(byId.t3, 'Novus')

    assert.match(workspaceSrc, /type:\s*'verse_timeline',\s*title:\s*'World History'/)
    assert.doesNotMatch(workspaceSrc, /title:\s*'Timeline Record'/)
    assert.match(timelineSrc, /Loading world history…/)
  })

  it('exposes a keyboard-accessible Story Web directory panel with live announcements and relationship controls', () => {
    const graphSrc = readFileSync(join(appDir, 'src/renderer/src/components/world/RelationshipGraphView.tsx'), 'utf8')
    assert.match(graphSrc, /id="story-web-toggle-list"/)
    assert.match(graphSrc, /id="story-web-accessible-panel"/)
    assert.match(graphSrc, /aria-live="polite"/)
    assert.match(graphSrc, /aria-controls="story-web-accessible-panel"/)
    assert.match(graphSrc, /e\.key === 'ArrowDown' \|\| e\.key === 'ArrowUp'/)
    assert.match(graphSrc, /focusNodeOnCanvas/)
    assert.match(graphSrc, /selectedNodeConnections/)
    assert.match(graphSrc, /Add Relationship/)
    assert.match(graphSrc, />\s*Edit\s*</)
    assert.match(graphSrc, /aria-label=\{`Story Web graph with/)
  })
})
