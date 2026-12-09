import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(appDir, 'package.json'))
const esbuild = require('esbuild')
const temp = mkdtempSync(join(tmpdir(), 'wyt-save-status-'))
let nextHarness = 0

after(() => rmSync(temp, { recursive: true, force: true }))

function deferred() {
  let resolve, reject
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail })
  return { promise, resolve, reject }
}

// Run the real save hook/queue with only React lifecycle, stores and network mocked.
// This exercises async writes, dirty drafts and toast decisions without a browser.
async function editorHarness(user = { id: 'local-guest' }, messages, isMock = false) {
  const previous = { window: globalThis.window, localStorage: globalThis.localStorage }
  const storage = new Map()
  const h = {
    user, toasts: [], statuses: [], syncCalls: 0, dirty: false,
    sync: async () => ({ success: false, error: 'Offline' }),
    state: {
      drafts: {},
      setDraft(id, value) { this.drafts[id] = value },
      clearDraft(id) { delete this.drafts[id] },
      markTabDirty(_id, value) { h.dirty = value },
    },
  }
  globalThis.__wytSaveHarness = h
  globalThis.window = { api: { isMock }, addEventListener() {}, removeEventListener() {} }
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }
  const outfile = join(temp, `editor-${++nextHarness}.cjs`)
  const replacements = {
    react: `const h = globalThis.__wytSaveHarness;
      export const useRef = current => ({ current });
      export const useEffect = () => {};
      export const useState = value => [typeof value === 'function' ? value() : value, next => h.statuses.push(next)];`,
    '../stores/workspaceStore': `const h = globalThis.__wytSaveHarness;
      export const useWorkspaceStore = selector => selector(h.state);
      useWorkspaceStore.getState = () => h.state;`,
    '../stores/userStore': `const h = globalThis.__wytSaveHarness;
      export const useUserStore = { getState: () => ({ user: h.user }) };`,
    '../stores/toastStore': `const h = globalThis.__wytSaveHarness;
      export const useToastStore = { getState: () => ({ addToast: (text, kind) => h.toasts.push({ text, kind }) }) };`,
    '../services/syncService': `const h = globalThis.__wytSaveHarness;
      export const scheduleCloudSync = () => {};
      export const syncNow = () => { h.syncCalls++; return h.sync() };`,
    '../stores/cloudSyncStore': 'export const refreshPendingSync = async () => {};',
  }
  await esbuild.build({
    entryPoints: [join(appDir, 'src/renderer/src/hooks/useEditorSave.ts')],
    outfile, bundle: true, platform: 'node', format: 'cjs',
    plugins: [{ name: 'save-hook-environment', setup(build) {
      build.onResolve({ filter: /.*/ }, args => Object.hasOwn(replacements, args.path)
        ? { path: args.path, namespace: 'save-test' } : undefined)
      build.onLoad({ filter: /.*/, namespace: 'save-test' }, args => ({ contents: replacements[args.path], loader: 'js' }))
    } }],
  })
  const mod = require(outfile)
  h.persist = async () => {}
  h.saving = mod.useEditorSave('chapter', draft => h.persist(draft), messages)
  h.dispose = () => {
    mod.discardEditorSaves(['chapter'])
    for (const key of ['window', 'localStorage']) {
      if (previous[key] === undefined) delete globalThis[key]
      else globalThis[key] = previous[key]
    }
    delete globalThis.__wytSaveHarness
  }
  return h
}

async function mapModule() {
  const outfile = join(temp, 'map.cjs')
  await esbuild.build({
    entryPoints: [join(appDir, 'src/renderer/src/components/world/map-editor/mapSaveQueue.ts')],
    outfile, bundle: true, platform: 'node', format: 'cjs',
  })
  return require(outfile)
}

