import {execSync} from "node:child_process";
import {initDir} from "../../scripts/utils.mjs";

initDir()

// const tauri = 'tauri'
const tauri = 'RUST_BACKTRACE=1 node ./../tauri/tooling/cli/node/tauri.js -v'

execSync(`${tauri} icon ./src/assets/app-icon.png`)
execSync(`${tauri} icon ./src/assets/file-icon.png -o src-tauri/file-icons`)
execSync('rm -rf src-tauri/icons/android')
execSync('rm -rf src-tauri/icons/ios')
execSync('rm -rf src-tauri/file-icons/android')
execSync('rm -rf src-tauri/file-icons/ios')
