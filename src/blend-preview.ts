import type {Object3D} from 'threepipe'

/**
 * The preview image Blender stores in a .blend file (TEST block, read by the blend importer's onBlendLoad).
 * - If the loaded file has no visible geometry (some .blend files import empty), the image fills the view, so the
 *   preview shows what macOS's own QuickLook would show instead of nothing.
 * - In QuickLook it is also shown small in the top-left corner when the model did load.
 */
type BlendThumbnail = {width: number, height: number, data: Uint32Array}

/** Blender's eModifierType_Nodes (DNA_modifier_types.h). The importer does not evaluate Geometry Nodes yet. */
const MODIFIER_NODES = 57

let pending: HTMLCanvasElement | null = null
let onlyNodesMeshes = false
let shown: HTMLElement | null = null

/** Blender stores the image as RGBA rows from the bottom up; returns it upright on a canvas. */
function thumbnailToCanvas(t: BlendThumbnail) {
    const {width, height} = t
    const bytes = new Uint8ClampedArray(t.data.buffer, t.data.byteOffset, width * height * 4)
    const flipped = new Uint8ClampedArray(bytes.length)
    const row = width * 4
    for (let y = 0; y < height; y++) flipped.set(bytes.subarray(y * row, (y + 1) * row), (height - 1 - y) * row)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')!.putImageData(new ImageData(flipped, width, height), 0, 0)
    return canvas
}

/** Pass as the `onBlendLoad` load option. */
export function onBlendLoad(blend: {thumbnail?: BlendThumbnail, objects?: Record<string, any[]>}) {
    pending = blend.thumbnail && blend.thumbnail.width > 0 ? thumbnailToCanvas(blend.thumbnail) : null
    // every mesh object made by Geometry Nodes: the import shows only their base meshes, so the saved image is closer
    const meshes = (blend.objects?.Object ?? []).filter(o => o?.type === 1 && o.data) // OB_MESH
    onlyNodesMeshes = meshes.length > 0 && meshes.every(hasNodesModifier)
}

function hasNodesModifier(object: any) {
    let m = object.modifiers?.first, guard = 0
    while (m && guard++ < 256) {
        if ((m.modifier?.type ?? m.type) === MODIFIER_NODES) return true
        m = m.next
    }
    return false
}

export function hasGeometry(root: Object3D) {
    let found = false
    root.traverse((o: any) => {
        if (found || !o.visible) return
        const count = o.geometry?.attributes?.position?.count
        if ((o.isMesh || o.isPoints || o.isLine) && count > 0) found = true
    })
    return found
}

export function clearBlendPreview() {
    shown?.remove()
    shown = null
}

/**
 * Call after a model is added to the scene. Shows the pending .blend preview, if any, over the canvas container.
 * @returns true when the preview replaces an empty model
 */
export function showBlendPreview(container: HTMLElement, modelRoot: Object3D, quicklook: boolean) {
    clearBlendPreview()
    const canvas = pending
    pending = null
    if (!canvas) return false
    const empty = onlyNodesMeshes || !hasGeometry(modelRoot)
    if (!empty && !quicklook) return false
    canvas.className = empty ? 'blend-preview blend-preview-full' : 'blend-preview blend-preview-corner'
    canvas.title = 'Preview image saved in the .blend file'
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', canvas.title)
    container.appendChild(canvas)
    shown = canvas
    return empty
}
