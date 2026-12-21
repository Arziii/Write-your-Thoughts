# Testing and Verification

Record exact commands, actual outcomes, platform/runtime details, and known limits. Always use isolated disposable profiles (`--user-data-dir`) and disposable cloud projects for verification.

## Standard Verification Suite

Run from `app/`:

```bash
npm run lint        # ESLint (--max-warnings 0)
npm run typecheck   # tsc --noEmit && tsc -p tsconfig.node.json --noEmit
npm test            # node --test tests/smoke.test.mjs (107 tests across 9 suites)
npm run build       # electron-vite build
node scripts/benchmark-map-studio.mjs --verify-gpu  # Map Studio frame/latency/GPU parity check
node scripts/qualify-windows-beta.mjs  # Novel-scale 60ch/100k+ word, recovery, .wyt & export check
```

## 2026-12-21 — Full Application Audit, Packaging/Performance Optimization & AI Upgrades

- Added regression tests in [smoke.test.mjs](../app/tests/smoke.test.mjs) covering:
  - Full-audit fixes: SQLite schema v2 (`PRAGMA user_version = 2`), 7 new FK/hot-path indexes and duplicate `book_maps_by_book` removal, local-only guest writes skipping `sync_queue`, Guest-to-Cloud migration cleaning up `local-guest` (preserving `database:canAutoBackup`) and enqueueing migrated books/chapters, `books:delete` dequeuing child sync jobs, non-echoing `database:deleteCloudRow`, `esbuild` minification config, `ExportModal` closed-state short-circuit, and removal of production Realtime payload logging.
  - AI Chat & Voice Intelligence upgrades: `buildBookContextText`, `extractActiveAtMention` / `filterChatMentionCandidates` / `buildMentionContextText`, `buildVoiceAnalysisPrompt`, and UI wiring across `ChatStudioPage.tsx`, `VoiceIntelligenceTab.tsx`, and `CharacterManager.tsx`.
- Verified from `app/` with `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (**107 passed, 9 suites, 0 failed/skipped**), and `npm.cmd run build` (plus `npm.cmd install --package-lock-only --offline` with 0 vulnerabilities).

## 2026-12-21 — Auth window controls & release workflow Supabase secrets

- Added wiring assertions in [smoke.test.mjs](../app/tests/smoke.test.mjs) verifying `AuthLayout` (`AuthWindowBar`) mounts Minimize, Maximize/Restore, and Close controls on public auth routes and `.github/workflows/release.yml` forwards `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` secrets.
- Verified from `app/` with `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (**103 passed, 9 suites, 0 failed/skipped**), and `npm.cmd run build`.

## 2026-12-20 — Local AI activation & GitHub Releases updater

- Added regressions in [smoke.test.mjs](../app/tests/smoke.test.mjs) verifying `getAIConfigurationError` / `resolveAISettings` for `ollama`, `lmstudio`, and loopback `custom` (including mixed-case/whitespace provider IDs and JSON-string `ai_settings`), `SettingsPage.tsx` auto-save on **Test Connection**, `VoiceIntelligenceTab.tsx` error text, `compareSemver` / `formatReleaseNotes` / `isAllowedGitHubReleaseUrl`, full `createAppUpdaterController` download/install lifecycle (with close-handshake bypass and DB flush), missing `latest.yml` GitHub Releases API fallback, dev `404` handling, and preload/mock/UI wiring.
- From `app/`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (**103 passed, 9 suites, 0 failed/skipped**), and `npm.cmd run build` all exited **0** on Windows (`win32`). Live GitHub update installation across two packaged installer versions was not executed against a published release yet.

## 2026-12-14 — Cross-profile `.wyt` workspace archive restore & importer guidance

- Added regression checks in [smoke.test.mjs](../app/tests/smoke.test.mjs) covering Cloud → Local (legacy and `exportedByUserId`-tagged archives, active + Recycle Bin books, chapters, Story Bible records, `chapter_versions`, `settings`, `workspace_state`, `sync_queue` cleanup, and foreign `users` removal), mixed DB → Local, Local → Cloud (including `database:canAutoBackup`), same-account isolation, and atomic rollback after ownership reconciliation.
- Added `.wyt` and renamed `.zip` workspace-archive guidance tests in [import-safety.test.mjs](../app/tests/import-safety.test.mjs).
- From `app/`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (**101 passed, 9 suites, 0 failed/skipped**), and `npm.cmd run build` all exited **0** on Windows (`win32`). Note: Electron native file-dialog IPC and live UI reload were verified by unit/integration tests and typecheck/build rather than an interactive GUI click-through.

