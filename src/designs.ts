import {Design, pickDesign} from './analytics.ts'
import {renderSampleChips} from './sample-files.ts'
import {mountIosLayout} from './ios-layout.ts'

/**
 * The drop screen has three designs (index.html, <template id="design-a|b|c">) for an anonymous A/B test.
 * mountDesign() picks one (analytics.ts), puts its markup into #canvas-overlay and sets `html[data-design]`, which
 * scopes the design's css (src/designs.css). Call it before looking up any drop-screen element: every design has
 * the same element ids (choose-file-button, enter-url-button, download-button-mac/win, btn-<sample>).
 */
export function mountDesign(iosApp = false): Design {
    const design = pickDesign(iosApp)
    const overlay = document.getElementById('canvas-overlay')!
    const template = document.getElementById('design-' + design) as HTMLTemplateElement
    overlay.replaceChildren(template.content.cloneNode(true))
    document.documentElement.dataset.design = design
    renderSampleChips(overlay)
    if (design === 'a') drawWires(overlay)
    if (design === 'b') drawViewport(overlay)
    if (design === 'ios') mountIosLayout(overlay)
    trackDragging(document.getElementById('webgi-canvas-container')!)
    return design
}

/** Redraws when the element changes size, which includes the overlay being shown again after a model is closed. */
function onResize(el: Element, draw: () => void) {
    new ResizeObserver(() => draw()).observe(el)
    document.fonts?.ready.then(draw)
}

function line(cls: string, a: number[], b: number[]) {
    return `<line class="${cls}" x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"/>`
}

/** Design A: curved wires from each output port to the matching input port of the viewer node. */
function drawWires(root: HTMLElement) {
    const graph = root.querySelector<HTMLElement>('.da-graph')!
    const svg = root.querySelector<SVGSVGElement>('.da-wires')!
    const draw = () => {
        const g = graph.getBoundingClientRect()
        const center = (el: Element) => {
            const r = el.getBoundingClientRect()
            return [r.left + r.width / 2 - g.left, r.top + r.height / 2 - g.top]
        }
        const outs = [...graph.querySelectorAll('.port.out')]
        const ins = [...graph.querySelectorAll('.port.in')]
        svg.innerHTML = outs.map((o, i) => {
            if (!ins[i] || !(o as HTMLElement).offsetParent) return ''
            const [x1, y1] = center(o), [x2, y2] = center(ins[i])
            const dx = Math.max(24, (x2 - x1) / 2)
            return `<path d="M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}"/>`
        }).join('')
    }
    onResize(graph, draw)
}

/**
 * Design B: an empty 3D viewport. A floor grid in perspective that fades to the horizon, the two floor axes, and a
 * dashed bounding box where the model will appear. In two columns the box sits under the samples card and right of
 * the headline column (so no card covers it); in one column it sits between the headline and the samples card.
 */
