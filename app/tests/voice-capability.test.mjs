import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(appDir, 'package.json'))
const esbuild = require('esbuild')
const temp = mkdtempSync(join(tmpdir(), 'wyt-voice-capability-'))
after(() => rmSync(temp, { recursive: true, force: true }))

function stubPlugin(modules) {
  return { name: 'voice-test-boundaries', setup(build) {
    build.onResolve({ filter: /.*/ }, args => Object.hasOwn(modules, args.path)
      ? { path: args.path, namespace: 'voice-test' } : undefined)
    build.onLoad({ filter: /.*/, namespace: 'voice-test' }, args => ({ contents: modules[args.path], loader: 'js', resolveDir: appDir }))
  } }
}

async function bundle(entry, outfile, modules = {}, format = 'cjs') {
  await esbuild.build({ entryPoints: [join(appDir, entry)], outfile, bundle: true,
    platform: 'node', format, plugins: [stubPlugin(modules)] })
  return format === 'esm' ? import(pathToFileURL(outfile).href) : require(outfile)
}

describe('Optional voice capabilities', () => {
  it('reports runtime and model files independently through real Kokoro handlers', async () => {
    const shared = await bundle('src/shared/kokoro.ts', join(temp, 'shared.cjs'))
    const tools = await bundle('src/shared/optionalTools.ts', join(temp, 'tools.cjs'))
    for (const runtimeInstalled of [false, true]) {
      for (const modelInstalled of [false, true]) {
        const fixture = join(temp, `runtime-${runtimeInstalled}-model-${modelInstalled}`)
        mkdirSync(fixture, { recursive: true })
        if (runtimeInstalled) {
          const runtime = join(fixture, 'node_modules/sherpa-onnx-node')
          mkdirSync(runtime, { recursive: true })
          // Presence fixture only: no native code is downloaded or loaded.
          writeFileSync(join(runtime, 'index.js'), 'module.exports = {}')
        }
        if (modelInstalled) {
          const model = join(fixture, 'voices/kokoro')
          mkdirSync(model, { recursive: true })
          for (const file of tools.KOKORO_REQUIRED_FILES) writeFileSync(join(model, file), '')
        }
        const mod = await bundle('src/main/ipc/kokoro.ts', join(fixture, 'kokoro.mjs'), {
          electron: `export const app = { isPackaged: false, getPath: () => ${JSON.stringify(fixture)}, getAppPath: () => ${JSON.stringify(fixture)} };`,
        }, 'esm')
        const handlers = new Map()
        mod.registerKokoroHandlers({ handle: (name, fn) => handlers.set(name, fn) })
        const status = handlers.get('kokoro:status')()
        assert.deepEqual(status, { runtimeInstalled, modelInstalled })
        assert.equal(handlers.get('kokoro:available')(), runtimeInstalled && modelInstalled)
        assert.equal(shared.isKokoroReady(status), runtimeInstalled && modelInstalled)
        const message = shared.kokoroStatusMessage(status)
        assert.match(message, !runtimeInstalled ? /runtime is not included/ : !modelInstalled ? /Download the voice pack/ : /runtime and voice files are installed/)
      }
    }
    assert.equal(shared.isKokoroReady(null), false)
  })

  it('rejects voice downloads before filesystem, job or network work when the runtime is absent', async () => {
    const mod = await bundle('src/main/ipc/optionalTools.ts', join(temp, 'optional.cjs'), {
      electron: 'export const app = {}; export const shell = {};',
      './kokoro': `export const isSherpaRuntimeInstalled = () => false;
        export const getUserKokoroDir = () => { throw new Error('Should not touch voice files') };
        export const resetKokoroEngine = () => {};
        export const resolveKokoroModelDir = () => null;`,
      './studioImageServer': 'export const inspectManagedComfyUI = async () => ({ installed: false, running: false });',
    })
    const handlers = new Map()
    mod.registerOptionalToolHandlers({ handle: (name, fn) => handlers.set(name, fn) })
    const result = await handlers.get('optionalTools:downloadKokoro')({
      sender: { get id() { throw new Error('Should not create a download job') } },
    })
    assert.equal(result.success, false)
    assert.match(result.error, /optional Kokoro runtime/)
    assert.match(result.error, /System Voices/)
  })

  it('exposes the typed status channel through preload and returns unavailable in browser preview', async () => {
    const priorWindow = globalThis.window
    globalThis.__wytVoiceBridge = { calls: [], api: null }
    try {
      await bundle('src/preload/index.ts', join(temp, 'preload.cjs'), {
        electron: `const h = globalThis.__wytVoiceBridge;
          export const contextBridge = { exposeInMainWorld: (_name, api) => { h.api = api } };
          export const ipcRenderer = { invoke: async (name) => { h.calls.push(name); return { runtimeInstalled: true, modelInstalled: false } } };`,
      })
      assert.deepEqual(await globalThis.__wytVoiceBridge.api.kokoro.status(), { runtimeInstalled: true, modelInstalled: false })
      assert.deepEqual(globalThis.__wytVoiceBridge.calls, ['kokoro:status'])
      globalThis.window = {}
      const mock = await bundle('src/renderer/src/services/browserApiMock.ts', join(temp, 'browser.cjs'))
      mock.setupBrowserApiMock()
      assert.deepEqual(await window.api.kokoro.status(), { runtimeInstalled: false, modelInstalled: false })
      assert.equal(await window.api.kokoro.available(), false)
      await assert.rejects(window.api.kokoro.speak({}), /desktop app/)
      // Ensure the renderer declaration resolves to the actual preload contract.
      const declaration = readFileSync(join(appDir, 'src/renderer/src/types/electron.d.ts'), 'utf8')
      const target = declaration.match(/from '([^']+)'/)[1]
      assert.equal(resolve(appDir, 'src/renderer/src/types', target) + '.ts', join(appDir, 'src/preload/index.ts'))
    } finally {
      if (priorWindow === undefined) delete globalThis.window
      else globalThis.window = priorWindow
      delete globalThis.__wytVoiceBridge
    }
  })

  it('disables WAV export until both prerequisites are present and explains missing requirements', async () => {
    const reactPath = require.resolve('react').replace(/\\/g, '/')
    globalThis.__wytVoiceRender = { status: null }
    try {
      const mod = await bundle('src/renderer/src/components/export/AudiobookExport.tsx', join(temp, 'audiobook.cjs'), {
        react: `export * from ${JSON.stringify(reactPath)};
          export const useState = initial => [initial === null ? globalThis.__wytVoiceRender.status : (typeof initial === 'function' ? initial() : initial), () => {}];
          export const useEffect = () => {}; export const useRef = current => ({ current });`,
        '../../services/readAloud': `export const useReadAloudPreferences = { getState: () => ({ kokoroVoiceId: 'af_heart', styleId: 'natural' }) };
          export const READING_STYLES = [{ id: 'natural', name: 'Natural' }];
          export const getKokoroApi = () => { throw new Error('No request should run during rendering') };
          export const getReadingStyle = () => ({}); export const kokoroPassages = () => [];
          export const prepareNarration = () => {}; export const synthesizeKokoro = () => {};`,
        '../../stores/workspaceStore': 'export const useWorkspaceStore = { getState: () => ({ drafts: {} }) };',
        '../../stores/aiPreferencesStore': 'export const useAIPreferencesStore = selector => selector({ aiEnabled: false });',
      })
      const { createElement } = require('react')
      const { renderToStaticMarkup } = require('react-dom/server')
      for (const status of [null, { runtimeInstalled: false, modelInstalled: false },
        { runtimeInstalled: false, modelInstalled: true }, { runtimeInstalled: true, modelInstalled: false },
        { runtimeInstalled: true, modelInstalled: true }]) {
        globalThis.__wytVoiceRender.status = status
        const html = renderToStaticMarkup(createElement(mod.default, {
          chapters: [{ id: 'fixture', title: 'Chapter 1' }], onClose() {}, onBusyChange() {},
        }))
        const exportButton = html.match(/<button[^>]*>Export WAV<\/button>/)[0]
        assert.equal(exportButton.includes('disabled=""'), !status?.runtimeInstalled || !status?.modelInstalled)
        assert.match(html, /System Voices support read aloud but do not create WAV files/)
        if (status && !status.runtimeInstalled) assert.match(html, /runtime is not included/)
        if (status?.runtimeInstalled && !status.modelInstalled) assert.match(html, /Download the voice pack/)
      }
    } finally { delete globalThis.__wytVoiceRender }
  })

  it('offers a download only for an installed runtime and lets model-only installations remove files', async () => {
    const priorWindow = globalThis.window
    globalThis.window = { api: { isMock: false } }
    globalThis.__wytVoiceToolsRender = { status: null, nullState: 0 }
    try {
      const mod = await bundle('src/renderer/src/pages/settings/OptionalToolsSettings.tsx', join(temp, 'tools-ui.cjs'), {
        react: `export * from ${JSON.stringify(require.resolve('react').replace(/\\/g, '/'))};
          export const useState = initial => {
            const h = globalThis.__wytVoiceToolsRender;
            const value = initial === null && ++h.nullState === 2 ? h.status : initial;
            return [typeof value === 'function' ? value() : value, () => {}];
          };
          export const useEffect = () => {}; export const useMemo = fn => fn(); export const useCallback = fn => fn;`,
        '../../stores/toastStore': 'export const useToastStore = () => ({ addToast() {} });',
        '../../services/readAloud': 'export const getKokoroApi = () => { throw new Error("No request during render") };',
      })
      const { createElement } = require('react')
      const { renderToStaticMarkup } = require('react-dom/server')
      for (const status of [null, { runtimeInstalled: false, modelInstalled: false },
        { runtimeInstalled: false, modelInstalled: true }, { runtimeInstalled: true, modelInstalled: false },
        { runtimeInstalled: true, modelInstalled: true }]) {
        Object.assign(globalThis.__wytVoiceToolsRender, { status, nullState: 0 })
        const html = renderToStaticMarkup(createElement(mod.default))
        const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
        const download = buttons.find(button => button.includes('Download Kokoro Voices'))
        const remove = buttons.find(button => button.includes('Remove Downloaded Voices'))
        if (status?.modelInstalled) {
          assert.equal(download, undefined)
          assert.ok(remove)
          assert.equal(remove.includes('disabled=""'), false)
        } else {
          assert.ok(download)
          assert.equal(download.includes('disabled=""'), !status?.runtimeInstalled)
        }
      }
    } finally {
      if (priorWindow === undefined) delete globalThis.window
      else globalThis.window = priorWindow
      delete globalThis.__wytVoiceToolsRender
    }
  })
})
