import {initDir, sh} from "../../scripts/utils.mjs";
import path from "node:path";
import fs from "node:fs";
import parseChangelog from "changelog-parser"

// Note: this file needs to be run with .env. like `node -r dotenv/config src-tauri/scripts/build-mac-bundle.mjs`
const basePath = initDir()

if(process.platform !== 'darwin') {
    console.error('This script is only for mac')
    process.exit(1)
}

// sh('rm src-tauri/file-icon.icns')
// sh('rm src-tauri/Info.plist')
// sh('rm -rf src-tauri/PluginIns/')
// --upload-only: upload the bundles of the last build again (after a failed upload), without building
const uploadOnly = process.argv.includes('--upload-only')
if(!uploadOnly) try {
    sh('node src-tauri/scripts/generate-Info-plist.mjs')
    sh('cp src-tauri/file-icons/icon.icns src-tauri/file-icon.icns')

    sh('npm run tauri:js:build')

    sh('node src-tauri/scripts/bundle-mac-quicklook.mjs')

    const dmgBackground = 'mac_dmg_background.png'
    const dmgBackgroundEnv = {
        BACKGROUND_FILE: path.resolve(basePath, 'src-tauri/assets/'+dmgBackground),
        BACKGROUND_FILE_NAME: dmgBackground,
        BACKGROUND_CLAUSE: `set background picture of opts to file ".background:${dmgBackground}"`,
        REPOSITION_HIDDEN_FILES_CLAUSE: 'set position of every item to {theBottomRightX + 100, 100}',
    }
    const oldEnv = Object.keys(dmgBackgroundEnv).map(k => process.env[k])
    Object.assign(process.env, dmgBackgroundEnv)

    // Notarization is only needed to distribute the app. Without --release the build is signed but not notarized,
    // which is enough to run it on this Mac. tauri skips notarization when the Apple ID credentials are not set.
    if(!process.argv.includes('--release')) {
        console.log('Local build: skipping notarization (use --release to notarize)')
        delete process.env.APPLE_ID
        delete process.env.APPLE_PASSWORD
    }

    // no -v: verbose output prints the certificate and keychain passwords
    sh('RUST_BACKTRACE=1 npx tauri build --target universal-apple-darwin')

    Object.keys(dmgBackgroundEnv).forEach(k => process.env[k] = oldEnv[k])
}catch (e) {
    console.error(e)
    process.exit(1) // never go on to upload after a failed build
}
// sh('rm src-tauri/file-icon.icns')
// sh('rm src-tauri/Info.plist')
// sh('rm -rf src-tauri/PluginIns/')

// if(process.argv[2] === 'run') {
//     sh('open ./src-tauri/target/release/bundle-mac.app')
// }

// upload release
if(process.argv.includes('--release')) {
    const releaseBucket = process.env.CFR2_RELEASE_BUCKET_NAME
    const releaseUrl = 'https://release.3dviewer.dev/'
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

    const productName = tauriConfig?.productName || tauriConfigBase.productName
    const version = tauriConfig?.version || tauriConfigBase.version

    const baseReleasePath = path.resolve(basePath, `src-tauri/target/${target}-${platform}/release/bundle/`)
    const dmgPath = path.resolve(baseReleasePath, `dmg/${productName}_${version}_${target}.dmg`)
    const updaterName = `${productName}.app.tar.gz`
    const updaterPath = path.resolve(baseReleasePath, `macos/${updaterName}`)
    const updaterSigPath = path.resolve(baseReleasePath, `macos/${updaterName}.sig`)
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
        "url": new URL([type, 'v'+version, encodeURIComponent(updaterName)].join('/'), releaseUrl).href, // 'https://release.3dviewer.dev/macos/v1.0.0/3D%20Model%20Viewer.app.tar.gz'
        "signature": updaterSig,
    }

    // console.log('updaterJSON', updaterJSON)
    const updaterJSONPath = path.resolve(baseReleasePath, `macos/version.json`)
    fs.writeFileSync(updaterJSONPath, JSON.stringify(updaterJSON), 'utf-8')

    const distDir = path.join(basePath, 'dist-tauri', type)

    sh(`rm -rf ${distDir}`)

    const distFiles = [
        dmgPath,
        updaterPath,
        updaterJSONPath,
    ]

    if(!fs.existsSync(distDir)) fs.mkdirSync(distDir, {recursive: true})
    distFiles.forEach(f => sh(`cp "${f}" "${distDir}"`))

    if(process.argv.includes('--skip-upload')) {
        console.log('Skipping upload')
        process.exit(0)
    }

    const source = distDir
    const dest = `/${type}/v${version}`

    if(!process.env.CFR2_RELEASE_BUCKET_NAME) {
        console.error('Missing CFR2_RELEASE_BUCKET_NAME in env')
        process.exit(1)
    }

    sh(`echo Uploading ${source} to $CFR2_RELEASE_BUCKET_NAME${dest}/`);
    sh(`rclone sync ${source} cfr2:$CFR2_RELEASE_BUCKET_NAME${dest}/`)

    // upload version.json to /macos/version.json
    const versionJSONPath = path.join(distDir, 'version.json')
    sh(`echo Uploading ${versionJSONPath} to $CFR2_RELEASE_BUCKET_NAME/${type}/version.json`);
    sh(`rclone copyto ${versionJSONPath} cfr2:$CFR2_RELEASE_BUCKET_NAME/${type}/version.json --s3-no-check-bucket`)

}
