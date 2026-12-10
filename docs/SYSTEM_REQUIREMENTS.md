# System requirements and map performance

Applies to the current Windows open beta. **Verified CPU, RAM and GPU minimums have not been established across low-, mid- and high-powered laptops.** The hardware below is suggested planning guidance, not a compatibility certificate or a promise of smooth performance.

## Platform and installation

- Prebuilt installers are available for **Windows 10 / 11, x64**. macOS/Linux installers and Windows ARM devices are not qualified.
- The Windows installer includes its runtime. Node.js, npm and Git are needed only when building from source; see [Setup](SETUP.md).
- An account or internet connection is not required for local writing, lore or map editing. Optional downloads and connected services have separate requirements.
- Keep space for the installed app, project artwork, local backups and exports. An SSD is recommended; compressed installer size is not the installed size or a disk-space minimum.

## Suggested hardware

| Use | Suggested starting point |
| --- | --- |
| Writing, lore and small projects/maps | Recent 64-bit processor and **8 GB RAM**. An SSD is preferable. This configuration has not been certified as a minimum. |
| Regular painted-map editing | Modern **four-core CPU with good single-core performance**, **16 GB RAM** and an **SSD**. Map complexity and other running apps still affect responsiveness. |
| Graphics | Integrated graphics are not excluded by an app-level GPU requirement. Use supported graphics drivers. A dedicated GPU may help display compositing, but is **not a required purchase** and does not remove CPU bottlenecks. No GPU model or VRAM minimum is validated. |
| Large or densely detailed maps | Additional CPU/RAM headroom may help, but there is no qualified configuration that guarantees smooth editing at every map size. Try a representative scene before building a large world. |

These suggestions do not establish that an ordinary laptop is incapable of using the app. Writing and a simple map are different workloads from a dense painted atlas. Start with **Sample World** and try painting, dragging, zooming, undo and PNG export on your own machine. A small sample is a useful check, not proof that every larger project will perform well.

## Why Map Studio needs more resources

The current editor combines SVG, Canvas 2D, cached display images and stamps. Smart Terrain Blending calculates pixel tiles on the renderer CPU; terrain generation, relief, path redraws and full-resolution export can also take substantial work. Purchasing a faster graphics card alone does not make those operations GPU-based.

Wide or long strokes, many overlapping materials, relief effects, dense roads/rivers/stamps and high-resolution imports can increase CPU work and memory use. Stalls are possible on faster computers too. No 60 FPS claim, maximum smooth layer count or multi-device performance certification is currently made.

For implementation context, see [Map editor](modules/MAP_EDITOR.md). Its terrain compositor uses Canvas 2D with `willReadFrequently`; [MDN describes this as a software-backed canvas setting](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/getContext#willreadfrequently).

## Practical steps on a slower laptop

1. Start with a simple regional map and add detail gradually. Use shorter, narrower strokes instead of repeatedly painting large overlapping areas.
2. For new strokes, try disabling **Smart Terrain Blending** or **Generate relief** if those effects are unnecessary. This does not automatically rewrite the settings of existing layers.
3. Hide layers you are not editing, reduce imported image dimensions before import, and close other memory-heavy apps.
4. Test pan/zoom and export as the scene grows. Wait for **Saved locally** and keep a portable backup before major edits. Export may take longer than interactive display.

Raster imports have a **40 MB** file limit; painted map JSON has a **50 MB** limit and undo history is capped at **40 steps**. These are data limits, not supported smooth-editing targets. Compressed image size and saved JSON size do not describe total memory use.

## Optional tools and reporting slow maps

Local AI and neural audio have separate runtime/model requirements; they are not prerequisites for maps. See [Setup](SETUP.md) and [Known issues](KNOWN_ISSUES.md).

When reporting lag, include Windows version, CPU model, RAM, GPU/driver, whether the laptop is plugged in, approximate visible layer count, imported image dimensions, enabled blend/relief effects, and the exact slow action. Use a small synthetic reproduction rather than uploading a private manuscript or map.

Before publishing firm minimums, the project still needs comparable low-/mid-/high-powered device tests, input-to-display timing, cold-open/export measurements and extended editing/memory checks.
