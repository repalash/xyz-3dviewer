# 3D Model Viewer MacOS App

App for viewing and quicklook 3d models on MacOS.

## 0.3.1 - 2024-08-04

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