## 2026-12-14 — Map Studio Hybrid CPU + Worker + WebGL2 Renderer

- Added [map-hybrid-renderer.test.mjs](../app/tests/map-hybrid-renderer.test.mjs) to the standard suite (**6 tests**: deterministic `small`/`typical`/`dense` fixtures with `15`/`72`/`221` layers, cursor-anchored `computeZoomAtView`/`clientToMapPoint` math, `terrainPrepClient` request coalescing/`AbortSignal`/ref-counted teardown & sync fallback, and `HybridTerrainEngine` dirty-rect blitting, GPU fault/context-loss CPU fallback, context recovery, and resource disposal).
- Ran `node app/scripts/benchmark-map-studio.mjs --port 19238 --verify-gpu --compare ...` against the built Electron app on Windows 11 (`win32 10.0.26300 x64`, `AMD Ryzen 9 7945HX`, `15.2 GB` RAM, hardware `NVIDIA GeForce RTX 4060 Laptop GPU` Direct3D11/ANGLE, `240 Hz` display, zero driver-blocklist overrides):
  - **Typical (72 features):** cold open `2,427.91 ms → 1,555.13 ms`; first-input paint latency `1,233.38 ms → 35.27 ms` (`35×` faster); paint frame avg/p95 `9.82 / 29.1 ms → 4.21 / 4.3 ms` (`0` frames `> 33 ms`).
  - **Dense (221 features):** cold open `5,433.70 ms → 1,924.99 ms`; first-input paint latency `2,620.56 ms → 83.66 ms` (`31.3×` faster); paint frame avg/p95/max `16.62 / 41.7 / 91.7 ms → 4.69 / 8.4 / 16.6 ms` (`13 → 0` frames `> 33 ms`); undo `2,976.75 ms → 97.94 ms`; redo `3,146.03 ms → 935.05 ms`; pan p95/max `12.5 / 300.0 ms → 4.3 / 162.5 ms`; full-res `3840×1920` PNG export `4,663.10 ms → 1,238.44 ms` (`12,398,868` bytes); sustained editing JS heap `168.8 MB → 82.4 MB` (`82.4 → 82.4 MB` before/after); `0` exceptions, `0` console errors.
  - **GPU-vs-CPU parity & recovery (`1,079,561` non-empty pixels compared on `dense`):** `meanAbsChannelDiff = 0.222/255`, `p99 = 2/255`, `99.86%` within `±6/255`; simulated `WEBGL_lose_context` fell back cleanly to `'cpu'` (`webglcontextlost`) and recovered to `'webgl2'` (`contextLostCount: 1`).
  - **Untested coverage:** Integrated GPUs (Intel/AMD/Apple Silicon), low-VRAM devices, software-renderer live throughput, and non-Windows platforms remain untested live.

## 2026-12-10 — Hardware guidance documentation

- Cross-checked requirements against the Windows release scope, current SVG/CPU Canvas 2D map implementation and map file limits. CPU/RAM suggestions are explicitly provisional, not tested hardware minimums or an FPS guarantee.
- This documentation update adds no hardware benchmark evidence. Laptop classes, GPU/driver coverage, cold-open/export timing and extended memory tests remain unqualified; follow [System requirements](SYSTEM_REQUIREMENTS.md) when reporting results.

## 2026-12-10 — Default bookshelf display

- Changed initial, missing and invalid bookshelf display preferences to **Spines**, preserving saved Covers/Spines choices. Updated the existing shelf-state smoke assertion; no storage key, format, database or IPC changes.
- From `app/`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (**93 passed, 6 suites, 0 failed/skipped**) and `npm.cmd run build` exited **0**. Existing build warnings remain. No new GUI walkthrough or installer packaging was performed.

## 2026-12-09 — Chapter title wrapping and in-app tutorial

