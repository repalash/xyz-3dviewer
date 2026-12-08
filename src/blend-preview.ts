import type {Object3D} from 'threepipe'
import {BLEND_THUMBNAIL_BYTES, blendThumbnailImageData, type BlendViewport, blendViewport, type BlendViewSettings, blendViewSettings, readBlendThumbnail} from '@threepipe/plugin-blend-importer'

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

/** The importer's preview image (rows bottom-up) on a canvas, upright. */
function thumbnailToCanvas(t: BlendThumbnail) {
    const canvas = document.createElement('canvas')
    canvas.width = t.width
    canvas.height = t.height
    canvas.getContext('2d')!.putImageData(blendThumbnailImageData(t), 0, 0)
    return canvas
}

let early: HTMLCanvasElement | null = null
let earlyPath = ''
let earlyToken = 0

/** The first bytes of a url: a Range request, and only the start of the body even if the server ignores Range. */
async function fetchStart(url: string) {
    const res = await fetch(url, {headers: {Range: `bytes=0-${BLEND_THUMBNAIL_BYTES - 1}`}})
    if (!res.ok || !res.body) return null
    const reader = res.body.getReader()
    const out = new Uint8Array(BLEND_THUMBNAIL_BYTES)
    let length = 0
    while (length < out.length) {
        const {done, value} = await reader.read()
        if (done) break
        const n = Math.min(value.length, out.length - length)
        out.set(value.subarray(0, n), length)
        length += n
    }
    reader.cancel().catch(() => {})
    return out.subarray(0, length)
}

/**
 * While a .blend is loading: reads only the preview image from the start of the file (blend-importer
 * readBlendThumbnail) and shows it under the spinner, so a big file shows something at once. Replaced when the
 * model is added (showBlendPreview); kept when the load fails, since the image is all there is then.
 */
export async function showEarlyBlendPreview(container: HTMLElement, source: Blob | string, path: string): Promise<boolean> {
    if (!isBlendPath(path)) return false
    if (path === earlyPath) return false // the same load, seen from two places (loadModel and the importer's event)
    earlyPath = path
    const token = ++earlyToken
    try {
        const bytes = typeof source === 'string' ? await fetchStart(source) : new Uint8Array(await source.slice(0, BLEND_THUMBNAIL_BYTES).arrayBuffer())
        const thumbnail = bytes && readBlendThumbnail(bytes)
        if (!thumbnail || token !== earlyToken || shown) return false
        early?.remove()
        early = thumbnailToCanvas(thumbnail)
        early.className = 'blend-preview blend-preview-full blend-preview-loading'
        early.title = 'Preview image saved in the .blend file'
        early.setAttribute('role', 'img')
        early.setAttribute('aria-label', early.title)
        container.appendChild(early)
        return true
    } catch { /* the full load reports problems */ }
    return false
}

export const isBlendPath = (path: string) => /\.blend$/i.test(path.replace(/[?#].*$/, ''))

/**
 * Shows the preview images of the local .blend files in `files` and waits until the page has painted them, then returns
 * whether any was shown. QuickLook reveals the page then (main.ts), and the import, which parses the file in one go on
 * the main thread, starts after the preview is on screen.
 */
export async function showBlendPreviewsFirst(container: HTMLElement, files: Iterable<[string, Blob]>) {
    let shown = false
    for (const [path, file] of files) if (isBlendPath(path)) shown = await showEarlyBlendPreview(container, file, path) || shown
    if (shown) await nextPaint()
    return shown
}

// after the next frame is painted (two animation frames); not longer than 200 ms, rAF doesn't run in a hidden page
function nextPaint() {
    return new Promise<void>(resolve => {
        const timer = setTimeout(resolve, 200)
        requestAnimationFrame(() => requestAnimationFrame(() => {
            clearTimeout(timer)
            resolve()
        }))
    })
}

function clearEarlyPreview() {
    early?.remove()
    early = null
    earlyPath = ''
    earlyToken++
}

/** Pass as the `onBlendLoad` load option. */
let pendingView: BlendViewSettings | undefined
let pendingViewport: BlendViewport | undefined

/**
 * Blender's color management for the .blend just loaded (view transform, exposure, as the nearest three.js tone
 * mapping), once: main.ts applies it to the TonemapPlugin when the model is added. Lights come in Blender's units
 * (blend-importer lightUnits 'blender'), so with this the picture matches Blender's.
 */
export function takeBlendViewSettings() {
    const v = pendingView
    pendingView = undefined
    return v
}

/** The 3D viewport the .blend just loaded was saved with (the view Blender opens it with), once: main.ts moves its camera there. */
export function takeBlendViewport() {
    const v = pendingViewport
    pendingViewport = undefined
    return v
}

export function onBlendLoad(blend: {thumbnail?: BlendThumbnail, objects?: Record<string, any[]>}) {
    pending = blend.thumbnail && blend.thumbnail.width > 0 ? thumbnailToCanvas(blend.thumbnail) : null
    pendingView = blend.objects ? blendViewSettings(blend as any) : undefined
    pendingViewport = blend.objects ? blendViewport(blend as any) : undefined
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
    clearEarlyPreview()
}

/**
 * Call after a model is added to the scene. Shows the pending .blend preview, if any, over the canvas container.
 * @returns true when the preview replaces an empty model
 */
export function showBlendPreview(container: HTMLElement, modelRoot: Object3D, quicklook: boolean) {
    shown?.remove()
    shown = null
    clearEarlyPreview() // the model is here: the image shown while loading goes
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
