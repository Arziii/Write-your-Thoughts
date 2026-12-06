# Write Your Thoughts

**A local-first, open-source desktop studio for novelists and worldbuilders.**  
Draft manuscripts, organize deep story bibles, paint interactive fantasy maps, and export print-ready books — 100% offline, with zero forced AI.

![Write Your Thoughts logo](assets/Logo.png)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Electron 45](https://img.shields.io/badge/Electron-45.6-47848F.svg)](app/package.json)
[![Local-First](https://img.shields.io/badge/Data-Local--First%20SQLite-2E7D32.svg)](docs/Database.md)
[![AI-Free by Default](https://img.shields.io/badge/AI-Opt--In%20Only-6A5ACD.svg)](docs/modules/AI_AND_STORY_INTELLIGENCE.md)

---

## Key Features

- **Manuscript Studio** — Distraction-free Tiptap rich-text editor with tabbed workspace, inline comments, chapter version history (with automatic pre-restore snapshots), Find & Replace (`Ctrl+H`), Smart Typography, Focus Mode (`Ctrl+Shift+F`), Typewriter Scrolling, daily word goals, and local crash-recovery draft journaling (2.5s debounce / 5s max-wait during continuous typing, with an explicit Restore/Discard banner on reopen).
- **Offline Grammar & Spell Check** — Built-in [Automattic Harper](https://writewithharper.com/) (Apache-2.0 WASM) runs deterministically and 100% offline with zero AI, automatically whitelisting your book's Characters, Locations, Organizations, Codex, Wiki, and World Rules.
- **Worldbuilding & Story Bible** — Structured editors for Characters, Locations, Organizations, World Rules, Codex entries, Wiki pages, and Notes, connected via `@mentions`, an interactive force-directed **Story Web** relationship graph, a **Calendar** timeline, and an illustrated **Date Card Timeline** for world history.
- **Fantasy Map Studio** — Paint land, water, biomes, roads, rivers, bridges, and borders on a vector/canvas atlas, place CC0 map stamps and location pins, start from 6 visual starter map presets, or import custom map artwork.
- **3D Bookshelf & 18 Offline Themes** — Browse books on a 3D leaning bookshelf (Spines or Covers view) and customize your studio with 9 built-in themes in Light & Dark variants (`18` WCAG AA-verified offline presets), locally bundled fonts, engraved ornaments, and custom theme import/export.
- **Publishing-Grade Export & Import** — Export to **DOCX** (native OOXML with Shunn manuscript formatting & outline headings), **PDF** (19 trim/ISO/custom page sizes with mirrored gutters and live per-page preview), **EPUB 3**, **Markdown**, or **WAV** audiobooks. Import projects from Campfire Writing or `.docx`, `.pdf`, `.html`, `.rtf`, `.md`, `.txt`, and `.zip` files.
- **Optional Read Aloud & Opt-In AI** — Listen with native OS System Voices out of the box (optional local Kokoro TTS is not bundled in the default MIT build due to upstream `espeak-ng` GPL-3.0 licensing). AI writing assistance and Story Intelligence are **disabled by default (AI-Free Mode)** and can be opted into with your own local (Ollama / LM Studio / ComfyUI) or cloud provider.

---

## Privacy, Offline Use & Data Storage

Write Your Thoughts works immediately in **Local Mode** with no account or internet connection required.

- **Local SQLite database** (`write-your-thoughts.db` via `sql.js`) with `PRAGMA foreign_keys = ON`, atomic disk writes, and a 5-day rotating daily backup under `<userData>/database/backups/`.
- **Device-only credentials:** Provider API keys (`ai_api_key` and nested `ai_settings` secrets) stay on your device, are encrypted at rest with your OS keychain via Electron `safeStorage` (`enc:v1:` where supported), and are scrubbed and compacted (`PRAGMA secure_delete = ON` + `VACUUM`) before exporting `.wyt` archives or optional cloud snapshots.
- **Local binary & studio assets:** Map images (`<userData>/map-images/`), painted map canvases (`<userData>/map-data/`), custom themes (`<userData>/themes/`), and AI Chat history (IndexedDB) are stored locally.
- **Optional cloud sync (Experimental):** Bring-your-own Supabase sync (`app/.env`) is optional and currently experimental; it requires provisioning your own `cloud_*` tables, storage buckets, and Row-Level Security policies. See [Database](docs/Database.md), [Data and Sync](docs/modules/DATA_AND_SYNC.md), and [Known Issues](docs/KNOWN_ISSUES.md) for exact storage boundaries.

---

## Quick Start

### Prerequisites

- **Node.js `22.12+`** (required by Electron 45) and `npm`

### Run in Development Mode

```bash
cd app
npm ci
npm run dev
```

On Windows PowerShell, you can use `npm.cmd` in place of `npm`. Click **Continue Offline (Local Mode)** on the welcome screen to start writing immediately with no `.env` file required.

### Verification & Packaging Commands

Run from `app/`:

```bash
npm run lint        # ESLint (--max-warnings 0)
npm run typecheck   # TypeScript checks (renderer + main/preload)
npm test            # 54-suite offline smoke & regression test suite
npm run build       # Production Electron + Vite bundles (app/out/)
npm run dist:win    # Windows x64 NSIS installer (app/dist/)
```

---

## Documentation

| Guide | Purpose |
| --- | --- |
| [Setup Guide](docs/SETUP.md) | Prerequisites, optional Supabase & local AI setup, packaging, and troubleshooting |
| [Architecture](docs/Architecture.md) | Process boundaries, IPC, state stores, and module map |
| [Feature Inventory](docs/FEATURES.md) | Implemented capabilities and current scope |
| [Database](docs/Database.md) & [Data and Sync](docs/modules/DATA_AND_SYNC.md) | SQLite schema, backups, encryption, and cloud sync boundaries |
| [Module Guides](docs/modules/) | Deep dives on [Manuscript & Audio](docs/modules/MANUSCRIPT_AND_AUDIO.md), [Worldbuilding](docs/modules/WORLDBUILDING.md), [Map Editor](docs/modules/MAP_EDITOR.md), [Themes](docs/modules/WORKSPACE_THEMES.md), and [AI](docs/modules/AI_AND_STORY_INTELLIGENCE.md) |
| [Changelog](docs/CHANGELOG.md) | Release history and notable changes |
| [Known Issues](docs/KNOWN_ISSUES.md) & [Testing](docs/TESTING.md) | Current limitations and verification records |

---

## Contributing & Security

- Contributions are welcome — please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening a pull request.
- Please report security vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## License

Write Your Thoughts is released under the [MIT License](LICENSE). Third-party runtime dependencies and bundled OFL fonts are documented in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and map artwork/branding provenance is documented in [assets/maps/LICENSES.md](assets/maps/LICENSES.md).