- Added [tutorial-title.test.mjs](../app/tests/tutorial-title.test.mjs): five regressions cover the wrapping title control, pasted line breaks, one Enter commit, Escape without a blur commit, IME composition, versioned per-profile progress, invalid/unavailable storage, pause/resume/skip/finish/replay/account changes, and rendering all eight steps with book requirements. Hook dependencies and the modal boundary are controlled; these tests do not measure browser layout or screen-reader behavior.
- From `app/`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (**93 passed, 6 suites, 0 failed/skipped**) and `npm.cmd run build` exited **0**. Existing Browserslist freshness, Harper browser-externalization and mixed static/dynamic import warnings remain. No dependencies, schema or IPC contracts changed.
- Live Windows Electron checks used the built renderer, an isolated disposable `userData`/session profile and the bundled synthetic Oakhaven sample. Verified the complete title at 1402 px and 1022 px window widths with Comments inspector open, auto-height for an unbroken title, Enter save, Escape restoring the saved name, and persisted title after restart. AI remained off; no credentials or hosted requests were used.
- Verified the optional library invitation, Next/direct-step navigation, disabled story links with no open book, Escape pause, F1 resume at the same step, the Local Backups screen link, step persistence across app restart, Finish, Skip, replay through **Ctrl+K → Open Tutorial**, and suppression of Ctrl+K dialog stacking. This is a source-build UI check, not installer qualification or a full assistive-technology/theme matrix.

## 2026-12-09 — First-Session Workflow, Accessible Story Web & Windows 1.0.0 Qualification (`PA-001` / `PA-006` / `PA-007`)

- Expanded [workspace-backups.test.mjs](../app/tests/workspace-backups.test.mjs) to **8 tests** (`88` total across `5` suites in `npm test`), adding regression checks for:
  - New Story auto-creating and opening `Chapter 1` (`/book/:id/chapter/:chapterId`) with `openBook` fallback (`Dashboard.tsx`).
  - Sample World (`The Lanterns of Oakhaven`) passing `continental-realm` + Oakhaven `labelOverrides` while preserving generic `continental-realm` defaults (`sampleWorld.ts`, `ParchmentMapTools.tsx`), plus `World History` naming alignment (`WorkspacePage.tsx`, `VerseTimelineView.tsx`).
  - Synchronized keyboard-accessible Story Web directory (`#story-web-toggle-list`, `#story-web-accessible-panel`, `aria-live="polite"`, `ArrowUp`/`ArrowDown`/`Home`/`End`, camera focus, neighbor jump, `Open`, `Add Relationship`, `Edit`, and `Escape` handling in `RelationshipGraphView.tsx`).
- Added and ran `node app/scripts/qualify-windows-beta.mjs` across disposable `userDataA`/`userDataB` directories (`1` book, `60` chapters, `103,680` words, `300` Story Bible records, `3` maps × `150` features, crash recovery, corrupt rollback, `.wyt` cross-profile restore parity, API key scrubbing, and DOCX/Markdown/Print-HTML exports; HTML `printToPDF` stubbed outside Chromium).
- Packaged `app/dist/Write Your Thoughts Setup 1.0.0.exe` (rebuilt including the Maps toolbar custom dropdown fix; `267,568,946` bytes, SHA-256 `4110BF0AEDC80E24287049472979866728BBA62EB4E74F6B442C2545CE2B94C3`, `latest.yml` version `1.0.0`) via `npm run dist:win`, verified absence of `.env`/`.map`/`sherpa-onnx`, and passed a live 2-session CDP E2E smoke test against the prior `app/dist/win-unpacked/Write Your Thoughts.exe` (`0` security/CSP warnings, `0` exceptions). Full details are in [Release Qualification](RELEASE_QUALIFICATION.md).
- From `app/`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (**88 passed, 5 suites, 0 failed/skipped**), and `npm.cmd run build` all passed.

## 2026-12-09 — Local Backups route, first-open writing surface & release-truth pass (PA-008 / PA-009 / PA-013)

