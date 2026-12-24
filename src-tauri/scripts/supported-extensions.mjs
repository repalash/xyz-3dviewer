export const Default3DUtis = [
    'org.khronos.gltf',
    'org.khronos.glb',
    'com.autodesk.mac.fbx',
    'public.geometry-definition-format',
    'org.blenderfoundation.blender.file',
]
export const SupportedExtensions = [
    // ['glb', 'glTF Binary (3D Model)', ['glb'], ['model/gltf-binary'], 'Editor', 'Default'],
    // ['gltf', 'glTF File (3D Model)', ['gltf'], ['model/gltf', 'model/gltf+json'], 'Viewer', 'Default'],
    // ['fbx', 'FBX File (3D Model)', ['fbx'], ['model/fbx'], 'Viewer', 'Default'],
    // ['obj', 'OBJ File (3D Model)', ['obj'], ['model/obj'], 'Viewer', 'Default'],
    ['stl', 'STL File (3D Model)', ['stl'], ['model/stl'], 'Viewer', 'Default'],
    // ['usdz', 'USDZ File (3D Model)', ['usdz'], ['model/usdz'], 'Viewer', 'Default'],
    ['3dm', 'Rhino 3D Model', ['3dm'], ['model/3dm'], 'Viewer', 'Default'],
    // CAD (OCCTLoadPlugin); no system type declares these (UTType(filenameExtension:) is dynamic on macOS 26)
    ['step', 'STEP CAD File', ['step', 'stp'], ['model/step'], 'Viewer', 'Default'],
    ['iges', 'IGES CAD File', ['iges', 'igs'], ['model/iges'], 'Viewer', 'Default'],
    ['brep', 'OpenCascade BREP File', ['brep', 'brp'], ['model/x-brep'], 'Viewer', 'Alternate'],
    // ['blend', 'Blender File', ['blend'], ['application/x-blender'], 'Viewer', 'Alternate'],
    ['ply', 'PLY File (3D Polygons)', ['ply'], ['model/ply'], 'Viewer', 'Default'],
    ['3mf', '3D Manufacturing Format', ['3mf'], ['model/3mf'], 'Viewer', 'Default'],
    ['dae', 'Collada File (3D Model)', ['dae'], ['model/dae'], 'Viewer', 'Default'],
    ['amf', 'Additive Manufacturing File Format', ['amf'], ['model/amf'], 'Viewer', 'Alternate'],
    ['vox', 'MagicaVoxel File (3D Model)', ['vox'], ['model/vox'], 'Viewer', 'Alternate'],
    ['pcd', 'Point Cloud Data File', ['pcd'], ['model/pcd'], 'Viewer', 'Default'],
    // ['tilt', 'Tilt Brush File (3D Model)', ['tilt'], ['model/tilt'], 'Viewer', 'Default'],
    ['wrl', 'VRML File (3D Model)', ['wrl'], ['model/vrml'], 'Viewer', 'Alternate'],
    ['drc', 'Draco File (3D Model)', ['drc'], ['model/drc'], 'Viewer', 'Default'],
    ['3ds', '3D Studio File', ['3ds'], ['model/3ds'], 'Viewer', 'Alternate'],
    ['vtk', 'Visualization Toolkit File', ['vtk'], ['model/vtk'], 'Viewer', 'Alternate'],
    ['gcode', 'G-Code File', ['gcode'], ['model/gcode'], 'Viewer', 'Alternate'],
    ['xyz', 'XYZ Point Cloud Data File', ['xyz'], ['model/xyz'], 'Viewer', 'Alternate'],
    ['splat', 'Gaussian Splat File', ['splat'], ['model/splat'], 'Viewer', 'Alternate'],
    // 3D Tiles related formats
    ['b3dm', '3D Tiles Batched Model', ['b3dm'], ['model/b3dm'], 'Viewer', 'Alternate'],
    ['i3dm', '3D Tiles Instanced Model', ['i3dm'], ['model/i3dm'], 'Viewer', 'Alternate'],
    ['pnts', '3D Tiles Point Cloud', ['pnts'], ['model/pnts'], 'Viewer', 'Alternate'],
    ['cmpt', '3D Tiles Composite', ['cmpt'], ['model/cmpt'], 'Viewer', 'Alternate'],
    // Deep Zoom Image
    ['dzi', 'Deep Zoom Image', ['dzi'], ['application/xml'], 'Viewer', 'Alternate'],
    ['tileset', '3D Tiles Tileset', ['tileset'], ['application/json'], 'Viewer', 'Alternate'],
]

/**
 * System types of some SupportedExtensions: macOS and iOS declare these, and a system declaration wins over the app's
 * imported one (xyz.3dviewer.utis.<id>), so without them the app is not offered for these files and its Quick Look
 * extensions are not used (an .stl showed a plain icon and no preview on iOS). The document types and the Quick Look
 * extensions list both. Checked with UTType(filenameExtension:) on macOS 26.
 */
export const SystemUtis = {
    stl: 'public.standard-tesselated-geometry-format',
    ply: 'public.polygon-file-format',
    dae: 'org.khronos.collada.digital-asset-exchange',
}
