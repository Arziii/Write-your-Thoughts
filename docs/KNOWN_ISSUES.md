# Known Issues and Current Limitations

This document tracks open limitations and recently resolved issues. Verification evidence is recorded in [Testing](TESTING.md).

## Current Limitations

### DB-02 Cloud provisioning and coverage
- [Supabase-Setup.md](Supabase-Setup.md) is a historical reference SQL file; [runtime sync](../app/src/renderer/src/services/syncService.ts) expects `cloud_*` tables, collaboration fields, and storage buckets. Always validate schemas, migrations, and Row-Level Security (RLS) policies in a disposable Supabase project before production use.
- Map artwork/canvases (`<userData>/map-images/`, `<userData>/map-data/`), custom themes (`<userData>/themes/`), and AI Chat history (IndexedDB) remain local files outside SQLite cloud snapshots (surfaced in `CloudSyncStatus.tsx`). Portable `.wyt` archives include SQLite, maps, and themes. See [Data and Sync](modules/DATA_AND_SYNC.md).

### SEC-01 OS keychain fallback and cloud RLS
- Local AI API keys (`ai_api_key` and nested `ai_settings` secrets) are encrypted via Electron `safeStorage` (`enc:v1:`) on Windows DPAPI, macOS Keychain, and Linux Secret Service, and are scrubbed before any cloud upload. On Linux environments without a secret service backend, Electron `safeStorage` is unavailable and keys fall back to local plaintext.
- Deployed Supabase RLS policies require live-environment verification by whoever hosts a Supabase backend.

### BUILD-01 Cross-platform installer packaging & code signing
- Windows x64 unpacked packaging (`electron-builder --win --x64 --dir`) and live packaged `Write Your Thoughts.exe` E2E passed on Electron `45.6.1`, and CI runs lint, typecheck, test, and build on `ubuntu-latest` and `windows-latest`.
- Code signing certificates, full Windows NSIS installer execution (`dist:win`), and macOS/Linux installer packaging have not yet been run on clean release runners.

### AI-01 Provider and playback variability
- Optional hosted and local AI features depend on the configured provider, installed models, and network/loopback availability.
- Kokoro preview and chapter WAV export process different passage boundaries, and installed system voices vary by OS.

### MAP-01 Large maps and raster imports
- In-memory map undo history is capped at 40 steps, and painted map JSON files are capped at 50 MB per map (`<userData>/map-data/<mapId>.json`).
- Terrain-aware road classification reads authored vector/painted layers and stamps; for imported raster images, choose a manual road texture. See [Map Editor](modules/MAP_EDITOR.md) and [map asset credits](../assets/maps/LICENSES.md).

---

## Recently Resolved

- **Pre-Release Audit Fixes (`AUD-001`, `AUD-005`, `AUD-007`, `AUD-008`, `AUD-009`, 2026-12-06):** Added `PRAGMA secure_delete = ON` + `VACUUM` to `scrubDbBufferSecrets()` (`init.ts`) eliminating residual SQLite credential bytes; wired `workspace_state` in `database:getEntityRow`/`upsertCloudRow` and skipped `local-guest` queueing; made `.wyt` archive restore atomic across SQLite DB and sidecar map/theme directories with rollback on failure; wired explicit crash-recovery draft restore (`RichEditor.tsx` + `recoveryDraft.ts`, 2.5s debounce / 5s continuous-typing cap); and removed unsafe `GRANT ALL ON public.login_attempts TO anon` SQL from `docs/Supabase-Setup.md`.
- **Electron EOL & Packaged CSP (`REL-01` / `S2-8`, 2026-12-06):** Upgraded Electron `29.1.0` → `45.6.1` (`electron-vite@3.1.0`, `electron-builder@26.18.0`, CI Node `22`), fixed `connect-src` (`data: blob:`) for packaged Harper WASM, and verified `sherpa-onnx-node` native ABI 150 + live packaged E2E with zero security warnings or CSP violations.
- **Accessibility & UX Consolidation (`STAGE-04`, 2026-12-06):** Hardened `Modal.tsx` ARIA/focus-trap/return, replaced `window.confirm()` with `ConfirmModal`, achieved WCAG AA (`>= 4.5:1`) contrast across all 18 built-in theme presets, added automatic pre-restore snapshots in `chapters:restoreVersion`, removed duplicate `VersionHistory`, closed remaining AI-Free Mode leaks, and added global `prefers-reduced-motion`.
- **Core CRUD, Indexing, Performance & Packaging (`STAGE-03`, 2026-12-06):** Restored Book Edit Metadata/Delete Book UI, added 16 SQLite FK indexes + `PRAGMA user_version = 1` + transactional batching, optimized Map & Story Web rendering, fixed sync echo loops & Realtime `DELETE`, switched `build.files` to an explicit runtime whitelist, and made Kokoro strictly on-demand.
- **Desktop Security & Tooling (`STAGE-02`, 2026-12-06):** Added ESLint + CI lint, SQL update column allowlists, allowlist HTML sanitization, JS-disabled network-isolated PDF export, active CSP & URL/navigation guards, plugin path containment, safe Ollama download handoff, and `safeStorage` API key encryption.
- **Data Safety & Cloud Upsert Cascade (`STAGE-01` / `AUDIT-02`, 2026-12-06):** Replaced destructive `INSERT OR REPLACE` cloud upserts with child-preserving `ON CONFLICT(id) DO UPDATE`, added in-memory `PRAGMA integrity_check` + rollback on restore, bounded `.wyt` ZIP extraction, added `canAutoBackup` account isolation, and added dirty-retaining map save queuing + window-close flush.
- **SQLite Foreign Keys & Timeline DDL (`DB-01` / `DB-03`, 2026-12-02):** `saveDb()` re-asserts `PRAGMA foreign_keys = ON` after `db.export()`, writes atomically with 5-day rotating backups, and `timeline_events` uses a unified foreign-keyed DDL.
