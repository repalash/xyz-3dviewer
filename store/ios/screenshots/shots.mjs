// Store screenshots for every platform: node store/ios/screenshots/shots.mjs <page url> <out dir>
// iphone (6.9", 1320x2868) and ipad (13", 2064x2752) of the iOS layout, mac (Mac App Store, 2880x1800) of the Mac app's
// page in a Mac window, web (1280x800, the Chrome Web Store's size) of 3dviewer.dev in a browser window. One story on
// all of them; the Teeny App Store keeps each platform's set (ios: iphone then ipad), for the stores' submissions.
// Run on a Mac (Apple's system font, a real GPU) against the built page (npm run tauri:js:build, dist/ served over
// http) with Playwright: PW_CORE=<path to playwright-core> if it isn't installed here, PW_EXE=<a Chromium> if its browser isn't.
// 1. previews of the models shown on the start screen (transparent, cropped), 2. the app's screens at device size with
// the safe areas and a status bar, the camera placed by the script (?screenshot), 3. the store frames: each screen in
// a device frame under a headline, at Apple's sizes. Edit SHOTS below to change what is shown.
import {mkdirSync, writeFileSync, readFileSync, existsSync} from 'node:fs'
import {createRequire} from 'node:module'
const require = createRequire(import.meta.url)
const {chromium} = require(process.env.PW_CORE || 'playwright-core')

const [base, out] = [process.argv[2], process.argv[3] || 'store-screenshots']
const KHRONOS = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/'
// models for the start screen's hero and sample cards: [name, format, badge, url]
const FEATURED = [
    ['Flight Helmet', 'glTF', 'GLTF', KHRONOS + 'FlightHelmet/glTF/FlightHelmet.gltf'],
    ['Antique Camera', 'glTF Binary', 'GLB', KHRONOS + 'AntiqueCamera/glTF-Binary/AntiqueCamera.glb'],
    ['Sheen Chair', 'glTF Binary', 'GLB', KHRONOS + 'SheenChair/glTF-Binary/SheenChair.glb'],
    ['Toy Car', 'glTF Binary', 'GLB', KHRONOS + 'ToyCar/glTF-Binary/ToyCar.glb'],
    ['Lantern', 'glTF Binary', 'GLB', KHRONOS + 'Lantern/glTF-Binary/Lantern.glb'],
    ['Water Bottle', 'glTF Binary', 'GLB', KHRONOS + 'WaterBottle/glTF-Binary/WaterBottle.glb'],
]
// the screens: headline, subline, what to open, the camera (azimuth and elevation in degrees, fill: the model's share
// of the narrower side), appearance
const SHOTS = [
    {id: '1-start', title: 'Open any 3D file', sub: 'GLB, Blender, USDZ, STL and 27 more', appearance: 'light'},
    {id: '2-model', title: 'Every detail, up close', sub: 'Spin it, zoom in, look around', appearance: 'dark',
        model: KHRONOS + 'FlightHelmet/glTF/FlightHelmet.gltf', camera: {az: 28, el: 12, fill: 0.9, lift: 0.04}},
    {id: '3-blender', title: 'No Blender needed', sub: '.blend files open at their saved view', appearance: 'light',
        model: 'ToyCar.blend'},
    {id: '4-cad', title: 'CAD files too', sub: 'STEP, IGES and BREP. Share as STL to print', appearance: 'light',
        model: 'https://files.threepipe.org/a/0ebf5528b680f8f1/nist_ctc_02_asme1_rc.stp', camera: {az: 40, el: 28, fill: 0.92}},
    // a screen the page can't make: Quick Look in the Files app, taken in the iOS simulator (idb screenshot). The
    // iPhone one is kept next to this script (raw-5-quicklook-iphone.png); a newer one in <out>/<device>/raw-5-quicklook.png
    // wins. Framed only where one exists (on the Mac it would be Quick Look in Finder, from the Mac app)
    {id: '5-quicklook', title: 'Previews right in Files', sub: 'See a 3D file before you open it', appearance: 'light', taken: true},
]
const DEVICES = {
    iphone: {viewport: {width: 440, height: 956}, scale: 3, insets: {top: 62, bottom: 34, left: 0, right: 0}, frame: [1320, 2868], radius: 55},
    ipad: {viewport: {width: 1032, height: 1376}, scale: 2, insets: {top: 24, bottom: 20, left: 0, right: 0}, frame: [2064, 2752], radius: 18},
    // the desktop page (design a, the Mac app's) in a window: the Mac app's leaves out what only the website has
    mac: {viewport: {width: 1440, height: 900}, scale: 2, frame: [2880, 1800], desktop: 'mac'},
    web: {viewport: {width: 1280, height: 800}, scale: 2, frame: [1280, 800], desktop: 'web'},
}

