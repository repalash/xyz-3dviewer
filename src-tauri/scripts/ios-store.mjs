/**
 * The iPhone app for the Teeny App Store (https://teeny-app-store.app.teenyapp.com): an .xcarchive with each part's
 * entitlements written in and a local signature. The store signs it for real, installs it on the invited devices
 * (Experiment) and sends it to TestFlight and the App Store when it is moved there.
 *
 *   npm run tauri:ios:store -- [out.xcarchive]          (on a Mac with Xcode and the .env of ios-build.mjs)
 *   node ~/.teeny-app-store/store.mjs submit <out.xcarchive> --app 3d-viewer --notes "…" --source <commit>
 *
 * The archive comes from `tauri ios build` (ios-build.mjs): Tauri's Xcode project builds its Rust part only while
 * that command runs, so the store's own `archive` command (plain xcodebuild) can't make it. The store's `entitle`
 * then writes the entitlements in, as the store asks for archives made by another tool.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {archivePath, iosBuild, sh} from './ios-build.mjs'

const out = path.resolve(process.argv[2] || 'build/3D Viewer.xcarchive')
if (fs.existsSync(out)) throw new Error(`${out} exists`)
// the store's command line, one file the store serves
const store = path.join(os.homedir(), '.teeny-app-store', 'store.mjs')
if (!fs.existsSync(store)) {
    fs.mkdirSync(path.dirname(store), {recursive: true})
    sh(`curl -fsSo "${store}" https://teeny-app-store.app.teenyapp.com/store.mjs`)
}

const {buildNumber} = iosBuild()
fs.mkdirSync(path.dirname(out), {recursive: true})
fs.cpSync(archivePath, out, {recursive: true, verbatimSymlinks: true})
sh(`node "${store}" entitle "${out}" --project src-tauri/gen/apple/xyz-3dviewer.xcodeproj`)
console.log(`${out}: build ${buildNumber}, for: node ${store} submit "${out}" --app 3d-viewer`)
