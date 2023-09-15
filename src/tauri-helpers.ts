async function readFile(path: string){
    if(!window.__TAURI__) return;
    path = decodeURI(path).replace(/^file:\/\//, '')
    const arr: ArrayBuffer = await window.__TAURI__.invoke('read_file', {path})
    return new File([new Uint8Array(arr)], path)
}

export const nativeWrapper = {
    check: ()=> !!window.__TAURI__,
    checkQL: ()=> !!window.quicklook,
    init: (loadFile: (file?: File) => Promise<any>) => {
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
                    .then(c => loadFile(c ? new File([c], openedUrl) : undefined))
                    .catch(e => console.error(e)))
        }
        return promises
    },
    finish: async ()=> window.quicklook?.finishedLoading()
}
