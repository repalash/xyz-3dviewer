import {initDir} from "./utils.mjs";
import path from "node:path";
import fs from "node:fs";

const basePath = initDir()

const newVersion = process.argv.find(a => a.startsWith('--version='))?.split('=')[1]

const packageJsonPath = path.resolve(basePath, 'package.json')
const tauriConfigPaths = [
    path.resolve(basePath, 'src-tauri/tauri.conf.json'),
    path.resolve(basePath, 'src-tauri/tauri.macos.conf.json'),
]
const cargoTomlPath = path.resolve(basePath, 'src-tauri/Cargo.toml')

const packageJson = fs.readFileSync(packageJsonPath, 'utf-8')
const tauriConfigs = tauriConfigPaths.map(p => fs.readFileSync(p, 'utf-8'))
const cargoToml = fs.readFileSync(cargoTomlPath, 'utf-8')

if(!newVersion) {
    console.error('Missing version, use --version=x.y.z')
    process.exit(1)
}

// not using json parse because of comments, order and formatting etc
const packageJsonRegex = new RegExp(/^( {2}"version": ")(\d+\.\d+\.\d+)(",)$/m)
const tauriConfigRegex = new RegExp(/^( {2}"version": ")(\d+\.\d+\.\d+)(",?)$/m)
const cargoTomlRegex = new RegExp(/^(version = ")(\d+\.\d+\.\d+)(")$/m)

const oldVersion = packageJsonRegex.exec(packageJson)?.[2]

if(!oldVersion) {
    console.error('Missing version in package.json')
    process.exit(1)
}

if(oldVersion === newVersion) {
    console.error('Version is the same')
    process.exit(1)
}

if(!tauriConfigs.every(c => tauriConfigRegex.exec(c)?.[2] === oldVersion)) {
    // console.log(tauriConfigs[0])
    console.error('Version mismatch in tauri config', tauriConfigs.map(c => tauriConfigRegex.exec(c)?.[2] !== oldVersion))
    process.exit(1)
}

if(cargoTomlRegex.exec(cargoToml)?.[2] !== oldVersion) {
    console.error('Version mismatch in Cargo.toml')
    process.exit(1)
}

const newPackageJson = packageJson.replace(packageJsonRegex, `$1${newVersion}$3`)
const newTauriConfigs = tauriConfigs.map(c => c.replace(tauriConfigRegex, `$1${newVersion}$3`))
const newCargoToml = cargoToml.replace(cargoTomlRegex, `$1${newVersion}$3`)

fs.writeFileSync(packageJsonPath, newPackageJson)
newTauriConfigs.forEach((c, i) => fs.writeFileSync(tauriConfigPaths[i], c))
fs.writeFileSync(cargoTomlPath, newCargoToml)

// backup "package.json.backup"
fs.writeFileSync(packageJsonPath + '.backup', packageJson)
tauriConfigPaths.forEach((p, i) => fs.writeFileSync(p + '.backup', tauriConfigs[i]))
fs.writeFileSync(cargoTomlPath + '.backup', cargoToml)

