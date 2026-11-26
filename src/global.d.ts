import 'quicklookjs/index'

declare global {
    /** package.json version, from vite.config.ts */
    const __APP_VERSION__: string

    interface Window {
        openedUrls: string[]
        onFileOpen: (...url: string[]) => void
        __TAURI__: {
            core: {invoke: (name: string, args: any) => Promise<any>}
        }
    }
}
