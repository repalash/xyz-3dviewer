/**
 * The app icon as an Icon Composer document, src-tauri/gen/apple/AppIcon.icon, from the icon's design
 * (src/assets/app-icon/3d-viewer-blue.svg: the robot arm on a blue drafting tile). `npm run tauri:ios:icons`.
 *
 * Xcode (26+) builds the icon from the .icon file (ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon, project.yml): iOS 26
 * draws its Liquid Glass edge and its dark, tinted and clear looks; older iOS gets flat images Xcode makes from it.
 * The design is one flat SVG; the document splits it the way Icon Composer wants:
 * - the fill: the tile's gradient (the SVG's tileColor), and for dark mode a deep version of the same blue;
 * - a layer with the drafting grid and the construction arc, and a layer with the arm, both without iOS glass (the
 *   arm keeps its own shading; glass on it washed the shading out);
 * - the SVG's drawn glass rim and reflections (its Liquid-glass group) are left out: iOS draws the real edge.
 * The format of icon.json isn't published by Apple; this is what Icon Composer itself writes (fill-specializations
 * as in the files it saves).
 */
import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import path from 'node:path'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..')
const svg = readFileSync(path.join(root, 'src/assets/app-icon/3d-viewer-blue.svg'), 'utf8')
const out = path.join(root, 'src-tauri/gen/apple/AppIcon.icon')
const find = (re, what) => {
    const m = svg.match(re)
    if (!m) throw new Error(`3d-viewer-blue.svg: no ${what}, update ios-icons.mjs`)
    return m
}
const head = svg.slice(0, svg.indexOf('</defs>') + '</defs>'.length)
const tile = find(/<linearGradient id="tileColor"[\s\S]*?<\/linearGradient>/, 'tileColor gradient')[0]
const stops = [...tile.matchAll(/stop-color="(#[0-9a-fA-F]{6})"/g)].map(m => m[1])
const grid = find(/<g opacity="[.\d]+" id="Drafting-grid">[\s\S]*?<\/g>/, 'Drafting-grid group')[0]
const arcAt = svg.indexOf('id="Construction-arc"'), armAt = svg.indexOf('<g id="Pedestal">')
if (arcAt < 0 || armAt < 0) throw new Error('3d-viewer-blue.svg: no Construction-arc or Pedestal group, update ios-icons.mjs')
const arc = svg.slice(svg.lastIndexOf('<g', arcAt), armAt)
const arm = svg.slice(armAt, svg.lastIndexOf('</svg>'))

const color = (hex) => 'extended-srgb:' + [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(5)).join(',') + ',1.00000'
const icon = {
    'fill-specializations': [
        {value: {'linear-gradient': stops.map(color)}},
        // dark mode: the same blue, deep, so the icon keeps its colour (with iOS's own dark fill the grid, which covers
        // only the right of the tile, showed as half a tile)
        {appearance: 'dark', value: {'linear-gradient': ['#22365a', '#142440'].map(color)}},
    ],
    groups: [ // front first
        {layers: [{'image-name': 'arm.svg', name: 'arm', glass: false}], shadow: {kind: 'neutral', opacity: 0.5}, translucency: {enabled: false, value: 0.3}, specular: true},
        {layers: [{'image-name': 'lines.svg', name: 'lines', glass: false}], shadow: {kind: 'none', opacity: 0}},
    ],
    'supported-platforms': {circles: ['watchOS'], squares: 'shared'},
}
rmSync(out, {recursive: true, force: true})
mkdirSync(path.join(out, 'Assets'), {recursive: true})
writeFileSync(path.join(out, 'Assets/lines.svg'), `${head}<g clip-path="url(#tileEdge)">${grid}</g>${arc}</svg>\n`)
writeFileSync(path.join(out, 'Assets/arm.svg'), `${head}${arm}</svg>\n`)
writeFileSync(path.join(out, 'icon.json'), JSON.stringify(icon, null, 2) + '\n')
console.log(`${path.relative(root, out)}: fill ${stops.join(' → ')}, layers arm and lines`)