- Added [workspace-backups.test.mjs](../app/tests/workspace-backups.test.mjs) to the standard entry point: five tests verify `resolveInitialBookTabs` (first-open Chapter 1 default for books with chapters such as Sample World, saved/cached tab & explicit closed-tab preservation on reopen, empty book handling, and explicit route chapter overrides), dedicated **Local Backups** route separation across `SettingsPage.tsx`, `CloudSyncStatus.tsx`, `Dashboard.tsx`, and `SearchModal.tsx`, and idempotent `#workspace-create-first-chapter` guarding in `EditorView.tsx`.
- Note: These unit & wiring checks do not replace a fresh live Electron walkthrough or clean-profile `.wyt` restore verification.
- Reconciled `README.md`, `docs/FEATURES.md`, `docs/modules/DATA_AND_SYNC.md`, and `docs/CHANGELOG.md` against shipped capabilities (qualifying palette-level WCAG AA contrast checks, separating Local Backups from optional Cloud Sync, and reflecting conditional Kokoro WAV export).

## 2026-12-09 — Document import hardening (PA-005)

- Added [import-safety.test.mjs](../app/tests/import-safety.test.mjs) to the standard entry point: twelve tests exercise valid stored/deflated ZIP entries and DOCX paragraphs, false advertised sizes, actual streamed expansion, shared nested ZIP/DOCX budgets, corrupt CRC/metadata/directories, preflight/actual input limits, file/decompression cancellation, PDF page limits/loading-task destruction, document/section limits, encrypted-entry warnings, cancellation between saves, duplicate titles, partial writes and navigation isolation.
- ZIP/DOCX tests use small synthetic files and real decompression/parser code. XML parsing uses the already installed transitive `@xmldom/xmldom` test adapter. PDF resource/cancellation tests use a controlled PDF.js boundary; they do not verify real PDF layout/extraction quality. Persistence orchestration uses controlled IPC responses, not production data. No dependencies were added.
- Import cancellation preserves completed records. Failed or unconfirmed writes are excluded from automatic retries, including cases with a created ID, because multi-step creation/content updates can leave a partial record. Review the destination before manually re-importing those items.
- Limits bound selected bytes, retained expansion, counts and parser phases; they are not a hard cap on total renderer RAM. Synchronous DOM/text transformations can finish before cancellation is observed. Fresh Electron UI, a broad real-document corpus, novel-scale memory/latency and installer tests remain separate verification work.
- From `app/`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (**80 passed, 4 suites, 0 failed/skipped**) and `npm.cmd run build` all exited **0** before Batch 4 began.

## 2026-12-09 — Privacy and optional voice availability (PA-003 / PA-004)

- Added [voice-capability.test.mjs](../app/tests/voice-capability.test.mjs) to the standard entry point: five tests cover all runtime/model presence combinations through real main handlers, refusal before creating a download job when no runtime exists, preload/browser bridge parity, rendered WAV controls, and rendered Optional Tools download/removal controls.
- The runtime-presence fixtures are empty local package markers; no native library was downloaded or loaded. Server-rendered controls use controlled hook state and do not replace a live Electron walkthrough. Actual model download, neural synthesis, ABI compatibility, audio quality and installer acceptance were not exercised. No provider credentials or hosted requests were used.
- Corrected `types/electron.d.ts` to import the actual preload path, making renderer IPC signatures effective. Typechecking then required explicit workspace entity types/a user-ID guard and the existing LM Studio request's empty headers field.
- From `app/`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` and `npm.cmd run build` all exited **0**. Tests: **68 passed, 3 suites, 0 failed/skipped**. Build retained the existing Browserslist freshness, Harper browser-externalization and mixed static/dynamic import warnings. No dependencies or lockfile changed.

## 2026-12-09 — Save feedback (PA-002 / PA-014)

- Added [save-status.test.mjs](../app/tests/save-status.test.mjs), included by the standard smoke entry point: seven regressions execute the real editor save hook with lifecycle/store/network dependencies mocked, the real map queue with controlled asynchronous writes, and the map toolbar through server rendering.
- Covers local-only/signed-out/browser saves without explicit cloud calls, connected offline versus synced messages, newer editor edits during writes, retained failed drafts and retry, late sync results after edits/account changes, multiple map flush callers, newest-payload retention after failure, and distinct toolbar status/error states.
- From `app/`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` and `npm.cmd run build` all exited **0**. Tests: **63 passed, 2 suites, 0 failed/skipped**. Build completed with existing Browserslist freshness, Harper browser-externalization and mixed static/dynamic import warnings; no dependency changes were made.
- Manual follow-up: paint repeatedly and immediately use **Back to Maps**; on a disposable profile inject a failing write and confirm Retry/close behavior. Dependency-mocked hook checks and server-rendered toolbar checks are not a fresh Electron GUI or installer acceptance test. This batch did not repeat the earlier audit's live walkthrough.

