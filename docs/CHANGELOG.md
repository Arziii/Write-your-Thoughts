# Changelog

All notable changes to **Write Your Thoughts** are documented in this file.  
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.1.0-beta.1] - 2026-12-06

### Added
- **Local-First Guest Mode:** Launch immediately offline via **Continue Offline (Local Mode)** with local image storage and one-click guest-to-cloud book migration (`auth:migrateGuestBooks`).
- **Offline Grammar & Spell Check:** Integrated [Automattic Harper](https://writewithharper.com/) (`harper.js` Apache-2.0 WASM) for 100% offline, deterministic, non-AI grammar checking with automatic Story Bible lore whitelisting.
- **Workspace Themes & 3D Bookshelf:** Added 9 built-in themes in Light & Dark variants (`18` WCAG AA-verified offline presets), bundled `@fontsource/*` fonts, procedural textures, illustrated ornaments, custom theme disk storage & JSON import/export, and a 3D leaning Dashboard Bookshelf (`Global Theme` default).
- **Interactive Date Card Timeline & Story Web:** Added an illustrated, pan/zoom branching **Date Card Timeline** for World History and an Obsidian-style force-directed **Story Web** relationship graph with circular character/location portraits.
- **Publishing-Grade Export & Multi-Format Import:** Native OOXML **DOCX** (Shunn & outline styles), **PDF** (19 Word/ISO/Book/Custom trim sizes with live per-page preview), **EPUB 3** (with `includeEndMark` parity), **Markdown**, and **WAV** audiobooks; import from Campfire Writing and `.docx`, `.pdf`, `.html`, `.rtf`, `.md`, `.txt`, and `.zip`.
- **Fantasy Map Studio Upgrades:** 6 visual starter map presets, atomic disk persistence (`<userData>/map-data/`), and dirty-retaining map save queue with retry & window-close flush.
- **AI-Free Mode (Default OFF) & Optional Tools:** Gated all AI controls across the workspace behind an explicit opt-in toggle, plus an **Optional Tools** settings view for on-demand Kokoro Offline Voices, Ollama, LM Studio, and ComfyUI.
- **Drafting Essentials:** Find & Replace (`Ctrl+H`), Smart Typography, Focus Mode (`Ctrl+Shift+F`), Typewriter Scrolling, local crash-recovery draft journaling (2.5s debounce / 5s continuous-typing cap with explicit Restore/Discard banner on reopen), and automatic pre-restore safety snapshots on chapter version restore.
- **Open-Source Community & CI:** Added `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `app/.env.example`, ESLint (`app/.eslintrc.cjs`), a 54-suite offline test suite (`app/tests/smoke.test.mjs`), GitHub Actions CI (`ubuntu-latest` + `windows-latest`, Node 22), explicit per-stamp provenance in `assets/maps/manifest.json` & `assets/maps/LICENSES.md`, and removed personal sample media (`assets/samples/`) and local debug scripts (`app/{clear_timeline,query,test}.cjs`).

### Changed
- **Electron 45.6.1 Runtime Upgrade:** Upgraded `electron` (`^29.1.0` → `^45.6.1`), `electron-vite` (`^2.0.0` → `^3.1.0`), `electron-builder` (`^24.9.4` → `^26.18.0`), and CI `node-version` (`20` → `22`).
- **SQLite Performance & Schema Indexing:** Added 16 foreign-key indexes, `PRAGMA user_version = 1`, `dbTransaction`, and batched `flushSaveDb`/`scheduleSaveDb` writes.
- **Lean MIT Packaging & Notices (`AUD-003`, `AUD-004`, `AUD-011`):** Switched `app/package.json` `build.files` to an explicit runtime whitelist, removed `sherpa-onnx-node` (which links GPL-3.0 `espeak-ng`) from default MIT dependencies so Read Aloud defaults cleanly to OS System Voices, decoupled `dist:win` from `setup:kokoro`, tracked `app/build/icon.{ico,png}`, generated [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) (including OFL-1.1 font notices and MIT election for `jszip`), and bundled `LICENSE` + `THIRD_PARTY_NOTICES.md` into packaged `extraResources`.
- **Rendering Performance:** Memoized `MapStamp`, added AABB pre-checks and reusable scratch canvases for atlas paths, paused idle Story Web `rAF` loops, and added bulk `referencePages:loadByBook`.
- **Accessibility & UX Consolidation:** Hardened `Modal.tsx` with `role="dialog"`, `aria-modal`, `aria-labelledby`, focus trap, and focus return; replaced `window.confirm()` with `ConfirmModal`; added `aria-live="polite"` to `ToastContainer`; enforced WCAG AA (`>= 4.5:1`) contrast across all 18 built-in presets; removed duplicate `VersionHistory`; added global `prefers-reduced-motion`; and restored Book Edit Metadata & Delete Book UI.

### Fixed
- **Data Safety:** Replaced destructive `INSERT OR REPLACE` cloud upserts with transactional child-preserving `ON CONFLICT(id) DO UPDATE`, added `PRAGMA integrity_check` + automatic pre-restore rollback, bounded `.wyt` ZIP extraction with atomic DB + sidecar asset rollback on failure (`AUD-007`), enforced `canAutoBackup` account isolation, and wired explicit crash-recovery draft detection & restore (`AUD-008`).
- **Sync & Deep Links:** Fixed `local-guest` UUID sync errors, `workspace_state` push/pull lookup (`AUD-009`), PostgREST schema-drift recovery (`PGRST204`/`22P02`/`23503`), `workspace_state` echo loops, Realtime `DELETE` handling, cold-start `wyt://` deep links, `.wyt` theme backup/restore, and removed unsafe `login_attempts` `GRANT ALL ... TO anon` SQL from `docs/Supabase-Setup.md` (`AUD-005`).
- **Editor & Export:** Fixed `ExportModal` hook ordering and live draft flushing, overlapping `CommentMark.unsetComment`, `CalendarView` local date parsing, `VerifyEmailPage` callback/resend, `mapExporter` scale bar width, DOCX `<w:delText>` stripping, and `createSampleWorld()` schema columns.

### Security
- Enforced `sandbox: true`, `contextIsolation: true`, `webSecurity: true` (packaged), strict `<meta>` + header CSP (`script-src 'self' 'wasm-unsafe-eval'`, `connect-src 'self' data: blob: ...`), and `shell.openExternal` / `will-navigate` URL allowlists.
- Encrypted local AI API keys (`ai_api_key` and nested `ai_settings`) at rest via Electron `safeStorage` (`enc:v1:`), scrubbed & compacted exported SQLite buffers under `PRAGMA secure_delete = ON` + `VACUUM` so raw credential bytes do not remain in free SQLite pages (`AUD-001`), and removed keys from `sessionStorage` drafts.
- Added SQL update column allowlists across all 8 entity IPC handlers, allowlist HTML sanitization for previews and exports, JS-disabled network-isolated PDF rendering, public `https:` remote cover checks, plugin path containment (256 KiB cap), and official website handoff for Ollama instead of auto-launching downloaded executables.
