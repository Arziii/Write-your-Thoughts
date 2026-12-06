# Contributing to Write Your Thoughts

Thank you for helping build an open-source, writer-first studio!

## Guiding Principles

- **Local-first & offline-capable:** Core drafting, worldbuilding, offline grammar (`Automattic Harper`), Fantasy Map Studio, Read Aloud, and publishing exports must always work without cloud accounts or AI dependencies.
- **Zero forced AI:** AI features remain strictly opt-in (`AI-Free Mode` is the default). Never introduce silent network prompts or telemetry.
- **Protect user data:** Keep credentials and API keys device-local (`safeStorage`), sanitize rendered/exported HTML, and respect SQLite foreign keys and atomic saves ([docs/Database.md](docs/Database.md)).

## Getting Started

1. Ensure **Node.js `22.12+`** (`npm` included) is installed.
2. Install dependencies inside `app/`:
   ```bash
   cd app
   npm ci
   ```
3. Run the Electron desktop app in development mode (works immediately in **Local Mode** with no `.env` required):
   ```bash
   npm run dev
   ```
   Optional Supabase cloud sync configuration is documented in [app/.env.example](app/.env.example) and [docs/SETUP.md](docs/SETUP.md).

## Pull Request Checklist

Before opening a pull request, run all verification checks inside `app/`:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

If you change database schemas, IPC contracts, or major features, please update the relevant documentation under `docs/` (see [AGENTS.md](AGENTS.md)).
