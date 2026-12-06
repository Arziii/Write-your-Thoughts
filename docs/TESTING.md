# Testing and Verification

Record exact commands, actual outcomes, platform/runtime details, and known limits. Always use isolated disposable profiles (`--user-data-dir`) and disposable cloud projects for verification.

## Standard Verification Suite

Run from `app/`:

```bash
npm run lint        # ESLint (--max-warnings 0)
npm run typecheck   # tsc --noEmit && tsc -p tsconfig.node.json --noEmit
npm test            # node --test tests/smoke.test.mjs (54 offline suites)
npm run build       # electron-vite build
```

## Verification Guidelines by Area

| Area | Recommended Checks |
| --- | --- |
| Desktop / IPC | Run `npm run build`, exercise `dev` or packaged `--dir`, and verify preload, TypeScript types, and `browserApiMock.ts` parity. |
| Database | Initialize a fresh disposable SQLite DB via `initDatabase`, reopen it, and test `PRAGMA user_version`, `PRAGMA foreign_keys = ON` after save/restore, delete cascades, and `sync_queue` mutations. |
| Sync & Auth | Use disposable accounts/profiles to verify Local Mode, sign-in/reconnect, guest-to-cloud migration, conflict handling, and snapshot recovery. |
| Maps | Paint layers, save/reopen, test undo, stamps, paths, pins, and disk cleanup under `<userData>/map-data/` and `<userData>/map-images/`. |
| Editor & Export | Verify autosave, 2.5s recovery journal, version restore pre-restore snapshot, Harper grammar, and actual DOCX/PDF/EPUB/Markdown/WAV outputs. |

---

## Release Verification Records (`v1.1.0-beta.1`)

### 2026-12-06 — Pre-Release Audit Fixes (`AUD-001`, `AUD-005`, `AUD-007`, `AUD-008`, `AUD-009`)
- **Passed** `npm.cmd --prefix app run lint` (exit `0`, `--max-warnings 0`), `npm.cmd --prefix app run typecheck` (exit `0`), `npm.cmd --prefix app test` (`54/54` passing), and `npm.cmd --prefix app run build` (exit `0`).
- **New behavioral regression suites (Suites 51–54 in `app/tests/smoke.test.mjs`):**
  - `AUD-001`: Verified raw exported SQLite buffers (`exportSanitizedDbBuffer()`) contain zero bytes of 53-byte, 533-byte, 12,021-byte, overwritten, deleted, and nested synthetic credential markers (`PRAGMA secure_delete = ON` + `VACUUM`), while live DB rows remain intact.
  - `AUD-009`: Verified `editor:saveWorkspaceState` skips `local-guest`, deduplicates cloud user queue entries, `database:getEntityRow` returns the `workspace_state` row by `user_id`, and `database:upsertCloudRow` updates in-place while protecting newer pending local edits.
  - `AUD-007`: Verified fault injection (`ENOSPC` on 2nd sidecar write after DB swap) rolls back BOTH the SQLite DB and pre-existing `map-data`/`themes` sidecar files cleanly, and malformed archive JSON rejects instead of being silently skipped.
  - `AUD-008`: Verified account/book-bound crash-recovery draft detection (`recoveryDraft.ts`), automatic stale/identical draft cleanup, 5s continuous-typing cap (`journalDeadline`), and `RichEditor.tsx` Restore/Discard banner wiring.
- **Docs & SQL (`AUD-005`):** Removed unsafe `GRANT ALL ON public.login_attempts TO anon` SQL from `docs/Supabase-Setup.md`, marked Cloud Sync experimental/bring-your-own-Supabase, and verified `0` broken local markdown links across all `.md` files.

### 2026-12-06 — `DOCS-01` (Open-Source Documentation Cleanup)
- Rewrote `README.md`, updated `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/SETUP.md`, `docs/FEATURES.md`, `docs/KNOWN_ISSUES.md`, `docs/CHANGELOG.md`, and `docs/TESTING.md`, and removed the empty root `package-lock.json`, 11 unused legacy stub files, 4 internal agent-tracking docs (`HANDOFF.md`, `CURRENT_STATE.md`, `TASKS.md`, `PROJECT_CONTEXT.md`), and the pre-remediation `docs/product-audit/` directory.
- Verified zero broken local markdown links across all remaining `.md` files, and confirmed `npm run lint`, `npm run typecheck`, `npm test` (`50/50`), and `npm run build` remain green (zero application source changes).

