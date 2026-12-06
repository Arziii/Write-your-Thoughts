# Third-Party Notices

Write Your Thoughts is released under the [MIT License](LICENSE). This repository and packaged desktop distributions also include third-party open-source software, fonts, and public-domain artwork subject to their respective licenses.

## Runtime Platform & Packaged Binaries

- **Electron & Chromium:** Packaged desktop builds distribute the Electron runtime (MIT) and Chromium (BSD-style and other permissive open-source licenses). The complete Chromium/Electron third-party notice bundle is included alongside packaged executables as `LICENSES.chromium.html` and `LICENSE`.
- **Optional Local Speech Engine (Not Bundled):** The default MIT distribution uses native OS System Voices and does **not** bundle `sherpa-onnx-node` or `espeak-ng` binaries (which carry upstream GPL-3.0 obligations).
- **Map Artwork & Branding:** Map stamps, path textures, water textures, app branding, and SVG ornaments are documented in [assets/maps/LICENSES.md](assets/maps/LICENSES.md).

## Bundled Fonts (SIL Open Font License 1.1)

The following fonts are bundled offline via `@fontsource/*` under the **SIL Open Font License 1.1 (OFL-1.1)**. Redistribution must preserve their copyright notices, license text, and applicable Reserved Font Names (RFNs):