// the status bar (and on iPhone the Dynamic Island), which a browser page doesn't have
const STATUS_BAR = (dark, island) => (island ? `<div style="position:fixed;z-index:10000;top:11px;left:50%;transform:translateX(-50%);width:125px;height:37px;border-radius:19px;background:#000"></div>` : '') + `<div id="fake-status" style="position:fixed;z-index:9999;top:0;left:0;right:0;height:54px;display:flex;align-items:center;
  justify-content:space-between;padding:6px 34px 0 50px;font:600 17px -apple-system,system-ui;color:${dark ? '#fff' : '#000'};pointer-events:none">
  <span>9:41</span><span style="display:flex;gap:6px;align-items:center">
  <svg width="19" height="12" viewBox="0 0 19 12"><g fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="6" width="3" height="6" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></g></svg>
  <svg width="17" height="12" viewBox="0 0 17 12"><path d="M8.5 2.5c2.4 0 4.6.9 6.2 2.5l1.3-1.3A10.6 10.6 0 0 0 8.5.6 10.6 10.6 0 0 0 1 3.7l1.3 1.3a8.7 8.7 0 0 1 6.2-2.5zm0 3.6c1.4 0 2.7.5 3.7 1.5l1.3-1.3a7 7 0 0 0-10 0l1.3 1.3a5.2 5.2 0 0 1 3.7-1.5zm0 3.6-2.4 2.3 2.4 0 2.4 0z" fill="currentColor"/></svg>
  <svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2.5" fill="currentColor"/><path d="M25 4.5v4a2 2 0 0 0 0-4z" fill="currentColor" opacity=".4"/></svg></span></div>`

// PW_EXE: a browser to use when Playwright's own build isn't installed
const browser = await chromium.launch(process.env.PW_EXE ? {executablePath: process.env.PW_EXE} : {})
mkdirSync(out + '/thumbs', {recursive: true})

