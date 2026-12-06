# Contributor & Agent Instructions

Shared guidelines for developers and AI coding assistants (Codex, Google Antigravity, etc.) working in this repository.

## Before each task

1. Read this file, [README](README.md), [Architecture](docs/Architecture.md), and [Known issues](docs/KNOWN_ISSUES.md).
2. Run `git status --short` and preserve any pre-existing edits in the working tree.
3. Review the relevant module guide below and inspect the actual source code before editing.

| Area | Read when relevant |
| --- | --- |
| Database, auth, storage, sync | [Database](docs/Database.md) and [Data and sync](docs/modules/DATA_AND_SYNC.md) |
| Maps, rendering, assets, brushes | [Map editor](docs/modules/MAP_EDITOR.md) |
| Chapters, tabs, save, export, read aloud | [Manuscript and audio](docs/modules/MANUSCRIPT_AND_AUDIO.md) |
| Characters, locations, reference pages, timelines | [Worldbuilding](docs/modules/WORLDBUILDING.md) |
| Themes and bookshelf | [Workspace themes](docs/modules/WORKSPACE_THEMES.md) |
| Providers, assistant panels, chat, local models | [AI and Story Intelligence](docs/modules/AI_AND_STORY_INTELLIGENCE.md) |
| Commands and verification | [Setup](docs/SETUP.md) and [Testing](docs/TESTING.md) |

## During development

- Work within the requested scope. Follow existing TypeScript, React, Zustand, Tiptap, IPC, and persistence conventions.
- Respect core product principles: **local-first & offline-capable**, **AI-Free Mode by default**, and **device-only API credentials**.
- Record significant architectural choices in [Decisions](docs/DECISIONS.md) and newly confirmed limitations in [Known issues](docs/KNOWN_ISSUES.md).
- For data work, trace writes, reads, migrations, ownership, and cloud sync/recovery. For IPC changes, update registration, preload, renderer-facing types, and `browserApiMock.ts` together. Never commit credentials or production user data.

## Before completing a task

- Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` from `app/`.
- Update [Changelog](docs/CHANGELOG.md), [Testing](docs/TESTING.md), and any impacted module docs. Keep [README](README.md) brief, factual, and user-focused.
- For persistence changes, verify `app/src/main/database/init.ts`, affected IPC handlers, and `app/src/renderer/src/services/syncService.ts`, and update [Database](docs/Database.md) and [Data and sync](docs/modules/DATA_AND_SYNC.md) in the same commit.
