<div align="center">

<img src="src/assets/app-icon.svg" width="88" height="88" alt="3D Viewer icon">

# 3D Viewer

**Drop in a 3D file. See it. That's it.**

[**Open 3dviewer.dev**](https://3dviewer.dev) · [**Get the Mac app**](https://3dviewer.dev/?download&mac) · [Made with threepipe](https://threepipe.org)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.webp">
  <img src="docs/images/hero-light.webp" alt="Littlest Tokyo, a glTF scene, open in 3D Viewer">
</picture>

Someone sends you a `.glb`. Or a `.blend`. Or a 3D scan that came out of an app you've never heard of. You don't want to
install Blender or sign up for anything, you just want to look at it.

That's what 3D Viewer is for. Open the website, drop the file on it, and spin it around. It runs right in your browser,
so the file never leaves your computer. On a Mac you can skip even that: select the file in Finder and press
<kbd>Space</kbd>.

## Opens pretty much anything

glTF, FBX, OBJ, STL, USDZ, Blender files, CAD models, LDraw brick models, point clouds, Gaussian splats, city-sized 3D Tiles,
28 formats in all. Some come in pieces, like an `.obj` with its materials or a `.gltf` with its textures. Drop all the
pieces together, or the whole `.zip`.

<p align="center"><img src="docs/images/formats.webp" alt="Six models in different formats: a glTF helmet, an LDraw car, a PLY statue, a 3D Tiles dragon, a MagicaVoxel monument and a Blender scene" width="840"></p>

<details>
<summary>The full list</summary>

| | |
| --- | --- |
| **Models and scenes** | glTF (`.gltf`, `.glb`), FBX, OBJ + MTL, Collada (`.dae`), USDZ (with USDA inside), 3DS, VRML (`.wrl`), Blender (`.blend`) |
| **CAD and 3D printing** | Rhino (`.3dm`), STL, 3MF, AMF, G-code |
| **Scans, point clouds, splats** | PLY, PCD, XYZ, VTK, Draco (`.drc`), Gaussian splats (`.splat`) |
| **Voxels and bricks** | MagicaVoxel (`.vox`), LDraw (`.ldr`, `.mpd`) |
| **Maps and big data** | 3D Tiles (`tileset.json`, `.b3dm`, `.i3dm`, `.pnts`, `.cmpt`), Deep Zoom images (`.dzi`) |

Textures and environment maps (PNG, JPEG, WebP, HDR, EXR, KTX2) come along with the models that use them.

</details>

## Blender files, no Blender needed

`.blend` files open as they are, with their modifiers, materials and lights, and with Blender's colour settings so the
picture comes close to what you saw in Blender. Big scenes take a moment, so in the meantime you see the preview image
Blender saved inside the file.

<p align="center"><img src="docs/images/blend.webp" alt="Mr Elephant: first the preview saved in the .blend file while it loads, then the scene with its own lights" width="840"></p>

Scene too dark, or just want it lit evenly? One button switches between the file's own lights and studio lights.

## On a Mac, just press Space

The Mac app adds QuickLook previews for all of these formats. Select a file in Finder, press <kbd>Space</kbd>, and it's
there, no window to open. Double-click a file and it opens in the app.

<p align="center"><img src="docs/images/quicklook.webp" alt="A sci-fi corridor in an FBX file, previewed with QuickLook over Finder and turned around with the mouse" width="720"><br>
<sub>QuickLook in Finder, from the very first version (2023)</sub></p>

**[Download for Mac](https://3dviewer.dev/?download&mac)**, for Apple silicon and Intel. A Windows version is on its way.

## Looks good out of the box

Models get studio lighting, reflections, ambient occlusion and a bit of bloom, without you touching a setting. If you'd
rather see the raw model, one button turns the effects off. There's a dark mode, of course.

And when a file won't open, you get a short note saying why, not a blank screen.

## Your files stay on your device

Everything happens in your browser or the app. Nothing is uploaded, unless you choose **Share**: that uploads the model
to make a link you can send (with a password, if you like).

The website does count a few anonymous things, to find out which of its three designs works best (more on that below).
No cookies, no IP addresses, nothing about your files. [`src/analytics.ts`](src/analytics.ts) lists exactly what's sent.

## Three designs, one experiment

The start screen comes in three designs, and every visit gets one at random. We'll keep whichever helps people the most.
Curious? Add `?design=a`, `b` or `c` to the address.

| A | B | C |
| :---: | :---: | :---: |
| <img src="docs/images/design-a.webp" alt="Design A, a node canvas"> | <img src="docs/images/design-b.webp" alt="Design B, an empty viewport"> | <img src="docs/images/design-c.webp" alt="Design C, a wall of format names"> |

## Made with threepipe

3D Viewer is built on [threepipe](https://threepipe.org) ([GitHub](https://github.com/repalash/threepipe)), a framework
that makes three.js much easier to build on. The loaders, the rendering and effects, the Blender importer, splats, 3D
Tiles and sharing all come from threepipe and its plugins; this repo adds the screens, the Mac app and QuickLook. If
you're thinking of building a 3D app on the web, it's a good place to start, and this app is a real example of one.

The project is moving into the threepipe repository soon.

## Run it yourself

You'll need Node.js 20.19 or newer.

```bash
npm install
npm run website:dev     # http://localhost:1420
```

To build the Mac app you also need a Mac with Xcode's command line tools and [Rust](https://rustup.rs). Then:

```bash
npm run tauri:build:macos:unsigned
```

That gives you an app to try, without any keys. It leaves out the QuickLook extension, since macOS only loads that
when it's signed.

<details>
<summary>All the scripts</summary>

| Script | What it does |
| --- | --- |
| `npm run website:dev` | The website, with live reload |
| `npm run website:build` | The website, built into `dist/` |
| `npm run website:worker:dev` | The built site inside its Cloudflare Worker, locally |
| `npm run tauri:dev` | The Mac app, in development |
| `npm run tauri:build:macos:unsigned` | A Mac app to try, no keys needed (no QuickLook, no update signatures) |
| `npm run tauri:build:macos` | The signed Mac app and DMG, with QuickLook |
| `npm run tauri:check` | `cargo check` for the Rust side |
| `npm run tauri:ios:store` | The iPhone app for the [Teeny App Store](https://teeny-app-store.app.teenyapp.com), which signs it and sends it to TestFlight and the App Store: then `node ~/.teeny-app-store/store.mjs submit <archive> --app 3d-viewer`, from a Mac |
| `npm run tauri:ios:release` | The iPhone app, signed and uploaded to TestFlight directly |

The signed build, releases and website deploys need signing keys and Cloudflare access. The variables are listed in
[`.env.sample`](.env.sample).

</details>

<details>
<summary>How it's put together</summary>

One web app runs in three places:

```mermaid
flowchart LR
    code["Web app<br>(Vite, threepipe)"] --> site["3dviewer.dev<br>Cloudflare Worker"]
    code --> app["Mac app<br>(Tauri 2)"]
    code --> ql["QuickLook preview<br>(quicklookjs)"]
    site --- r2["Older versions<br>(R2)"]
    app --- rel["Downloads and updates<br>release.3dviewer.dev"]
```

- **The website** is a static build served by a small Cloudflare Worker ([`worker/index.ts`](worker/index.ts)). Older
  versions stay online under `/versions/<version>/`.
- **The Mac app** is made with [Tauri 2](https://tauri.app). Files opened from Finder reach the page through Tauri's
  asset protocol, so even a huge file isn't copied around.
- **QuickLook** uses [quicklookjs](https://github.com/jtbandes/quicklookjs) to show the same page inside QuickLook,
  with lighter effects to fit its limits.

| Where | What's there |
| --- | --- |
| `index.html`, `src/main.ts` | The page and the viewer |
| `src/designs.ts`, `src/designs.css` | The three start screens |
| `src/blend-preview.ts` | The `.blend` preview image |
| `src/load-report.ts` | The notes when a file doesn't open |
| `src/analytics.ts`, `worker/index.ts` | The design experiment, and the Worker |
| `src/tauri-helpers.ts` | The bridge to the Mac app and QuickLook |
| `src-tauri/` | The Mac app: Rust, config, build scripts and QuickLook |
| `scripts/` | Release uploads and the experiment's report |

</details>

## Thanks

To the people who made the models in these pictures:

- **Littlest Tokyo** by Glen Fox, CC BY 4.0 (from the [three.js examples](https://threejs.org/examples/#webgl_animation_keyframes))
- **[Damaged Helmet](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/DamagedHelmet)** by theblueturtle_, CC BY-NC 4.0
- **The car**, from the [LDraw](https://www.ldraw.org) parts library, CCAL 2.0
- **Lucy and the dragon**, from the [Stanford 3D Scanning Repository](https://graphics.stanford.edu/data/3Dscanrep/)
  (the dragon as 3D Tiles from [Cesium's samples](https://github.com/CesiumGS/3d-tiles-samples))
- **Monument** (`monu10.vox`) by [ephtracy](https://github.com/ephtracy/voxel-model), MIT
- **[Mr Elephant](https://download.blender.org/demo/eevee/mr_elephant/)** by Glenn Melenhorst, CC BY-ND, a Blender demo file

And to the projects it stands on: [threepipe](https://threepipe.org), [three.js](https://threejs.org),
[Tauri](https://tauri.app) and [quicklookjs](https://github.com/jtbandes/quicklookjs). The font is
[Satoshi](https://www.fontshare.com/fonts/satoshi) by the Indian Type Foundry.

## License

[Apache 2.0](LICENSE), like threepipe.
