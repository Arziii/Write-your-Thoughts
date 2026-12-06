# Setup Guide

## Prerequisites

- **Node.js `22.12+`** (required by Electron `45.6.1`) and `npm`
- **Operating System:** Windows 10/11 (x64 packaged builds verified); macOS and Linux development runs are supported via `electron-vite` (macOS/Linux installer packaging is not yet verified on CI)

## Local Development

1. Clone the repository and install dependencies inside `app/`:
   ```bash
   cd app
   npm ci
   ```
   *(On Windows PowerShell, use `npm.cmd` in place of `npm`.)*

2. Launch the desktop app in development mode:
   ```bash
   npm run dev
   ```
   No `.env` file or account is required — select **Continue Offline (Local Mode)** on the welcome screen to start using the studio immediately.

3. Run verification checks and production builds from `app/`:
   ```bash
   npm run lint        # ESLint (--max-warnings 0)
   npm run typecheck   # Renderer (tsconfig.json) + Main/Preload (tsconfig.node.json)
   npm test            # 54-suite offline smoke & regression suite (app/tests/smoke.test.mjs)
   npm run build       # Production Electron bundles in app/out/
   npm run preview     # Preview the built bundles in Electron
   ```

## Packaging

From `app/`:

- **Unpacked Windows dry-run:** `npx electron-builder --win --x64 --dir` (outputs `app/dist/win-unpacked/`)
- **Windows x64 NSIS installer:** `npm run dist:win` (outputs `app/dist/`)

Kokoro offline voice models are downloaded on demand inside **Settings → Optional Tools** rather than bundled into the installer.

## Optional Services

### Supabase Cloud Sync (Optional)

Copy [app/.env.example](../app/.env.example) to ignored `app/.env` and provide your own `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, configuring `wyt://auth/callback` as an auth redirect URL. Never place privileged service-role secrets in `VITE_*` variables. Review [Data and Sync](modules/DATA_AND_SYNC.md), [DB-02](KNOWN_ISSUES.md#db-02-cloud-provisioning-and-coverage), and [Supabase-Setup.md](Supabase-Setup.md) before deploying your own cloud backend.

### Local AI & Image Generation (Opt-In)

AI features are **off by default (AI-Free Mode)**. To opt in, open **Settings → AI & Providers** or **Settings → Optional Tools**:

- **Ollama / LM Studio:** Install from the official website, pull a local model, and test the loopback connection (`127.0.0.1` / `localhost`).
- **ComfyUI (AI Chat images):** Install a local ComfyUI runtime and checkpoint, then configure **AI Chat → Image setup**.
- **Kokoro Offline Voices (Not Bundled in Default MIT Build):** The default MIT distribution uses native OS System Voices and omits `sherpa-onnx-node` (whose prebuilt binaries link GPL-3.0 `espeak-ng`). For personal local builds, you may install `sherpa-onnx-node` separately and download the voice pack via **Settings → Optional Tools** or `npm run setup:kokoro` in `app/`.

See [AI and Story Intelligence](modules/AI_AND_STORY_INTELLIGENCE.md) and [Manuscript and Audio](modules/MANUSCRIPT_AND_AUDIO.md) for details.

## Troubleshooting

- **Missing `window.api` methods:** Indicates a browser preview session or stale preload build. Restart `npm run dev` after editing `app/src/preload/` or `app/src/main/ipc/`. See [IPC API](API.md).
- **Database location & recovery:** The SQLite database (`write-your-thoughts.db`) and 5-day rotating backups live under Electron's `userData` directory (see [Database](Database.md)). Always test restores with a disposable `--user-data-dir`.
- **Cloud sync errors:** Check the **Cloud Sync** status popover in the title bar for the exact last error, verify your session, and confirm your Supabase tables match [Data and Sync](modules/DATA_AND_SYNC.md).
