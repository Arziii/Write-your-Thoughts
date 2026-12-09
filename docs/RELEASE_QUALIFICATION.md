# Windows 1.0.0 Beta Release Qualification

This report records the qualification evidence for **Write Your Thoughts v1.0.0** on Windows x64, covering packaged installer artifacts (`app/dist/`), novel-scale database/export/recovery benchmarks (`app/scripts/qualify-windows-beta.mjs`), and live packaged desktop E2E verification.

## 1. Qualified Build & Packaging Verification (`PA-001`)

- **Version consistency:** `app/package.json` (`"version": "1.0.0"`), `app/dist/latest.yml` (`version: 1.0.0`), and the built installer (`Write Your Thoughts Setup 1.0.0.exe`) match `1.0.0`. Stale `1.1.0-beta.1` artifacts were removed before packaging.
- **Build command:** `cd app && npm run dist:win` (`electron-vite build && electron-builder --win --x64` on Electron `45.6.1`, `electron-builder@26.18.0`, exit `0`).
- **Installer artifact:** `app/dist/Write Your Thoughts Setup 1.0.0.exe` (rebuilt with the Maps toolbar custom dropdown fix)
  - **Byte size:** `267,568,946` bytes (~255.2 MiB)
  - **SHA-256:** `4110BF0AEDC80E24287049472979866728BBA62EB4E74F6B442C2545CE2B94C3`
  - **`latest.yml` SHA-512:** `ErpVh2nOXvVu2qQNFWEHfZ0WJq1Aovyzx1lm8gOBi5Qeb8iCEr+qBL0ogoiBoUg3Pg7+MrQl+Uv4YEX6M1SpOg==`
- **Packaged resource & exclusion audit (`app/dist/win-unpacked/`):**
  - Verified `resources/LICENSE` and `resources/THIRD_PARTY_NOTICES.md` exist.
  - Verified zero `.env`, `.map`, or `sherpa-onnx` binaries were bundled into `win-unpacked/`.

## 2. Novel-Scale Benchmark, Recovery & Export Qualification (`PA-007`)

Executed via `node app/scripts/qualify-windows-beta.mjs` using real `esbuild`-bundled main and shared modules against isolated disposable profiles (`userDataA` and `userDataB`).

### Fixture Scale
- **Books:** `1` (`The Clockwork Estuary`)
- **Chapters & Words:** `60` chapters, `103,680` words total
- **Story Bible Records:** `300` (`80` characters, `60` locations, `40` organizations, `40` world rules, `40` codex entries, `40` notes)
- **Maps:** `3` maps × `150` vector/stamp features each + valid PNG base map images + pins
- **Customization & Secrets:** Custom theme + PNG asset + synthetic provider API key (`sk-test-qualification-secret-...`) to test scrub behavior

### Recorded Timings & Memory
| Metric | Measured Result | Notes |
| --- | --- | --- |
| Full fixture seed (`seedTotalMs`) | `1837 ms` | 60 chapters, 300 lore items, 3 maps, custom theme |
| Chapter save latency (`avg` / `max`) | `1.95 ms` / `4.32 ms` | 60 chapters (~1,700 words/chapter) |
| Read 60 chapters (`read60ChaptersMs`) | `1.29 ms` | `chapters:getByBook` |
| Explicit DB flush (`flushDbMs`) | `0.02 ms` | Individual IPC saves already flush synchronously; full SQLite export + secret scrub + ZIP compression is captured in `wytExportMs` |
| `.wyt` export (`wytExportMs`) | `24.03 ms` | `90,803` bytes (database, 3 maps + PNGs, custom theme + asset, manifest) |
| `.wyt` cross-profile restore (`wytRestoreMs`) | `36.92 ms` | Restored into empty `userDataB` with atomic staging |
| DOCX export (`docxExportMs`) | `112.03 ms` | `24,270` bytes ZIP (`word/document.xml` > 400 KB, Chapter 60 verified) |
| Markdown export (`markdownExportMs`) | `46.64 ms` | `737,303` bytes (`# Chapter 60: Harbor Tide 60` verified) |
| Print-PDF HTML generation (`printHtmlExportMs`) | `23 ms` | `764,755` bytes HTML with `@page` & CSP (Chromium `printToPDF` stubbed in headless Node check) |
| Peak process memory | `218.8 MB` RSS / `68.6 MB` heap | Measured after novel-scale export & restore cycle |

### Integrity, Crash Recovery & Parity Checks
- `PRAGMA integrity_check`: `ok` before backup and `ok` after cross-profile `.wyt` restore into `userDataB`.
- Crash-recovery draft journal (`recoveryDraft.ts`): detected newer unsaved chapter edits over older saved timestamps and automatically cleared stale drafts when saved DB timestamps were newer.
- Corrupt archive rollback: rejected malformed `.wyt` bytes while leaving `userDataA` SQLite rows and disk map sidecars intact.
- Cross-profile parity & secret scrubbing: verified exact parity across `1` book, `60` chapters (`103,680` words), `300` Story Bible records, `3` maps (`150` features + PNG images), custom theme/asset, and zero leaked provider API key bytes in `.wyt` or restored `userDataB`.

## 3. Live Packaged Desktop E2E Verification (`win-unpacked`)

Executed via Chrome DevTools Protocol (`--remote-debugging-port=19231`) directly against `app/dist/win-unpacked/Write Your Thoughts.exe` in a clean disposable `--user-data-dir` across two full launch/exit cycles:

- **Security & console hygiene:** `0` Electron security warnings (`webSecurity`, `allowRunningInsecureContent`), `0` CSP violations, and `0` uncaught renderer exceptions across Session 1 and Session 2.
- **New Story -> Chapter 1 & persistence across relaunch:** Creating a new story automatically opened `Chapter 1` in `.ProseMirror`; after typing prose and awaiting automatic local save (`Saved locally`), quitting and relaunching persisted both the book and saved Chapter 1 text.
- **Sample World geography & timeline consistency:** Creating `The Lanterns of Oakhaven` automatically opened Chapter 1, surfaced **World History** in the sidebar and tabs, and seeded matching Oakhaven map feature names (`Oakhaven Coast`, `Oakhaven Harbor`, `The Salt Archive`, `Sunken Spire of Vael`, `Tidewatch Run`, `Breakwater Road`).
- **Keyboard-accessible Story Web & Local Backups:** Toggling `#story-web-toggle-list` rendered the synchronized `#story-web-accessible-panel` directory, and `#dashboard-local-backups` navigated to **Settings -> Local Backups** (`Portable Workspace Archive (.wyt)`) separate from optional **Cloud Sync**.

## 4. Remaining Manual Pre-Cohort Checks (Clean Separate Windows Machine)

Before inviting an external beta writer cohort, perform these manual checks on a separate clean Windows machine that has never had the dev environment installed:

1. **Code signing / SmartScreen expectation:** Note that `Write Your Thoughts Setup 1.0.0.exe` is currently unsigned (`electron-builder` skipped signing cleanly with no certificate configured), so Windows SmartScreen prompts are expected unless an EV/OV signing certificate is added.
2. **Interactive NSIS wizard install:** Run `Write Your Thoughts Setup 1.0.0.exe` on the clean machine, complete installation into default per-user directory, launch from Start Menu/Desktop shortcut, create/save a book, and verify uninstaller cleanup behavior.
3. **In-place upgrade test:** Install a prior build or simulate an existing `%APPDATA%/Write Your Thoughts` profile, install `1.0.0` over it, and confirm user books, maps, and custom themes open intact.
