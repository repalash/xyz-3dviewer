import { defineConfig } from "vite";
import { viteSingleFile } from 'vite-plugin-singlefile'

const isTauri = process.env.BUILDING === 'tauri'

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
    port: 1420,
    strictPort: true,
  },
  // 3. to make use of `TAURI_DEBUG` and other env variables
  // https://tauri.studio/v1/api/config#buildconfig.beforedevcommand
  envPrefix: ["VITE_", "TAURI_"],


  plugins: [
    isTauri ? viteSingleFile() : null,
    // minifyHtml()
  ],
  build: {
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    rollupOptions: {
      output: {
        // manualChunks: () => "everything.js",
      },
    },
  },

  resolve:{
    alias: {
      'three': 'threepipe'
    }
  }

}));
