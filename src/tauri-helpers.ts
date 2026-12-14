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
 * A file opened in the app (Finder, Open With, drag onto the Dock icon) is loaded straight from the Tauri asset
 * protocol (asset://), so the importer fetches it once. Reading it through the read_file command made two more
 * copies of the whole file in the page: the bytes from the IPC call, and the File built from them.
 */
function openedFileUrl(path: string) {
    const decodedPath = decodeURI(path).replace(/^file:\/\//, '')
    return {url: convertFileSrc(decodedPath), path: decodedPath}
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
