import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const appDir = resolve(__dirname, '..')
const require = createRequire(import.meta.url)
const esbuild = require(join(appDir, 'node_modules/esbuild'))

const tmpRoot = mkdtempSync(join(tmpdir(), 'wyt-map-hybrid-'))
const mapEditorDir = join(appDir, 'src/renderer/src/components/world/map-editor')

let fixturesMod
let canvasMod
let workerPrepMod
let hybridEngineMod

const workerStubPlugin = {
  name: 'vite-worker-stub',
  setup(build) {
    build.onResolve({ filter: /\?worker(&inline)?$/ }, (args) => ({
      path: args.path,
      namespace: 'worker-stub',
    }))
    build.onLoad({ filter: /.*/, namespace: 'worker-stub' }, () => ({
      contents: `export default class StubWorker {
        postMessage() { throw new Error('StubWorker inactive in Node'); }
        terminate() {}
      }`,
      loader: 'js',
    }))
  },
}

async function loadBundled(entryFile, useWorkerStub = false) {
  const outFile = join(tmpRoot, `${entryFile.replace(/[^\w.-]/g, '_')}.cjs`)
  await esbuild.build({
    entryPoints: [join(mapEditorDir, entryFile)],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    nodePaths: [join(appDir, 'node_modules')],
    plugins: useWorkerStub ? [workerStubPlugin] : [],
  })
  return require(outFile)
}

function makeMockDisplayCanvas() {
  const ops = []
  const ctx = {
    clearRect(x, y, width, height) {
      ops.push({ type: 'clearRect', x, y, width, height })
    },
    drawImage(_src, sx, sy, sw, sh, dx, dy, dw, dh) {
      ops.push({ type: 'drawImage', sx, sy, sw, sh, dx, dy, dw, dh })
    },
  }
  return {
    ops,
    canvas: {
      width: 3840,
      height: 1920,
      getContext() {
        return ctx
      },
    },
  }
}

before(async () => {
  fixturesMod = await loadBundled('mapBenchmarkFixtures.ts')
  canvasMod = await loadBundled('MapCanvas.tsx')
  workerPrepMod = await loadBundled('terrainPrepClient.ts', true)
  hybridEngineMod = await loadBundled('hybridTerrainEngine.ts')
})

after(() => {
  rmSync(tmpRoot, { recursive: true, force: true })
})

describe('map benchmark fixtures & viewport math', () => {
  it('generates deterministic small, typical, and dense fixtures with valid normalized points', () => {
    const small = fixturesMod.createMapBenchmarkFixture('small')
    const typical = fixturesMod.createMapBenchmarkFixture('typical')
    const dense = fixturesMod.createMapBenchmarkFixture('dense')

    assert.equal(small.length, 15)
    assert.equal(typical.length, 72)
    assert.equal(dense.length, 221)
    assert.ok(dense.filter((f) => f.tool === 'Land').length > 20)
    assert.ok(dense.filter((f) => ['River', 'Route', 'Border'].includes(f.tool)).length > 5)
    assert.ok(dense.some((f) => f.tool === 'Stamp'))
    for (const feature of dense) {
      assert.ok(feature.points.length >= 1)
      for (const p of feature.points) {
        assert.ok(p.x >= 0 && p.x <= 1)
        assert.ok(p.y >= 0 && p.y <= 1)
      }
    }
  })

  it('anchors zoom cleanly at the cursor across zoom & pan states', () => {
    const bounds = { left: 100, top: 80 }
    const stageWidth = 1000
    const stageHeight = 500
    const fit = 0.25
    const startView = { zoom: 1.5, x: -120, y: 40 }
    const cursorX = 640
    const cursorY = 310
    const cursorOffsetX = cursorX - bounds.left - stageWidth / 2
    const cursorOffsetY = cursorY - bounds.top - stageHeight / 2

    const computeRect = (view) => {
      const width = 3840 * fit * view.zoom
      const height = 1920 * fit * view.zoom
      const left = stageWidth / 2 - width / 2 + view.x
      const top = stageHeight / 2 - height / 2 + view.y
      return { left, top, width, height }
    }

    const r1 = computeRect(startView)
    const beforeMap = canvasMod.clientToMapPoint(cursorX, cursorY, bounds, r1.left, r1.top, r1.width, r1.height)
    const nextView = canvasMod.computeZoomAtView(startView, 2, fit, cursorOffsetX, cursorOffsetY)
    const r2 = computeRect(nextView)
    const afterMap = canvasMod.clientToMapPoint(cursorX, cursorY, bounds, r2.left, r2.top, r2.width, r2.height)

    assert.equal(nextView.zoom, 3)
    assert.ok(Math.abs(beforeMap.x - afterMap.x) < 1e-6)
    assert.ok(Math.abs(beforeMap.y - afterMap.y) < 1e-6)
  })
})

