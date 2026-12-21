# Application architecture

## Electron boundary

[Main](../app/src/main/index.ts) handles the single-instance window, `wyt://` authentication links, database initialization, main IPC and updater. Dev loads Vite and detaches DevTools. The packaged window loads the built HTML. The close handshake lets the renderer flush queued editor writes before closing.

[Preload](../app/src/preload/index.ts) exposes capabilities through `contextBridge`. See [IPC API](API.md) for the contract. Window configuration enables context isolation, `sandbox: true`, disables renderer Node integration, and enables `webSecurity` outside dev. A Content-Security-Policy from [security.ts](../app/src/shared/security.ts) is injected as a meta tag at build time (required for `file://`) and as a response header; it allows `'wasm-unsafe-eval'` and `blob:` workers for sql.js/Harper and loopback `connect-src` for local AI. Window-open and navigation requests are limited to `https:`/`http:`/`mailto:` handed to the OS browser, and the close handshake resets if the renderer crashes. See [Known issues](KNOWN_ISSUES.md).

## Renderer and state

[Renderer main](../app/src/renderer/src/main.tsx) installs the browser mock if needed and mounts hash routing. [App](../app/src/renderer/src/App.tsx) bootstraps account and local workspace, starts cloud scheduling, and reconciles settings. [AppLayout](../app/src/renderer/src/layouts/AppLayout.tsx) hosts global `Ctrl+K` Command Palette triggers, resizable sidebar layout, and window chrome. [WorkspacePage](../app/src/renderer/src/pages/workspace/WorkspacePage.tsx) loads book records and [EditorView](../app/src/renderer/src/pages/workspace/EditorView.tsx) dispatches the active tool or document and manages the unified resizable Right Inspector. Shared controls live in [primitives](../app/src/renderer/src/components/ui/primitives.tsx) and [ResizeHandle](../app/src/renderer/src/components/ui/ResizeHandle.tsx).

| Store | Responsibility |
| --- | --- |
| [workspaceStore](../app/src/renderer/src/stores/workspaceStore.ts) | Active book and chapter, tabs, entity lists, pane state, selection and drafts |
| [userStore](../app/src/renderer/src/stores/userStore.ts) | Current user, local profile, settings and guest-book migration count |
| [cloudSyncStore](../app/src/renderer/src/stores/cloudSyncStore.ts) | Sync queue and backup status |
| [storyBibleStore](../app/src/renderer/src/stores/storyBibleStore.ts) | Book reference data, verse timeline and AI context |
| [themeStore](../app/src/renderer/src/stores/themeStore.ts) | Built-in/custom workspace themes, bookshelf styling and CSS tokens |
| [grammarStore](../app/src/renderer/src/stores/grammarStore.ts) | Offline Harper dialect, ignored rules and custom dictionary |
| [aiPreferencesStore](../app/src/renderer/src/stores/aiPreferencesStore.ts) | Opt-in AI-Free Mode toggle and originality notice acknowledgment |
| [editorPrefsStore](../app/src/renderer/src/stores/editorPrefsStore.ts) | Paragraph indent, page width, smart typography and typewriter scroll |
| [updaterStore](../app/src/renderer/src/stores/updaterStore.ts) | In-app GitHub Releases update state and banner dismissal |
| [toastStore](../app/src/renderer/src/stores/toastStore.ts) | Feedback |

## Data flow

The optional tutorial is hosted in `AppLayout`, using shared modal controls and existing navigation routes. Its static steps live in `shared/tutorial.ts`; `useTutorial` keeps versioned progress in profile-scoped renderer storage. It offers guidance and pauses before opening a screen, without creating records or invoking providers. **F1** opens/resumes it; **Ctrl+K** is suspended while the guide is open to avoid stacking dialogs.

The desktop write path is UI → state or save hook → `window.api` → main IPC → SQLite or filesystem. `initDatabase` initializes local tables and schema-versioned migrations (`PRAGMA user_version = 2`). `dbRun` saves SQLite to disk; `dbTransactionDeferred` coalesces rapid workspace-state writes via `scheduleSaveDb()`. `dbRunQueuedEdit` transacts an entity update, a pending sync entry (skipped in Local-Only Guest Mode), and related writes. Renderer `syncService` separately pushes supported rows, pulls remote updates, and can upload or restore a SQLite snapshot. Painted map brush layers live on disk under `<userData>/map-data/<mapId>.json`; cached UI preferences and AI Chat threads use renderer storage / IndexedDB. See [Database](Database.md) and [Data and sync](modules/DATA_AND_SYNC.md).

## Rendering and domain modules

- [Manuscript and audio](modules/MANUSCRIPT_AND_AUDIO.md) covers Tiptap HTML, autosave, version history, local narration and export.
- [Map editor](modules/MAP_EDITOR.md) covers world-space SVG terrain and coastline masks, tiled Canvas 2D compositing, atlas paths, stamps and local assets.
- [Worldbuilding](modules/WORLDBUILDING.md) covers record forms, relationships, timelines, and reference pages.
- [Workspace themes](modules/WORKSPACE_THEMES.md) covers the theme engine's chapter paper and Bookshelf treatments, appearance controls, and preview.
- [AI and Story Intelligence](modules/AI_AND_STORY_INTELLIGENCE.md) covers provider selection, loopback requests, ComfyUI, analysis and local chat history.

[electron.vite.config.ts](../app/electron.vite.config.ts) builds and minifies (`esbuild`) main, preload and renderer separately and allows the map asset source in dev. [Tailwind](../app/tailwind.config.js) and [PostCSS](../app/postcss.config.js) compile the renderer styles. Theme tokens and layout classes live in [index.css](../app/src/renderer/src/index.css). TypeScript checks the renderer via [tsconfig.json](../app/tsconfig.json) and main/preload/shared via [tsconfig.node.json](../app/tsconfig.node.json) (`noEmit: true`).
