import path from "node:path";
import { execSync } from 'node:child_process';

export function initDir(){
    const __dirname = path.dirname(new URL(import.meta.url).pathname)
    // make sure current working directory is the root of the project
    process.chdir(__dirname + '/../')
    // print the current working directory
    console.log("Running Script in", process.cwd())
}

export function sh(cmd){
    return execSync(cmd, {stdio: 'inherit'});
}