describe('terrain prep worker client', () => {
  it('coalesces duplicate requests, aborts cleanly, and releases worker on teardown', async () => {
    let spawned = 0
    let terminated = 0
    let posted = 0
    const listeners = new Set()

    const client = workerPrepMod.createTerrainPrepClient(() => {
      spawned += 1
      const w = {
        onmessage: null,
        onerror: null,
        postMessage(req) {
          posted += 1
          setTimeout(() => {
            const buf = new Uint8ClampedArray(384 * 384 * 4).buffer
            w.onmessage?.({
              data: {
                id: req.id,
                ok: true,
                kind: 'biome',
                canonicalName: 'Woodland',
                width: 384,
                height: 384,
                seed: 307,
                pixelsBuffer: buf,
              },
            })
          }, 5)
        },
        terminate() {
          terminated += 1
        },
      }
      listeners.add(w)
      return w
    })

    const release1 = client.acquire()
    const release2 = client.acquire()
    const abortCtrl = new AbortController()
    const p1 = client.requestBiomeTile('Woodland')
    const p2 = client.requestBiomeTile('Woodland')
    const pAborted = client.requestBiomeTile('Woodland', abortCtrl.signal)
    abortCtrl.abort()

    const [t1, t2, tAborted] = await Promise.all([p1, p2, pAborted])
    assert.ok(t1 && t2)
    assert.equal(tAborted, null)
    assert.equal(spawned, 1)
    assert.equal(posted, 1, 'identical concurrent biome requests coalesce to one worker message')

    release1()
    assert.equal(terminated, 0, 'worker stays alive while second consumer is active')
    release2()
    assert.equal(terminated, 1, 'worker terminates when last consumer releases')
  })

  it('falls back synchronously when worker postMessage fails', async () => {
    const client = workerPrepMod.createTerrainPrepClient(() => ({
      onmessage: null,
      onerror: null,
      postMessage() {
        throw new Error('Worker unavailable')
      },
      terminate() {},
    }))

    const tile = await client.requestBiomeTile('Grassland')
    assert.ok(tile)
    assert.equal(tile.pixels.width, 384)
    assert.equal(tile.pixels.height, 384)
    assert.ok(client.getStats().syncFallbacks >= 1)
    client.dispose()
  })
})

