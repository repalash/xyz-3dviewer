/**
 * iOS release: a signed App Store build (ios-build.mjs), uploaded to App Store Connect (TestFlight).
 * `npm run tauri:ios:release`. For the Teeny App Store, which uploads itself: `npm run tauri:ios:store`.
 */
import fs from 'node:fs'
import path from 'node:path'
import {iosBuild, ipaDir, sh} from './ios-build.mjs'

const {buildNumber} = iosBuild()
const ipa = fs.readdirSync(ipaDir).find(f => f.endsWith('.ipa'))
if (!ipa) throw new Error('no .ipa in ' + ipaDir)
// altool looks for AuthKey_<id>.p8 in API_PRIVATE_KEYS_DIR
sh(`xcrun altool --upload-app -f "${path.join(ipaDir, ipa)}" -t ios --apiKey ${process.env.APPLE_API_KEY} --apiIssuer ${process.env.APPLE_API_ISSUER}`,
    {API_PRIVATE_KEYS_DIR: path.dirname(process.env.APPLE_API_KEY_PATH)})
console.log(`Uploaded build ${buildNumber}: it shows in TestFlight once App Store Connect has processed it.`)
