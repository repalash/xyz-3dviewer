# 3D Model Viewer MacOS App

App for viewing and quicklook 3d models on MacOS.

## Unreleased (0.3.5)

### Notes

- Works offline: Draco and KTX2 compressed models and the lighting no longer need the internet. Rhino (.3dm) support is
  downloaded the first time and kept, so .3dm files open offline after that.
- Clearer messages: a file that needs a download says so, and a model the graphics card can't fully draw tells you which
  part, instead of showing nothing.

### Changes
- The Draco decoder and the Basis (KTX2) transcoder ship with the page (from the installed three.js, vite.config.ts),
  and so does the environment map (public/env). QuickLook keeps the CDN: its page can read only its own file.
- rhino3dm is saved in the app's cache directory after the first .3dm opens (cached_library and save_library_file
  commands, src/library-cache.ts) and loads from there through the asset protocol.
- Cards for threepipe's shaderError (a material that can't be drawn, with the GPU's texture limit) and for a format
  whose decoder couldn't be downloaded.

## 0.3.4 - 2026-12-02

3D Model Viewer is now 3D Viewer, at 3dviewer.dev

### Notes

- Opens .blend files much better: modifiers, Blender's lights and colours, and the preview image while it loads.
- New formats: gaussian splats (.splat), 3D Tiles and Deep Zoom images. Compressed (meshopt) glTF now opens.
- Better rendering, with buttons to turn the effects off and to switch between the file's lights and studio lights.
- Clear messages when a file can't be opened, instead of an empty window.
- Share a model as a link, with an optional password.
- QuickLook previews are faster and lighter.
- The website has moved to 3dviewer.dev.

### Changes
- threepipe 0.7.0 (with the shadow budget and the autoScale light fix), webgi plugins 0.8.0, blend importer 0.4.0,
  gaussian splatting plugin; meshopt decoder bundled.
- Updates and downloads from release.3dviewer.dev, with release.3dviewer.xyz as a fallback.
- Opened files load once through the asset protocol; the read_file command is removed.
- New website: three designs, anonymous A/B test of which works best.
- Fix console logging to the app log file.

## 0.3.2 - 2024-08-04

Fixes and Improvements

### Notes

- Improved rendering and performance.
- Fix file type conflict with Apple Reality Composer for several file types.
- Automatic playback of GLTF animations and toggle using spacebar.
- Fix an issue where quicklook process does not exit automatically. 
- Add very basic support for loading .blend files.
- Hide update prompt for 1 day when dismissed

### Changes
- Add BlendLoadPlugin, other plugins from threepipe.
- Update Threepipe to 0.0.32
- Update Tauri to 2.0.0-rc.0
- Force exit quicklook process on hide/close.
- Hide update prompt for 1 day when dismissed
- Add proper LSItemContentTypes for gltf, obj, mtl, fbx and usdz

## 0.2.0 - 2023-09-18

Development Release

### Notes

- Add support for MacOS QuickLook.
- Press SpaceBar on a supported 3D Model to open QuickLook preview.

### Changes
- Add QuickLook support

## 0.1.0 - 2023-09-18

Initial release

### Notes

- Initial Release

### Changes
- Initial Release