function drawViewport(root: HTMLElement) {
    const stage = root.querySelector<HTMLElement>('.db-root')!
    const svg = root.querySelector<SVGSVGElement>('.db-scene')!
    const tag = root.querySelector<HTMLElement>('.db-tag')!
    const hero = root.querySelector<HTMLElement>('.db-hero')!
    const actions = root.querySelector<HTMLElement>('.db-actions')!
    const samples = root.querySelector<HTMLElement>('.db-samples')!
    const draw = () => {
        const W = stage.clientWidth, H = stage.clientHeight
        if (!W || !H) return
        const wide = W >= 760
        const s = stage.getBoundingClientRect()
        const rect = (el: HTMLElement) => {
            const r = el.getBoundingClientRect()
            return {top: r.top - s.top, bottom: r.bottom - s.top, left: r.left - s.left, right: r.right - s.left}
        }
        const heroR = rect(hero), samplesR = rect(samples), actionsR = rect(actions)
        // the horizon sits just under the buttons; in one column the floor ends above the samples card
        const horizon = wide ? Math.max(H * .36, actionsR.bottom + 32) : heroR.bottom + 24
        const base = wide ? H - Math.max(H * .1, 40) : samplesR.top - 32
        // in two columns the box (and its tag above it) stays under the samples card
        const room = wide ? base - (samplesR.bottom + 64) : base - horizon
        const boxPx = Math.min(wide ? 168 : 120, (base - horizon) * (wide ? .6 : .5), room)
        if (base - horizon < 80 || boxPx < 48) { svg.innerHTML = ''; tag.style.display = 'none'; return }
        const f = H * 1.2, camH = 6
        const Zb = f * camH / (base - horizon) // depth that puts the base of the box on `base`
        const camX = -Zb * (wide ? .22 : .16)
        // centre of the box: right of the headline column (and its Mac card) in two columns
        const boxX = wide ? Math.max(W * .66, heroR.right + 48 + boxPx) : W * .5
        const cx = boxX + f * camX / Zb
        const P = (X: number, Y: number, Z: number) => [cx + f * (X - camX) / Z, horizon + f * (camH - Y) / Z]
        let grid = ''
        for (let x = -80; x <= 80; x += 2) grid += line(x === 0 ? 'axis-z' : 'grid', P(x, 0, 6), P(x, 0, 400))
        for (let z = 6; z <= 400; z += (z < 60 ? 2 : 6)) grid += line('grid', P(-200, 0, z), P(200, 0, z))
        grid += line('axis-x', P(-200, 0, Zb), P(200, 0, Zb))

        const size = Zb * boxPx / f
        const z0 = Zb - size / 2, x0 = -size / 2
        const v: number[][] = []
        for (const y of [0, size]) for (const [x, z] of [[x0, z0], [x0 + size, z0], [x0 + size, z0 + size], [x0, z0 + size]]) v.push(P(x, y, z))
        const face = (ids: number[], cls: string) => `<path class="${cls}" d="M${ids.map(i => v[i].map(n => n.toFixed(1)).join(' ')).join(' L')} Z"/>`
        let box = face([4, 5, 6, 7], 'face-top') + face([0, 1, 5, 4], 'face-front') + face([0, 3, 7, 4], 'face-side')
        const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]
        box += edges.map(([a, b]) => line('box', v[a], v[b])).join('')
        box += v.map(p => `<rect class="handle" x="${(p[0] - 3.5).toFixed(1)}" y="${(p[1] - 3.5).toFixed(1)}" width="7" height="7" rx="1.5"/>`).join('')

        // the tag: up and to the right of the box, or straight above it when there is no room on the right
        let leader = ''
        tag.style.display = wide ? '' : 'none'
        if (wide) {
            const tw = tag.offsetWidth, th = tag.offsetHeight
            const corner = v[6]
            let tx = corner[0] + 56, ty = corner[1] - 40, left = tx + 4
            if (left + tw > W - 16) {
                const topMid = [(v[4][0] + v[6][0]) / 2, Math.min(v[6][1], v[7][1])]
                tx = topMid[0]; ty = topMid[1] - 36; left = tx - tw / 2
                leader = `<polyline class="lead" points="${topMid[0]},${topMid[1]} ${tx},${ty}"/>`
            } else {
                leader = `<polyline class="lead" points="${corner[0]},${corner[1]} ${tx - 12},${ty} ${tx},${ty}"/>`
            }
            tag.style.transform = `translate(${left.toFixed(1)}px, ${(ty - th / 2).toFixed(1)}px)`
        }

        svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
        svg.innerHTML = `<defs><linearGradient id="db-fade" x1="0" y1="${horizon}" x2="0" y2="${H}" gradientUnits="userSpaceOnUse">
<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff"/></linearGradient>
<mask id="db-mask"><rect width="${W}" height="${H}" fill="url(#db-fade)"/></mask></defs>
<g mask="url(#db-mask)">${grid}</g><g class="db-box">${box}${leader}</g>`
    }
    onResize(stage, draw)
}

/** Sets `is-dragging` on the drop target while a file is dragged over the page, for each design's drop feedback. */
function trackDragging(el: HTMLElement) {
    let depth = 0
    const set = (on: boolean) => el.classList.toggle('is-dragging', on)
    el.addEventListener('dragenter', (e) => {
        if (!e.dataTransfer?.types.includes('Files')) return
        depth++
        set(true)
    })
    el.addEventListener('dragleave', () => {
        depth = Math.max(0, depth - 1)
        if (!depth) set(false)
    })
    el.addEventListener('drop', () => {
        depth = 0
        set(false)
    })
}
