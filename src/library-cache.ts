import {convertFileSrc, invoke} from '@tauri-apps/api/core'
import {Rhino3dmLoader2} from 'threepipe'

/**
 * Offline support for the decoders that are too big to ship with the app (the small ones, Draco and Basis, are in
 * libs/, see vite.config.ts). The first time a file needs one, it is downloaded from its CDN as before; once that file
 * opened, the library is saved in the app's cache directory (the cached_library and save_library_file commands in
 * src-tauri/src/lib.rs), and from the next launch it loads from there through the asset protocol, so it works offline.
 *
 * Only in the app: the website relies on the browser's cache (the CDN files are immutable, cached for a year), and
 * QuickLook can't reach the app's commands.
 */

interface Library {
    /** name and version: the cache folder */
    name: string
    files: string[]
    /** the loader's path setting: get (the CDN base) and set */
    path: {get: () => string, set: (base: string) => void}
}

const libraries: Library[] = [{
    // .3dm files: rhino3dm.js and its wasm, 2.6 MB
    name: 'rhino3dm@8.0.1',
    files: ['rhino3dm.js', 'rhino3dm.wasm'],
    path: {get: () => Rhino3dmLoader2.LIBRARY_PATH, set: (base) => Rhino3dmLoader2.LIBRARY_PATH = base},
}]

/** the CDN base of each library, to download from (the loader's path is changed to the cached copy) */
const cdnBase = new Map<Library, string>()
/** libraries already being saved in this session */
const saving = new Set<Library>()

/** Points the loaders at the cached copies that exist. Call before the first file loads. */
export async function useCachedLibraries() {
    if (!window.__TAURI__) return
    await Promise.all(libraries.map(async lib => {
        cdnBase.set(lib, lib.path.get())
        try {
            const dir = await invoke<string | null>('cached_library', {name: lib.name, files: lib.files})
            if (dir) lib.path.set(convertFileSrc(dir + '/'))
        } catch (e) {
            console.warn('Library cache: could not check ' + lib.name, e)
        }
    }))
}

/**
 * After a file of a library opened (it downloaded the library): saves the library for offline use, in the
 * background. Does nothing outside the app, or when it is cached already.
 */
export function cacheLibraryFor(ext: string) {
    if (!window.__TAURI__) return
    const lib = ext === '3dm' ? libraries[0] : undefined
    if (!lib || saving.has(lib)) return
    const base = cdnBase.get(lib)
    if (!base || lib.path.get() !== base) return // already loading from the cache
    saving.add(lib)
    void (async () => {
        try {
            for (const file of lib.files) {
                // from the browser's cache: the loader has just downloaded it
                const response = await fetch(base + file)
                if (!response.ok) throw new Error(`${file}: ${response.status}`)
                const bytes = new Uint8Array(await response.arrayBuffer())
                await invoke('save_library_file', bytes, {headers: {library: lib.name, file}})
            }
        } catch (e) {
            saving.delete(lib) // try again after the next file
            console.warn('Library cache: could not save ' + lib.name, e)
        }
    })()
}
