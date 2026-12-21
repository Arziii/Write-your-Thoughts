<div align="center">

<img src="docs/assets/branding/logo.png" alt="Write Your Thoughts Logo" width="88" height="88" />

# Write Your Thoughts

**A local-first, open-source desktop studio for novelists and worldbuilders.**  
Draft manuscripts, organize story bibles, paint interactive fantasy maps, and export documents offline, with **zero forced AI**. Optional AI, cloud sync, and neural audio have separate setup requirements.

[![Version](https://img.shields.io/badge/Version-1.1.3-2E5E3E?style=flat-square)](app/package.json)
[![Platform: Windows Only (x64)](https://img.shields.io/badge/Platform-Windows%20Only%20%28x64%29-0078D6?style=flat-square&logo=windows&logoColor=white)](#platform-support--windows-installer-notice)
[![License: MIT](https://img.shields.io/badge/License-MIT-3B6E8C?style=flat-square)](LICENSE)
[![Electron 45](https://img.shields.io/badge/Electron-45.6-47848F?style=flat-square&logo=electron&logoColor=white)](app/package.json)
[![Local-First SQLite](https://img.shields.io/badge/Storage-Local--First%20SQLite-2E7D32?style=flat-square&logo=sqlite&logoColor=white)](docs/Database.md)
[![Offline Grammar](https://img.shields.io/badge/Grammar-Harper%20WASM%20Offline-8C6239?style=flat-square)](https://writewithharper.com/)
[![AI-Free by Default](https://img.shields.io/badge/AI-Opt--In%20Only-6A5ACD?style=flat-square)](docs/modules/AI_AND_STORY_INTELLIGENCE.md)

[Overview](#overview) · [Features](#visual-feature-showcase) · [Themes](#themes-and-customization-gallery) · [Architecture](#how-it-works) · [Tech Stack](#technology-stack) · [Getting Started](#getting-started) · [Roadmap](#roadmap) · [Contributing](#contributing)

<br />

<img src="docs/assets/branding/hero-banner.webp" alt="Write Your Thoughts — Manuscript Studio, 3D Bookshelf Library, and Fantasy Map Studio" width="100%" />

</div>

---

## Overview

**Write Your Thoughts** is a self-contained desktop writing environment built for long-form fiction authors, series planners, and tabletop/fantasy worldbuilders who want deep creative tooling without subscriptions, cloud lock-in, or intrusive AI prompts.

Instead of scattering your chapters in a word processor, your lore in a wiki, your timelines in spreadsheets, and your maps in separate image editors, Write Your Thoughts keeps your story together in one desktop workspace on your own machine.

### Core Product Principles

| Principle | How Write Your Thoughts Delivers It |
| --- | --- |
| **Local-First & Offline-Capable** | Launch immediately in **Local Mode** with no account, `.env` file, or internet connection. Chapters, lore, maps, grammar checking, fonts, and document exports run locally. Neural playback/WAV export require optional Kokoro setup; cloud features require a connection. |
| **AI-Free Mode by Default** | Every AI panel, chat assistant, and provider call is **disabled out of the box**. Writers who want AI can explicitly opt in with local models (Ollama, LM Studio, ComfyUI) or their own cloud API key. |
| **Locally Stored Credentials** | Provider API keys are stored on this device, using OS keychain encryption where available, and excluded from Write Your Thoughts cloud sync and portable backups. Hosted requests send the key and selected text/context to the chosen provider. |
| **Writer-Owned Data** | Stored in an inspectable local SQLite database (`sql.js`) with atomic disk writes, 5-day rotating backups, soft-delete Recycle Bin recovery, portable `.wyt` archives, and standard DOCX/PDF/EPUB/Markdown exports. |

---

## Main Application Preview

### 3D Bookshelf Library Dashboard

Organize novels, novellas, and series across customizable shelves with tactile hardcover finishes, drag-and-drop shelf sorting, daily writing streaks, word-count goals, and one-click project import.

<p align="center">
  <img src="docs/assets/screenshots/dashboard.webp" alt="Write Your Thoughts 3D Bookshelf Dashboard displaying five hardcover novels, daily word goal, and writing streak" width="100%" />
</p>

### Distraction-Free Manuscript Studio

Open any book to a tabbed editorial studio combining your chapter tree, Story Studios, Story Bible, rich Tiptap manuscript page, offline grammar bar, Focus Mode, and live word-count telemetry.

<p align="center">
  <img src="docs/assets/screenshots/workspace.webp" alt="Write Your Thoughts Manuscript Studio workspace in Ancient Chronicle Light theme showing Chapter 1 prose, Story Studios sidebar, and editor toolbar" width="100%" />
</p>

---

## Visual Feature Showcase

### 1. Manuscript Studio & Offline Lore-Aware Grammar

<table>
  <tr>
    <td width="58%" valign="top">
      <img src="docs/assets/themes/ancient-chronicle-dark.webp" alt="Manuscript Studio in Ancient Chronicle Dark mode showing offline Automattic Harper grammar highlights with Story Bible proper nouns whitelisted" width="100%" />
    </td>
    <td width="42%" valign="top">
      <h4>Built for Long-Form Drafting</h4>
      <p>A responsive Tiptap rich-text canvas paired with a horizontal mouse-wheel tab strip so you can keep chapters, lore entries, maps, and timelines open side-by-side.</p>
      <ul>
        <li><strong>Offline Harper WASM Grammar:</strong> Deterministic, zero-AI grammar and spelling checks powered by <a href="https://writewithharper.com/">Automattic Harper</a> that automatically whitelist your book's Characters, Locations, Organizations, World Rules, Codex, and Wiki names.</li>
        <li><strong>Version History &amp; Crash Recovery:</strong> Automatic pre-restore snapshots before rolling back versions, plus local draft journaling (2.5s debounce / 5s max-wait) with an explicit Restore/Discard banner on reopen.</li>
        <li><strong>Deep Focus Tools:</strong> Focus Mode (<code>Ctrl+Shift+F</code>), Typewriter Scrolling, Smart Typography, Find &amp; Replace (<code>Ctrl+H</code>), inline margin comments, and offline OS System Voice Read Aloud.</li>
      </ul>
    </td>
  </tr>
</table>

---

### 2. Unified Story Wiki & Structured Story Bible

<table>
  <tr>
    <td width="42%" valign="top">
      <h4>Every Lore Entry in One Searchable Hub</h4>
      <p>Keep your world consistent without clicking through dozens of scattered tabs. The <strong>Story Wiki</strong> aggregates every Character, Location, Organization, World Rule, Codex artifact, and custom Wiki Article in one unified studio.</p>
      <ul>
        <li><strong>Instant Filtering &amp; Tagging:</strong> Filter across all lore categories, search summaries and tags, and open or edit entries inline in a clean Wikipedia-style layout.</li>
        <li><strong>Cross-Linked Records:</strong> Connect lore pages to chapters, characters, locations, and artifacts using structured record links and <code>@mentions</code>.</li>
        <li><strong>Dedicated Story Bible Forms:</strong> Detailed structured sheets for characters, places, factions, magic/world rules, and glossary artifacts right in the left sidebar.</li>
      </ul>
    </td>
    <td width="58%" valign="top">
      <img src="docs/assets/features/story-wiki.webp" alt="Unified Story Wiki showing searchable lore cards across Wiki Articles, Codex, World Rules, Organizations, Locations, and Characters" width="100%" />
    </td>
  </tr>
</table>

---

### 3. Fantasy Map Studio

Craft interactive world and regional atlases directly inside your book workspace — no external cartography software required. Start from **6 built-in visual starter presets**, convert any sketch or image into editable layers, or paint continents biome-by-biome from scratch.

<p align="center">
  <img src="docs/assets/features/map-studio/world-layers.webp" alt="Fantasy Map Studio full-screen workspace showing a multi-biome world map, 98 terrain layers inspector, and live cartographic scale bar" width="100%" />
</p>

<table>
  <tr>
    <td width="58%" valign="top">
      <img src="docs/assets/features/map-studio/draft-to-map.webp" alt="Draft to Editable Map modal showing Built-in Offline Analyzer with 36 detected landmasses, 32 biome regions, tolerance slider, and Island Detection controls" width="100%" />
    </td>
    <td width="42%" valign="top">
      <h4>Draft Image to Editable Map</h4>
      <p>Turn a rough hand-drawn sketch or reference map into separate vector &amp; biome layers right inside the studio — <strong>100% offline</strong> with the Built-in Analyzer (or optional Vision AI when enabled).</p>
      <ul>
        <li><strong>Precision Detection:</strong> Tune <strong>Island Detection</strong> (<code>Major</code>, <code>Standard</code>, <code>Small Islands</code>) and <strong>Coastline Roughness</strong> before generating native editable layers.</li>
        <li><strong>Interactive Preview Touch-Up:</strong> Zoom to 800% on cursor, pan, and refine masks with <strong>Shape Fill</strong> polygons, <strong>Paint</strong>, tolerance-controlled <strong>Fill</strong>, <strong>Erase</strong>, and <code>Ctrl+Z</code> undo/redo.</li>
      </ul>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/features/map-studio/land-brush.webp" alt="Fantasy Map Studio Land Brush tool showing Sculpt land and Paint biome modes, 8 painterly biomes, and Smart Terrain Blending" width="100%" />
      <br />
      <sub><strong>Land &amp; Biome Painting:</strong> Switch between <em>Sculpt land</em> / <em>Carve water</em> and clipped <em>Paint biome</em> across 8 procedural biomes with Smart Terrain Blending.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/features/map-studio/water-brush.webp" alt="Fantasy Map Studio Water Brush tool showing Deep Blue Water, Turquoise Water, and Default ocean carve-only mode" width="100%" />
      <br />
      <sub><strong>Water &amp; Coastline Sculpting:</strong> Carve bays, inland lakes, and coastlines using <em>Deep Blue Water</em>, <em>Turquoise Water</em>, or <em>Default ocean</em> carving.</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/features/map-studio/mountain-stamps.webp" alt="Mountain stamp library showing monochrome inked peaks and painted mountain ranges with scale, opacity, blend, and rotation sliders" width="100%" />
      <br />
      <sub><strong>Mountain Ranges:</strong> Classic inked peaks and shaded alpine ridges with live scale (<code>5%–400%</code>), opacity, biome blending, flip, and rotation.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/features/map-studio/forest-stamps.webp" alt="Forest stamp library showing Single stamp and Scatter brush modes with oak groves, pine groves, and woodland clusters" width="100%" />
      <br />
      <sub><strong>Woodlands &amp; Scatter Brush:</strong> Drop individual oaks and pine groves or sweep natural woodland clusters in <em>Scatter brush</em> mode.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/features/map-studio/settlement-stamps.webp" alt="Settlement stamp library showing castles, walled towns, painted villages, and single or scatter placement controls" width="100%" />
      <br />
      <sub><strong>Cities, Keeps &amp; Villages:</strong> Place walled towns, coastal castles, and hamlets that snap directly to terrain-aware roads and Story Bible pins.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/features/map-studio/world-stamps.webp" alt="World Stamps catalog showing 120 hand-painted stamps searchable across Maritime, Monsters, Mythical, Landmarks, Ruins, Buildings, Outposts, Infrastructure, Terrain, Weather, and Decorations" width="100%" />
      <br />
      <sub><strong>120-Stamp World Library:</strong> Search 120 hand-painted stamps across 12 categories — ships, monsters, ruins, lighthouses, docks, compass roses, and more.</sub>
    </td>
  </tr>
</table>

- **Full Cartographic Toolset:** Smooth spline rivers with carved estuaries, terrain-aware roads, political borders, rectangular marquee selection, cartographic **Scale Ruler** calibration (`km` / `mi` / `leagues`), and **Location Pins** linked straight to your Story Bible entries.
- **High-Res Export & Local Durability:** Zoom-adaptive LOD rendering, full layer search & visibility management, crisp `3840 × 1920` composite PNG export, and atomic disk persistence under `<userData>/map-data/`.

---

### 4. Story Web — Interactive Relationship Graph

<table>
  <tr>
    <td width="58%" valign="top">
      <img src="docs/assets/features/story-web-relationships.webp" alt="Story Web force-directed graph connecting Characters, Chapters, Locations, Organizations, World Rules, Codex, Wiki, and Notes" width="100%" />
    </td>
    <td width="42%" valign="top">
      <h4>See How Your Entire World Connects</h4>
      <p>Visualize the hidden web of alliances, rivalries, locations, chapters, and lore references in a live force-directed Canvas graph.</p>
      <ul>
        <li><strong>Whole-Story Graph &amp; Character View:</strong> Switch between the full Story Web (all entity types color-coded) and focused Character relationship views.</li>
        <li><strong>Interactive Navigation:</strong> Search nodes, drag to rearrange, zoom/fit/settle the physics simulation, and add typed relationship links directly on the canvas.</li>
        <li><strong>Spot Plot Gaps Early:</strong> Instantly identify isolated characters, underused locations, or tangled faction arcs before drafting Act III.</li>
      </ul>
    </td>
  </tr>
</table>

---

### 5. Illustrated World History Timeline

<table>
  <tr>
    <td width="42%" valign="top">
      <h4>Chart Eras, Ages &amp; Branching Lore</h4>
      <p>Map centuries of backstory on an interactive <strong>Date Card Timeline</strong> board with illustrated vignettes, color-coded era ribbons, and labeled causal connections.</p>
      <ul>
        <li><strong>Board &amp; List Modes:</strong> Arrange branching historical eras spatially on a pan-and-zoom canvas or review them chronologically in a compact list.</li>
        <li><strong>Auto-Arrange &amp; Connectors:</strong> Draw labeled arcs between cause-and-effect events and auto-arrange cards cleanly as your lore grows.</li>
        <li><strong>Story Bible Integration:</strong> Attach characters, locations, and factions directly to historical milestones.</li>
      </ul>
    </td>
    <td width="58%" valign="top">
      <img src="docs/assets/features/world-history-timeline.webp" alt="World History Date Card Timeline showing illustrated era cards connected by labeled causal arcs" width="100%" />
    </td>
  </tr>
</table>

---

### 6. Story Calendar & Plotting Notes

<table>
  <tr>
    <td width="58%" valign="top">
      <img src="docs/assets/features/calendar-plotting.webp" alt="Story Calendar view displaying Day 1 anchor, multi-day story events, and sidebar chronological beat feed" width="100%" />
    </td>
    <td width="42%" valign="top">
      <h4>Track Every Day of Your Plot</h4>
      <p>Keep travel times, deadlines, and parallel story threads accurate down to the exact day.</p>
      <ul>
        <li><strong>Day 1 Story Anchor:</strong> Set your story's starting date and automatically number subsequent calendar days (<code>Day 1</code>, <code>Day 2</code>, <code>Day 3</code>…) across the grid.</li>
        <li><strong>Multi-Day Spans &amp; Beat Feed:</strong> Plot single-day scenes or multi-day journeys with a chronological summary feed right inside the Calendar sidebar.</li>
      </ul>
    </td>
  </tr>
</table>

---

### 7. Writing-First Notes with Inline Tags & Linked Records

<table>
  <tr>
    <td width="42%" valign="top">
      <h4>Zero-Friction Scratchpad for Story Beats</h4>
      <p>Jot down outline beats, dialogue fragments, or research snippets in a calm, distraction-free <strong>Note Editor</strong> that opens straight to a borderless serif title and full-height writing page.</p>
      <ul>
        <li><strong>Inline Tag &amp; Link Strip:</strong> Add <code>#tags</code> and link chapters, characters, or locations in a compact metadata strip without leaving the page.</li>
        <li><strong>Rich Formatting &amp; Autosave:</strong> Full Tiptap formatting, live word counts, and automatic local persistence alongside your Story Bible.</li>
      </ul>
    </td>
    <td width="58%" valign="top">
      <img src="docs/assets/features/writing-first-notes.webp" alt="Writing-First Note Editor showing borderless serif title, inline #tags, linked chapter and lore pills, and clean prose canvas" width="100%" />
    </td>
  </tr>
</table>

---

### 8. Publishing-Grade Export Studio & Multi-Format Import

Export directly from your draft to print-ready interiors, eBook packages, agent submissions, or audio without leaving the app — and preview exact pagination live before exporting.

<p align="center">
  <img src="docs/assets/features/publishing-export.webp" alt="Publishing Studio Export modal showing Print Book KDP PDF preset, 6x9 trim size, Garamond typography, mirrored gutters, and live page preview" width="100%" />
</p>

| Direction | Supported Formats & Capabilities |
| --- | --- |
| **Export** | **DOCX** (native OOXML with Shunn standard manuscript preset & outline headings), **PDF** (19 print/ISO/custom trim sizes including KDP `6" × 9"`, mirrored binding gutters, headers/footers & live page-by-page preview), **EPUB 3** (reflowable eBook with cover & TOC), **Clean Markdown**, and optional **WAV Audiobook** narration when the Kokoro runtime and voice pack are installed |
| **Import** | Migrate existing projects from **Campfire Writing**, `.docx`, `.pdf`, `.html`, `.rtf`, `.md`, `.txt`, and `.zip` archives |

---

### 9. Safe Soft-Delete Recycle Bin & Backup Protection

<table>
  <tr>
    <td width="58%" valign="top">
      <img src="docs/assets/features/recycle-bin.webp" alt="Settings Recycle Bin showing a soft-deleted book with one-click Restore and protected Delete Forever actions" width="100%" />
    </td>
    <td width="42%" valign="top">
      <h4>Engineered Against Accidental Data Loss</h4>
      <p>Deleting a book never immediately destroys your work.</p>
      <ul>
        <li><strong>Undo &amp; Recycle Bin:</strong> Soft-deleted books trigger an inline <strong>Undo</strong> toast and remain safely recoverable in <strong>Settings → Recycle Bin</strong> with all chapters, maps, timelines, and Story Bible records intact.</li>
        <li><strong>Type-to-Confirm Permanent Erasure:</strong> Irreversible actions (Delete Forever / Empty Recycle Bin) require explicit typed confirmation.</li>
        <li><strong>Automated &amp; Portable Backups:</strong> 5-day rotating SQLite backups plus a dedicated <strong>Settings → Local Backups</strong> route (also accessible from the Dashboard <strong>Backups</strong> button and Local-Only status popover) for atomic <code>.wyt</code> full-workspace archives (SQLite + maps + custom themes, excluding API keys).</li>
      </ul>
    </td>
  </tr>
</table>

---

> **About Optional AI & Story Intelligence (Off by Default)**  
> Write Your Thoughts ships in **AI-Free Mode** — AI tools and provider requests are off until you opt in under **Settings → AI & Models**. You can configure local runtimes (**Ollama**, **LM Studio**, **ComfyUI**) or a hosted provider for the **AI Assistant**, **Continuity Engine**, **Story Intelligence**, and **AI Chat**. Local model downloads need internet access; hosted requests send selected text/context and authentication credentials to your chosen provider. Credentials are stored locally and excluded from Write Your Thoughts sync and portable backups, with OS keychain encryption where available.

---

## Themes and Customization Gallery

Write Your Thoughts ships with **9 crafted offline themes** in both **Light and Dark modes (`18` total presets)**, with theme palettes checked against **WCAG AA (`≥ 4.5:1`) contrast ratios**. Every theme bundles its own locally stored typography (`@fontsource/*`), paper texture, engraved chapter ornaments, and color tokens — plus a **Custom Theme Editor** with JSON import/export and an independent **Map Studio Chrome Theme** selector.

<p align="center">
  <img src="docs/assets/screenshots/settings.webp" alt="Settings Appearance Theme Gallery displaying built-in offline theme cards, live swatches, and Customize buttons" width="100%" />
</p>

### Side-by-Side Theme Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/themes/ancient-chronicle-light.webp" alt="Ancient Chronicle Light theme — warm parchment paper, sepia ink, and brass vine corner ornaments" width="100%" />
      <br />
      <strong>Ancient Chronicle · Light</strong><br />
      <sub>Warm parchment, sepia ink, and brass vine engravings</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/themes/ancient-chronicle-dark.webp" alt="Ancient Chronicle Dark theme — deep espresso leather, candlelit ivory type, and antique brass accents" width="100%" />
      <br />
      <strong>Ancient Chronicle · Dark</strong><br />
      <sub>Candlelit espresso parchment with warm brass filigree</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/themes/dark-academia-dark.webp" alt="Dark Academia Dark theme — oak-paneled study aesthetic with woven bookcloth and quill divider" width="100%" />
      <br />
      <strong>Dark Academia · Dark</strong><br />
      <sub>Oak-paneled study, woven bookcloth, and engraved quill motifs</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/themes/midnight-kingdom-dark.webp" alt="Midnight Kingdom Dark theme — moonlit sapphire slate with royal gothic filigree" width="100%" />
      <br />
      <strong>Midnight Kingdom · Dark</strong><br />
      <sub>Moonlit sapphire slate and royal gothic filigree</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/themes/elven-sanctuary-light.webp" alt="Elven Sanctuary Light theme — misty woodland ivory with botanical emerald accents and willow tendrils" width="100%" />
      <br />
      <strong>Elven Sanctuary · Light</strong><br />
      <sub>Misty woodland ivory, botanical emerald, and willow tendrils</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/themes/minimal-writer-light.webp" alt="Minimal Writer Light theme — crisp high-contrast white paper with distraction-free neutral typography" width="100%" />
      <br />
      <strong>Minimal Writer · Light</strong><br />
      <sub>Pure editorial clarity with zero ornament distractions</sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>View all 9 built-in themes (18 Light &amp; Dark presets) and customization options</strong></summary>

- **All 9 Built-In Themes (Light + Dark):** `Current Default`, `Ancient Chronicle`, `Dark Academia`, `Midnight Kingdom`, `Elven Sanctuary`, `Celestial Archive`, `Crimson Empire`, `Oceanic Kingdom`, and `Minimal Writer`.
- **Bundled Offline Typography:** Cinzel, Cormorant Garamond, Crimson Pro, DM Sans, Inter, JetBrains Mono, Lora, and Playfair Display — zero external font CDN calls.
- **Per-Studio Personalization:** Custom paper background & typography overrides, independent **Map Studio Chrome Theme** (keeps your painted map terrain/ocean colors untouched), 3D Bookshelf frame styles (`Global Theme`, `Warm Oak`, `Dark Walnut`, `Studio Minimal`, `Slate & Glass`), Spines vs. Covers bookshelf view, and full JSON theme import/export.

</details>

---

## How It Works

Write Your Thoughts enforces strict Electron process isolation (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, and active Content Security Policy) between the React UI and local filesystem/database operations.

```mermaid
flowchart LR
    subgraph Renderer["Renderer Process (Sandboxed React 18 + Zustand)"]
        UI["Manuscript · Wiki · Maps<br/>Story Web · Timeline · Calendar"]
        Harper["Automattic Harper WASM<br/>(Offline Lore-Aware Grammar)"]
        Sync["Optional Sync Service<br/>(Experimental BYO Supabase)"]
        UI <--> Harper
    end

    Preload["Preload Bridge<br/>contextBridge (window.api)"]

    subgraph Main["Electron Main Process"]
        IPC["IPC Handlers<br/>(Allowlisted SQL & Sanitized Export)"]
        SQLite[("Local SQLite DB<br/>sql.js + 5-Day Backups")]
        Assets["Local Disk Assets<br/>map-data/ · map-images/ · themes/"]
        Keychain["OS Keychain<br/>Electron safeStorage (enc:v1)"]
        Export["Publishing Engine<br/>DOCX · PDF · EPUB · .wyt"]
    end

    UI <--> Preload
    Preload <--> IPC
    IPC <--> SQLite
    IPC <--> Assets
    IPC <--> Keychain
    IPC --> Export
    Sync -. "Opt-In Cloud Sync" .-> Cloud[("User-Hosted<br/>Supabase")]
    UI -. "Opt-In AI Only" .-> LocalAI["Local Ollama / LM Studio<br/>or User Cloud API"]
```

### Data Storage & Privacy Boundaries

| Storage Layer | Location | Included in `.wyt` Backup? | Notes |
| --- | --- | :---: | --- |
| **Core Manuscript & Story Bible** | `<userData>/database/write-your-thoughts.db` | Yes | Atomic writes, `PRAGMA foreign_keys = ON`, 5-day rotating backups |
| **Painted Maps & Artwork** | `<userData>/map-data/` & `<userData>/map-images/` | Yes | Per-map atomic JSON & local raster imports |
| **Custom Themes** | `<userData>/themes/` | Yes | Portable JSON theme definitions |
| **Optional API Credentials** | Encrypted inside local settings (`enc:v1:`) | **No (Scrubbed)** | OS keychain via `safeStorage`; stripped + `VACUUM`-compacted before export |
| **Optional AI Chat History** | Renderer IndexedDB | No | Remains strictly local to your device |

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Desktop Shell** | [Electron 45.6](https://www.electronjs.org/), [electron-vite 3.1](https://electron-vite.org/), [electron-builder 26](https://www.electron.build/) |
| **Frontend & State** | [React 18](https://react.dev/), [TypeScript 5.3](https://www.typescriptlang.org/), [Vite 5](https://vitejs.dev/), [Zustand 4.5](https://zustand-demo.pmnd.rs/), [Tailwind CSS 3.4](https://tailwindcss.com/), [Lucide React](https://lucide.dev/), [`@hello-pangea/dnd`](https://github.com/hello-pangea/dnd) |
| **Manuscript & Grammar** | [Tiptap 2.1](https://tiptap.dev/) (ProseMirror), [Automattic Harper 3.2](https://writewithharper.com/) (Apache-2.0 WASM) |
| **Local Persistence** | [`sql.js` 1.12](https://sql.js.org/) (SQLite WASM), Electron `safeStorage`, local atomic JSON/file stores |
| **Export & Import** | [`docx`](https://docx.js.org/), Electron headless PDF renderer, [`epub-gen-memory`](https://github.com/cpiber/epub-gen-memory), [`pdfjs-dist`](https://mozilla.github.io/pdf.js/), `turndown`, `htmlparser2` |
| **Offline Fonts** | `@fontsource` (Cinzel, Cormorant Garamond, Crimson Pro, DM Sans, Inter, JetBrains Mono, Lora, Playfair Display) |
| **Optional Cloud** | [`@supabase/supabase-js`](https://supabase.com/docs/reference/javascript) (strictly opt-in, bring-your-own project) |

---

## Getting Started

### Platform Support & Windows Installer Notice

> [!IMPORTANT]
> **Windows Only (Open Beta):** Prebuilt installers are currently available for **Windows 10 / 11 (x64) only**. Native macOS and Linux release installers are not yet packaged and are planned for a later release.

> [!WARNING]
> **Windows SmartScreen Notice (Unsigned Beta Build):** Because Write Your Thoughts is an independent open-source beta without a paid Windows code-signing certificate yet, **Microsoft Defender SmartScreen** will display a *"Windows protected your PC"* / *"Unknown publisher"* warning when running the `.exe` installer.
>
> - To verify the download integrity before running, compare the installer's SHA-256 hash against the GitHub Release notes or [Release Qualification](docs/RELEASE_QUALIFICATION.md).
> - If you trust the verified download, click **More info** → **Run anyway** to install, or build and launch directly from source below.

### System requirements and map performance

The Windows installer targets **Windows 10 / 11 (x64)**. CPU/RAM/GPU minimums have not yet been benchmark-certified; these are suggested starting points:

| Workload | Suggested hardware |
| --- | --- |
| Writing, lore and small projects/maps | Recent 64-bit CPU, **8 GB RAM**; SSD preferred |
| Regular painted-map editing | Modern four-core CPU with good single-core performance, **16 GB RAM**, SSD |

**Complex maps can be demanding**, especially with overlapping terrain blending, relief, long paths or high-resolution imports. A dedicated GPU is not an app requirement, and a faster GPU alone will not eliminate CPU-heavy map work. Try Sample World on your laptop first; no configuration is promised to run every map smoothly.

See [detailed requirements, lower-powered laptop tips and current limits](docs/SYSTEM_REQUIREMENTS.md).

### Source build prerequisites

- **Node.js `22.12+`** (required by Electron 45) and **npm**
- Git

### Installation & Local Development

```bash
# 1. Clone the repository
git clone https://github.com/Arziii/Write-your-Thoughts.git
cd Write-your-Thoughts/app

# 2. Install dependencies
npm ci

# 3. Launch Write Your Thoughts in development mode
npm run dev
```

> **Zero-config Local Mode:** No `.env` file, API key, or account is required. On the welcome screen, click **Continue Offline (Local Mode)** — or click **Explore Sample World** from the dashboard to test-drive *The Lanterns of Oakhaven* immediately.
>
> *Windows PowerShell note:* You can run `npm.cmd` in place of `npm` if PowerShell execution policy restricts `npm.ps1`.

### Verification & Packaging Commands

Run from `app/`:

```bash
npm run lint        # ESLint (--max-warnings 0)
npm run typecheck   # TypeScript verification (renderer + main/preload/shared)
npm test            # Offline smoke and regression checks
npm run build       # Production Electron + Vite bundles (app/out/)
npm run dist:win    # Windows x64 NSIS installer (app/dist/)
```

### Optional Configuration

<details>
<summary><strong>Opt-In Local AI (Ollama / LM Studio / ComfyUI)</strong></summary>

1. Keep **AI-Free Mode** enabled if you never want AI features.
2. To opt in, open **Settings → AI & Models** and enable AI features.
3. Open **Settings → Optional Tools** to check local status for **Ollama** (`127.0.0.1:11434`), **LM Studio** (`127.0.0.1:1234`), or **ComfyUI** (`127.0.0.1:8188`).
4. Full provider setup instructions live in [docs/modules/AI_AND_STORY_INTELLIGENCE.md](docs/modules/AI_AND_STORY_INTELLIGENCE.md).

</details>

<details>
<summary><strong>Optional Bring-Your-Own Supabase Cloud Sync (Experimental)</strong></summary>

Cloud sync is completely optional and currently **experimental**. To connect your own Supabase instance:

1. Copy `app/.env.example` to `app/.env` and add your `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Review [docs/SETUP.md](docs/SETUP.md), [docs/modules/DATA_AND_SYNC.md](docs/modules/DATA_AND_SYNC.md), and [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) before provisioning tables, buckets, and Row-Level Security (RLS) policies in a test project.

</details>

---

## Project Directory Structure

```text
Write-your-Thoughts/
├── app/
│   ├── src/
│   │   ├── main/                # Electron main process, SQLite (init.ts), IPC handlers, exporters
│   │   ├── preload/             # Sandboxed contextBridge IPC contract (window.api)
│   │   ├── shared/              # CSP policy, allowlist HTML sanitizer, shared domain types
│   │   └── renderer/src/
│   │       ├── components/      # Manuscript editor, Story Wiki, Map Studio, Export modal, Shelf UI
│   │       ├── pages/           # Dashboard, Workspace, Settings, AI Chat
│   │       ├── services/        # Theme engine, Harper grammar, Sample World, Sync service
│   │       └── stores/          # Zustand stores (workspace, user, storyBible, cloudSync, toast)
│   ├── scripts/                 # Build helpers & automated README screenshot capture
│   ├── tests/                   # Offline Node smoke and regression checks
│   └── build/                   # Application icons & packaging resources
├── assets/maps/                 # Bundled CC0 fantasy map stamps & provenance licenses
├── docs/
│   ├── assets/                  # Optimized README screenshots, theme gallery & branding assets
│   ├── modules/                 # Deep-dive technical guides for every subsystem
│   ├── Architecture.md          # Process boundaries, IPC & state flow
│   ├── Database.md              # SQLite schema, migrations, backups & encryption
│   ├── SETUP.md                 # Environment, optional tools & packaging guide
│   ├── TESTING.md               # Verification matrix & test history
│   ├── KNOWN_ISSUES.md          # Transparent limitations & recently resolved items
│   └── screenshot-guide.md      # How to reproduce and update README screenshots
├── CONTRIBUTING.md
├── SECURITY.md
├── THIRD_PARTY_NOTICES.md
└── LICENSE                      # MIT License
```

---

## Documentation Hub

| Document | Description |
| --- | --- |
| [Setup Guide](docs/SETUP.md) | Prerequisites, optional Supabase & local AI setup, packaging, and troubleshooting |
| [Architecture](docs/Architecture.md) | Electron security boundary, IPC contract, Zustand stores, and data flow |
| [Feature Inventory](docs/FEATURES.md) | Complete breakdown of implemented capabilities |
| [Database](docs/Database.md) & [Data and Sync](docs/modules/DATA_AND_SYNC.md) | SQLite schema, migrations, `safeStorage` encryption, `.wyt` backups, and sync boundaries |
| [Module Guides](docs/modules/) | Deep dives on [Manuscript & Audio](docs/modules/MANUSCRIPT_AND_AUDIO.md), [Worldbuilding](docs/modules/WORLDBUILDING.md), [Map Editor](docs/modules/MAP_EDITOR.md), [Themes](docs/modules/WORKSPACE_THEMES.md), and [AI](docs/modules/AI_AND_STORY_INTELLIGENCE.md) |
| [Screenshot Guide](docs/screenshot-guide.md) | Reproducible Electron CDP script and guidelines for updating visual docs |
| [Changelog](docs/CHANGELOG.md) · [Testing](docs/TESTING.md) · [Known Issues](docs/KNOWN_ISSUES.md) | Release notes, test records, and open limitations |

---

## Roadmap

### Shipped in `v1.0.0`
- Local-first SQLite workspace with 5-day rotating backups, Recycle Bin soft-delete recovery, and atomic `.wyt` workspace archives
- Manuscript Studio with Tiptap, offline Automattic Harper lore-aware grammar, version history, Focus Mode, and crash-recovery journaling
- Unified Story Wiki, structured Story Bible, Force-Directed Story Web, Illustrated Date Card Timeline, Story Calendar, and Writing-First Notes
- Fantasy Map Studio with 6 starter presets, terrain/biome/river/road/border painting, CC0 stamps, and Location Pin linking
- 18 offline theme presets (9 Light/Dark themes with WCAG AA `≥ 4.5:1` palette contrast checks), bundled `@fontsource` fonts, 3D Bookshelf, and custom theme editor
- Publishing Studio document exports (DOCX, PDF with 19 trim sizes & live preview, EPUB 3, Markdown) and multi-format imports; WAV export requires optional Kokoro runtime and voice files

### Experimental / Opt-In
- Bring-your-own Supabase cloud sync (`app/.env`) — currently requires self-managed schema & RLS verification
- Local JavaScript plugins (`<userData>/plugins/`, 256 KiB cap, experimental)
- Opt-in local & cloud AI providers (AI-Free Mode remains the default)

### Planned
- Signed Windows, macOS, and Linux release installers built on automated CI release runners
- End-to-end verified cloud sync migration scripts and hardened RLS deployment templates
- Isolated sandboxed plugin runtime and documented plugin API
- Optional cloud collaboration workflows (intentionally deferred until sync & permissions are production-hardened)

---

## Contributing

Contributions — bug fixes, theme presets, accessibility improvements, map stamps, tests, and documentation updates — are warmly welcomed!

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).
2. Fork the repository and create a focused branch.
3. Run the full verification suite inside `app/` before opening a pull request:
   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```
4. If your PR changes UI layouts or adds a major visual feature, see [docs/screenshot-guide.md](docs/screenshot-guide.md) to refresh the documentation screenshots cleanly.

To report a security vulnerability privately, please follow [SECURITY.md](SECURITY.md).

---

## License

Write Your Thoughts is open-source software released under the **[MIT License](LICENSE)** (Copyright © 2026 Arziii).

- Third-party runtime dependencies and bundled SIL OFL fonts are documented in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Map artwork and CC0 cartography stamp provenance are documented in [assets/maps/LICENSES.md](assets/maps/LICENSES.md).
- The default MIT build excludes the optional Kokoro runtime. Installed OS System Voices support offline read aloud; neural playback and WAV export require a personal build with the runtime plus voice files. The app blocks voice-pack downloads when the runtime is missing. See [Setup](docs/SETUP.md).

---

## Acknowledgments

Built with gratitude on top of outstanding open-source projects:

- **[Automattic Harper](https://writewithharper.com/)** for bringing fast, private, offline WASM grammar checking to writers
- **[Tiptap](https://tiptap.dev/) & ProseMirror** for an extensible, reliable rich-text editing foundation
- **[Electron](https://www.electronjs.org/), [React](https://react.dev/), [Zustand](https://zustand-demo.pmnd.rs/), [Tailwind CSS](https://tailwindcss.com/), and [sql.js](https://sql.js.org/)** for making local-first desktop apps joyful to build
- **[Fontsource](https://fontsource.org/) & [Lucide](https://lucide.dev/)** for crisp offline typography and iconography
- **CC0 Cartography & Open Asset Creators** credited in [assets/maps/LICENSES.md](assets/maps/LICENSES.md)
