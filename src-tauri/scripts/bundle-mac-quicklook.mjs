import process from 'node:process'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import {Default3DUtis, SupportedExtensions, SystemUtis} from "./supported-extensions.mjs";
import {initDir, sh, replacePlistValues} from "../../scripts/utils.mjs";
import {identifier, utisPrefix} from "./mac-consts.js";

const name = '3D Model Previewer'

initDir()

function run() {
    // if not mac return
    if (os.platform() !== 'darwin') {
        console.log('skipping quicklook, not mac')
        return
    }

    const cwd = process.cwd()
    const utis = [
        ...SupportedExtensions.map(a=>utisPrefix+'.utis.'+a[0]),
        ...Object.values(SystemUtis),
        ...Default3DUtis
    ]

    const pluginDir = path.join(cwd, `src-tauri/PlugIns`)

    if (!fs.existsSync(pluginDir)) {
        fs.mkdirSync(pluginDir)
    }else {
        sh(`rm -rf ${pluginDir}/*`)
    }

    const pluginPath = path.join(cwd, 'node_modules/quicklookjs/dist/PreviewExtension')
    const pluginDest = path.join(pluginDir, 'PreviewExtension.appex')

    if (fs.existsSync(pluginPath+'.appex')) {
        sh(`cp -R ${pluginPath+'.appex'} ${pluginDest}`)
    } else {
        console.error(pluginPath+'.appex', ' not found')
        return
    }

    // Info.plist in appex
    const plistPath = path.join(pluginDest, 'Contents', 'Info.plist')
    const plist = replacePlistValues(fs.readFileSync(plistPath, 'utf8'), {
        CFBundleIdentifier: identifier+'.PreviewExtension',
        CFBundleDisplayName: name,
        CFBundleName: name,
        pagePath: 'index.html',
        preferredContentSize: '{800,600}',
        transparentBackground: true,
        loadingStrategy: 'waitForSignal',
    }).replace(/(<key>QLSupportedContentTypes<\/key>\s*<array>\s*)([\s\S]*?)(\s*<\/array>)/,
        '$1'+utis.map(uti => `\n\t\t\t\t<string>${uti}</string>`).join('')+'$3')

    // console.log('plistNew', plist)

    fs.writeFileSync(plistPath, plist)

    // copy from dist/* to appex/Contents/Resources
    const resourcesDir = path.join(pluginDest, 'Contents', 'Resources')
    if (!fs.existsSync(resourcesDir)) {
        fs.mkdirSync(resourcesDir)
    }
    const distDir = path.join(cwd, 'dist')
    sh(`cp -R ${distDir}/* ${resourcesDir}`)
    sh(`rm -f ${resourcesDir}/preview.html`)

    // sh(`codesign --sign - --force --entitlements ${pluginPath+'.entitlements'} ${pluginDest}`)
    sh(`ENTITLEMENTS="${pluginPath+'.entitlements'}" BINARY_PATH="${pluginDest}" sh ./src-tauri/scripts/codesign/sign-custom.sh`)
}

run()

// to check: pluginkit -mvv -i xyz.3dviewer.macos.PreviewExtension
// qlmanage -p file.ext
