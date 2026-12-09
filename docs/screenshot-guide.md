# README Screenshot & Visual Asset Guide

This guide explains how to reproduce and maintain all visual documentation assets stored under [`docs/assets/`](assets/) for the repository `README.md`.

## Design Goals

- **Real application interfaces only** — every screenshot is captured directly from the built Electron desktop application, never from mockups or stock images.
- **Zero personal data** — the capture script launches Electron with a disposable temporary `--user-data-dir` in Local-Only Guest Mode and seeds a 100% fictional demonstration world (*The Lanterns of Oakhaven* plus four sample shelf volumes and one Recycle Bin draft). Your real database, profile, and API keys are never touched.
- **Consistent framing & lightweight delivery** — all captures lock the viewport to `1440×900` (`16:10`) and encode to optimized `.webp` (`quality: 88`) so GitHub loads the full showcase quickly without sacrificing crisp typography.

## Prerequisites

1. Node.js 20+ and npm installed.
2. Application dependencies installed and production bundles built inside `app/`:

```bash
cd app
npm install
npm run build
```

## One-Command Capture

From the repository root, run:

```bash
node app/scripts/capture-readme-screenshots.mjs
```

### What the Script Does

1. Spawns the built Electron desktop app (`app/out/main/index.js`) against a fresh temporary `--user-data-dir` with `--remote-debugging-port=19229`.
2. Connects over Chrome DevTools Protocol (CDP) using Node's native `WebSocket` (no external Playwright/Puppeteer install required).
3. Sets a deterministic `1440×900` viewport and enters **Local-Only Mode** with **AI-Free Mode** enabled (the default out-of-the-box experience).
4. Seeds realistic fictional data using the built-in Sample World generator (`The Lanterns of Oakhaven`), expands Chapter 1 prose, adds Story Wiki articles, Date Card World History eras, Story Calendar plotting notes, Writing-First notes, a coastal Fantasy Map, four extra shelf volumes across both bookshelves, and one soft-deleted book in the Recycle Bin.
5. Captures all core, feature, and theme gallery `.webp` screenshots.
6. Generates the `256×256` optimized logo (`docs/assets/branding/logo.png`) and the composite branded hero banner (`docs/assets/branding/hero-banner.webp`) via `@napi-rs/canvas`.
7. Closes Electron and deletes the temporary `--user-data-dir`.

## Asset Directory Map

```text
docs/assets/
├── branding/
│   ├── logo.png                          # 256×256 optimized app mark for README header
│   └── hero-banner.webp                  # 1600×780 composite banner using real app screenshots
├── screenshots/
│   ├── dashboard.webp                    # 3D Bookshelf Dashboard (Ancient Chronicle Light)
│   ├── workspace.webp                    # Primary Manuscript Studio workspace
│   └── settings.webp                     # Settings → Appearance Theme Gallery
├── features/
│   ├── story-wiki.webp                   # Unified single-tab Story Wiki
│   ├── fantasy-map-studio.webp           # Fantasy Map Studio cartography editor & Layers rail
│   ├── story-web-relationships.webp      # Force-directed Story Web graph
│   ├── world-history-timeline.webp       # Illustrated Date Card World History timeline
│   ├── calendar-plotting.webp            # Story Calendar with First Day & plotting notes
│   ├── writing-first-notes.webp          # Distraction-free Note Editor with tags & links
│   ├── publishing-export.webp            # Publishing Studio Export modal with live PDF preview
│   └── recycle-bin.webp                  # Settings → Recycle Bin soft-delete recovery
└── themes/
    ├── ancient-chronicle-light.webp      # Ancient Chronicle (Light)
    ├── ancient-chronicle-dark.webp       # Ancient Chronicle (Dark)
    ├── dark-academia-dark.webp           # Dark Academia (Dark)
    ├── midnight-kingdom-dark.webp        # Midnight Kingdom (Dark)
    ├── elven-sanctuary-light.webp        # Elven Sanctuary (Light)
    └── minimal-writer-light.webp         # Minimal Writer (Light)
```

## Updating or Adding Screenshots

1. Edit [`app/scripts/capture-readme-screenshots.mjs`](../app/scripts/capture-readme-screenshots.mjs) to add your navigation step and `cdp.captureWebp('features/<your-shot>.webp')` call.
2. Rebuild `app/` (`cd app && npm run build`) if you changed UI code.
3. Re-run `node app/scripts/capture-readme-screenshots.mjs`.
4. Visually inspect every updated image before committing:
   - Confirm no loading spinners, empty placeholders, or clipped labels appear.
   - Confirm no notification toasts overlap UI controls.
   - Confirm zero personal usernames, emails, API keys, or cloud URLs appear anywhere in the frame.
   - Keep individual `.webp` screenshots comfortably under ~200 KB for fast GitHub rendering.
