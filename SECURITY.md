# Security Policy

## Supported Versions

Security fixes apply to the active `main` branch and the latest release builds.

## Reporting a Vulnerability

Please **do not open a public GitHub issue** for security vulnerabilities, credential leaks, or Electron IPC sandbox escapes.

Instead, report vulnerabilities privately through GitHub's **Security Advisories ("Report a vulnerability")** feature on this repository, including reproduction steps and potential impact.

## Security Architecture Notes

- **Document archive limits:** Renderer ZIP/DOCX imports share streamed expansion and entry-count budgets across the selection and validate directory bounds, output sizes and CRCs. Reading can be canceled; failed/unconfirmed record writes require destination review before retry. These limits do not constitute a total renderer-memory guarantee. See [import limits](docs/modules/MANUSCRIPT_AND_AUDIO.md#limits-cancellation-and-partial-outcomes).

- **Optional provider requests:** Device-local credentials describe storage and exclusion from Write Your Thoughts sync/portable backups. Hosted AI requests send the configured key to the chosen provider for authentication, along with the inputs selected by that workflow (text, story context or images). OS keychain encryption is used where available; local runtimes and their downloads have separate network behavior.

- **Electron isolation:** Built on Electron `45.6.1` with `sandbox: true`, `contextIsolation: true`, `webSecurity: true` in packaged builds, a build-time `<meta>` + response-header Content Security Policy (`script-src 'self' 'wasm-unsafe-eval'`), and restricted `shell.openExternal` / `will-navigate` guards (`https:`, `http:`, `mailto:` only).
- **Local-first data & encrypted secrets:** Manuscripts and worldbuilding databases remain local (`sql.js` SQLite with atomic writes). Provider API keys (`ai_api_key` and nested `ai_settings` credentials) are encrypted at rest via Electron `safeStorage` (`enc:v1:` where supported by the OS keychain), and exported SQLite buffers (`.wyt` archives and optional cloud backups) scrub secrets under `PRAGMA secure_delete = ON` followed by `VACUUM` so residual credential bytes are not retained in free SQLite pages.
- **Hardened exports & IPC:** Rich HTML is sanitized through an allowlist sanitizer before rendering previews or exporting; hidden PDF rendering windows disable JavaScript and block outbound network requests; remote book covers require public `https:` URLs; entity SQL updates enforce strict column allowlists; `.wyt` ZIP imports enforce decompression bounds; and local AI / ComfyUI requests are restricted to loopback hosts (`localhost` / `127.0.0.1`).
