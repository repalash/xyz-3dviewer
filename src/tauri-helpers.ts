import {check, Update} from '@tauri-apps/plugin-updater'
// import {relaunch} from '@tauri-apps/plugin-process'
import {ask, /*message*/} from '@tauri-apps/plugin-dialog'
import {open as openShell} from '@tauri-apps/plugin-shell'
import {convertFileSrc, invoke} from '@tauri-apps/api/core'
import {platform} from '@tauri-apps/plugin-os'
import {openUrl} from '@tauri-apps/plugin-opener'
import {error as logError, warn as logWarn} from '@tauri-apps/plugin-log'

// In the app, the page's uncaught errors and its console errors and warnings also go to the app's log file
// (<app data>/logs/3d-viewer.log): the web inspector isn't at hand on a phone, a simulator or a user's Mac.
if((window as any).__TAURI__ && !(window as any).quicklook){
    const text = (a: unknown) => a instanceof Error ? a.message + (a.stack ? '\n' + a.stack.split('\n').slice(0, 5).join('\n') : '')
        : typeof a === 'object' && a ? (()=>{ try { return JSON.stringify(a).slice(0, 500) } catch { return String(a) } })() : String(a)
    const forward = (log: (m: string)=>Promise<void>, m: string) => { log(m).catch(()=>{}) }
    window.addEventListener('error', e => forward(logError, `[page] ${e.message} (${e.filename}:${e.lineno})`))
    window.addEventListener('unhandledrejection', e => forward(logError, '[page] unhandled rejection: ' + text(e.reason)))
    for (const [level, log] of [['error', logError], ['warn', logWarn]] as const) {
        const original = console[level].bind(console)
        console[level] = (...args: unknown[]) => { original(...args); forward(log, '[page] ' + args.map(text).join(' ')) }
    }
}
// import {relaunch} from "@tauri-apps/plugin-process";

/**
 * The URL of a file on disk in the app's files:// protocol (src-tauri/src/files.rs): `files://localhost/<path>`
 * (`http://files.localhost/<path>` on Windows and Android), each segment of the path percent-encoded and the slashes
 * kept, so the paths a model links to (`textures/wood.png`, `../shared/wood.png`) resolve against its URL.
 * (convertFileSrc's asset:// URLs encode the slashes too, so those can't.)
 */
export function filesUrl(path: string) {
    const base = convertFileSrc('', 'files') // files://localhost/ or http://files.localhost/
    return base + path.replace(/\\/g, '/').replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/')
}

