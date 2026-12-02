<div align="center">

<img src="src/assets/app-icon.svg" width="88" height="88" alt="3D Viewer icon">

# 3D Viewer

**Open 3D files in your browser, on your Mac, and in QuickLook.**<br>
28 formats, from glTF and Blender files to point clouds, Gaussian splats and 3D Tiles. Free, and your files stay on your device.

[**Open 3dviewer.dev**](https://3dviewer.dev) · [**Download for Mac**](https://3dviewer.dev/?download&mac) · [Built with threepipe](https://threepipe.org)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.webp">
  <img src="docs/images/hero-light.webp" alt="Littlest Tokyo, a glTF scene, open in 3D Viewer">
</picture>

## Features

- **Drop a file, see it.** Drag a 3D file onto the page, pick one, or paste a link. Everything is read and rendered in
  the browser: nothing is uploaded unless you choose to share.
- **28 formats.** Models, CAD, 3D printing, scans, point clouds, Gaussian splats, 3D Tiles and Deep Zoom images (the
  [full list](#supported-formats)). Files that come in parts, like `.gltf` with its `.bin` and textures or `.obj` with
  its `.mtl`, can be dropped together or as a `.zip`.
- **Blender files without Blender.** `.blend` files open with their modifiers, materials, lights and Blender's colour
  settings. While a big file loads you see the preview image Blender saved in it.
- **QuickLook on the Mac.** Select a file in Finder and press <kbd>Space</kbd> to preview it, with no app window to open.
- **Good-looking by default.** Studio lighting, reflections, ambient occlusion and bloom, with buttons to turn the
  effects off and to switch a scene between its own lights and studio lights. Light and dark themes.
- **Clear errors.** When a file can't be opened, or only partly, you get a short message saying what went wrong, not an
  empty screen.
- **Share a model**, with an optional password. This is the only time a file leaves your device.

<p align="center"><img src="docs/images/formats.webp" alt="Six models in different formats: a glTF helmet, an LDraw car, a PLY statue, a 3D Tiles dragon, a MagicaVoxel monument and a Blender scene" width="840"></p>

## Blender files

The [Blender importer](https://github.com/repalash/threepipe/tree/dev/plugins/blend-importer) reads `.blend` files
directly, compressed or not, from Blender 2.9 to 5.x: meshes with their modifier stack, materials and packed textures,
cameras and lights in Blender's own units. The view transform and exposure from the file's colour management are applied,
so the picture comes close to Blender's. A file's own lights are used, and one button switches to studio lights.

<p align="center"><img src="docs/images/blend.webp" alt="Mr Elephant: first the preview saved in the .blend file while it loads, then the scene with its own lights" width="840"></p>

## On the Mac

The Mac app opens 3D files from Finder and adds QuickLook previews for all the formats above, and tells you when an
update is out. Most files open offline. For now a few things are downloaded when they're needed: the decoders for
Draco- and KTX2-compressed files and for Rhino files, and the environment map that gives reflections. A coming version
bundles them.

[Download for Mac](https://3dviewer.dev/?download&mac) (Apple silicon and Intel). The Windows app is coming.

## Supported formats

| Kind | Formats |
| --- | --- |
| Models and scenes | glTF (`.gltf`, `.glb`), FBX, OBJ + MTL, Collada (`.dae`), USDZ (with USDA inside), 3DS, VRML (`.wrl`), Blender (`.blend`) |
| CAD and 3D printing | Rhino (`.3dm`), STL, 3MF, AMF, G-code |
| Scans, point clouds and splats | PLY, PCD, XYZ, VTK, Draco (`.drc`), Gaussian splats (`.splat`) |
| Voxels and bricks | MagicaVoxel (`.vox`), LDraw (`.ldr`, `.mpd`) |
| Maps and large data | 3D Tiles (`tileset.json`, `.b3dm`, `.i3dm`, `.pnts`, `.cmpt`), Deep Zoom images (`.dzi`) |

Textures and environment maps (PNG, JPEG, WebP, HDR, EXR, KTX2) load with the models that use them.

## The website designs

The site has three designs for its start screen, and each visit gets one at random. That's an anonymous test of
which works best; there's more under [Privacy](#privacy). Add `?design=a`, `b` or `c` to the address to pick one.

| A: canvas | B: viewport | C: format wall |
| :---: | :---: | :---: |
| <img src="docs/images/design-a.webp" alt="Design A, a node canvas"> | <img src="docs/images/design-b.webp" alt="Design B, an empty viewport"> | <img src="docs/images/design-c.webp" alt="Design C, a wall of format names"> |

## Built with threepipe

3D Viewer is built on [threepipe](https://threepipe.org) ([GitHub](https://github.com/repalash/threepipe)), a
3D framework on top of three.js, and is a good example of what an app on it looks like: loaders for every format,
the rendering pipeline and effects, the Blender importer, splats, 3D Tiles and sharing all come from threepipe and its
plugins. The app adds the screens, the Mac app and QuickLook.

This project is moving into the threepipe repository.

## How it works

One web app runs in three places:

```mermaid
flowchart LR
    code["Web app<br>(Vite, threepipe)"] --> site["3dviewer.dev<br>Cloudflare Worker"]
    code --> app["Mac app<br>(Tauri 2, WKWebView)"]
    code --> ql["QuickLook extension<br>(quicklookjs)"]
    site --- r2["R2: older site versions"]
    site --- ae["Analytics Engine:<br>anonymous A/B events"]
    app --- rel["release.3dviewer.dev<br>(R2): downloads, update info"]
```

- **Website:** a static Vite build served by a Cloudflare Worker (`worker/index.ts`). Earlier builds stay available
  under `/versions/<version>/` from an R2 bucket.
- **Mac app:** [Tauri 2](https://tauri.app). The Rust side (`src-tauri/src`) receives the files opened from Finder and
  hands them to the page through Tauri's asset protocol, so a big file isn't copied. The app checks
  `release.3dviewer.dev` for updates.
- **QuickLook:** a preview extension from [quicklookjs](https://github.com/jtbandes/quicklookjs) loads the same page in
  QuickLook's sandbox, with the heavier effects off and lower texture limits.

## Development

You need Node.js 20.19 or later. For the Mac app you also need macOS with Xcode's command line tools and
[Rust](https://rustup.rs).

```bash
npm install
npm run website:dev      # the website at http://localhost:1420
```

| Script | What it does |
| --- | --- |
| `npm run website:dev` | Website dev server |
| `npm run website:build` | Website production build in `dist/` |
| `npm run website:worker:dev` | Build, then run the site in the Worker locally (`wrangler dev`) |
| `npm run tauri:dev` | Mac app in development |
| `npm run tauri:build:macos:unsigned` | A Mac app to try, without any keys: unsigned, no QuickLook extension, no updater signatures |
| `npm run tauri:build:macos` | Signed Mac app and DMG with the QuickLook extension (local build, no notarization) |
| `npm run tauri:check` | `cargo check` for the Rust side |

The website builds without any keys. The signed Mac build needs the Apple signing certificate and the updater key,
releasing also needs notarization and R2 access, and deploying the website needs Cloudflare access: the variables are
listed in [`.env.sample`](.env.sample). The unsigned build leaves out what needs them
([`src-tauri/tauri.unsigned.conf.json`](src-tauri/tauri.unsigned.conf.json)): the QuickLook extension has to be signed
to load.

### Project layout

| Path | What's there |
| --- | --- |
| `index.html`, `src/main.ts` | The page and the viewer: plugins, loading, the buttons |
| `src/designs.ts`, `src/designs.css` | The three start screens |
| `src/blend-preview.ts` | The preview image of `.blend` files |
| `src/load-report.ts` | What went wrong when a file doesn't open |
| `src/analytics.ts`, `worker/index.ts` | The anonymous A/B test, and the website's Worker |
| `src/tauri-helpers.ts` | The bridge to the Mac app and QuickLook |
| `src-tauri/` | The Mac app: Rust, config, build and signing scripts, the QuickLook bundling |
| `scripts/` | Uploading releases and site versions to R2, the A/B report |

## Privacy

- Files you open are read in your browser or the app. They're uploaded only when you use Share.
- The website counts a few anonymous events for the design test: a page view, a file opened (from where, not which
  file), a download, a share and time on the page, with the design, the device type and a random id that's forgotten when
  you reload. No cookies, nothing stored on your device, and the Worker doesn't record IP addresses. See
  [`src/analytics.ts`](src/analytics.ts) and [`worker/index.ts`](worker/index.ts).
- The Mac app and QuickLook don't send these events. The app checks `release.3dviewer.dev` for updates.

## Credits

Models in the pictures above:

- Littlest Tokyo by Glen Fox, CC BY 4.0 (via the [three.js examples](https://threejs.org/examples/#webgl_animation_keyframes))
- [Damaged Helmet](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/DamagedHelmet) by theblueturtle_, CC BY-NC 4.0
- Car from the [LDraw](https://www.ldraw.org) parts library, CCAL 2.0
- Lucy and the dragon from the [Stanford 3D Scanning Repository](https://graphics.stanford.edu/data/3Dscanrep/)
  (the dragon as 3D Tiles from [Cesium's samples](https://github.com/CesiumGS/3d-tiles-samples))
- Monument (`monu10.vox`) by [ephtracy](https://github.com/ephtracy/voxel-model), MIT
- [Mr Elephant](https://download.blender.org/demo/eevee/mr_elephant/) by Glenn Melenhorst, CC BY-ND, a Blender demo file

Built with [threepipe](https://threepipe.org), [three.js](https://threejs.org), [Tauri](https://tauri.app) and
[quicklookjs](https://github.com/jtbandes/quicklookjs). The font is [Satoshi](https://www.fontshare.com/fonts/satoshi)
by the Indian Type Foundry.
