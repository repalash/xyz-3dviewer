import {check, Update} from '@tauri-apps/plugin-updater'
// import {relaunch} from '@tauri-apps/plugin-process'
import {ask, /*message*/} from '@tauri-apps/plugin-dialog'
import {open as openShell} from '@tauri-apps/plugin-shell'
// import {relaunch} from "@tauri-apps/plugin-process";

async function readFile(path: string){
    if(!window.__TAURI__) {
        console.warn('[readFile] __TAURI__ is not available');
        return;
    }

    try {
        const decodedPath = decodeURI(path).replace(/^file:\/\//, '');
        const arr: ArrayBuffer = await window.__TAURI__.core.invoke('read_file', {path: decodedPath})
        const file = new File([new Uint8Array(arr)], decodedPath, {
            type: 'application/octet-stream'
        });

        return {file, path: decodedPath}
    } catch (error) {
        console.error('[readFile] Error reading file:', path, error);
        throw error;
    }
}

export const nativeWrapper = {
    check: ()=> !!window.__TAURI__,
    checkQL: ()=> !!window.quicklook,
    init: (loadFile: (op?: { file?: File, path: string }) => Promise<any>) => {
        let promises: Promise<any>[] = []

        if(window.quicklook) promises.push(window.quicklook.getPreviewedFile().then(loadFile));

        if (window.openedUrls) {
            const urls = window.openedUrls.filter(url => !!url)
            promises.push(...urls.map(openedUrl => readFile(openedUrl)
                .then(loadFile)
                .catch(e => console.error(e)))
            )
            // const filename = await basename(input)
            // console.log(filename)
        }
        window.onFileOpen = (...files: string[]) => {
            files.filter(url => !!url)
                .map(openedUrl => readFile(openedUrl)
                    .then(c => loadFile({file: c ? new File([c.file], c.path || openedUrl) : undefined, path: c?.path || openedUrl}))
                    .catch(e => console.error(e)))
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