async function page(device, appearance) {
    const d = DEVICES[device]
    const ctx = await browser.newContext({viewport: d.viewport, deviceScaleFactor: d.scale, isMobile: !d.desktop, hasTouch: !d.desktop,
        colorScheme: appearance, userAgent: d.desktop
            ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'
            : 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'})
    await ctx.addInitScript((a) => { localStorage.appearance = a }, appearance)
    const p = await ctx.newPage()
    p.on('pageerror', e => console.log('pageerror', e.message))
    if (!d.desktop) {
        const cdp = await ctx.newCDPSession(p)
        await cdp.send('Emulation.setSafeAreaInsetsOverride', {insets: d.insets})
    }
    return p
}
const designOf = (device) => DEVICES[device].desktop ? 'a' : 'ios'

const waitModel = (p) => p.waitForFunction(() => document.documentElement.classList.contains('has-model'), null, {timeout: 240000})

// the camera: around the model's bounding sphere, at an azimuth and elevation, so the sphere fills `fill` of the narrower view
async function placeCamera(p, {az, el, fill, lift = 0}) {
    await p.evaluate(({az, el, fill, lift}) => {
        const v = window.viewer, cam = v.scene.mainCamera
        const box = v.scene.getModelBounds(true)
        const center = box.getCenter(cam.position.clone()), r = box.getSize(cam.position.clone()).length() / 2
        const vfov = cam.fov * Math.PI / 180, hfov = 2 * Math.atan(Math.tan(vfov / 2) * cam.aspect)
        const dist = r / Math.sin(Math.min(vfov, hfov) / 2) / fill
        const a = az * Math.PI / 180, e = el * Math.PI / 180
        const dir = cam.position.clone().set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
        center.y += lift * r * 2
        cam.position.copy(center).addScaledVector(dir, dist)
        cam.target.copy(center)
        cam.setDirty()
    }, {az, el, fill, lift})
}

// 1. previews: each model alone on a transparent page, cropped to its pixels
for (const [name, , , url] of FEATURED) {
    const p = await page('iphone', 'light')
    await p.goto(`${base}?design=ios&screenshot&m=${encodeURIComponent(url)}`, {waitUntil: 'domcontentloaded'})
    await waitModel(p); await p.waitForTimeout(1500)
    await placeCamera(p, {az: 30, el: 15, fill: 0.95})
    await p.addStyleTag({content: 'html, body, #canvas-overlay, #webgi-canvas-container { background: transparent !important } #ios-model-top, #ios-toolbar, #load-report, .top-bar { display: none !important }'})
    await p.waitForTimeout(2500)
    const png = await p.screenshot({omitBackground: true})
    const cropped = await p.evaluate(async (b64) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode()
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
        const g = c.getContext('2d'); g.drawImage(img, 0, 0)
        const {data} = g.getImageData(0, 0, c.width, c.height)
        let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
        const side = Math.round(Math.max(x1 - x0, y1 - y0) * 1.08), o = document.createElement('canvas'); o.width = o.height = 480
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
        o.getContext('2d').drawImage(c, cx - side / 2, cy - side / 2, side, side, 0, 0, 480, 480)
        return o.toDataURL('image/png').split(',')[1]
    }, png.toString('base64'))
    writeFileSync(`${out}/thumbs/${name.replace(/ /g, '-')}.png`, Buffer.from(cropped, 'base64'))
    console.log('thumb', name)
    await p.context().close()
}

// 2. the app's screens
const thumb = (name) => 'data:image/png;base64,' + readFileSync(`${out}/thumbs/${name.replace(/ /g, '-')}.png`).toString('base64')
for (const device of Object.keys(DEVICES)) {
    mkdirSync(`${out}/${device}`, {recursive: true})
    for (const shot of SHOTS) {
        if (shot.taken) continue
        const p = await page(device, shot.appearance), desktop = DEVICES[device].desktop
        await p.goto(`${base}?design=${designOf(device)}&screenshot${shot.model ? '&m=' + encodeURIComponent(shot.model) : ''}`, {waitUntil: 'domcontentloaded'})
        if (desktop === 'mac') await p.addStyleTag({content: '.web-only { display: none !important }'})
        if (shot.model) {
            await waitModel(p); await p.waitForTimeout(2500)
            if (shot.camera) await placeCamera(p, shot.camera)
            await p.waitForTimeout(4000)
        } else if (desktop) {
            await p.waitForSelector('#choose-file-button'); await p.waitForTimeout(2500)
        } else {
            await p.waitForSelector('.ios-card'); await p.waitForTimeout(2000)
            // the start screen with the models above in the hero and the sample cards
            await p.evaluate((items) => {
                const hero = [...document.querySelectorAll('.ios-hero-art img')]
                hero.forEach((img, i) => { img.src = items[i][3] })
                document.querySelectorAll('.ios-card').forEach((card, i) => {
                    const it = items[i % items.length]
                    card.querySelector('img').src = it[3]
                    card.querySelector('.ios-badge').textContent = it[2]
                    card.querySelector('.ios-card-name').textContent = it[0]
                    card.querySelector('.ios-card-format').textContent = it[1]
                })
            }, FEATURED.map(([n, f, b]) => [n, f, b, thumb(n)]))
            await p.waitForTimeout(800)
        }
        if (!desktop) await p.evaluate((html) => document.body.insertAdjacentHTML('beforeend', html), STATUS_BAR(shot.appearance === 'dark', device === 'iphone'))
        await p.screenshot({path: `${out}/${device}/raw-${shot.id}.png`})
        console.log('screen', device, shot.id)
        await p.context().close()
    }
}

// 3. the store frames
// a desktop screen in a window under the headline: the Mac app's title bar, or a browser's with 3dviewer.dev
function desktopFrame(d, shot, raw) {
    const [W, H] = d.frame, u = H / 1800 // sizes in a 2880x1800 frame
    // the window fills the height under the headline (about 400 of 1800), at the screen's shape
    const bar = 56 * u, winW = Math.min(W * 0.84, (H - 400 * u - bar) * d.viewport.width / d.viewport.height), dark = shot.appearance === 'dark'
    const lights = `<span style="display:flex;gap:${16 * u}px">${['#ff5f57', '#febc2e', '#28c840'].map(c => `<i style="width:${24 * u}px;height:${24 * u}px;border-radius:50%;background:${c};display:block"></i>`).join('')}</span>`
    const middle = d.desktop === 'web'
        ? `<span style="flex:1;display:flex;justify-content:center"><span style="width:42%;height:${36 * u}px;border-radius:${10 * u}px;background:${dark ? '#3a3a3c' : '#e8e8ea'};display:flex;align-items:center;justify-content:center;font-size:${22 * u}px;color:${dark ? '#ddd' : '#333'}">3dviewer.dev</span></span>`
        : `<span style="flex:1;text-align:center;font-weight:600;font-size:${24 * u}px;color:${dark ? '#ddd' : '#333'}">3D Viewer</span>`
    return `<html><body style="margin:0;width:${W}px;height:${H}px;overflow:hidden;
      background:linear-gradient(160deg,#ffe3ec 0%,#fff1d6 45%,#d9ebff 100%);font-family:-apple-system,'SF Pro Display',system-ui;
      display:flex;flex-direction:column;align-items:center;-webkit-font-smoothing:antialiased">
      <div style="margin-top:${H * 0.05}px;text-align:center">
        <div style="font-weight:700;font-size:${92 * u}px;line-height:1.08;letter-spacing:-0.02em;color:#111">${shot.title}</div>
        <div style="margin-top:${14 * u}px;font-weight:500;font-size:${44 * u}px;color:#55555c">${shot.sub}</div>
      </div>
      <div style="margin-top:${H * 0.045}px;width:${winW}px;border-radius:${22 * u}px;overflow:hidden;
        box-shadow:0 ${30 * u}px ${90 * u}px rgba(0,0,0,.28),0 0 0 ${1.5 * u}px rgba(0,0,0,.12);background:${dark ? '#1f1f21' : '#f6f6f7'}">
        <div style="height:${bar}px;display:flex;align-items:center;gap:${20 * u}px;padding:0 ${24 * u}px">${lights}${middle}<span style="width:${104 * u}px"></span></div>
        <img src="${raw}" style="display:block;width:100%">
      </div></body></html>`
}
for (const [device, d] of Object.entries(DEVICES)) {
    const [W, H] = d.frame
    const p = await (await browser.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 1})).newPage()
    for (const shot of SHOTS) {
        let raw
        const kept = new URL(`./raw-${shot.id}-${device}.png`, import.meta.url) // a taken screen kept in the repo
        const file = existsSync(`${out}/${device}/raw-${shot.id}.png`) ? `${out}/${device}/raw-${shot.id}.png` : shot.taken && existsSync(kept) ? kept : null
        if (!file) continue
        raw = 'data:image/png;base64,' + readFileSync(file).toString('base64')
        if (d.desktop) {
            await p.setContent(desktopFrame(d, shot, raw))
            await p.waitForTimeout(300)
            await p.screenshot({path: `${out}/${device}/${shot.id}.png`})
            console.log('frame', device, shot.id)
            continue
        }
        const ipad = device === 'ipad'
        const screenW = ipad ? W * 0.80 : W * 0.78
        await p.setContent(`<html><body style="margin:0;width:${W}px;height:${H}px;overflow:hidden;
          background:linear-gradient(160deg,#ffe3ec 0%,#fff1d6 45%,#d9ebff 100%);font-family:-apple-system,'SF Pro Display',system-ui;
          display:flex;flex-direction:column;align-items:center;-webkit-font-smoothing:antialiased">
          <div style="margin-top:${H * 0.055}px;text-align:center;padding:0 ${W * 0.07}px">
            <div style="font-weight:700;font-size:${W * (ipad ? 0.05 : 0.082)}px;line-height:1.08;letter-spacing:-0.02em;color:#111">${shot.title}</div>
            <div style="margin-top:${H * 0.012}px;font-weight:500;font-size:${W * (ipad ? 0.026 : 0.042)}px;color:#55555c">${shot.sub}</div>
          </div>
          <div style="margin-top:${H * 0.04}px;width:${screenW}px;padding:${W * 0.012}px;border-radius:${d.radius * W / d.viewport.width * 1.06}px;
            background:#111;box-shadow:0 ${W * 0.02}px ${W * 0.06}px rgba(0,0,0,.25)">
            <img src="${raw}" style="display:block;width:100%;border-radius:${d.radius * W / d.viewport.width * 0.96}px">
          </div></body></html>`)
        await p.waitForTimeout(300)
        await p.screenshot({path: `${out}/${device}/${shot.id}.png`})
        console.log('frame', device, shot.id)
    }
    await p.context().close()
}
await browser.close()
