import {fileURLToPath} from 'node:url'
import { defineConfig } from "vite";
import { viteSingleFile } from 'vite-plugin-singlefile'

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