describe('Save feedback and durability', () => {
  it('confirms local-only, signed-out and browser saves without requesting cloud sync', async () => {
    for (const [user, isMock] of [[{ id: 'local-guest' }, false], [null, false], [{ id: 'cloud-user' }, true]]) {
      const h = await editorHarness(user, undefined, isMock)
      try {
        h.saving.stage({ content: 'Local prose' })
        await h.saving.save()
        assert.equal(h.syncCalls, 0)
        assert.deepEqual(h.toasts, [{ text: 'Saved locally.', kind: 'success' }])
        assert.equal(h.dirty, false)
      } finally { h.dispose() }
    }
    const h = await editorHarness({ id: 'local-guest' }, {
      local: 'Saved locally. Reference cards stay on this device.',
      synced: 'Synced text.', pending: 'Queued text.',
    })
    try {
      await h.saving.save()
      assert.equal(h.toasts[0].text, 'Saved locally. Reference cards stay on this device.')
    } finally { h.dispose() }
  })

  it('distinguishes connected offline sync from successful cloud sync', async () => {
    const h = await editorHarness({ id: 'cloud-user' })
    try {
      h.saving.stage({ content: 'Offline edit' })
      await h.saving.save()
      assert.deepEqual(h.toasts.pop(), { text: 'Saved locally. Cloud sync is pending.', kind: 'info' })
      h.sync = async () => ({ success: true })
      await h.saving.save()
      assert.deepEqual(h.toasts.pop(), { text: 'Saved and synced.', kind: 'success' })
      assert.equal(h.syncCalls, 2)
    } finally { h.dispose() }
  })

  it('drains newer editor writes, retains a failed latest draft, and succeeds on retry', async () => {
    const h = await editorHarness()
    const first = deferred(), second = deferred(), started = deferred(), latestStarted = deferred()
    const writes = []
    h.persist = draft => {
      writes.push(draft.content)
      if (writes.length === 1) { started.resolve(); return first.promise }
      if (writes.length === 2) { latestStarted.resolve(); return second.promise }
      return Promise.resolve()
    }
    try {
      h.saving.stage({ content: 'Older' })
      const save = h.saving.save()
      await started.promise
      h.saving.stage({ content: 'Newest' })
      first.resolve()
      await latestStarted.promise
      assert.equal(h.dirty, true)
      assert.equal(h.statuses.includes('saved'), false, 'An older completion must not mark the newer draft saved')
      assert.equal(h.toasts.length, 0)
      second.reject(new Error('disk full'))
      await save
      assert.equal(h.dirty, true)
      assert.equal(h.state.drafts.chapter.content, 'Newest')
      assert.equal(h.syncCalls, 0)
      assert.equal(h.toasts.at(-1).kind, 'error')
      await h.saving.save()
      assert.deepEqual(writes, ['Older', 'Newest', 'Newest'])
      assert.equal(h.dirty, false)
      assert.equal(h.state.drafts.chapter, undefined)
      assert.equal(h.toasts.at(-1).text, 'Saved locally.')
    } finally { h.dispose() }
  })

  it('does not toast a stale save when new edits or an account switch occur during sync', async () => {
    for (const change of ['edit', 'account']) {
      const h = await editorHarness({ id: 'cloud-user' })
      const sync = deferred(), started = deferred()
      h.sync = () => { started.resolve(); return sync.promise }
      try {
        const save = h.saving.save()
        await started.promise
        if (change === 'edit') h.saving.stage({ content: 'Not part of the completed sync' })
        else h.user = { id: 'another-user' }
        sync.resolve({ success: true })
        await save
        assert.equal(h.toasts.length, 0)
        if (change === 'edit') assert.equal(h.dirty, true)
      } finally { h.dispose() }
    }
  })

  it('keeps map status Saving until all newer writes finish, including concurrent flush callers', async () => {
    const mod = await mapModule()
    const first = deferred(), second = deferred(), started = deferred(), latestStarted = deferred()
    const statuses = [], writes = []
    const queue = mod.createMapSaveQueue(payload => {
      writes.push(payload)
      if (writes.length === 1) { started.resolve(); return first.promise }
      latestStarted.resolve(); return second.promise
    }, status => statuses.push(status))
    queue.enqueue('Older map')
    assert.deepEqual(statuses, ['saving'])
    const flush = queue.flush()
    await started.promise
    queue.enqueue('Latest map')
    const anotherFlush = queue.flush()
    first.resolve()
    await latestStarted.promise
    assert.equal(queue.hasPending(), true)
    assert.equal(statuses.includes('saved'), false)
    second.resolve()
    assert.deepEqual(await Promise.all([flush, anotherFlush]), [true, true])
    assert.equal(queue.hasPending(), false)
    assert.deepEqual(writes, ['Older map', 'Latest map'])
    assert.deepEqual(statuses, ['saving', 'saved'])
  })

  it('retains the newest map after a failed older write, and reports retry status truthfully', async () => {
    const mod = await mapModule()
    const first = deferred(), started = deferred()
    const statuses = [], writes = []
    const queue = mod.createMapSaveQueue(payload => {
      writes.push(payload)
      if (writes.length === 1) { started.resolve(); return first.promise }
      return Promise.resolve()
    }, status => statuses.push(status))
    queue.enqueue('Old map')
    const flush = queue.flush()
    await started.promise
    queue.enqueue('Newest map')
    first.reject(new Error('disk full'))
    assert.equal(await flush, false)
    assert.equal(queue.hasPending(), true)
    assert.deepEqual(statuses, ['saving', 'unsaved'])
    assert.equal(await queue.flush(), true)
    assert.deepEqual(writes, ['Old map', 'Newest map'])
    assert.deepEqual(statuses, ['saving', 'unsaved', 'saving', 'saved'])
    assert.equal(queue.hasPending(), false)
  })

  it('renders distinct Saving, Saved locally and Unsaved states in the map toolbar', async () => {
    const outfile = join(temp, 'map-top-bar.cjs')
    await esbuild.build({
      entryPoints: [join(appDir, 'src/renderer/src/components/world/map-editor/MapTopBar.tsx')],
      outfile, bundle: true, platform: 'node', format: 'cjs',
    })
    const TopBar = require(outfile).default
    const { createElement } = require('react')
    const { renderToStaticMarkup } = require('react-dom/server')
    const props = { exitButtonRef: { current: null }, mapName: 'Test map', canUndo: false,
      canRedo: false, inspectorOpen: true, error: '', onExit() {}, onUndo() {}, onRedo() {}, onToggleInspector() {} }
    for (const [saveStatus, text] of [['saving', 'Saving locally…'], ['saved', 'Saved locally'], ['unsaved', 'Unsaved changes']]) {
      const html = renderToStaticMarkup(createElement(TopBar, { ...props, saveStatus }))
      assert.ok(html.includes(text))
      if (saveStatus !== 'saved') assert.equal(html.includes('>Saved locally<'), false)
    }
    const failure = renderToStaticMarkup(createElement(TopBar, {
      ...props, saveStatus: 'unsaved', error: 'Disk full', onRetrySave() {},
    }))
    assert.match(failure, /Disk full/)
    assert.match(failure, /Retry/)
    assert.equal(failure.includes('>Saved locally<'), false)
  })
})
