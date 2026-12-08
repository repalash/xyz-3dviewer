/**
 * iOS release: a signed App Store build, uploaded to App Store Connect (TestFlight). `npm run tauri:ios:release`
 *
 * Needs in .env (see .env.sample): APPLE_API_KEY, APPLE_API_ISSUER, APPLE_API_KEY_PATH, an App Store Connect API key
 * with the Admin role (Xcode's cloud signing needs it), and APPLE_TEAM_ID. Xcode creates the distribution
 * certificate and the provisioning profiles of the app and its Quick Look extension through the key.
 *
 * Each upload needs a new build number: the branch's commit count (CFBundleVersion <version>.<count>), or
 * IOS_BUILD_NUMBER.
 */
import {execSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const sh = (cmd, env) => execSync(cmd, {stdio: 'inherit', env: {...process.env, ...env}})
for (const k of ['APPLE_API_KEY', 'APPLE_API_ISSUER', 'APPLE_API_KEY_PATH']) {
    if (!process.env[k]) throw new Error(`${k} is not set (.env)`)
}
if (!fs.existsSync(process.env.APPLE_API_KEY_PATH)) throw new Error('APPLE_API_KEY_PATH does not exist')
const team = process.env.APPLE_DEVELOPMENT_TEAM || process.env.APPLE_TEAM_ID
if (!team) throw new Error('APPLE_TEAM_ID is not set (.env)')
const buildNumber = process.env.IOS_BUILD_NUMBER || execSync('git rev-list --count HEAD').toString().trim()

sh('node src-tauri/scripts/generate-Info-plist.mjs')
sh('node src-tauri/scripts/check-ios-preview-bridge.mjs')
sh(`npx tauri ios build --export-method app-store-connect --build-number ${buildNumber}`, {APPLE_DEVELOPMENT_TEAM: team, CI: 'true'})

const ipaDir = 'src-tauri/gen/apple/build/arm64'
const ipa = fs.readdirSync(ipaDir).find(f => f.endsWith('.ipa'))
if (!ipa) throw new Error('no .ipa in ' + ipaDir)
// altool looks for AuthKey_<id>.p8 in API_PRIVATE_KEYS_DIR
sh(`xcrun altool --upload-app -f "${path.join(ipaDir, ipa)}" -t ios --apiKey ${process.env.APPLE_API_KEY} --apiIssuer ${process.env.APPLE_API_ISSUER}`,
    {API_PRIVATE_KEYS_DIR: path.dirname(process.env.APPLE_API_KEY_PATH)})
console.log(`Uploaded build ${buildNumber}: it shows in TestFlight once App Store Connect has processed it.`)
