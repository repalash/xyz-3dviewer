import {nativeFolders} from './tauri-helpers.ts'

/**
 * Folders the app may read (iOS and Mac app; src-tauri/src/files.rs). A model opened in the app can load the files it
 * links to (textures, a .gltf's .bin, an .obj's .mtl) only from folders the person gave access to. This module:
 * - asks for a folder when a load was refused files (src/load-report.ts calls allowFolderFor), starting in the folder
 *   that holds the model and those files;
 * - shows the folders in the Folders sheet (#folders-popup), where access can be removed or a folder added.
 */

let ui: {show: (id: 'folders-popup') => Promise<void>, close: () => Promise<void>, alert: (title: string, text: string) => Promise<void>} | null = null

/** Sets up the Folders sheet. `show`, `close` and `alert` are the page's modal functions (main.ts). */
export function setupFolders(modal: NonNullable<typeof ui>) {
    ui = modal
    document.getElementById('folders-add-button')?.addEventListener('click', async () => {
        if (await nativeFolders.pick().catch(reportError)) await renderList()
    })
    document.getElementById('folders-done-button')?.addEventListener('click', () => ui?.close())
}

/** Opens the Folders sheet */
export async function openFolders() {
    await renderList()
    await ui?.show('folders-popup')
}

/**
 * Asks for the folder of a model whose linked files the app may not read, starting in the folder that holds the model
 * and those files. Returns true when a folder that holds at least one of them was given, so the model can be loaded
 * again.
 */
export async function allowFolderFor(model: string | undefined, blocked: string[]): Promise<boolean> {
    const start = commonFolder([...(model ? [model] : []), ...blocked].map(dirOf))
    const folder = await nativeFolders.pick(start).catch(reportError)
    if (!folder) return false
    if (blocked.some(p => isInside(p, folder))) return true
    await ui?.alert('That folder doesn\'t have the missing files',
        `The files this model needs are in ${folderLabel(start ?? dirOf(blocked[0]))}. Choose that folder, or a folder that contains it.\n\n` +
        `${folderLabel(folder)} was added to the folders 3D Viewer can read; you can remove it in Folders.`)
    return false
}

async function renderList() {
    const list = document.getElementById('folders-list')
    const empty = document.getElementById('folders-empty')
    if (!list || !empty) return
    const folders = await nativeFolders.list().catch(() => [] as string[])
    list.replaceChildren(...folders.map(path => {
        const li = document.createElement('li')
        const name = document.createElement('span')
        name.className = 'folders-name'
        name.textContent = folderLabel(path)
        name.title = path
        const remove = document.createElement('button')
        remove.type = 'button'
        remove.className = 'btn btn-secondary folders-remove'
        remove.textContent = 'Remove'
        remove.setAttribute('aria-label', `Remove access to ${folderLabel(path)}`)
        remove.addEventListener('click', async () => {
            await nativeFolders.forget(path).catch(reportError)
            await renderList()
        })
        li.append(name, remove)
        return li
    }))
    list.hidden = folders.length === 0
    empty.hidden = folders.length > 0
}

function reportError(e: unknown): null {
    console.error('folder access:', e)
    ui?.alert('Couldn\'t open the folder', String((e as any)?.message ?? e))
    return null
}

// ---- paths ----

/** the folder of a path (paths here are absolute, with '/') */
export function dirOf(path: string) {
    const i = path.replace(/\/+$/, '').lastIndexOf('/')
    return i <= 0 ? '/' : path.slice(0, i)
}

export function isInside(path: string, folder: string) {
    const f = folder.replace(/\/+$/, '')
    return path === f || path.startsWith(f + '/')
}

/** the deepest folder that holds all of `folders` */
export function commonFolder(folders: string[]): string | undefined {
    if (!folders.length) return undefined
    let parts = folders[0].split('/')
    for (const f of folders.slice(1)) {
        const other = f.split('/')
        let i = 0
        while (i < parts.length && i < other.length && parts[i] === other[i]) i++
        parts = parts.slice(0, i)
    }
    return parts.join('/') || '/'
}

/**
 * A folder as people know it: "iCloud Drive › Models", "On My iPhone › Models", "~/Models" on the Mac.
 * iOS paths: iCloud Drive is .../Mobile Documents/com~apple~CloudDocs; On My iPhone is the Files app's local storage
 * (.../File Provider Storage); other providers (Dropbox, Google Drive) are shown from their storage folder on.
 */
export function folderLabel(path: string) {
    const join = (root: string, rest: string) => [root, ...rest.split('/').filter(Boolean)].join(' › ')
    const icloud = path.match(/\/Mobile Documents\/com~apple~CloudDocs(\/.*)?$/)
    if (icloud) return join('iCloud Drive', icloud[1] ?? '')
    const local = path.match(/\/File Provider Storage(\/.*)?$/)
    if (local) return join(/iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) ? 'On My iPad' : 'On My iPhone', local[1] ?? '')
    const home = path.match(/^\/Users\/[^/]+(\/.*)?$/)
    if (home) return '~' + (home[1] ?? '')
    return path
}
