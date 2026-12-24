import {fileURLToPath} from 'node:url'
import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// The Draco decoder, the Basis (KTX2) transcoder and the Rhino (.3dm) library, served with the page so those files
// open offline, and so the app never downloads code to run (App Review guideline 2.5.2). threepipe loads them from
// jsDelivr by default; main.ts points DRACOLoader2, KTX2LoadPlugin and Rhino3dmLoader2 at libs/. Draco and Basis come
// from the installed three.js, so they match its loaders; rhino3dm is the npm package at the version threepipe's
// Rhino3dmLoader2 loads (8.0.1, pinned in package.json; three.js's own copy has another wasm). Served by the dev
// server, emitted into dist/ by builds.
const threeLibs = path.resolve(import.meta.dirname, 'node_modules/three/examples/jsm/libs')
const rhinoLib = path.resolve(import.meta.dirname, 'node_modules/rhino3dm')
// STEP, IGES and BREP (OCCTLoadPlugin of @threepipe/plugins-extra-importers): OpenCascade as occt-import-js, the version
// OCCTLoader loads from its CDN (0.0.23, pinned in package.json). LGPL-2.1: kept as its own files, with its licences
const occtLib = path.resolve(import.meta.dirname, 'node_modules/occt-import-js/dist')
const decoderFiles: Record<string, string> = {
  'libs/draco/draco_wasm_wrapper.js': path.join(threeLibs, 'draco/draco_wasm_wrapper.js'),
  'libs/draco/draco_decoder.wasm': path.join(threeLibs, 'draco/draco_decoder.wasm'),
  'libs/basis/basis_transcoder.js': path.join(threeLibs, 'basis/basis_transcoder.js'),
  'libs/basis/basis_transcoder.wasm': path.join(threeLibs, 'basis/basis_transcoder.wasm'),
  'libs/rhino3dm/rhino3dm.js': path.join(rhinoLib, 'rhino3dm.js'),
  'libs/rhino3dm/rhino3dm.wasm': path.join(rhinoLib, 'rhino3dm.wasm'),
  'libs/occt/occt-import-js.js': path.join(occtLib, 'occt-import-js.js'),
  'libs/occt/occt-import-js.wasm': path.join(occtLib, 'occt-import-js.wasm'),
  'libs/occt/license.occt-import-js.txt': path.join(occtLib, 'license.occt-import-js.txt'),
  'libs/occt/license.occt.txt': path.join(occtLib, 'license.occt.txt'),
}
function localDecoders(): Plugin {
  return {
    name: 'local-decoders',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = decoderFiles[(req.url ?? '').split('?')[0].replace(/^\/+/, '')]
        if (!file) return next()
        res.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.txt') ? 'text/plain' : 'text/javascript')
        res.end(readFileSync(file))
      })
    },
    generateBundle() {
      for (const [fileName, file] of Object.entries(decoderFiles))
        this.emitFile({type: 'asset', fileName, source: readFileSync(file)})
    },
  }
}

const isTauri = process.env.BUILDING === 'tauri'
const host = process.env.TAURI_DEV_HOST;

// https://vitejs.dev/config/
export default defineConfig(async () => ({
  base: './',

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent vite from obscuring rust errors
  clearScreen: false,
  // base: './',
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    host: host || false,
    port: 1420,
    strictPort: true,
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421,
        }
      : undefined,
  },
  // 3. to make use of `TAURI_DEBUG` and other env variables
  // https://tauri.studio/v1/api/config#buildconfig.beforedevcommand
  envPrefix: ["VITE_", "TAURI_"],
  // the app version, shown in the "Copy details" text of load errors (npm sets npm_package_version for npm run)
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? ''),
  },

  plugins: [
    localDecoders(),
    isTauri ? viteSingleFile() : null,
    // minifyHtml()
  ],
  build: {
    // one css file for the single-file app; the website's pages each get their own (the viewer's css locks scrolling)
    cssCodeSplit: !isTauri,
    assetsInlineLimit: 100000000,
    rollupOptions: {
      // the website also has the privacy policy and terms pages (/privacy, /terms); the app is one page
      input: isTauri ? undefined : {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        privacy: fileURLToPath(new URL('./privacy.html', import.meta.url)),
        terms: fileURLToPath(new URL('./terms.html', import.meta.url)),
      },
      output: {
        // manualChunks: () => "everything.js",
      },
    },
  },

}));
