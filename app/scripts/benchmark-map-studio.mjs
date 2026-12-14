#!/usr/bin/env node
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import os, { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const appDir = resolve(__dirname, '..')
const require = createRequire(join(appDir, 'package.json'))
const esbuild = require('esbuild')

const electronBin =
  process.platform === 'win32'
    ? join(appDir, 'node_modules/electron/dist/electron.exe')
    : process.platform === 'darwin'
      ? join(appDir, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron')
      : join(appDir, 'node_modules/electron/dist/electron')

const mainEntry = join(appDir, 'out/main/index.js')
assert.ok(existsSync(electronBin), `Electron binary not found: ${electronBin}`)
assert.ok(existsSync(mainEntry), `Built app/out/main/index.js not found — run npm run build first`)

const args = process.argv.slice(2)
function argValue(flag) {
  const idx = args.indexOf(flag)
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null
}

const outPath = argValue('--out')
const comparePath = argValue('--compare')
const verifyGpu = args.includes('--verify-gpu')
const CDP_PORT = Number(argValue('--port') || 19235)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl
    this.nextId = 1
    this.pending = new Map()
    this.exceptions = []
    this.consoleErrors = []
  }

  async connect() {
    await new Promise((resolveConn, rejectConn) => {
      const ws = new WebSocket(this.wsUrl)
      this.ws = ws
      ws.addEventListener('open', () => resolveConn())
      ws.addEventListener('error', (err) => rejectConn(err))
      ws.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data))
          if (msg.id && this.pending.has(msg.id)) {
            const { res, rej } = this.pending.get(msg.id)
            this.pending.delete(msg.id)
            if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)))
            else res(msg.result)
            return
          }
          if (msg.method === 'Runtime.exceptionThrown') {
            this.exceptions.push(
              msg.params?.exceptionDetails?.exception?.description ||
                msg.params?.exceptionDetails?.text ||
                'Unknown exception'
            )
          } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
            const text = (msg.params?.args || []).map((a) => a.value ?? a.description ?? '').join(' ')
            this.consoleErrors.push(text)
          }
        } catch {
          // ignore
        }
      })
    })
    await this.send('Runtime.enable')
    await this.send('Page.enable')
  }

  send(method, params = {}, timeoutMs = 35000) {
    const id = this.nextId++
    return new Promise((res, rej) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id)
          rej(new Error(`CDP timeout after ${timeoutMs}ms calling ${method}`))
        }
      }, timeoutMs)
      this.pending.set(id, {
        res: (val) => {
          clearTimeout(timer)
          res(val)
        },
        rej: (err) => {
          clearTimeout(timer)
          rej(err)
        },
      })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (res.exceptionDetails) {
      throw new Error(
        `Renderer eval error: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`
      )
    }
    return res.result?.value
  }

  async waitFor(predicateJs, timeoutMs = 25000, label = 'condition') {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const ok = await this.eval(`Boolean(${predicateJs})`).catch(() => false)
      if (ok) return true
      await sleep(80)
    }
    const diag = await this.eval(
      `JSON.stringify({ hash: window.location.hash, text: (document.body?.innerText || '').slice(0, 400) })`
    ).catch(() => '')
    throw new Error(`Timed out waiting for: ${label} | ${diag}`)
  }

  close() {
    try {
      this.ws?.close()
    } catch {
      // ignore
    }
  }
}

async function waitForCdpTarget(port, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const resp = await fetch(`http://127.0.0.1:${port}/json/list`)
      if (resp.ok) {
        const targets = await resp.json()
        const page = targets.find(
          (t) =>
            t.type === 'page' &&
            t.webSocketDebuggerUrl &&
            t.url &&
            !t.url.startsWith('devtools://') &&
            !t.url.startsWith('chrome-extension://')
        )
        if (page) return page
      }
    } catch {
      // booting
    }
    await sleep(200)
  }
  throw new Error('Timed out waiting for Electron CDP target')
}

