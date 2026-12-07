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

/** The formats declared with system types (Default3DUtis and the document types in generate-Info-plist.mjs) */
export const DefaultTypeExtensions = ['glb', 'gltf', 'fbx', 'obj', 'usdz', 'blend']

/** Every file extension the app declares it opens: for the document types, and the app's file picker (src/main.ts) */
export const AllExtensions = [...DefaultTypeExtensions, ...SupportedExtensions.flatMap(e => e[2])]
