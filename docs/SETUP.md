# Setup Guide

## Prerequisites

- **Node.js `22.12+`** (required by Electron `45.6.1`) and `npm`
- **Operating System:** Prebuilt open-beta installers are currently available for **Windows 10/11 (x64) only**. macOS and Linux source development runs via `electron-vite`, while macOS/Linux release installers are not yet packaged or verified on CI.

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
   npm test            # Offline smoke and regression checks (app/tests/smoke.test.mjs)
   npm run build       # Production Electron bundles in app/out/
   npm run preview     # Preview the built bundles in Electron
   ```

## Packaging

From `app/`:

- **Unpacked Windows dry-run:** `npx electron-builder --win --x64 --dir` (outputs `app/dist/win-unpacked/`)
- **Windows x64 NSIS installer:** `npm run dist:win` (outputs `app/dist/`)

> **Windows SmartScreen (Unsigned Installer):** Prebuilt `1.0.0` Windows installers are not yet signed with a paid code-signing certificate, so Windows Defender SmartScreen will prompt *"Windows protected your PC"* / *"Unknown publisher"* on launch. Verify the installer's SHA-256 checksum in [Release Qualification](RELEASE_QUALIFICATION.md) before selecting **More info → Run anyway**, or run directly from source.

The default MIT build uses installed System Voices for offline read aloud and excludes the optional Kokoro runtime. WAV export requires that runtime plus voice files; a voice-pack download alone cannot enable it. **Settings → Optional Tools** checks runtime and model presence separately and blocks downloads when the runtime is missing.

## Optional Services

### Supabase Cloud Sync (Optional)

Copy [app/.env.example](../app/.env.example) to ignored `app/.env` and provide your own `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, configuring `wyt://auth/callback` as an auth redirect URL. Never place privileged service-role secrets in `VITE_*` variables. Review [Data and Sync](modules/DATA_AND_SYNC.md), [DB-02](KNOWN_ISSUES.md#db-02-cloud-provisioning-and-coverage), and [Supabase-Setup.md](Supabase-Setup.md) before deploying your own cloud backend.

### Local AI & Image Generation (Opt-In)

AI features are **off by default (AI-Free Mode)**. To opt in, open **Settings → AI & Providers** or **Settings → Optional Tools**:

- **Ollama / LM Studio:** Install from the official website, pull a local model, and test the loopback connection (`127.0.0.1` / `localhost`).
- **ComfyUI (AI Chat images):** Install a local ComfyUI runtime and checkpoint, then configure **AI Chat → Image setup**.
- **Kokoro Offline Voices (Personal Source Builds):** The default MIT distribution omits `sherpa-onnx-node` (whose prebuilt binaries link GPL-3.0 `espeak-ng`). For a personal local build, install a compatible optional runtime separately, restart the app, then use **Settings → Optional Tools → Check Status** before downloading the voice pack. `npm run setup:kokoro` downloads model files only; it does not install the runtime. Preview a voice before WAV export. No optional native dependency is installed or bundled automatically; redistribution of a modified build requires reviewing its dependency licenses.

Provider API keys are stored locally and excluded from Write Your Thoughts cloud sync and portable archives. Hosted AI sends the selected inputs and key to the configured provider to authenticate the request. OS keychain encryption is used where available; see [Known issues](KNOWN_ISSUES.md#sec-01-os-keychain-fallback-and-cloud-rls) for the Linux fallback. Third-party local runtimes may have their own download/network behavior.

See [AI and Story Intelligence](modules/AI_AND_STORY_INTELLIGENCE.md) and [Manuscript and Audio](modules/MANUSCRIPT_AND_AUDIO.md) for details.

## Troubleshooting

- **Missing `window.api` methods:** Indicates a browser preview session or stale preload build. Restart `npm run dev` after editing `app/src/preload/` or `app/src/main/ipc/`. See [IPC API](API.md).
- **Database location & recovery:** The SQLite database (`write-your-thoughts.db`) and 5-day rotating backups live under Electron's `userData` directory (see [Database](Database.md)). Always test restores with a disposable `--user-data-dir`.
- **Cloud sync errors:** Check the **Cloud Sync** status popover in the title bar for the exact last error, verify your session, and confirm your Supabase tables match [Data and Sync](modules/DATA_AND_SYNC.md).
