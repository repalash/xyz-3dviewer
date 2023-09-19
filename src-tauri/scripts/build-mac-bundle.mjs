import {initDir, sh} from "../../scripts/utils.mjs";
import path from "node:path";
import fs from "node:fs";
import parseChangelog from "changelog-parser"

const basePath = initDir()

if(process.platform !== 'darwin') {
    console.error('This script is only for mac')
    process.exit(1)
}

try {
    sh('node src-tauri/scripts/generate-Info-plist.mjs')
    sh('cp src-tauri/file-icons/icon.icns src-tauri/file-icon.icns')
    sh('node src-tauri/scripts/bundle-mac-quicklook.mjs')
    sh('node ./../tauri/tooling/cli/node/tauri.js build --target universal-apple-darwin')
}catch (e) {
    console.error(e)
}
// sh('rm src-tauri/file-icon.icns')
sh('rm src-tauri/Info.plist')
sh('rm -rf src-tauri/PluginIns/')

// if(process.argv[2] === 'run') {
//     sh('open ./src-tauri/target/release/bundle-mac.app')
// }

// upload release
if(process.argv.includes('--release')) {
    const releaseBucket = process.env.CFR2_RELEASE_BUCKET_NAME
    const releaseUrl = 'https://release.3dviewer.xyz/' // todo
    const target = 'universal'
    const platform = 'apple-darwin'
    const type = 'macos'
    const changelog = `CHANGELOG.${type}.md`

    const tauriConfigPath = path.resolve(basePath, `src-tauri/tauri.${type}.conf.json`)
    const tauriConfigBasePath = path.resolve(basePath, `src-tauri/tauri.conf.json`)
    if(!fs.existsSync(tauriConfigPath)) {
        console.error('Missing tauri config')
        process.exit(1)
    }

    const tauriConfig = JSON.parse(fs.readFileSync(tauriConfigPath, 'utf-8'))
    const tauriConfigBase = JSON.parse(fs.readFileSync(tauriConfigBasePath, 'utf-8'))

    const productName = tauriConfig?.package?.productName || tauriConfigBase.package.productName
    const version = tauriConfig?.package?.version || tauriConfigBase.package.version

    const baseReleasePath = path.resolve(basePath, `src-tauri/target/${target}-${platform}/release/bundle/`)
    const dmgPath = path.resolve(baseReleasePath, `dmg/${productName}_${version}_${target}.dmg`)
    const updaterName = `${productName}.app.tar.gz`
    const updaterPath = path.resolve(baseReleasePath, `macos/${updaterName}`)
    const updaterSigPath = path.resolve(baseReleasePath, `macos/${productName}.app.tar.gz.sig`)
    const changelogFile = path.resolve(basePath, `src-tauri/${changelog}`)

    const updaterSig = fs.readFileSync(updaterSigPath, 'utf-8')

    if(
        !fs.existsSync(dmgPath) ||
        !fs.existsSync(updaterPath) ||
        !fs.existsSync(updaterSigPath) ||
        !updaterSig?.length
    ) {
        console.error('Missing files or notes')
        console.log({baseReleasePath, dmgPath, updaterPath, updaterSigPath, updaterSig})
        process.exit(1)
    }

    const changelogNotes = (await parseChangelog({
        filePath: changelogFile,
        removeMarkdown: true,
    }))?.versions.find(v => v.version === version)?.parsed?.Notes?.join('\n') ?? ''

    if(!changelogNotes?.length){
        console.error('Missing changelog notes')
        process.exit(1)
    }

    const updaterJSON = {
        "version": version,
        "pub_date": new Date().toISOString(),
        "notes": changelogNotes,
        "url": path.join(releaseUrl, type, 'v'+version, updaterName), // 'https://release.3dviewer.xyz/macos/1.0.0/3D ModelViewer.app.tar.gz'
        "signature": updaterSig,
    }

    // console.log('updaterJSON', updaterJSON)
    const updaterJSONPath = path.resolve(baseReleasePath, `macos/version.json`)
    fs.writeFileSync(updaterJSONPath, JSON.stringify(updaterJSON), 'utf-8')

    const distDir = path.join(basePath, 'dist-tauri', type)

    const distFiles = [
        dmgPath,
        updaterPath,
        updaterJSONPath,
    ]

    if(!fs.existsSync(distDir)) fs.mkdirSync(distDir, {recursive: true})
    distFiles.forEach(f => sh(`cp "${f}" "${distDir}"`))

    const source = distDir
    const dest = `/${type}/v${version}`

    sh(`echo Uploading ${source} to $CFR2_RELEASE_BUCKET_NAME${dest}/`);
    sh(`rclone sync ${source} cfr2:$CFR2_RELEASE_BUCKET_NAME${dest}/`)

    // upload version.json to /macos/version.json
    const versionJSONPath = path.join(distDir, 'version.json')
    sh(`echo Uploading ${versionJSONPath} to $CFR2_RELEASE_BUCKET_NAME/${type}/version.json`);
    sh(`rclone copyto ${versionJSONPath} cfr2:$CFR2_RELEASE_BUCKET_NAME/${type}/version.json --s3-no-check-bucket`)

}