async function stopApp(proc) {
  if (!proc || proc.exitCode !== null) return
  try {
    proc.kill()
  } catch {
    // ignore
  }
  const deadline = Date.now() + 8000
  while (Date.now() < deadline && proc.exitCode === null) {
    await sleep(150)
  }
  if (proc.exitCode === null && process.platform === 'win32') {
    spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' })
    await sleep(400)
  }
}

function summarize(values) {
  if (!values.length) return { count: 0, avgMs: 0, p50Ms: 0, p95Ms: 0, maxMs: 0, gt33ms: 0 }
  const sorted = [...values].sort((a, b) => a - b)
  const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length
  const p = (q) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * q))]
  return {
    count: sorted.length,
    avgMs: Number(avg.toFixed(2)),
    p50Ms: Number(p(0.5).toFixed(2)),
    p95Ms: Number(p(0.95).toFixed(2)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(2)),
    gt33ms: sorted.filter((v) => v > 33.3).length,
  }
}

async function installPerfProbe(cdp) {
  await cdp.eval(`
    (() => {
      if (window.__benchProbe) return;
      const probe = {
        deltas: [],
        lastTs: 0,
        active: false,
        rafId: 0,
        tick(ts) {
          if (probe.active) {
            if (probe.lastTs > 0) probe.deltas.push(ts - probe.lastTs);
            probe.lastTs = ts;
            probe.rafId = requestAnimationFrame(probe.tick);
          }
        },
        start() {
          probe.deltas = [];
          probe.lastTs = 0;
          probe.active = true;
          probe.rafId = requestAnimationFrame(probe.tick);
        },
        stop() {
          probe.active = false;
          if (probe.rafId) cancelAnimationFrame(probe.rafId);
          return probe.deltas.slice();
        },
      };
      window.__benchProbe = probe;
    })()
  `)
}

async function nextRafLatencyMs(cdp, actionFn) {
  const start = performance.now()
  await cdp.eval(`window.__rafDone = new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now()))))`)
  await actionFn()
  await cdp.eval(`window.__rafDone`)
  return Number((performance.now() - start).toFixed(2))
}

async function measureFrames(cdp, fn) {
  await installPerfProbe(cdp)
  await cdp.eval(`window.__benchProbe.start()`)
  const wallStart = performance.now()
  await fn()
  await sleep(160)
  const wallMs = Number((performance.now() - wallStart).toFixed(2))
  const deltas = await cdp.eval(`window.__benchProbe.stop()`)
  return { wallMs, ...summarize(deltas) }
}

