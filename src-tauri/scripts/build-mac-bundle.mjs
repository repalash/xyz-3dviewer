import {initDir, sh} from "../../scripts/utils.mjs";

initDir()

try {
    sh('node src-tauri/scripts/generate-Info-plist.mjs')
    sh('cp src-tauri/file-icons/icon.icns src-tauri/file-icon.icns')
    sh('node src-tauri/scripts/bundle-mac-quicklook.mjs')
    sh('node ./../tauri/tooling/cli/node/tauri.js build --target universal-apple-darwin')
}catch (e) {
    console.error(e)
}
sh('rm src-tauri/file-icon.icns')
sh('rm src-tauri/Info.plist')
sh('rm -rf src-tauri/PluginIns/')
