# Workspace themes

## Bookshelf interaction

New bookshelves default to **Spines** display. Missing or invalid display preferences also fall back to Spines; an existing saved **Covers** or **Spines** choice is preserved. Switch views from the bookshelf menu. The existing per-user local preference key and format are unchanged.

In Spines and Covers views, hovering or focusing a book with the keyboard tips its top toward the viewer and reveals its pages. The bottom edge stays on the shelf, and the leaning book casts a shadow. Every shelf row shows its preview below the plank with an arrow pointing to the book, keeping the 3D tilt animation unobstructed on upper and lower shelves alike. The preview offers **Open**, cover upload, and shelf customization. Dragging a book or using the system's reduced-motion setting suppresses the tilt.

## Built-in signature styles

Open **Settings → Appearance** and select any of the 9 built-in themes (18 Light & Dark presets total). Seven atmospheric themes carry distinct illustrated scrollwork/filigree, 4-corner viewport frames, outer window & chrome accents, subtle textures, and themed Bookshelf rims across the entire app (**Dashboard**, **Chapter Desk**, **Worldbuilding/Character/Location/Reference worksheets**, **Settings**, **Chat Studio**, and **Modals**), while two stay cleanly unornamented:

- **Ancient Chronicle**: Warm parchment patina, engraved brass scrollwork & vine corners, and dark leather Bookshelf rim (`chronicle`).
- **Dark Academia**: Woven linen bookcloth finish, Georgian quill bookplate divider & stepped laurel corners, and mahogany-brass Bookshelf rim (`academia`).
- **Midnight Kingdom**: Moonlit slate finish, waxing crescent-moon & Gothic lancet arch filigree, and obsidian-sapphire trim (`midnight`).
- **Elven Sanctuary**: Sylvan ivory & botanical finish, sweeping Art-Nouveau willow tendrils & woodland blossoms, and forest-gold trim (`elven`).
- **Celestial Archive**: Astral starfield shimmer, concentric astrolabe & constellation engravings, and indigo-starlight trim (`celestial`).
- **Crimson Empire**: Veined imperial ivory/velvet finish, heraldic shield crest & Baroque scroll volutes, and burgundy-gilt trim (`crimson`).
- **Oceanic Kingdom**: Sea-chart wave patina, maritime compass-rose & curling ocean waves, and abyssal teal-brass trim (`oceanic`).
- **Current Default** & **Minimal Writer**: Intentionally clean and zero-ornament app-wide.

Open **Customize Theme** to adjust the look:

- **Texture Opacity** controls the procedural grain/pattern across the app stage backdrop, sidebar/titlebar chrome, chapter page, and Bookshelf rim finish. Set it to zero for plain surfaces.
- **Frame Ornament** (`Illustrated Ornaments (App & Chapter)`, **Inset Hairline**, **Corner Filigree**, **Imperial Double-Rule**, or **None**) controls both the app-wide viewport/window/card/modal framing and chapter page ornaments. **Focus Mode** and **Fantasy Map Studio** automatically hide decorative frames and ornaments.
- **Ornament Artwork** lets you mix and match any of the 7 signature illustration sets (`chronicle`, `academia`, `midnight`, `elven`, `celestial`, `crimson`, `oceanic`) onto any custom theme.
- **Paired Bookshelf** selects the underlying shelf style when the Dashboard bookshelf is set to **Global Theme** (configurable directly from the Dashboard shelf finish menu, while manuscript font matching is controlled directly from the editor's `Aa` typography picker via **Match Workspace Theme**).

The gallery cards preview each theme's chrome strip, paper finish, mini frame corners, and signature title flourish. **Customize Theme** previews both the flourish and matching corners. All drawings stay strictly in app chrome outside ProseMirror content, manuscript exports, and [Fantasy Map Studio](MAP_EDITOR.md) artwork (`[data-map-artwork-isolated="true"]`).

## Implementation

[Theme types](../../app/src/shared/themes/types.ts), [built-in themes](../../app/src/shared/themes/builtInThemes.ts) (`THEME_ORNAMENT_MOTIF_OPTIONS`, `resolveThemeOrnamentMotif`), and [theme validation](../../app/src/shared/themes/validation.ts) define palettes, typography, texture strength, `chapter-ornament` frame style, and optional `components.ornamentMotif`. [Procedural textures](../../app/src/shared/themes/textures.ts) generate all 7 background/paper SVG patterns locally. The [theme engine](../../app/src/renderer/src/services/themeEngine.ts) sets `data-ornament-motif` and `data-workspace-theme-family` on `:root` and derives subtle paper textures for all textured atmospheric presets.

[Chronicle & theme ornament loader](../../app/src/renderer/src/styles/chronicleOrnaments.ts) imports all 7 SVG pairs ([chronicle-flourish.svg](../../app/src/renderer/src/styles/chronicle-flourish.svg), [chronicle-corner.svg](../../app/src/renderer/src/styles/chronicle-corner.svg), plus [ornaments/](../../app/src/renderer/src/styles/ornaments/)) using Vite `?raw` queries at startup in [main.tsx](../../app/src/renderer/src/main.tsx) and binds encoded SVG data URIs (`--theme-ornament-<motif>-flourish` and `--theme-ornament-<motif>-corner`) on `:root`. [ThemeFrameOverlay](../../app/src/renderer/src/components/ui/ThemeFrameOverlay.tsx) (`ThemeFrameOverlay`, `ThemeMiniFlourish`) and [global styles](../../app/src/renderer/src/index.css) wire app-wide 4-corner viewport/card/modal frames (`.theme-app-shell`, `.theme-frame-overlay`, `.theme-stage`, `.theme-titlebar`, `.theme-sidebar`, `.theme-mini-flourish`) across [AppLayout.tsx](../../app/src/renderer/src/layouts/AppLayout.tsx), [TitleBar.tsx](../../app/src/renderer/src/components/ui/TitleBar.tsx), [Sidebar.tsx](../../app/src/renderer/src/components/layout/Sidebar.tsx), [Modal.tsx](../../app/src/renderer/src/components/ui/Modal.tsx), [Dashboard.tsx](../../app/src/renderer/src/pages/workspace/Dashboard.tsx), [RichEditor.tsx](../../app/src/renderer/src/components/editor/RichEditor.tsx), [EditorView.tsx](../../app/src/renderer/src/pages/workspace/EditorView.tsx), [CharacterManager.tsx](../../app/src/renderer/src/components/world/CharacterManager.tsx), [LocationManager.tsx](../../app/src/renderer/src/components/world/LocationManager.tsx), [ReferencePageEditor.tsx](../../app/src/renderer/src/components/world/ReferencePageEditor.tsx), [SettingsPage.tsx](../../app/src/renderer/src/pages/settings/SettingsPage.tsx), and [ChatStudioPage.tsx](../../app/src/renderer/src/pages/workspace/ChatStudioPage.tsx), keeping right scrollbars, window buttons, modal close buttons, ProseMirror prose, and Map Studio cleanly unobstructed. [Dashboard styles](../../app/src/renderer/src/pages/workspace/Dashboard.css) render each atmospheric family's rim overlay on `.bookshelf-frame::before`. All artwork is bundled locally. See [Database](../Database.md) for custom theme and asset storage.
