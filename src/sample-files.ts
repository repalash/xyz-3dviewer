export const sampleFiles = {
    gltf: 'https://samples.threepipe.org/minimal/DamagedHelmet/glTF/DamagedHelmet.gltf',
    glb: 'https://threejs.org/examples/models/gltf/Horse.glb',
    // glb: 'https://threejs.org/examples/models/gltf/RobotExpressive/RobotExpressive.glb',
    fbx: 'https://threejs.org/examples/models/fbx/Samba%20Dancing.fbx',
    obj: 'https://threejs.org/examples/models/obj/male02/male02.obj',
    blend: 'https://samples.threepipe.org/minimal/default-cube.blend',
    splat: 'https://samples.threepipe.org/splat/bonsai.splat',
    usdz: 'https://threejs.org/examples/models/usdz/saeukkang.usdz',
    ply: 'https://threejs.org/examples/models/ply/binary/Lucy100k.ply',
    stl: 'https://threejs.org/examples/models/stl/binary/pr2_head_pan.stl',
    rhino3dm: 'https://samples.threepipe.org/minimal/Pistons.3dm',
    // a flange from NIST's CAD test models (used without restrictions; credits in the folder's README.md)
    step: 'https://files.threepipe.org/a/0ebf5528b680f8f1/nist_ctc_05_asme1_rd.stp',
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
    wrl: 'https://threejs.org/examples/models/vrml/meshWithTexture.wrl',
    ldraw: 'https://threejs.org/examples/models/ldraw/officialLibrary/models/car.ldr_Packed.mpd',
    vtk: 'https://raw.githubusercontent.com/mrdoob/three.js/r183/examples/models/vtk/bunny.vtk',
    xyz: 'https://threejs.org/examples/models/xyz/helix_201.xyz',
    b3dm: 'https://samples.threepipe.org/minimal/root-tile.b3dm',
    i3dm: 'https://raw.githubusercontent.com/CesiumGS/3d-tiles-samples/main/1.0/TilesetWithTreeBillboards/tree.i3dm',
    pnts: 'https://raw.githubusercontent.com/CesiumGS/3d-tiles-samples/main/1.0/TilesetWithRequestVolume/points.pnts',
    cmpt: 'https://raw.githubusercontent.com/CesiumGS/3d-tiles-tools/main/specs/data/contentTypes/content.cmpt',
    dzi: 'https://openseadragon.github.io/example-images/duomo/duomo.dzi',
    tileset: 'https://raw.githubusercontent.com/CesiumGS/3d-tiles-samples/main/1.0/TilesetWithDiscreteLOD/tileset.json#.tileset',
    // zip: 'https://threejs.org/examples/models/zip/3ds_max.zip',
}

/** The sample chips on the drop screen, in display order: [key in sampleFiles, label]. The chip's id is `btn-<key>`. */
export const sampleChips: [keyof typeof sampleFiles, string][] = [
    ['gltf', 'gltf'], ['glb', 'glb'], ['fbx', 'fbx'], ['obj', 'obj'], ['stl', 'stl'], ['blend', 'blend'],
    ['usdz', 'usdz'], ['rhino3dm', '3dm'], ['step', 'step'], ['ply', 'ply'], ['threemf', '3mf'], ['splat', 'splat'], ['dae', 'dae'],
    ['amf', 'amf'], ['vox', 'vox'], ['pcd', 'pcd'], ['wrl', 'vrml'], ['draco', 'drc'], ['threeds', '3ds'],
    ['vtk', 'vtk'], ['gcode', 'gcode'], ['xyz', 'xyz'], ['ldraw', 'ldraw'], ['tileset', 'tileset'], ['b3dm', 'b3dm'],
    ['i3dm', 'i3dm'], ['pnts', 'pnts'], ['cmpt', 'cmpt'], ['dzi', 'dzi'],
]

/**
 * The samples the iOS start screen shows as cards (src/ios-layout.ts): [key in sampleFiles, name, format, badge, image].
 * The images are renders of these files, in public/ios.
 */
export const featuredSamples: [keyof typeof sampleFiles, string, string, string, string][] = [
    ['ldraw', 'Car', 'LDraw', 'MPD', 'ios/car.webp'],
    ['dae', 'Elf', 'Collada', 'DAE', 'ios/elf.webp'],
    ['gltf', 'Helmet', 'glTF', 'GLTF', 'ios/helmet.webp'],
    ['usdz', 'Snack Bag', 'USDZ', 'USDZ', 'ios/usdz.webp'],
    ['vox', 'Monument', 'MagicaVoxel', 'VOX', 'ios/vox.webp'],
    ['rhino3dm', 'Pistons', 'Rhino', '3DM', 'ios/pistons.webp'],
]

/** Fills each `[data-sample-chips]` element with one button per sample (class from the attribute value). */
export function renderSampleChips(root: ParentNode = document){
    root.querySelectorAll<HTMLElement>('[data-sample-chips]').forEach(container => {
        const className = container.dataset.sampleChips || 'chip'
        container.replaceChildren(...sampleChips.map(([key, label]) => {
            const b = document.createElement('button')
            b.type = 'button'
            b.id = 'btn-' + key
            b.className = className
            b.textContent = label
            b.title = 'Open a sample ' + label + ' file'
            return b
        }))
    })
}

export function initSamples(dispatch:(m: string)=>void){
    (Object.keys(sampleFiles) as (keyof typeof sampleFiles)[]).forEach((key)=>{
        document.getElementById('btn-' + key)?.addEventListener('click', ()=>{
            dispatch(sampleFiles[key])
        })
    })
    // more buttons for a sample than its chip (the iOS cards): data-sample="<key>"
    document.querySelectorAll<HTMLElement>('[data-sample]').forEach(el => {
        const url = sampleFiles[el.dataset.sample as keyof typeof sampleFiles]
        if (url) el.addEventListener('click', () => dispatch(url))
    })
}