## Verification Guidelines by Area

| Area | Recommended Checks |
| --- | --- |
| Desktop / IPC | Run `npm run build`, exercise `dev` or packaged `--dir`, and verify preload, TypeScript types, and `browserApiMock.ts` parity. |
| Database | Initialize a fresh disposable SQLite DB via `initDatabase`, reopen it, and test `PRAGMA user_version`, `PRAGMA foreign_keys = ON` after save/restore, delete cascades, and `sync_queue` mutations. |
| Sync & Auth | Use disposable accounts/profiles to verify Local Mode, sign-in/reconnect, guest-to-cloud migration, conflict handling, and snapshot recovery. |
| Maps | Paint layers, save/reopen, test undo, stamps, paths, pins, and disk cleanup under `<userData>/map-data/` and `<userData>/map-images/`. |
| Editor & Export | Verify autosave, 2.5s recovery journal, version restore pre-restore snapshot, Harper grammar, and actual DOCX/PDF/EPUB/Markdown/WAV outputs. |

---

## Release Verification Records (`v1.0.0`)

### 2026-12-08 — Draft-to-Map Offline Island Detection, Preview Zoom/Pan & Touch-Up Tools
- **Verified** `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (`56/56`), and `npm.cmd run build` from `app/`.
- Verified `Island Detection` sensitivity (`major`/`standard`/`fine`), compact-island contour fallback, cursor-anchored preview zoom (`100%–800%`) & pan (`drag`, `Space+Drag`, middle/right drag), and interactive preview **Mask Touch-Up** ops (**Shape Fill** connected-dot scanline polygon fill in `+ Land`/`− Erase` modes, **Paint** brush, **Fill** color-bounded flood fill with live hover silhouette preview, adjustable `Tolerance`, `+ Land`/`− Erase` modes, `3×3` seed sampling, ocean-barrier, interior hole-closing, and spill guard, **Erase** brush, `Undo`/`Clear`, `keepMask` retention, and automatic pre-generate retrace) across `mapContourTracer.ts`, `mapDraftAnalyzer.ts`, and `MapDraftImportModal.tsx`.

### 2026-12-07 — Unified Single-Tab Story Wiki (`StoryWikiView`)
- **Verified** `npm.cmd --prefix app run lint`, `npm.cmd --prefix app run typecheck`, `npm.cmd --prefix app test` (`56/56`), and `npm.cmd --prefix app run build`.
- **New behavioral suite (Suite 56 in `app/tests/smoke.test.mjs`):** verified `storyWikiModel.ts` aggregates all 6 Story Bible lore types scoped strictly to the active book, extracts thumbnails (`image_url` + `details.artwork`), tags, facts, HTML-stripped excerpts, and resolved cross-links, filters by category/tag/search and sorts A–Z/Recent, and confirmed single-tab Story Studios Wiki wiring in `Sidebar.tsx`, `EditorView.tsx`, and `workspaceStore.ts`.

### 2026-12-07 — Book Recycle Bin (`books.deleted_at`) & Standardized Delete UX
- **Verified** `npm.cmd --prefix app run lint`, `npm.cmd --prefix app run typecheck`, `npm.cmd --prefix app test` (`55/55`), and `npm.cmd --prefix app run build`.
- **New behavioral suite (Suite 55 in `app/tests/smoke.test.mjs`):** verified `books:delete` soft-deletes into the Recycle Bin while preserving chapters and disk `map-data` files, `books:getDeleted` returns chapter/word counts, `database:upsertCloudRow` refuses to resurrect a locally trashed book, `books:restore` restores the book + children and re-queues cloud sync, `books:permanentDelete` / `books:emptyTrash` cascade-delete rows and remove disk map files, and renderer destructive UX uses inline `Undo` toasts, type-to-confirm permanent delete modals, and zero native `confirm()` calls in Settings.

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
