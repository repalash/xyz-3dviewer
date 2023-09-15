import 'quicklookjs/index'

declare global {
    interface Window {
        openedUrls: string[]
        onFileOpen: (...url: string[]) => void
        __TAURI__: {
            invoke: (name: string, args: any) => Promise<any>
        }
    }
}
