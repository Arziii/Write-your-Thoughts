#!/usr/bin/env node
/**
 * Automated README Screenshot & Branding Asset Capture Script
 *
 * Launches the compiled production Electron app (`app/out/main/index.js`) against
 * a disposable temporary `--user-data-dir` in Local-Only Mode (zero personal data,
 * zero API keys, zero network credentials), seeds realistic fictional demo content,
 * and captures high-resolution optimized `.webp` screenshots via Chrome DevTools
 * Protocol (CDP) into `docs/assets/`.
 *
 * Usage:
 *   cd app && npm run build
 *   node app/scripts/capture-readme-screenshots.mjs
 */

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = dirname(fileURLToPath(import.meta.url))
const appDir = resolve(__dirname, '..')
const repoDir = resolve(appDir, '..')
const require = createRequire(import.meta.url)

const electronBin =
  process.platform === 'win32'
    ? join(appDir, 'node_modules/electron/dist/electron.exe')
    : process.platform === 'darwin'
      ? join(appDir, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron')
      : join(appDir, 'node_modules/electron/dist/electron')

const mainEntry = join(appDir, 'out/main/index.js')
const assetsDir = join(repoDir, 'docs/assets')

const VIEWPORT_W = 1440
const VIEWPORT_H = 900
const CDP_PORT = 19229

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function ensureDirs() {
  for (const sub of ['branding', 'screenshots', 'features', 'themes']) {
    mkdirSync(join(assetsDir, sub), { recursive: true })
  }
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl
    this.nextId = 1
    this.pending = new Map()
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
          }
        } catch {
          // ignore malformed messages
        }
      })
    })
  }

  send(method, params = {}) {
    const id = this.nextId++
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej })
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

  async waitFor(predicateJs, timeoutMs = 15000, label = 'condition') {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const ok = await this.eval(`Boolean(${predicateJs})`)
      if (ok) return true
      await sleep(120)
    }
    const diag = await this.eval(`JSON.stringify({ hash: window.location.hash, text: (document.body?.innerText || '').slice(0, 400) })`).catch(() => '')
    throw new Error(`Timed out waiting for: ${label} | page=${diag}`)
  }

  async captureWebp(relPath, quality = 88) {
    await sleep(350)
    const { data } = await this.send('Page.captureScreenshot', {
      format: 'webp',
      quality,
      fromSurface: true,
    })
    const outPath = join(assetsDir, relPath)
    writeFileSync(outPath, Buffer.from(data, 'base64'))
    const kb = Math.round(Buffer.from(data, 'base64').length / 1024)
    console.log(`  [saved] docs/assets/${relPath} (${kb} KB)`)
    return outPath
  }

  close() {
    try {
      this.ws?.close()
    } catch {
      // ignore
    }
  }
}

async function waitForCdpTarget(port, timeoutMs = 20000) {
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
        if (page) {
          console.log(`Connected to Electron page: ${page.url}`)
          return page
        }
      }
    } catch {
      // Electron still starting
    }
    await sleep(200)
  }
  throw new Error('Timed out waiting for Electron CDP target')
}