| Package | Version | License | Copyright / Reserved Font Name Notice |
| --- | --- | --- | --- |
| `@fontsource/cinzel` | `5.3.0` | OFL-1.1 | Copyright 2020 The Cinzel Project Authors (https://github.com/NDISCOVER/Cinzel) This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is copied below, and is also available with a FAQ at: |
| `@fontsource/cormorant-garamond` | `5.3.0` | OFL-1.1 | Copyright 2015 The Cormorant Project Authors (github.com/CatharsisFonts/Cormorant) CormorantGaramond-Italic[wght].ttf: Copyright 2015 The Cormorant Project Authors (github.com/CatharsisFonts/Cormorant) This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is copied below, and is also available with a FAQ at: |
| `@fontsource/crimson-pro` | `5.3.0` | OFL-1.1 | Copyright 2018 The Crimson Pro Project Authors (https://github.com/Fonthausen/CrimsonPro) CrimsonPro-Italic[wght].ttf: Copyright 2018 The Crimson Pro Project Authors (https://github.com/Fonthausen/CrimsonPro) This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is copied below, and is also available with a FAQ at: |
| `@fontsource/dm-sans` | `5.3.0` | OFL-1.1 | Copyright 2014 The DM Sans Project Authors (https://github.com/googlefonts/dm-fonts) DMSans-Italic[opsz,wght].ttf: Copyright 2014 The DM Sans Project Authors (https://github.com/googlefonts/dm-fonts) This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is copied below, and is also available with a FAQ at: |
| `@fontsource/inter` | `5.3.0` | OFL-1.1 | Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter) Inter-Italic[opsz,wght].ttf: Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter) This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is copied below, and is also available with a FAQ at: |
| `@fontsource/jetbrains-mono` | `5.3.0` | OFL-1.1 | Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono) JetBrainsMono-Italic[wght].ttf: Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono) This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is copied below, and is also available with a FAQ at: |
| `@fontsource/lora` | `5.3.0` | OFL-1.1 | Copyright 2011 The Lora Project Authors (https://github.com/cyrealtype/Lora-Cyrillic), with Reserved Font Name "Lora". Lora-Italic[wght].ttf: Copyright 2011 The Lora Project Authors (https://github.com/cyrealtype/Lora-Cyrillic), with Reserved Font Name "Lora". This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is copied below, and is also available with a FAQ at: |
| `@fontsource/playfair-display` | `5.3.0` | OFL-1.1 | Copyright 2017 The Playfair Display Project Authors (https://github.com/clauseggers/Playfair-Display), with Reserved Font Name "Playfair Display". PlayfairDisplay-Italic[wght].ttf: Copyright 2017 The Playfair Display Project Authors (https://github.com/clauseggers/Playfair-Display), with Reserved Font Name "Playfair Display". This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is copied below, and is also available with a FAQ at: |

## Runtime Dependency License Summary

Generated from `app/package-lock.json` (200 unique non-dev runtime packages; zero GPL-only/AGPL packages in the default MIT build — for dual-licensed `jszip` (`MIT OR GPL-3.0-or-later`), this distribution elects **MIT**):

| License | Package Instances |
| --- | --- |
| `MIT` | 163 |
| `BSD-2-Clause` | 11 |
| `OFL-1.1` | 8 |
| `ISC` | 7 |
| `Apache-2.0` | 6 |
| `Python-2.0` | 1 |
| `(MIT OR GPL-3.0-or-later)` | 1 |
| `(MIT AND Zlib)` | 1 |
| `BlueOak-1.0.0` | 1 |
| `0BSD` | 1 |

## Complete Runtime Dependency Inventory

| Package | Version | License | Copyright Notice |
| --- | --- | --- | --- |
| `@babel/runtime` | `7.29.7` | `MIT` | Copyright (c) 2014-present Sebastian McKenzie and other contributors / The above copyright notice and this permission no |
| `@fontsource/cinzel` | `5.3.0` | `OFL-1.1` | Copyright 2020 The Cinzel Project Authors (https://github.com/NDISCOVER/Cinzel) / "Font Software" refers to the set of f |
| `@fontsource/cormorant-garamond` | `5.3.0` | `OFL-1.1` | Copyright 2015 The Cormorant Project Authors (github.com/CatharsisFonts/Cormorant) CormorantGaramond-Italic[wght].ttf: C |
| `@fontsource/crimson-pro` | `5.3.0` | `OFL-1.1` | Copyright 2018 The Crimson Pro Project Authors (https://github.com/Fonthausen/CrimsonPro) CrimsonPro-Italic[wght].ttf: C |
| `@fontsource/dm-sans` | `5.3.0` | `OFL-1.1` | Copyright 2014 The DM Sans Project Authors (https://github.com/googlefonts/dm-fonts) DMSans-Italic[opsz,wght].ttf: Copyr |
| `@fontsource/inter` | `5.3.0` | `OFL-1.1` | Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter) Inter-Italic[opsz,wght].ttf: Copyright 2016 The |
| `@fontsource/jetbrains-mono` | `5.3.0` | `OFL-1.1` | Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono) JetBrainsMono-Italic[wght |
| `@fontsource/lora` | `5.3.0` | `OFL-1.1` | Copyright 2011 The Lora Project Authors (https://github.com/cyrealtype/Lora-Cyrillic), with Reserved Font Name "Lora". L |
| `@fontsource/playfair-display` | `5.3.0` | `OFL-1.1` | Copyright 2017 The Playfair Display Project Authors (https://github.com/clauseggers/Playfair-Display), with Reserved Fon |
| `@hello-pangea/dnd` | `18.0.1` | `Apache-2.0` | Copyright 2021 Gabriel Santerre / Copyright 2019 Atlassian Pty Ltd |
| `@mixmark-io/domino` | `2.2.0` | `BSD-2-Clause` | Copyright (c) 2011 The Mozilla Foundation. / Redistributions of source code must retain the above copyright |
| `@napi-rs/canvas` | `0.1.100` | `MIT` | Copyright (c) 2020 lynweklm@gmail.com / The above copyright notice and this permission notice shall be included in all |
| `@napi-rs/canvas-android-arm64` | `0.1.100` | `MIT` | — |
| `@napi-rs/canvas-darwin-arm64` | `0.1.100` | `MIT` | — |
| `@napi-rs/canvas-darwin-x64` | `0.1.100` | `MIT` | — |
| `@napi-rs/canvas-linux-arm-gnueabihf` | `0.1.100` | `MIT` | — |
| `@napi-rs/canvas-linux-arm64-gnu` | `0.1.100` | `MIT` | — |
| `@napi-rs/canvas-linux-arm64-musl` | `0.1.100` | `MIT` | — |
| `@napi-rs/canvas-linux-riscv64-gnu` | `0.1.100` | `MIT` | — |
| `@napi-rs/canvas-linux-x64-gnu` | `0.1.100` | `MIT` | — |
| `@napi-rs/canvas-linux-x64-musl` | `0.1.100` | `MIT` | — |
| `@napi-rs/canvas-win32-arm64-msvc` | `0.1.100` | `MIT` | — |
| `@napi-rs/canvas-win32-x64-msvc` | `0.1.100` | `MIT` | — |
| `@popperjs/core` | `2.11.8` | `MIT` | Copyright (c) 2019 Federico Zivolo / The above copyright notice and this permission notice shall be included in all |
| `@remirror/core-constants` | `3.0.0` | `MIT` | Copyright (c) 2019-2022, Remirror Contributors / The above copyright notice and this permission notice shall be included |
| `@remix-run/router` | `1.23.3` | `MIT` | Copyright (c) React Training LLC 2015-2019 / Copyright (c) Remix Software Inc. 2020-2021 |
| `@sereneinserenade/tiptap-search-and-replace` | `0.1.1` | `MIT` | Copyright (c) 2023 Jeet Mandaliya (Github Username: sereneinserenade) / The above copyright notice and this permission n |
| `@sindresorhus/is` | `4.6.0` | `MIT` | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com) / The above copyright notice and this pe |
| `@supabase/auth-js` | `2.108.2` | `MIT` | Copyright (c) 2020 Supabase / The above copyright notice and this permission notice shall be included in all |
| `@supabase/functions-js` | `2.108.2` | `MIT` | Copyright (c) 2020 Supabase / The above copyright notice and this permission notice shall be included in all |
| `@supabase/phoenix` | `0.4.4` | `MIT` | Copyright (c) 2014 Chris McCord / The above copyright notice and this permission notice shall be |
| `@supabase/postgrest-js` | `2.108.2` | `MIT` | Copyright (c) 2020 Supabase / The above copyright notice and this permission notice shall be included in all |
| `@supabase/realtime-js` | `2.108.2` | `MIT` | Copyright (c) 2020 Supabase / The above copyright notice and this permission notice shall be included in all |
| `@supabase/storage-js` | `2.108.2` | `MIT` | Copyright (c) 2020 Supabase / The above copyright notice and this permission notice shall be included in all |
| `@supabase/supabase-js` | `2.108.2` | `MIT` | Copyright (c) 2020 Supabase / The above copyright notice and this permission notice shall be included in all |
| `@tiptap/core` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-blockquote` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-bold` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-bubble-menu` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-bullet-list` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-character-count` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-code` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-code-block` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-color` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-document` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-dropcursor` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-floating-menu` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-gapcursor` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-hard-break` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-heading` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-highlight` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-history` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-horizontal-rule` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-image` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-italic` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-link` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-list-item` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-ordered-list` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-paragraph` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-placeholder` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-strike` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-text` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-text-align` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-text-style` | `2.27.2` | `MIT` | — |
| `@tiptap/extension-underline` | `2.27.2` | `MIT` | — |
| `@tiptap/pm` | `2.27.2` | `MIT` | — |
| `@tiptap/react` | `2.27.2` | `MIT` | — |
| `@tiptap/starter-kit` | `2.27.2` | `MIT` | — |
| `@types/linkify-it` | `5.0.0` | `MIT` | Copyright (c) Microsoft Corporation. / The above copyright notice and this permission notice shall be included in all |
| `@types/markdown-it` | `14.1.2` | `MIT` | Copyright (c) Microsoft Corporation. / The above copyright notice and this permission notice shall be included in all |
| `@types/mdurl` | `2.0.0` | `MIT` | Copyright (c) Microsoft Corporation. / The above copyright notice and this permission notice shall be included in all |
| `@types/node` | `26.6.11` | `MIT` | Copyright (c) Microsoft Corporation. / The above copyright notice and this permission notice shall be included in all |
| `@types/prop-types` | `15.7.15` | `MIT` | Copyright (c) Microsoft Corporation. / The above copyright notice and this permission notice shall be included in all |
| `@types/react` | `18.3.31` | `MIT` | Copyright (c) Microsoft Corporation. / The above copyright notice and this permission notice shall be included in all |
| `@types/use-sync-external-store` | `0.0.6` | `MIT` | Copyright (c) Microsoft Corporation. / The above copyright notice and this permission notice shall be included in all |
| `abort-controller` | `3.0.0` | `MIT` | Copyright (c) 2017 Toru Nagashima / The above copyright notice and this permission notice shall be included in all |
| `argparse` | `2.0.1` | `Python-2.0` | provided, however, that PSF's License Agreement and PSF's notice of copyright, / i.e., "Copyright (c) 2001, 2002, 2003,  |
| `async` | `3.2.6` | `MIT` | Copyright (c) 2010-2018 Caolan McMahon / The above copyright notice and this permission notice shall be included in |
| `balanced-match` | `1.0.2` | `MIT` | Copyright (c) 2013 Julian Gruber &lt;julian@juliangruber.com&gt; / The above copyright notice and this permission notice |
| `boolbase` | `1.0.0` | `ISC` | — |
| `brace-expansion` | `2.1.1` | `MIT` | Copyright (c) 2013 Julian Gruber <julian@juliangruber.com> / The above copyright notice and this permission notice shall |
| `builder-util-runtime` | `9.7.0` | `MIT` | Copyright (c) 2015 Loopline Systems / The above copyright notice and this permission notice shall be included in all |
| `callsites` | `3.1.0` | `MIT` | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com) / The above copyright notice and this permission |
| `clsx` | `2.1.1` | `MIT` | Copyright (c) Luke Edwards <luke.edwards05@gmail.com> (lukeed.com) / The above copyright notice and this permission noti |
| `core-util-is` | `1.0.2` | `MIT` | Copyright Node.js contributors. All rights reserved. / The above copyright notice and this permission notice shall be in |
| `crelt` | `1.0.6` | `MIT` | Copyright (C) 2020 by Marijn Haverbeke <marijn@haverbeke.berlin> / The above copyright notice and this permission notice |
| `css-box-model` | `1.2.1` | `MIT` | Copyright (c) 2018 Alex Reardon / The above copyright notice and this permission notice shall be included in all |
| `css-select` | `4.3.0` | `BSD-2-Clause` | Copyright (c) Felix Böhm / Redistributions of source code must retain the above copyright notice, this list of condition |
| `css-what` | `6.2.2` | `BSD-2-Clause` | Copyright (c) Felix Böhm / Redistributions of source code must retain the above copyright notice, this list of condition |
| `csstype` | `3.2.3` | `MIT` | Copyright (c) 2017-2018 Fredrik Nicol / The above copyright notice and this permission notice shall be included in all |
| `date-fns` | `3.6.0` | `MIT` | Copyright (c) 2021 Sasha Koss and Lesha Koss https://kossnocorp.mit-license.org / The above copyright notice and this pe |
| `debug` | `4.4.3` | `MIT` | Copyright (c) 2014-2017 TJ Holowaychuk <tj@vision-media.ca> / Copyright (c) 2018-2021 Josh Junon |
| `diacritics` | `1.3.0` | `MIT` | Copyright (c) 2014 Andrew Kelley / The above copyright notice and this permission notice shall be |
| `docx` | `9.16.2` | `MIT` | Copyright (c) 2016 Dolan / The above copyright notice and this permission notice shall be included in all |
| `dom-serializer` | `1.4.1` | `MIT` | Copyright (c) 2014 The cheeriojs contributors / The above copyright notice and this permission notice shall be included  |
| `domelementtype` | `2.3.0` | `BSD-2-Clause` | Copyright (c) Felix Böhm / Redistributions of source code must retain the above copyright notice, this list of condition |
| `domhandler` | `4.3.1` | `BSD-2-Clause` | Copyright (c) Felix Böhm / Redistributions of source code must retain the above copyright notice, this list of condition |
| `domutils` | `2.8.0` | `BSD-2-Clause` | Copyright (c) Felix Böhm / Redistributions of source code must retain the above copyright notice, this list of condition |
| `dot-prop` | `6.0.1` | `MIT` | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com) / The above copyright notice and this pe |
| `ejs` | `3.1.10` | `Apache-2.0` | "Licensor" shall mean the copyright owner or entity authorized by / the copyright owner that is granting the License. |
| `electron-updater` | `6.8.9` | `MIT` | Copyright (c) 2015 Loopline Systems / The above copyright notice and this permission notice shall be included in all |
| `entities` | `2.2.0` | `BSD-2-Clause` | Copyright (c) Felix Böhm / Redistributions of source code must retain the above copyright notice, this list of condition |
| `entities` | `3.0.1` | `BSD-2-Clause` | Copyright (c) Felix Böhm / Redistributions of source code must retain the above copyright notice, this list of condition |
| `entities` | `4.5.0` | `BSD-2-Clause` | Copyright (c) Felix Böhm / Redistributions of source code must retain the above copyright notice, this list of condition |
| `epub-gen-memory` | `1.1.2` | `MIT` | Copyright (c) 2015 Cyril Hou &lt;houshoushuai@gmail.com&gt; / The above copyright notice and this permission notice shal |
| `escape-string-regexp` | `4.0.0` | `MIT` | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com) / The above copyright notice and this pe |
| `event-target-shim` | `5.0.1` | `MIT` | Copyright (c) 2015 Toru Nagashima / The above copyright notice and this permission notice shall be included in all |
| `fast-deep-equal` | `3.1.3` | `MIT` | Copyright (c) 2017 Evgeny Poberezkin / The above copyright notice and this permission notice shall be included in all |
| `fflate` | `0.8.3` | `MIT` | Copyright (c) 2026 Arjun Barrett / The above copyright notice and this permission notice shall be included in all |
| `filelist` | `1.0.6` | `Apache-2.0` | — |
| `fs-extra` | `10.1.0` | `MIT` | Copyright (c) 2011-2017 JP Richardson / The above copyright notice and this permission notice shall be included in all c |
| `graceful-fs` | `4.2.11` | `ISC` | Copyright (c) 2011-2022 Isaac Z. Schlueter, Ben Noordhuis, and Contributors / copyright notice and this permission notic |
| `harper.js` | `3.2.0` | `Apache-2.0` | "Licensor" shall mean the copyright owner or entity authorized by / the copyright owner that is granting the License. |
| `htmlparser2` | `7.2.0` | `MIT` | Copyright 2010, 2011, Chris Winberry <chris@winberry.net>. All rights reserved. / The above copyright notice and this pe |
| `iceberg-js` | `0.8.1` | `MIT` | Copyright (c) 2025 Supabase / The above copyright notice and this permission notice shall be included in all |
| `immediate` | `3.0.6` | `MIT` | Copyright (c) 2012 Barnesandnoble.com, llc, Donavon West, Domenic Denicola, Brian Cavalier / The above copyright notice  |
| `inherits` | `2.0.4` | `ISC` | Copyright (c) Isaac Z. Schlueter / copyright notice and this permission notice appear in all copies. |
| `is-obj` | `2.0.0` | `MIT` | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com) / The above copyright notice and this permission |
| `isarray` | `1.0.0` | `MIT` | — |
| `jake` | `10.9.4` | `Apache-2.0` | — |
| `js-tokens` | `4.0.0` | `MIT` | Copyright (c) 2014, 2015, 2016, 2017, 2018 Simon Lydell / The above copyright notice and this permission notice shall be |
| `js-yaml` | `4.2.0` | `MIT` | Copyright (C) 2011-2015 by Vitaly Puzrin / The above copyright notice and this permission notice shall be included in |
| `jsonfile` | `6.2.1` | `MIT` | Copyright (c) 2012-2015, JP Richardson <jprichardson@gmail.com> / The above copyright notice and this permission notice  |
| `jszip` | `3.10.1` | `(MIT OR GPL-3.0-or-later)` | Copyright (c) 2009-2016 Stuart Knightley, David Duponchel, Franz Buchinger, António Afonso / The above copyright notice  |
| `lazy-val` | `1.0.5` | `MIT` | — |
| `lie` | `3.3.0` | `MIT` | #Copyright (c) 2014-2018 Calvin Metcalf, Jordan Harband / The above copyright notice and this permission notice shall be |
| `linkify-it` | `5.0.1` | `MIT` | Copyright (c) 2015 Vitaly Puzrin. / The above copyright notice and this permission notice shall be |
| `linkifyjs` | `4.3.3` | `MIT` | Copyright (c) 2024 Nick Frasser / The above copyright notice and this permission notice shall be included in |
| `lodash.escaperegexp` | `4.1.2` | `MIT` | Copyright jQuery Foundation and other contributors <https://jquery.org/> / Based on Underscore.js, copyright Jeremy Ashk |
| `lodash.isequal` | `4.5.0` | `MIT` | Copyright JS Foundation and other contributors <https://js.foundation/> / Based on Underscore.js, copyright Jeremy Ashke |
| `loose-envify` | `1.4.0` | `MIT` | Copyright (c) 2015 Andres Suarez <zertosh@gmail.com> / The above copyright notice and this permission notice shall be in |
| `lucide-react` | `0.344.0` | `ISC` | Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c)  |
| `markdown-it` | `14.2.0` | `MIT` | Copyright (c) 2014 Vitaly Puzrin, Alex Kocharin. / The above copyright notice and this permission notice shall be |
| `mdurl` | `2.0.0` | `MIT` | Copyright (c) 2015 Vitaly Puzrin, Alex Kocharin. / The above copyright notice and this permission notice shall be |
| `mime` | `2.6.0` | `MIT` | Copyright (c) 2010 Benjamin Thomas, Robert Kieffer / The above copyright notice and this permission notice shall be incl |
| `minimatch` | `5.1.9` | `ISC` | Copyright (c) 2011-2023 Isaac Z. Schlueter and Contributors / copyright notice and this permission notice appear in all  |
| `ms` | `2.1.3` | `MIT` | Copyright (c) 2020 Vercel, Inc. / The above copyright notice and this permission notice shall be included in all |
| `nanoid` | `6.0.2` | `MIT` | Copyright 2017 Andrey Sitnik <andrey@sitnik.es> / The above copyright notice and this permission notice shall be include |
| `node-fetch` | `2.7.0` | `MIT` | Copyright (c) 2016 David Frank / The above copyright notice and this permission notice shall be included in all |
| `nth-check` | `2.1.1` | `BSD-2-Clause` | Copyright (c) Felix Böhm / Redistributions of source code must retain the above copyright notice, this list of condition |
| `orderedmap` | `2.1.1` | `MIT` | Copyright (C) 2016 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this permis |
| `ow` | `0.28.2` | `MIT` | Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com) / The above copyright notice and this pe |
| `pako` | `1.0.11` | `(MIT AND Zlib)` | Copyright (C) 2014-2017 by Vitaly Puzrin and Andrei Tuputcyn / The above copyright notice and this permission notice sha |
| `pdfjs-dist` | `4.10.38` | `Apache-2.0` | "Licensor" shall mean the copyright owner or entity authorized by / the copyright owner that is granting the License. |
| `picocolors` | `1.1.1` | `ISC` | Copyright (c) 2021-2024 Oleksii Raspopov, Kostiantyn Denysov, Anton Verinov / copyright notice and this permission notic |
| `process-nextick-args` | `2.0.1` | `MIT` | # Copyright (c) 2015 Calvin Metcalf / The above copyright notice and this permission notice shall be included in all |
| `prosemirror-changeset` | `2.4.1` | `MIT` | Copyright (C) 2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this permis |
| `prosemirror-collab` | `1.3.1` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-commands` | `1.7.1` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-dropcursor` | `1.8.2` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-gapcursor` | `1.4.1` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-history` | `1.5.0` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-inputrules` | `1.5.1` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-keymap` | `1.2.3` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-markdown` | `1.13.4` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-menu` | `1.3.2` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-model` | `1.25.9` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-schema-basic` | `1.2.4` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-schema-list` | `1.5.1` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-state` | `1.4.4` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-tables` | `1.8.5` | `MIT` | Copyright (C) 2015-2016 by Marijn Haverbeke <marijnh@gmail.com> and others / The above copyright notice and this permiss |
| `prosemirror-trailing-node` | `3.0.0` | `MIT` | Copyright (c) 2019-2022, Remirror Contributors / The above copyright notice and this permission notice shall be included |
| `prosemirror-transform` | `1.12.0` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `prosemirror-view` | `1.41.9` | `MIT` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this p |
| `punycode.js` | `2.3.1` | `MIT` | — |
| `raf-schd` | `4.0.3` | `MIT` | Copyright (c) 2021 Alex Reardon / The above copyright notice and this permission notice shall be included in all |
| `react` | `18.3.1` | `MIT` | Copyright (c) Facebook, Inc. and its affiliates. / The above copyright notice and this permission notice shall be includ |
| `react-dom` | `18.3.1` | `MIT` | Copyright (c) Facebook, Inc. and its affiliates. / The above copyright notice and this permission notice shall be includ |
| `react-redux` | `9.3.0` | `MIT` | Copyright (c) 2015-present Dan Abramov / The above copyright notice and this permission notice shall be included in all |
| `react-router` | `6.30.4` | `MIT` | Copyright (c) React Training LLC 2015-2019 / Copyright (c) Remix Software Inc. 2020-2021 |
| `react-router-dom` | `6.30.4` | `MIT` | Copyright (c) React Training LLC 2015-2019 / Copyright (c) Remix Software Inc. 2020-2021 |
| `readable-stream` | `2.3.8` | `MIT` | Copyright Node.js contributors. All rights reserved. / The above copyright notice and this permission notice shall be in |
| `redux` | `5.0.1` | `MIT` | Copyright (c) 2015-present Dan Abramov / The above copyright notice and this permission notice shall be included in all |
| `rope-sequence` | `1.3.4` | `MIT` | Copyright (C) 2016 by Marijn Haverbeke <marijn@haverbeke.berlin> / The above copyright notice and this permission notice |
| `safe-buffer` | `5.1.2` | `MIT` | Copyright (c) Feross Aboukhadijeh / The above copyright notice and this permission notice shall be included in |
| `sax` | `1.6.0` | `BlueOak-1.0.0` | ## Copyright / copyright in it. |
| `scheduler` | `0.23.2` | `MIT` | Copyright (c) Facebook, Inc. and its affiliates. / The above copyright notice and this permission notice shall be includ |
| `semver` | `7.7.4` | `ISC` | Copyright (c) Isaac Z. Schlueter and Contributors / copyright notice and this permission notice appear in all copies. |
| `setimmediate` | `1.0.5` | `MIT` | Copyright (c) 2012 Barnesandnoble.com, llc, Donavon West, and Domenic Denicola / The above copyright notice and this per |
| `slugify` | `1.6.9` | `MIT` | Copyright (c) Simeon Velichkov <simeonvelichkov@gmail.com> / The above copyright notice and this permission notice shall |
| `sql.js` | `1.14.1` | `MIT` | Copyright (c) 2017 sql.js authors (see AUTHORS) / The above copyright notice and this permission notice shall be include |
| `string_decoder` | `1.1.1` | `MIT` | Copyright Node.js contributors. All rights reserved. / The above copyright notice and this permission notice shall be in |
| `tailwind-merge` | `2.6.1` | `MIT` | Copyright (c) 2021 Dany Castillo / The above copyright notice and this permission notice shall be included in all |
| `tiny-invariant` | `1.3.3` | `MIT` | Copyright (c) 2019 Alexander Reardon / The above copyright notice and this permission notice shall be included in all |
| `tiny-typed-emitter` | `2.1.0` | `MIT` | Copyright (c) 2020 Zurab Benashvili (binier) <zura.bena@gmail.com> / The above copyright notice and this permission noti |
| `tippy.js` | `6.3.7` | `MIT` | Copyright (c) 2017-present atomiks / The above copyright notice and this permission notice shall be included in all |
| `tr46` | `0.0.3` | `MIT` | — |
| `tslib` | `2.8.1` | `0BSD` | Copyright (c) Microsoft Corporation. |
| `turndown` | `7.2.4` | `MIT` | Copyright (c) 2017 Dom Christie / The above copyright notice and this permission notice shall be included in all |
| `uc.micro` | `2.1.0` | `MIT` | Copyright Mathias Bynens <https://mathiasbynens.be/> / The above copyright notice and this permission notice shall be |
| `undici-types` | `8.9.0` | `MIT` | Copyright (c) Matteo Collina and Undici contributors / The above copyright notice and this permission notice shall be in |
| `universalify` | `2.0.1` | `MIT` | Copyright (c) 2017, Ryan Zimmerman <opensrc@ryanzim.com> / The above copyright notice and this permission notice shall b |
| `use-sync-external-store` | `1.6.0` | `MIT` | Copyright (c) Meta Platforms, Inc. and affiliates. / The above copyright notice and this permission notice shall be incl |
| `util-deprecate` | `1.0.2` | `MIT` | Copyright (c) 2014 Nathan Rajlich <nathan@tootallnate.net> / The above copyright notice and this permission notice shall |
| `uuid` | `9.0.1` | `MIT` | Copyright (c) 2010-2020 Robert Kieffer and other contributors / The above copyright notice and this permission notice sh |
| `vali-date` | `1.0.0` | `MIT` | Copyright (c) Sam Verschueren <sam.verschueren@gmail.com> (github.com/SamVerschueren) / The above copyright notice and t |
| `w3c-keyname` | `2.2.8` | `MIT` | Copyright (C) 2016 by Marijn Haverbeke <marijn@haverbeke.berlin> and others / The above copyright notice and this permis |
| `webidl-conversions` | `3.0.1` | `BSD-2-Clause` | Copyright (c) 2014, Domenic Denicola / 1. Redistributions of source code must retain the above copyright notice, this li |
| `whatwg-url` | `5.0.0` | `MIT` | Copyright (c) 2015–2016 Sebastian Mayr / The above copyright notice and this permission notice shall be included in |
| `zustand` | `4.5.7` | `MIT` | Copyright (c) 2019 Paul Henschel / The above copyright notice and this permission notice shall be included in all |