/** The path on disk of a files:// URL, or undefined for other URLs */
export function filesUrlPath(url: string) {
    const base = window.__TAURI__ ? convertFileSrc('', 'files') : ''
    if (!base || !url.startsWith(base)) return undefined
    const path = url.slice(base.length).replace(/[?#].*$/, '').split('/').map(decodeURIComponent).join('/')
    return /^[a-z]:\//i.test(path) ? path : '/' + path
}

/**
 * A file opened in the app (Finder, Files, Open With, drag onto the Dock icon) is loaded straight from the files://
 * protocol, so the importer fetches it once and the files it links to load next to it. Reading it through a command
 * made two more copies of the whole file in the page: the bytes from the IPC call, and the File built from them.
 */
function openedFileUrl(opened: string) {
    let path = opened
    if (/^file:/i.test(opened)) {
        try { path = decodeURIComponent(new URL(opened).pathname) } catch { path = decodeURI(opened).replace(/^file:\/\//, '') }
    }
    return {url: filesUrl(path), path}
}

/**
 * Folders the app may read (src-tauri/src/files.rs). iOS, and the sandboxed Mac app, let the app read only the file it
 * was opened with; the files a model links to in other files (textures, a .gltf's .bin) can be read once the person
 * gives the app access to their folder. The access is kept across launches.
 */
export const nativeFolders = {
    /** folder access is needed (and possible) in the iOS and Mac apps */
    available: () => !!window.__TAURI__ && !window.quicklook && ['ios', 'macos'].includes(nativeWrapper.platform() ?? ''),
    list: () => invoke<string[]>('list_folders'),
    /** asks for a folder, starting in `start`; the folder's path, or null when cancelled */
    pick: (start?: string) => invoke<string | null>('pick_folder', {start: start ?? null}),
    forget: (path: string) => invoke<void>('forget_folder', {path}),
    /** the files the page asked for since the last call that are outside what the app may read */
    takeBlockedReads: () => invoke<{path: string, reason: string}[]>('take_blocked_reads').catch(() => [] as {path: string, reason: string}[]),
}

export const nativeWrapper = {
    check: ()=> !!window.__TAURI__,
    /** opens a web page or a mail link outside the page: in the app with the system (Safari, Mail), on the website in a new tab */
    openExternal: (url: string)=> {
        if(window.__TAURI__) openUrl(url).catch(e => console.error('could not open', url, e))
        else window.open(url, '_blank', 'noopener')
    },
    checkQL: ()=> !!window.quicklook,
    /** the app's platform ('macos', 'ios', ...), undefined outside the app */
    platform: ()=> {
        if(!window.__TAURI__) return undefined
        try {
            return platform()
        } catch {
            return undefined
        }
    },
    init: (loadFile: (op?: { file?: File, path: string, url?: string }) => Promise<any>) => {
        let promises: Promise<any>[] = []

        if(window.quicklook) promises.push(window.quicklook.getPreviewedFile().then(loadFile));

        // files opened with the app: the ones that came before the page was ready wait in the app until it takes
        // them (take_opened_files in src-tauri/src/lib.rs), later ones come through onFileOpen. onFileOpen is set
        // first, so a file that arrives while the pending ones are being taken still has somewhere to go.
        const openFiles = (files: string[]) => files.filter(url => !!url)
            .map(openedUrl => loadFile(openedFileUrl(openedUrl)).catch(e => console.error(e)))
        window.onFileOpen = (...files: string[]) => { openFiles(files) }
        if (window.__TAURI__ && !window.quicklook) {
            promises.push(invoke<string[]>('take_opened_files')
                .then(files => Promise.all(openFiles(files)))
                .catch(e => console.error('Could not get the opened files', e)))
        }

        // let update: Promise<Update|null> = Promise.resolve(null)

        // if(window.__TAURI__){
        //     update = check();
        //     // (new Promise<void>(async (resolve) => {
        //     //     const update = await check();
        //     //     if (update) {
        //     //         await update.downloadAndInstall();
        //     //         await relaunch();
        //     //     }
        //     //     resolve()
        //     // }))
        // }
        return promises
    },
    checkUpdate: async () => {
        if (!window.__TAURI__) return null;
        try {
            return await check({});
        } catch (e) {
            // console.warn('[checkUpdate] Updater plugin not available:', e);
            return null;
        }
    },
    finish: async ()=> window.quicklook?.finishedLoading(),
    askUpdate: async (update: Update) => {
        if(!window.__TAURI__) return false;
        const lastAsk = localStorage.getItem('lastAskUpdate')
        if(lastAsk && Date.now() - parseInt(lastAsk) < 1000*60*60*24*1) return false; // 1 day
        const ret = await ask(
            `Version ${update.version} is now available, you have ${update.currentVersion}.\n\nv${update.version} Release Notes: \n${update.body}\n\nWould you like to download the latest version now?`, {
            title: 'A new version of 3D Model Viewer is available',
            kind: 'info',
            okLabel: 'Download Update',
            cancelLabel: 'Not now',
        })
        if(!ret){
            localStorage.setItem('lastAskUpdate', Date.now().toString())
        }
        return ret
        // return ask(
        //     `Version ${update.version} is now available, you have ${update.currentVersion}.\n\nv${update.version} Release Notes: \n${update.body}\n\nWould you like to update to the latest version now?`, {
        //     title: 'A new version of 3D Model Viewer is available',
        //     type: 'info',
        //     okLabel: 'Update',
        //     cancelLabel: 'Not now',
        // })
    },
    doUpdate: async (update: Update) => {
        console.log('update available', update)

        // Open download URL.
        const platform = navigator && navigator.platform ? (navigator.platform.toLowerCase().startsWith('mac') ? 'mac' : navigator.platform.toLowerCase().startsWith('win') ? 'win' : '') : ''
        openShell('https://3dviewer.dev/?'+['download',platform].join('&'))

        // todo Auto updater fails for MacOS sandboxed apps https://github.com/tauri-apps/tauri/issues/8258
        // try {
        //     await Promise.all([
        //         message('Downloading the update in the background. You will be notified when it is ready to install.'),
        //         update.downloadAndInstall()
        //     ])
        //     await message('The update has been downloaded. The application will now relaunch to install the update.')
        //     await relaunch()
        // }catch (e){
        //     console.error(e)
        //     await message('There was an error downloading the update. Please download the update manually from the website.')
        //     const platform = navigator && navigator.platform ? (navigator.platform.toLowerCase().startsWith('mac') ? 'mac' : navigator.platform.toLowerCase().startsWith('win') ? 'win' : '') : ''
        //     openShell('https://3dviewer.dev/?'+['download',platform].join('&'))
        // }
    },
    openLink: async (url: string) => {
        if(!window.__TAURI__) return;
        openShell(url)
    }
}