async function generateBrandingAssets() {
  const { createCanvas, loadImage } = require(join(appDir, 'node_modules/@napi-rs/canvas'))

  // 1. Auto-crop & optimize 256x256 PNG logo from app/build/icon.png (preserving aspect ratio)
  const srcIconPath = join(appDir, 'build/icon.png')
  const rawLogoImg = await loadImage(srcIconPath)
  const probeCanvas = createCanvas(rawLogoImg.width, rawLogoImg.height)
  const pctx = probeCanvas.getContext('2d')
  pctx.drawImage(rawLogoImg, 0, 0)
  const imgData = pctx.getImageData(0, 0, rawLogoImg.width, rawLogoImg.height).data
  let minX = rawLogoImg.width
  let minY = rawLogoImg.height
  let maxX = 0
  let maxY = 0
  for (let y = 0; y < rawLogoImg.height; y++) {
    for (let x = 0; x < rawLogoImg.width; x++) {
      const idx = (y * rawLogoImg.width + x) * 4
      const a = imgData[idx + 3]
      const isWhiteBg = imgData[idx] > 248 && imgData[idx + 1] > 248 && imgData[idx + 2] > 248
      if (a > 16 && !isWhiteBg) {
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
      }
    }
  }
  const bw = Math.max(1, maxX - minX + 1)
  const bh = Math.max(1, maxY - minY + 1)
  const side = Math.max(bw, bh)
  const pad = Math.round(side * 0.04)
  const cropSide = side + pad * 2
  const sx = Math.max(0, Math.round(minX + bw / 2 - cropSide / 2))
  const sy = Math.max(0, Math.round(minY + bh / 2 - cropSide / 2))

  const logoCanvas = createCanvas(256, 256)
  const lctx = logoCanvas.getContext('2d')
  lctx.drawImage(rawLogoImg, sx, sy, cropSide, cropSide, 0, 0, 256, 256)
  const logoPng = logoCanvas.toBuffer('image/png')
  const logoOutPath = join(assetsDir, 'branding/logo.png')
  writeFileSync(logoOutPath, logoPng)
  console.log(`  [saved] docs/assets/branding/logo.png (${Math.round(logoPng.length / 1024)} KB)`)

  // 2. Editorial Hero Showcase Banner (1600x760) composited from real screenshots
  const logoImg = await loadImage(logoOutPath)
  const workspaceImg = await loadImage(join(assetsDir, 'screenshots/workspace.webp'))
  const mapImg = await loadImage(join(assetsDir, 'features/fantasy-map-studio.webp'))
  const dashboardImg = await loadImage(join(assetsDir, 'screenshots/dashboard.webp'))

  const W = 1600
  const H = 760
  const canvas = createCanvas(W, H)
  const ctx = canvas.getContext('2d')

  // Warm espresso/parchment studio backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#1a1511')
  bg.addColorStop(0.55, '#241c15')
  bg.addColorStop(1, '#14100d')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Subtle ambient warm glow behind showcase
  const glow = ctx.createRadialGradient(W * 0.52, H * 0.58, 60, W * 0.52, H * 0.58, 720)
  glow.addColorStop(0, 'rgba(202, 161, 102, 0.22)')
  glow.addColorStop(0.55, 'rgba(138, 99, 54, 0.08)')
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  // Subtle brass double border frame
  ctx.strokeStyle = 'rgba(209, 174, 118, 0.28)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(18, 18, W - 36, H - 36)
  ctx.strokeStyle = 'rgba(209, 174, 118, 0.12)'
  ctx.lineWidth = 1
  ctx.strokeRect(26, 26, W - 52, H - 52)

  // Top Header: Logo + Brand Name + Tagline
  const drawRoundedRect = (x, y, w, h, r) => {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }

  // Logo badge centered at top
  const badgeSize = 52
  const titleText = 'Write Your Thoughts'
  ctx.font = '700 42px Georgia, serif'
  const titleW = ctx.measureText(titleText).width
  const groupW = badgeSize + 18 + titleW
  const startX = (W - groupW) / 2

  ctx.save()
  drawRoundedRect(startX, 46, badgeSize, badgeSize, 12)
  ctx.clip()
  ctx.drawImage(logoImg, startX, 46, badgeSize, badgeSize)
  ctx.restore()
  ctx.strokeStyle = 'rgba(218, 184, 128, 0.5)'
  ctx.lineWidth = 1.5
  drawRoundedRect(startX, 46, badgeSize, badgeSize, 12)
  ctx.stroke()

  ctx.fillStyle = '#f6ecd9'
  ctx.textBaseline = 'middle'
  ctx.fillText(titleText, startX + badgeSize + 18, 72)

  ctx.font = '400 19px "Segoe UI", system-ui, sans-serif'
  ctx.fillStyle = '#c9b79c'
  ctx.textAlign = 'center'
  ctx.fillText(
    'Local-First Open-Source Writing Studio  ·  Story Bible & Wiki  ·  Fantasy Map Studio  ·  100% Offline',
    W / 2,
    124
  )
  ctx.textAlign = 'left'

  // Helper to draw a framed real screenshot card with shadow
  const drawScreenshotCard = (img, x, y, w, h, radius = 14) => {
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)'
    ctx.shadowBlur = 34
    ctx.shadowOffsetY = 16
    drawRoundedRect(x, y, w, h, radius)
    ctx.fillStyle = '#120e0b'
    ctx.fill()
    ctx.restore()

    ctx.save()
    drawRoundedRect(x, y, w, h, radius)
    ctx.clip()
    ctx.drawImage(img, x, y, w, h)
    ctx.restore()

    ctx.strokeStyle = 'rgba(224, 191, 138, 0.42)'
    ctx.lineWidth = 1.5
    drawRoundedRect(x, y, w, h, radius)
    ctx.stroke()
  }

  // Left angled preview: Dashboard Bookshelf
  ctx.save()
  ctx.translate(64, 244)
  ctx.rotate(-0.03)
  drawScreenshotCard(dashboardImg, 0, 0, 560, 350, 12)
  ctx.restore()

  // Right angled preview: Fantasy Map Studio
  ctx.save()
  ctx.translate(976, 228)
  ctx.rotate(0.03)
  drawScreenshotCard(mapImg, 0, 0, 560, 350, 12)
  ctx.restore()

  // Center hero foreground: Manuscript Studio Workspace
  drawScreenshotCard(workspaceImg, 350, 168, 900, 562, 14)

  const heroWebp = await canvas.encode('webp', 88)
  writeFileSync(join(assetsDir, 'branding/hero-banner.webp'), heroWebp)
  console.log(`  [saved] docs/assets/branding/hero-banner.webp (${Math.round(heroWebp.length / 1024)} KB)`)
}