async function run() {
  const tmpRoot = mkdtempSync(join(tmpdir(), 'wyt-map-bench-'))
  const userDataDir = join(tmpRoot, 'userData')
  const downloadDir = join(tmpRoot, 'downloads')
  const bundleDir = join(tmpRoot, 'bundle')
  mkdirSync(userDataDir, { recursive: true })
  mkdirSync(downloadDir, { recursive: true })
  mkdirSync(bundleDir, { recursive: true })

  // Bundle deterministic fixture generator cleanly
  const fixtureOut = join(bundleDir, 'fixtures.cjs')
  await esbuild.build({
    entryPoints: [join(appDir, 'src/renderer/src/components/world/map-editor/mapBenchmarkFixtures.ts')],
    outfile: fixtureOut,
    bundle: true,
    platform: 'node',
    format: 'cjs',
  })
  const { createMapBenchmarkFixture } = require(fixtureOut)

  let proc = null
  let cdp = null

  try {
    proc = spawn(
      electronBin,
      [appDir, `--user-data-dir=${userDataDir}`, `--remote-debugging-port=${CDP_PORT}`],
      {
        cwd: appDir,
        env: { ...process.env, NODE_ENV: 'production' },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: false,
      }
    )
    const cdpTarget = await waitForCdpTarget(CDP_PORT)
    cdp = new CDPClient(cdpTarget.webSocketDebuggerUrl)
    await cdp.connect()
    await cdp.send('Page.bringToFront').catch(() => {})
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {})
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    }).catch(() => {})
    await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir }).catch(() => {})

    await cdp.waitFor(`document.querySelector('#login-guest') || document.querySelector('#dashboard-local-backups')`, 25000, 'login ready')
    if (await cdp.eval(`Boolean(document.querySelector('#login-guest'))`)) {
      await cdp.eval(`document.querySelector('#login-guest').click()`)
      await cdp.waitFor(`document.querySelector('#dashboard-local-backups')`, 25000, 'dashboard ready')
    }

    const gpuInfo = await cdp.eval(`
      (() => {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2');
        if (!gl) return { webgl2: false, vendor: 'none', renderer: 'none', hardwareAccelerated: false };
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
        const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        const isSoftware = /SwiftShader|llvmpipe|Microsoft Basic Render Driver|Software Adapter/i.test(String(renderer || ''));
        return {
          webgl2: true,
          vendor: String(vendor || ''),
          renderer: String(renderer || ''),
          hardwareAccelerated: !isSoftware,
          maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
          maxColorAttachments: gl.getParameter(gl.MAX_COLOR_ATTACHMENTS),
        };
      })()
    `)

    console.error('[bench] gpuInfo:', JSON.stringify(gpuInfo))

    // Seed benchmark book and 3 maps
    const fixtures = {
      small: createMapBenchmarkFixture('small'),
      typical: createMapBenchmarkFixture('typical'),
      dense: createMapBenchmarkFixture('dense'),
    }

    const seeded = await cdp.eval(`
      (async () => {
        const fixtures = ${JSON.stringify(fixtures)};
        const book = await window.api.books.create({ userId: 'local-guest', title: 'Map Benchmark Atlas', genre: 'Fantasy' });
        const ids = {};
        for (const tier of ['small', 'typical', 'dense']) {
          const map = await window.api.maps.create({ bookId: book.id, name: 'bench-' + tier });
          await window.api.maps.saveFeatures({ mapId: map.id, payload: JSON.stringify(fixtures[tier]) });
          ids[tier] = map.id;
        }
        return { bookId: book.id, mapIds: ids };
      })()
    `)

    const results = {
      timestamp: new Date().toISOString(),
      platform: {
        os: `${os.platform()} ${os.release()} (${os.arch()})`,
        cpu: os.cpus()[0]?.model || 'unknown',
        logicalCores: os.cpus().length,
        totalMemoryGB: Number((os.totalmem() / (1024 ** 3)).toFixed(1)),
      },
      gpuInfo,
      tiers: {},
    }

    async function selectAndMeasureColdOpen(tier) {
      const targetId = seeded.mapIds[tier]
      const targetName = 'bench-' + tier
      const t0 = performance.now()
      await cdp.eval(`
        (() => {
          localStorage.setItem('wyt-map-selection-' + ${JSON.stringify(seeded.bookId)}, ${JSON.stringify(targetId)});
          window.location.hash = '#/book/' + ${JSON.stringify(seeded.bookId)} + '/chapter/maps-' + ${JSON.stringify(seeded.bookId)};
        })()
      `)
      console.error(`[bench] opening ${tier}...`)
      await cdp.waitFor(`document.querySelector('#book-map-picker')`, 20000, `picker on ${tier}`)
      console.error(`[bench] picker ready on ${tier}`)
      // Switch via picker if needed
      await cdp.eval(`
        (() => {
          const picker = document.querySelector('#book-map-picker');
          if (!picker) return;
          if (picker.tagName === 'SELECT') {
            if (picker.value !== ${JSON.stringify(targetId)}) {
              picker.value = ${JSON.stringify(targetId)};
              picker.dispatchEvent(new Event('change', { bubbles: true }));
            }
          } else if (!picker.textContent?.includes(${JSON.stringify(targetName)})) {
            picker.click();
          }
        })()
      `)
      const needsMenuPick = await cdp.eval(`document.querySelector('[role="listbox"] [role="option"]') !== null`)
      if (needsMenuPick) {
        await cdp.eval(`
          (() => {
            const opt = Array.from(document.querySelectorAll('[role="listbox"] [role="option"]')).find(o => o.textContent?.includes(${JSON.stringify(targetName)}));
            if (opt) opt.click();
          })()
        `)
      }
      await cdp.waitFor(
        `document.querySelector('[aria-label^="Map canvas"]') && (document.querySelector('[data-terrain-blend]') || document.querySelector('img[src^="blob:"]'))`,
        30000,
        `terrain rendered on ${tier}`
      )
      console.error(`[bench] terrain DOM ready on ${tier}`)
      await cdp.eval(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`)
      const coldOpenMs = Number((performance.now() - t0).toFixed(2))
      return { coldOpenMs }
    }

    for (const tier of ['small', 'typical', 'dense']) {
      console.error(`[bench] starting tier=${tier}`)
      // Clear current route briefly to simulate cold open cleanly per tier
      await cdp.eval(`window.location.hash = '#/'`)
      await sleep(150)
      const { coldOpenMs } = await selectAndMeasureColdOpen(tier)
      console.error(`[bench] ${tier} coldOpenMs=${coldOpenMs}`)

      // Enter Edit Map
      await cdp.eval(`
        (() => {
          const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Edit Map'));
          if (!btn) throw new Error('Edit Map button not found');
          btn.click();
        })()
      `)
      await cdp.waitFor(`document.querySelector('button[aria-label="Land brush"]')`, 15000, 'Edit mode active')
      await sleep(250)

      const canvasRect = await cdp.eval(`
        (() => {
          const el = document.querySelector('[aria-label^="Map canvas"]');
          const r = el.getBoundingClientRect();
          return { left: r.left, top: r.top, width: r.width, height: r.height };
        })()
      `)

      const cx = canvasRect.left + canvasRect.width * 0.5
      const cy = canvasRect.top + canvasRect.height * 0.5

      const tierResult = {
        featureCount: fixtures[tier].length,
        coldOpenMs,
      }

      if (tier === 'typical' || tier === 'dense') {
        console.error(`[bench] ${tier} painting...`)
        // Measure painting input-to-visible + frame deltas across 40 moves
        await cdp.eval(`document.querySelector('button[aria-label="Land brush"]').click()`)
        await sleep(80)
        const startX = canvasRect.left + canvasRect.width * 0.25
        const startY = canvasRect.top + canvasRect.height * 0.45
        const endX = canvasRect.left + canvasRect.width * 0.65
        const firstPaintInputLatencyMs = await nextRafLatencyMs(cdp, () =>
          cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, x: startX, y: startY, clickCount: 1 })
        )
        const paintFrames = await measureFrames(cdp, async () => {
          for (let i = 1; i <= 40; i++) {
            const t = i / 40
            const px = startX + (endX - startX) * t
            const py = startY + Math.sin(t * Math.PI * 2) * 35
            await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', button: 'left', buttons: 1, x: px, y: py })
            await sleep(14)
          }
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, x: endX, y: startY, clickCount: 1 })
        })
        tierResult.paint = { firstInputLatencyMs: firstPaintInputLatencyMs, ...paintFrames }
      }

      if (tier === 'dense') {
        console.error('[bench] dense undo/redo/zoom/pan/stamp/export/memory...')
        // Undo & Redo latency
        const undoLatencyMs = await nextRafLatencyMs(cdp, () =>
          cdp.eval(`document.querySelector('button[aria-label="Undo"]')?.click()`)
        )
        await sleep(100)
        const redoLatencyMs = await nextRafLatencyMs(cdp, () =>
          cdp.eval(`document.querySelector('button[aria-label="Redo"]')?.click()`)
        )
        await sleep(100)
        tierResult.undoLatencyMs = undoLatencyMs
        tierResult.redoLatencyMs = redoLatencyMs

        // Zoom (20 wheel events)
        await cdp.eval(`document.querySelector('button[aria-label="Pan and select"]').click()`)
        await sleep(60)
        tierResult.zoom = await measureFrames(cdp, async () => {
          for (let i = 0; i < 20; i++) {
            await cdp.send('Input.dispatchMouseEvent', {
              type: 'mouseWheel',
              x: cx,
              y: cy,
              deltaX: 0,
              deltaY: i < 12 ? -120 : 120,
            })
            await sleep(12)
          }
        })

        // Pan (30 drag moves)
        tierResult.pan = await measureFrames(cdp, async () => {
          await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, x: cx, y: cy, clickCount: 1 })
          for (let i = 1; i <= 30; i++) {
            await cdp.send('Input.dispatchMouseEvent', {
              type: 'mouseMoved',
              button: 'left',
              buttons: 1,
              x: cx + Math.sin(i * 0.25) * 90,
              y: cy + Math.cos(i * 0.25) * 45,
            })
            await sleep(12)
          }
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, x: cx, y: cy, clickCount: 1 })
        })

        // Reset fit before stamp drag
        await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Fit'))?.click()`)
        await sleep(220)

        // Stamp drag (25 steps)
        const stampBox = await cdp.eval(`
          (() => {
            const stamps = Array.from(document.querySelectorAll('[data-map-feature-id]'));
            for (const el of stamps) {
              const r = el.getBoundingClientRect();
              if (r.width >= 6 && r.height >= 6 && r.left > 0 && r.top > 0) {
                return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
              }
            }
            return null;
          })()
        `)
        if (stampBox) {
          tierResult.stampDrag = await measureFrames(cdp, async () => {
            await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, x: stampBox.x, y: stampBox.y, clickCount: 1 })
            for (let i = 1; i <= 25; i++) {
              await cdp.send('Input.dispatchMouseEvent', {
                type: 'mouseMoved',
                button: 'left',
                buttons: 1,
                x: stampBox.x + i * 2.5,
                y: stampBox.y + i * 1.2,
              })
              await sleep(12)
            }
            await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, x: stampBox.x + 62, y: stampBox.y + 30, clickCount: 1 })
          })
        }

        // Export PNG (3840x1920)
        const tExport0 = performance.now()
        await cdp.eval(`
          (() => {
            const btn = Array.from(document.querySelectorAll('button')).find(b => b.title?.includes('Export high-resolution'));
            if (!btn) throw new Error('Export PNG button not found');
            btn.click();
          })()
        `)
        await cdp.waitFor(
          `!Array.from(document.querySelectorAll('button')).some(b => b.textContent?.includes('Exporting'))`,
          30000,
          'Export PNG finished'
        )
        const exportPngMs = Number((performance.now() - tExport0).toFixed(2))
        await sleep(300)
        const exportedFiles = readdirSync(downloadDir).filter((f) => f.endsWith('.png'))
        const exportBytes = exportedFiles.length ? statSync(join(downloadDir, exportedFiles[exportedFiles.length - 1])).size : 0
        tierResult.exportPng = { ms: exportPngMs, files: exportedFiles.length, bytes: exportBytes }

        // Sustained editing memory delta (20 strokes + undo/redo + exit/reopen)
        const memBefore = await cdp.eval(`
          ({
            heapUsedMB: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2)) : null,
            domNodes: document.getElementsByTagName('*').length,
          })
        `)
        await cdp.eval(`document.querySelector('button[aria-label="Land brush"]').click()`)
        await sleep(60)
        for (let s = 0; s < 12; s++) {
          const sx = canvasRect.left + canvasRect.width * (0.22 + (s % 5) * 0.12)
          const sy = canvasRect.top + canvasRect.height * (0.28 + Math.floor(s / 5) * 0.18)
          await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, x: sx, y: sy, clickCount: 1 })
          for (let k = 1; k <= 5; k++) {
            await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', button: 'left', buttons: 1, x: sx + k * 8, y: sy + k * 4 })
          }
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, x: sx + 40, y: sy + 20, clickCount: 1 })
          await sleep(25)
        }
        for (let u = 0; u < 6; u++) {
          await cdp.eval(`document.querySelector('button[aria-label="Undo"]')?.click()`)
          await sleep(20)
        }
        // Optional GPU diagnostics, parity, & context loss checks while map editor is open
        if (verifyGpu) {
          await cdp.eval(`window.__wytMapPerf?.waitForIdle?.()`)
          const gpuDiag = await cdp.eval(`window.__wytMapPerf?.getDiagnostics?.() || null`)
          results.rendererDiagnostics = gpuDiag
          const parity = await cdp.eval(`window.__wytMapPerf?.compareGpuVsCpu?.() || null`)
          results.gpuVsCpuParity = parity

          const ctxLostTriggered = await cdp.eval(`
            (() => {
              const ext = window.__wytMapPerf?.simulateContextLoss?.();
              window.__wytLoseExt = ext;
              return Boolean(ext);
            })()
          `)
          await sleep(120)
          await cdp.eval(`window.__wytMapPerf?.waitForIdle?.()`)
          const duringLoss = await cdp.eval(`window.__wytMapPerf?.getDiagnostics?.() || null`)
          await cdp.eval(`window.__wytLoseExt?.restoreContext?.()`)
          await sleep(250)
          await cdp.eval(`window.__wytMapPerf?.waitForIdle?.()`)
          const afterRestore = await cdp.eval(`window.__wytMapPerf?.getDiagnostics?.() || null`)
          await cdp.eval(`delete window.__wytLoseExt`)
          results.contextLossRecovery = {
            simulated: Boolean(ctxLostTriggered),
            backendDuringLoss: duringLoss?.activeBackend ?? null,
            fallbackReasonDuringLoss: duringLoss?.fallbackReason ?? null,
            backendAfterRestore: afterRestore?.activeBackend ?? null,
            contextLostCount: afterRestore?.gpu?.contextLostCount ?? null,
          }
        }

        // Durable Back to Maps save time
        const tSave0 = performance.now()
        await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Back to Maps'))?.click()`)
        await cdp.waitFor(`Array.from(document.querySelectorAll('button')).some(b => b.textContent?.includes('Edit Map'))`, 15000, 'Save & exit complete')
        tierResult.durableSaveExitMs = Number((performance.now() - tSave0).toFixed(2))
        const memAfter = await cdp.eval(`
          ({
            heapUsedMB: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2)) : null,
            domNodes: document.getElementsByTagName('*').length,
          })
        `)
        tierResult.memory = { before: memBefore, after: memAfter }
      }

      results.tiers[tier] = tierResult
    }

    results.exceptions = cdp.exceptions
    results.consoleErrors = cdp.consoleErrors

    if (comparePath && existsSync(comparePath)) {
      const prev = JSON.parse(readFileSync(comparePath, 'utf8'))
      results.comparedAgainst = comparePath
      results.baselineSummary = {
        typicalColdOpenMs: prev.tiers?.typical?.coldOpenMs,
        typicalFirstInputMs: prev.tiers?.typical?.paint?.firstInputLatencyMs,
        typicalPaintAvgMs: prev.tiers?.typical?.paint?.avgMs,
        denseColdOpenMs: prev.tiers?.dense?.coldOpenMs,
        denseFirstInputMs: prev.tiers?.dense?.paint?.firstInputLatencyMs,
        densePaintAvgMs: prev.tiers?.dense?.paint?.avgMs,
        densePaintP95Ms: prev.tiers?.dense?.paint?.p95Ms,
        densePaintGt33ms: prev.tiers?.dense?.paint?.gt33ms,
        denseUndoMs: prev.tiers?.dense?.undoLatencyMs,
        denseRedoMs: prev.tiers?.dense?.redoLatencyMs,
        denseZoomP95Ms: prev.tiers?.dense?.zoom?.p95Ms,
        densePanP95Ms: prev.tiers?.dense?.pan?.p95Ms,
        densePanMaxMs: prev.tiers?.dense?.pan?.maxMs,
        denseExportPngMs: prev.tiers?.dense?.exportPng?.ms,
      }
    }

    const json = JSON.stringify(results, null, 2)
    if (outPath) {
      mkdirSync(dirname(resolve(outPath)), { recursive: true })
      writeFileSync(resolve(outPath), json, 'utf8')
    }
    console.log(json)
  } finally {
    if (cdp) cdp.close()
    await stopApp(proc)
    rmSync(tmpRoot, { recursive: true, force: true })
  }
}

run().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
