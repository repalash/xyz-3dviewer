import { execSync } from 'node:child_process';
import {initDir, sh} from "./utils.mjs";

initDir()

if (process.argv.length !== 4) {
    console.error('Expected 2 arguments: <source wrt package.json> <dest on bucket>, got', process.argv);
    process.exit(1);
}

const source = process.argv[2];
const dest = process.argv[3].replace(/\/$/,'');
if(!process.env.CFR2_WEBSITE_BUCKET_NAME){
    console.error('CFR2_WEBSITE_BUCKET_NAME not set in the env.');
    process.exit(1);
}

// takes data from .env
sh(`rm -rf dist`);
sh(`npm run website:build`);
sh(`rm -f dist/.DS_Store`);

sh(`echo Uploading ${source} to $CFR2_WEBSITE_BUCKET_NAME${dest}/`);
sh(`rclone sync ${source} cfr2:$CFR2_WEBSITE_BUCKET_NAME${dest}/ --exclude="versions/**"`)

sh(`echo Uploading ${source} to $CFR2_WEBSITE_BUCKET_NAME${dest}/versions/$npm_package_version/`);
sh(`rclone sync ${source} cfr2:$CFR2_WEBSITE_BUCKET_NAME${dest}/versions/$npm_package_version/`)
