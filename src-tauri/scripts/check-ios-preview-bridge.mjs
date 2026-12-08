// Syntax-checks the JavaScript the iOS Quick Look extension injects into its page (pageBridge in
// gen/apple/QuickLook/PreviewViewController.swift), as Swift's string literal produces it: a broken bridge leaves
// the page without window.quicklook, and the preview shows the website instead of the model. Run by ios-release.mjs.
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const file = new URL('../gen/apple/QuickLook/PreviewViewController.swift', import.meta.url)
const swift = readFileSync(file, 'utf8')
const start = swift.indexOf('private static let pageBridge = """')
if (start < 0) throw new Error('check-ios-preview-bridge: pageBridge not found in ' + file.pathname)
const bodyStart = swift.indexOf('\n', start) + 1
const body = swift.slice(bodyStart, swift.indexOf('"""', bodyStart))
// Swift's escapes in a non-raw string literal, and its interpolations replaced by a string
const js = body
    .replace(/\\\(([^)]*)\)/g, 'interpolated')
    .replace(/\\(.)/g, (m, c) => ({'\\': '\\', 'n': '\n', 't': '\t', 'r': '\r', '"': '"', "'": "'", '0': '\0'})[c] ?? m)
try {
    new vm.Script(js, {filename: 'pageBridge.js'})
} catch (e) {
    console.error('check-ios-preview-bridge: the injected script does not parse:\n' + e.stack)
    process.exit(1)
}
console.log('check-ios-preview-bridge: ok')
