# Feature Inventory

**Implemented** indicates an integrated, tested code path. **Partial** indicates limited coverage or an incomplete workflow. Verification records live in [Testing](TESTING.md).

| Area | Status | Capabilities and Scope |
| --- | --- | --- |
| Local-First & Accounts | Implemented | First-class offline **Local Mode** (no account required), optional Supabase sign-in/verification/reset, cached offline access, and one-click guest-to-cloud book migration. [Data and Sync](modules/DATA_AND_SYNC.md) |
| Manuscript Studio | Implemented | Books (create, edit metadata, delete), chapters, desktop tabs, Tiptap rich-text formatting, Find & Replace, Smart Typography, Focus Mode, Typewriter Scrolling, inline comments, 2.5s crash-recovery journaling, and version history with automatic pre-restore snapshots. [Manuscript and Audio](modules/MANUSCRIPT_AND_AUDIO.md) |
| Offline Grammar | Implemented | **Automattic Harper** (`harper.js` Apache-2.0 WASM) runs 100% offline with zero AI and automatically whitelists Story Bible lore names. |
| Worldbuilding & Timelines | Implemented | Characters, portraits, locations, organizations, world rules, codex, wiki, notes, interactive **Story Web** relationship graph with node portraits, **Calendar** timeline, and illustrated **Date Card Timeline** for world history. [Worldbuilding](modules/WORLDBUILDING.md) |
| Fantasy Map Studio | Implemented | Multi-map book atlas, 6 starter map presets, local image import, pins, terrain brushes, smart blending, CC0 stamps, forest scatter, labels, terrain-aware roads, rivers, bridges, borders, and atomic disk persistence (`<userData>/map-data/`). [Map Editor](modules/MAP_EDITOR.md) |
| Themes & Bookshelf | Implemented | 3D leaning Dashboard Bookshelf (Spines & Covers views) and 9 built-in themes in Light & Dark variants (`18` WCAG AA-verified offline presets), bundled fonts, engraved ornaments, and custom theme import/export. [Workspace Themes](modules/WORKSPACE_THEMES.md) |
| Publishing Export & Import | Implemented | Export to native OOXML **DOCX** (Shunn & outline styles), hardened **PDF** (19 trim/ISO/custom page sizes + per-page preview), **EPUB 3**, **Markdown**, and **WAV** audiobooks. Import from Campfire Writing, `.docx`, `.pdf`, `.html`, `.rtf`, `.md`, `.txt`, and `.zip`. |
| Read Aloud & Opt-In AI | Implemented (Opt-In) | **AI-Free Mode** by default. System voices or on-demand offline Kokoro TTS. Optional local (Ollama, LM Studio, ComfyUI) or cloud AI writing tools, Story Intelligence, and local AI Chat. [AI and Story Intelligence](modules/AI_AND_STORY_INTELLIGENCE.md) |
| CI & Security | Implemented | Electron `45.6.1` (`sandbox: true`, `webSecurity: true`, active CSP), OS keychain `safeStorage` API key encryption, HTML sanitization, SQL column allowlists, 50-suite offline test suite, ESLint, and GitHub Actions CI (`ubuntu-latest` + `windows-latest`). |
| Cloud Sync & Backup | Partial | Optional Supabase row sync covers selected entities, settings, and workspace state; SQLite cloud snapshots exclude local map canvases, images, and AI Chat IndexedDB. Deployed Supabase schemas and RLS policies must be provisioned and audited per instance. |
| Collaboration | Partial | Book publishing, shared book lookup, and chapter locks exist; full invitation management and real-time multi-user co-editing are not yet end-to-end verified. |
| Plugins | Partial | Path-confined local list/save/delete IPC exists (`<userData>/plugins`, 256 KiB cap); a full plugin runtime and isolation API is not yet implemented. |
