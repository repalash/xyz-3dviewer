# 3D Model Viewer MacOS App

App for viewing and quicklook 3d models on MacOS.

## 0.3.3 - 2026-11-xx

3D Model Viewer is now 3D Viewer, at 3dviewer.dev

### Notes

- The website has moved to 3dviewer.dev.
- Updates now install themselves: click Install Update and the app restarts on the new version.
- Better rendering: reflections, ambient occlusion, bloom, depth of field and more, with a button to turn them off.
- Open 3D Tiles (tileset, b3dm, i3dm, pnts, cmpt) and Deep Zoom images.
- Share a model as a link, with an optional password. Links expire after 2 weeks.
- Faster QuickLook previews: the heavy effects are off there.

### Changes
- Update threepipe to 0.3.0, add webgi plugins and 3D Tiles support.
- Move the updater and downloads to release.3dviewer.dev, with release.3dviewer.xyz as a fallback.
- Fix console logging to the app log file.
- Remove the App Sandbox from the direct-download app so the Tauri updater can replace the bundle; the QuickLook extension stays sandboxed.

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
