export const sampleFiles = {
    gltf: 'https://threejs.org/examples/models/gltf/DamagedHelmet/glTF/DamagedHelmet.gltf',
    glb: 'https://threejs.org/examples/models/gltf/Horse.glb',
    // glb: 'https://threejs.org/examples/models/gltf/RobotExpressive/RobotExpressive.glb',
    fbx: 'https://threejs.org/examples/models/fbx/Samba%20Dancing.fbx',
    obj: 'https://threejs.org/examples/models/obj/male02/male02.obj',
    blend: 'https://asset-samples.threepipe.org/minimal/default-cube.blend',
    splat: 'https://asset-samples.threepipe.org/splat/bonsai.splat',
    usdz: 'https://threejs.org/examples/models/usdz/saeukkang.usdz',
    ply: 'https://threejs.org/examples/models/ply/binary/Lucy100k.ply',
    stl: 'https://threejs.org/examples/models/stl/binary/pr2_head_pan.stl',
    rhino3dm: 'https://threejs.org/examples/models/3dm/Rhino_Logo.3dm',
    threeds: 'https://threejs.org/examples/models/3ds/portalgun/portalgun.3ds',
    threemf: 'https://threejs.org/examples/models/3mf/cube_gears.3mf',
    dae: 'https://threejs.org/examples/models/collada/elf/elf.dae',
    amf: 'https://threejs.org/examples/models/amf/rook.amf',
    bvh: 'https://threejs.org/examples/models/bvh/pirouette.bvh',
    vox: 'https://threejs.org/examples/models/vox/monu10.vox',
    gcode: 'https://threejs.org/examples/models/gcode/benchy.gcode',
    mdd: 'https://threejs.org/examples/models/mdd/cube.mdd',
    pcd: 'https://threejs.org/examples/models/pcd/binary/Zaghetto.pcd',
    draco: 'https://threejs.org/examples/models/draco/bunny.drc',
    tilt: 'https://threejs.org/examples/models/tilt/BRUSH_DOME.tilt',
    wrl: 'https://threejs.org/examples/models/vrml/meshWithTexture.wrl',
    ldraw: 'https://threejs.org/examples/models/ldraw/officialLibrary/models/car.ldr_Packed.mpd',
    vtk: 'https://threejs.org/examples/models/vtk/bunny.vtk',
    xyz: 'https://threejs.org/examples/models/xyz/helix_201.xyz',
    b3dm: 'https://samples.threepipe.org/minimal/root-tile.b3dm',
    i3dm: 'https://raw.githubusercontent.com/CesiumGS/3d-tiles-samples/main/1.0/TilesetWithTreeBillboards/tree.i3dm',
    pnts: 'https://raw.githubusercontent.com/CesiumGS/3d-tiles-samples/main/1.0/TilesetWithRequestVolume/points.pnts',
    cmpt: 'https://raw.githubusercontent.com/CesiumGS/3d-tiles-tools/main/specs/data/contentTypes/content.cmpt',
    dzi: 'https://openseadragon.github.io/example-images/duomo/duomo.dzi',
    tileset: 'https://raw.githubusercontent.com/CesiumGS/3d-tiles-samples/main/1.0/TilesetWithDiscreteLOD/tileset.json#.tileset',
    // zip: 'https://threejs.org/examples/models/zip/3ds_max.zip',
}

export function initSamples(dispatch:(m: string)=>void){
    (Object.keys(sampleFiles) as (keyof typeof sampleFiles)[]).forEach((key)=>{
        document.getElementById('btn-' + key)?.addEventListener('click', ()=>{
            dispatch(sampleFiles[key])
        })
    })
}