describe('HybridTerrainEngine orchestration & fallback', () => {
  it('blits only dirtyRect updates on GPU renders and releases resources on dispose', async () => {
    let disposedGpu = false
    let renderCalls = 0
    const fakeGpuCanvas = { id: 'gpu-canvas', width: 3840, height: 1920 }

    const engine = new hybridEngineMod.HybridTerrainEngine({
      gpuFactory() {
        return {
          render() {
            renderCalls += 1
            return renderCalls === 1
              ? { dirtyRect: { x: 0, y: 0, width: 3840, height: 1920 }, dirtyTileCount: 8, renderMs: 2.1 }
              : { dirtyRect: { x: 256, y: 256, width: 256, height: 256 }, dirtyTileCount: 1, renderMs: 0.4 }
          },
          getCanvas() {
            return fakeGpuCanvas
          },
          invalidateAll() {},
          simulateContextLoss() {
            return null
          },
          getDiagnostics() {
            return {
              backend: 'webgl2',
              vendor: 'Mock',
              renderer: 'Mock GPU',
              isSoftwareRenderer: false,
              cachedTiles: renderCalls,
              maxCachedTiles: 48,
              estimatedVramBytes: 1024,
              materialTextures: 2,
              lastRenderMs: 0.4,
              totalFrames: renderCalls,
              contextLostCount: 0,
            }
          },
          dispose() {
            disposedGpu = true
          },
        }
      },
      cpuFactory() {
        return { render() {}, dispose() {} }
      },
    })

    const display = makeMockDisplayCanvas()
    engine.attachCanvas(display.canvas)
    engine.scheduleRender([], null, {}, {}, true)
    engine.scheduleRender([], { id: 'draft', points: [{ x: 0.2, y: 0.2 }] }, {}, {}, true)
    await engine.waitForIdle()

    assert.equal(engine.getDiagnostics().activeBackend, 'webgl2')
    assert.equal(renderCalls, 2)
    const drawOps = display.ops.filter((o) => o.type === 'drawImage')
    assert.equal(drawOps.length, 2)
    assert.equal(drawOps[1].dx, 256)
    assert.equal(drawOps[1].dy, 256)
    assert.equal(drawOps[1].dw, 256)
    assert.equal(drawOps[1].dh, 256)

    engine.dispose()
    assert.equal(disposedGpu, true)
  })

  it('falls back to CPU compositor on GPU error, context loss, and recovers on restore', async () => {
    let hooksRef = null
    let cpuRenders = 0
    let cpuDisposed = false
    let throwOnGpuRender = true

    const engine = new hybridEngineMod.HybridTerrainEngine({
      gpuFactory(hooks) {
        hooksRef = hooks
        return {
          render() {
            if (throwOnGpuRender) throw new Error('Simulated GPU fault')
            return { dirtyRect: { x: 0, y: 0, width: 256, height: 256 }, dirtyTileCount: 1, renderMs: 0.3 }
          },
          getCanvas() {
            return { width: 3840, height: 1920 }
          },
          invalidateAll() {},
          simulateContextLoss() {
            hooksRef.onContextLost()
            return null
          },
          getDiagnostics() {
            return {
              backend: 'webgl2',
              vendor: 'Mock',
              renderer: 'Mock GPU',
              isSoftwareRenderer: false,
              cachedTiles: 1,
              maxCachedTiles: 48,
              estimatedVramBytes: 1024,
              materialTextures: 1,
              lastRenderMs: 0.3,
              totalFrames: 1,
              contextLostCount: 0,
            }
          },
          dispose() {},
        }
      },
      cpuFactory() {
        return {
          render() {
            cpuRenders += 1
          },
          dispose() {
            cpuDisposed = true
          },
        }
      },
      cpuCanvasFactory() {
        return makeMockDisplayCanvas().canvas
      },
    })

    const display = makeMockDisplayCanvas()
    engine.attachCanvas(display.canvas)
    engine.scheduleRender([], null, {}, {}, true)
    assert.equal(engine.getDiagnostics().activeBackend, 'cpu')
    assert.equal(engine.getDiagnostics().fallbackReason, 'Simulated GPU fault')
    assert.equal(cpuRenders, 1)

    throwOnGpuRender = false
    hooksRef.onContextRestored()
    await engine.waitForIdle()
    assert.equal(engine.getDiagnostics().activeBackend, 'webgl2')
    assert.equal(engine.getDiagnostics().fallbackReason, null)

    engine.simulateContextLoss()
    await engine.waitForIdle()
    assert.equal(engine.getDiagnostics().activeBackend, 'cpu')
    assert.equal(engine.getDiagnostics().fallbackReason, 'webglcontextlost')
    assert.equal(cpuRenders, 2)

    engine.dispose()
    assert.equal(cpuDisposed, true)
  })
})