### 2026-12-06 — `REL-01` / `S2-8` (Electron `45.6.1` Upgrade & Packaged Windows Dry-Run)
- **Passed** `npm.cmd --prefix app run lint` (exit `0`, `--max-warnings 0`), `typecheck` (exit `0`), `test` (`50/50`), and `build` (`10.20s`).
- **Passed** `npx.cmd electron-builder --win --x64 --dir` (from `app/`, `electron-builder@26.18.0`, `electron@45.6.1`, `@electron/rebuild` exit `0`, ASAR integrity updated):
  - `app/dist/win-unpacked` total: `716.41 MB`; `resources/app.asar`: `299.31 MB` (`11,331` entries; top-level strictly `build`, `node_modules`, `out`, `package.json`; zero `src/`, `tests/`, `scripts/`, `*-smoke*`, or bundled Kokoro models); `app.asar.unpacked/node_modules/` contains `@napi-rs`, `jszip`, `sherpa-onnx-node`, `sherpa-onnx-win-x64`.
- **Passed** native ABI check (`ELECTRON_RUN_AS_NODE=1` on `Write Your Thoughts.exe`): Node `24.23.0` / ABI `150`, `sherpa-onnx-node` (`OfflineTts`) loaded cleanly (`sherpaOk: true`).
- **Passed** live packaged `Write Your Thoughts.exe` E2E (`file://`, disposable `--user-data-dir`, `app.isPackaged === true`, `webSecurity: true`):
  - Caught and fixed a packaged-only CSP bug where `harper.js` fetched `data:application/wasm;base64,...` (`connect-src` updated with `data: blob:` in `app/src/shared/security.ts`, regression-tested in `smoke.test.mjs`).
  - Verified `diagnostics.electronVersion === "45.6.1"`, active CSP blocked inline `<script>` injection, and full journey Login → Local Mode → Sample World → Chapter 1 (`hasEditor: true`, `editorTextLen: 592` with Harper WASM) → World History → Relationships → Maps → Settings → Optional Tools completed with `0` CSP violations, `0` Electron security warnings, and `0` runtime errors.
- **Limits:** Code signing, full Windows NSIS installer execution (`dist:win`), macOS/Linux installer builds, and live remote Supabase/auto-updater checks were not run.

### 2026-12-06 — `STAGE-01` through `STAGE-04` (Full Remediation Verification)
- **Stage 4 (`fe7972e`):** `50/50` smoke tests, lint, typecheck, build (`9.72s`) — verified Modal ARIA/focus-trap, `ConfirmModal`, `ToastContainer` live region, real SQLite `chapters:restoreVersion` pre-restore snapshots, `CommentMark` removal, `CalendarView` local dates, AI-Free Mode gating, `prefers-reduced-motion`, and WCAG AA (`>= 4.5:1`) contrast across all 18 built-in presets.
- **Stage 3 (`1fca42e`):** `46/46` smoke tests, lint, typecheck, build (`10.93s`) — verified Book CRUD, 16 SQLite FK indexes, `PRAGMA user_version = 1`, 50-chapter transactional reorder benchmark (`< 1000ms`), bulk `referencePages:loadByBook`, sync echo-loop/Realtime `DELETE`/cold deep-link/`.wyt` theme fixes, `build.files` whitelist, on-demand Kokoro, and editor crash-recovery journaling.
- **Stage 2 (`a6e4129`):** `39/39` smoke tests, lint, typecheck, build (`~13.5s`) — verified ESLint + CI, SQL update column allowlists, HTML sanitization, JS-disabled/network-isolated PDF export, active CSP & URL/navigation guards, plugin path containment, Ollama download handoff, and `safeStorage` `enc:v1:` secret encryption.
- **Stage 1 (`2e05863`):** `32/32` smoke tests + live `file://` Electron E2E — verified child-preserving `ON CONFLICT(id) DO UPDATE` cloud upserts, `PRAGMA integrity_check` + pre-restore rollback, bounded `.wyt` ZIP extraction, `canAutoBackup` account isolation, `createSampleWorld()`, `ExportModal` hooks/flush, and dirty-retaining map save queue.