async function run() {
  if (process.argv.includes('--branding-only')) {
    ensureDirs()
    console.log('Generating optimized logo and branded hero banner...')
    await generateBrandingAssets()
    return
  }
  if (!existsSync(mainEntry)) {
    throw new Error('Missing app/out/main/index.js — run `npm run build` inside app/ first.')
  }
  if (!existsSync(electronBin)) {
    throw new Error(`Electron binary not found at ${electronBin}`)
  }

  ensureDirs()
  const tempUserData = mkdtempSync(join(tmpdir(), 'wyt-readme-shots-'))
  console.log(`Launching Electron with isolated userData: ${tempUserData}`)

  const child = spawn(
    electronBin,
    [appDir, `--user-data-dir=${tempUserData}`, `--remote-debugging-port=${CDP_PORT}`],
    {
      cwd: appDir,
      env: { ...process.env, NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  )
  child.stderr.on('data', (chunk) => {
    const s = String(chunk).trim()
    if (s && !/DevTools listening|Passthrough is not supported/i.test(s)) {
      console.error('[electron stderr]', s)
    }
  })

  let cdp = null
  try {
    const target = await waitForCdpTarget(CDP_PORT)
    cdp = new CDPClient(target.webSocketDebuggerUrl)
    await cdp.connect()
    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')

    // Lock viewport cleanly to exact 1440x900 regardless of host monitor scaling
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: VIEWPORT_W,
      height: VIEWPORT_H,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await sleep(500)

    // 1. Wait for Login screen (or Dashboard if already authenticated) and enter Local-Only Mode
    await cdp.waitFor(
      `Boolean(document.getElementById('login-guest') || document.getElementById('dashboard-create-book'))`,
      15000,
      'Login screen or Dashboard'
    )
    const apiCheck = await cdp.eval(`JSON.stringify({ hasApi: Boolean(window.api), isMock: Boolean(window.api?.isMock) })`)
    console.log('Renderer API bridge:', apiCheck)
    await cdp.eval(`(() => {
      const btn = document.getElementById('login-guest');
      if (btn) btn.click();
    })()`)

    // Wait for Dashboard to mount
    await cdp.waitFor(`Boolean(document.getElementById('dashboard-create-book'))`, 15000, 'Dashboard loaded')
    await sleep(400)

    // 2. Seed rich fictional demo workspace via real app IPC & stores (ZERO personal data!)
    console.log('Seeding realistic fictional demo workspace...')
    await cdp.eval(`(async () => {
      const userId = 'local-guest';
      // Set clean fictional author profile name + realistic daily goal stats
      const guestRaw = localStorage.getItem('wyt_local_guest_session');
      if (guestRaw) {
        const parsed = JSON.parse(guestRaw);
        parsed.user_metadata = { ...(parsed.user_metadata || {}), display_name: 'Elena Vance' };
        localStorage.setItem('wyt_local_guest_session', JSON.stringify(parsed));
      }
      await window.api.auth.storeUser({
        id: userId,
        email: 'elena@local.device',
        displayName: 'Elena Vance',
      });
      const today = new Date();
      const todayStr = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
      localStorage.setItem('wyt-daily-date', todayStr);
      localStorage.setItem('dailyProgress', '740');
      localStorage.setItem('dailyGoal', '1000');
      localStorage.setItem('streak', '14');
      // Keep AI-Free Mode ON (default) for authentic showcase
      localStorage.setItem('wyt_ai_features_enabled', 'false');
    })()`)

    // Click "Sample World" starter button on Dashboard to seed "The Lanterns of Oakhaven"
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => /Explore Sample World|Sample World/i.test(b.textContent || ''));
      if (btn) btn.click();
    })()`)

    // Wait for Sample World book workspace to open
    await cdp.waitFor(`window.location.hash.includes('/book/')`, 15000, 'Sample World opened')
    await sleep(900)

    // Enrich Sample World + add 4 additional fictional shelf books + 1 Recycle Bin book
    const demoIds = await cdp.eval(`(async () => {
      const userId = 'local-guest';
      const books = await window.api.books.getAll(userId);
      const mainBook = books.find(b => b.title === 'The Lanterns of Oakhaven') || books[0];
      const chapters = await window.api.chapters.getByBook(mainBook.id);
      const characters = await window.api.characters.getByBook(mainBook.id);
      const locations = await window.api.locations.getByBook(mainBook.id);
      const organizations = await window.api.organizations.getByBook(mainBook.id);
      const codex = await window.api.codex.getByBook(mainBook.id);

      // Expand Chapter 1 with rich literary manuscript prose for a full editorial page
      const ch1 = chapters[0];
      if (ch1) {
        const richProse = [
          '<p>At dusk the bells of <strong>Oakhaven Harbor</strong> rang out twice, warning every trawler inside the sea wall before the equinox fog rolled ashore. Salt mist curled along the timber pilings, carrying the sharp scent of kelp, wet cedar, and spent lantern oil.</p>',
          '<p>On the lower quay, <strong>Lyra Vance</strong> cupped her fractured salt-glass lantern inside her wool cloak while <strong>Captain Bramwell Thorne</strong> coiled hemp line beside the gangplank. Far beyond the outer reef, the drowned crown of the <strong>Sunken Spire of Vael</strong> broke the grey chop for less than an hour.</p>',
          '<blockquote><p>“A lantern remembers what the tide tries to swallow,” the old guild charters warned. “Never unseal a vessel whose wick was lit before your birth.”</p></blockquote>',
          '<p>“If <strong>Archivist Mirelle</strong> read the ledger right,” Lyra said softly, glancing up toward the chalk ledges of <strong>The Salt Archive</strong>, “we get one spring ebb to climb the bell-stairs and relight the beacon before the winter gales seal the strait.”</p>',
          '<p>Bramwell spat into the black swell and tapped the brass compass bolted to his rail. “One hour of slack water, three leagues of sunken shoals, and half the <strong>Tidewatch Guild</strong> watching our stern. Keep that glass burning, apprentice—if the emerald flame gutters out, we sail blind.”</p>',
          '<p>Beneath her gloved fingers, the salt-glass pulsed once—cool as winter rain, steady as a heartbeat—and threw a quiet green halo across the waking harbor.</p>',
        ].join('');
        await window.api.chapters.save({ id: ch1.id, content: richProse, wordCount: 226 });
      }

      // Add Chapter 3
      const ch3 = await window.api.chapters.create({ bookId: mainBook.id, title: 'Chapter 3: Spring Low Tide' });
      await window.api.chapters.save({
        id: ch3.id,
        content: '<p>Three bells past midnight, the harbor tide retreated past the lowest barnacle mark in forty years.</p>',
        wordCount: 16,
      });

      // Add custom Wiki articles with rich Reference Cards metadata
      const wiki1 = await window.api.wiki.create({ bookId: mainBook.id, title: 'The Shattering of the East Strait' });
      await window.api.referencePages.save({
        id: wiki1.id,
        kind: 'wiki',
        title: wiki1.title,
        content: '<p>Three centuries before the founding of the Tidewatch charters, a winter sea-quake fractured the limestone ridge protecting Oakhaven, submerging the old beacon tower of Vael.</p>',
        details: {
          fields: {
            Summary: 'The coastal cataclysm that submerged the Spire of Vael and reshaped sea trade.',
            Tags: 'History, Cataclysm, Maritime',
          },
          links: [
            ...(locations[2] ? [{ id: locations[2].id, type: 'location', role: 'Related' }] : []),
            ...(ch1 ? [{ id: ch1.id, type: 'chapter', role: 'Source chapter' }] : []),
          ],
        },
      });

      const wiki2 = await window.api.wiki.create({ bookId: mainBook.id, title: 'Salt-Glass Alchemy' });
      await window.api.referencePages.save({
        id: wiki2.id,
        kind: 'wiki',
        title: wiki2.title,
        content: '<p>Blown from tidal quartz and quenched in brine, salt-glass traps vocalized memories as luminous emerald filaments.</p>',
        details: {
          fields: {
            Summary: 'The guild-regulated craft of blowing, tuning, and sealing memory vessels.',
            Tags: 'Magic, Craft, Guild',
          },
          links: [
            ...(codex[0] ? [{ id: codex[0].id, type: 'codex', role: 'Related' }] : []),
            ...(characters[0] ? [{ id: characters[0].id, type: 'character', role: 'Related' }] : []),
          ],
        },
      });

      // Enrich Organization & Codex reference details so Story Wiki cards look lush
      if (organizations[0]) {
        await window.api.referencePages.save({
          id: organizations[0].id,
          kind: 'organization',
          title: organizations[0].title,
          content: '<p>Founded to keep coastal shipping safe, <strong>The Tidewatch Guild</strong> licenses lantern-wicks and oversees salvage charters out of Oakhaven Harbor.</p>',
          details: {
            fields: {
              Overview: 'Maritime guild governing salt-glass licensing and harbor safety.',
              Headquarters: 'Oakhaven Harbor',
              Leadership: 'Council of Five Wardens',
            },
            links: [
              ...(locations[0] ? [{ id: locations[0].id, type: 'location', role: 'Headquarters' }] : []),
              ...(characters[2] ? [{ id: characters[2].id, type: 'character', role: 'Leadership' }] : []),
            ],
            members: characters.map((c, idx) => ({
              id: 'm-' + idx,
              name: c.name,
              rank: idx === 2 ? 'Senior Archivist' : idx === 1 ? 'Charter Captain' : 'Apprentice',
              characterId: c.id,
            })),
          },
        });
      }
      if (codex[0]) {
        await window.api.referencePages.save({
          id: codex[0].id,
          kind: 'codex',
          title: codex[0].title,
          content: '<p><strong>Salt-Glass Lanterns</strong> burn colder and steadier than oil lamps, casting an emerald halo that pushes back storm fog across treacherous reefs.</p>',
          details: {
            fields: {
              Category: 'Artifact',
              Summary: 'Emerald-flame navigation lanterns fueled by sealed memories.',
              'Key facts': 'Resistant to sea wind; shatters if dropped in deep brine.',
            },
            links: [...(ch1 ? [{ id: ch1.id, type: 'chapter', role: 'Source chapter' }] : [])],
          },
        });
      }

      // Add a rich Note with inline tags & linked records for the Writing-First Notes showcase
      const note1 = await window.api.notes.create({ bookId: mainBook.id, title: 'Act II Climax — Relighting the Beacon' });
      await window.api.referencePages.save({
        id: note1.id,
        kind: 'note',
        title: note1.title,
        content: [
          '<p>Key tension beats for the final approach to the Sunken Spire before high water returns:</p>',
          '<ul>',
          '<li><strong>Tide clock:</strong> Only 40 minutes of exposed stairs remain once Bramwell anchors off the shoal.</li>',
          '<li><strong>Emotional turn:</strong> Lyra realizes the lantern Mirelle entrusted to her holds Bramwell’s own sealed memory of the shipwreck.</li>',
          '<li><strong>Sensory anchor:</strong> Green lantern reflection against wet limestone, distant harbor warning bells through the fog.</li>',
          '</ul>',
          '<p>Remember to plant the brass tide-key motif earlier in Chapter 2 so the vault hatch reveal feels earned.</p>',
        ].join(''),
        details: {
          fields: { Tags: 'plotting, act-2, climax, oakhaven' },
          links: [
            ...(ch1 ? [{ id: ch1.id, type: 'chapter', role: 'Source chapter' }] : []),
            ...(characters[0] ? [{ id: characters[0].id, type: 'character', role: 'Related' }] : []),
            ...(locations[2] ? [{ id: locations[2].id, type: 'location', role: 'Related' }] : []),
          ],
        },
      });

      await window.api.notes.create({ bookId: mainBook.id, title: 'Nautical Vocabulary & Bell Watches' });

      // Set Calendar First Day & seed plotting notes
      await window.api.timelineSettings.upsert({
        book_id: mainBook.id,
        start_date_string: '2026-10-12',
      });
      const calNotes = [
        { title: 'Equinox Bells at Harbor', description: 'Opening scene on the wet quay; Bramwell accepts the charter.', story_day: 1, duration_days: 1, chapter_id: ch1?.id ?? null },
        { title: 'Vault Ledger Deciphered', description: 'Mirelle reveals the secret spring-tide chart in the Chalk Vaults.', story_day: 3, duration_days: 2, chapter_id: chapters[1]?.id ?? null },
        { title: 'Guild Inspection Blockade', description: 'Harbor wardens inspect outgoing trawlers; Lyra hides the lantern.', story_day: 6, duration_days: 1, chapter_id: null },
        { title: 'Crossing the Fog Shoals', description: 'Midnight departure toward the outer reef under green lantern light.', story_day: 9, duration_days: 2, chapter_id: ch3?.id ?? null },
        { title: 'Relighting the Vael Spire', description: 'Climax on the flooded bell-stairs as the spring tide turns.', story_day: 12, duration_days: 1, chapter_id: null },
      ];
      for (const ev of calNotes) {
        await window.api.timelineEvents.create({ book_id: mainBook.id, ...ev });
      }

      // Seed World History Date Card Timeline (4 illustrated branching cards with clean non-overlapping spacing)
      const mkCard = (meta) => JSON.stringify({ __wytCardV: 1, ...meta });
      const vt1 = await window.api.verseTimeline.create({
        book_id: mainBook.id,
        title: 'Founding of Oakhaven',
        event_date: 'Year 112',
        description: 'Coastal shipwrights raise the first crescent breakwater and swear the Tidewatch oath.',
        notes: mkCard({
          subtitle: 'Age of Timber & Sail',
          x: 40, y: 155, rotation: -1.2, ribbon: 'gold', vignette: 'ship',
          connections: [], linkedEntities: locations[0] ? [{ id: locations[0].id, type: 'location', label: locations[0].name }] : [],
          plainNotes: '',
        }),
        sort_order: 0,
      });
      const vt2 = await window.api.verseTimeline.create({
        book_id: mainBook.id,
        title: 'Discovery of Salt-Glass',
        event_date: 'Year 248',
        description: 'Kiln-masters learn to seal whispered memories inside brine-quenched quartz lanterns.',
        notes: mkCard({
          subtitle: 'Birth of the Archive',
          x: 470, y: 40, rotation: 1.1, ribbon: 'teal', vignette: 'lantern',
          connections: [], linkedEntities: [], plainNotes: '',
        }),
        sort_order: 1,
      });
      const vt3 = await window.api.verseTimeline.create({
        book_id: mainBook.id,
        title: 'The Shattering Gale',
        event_date: 'Year 319',
        description: 'A sea-quake fractures the outer reef, submerging the grand lighthouse of Vael.',
        notes: mkCard({
          subtitle: 'The Drowned Beacon',
          x: 470, y: 310, rotation: -1.0, ribbon: 'crimson', vignette: 'castle',
          connections: [], linkedEntities: locations[2] ? [{ id: locations[2].id, type: 'location', label: locations[2].name }] : [],
          plainNotes: '',
        }),
        sort_order: 2,
      });
      const vt4 = await window.api.verseTimeline.create({
        book_id: mainBook.id,
        title: 'The Spring Ebb Expedition',
        event_date: 'Year 412',
        description: 'Lyra Vance and Captain Thorne chart a clandestine voyage to relight the spire.',
        notes: mkCard({
          subtitle: 'Book I Begins',
          x: 900, y: 165, rotation: 0.9, ribbon: 'indigo', vignette: 'compass',
          connections: [], linkedEntities: characters[0] ? [{ id: characters[0].id, type: 'character', label: characters[0].name }] : [],
          plainNotes: '',
        }),
        sort_order: 3,
      });
      // Wire branching connections between the 4 timeline eras
      await window.api.verseTimeline.update({
        id: vt1.id,
        notes: mkCard({
          subtitle: 'Age of Timber & Sail',
          x: 40, y: 155, rotation: -1.2, ribbon: 'gold', vignette: 'ship',
          connections: [{ targetId: vt2.id, label: 'Guild Charter' }, { targetId: vt3.id, label: 'Reef Collapse' }],
          linkedEntities: locations[0] ? [{ id: locations[0].id, type: 'location', label: locations[0].name }] : [],
          plainNotes: '',
        }),
      });
      await window.api.verseTimeline.update({
        id: vt2.id,
        notes: mkCard({
          subtitle: 'Birth of the Archive',
          x: 470, y: 40, rotation: 1.1, ribbon: 'teal', vignette: 'lantern',
          connections: [{ targetId: vt4.id, label: 'Lost Wick' }],
          linkedEntities: [], plainNotes: '',
        }),
      });
      await window.api.verseTimeline.update({
        id: vt3.id,
        notes: mkCard({
          subtitle: 'The Drowned Beacon',
          x: 470, y: 310, rotation: -1.0, ribbon: 'crimson', vignette: 'castle',
          connections: [{ targetId: vt4.id, label: 'Spring Ebb' }],
          linkedEntities: locations[2] ? [{ id: locations[2].id, type: 'location', label: locations[2].name }] : [],
          plainNotes: '',
        }),
      });

      // Add 4 more fictional books so the 3D Bookshelf has two full, balanced shelves + 1 trashed draft in Recycle Bin
      const b2 = await window.api.books.create({
        userId, title: 'Crown of Ash & Ember', authorName: 'Elena Vance', genre: 'Dark Fantasy',
        description: 'A deposed royal cartographer maps a rebellion across the ash-choked borderlands.',
      });
      const b3 = await window.api.books.create({
        userId, title: 'The Clockwork Cartographer', authorName: 'Elena Vance', genre: 'Steampunk Mystery',
        description: 'When brass star-charts begin predicting disappearances, an apprentice clockmaker follows the gears.',
      });
      const b4 = await window.api.books.create({
        userId, title: 'Letters from a Sunken City', authorName: 'Elena Vance', genre: 'Literary Fantasy',
        description: 'Recovered correspondence between two sisters separated by a rising inland sea.',
      });
      const b5 = await window.api.books.create({
        userId, title: 'Winter in the Glass Valley', authorName: 'Elena Vance', genre: 'Cozy Fantasy',
        description: 'A greenhouse keeper tending the last snow-blooms of a quiet mountain sanctuary.',
      });
      const trashed = await window.api.books.create({
        userId, title: 'Abandoned Prologue (Draft 0)', authorName: 'Elena Vance', genre: 'Fantasy',
        description: 'Early alternate opening scene moved to Recycle Bin.',
      });
      const trashCh = await window.api.chapters.create({ bookId: trashed.id, title: 'Prologue: The Broken Pier' });
      await window.api.chapters.save({ id: trashCh.id, content: '<p>Early draft notes kept safely in Recycle Bin.</p>', wordCount: 8 });
      await window.api.books.delete(trashed.id);

      // Arrange both Dashboard shelves with curated hardcover finishes so both shelves look full and balanced
      const shelfStateJson = JSON.stringify({
        theme: 'global',
        viewMode: 'covers',
        shelves: [
          {
            id: 'currently-writing',
            name: 'Currently Writing',
            bookIds: [mainBook.id, b2.id, b3.id],
          },
          {
            id: 'library',
            name: 'Library',
            bookIds: [b4.id, b5.id],
            isDefault: true,
          },
        ],
        bookStyles: {
          [mainBook.id]: 'forest',
          [b2.id]: 'burgundy',
          [b3.id]: 'navy',
          [b4.id]: 'ochre',
          [b5.id]: 'plum',
        },
      });
      localStorage.setItem('wyt_dashboard_shelves_local-guest', shelfStateJson);
      localStorage.setItem('wyt_dashboard_shelves_local', shelfStateJson);
      localStorage.setItem('wyt_dashboard_shelves_guest', shelfStateJson);

      // Organize shelves cleanly: 3 books on Currently Writing, 2 books on Library
      const shelfKey = 'wyt_dashboard_shelves_' + userId;
      localStorage.setItem(shelfKey, JSON.stringify({
        shelves: [
          { id: 'currently-writing', name: 'Currently Writing', bookIds: [mainBook.id, b2.id, b3.id] },
          { id: 'library', name: 'Library', bookIds: [b4.id, b5.id] },
        ],
        viewMode: 'spines',
        theme: 'global',
      }));

      // Set signature Ancient Chronicle (Light) theme
      const themePayload = JSON.stringify({
        activeThemeId: 'ancient-chronicle',
        mode: 'light',
        syncEditorFont: true,
        syncBookshelfTheme: true,
        mapTheme: { chromeTheme: 'follow-workspace' },
        customThemes: [],
      });
      localStorage.setItem('wyt_theme_prefs_v1', themePayload);
      localStorage.setItem('wyt_theme_prefs_v1_' + userId, themePayload);

      return {
        bookId: mainBook.id,
        ch1Id: ch1?.id,
        note1Id: note1.id,
        shelfStateJson,
      };
    })()`)

    // Helper: switch workspace theme live via Settings -> Appearance (never blocked by will-navigate)
    const selectThemeLive = async (themeName, mode, returnHash) => {
      await cdp.eval(`window.location.hash = '#/settings'`)
      await cdp.waitFor(`Boolean(document.querySelector('nav[aria-label="Settings categories"]'))`, 10000, 'Settings nav')
      await cdp.eval(`(() => {
        const btn = Array.from(document.querySelectorAll('nav[aria-label="Settings categories"] button')).find(b => b.textContent?.includes('Appearance'));
        if (btn) btn.click();
      })()`)
      await cdp.waitFor(`Boolean(document.getElementById('settings-dark-mode'))`, 10000, 'Appearance controls')
      await sleep(250)
      await cdp.eval(`(() => {
        const cards = Array.from(document.querySelectorAll('button')).filter(b => (b.textContent || '').includes(${JSON.stringify(themeName)}));
        const applyBtn = cards.find(b => /Apply|Active|Built-in/i.test(b.textContent || '') || b.querySelector('h3, h4')) || cards[0];
        if (applyBtn) applyBtn.click();
      })()`)
      await sleep(180)
      await cdp.eval(`(() => {
        const sw = document.getElementById('settings-dark-mode');
        const wantDark = ${mode === 'dark' ? 'true' : 'false'};
        if (sw) {
          const isChecked = sw.getAttribute('aria-checked') === 'true';
          if (isChecked !== wantDark) sw.click();
        }
      })()`)
      await sleep(300)
      // Dismiss any theme-applied toast so screenshots stay spotless
      await cdp.eval(`(() => {
        document.querySelectorAll('button[aria-label="Dismiss notification"]').forEach(b => b.click());
      })()`)
      if (returnHash) {
        await cdp.eval(`window.location.hash = ${JSON.stringify(returnHash)}`)
        await sleep(600)
      }
    }

    // Activate signature Ancient Chronicle (Light) and land on Dashboard cleanly
    await selectThemeLive('Ancient Chronicle', 'light', null)
    // Re-apply curated two-shelf layout across any guest shelf key right before mounting Dashboard
    await cdp.eval(`(() => {
      const payload = ${JSON.stringify(demoIds.shelfStateJson)};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('wyt_dashboard_shelves_')) {
          localStorage.setItem(k, payload);
        }
      }
      localStorage.setItem('wyt_dashboard_shelves_local-guest', payload);
      localStorage.setItem('wyt_dashboard_shelves_local', payload);
      window.location.hash = '#/';
    })()`)
    await cdp.waitFor(`Boolean(document.getElementById('dashboard-create-book'))`, 15000, 'Dashboard mounted')
    await sleep(650)
    await cdp.eval(`document.querySelectorAll('button[aria-label="Dismiss notification"]').forEach(b => b.click())`)
    await sleep(200)

    // ── SHOT 1: Dashboard (3D Bookshelf Library — Ancient Chronicle Light) ──
    console.log('Capturing core & feature screenshots...')
    await cdp.captureWebp('screenshots/dashboard.webp')

    // Open The Lanterns of Oakhaven -> Chapter 1
    await cdp.eval(`window.location.hash = '#/book/${demoIds.bookId}/chapter/${demoIds.ch1Id}'`)
    await cdp.waitFor(`Boolean(document.querySelector('.ProseMirror'))`, 15000, 'Manuscript editor ready')
    // Wait briefly for offline Harper grammar check to finish so status reads "Grammar Clean"
    await cdp.waitFor(`!document.body.innerText.includes('Checking')`, 12000, 'Harper grammar idle').catch(() => {})
    await sleep(600)
    await cdp.eval(`document.querySelectorAll('button[aria-label="Dismiss notification"]').forEach(b => b.click())`)

    // ── SHOT 2: Primary Manuscript Workspace (Ancient Chronicle Light) ──
    await cdp.captureWebp('screenshots/workspace.webp')
    await cdp.captureWebp('themes/ancient-chronicle-light.webp')

    // ── SHOT 3: Unified Single-Tab Story Wiki ──
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('aside button, .theme-sidebar button')).find(b => b.textContent?.trim() === 'Wiki');
      if (btn) btn.click();
    })()`)
    await cdp.waitFor(`document.body.textContent.includes('Story Wiki')`, 10000, 'Story Wiki loaded')
    await sleep(700)
    await cdp.captureWebp('features/story-wiki.webp')

    // ── SHOT 4: Fantasy Map Studio ──
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('.theme-sidebar button')).find(b => b.textContent?.trim() === 'Maps');
      if (btn) btn.click();
    })()`)
    await cdp.waitFor(`document.body.textContent.includes('The Coast of Oakhaven')`, 15000, 'Map Studio loaded')
    await sleep(1600)
    // Click "Edit Map" so the full cartography studio tool rail & inspector are visible!
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => /Edit Map/i.test(b.textContent || ''));
      if (btn) btn.click();
    })()`)
    await sleep(1400)
    await cdp.captureWebp('features/fantasy-map-studio.webp')

    // Exit Map Studio full-screen focus cleanly if needed via "Back to Maps"
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => /Back to Maps/i.test(b.textContent || ''));
      if (btn) btn.click();
    })()`)
    await sleep(600)

    // ── SHOT 5: Story Web (Force-Directed Relationships Graph) ──
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('.theme-sidebar button')).find(b => b.textContent?.trim() === 'Relationships');
      if (btn) btn.click();
    })()`)
    await cdp.waitFor(`Boolean(document.querySelector('canvas'))`, 10000, 'Story Web canvas loaded')
    await sleep(1600) // Let force-directed physics settle nicely
    await cdp.eval(`(() => {
      const fitBtn = Array.from(document.querySelectorAll('button')).find(b => /Fit/i.test(b.textContent || ''));
      if (fitBtn) fitBtn.click();
    })()`)
    await sleep(500)
    await cdp.captureWebp('features/story-web-relationships.webp')

    // ── SHOT 6: World History Date Card Timeline ──
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('.theme-sidebar button')).find(b => b.textContent?.trim() === 'World History');
      if (btn) btn.click();
    })()`)
    await cdp.waitFor(`document.body.textContent.includes('Founding of Oakhaven')`, 10000, 'World History Timeline loaded')
    await sleep(900)
    await cdp.captureWebp('features/world-history-timeline.webp')

    // ── SHOT 7: Story Calendar & Plotting Notes ──
    await cdp.eval(`(() => {
      const calTab = Array.from(document.querySelectorAll('.theme-sidebar button')).find(b => /^Calendar$/i.test(b.textContent?.trim() || ''));
      if (calTab) calTab.click();
    })()`)
    await sleep(300)
    await cdp.eval(`(() => {
      const openBtn = Array.from(document.querySelectorAll('.theme-sidebar button')).find(b => /Open Calendar View/i.test(b.textContent || ''));
      if (openBtn) openBtn.click();
    })()`)
    await cdp.waitFor(`/OCTOBER 2026/i.test(document.body.innerText)`, 10000, 'Calendar View loaded')
    await sleep(700)
    await cdp.captureWebp('features/calendar-plotting.webp')

    // Switch sidebar back to Explorer
    await cdp.eval(`(() => {
      const expTab = Array.from(document.querySelectorAll('.theme-sidebar button')).find(b => /^Explorer$/i.test(b.textContent?.trim() || ''));
      if (expTab) expTab.click();
    })()`)
    await sleep(300)

    // ── SHOT 8: Writing-First Notes Layout ──
    await cdp.eval(`(() => {
      const notesHeader = Array.from(document.querySelectorAll('.theme-sidebar button')).find(b => /Notes/i.test(b.textContent || ''));
      if (notesHeader) notesHeader.click();
    })()`)
    await sleep(350)
    await cdp.eval(`(() => {
      const noteRow = Array.from(document.querySelectorAll('.theme-sidebar [role="button"]')).find(el => el.textContent?.includes('Act II Climax'));
      if (noteRow) noteRow.click();
    })()`)
    await cdp.waitFor(`document.body.textContent.includes('#plotting')`, 10000, 'NoteEditor loaded')
    await sleep(700)
    await cdp.captureWebp('features/writing-first-notes.webp')

    // ── SHOT 9: Publishing-Grade Export Modal (with Live PDF Preview) ──
    await cdp.eval(`window.dispatchEvent(new CustomEvent('open-book-export'))`)
    await cdp.waitFor(`document.body.textContent.includes('Publishing Studio - Export')`, 10000, 'Export Modal opened')
    await sleep(450)
    // Select Print Book / KDP (PDF) preset and advance to a typeset chapter page in the live preview
    await cdp.eval(`(() => {
      const pdfBtn = Array.from(document.querySelectorAll('button')).find(b => /Print Book\\s*\\/\\s*KDP/i.test(b.textContent || ''));
      if (pdfBtn) pdfBtn.click();
    })()`)
    await sleep(500)
    await cdp.eval(`(() => {
      // Advance preview to the first chapter page so typeset literary prose is visible
      const nextBtn = Array.from(document.querySelectorAll('button')).find(b => /Next page/i.test(b.getAttribute('aria-label') || b.getAttribute('title') || ''));
      if (nextBtn) {
        nextBtn.click();
        setTimeout(() => nextBtn.click(), 120);
      }
    })()`)
    await sleep(900)
    await cdp.captureWebp('features/publishing-export.webp')
    // Close Export modal cleanly
    await cdp.eval(`(() => {
      const cancelBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Cancel');
      if (cancelBtn) cancelBtn.click();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    })()`)
    await sleep(300)

    // ── SHOT 10: Settings → Recycle Bin (Soft-Delete Safety) ──
    await cdp.eval(`window.location.hash = '#/settings'`)
    await cdp.waitFor(`document.body.textContent.includes('Recycle Bin')`, 10000, 'Settings loaded')
    await sleep(400)
    await cdp.eval(`(() => {
      const binBtn = Array.from(document.querySelectorAll('nav[aria-label="Settings categories"] button')).find(b => b.textContent?.includes('Recycle Bin'));
      if (binBtn) binBtn.click();
    })()`)
    await cdp.waitFor(`document.body.textContent.includes('Abandoned Prologue')`, 10000, 'Recycle Bin populated')
    await sleep(500)
    await cdp.captureWebp('features/recycle-bin.webp')

    // ── SHOT 11: Settings → Appearance Theme Gallery ──
    await cdp.eval(`(() => {
      const appBtn = Array.from(document.querySelectorAll('nav[aria-label="Settings categories"] button')).find(b => b.textContent?.includes('Appearance'));
      if (appBtn) appBtn.click();
    })()`)
    await cdp.waitFor(`document.body.textContent.includes('Ancient Chronicle')`, 10000, 'Appearance Gallery loaded')
    // Scroll down slightly inside Settings so the Theme Gallery cards are front-and-center
    await cdp.eval(`(() => {
      const scroller = document.querySelector('.theme-settings-scroll');
      if (scroller) scroller.scrollTop = 230;
    })()`)
    await sleep(500)
    await cdp.captureWebp('screenshots/settings.webp')

    // ── THEME GALLERY SHOTS (Consistent Workspace View across Themes & Modes) ──
    console.log('Capturing Theme Gallery comparisons...')
    const chapterHash = `#/book/${demoIds.bookId}/chapter/${demoIds.ch1Id}`
    const themeShots = [
      ['Ancient Chronicle', 'dark', 'themes/ancient-chronicle-dark.webp'],
      ['Dark Academia', 'dark', 'themes/dark-academia-dark.webp'],
      ['Midnight Kingdom', 'dark', 'themes/midnight-kingdom-dark.webp'],
      ['Elven Sanctuary', 'light', 'themes/elven-sanctuary-light.webp'],
      ['Minimal Writer', 'light', 'themes/minimal-writer-light.webp'],
    ]
    for (const [themeName, mode, outRel] of themeShots) {
      await selectThemeLive(themeName, mode, chapterHash)
      await cdp.waitFor(`Boolean(document.querySelector('.ProseMirror'))`, 15000, `Theme ${themeName} (${mode})`)
      await cdp.waitFor(`!document.body.innerText.includes('Checking')`, 8000, 'Harper idle').catch(() => {})
      await sleep(450)
      await cdp.eval(`document.querySelectorAll('button[aria-label="Dismiss notification"]').forEach(b => b.click())`)
      await cdp.captureWebp(outRel)
    }

    // ── BRANDING ASSETS (Logo + Custom Hero Banner) ──
    console.log('Generating optimized logo and branded hero banner...')
    await generateBrandingAssets()

    console.log('All README screenshots and branding assets captured cleanly!')
  } finally {
    cdp?.close()
    try {
      child.kill()
    } catch {
      // ignore
    }
    await sleep(500)
    try {
      rmSync(tempUserData, { recursive: true, force: true })
    } catch {
      // ignore temp lock on Windows
    }
  }
}

run().catch((err) => {
  console.error('Screenshot capture failed:', err)
  process.exit(1)
})
