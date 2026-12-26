/**
 * The iPhone app for the Teeny App Store: an unsigned .xcarchive with each part's entitlements written in. The store
 * signs it, installs it on the invited devices (Experiment) and sends it to TestFlight and the App Store when it is
 * moved there. On a Mac with Xcode: npm run tauri:ios:store -- [out.xcarchive], then from any machine signed in to the
 * store: node ~/.teeny-app-store/store.mjs submit <out.xcarchive> --app 3d-viewer --notes "…" --source <commit>
 *
 * The build number is the branch's commit count, as in ios-release.mjs (CFBundleVersion <version>.<count>), or
 * IOS_BUILD_NUMBER. `tauri ios build` writes it into the Info.plists while it builds; here the archive is made by
 * xcodebuild (the store's `archive` command, CODE_SIGNING_ALLOWED=NO), so this script writes it and puts the files
 * back after. The Xcode project builds the Rust part itself (tauri ios xcode-script); the web part is built first.
 */
import {execFileSync, execSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const sh = (cmd, args) => execFileSync(cmd, args, {stdio: 'inherit'})
const out = path.resolve(process.argv[2] || 'build/3D Viewer.xcarchive')
const version = JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json', 'utf8')).version
const number = process.env.IOS_BUILD_NUMBER || execSync('git rev-list --count HEAD').toString().trim()
const plists = ['src-tauri/gen/apple/xyz-3dviewer_iOS/Info.plist', 'src-tauri/gen/apple/QuickLook/Info.plist']

// the store's command line, one file that the store serves (https://teeny-app-store.app.teenyapp.com)
const store = path.join(os.homedir(), '.teeny-app-store', 'store.mjs')
if (!fs.existsSync(store)) {
    fs.mkdirSync(path.dirname(store), {recursive: true})
    sh('curl', ['-fsSo', store, 'https://teeny-app-store.app.teenyapp.com/store.mjs'])
}
if (fs.existsSync(out)) throw new Error(`${out} exists`)
fs.mkdirSync(path.dirname(out), {recursive: true})

sh('npm', ['run', 'tauri:js:build'])
const kept = plists.map(p => fs.readFileSync(p))
try {
    for (const p of plists) sh('plutil', ['-replace', 'CFBundleVersion', '-string', `${version}.${number}`, p])
    sh('node', [store, 'archive', '--project', 'src-tauri/gen/apple/xyz-3dviewer.xcodeproj', '--scheme', 'xyz-3dviewer_iOS', '--out', out])
} finally {
    plists.forEach((p, i) => fs.writeFileSync(p, kept[i]))
}
console.log(`${out}: ${version} (${version}.${number})`)
