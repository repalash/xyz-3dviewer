/**
 * The iOS app icons, from the app icon (src/assets/app-icon.svg), into the Xcode project's AppIcon.appiconset
 * (src-tauri/gen/apple, made by `npm run tauri:ios:init`). Run with `npm run tauri:ios:icons`.
 *
 * 1. The SVG's square is rendered full bleed at 1024 px, without its rounded corners and drop shadow: iOS masks
 *    the corners itself, and an icon must not be transparent.
 * 2. `tauri icon` makes every iOS size and writes them into the appiconset (it does when gen/apple is next to its
 *    output folder); the desktop icons it also makes go to a scratch folder, so the Mac icons stay as they are.
 * 3. The alpha channel is removed: App Store Connect rejects an app icon that has one, even fully opaque, and
 *    tauri icon writes RGBA.
 */
import sharp from 'sharp'
import {execFileSync} from 'node:child_process'
import {existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..')
const appiconset = path.join(root, 'src-tauri/gen/apple/Assets.xcassets/AppIcon.appiconset')
if (!existsSync(appiconset)) {
    console.error('No iOS project: run `npm run tauri:ios:init` first.')
    process.exit(1)
}

let svg = readFileSync(path.join(root, 'src/assets/app-icon.svg'), 'utf8')
const swap = (from, to) => {
    if (!svg.includes(from)) throw new Error('app-icon.svg changed, update ios-icons.mjs: ' + from)
    svg = svg.replace(from, to)
}
swap('<svg width="527" height="526" viewBox="0 0 527 526"', '<svg width="1024" height="1024" viewBox="5.5957 5 512 512"')
swap('<g filter="url(#filter0_d_1766_153)">', '<g>') // the drop shadow around the square
swap('<rect x="5.5957" y="5" width="512" height="512" rx="112.64"', '<rect x="5.5957" y="5" width="512" height="512" rx="0"')

const tmp = mkdtempSync(path.join(tmpdir(), 'ios-icons-'))
try {
    const source = path.join(tmp, 'ios-icon.png')
    await sharp(Buffer.from(svg), {density: 300}).resize(1024, 1024).flatten({background: '#ffffff'}).png().toFile(source)
    // -o: a scratch folder inside src-tauri, so tauri icon finds ../gen/apple next to it
    const scratch = path.join(root, 'src-tauri/icons-ios-tmp')
    try {
        execFileSync('npx', ['tauri', 'icon', source, '-o', scratch], {cwd: root, stdio: 'inherit'})
    } finally {
        rmSync(scratch, {recursive: true, force: true})
    }
} finally {
    rmSync(tmp, {recursive: true, force: true})
}

const pngs = readdirSync(appiconset).filter(f => f.endsWith('.png'))
for (const f of pngs) {
    const file = path.join(appiconset, f)
    writeFileSync(file, await sharp(readFileSync(file)).removeAlpha().png().toBuffer())
}
console.log(`iOS icons: ${pngs.length} PNGs in ${path.relative(root, appiconset)}, without alpha`)
