import type {AssetImporter, IFile, Object3D} from 'threepipe'
import {hasGeometry} from './blend-preview.ts'
import {filesUrlPath} from './tauri-helpers.ts'
import {commonFolder, dirOf, folderLabel} from './folders.ts'

/**
 * Tells people, simply, when a file doesn't open, opens empty, or opens with parts missing.
 *
 * One "load" runs from begin() to end(): main.ts calls them around viewer.load(), and around the dropzone (the
 * importer's 'importFiles' start begins it, the dropzone's 'drop' event ends it). During a load it collects:
 * - the importer's own 'importFile' events: an 'error' on the file itself (with the Error when the importer has
 *   one) means it didn't open; an 'error' on another path is a part of it (a texture, a .bin) that wasn't found.
 * - console.warn calls. Loaders report skipped content (unsupported object types, missing external textures) only
 *   with console.warn, so it is wrapped, only while a load runs, and restored at the end. Messages still reach the
 *   console as before.
 *
 * Then, at end():
 * - nothing opened: a card "Couldn't open <file>" with a plain reason (format, download, read, damaged file)
 * - opened, but nothing visible (and no .blend preview image instead): an info card
 * - opened with missing parts: a one-line note that opens the details and goes away on its own. In the iOS and Mac
 *   apps, linked files the app may not read (outside the folders it was given, setBlocked) get their own note and card,
 *   with an Allow Access button that asks for their folder (opts.allowFolder) and loads the model again.
 * QuickLook gets a quiet centred text for the first two and nothing for the third.
 */

type Kind = 'error' | 'empty' | 'partial' | 'render'

/** threepipe's RenderManager 'shaderError' event: a material's shader failed, so its objects aren't drawn */
export interface ShaderErrorInfo {
    materialName: string
    programLog: string
    fragmentLog: string
    vertexLog: string
    tooManyTextures: boolean
}

// formats whose decoder is downloaded when used, in the Mac's QuickLook only (it can't read the page's libs/, main.ts)
const DOWNLOADED_DECODERS: Record<string, string> = {'3dm': 'Rhino'}

interface Load {
    name: string // file name shown to people
    main: string // the file that was opened (of several dropped together: the model, not its .bin or textures)
    isUrl: boolean
    ext: string
    size?: number
    rootErrors: Map<string, string> // path -> message ('' when the importer gave no Error)
    partErrors: Map<string, string> // other paths that failed, e.g. textures
    warnings: string[]
    previewReplaced: boolean
    rejection?: string // an unhandled promise rejection during the load
    blocked: string[] // linked files the app may not read (paths on disk; the iOS and Mac apps, setBlocked)
    blockedReasons?: Map<string, string> // why each was refused (the app's files:// reader)
    tooManyTextures?: boolean // a render error card: the GPU's texture limit
}

const MAX_LINES = 20
const MODEL_FORMATS_WITHOUT_GEOMETRY_AT_LOAD = ['json', 'tileset', 'dzi', 'splat'] // 3D Tiles and deep zoom stream in later; splat attributes are set up by its worker after the load
// files that come with a model (dropped together with it), not opened on their own
const LINKED_EXTS = ['bin', 'mtl', 'png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'bmp', 'tga', 'tif', 'tiff', 'ktx', 'ktx2', 'dds']
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'bmp', 'tga', 'tif', 'tiff', 'exr', 'hdr', 'ktx', 'ktx2', 'dds']
// what 3D Viewer opens (the sample formats and the files that come with them); a failed file of another type is
// reported as an unsupported format rather than a damaged file
const OPENS = ('gltf glb fbx obj mtl stl blend usdz usda usdc 3dm ply 3mf splat ksplat spz dae amf vox pcd wrl vrml drc ' +
    '3ds vtk vtp gcode xyz ldr mpd json b3dm i3dm pnts cmpt dzi zip bin hdr exr png jpg jpeg webp avif svg ktx ktx2 tga ' +
    'step stp iges igs brep brp').split(' ')
const PROBLEM_WARNING = /unsupported|not found|failed|missing|isn't imported|left out|unable|cannot|can't/i

/** a linked file that failed without a message, or with a 404 */
const isMissing = (m: string) => !m || /responded with 404|not found/i.test(m)
const decode = (p: string) => { try { return decodeURIComponent(p) } catch { return p } }
// decode first: asset:// urls of opened files encode the whole path, slashes included
const baseName = (p: string) => decode(p.replace(/[?#].*$/, '')).replace(/^.*[\\/]/, '') || p
const extOf = (p: string) => (p.replace(/[?#].*$/, '').match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase()
const isUrlPath = (p: string) => /^(https?:)?\/\//i.test(p)

function messageOf(e: unknown): string {
    if (!e) return ''
    let m: string
    if (e instanceof Error) m = e.message || e.name
    else if (typeof e === 'string') m = e
    else try { m = JSON.stringify(e) } catch { m = String(e) }
    return m.replace(/\s+/g, ' ').trim().slice(0, 300)
}

/** console.warn arguments as one line: strings, numbers and Error messages; other objects only by their kind */
function warnLine(args: unknown[]) {
    return args.map(a => {
        if (typeof a === 'string') return a
        if (typeof a === 'number' || typeof a === 'boolean') return String(a)
        if (a instanceof Error) return a.message
        return ''
    }).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 300)
}

/** "a texture", "3 textures", "a linked file", "2 linked files": the files the app may not read */
function linkedWhat(paths: string[]) {
    const n = paths.length
    const textures = paths.every(p => IMAGE_EXTS.includes(extOf(p)))
    return n === 1 ? (textures ? 'a texture' : 'a linked file') : `${n} ${textures ? 'textures' : 'linked files'}`
}

function formatBytes(n?: number) {
    if (!n) return 'unknown'
    if (n < 1024) return n + ' B'
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
    return (n / 1024 / 1024).toFixed(1) + ' MB'
}

export class LoadReport {
    private _load: Load | null = null
    private _warn: typeof console.warn | null = null
    private _last: {kind: Kind, load: Load} | null = null
    private _hideNote = 0
    private _idleEnd = 0
    private _lastName = '' // the file of the last load, for the render error card
    private _renderReported = false // one render error card for each model
    private readonly _card = document.getElementById('load-report')!
    private readonly _note = document.getElementById('load-note')!

    constructor(importer: AssetImporter, private readonly _opts: {
        quicklook: boolean
        version: string
        app: string // where it runs, for the copied details: "web", "iOS app", "Mac app"
        ignore: (path: string) => boolean // files that aren't part of a load, like the environment map
        modelRoot: () => Object3D
        onFailed: () => void // the file didn't open: main.ts stops the spinner and shows the drop screen again
        // the app may not read some linked files: ask for their folder; true when the model was loaded again
        allowFolder?: (main: string, blocked: string[]) => Promise<boolean>
    }) {
        importer.addEventListener('importFiles', (e) => {
            if (e.state === 'start' && !this._load) this.begin([...e.files.keys()], undefined, e.files)
        })
        importer.addEventListener('importFile', (e) => {
            const load = this._load
            if (!load || !e.path || this._opts.ignore(e.path)) return
            if (load.rejection !== undefined) this._armIdleEnd() // still working: wait longer
            const root = this._isRoot(load, e.path)
            if (e.state === 'downloading' && root && e.totalBytes && !load.size) load.size = e.totalBytes
            if (e.state !== 'error') return
            const msg = messageOf(e.error)
            const map = root ? load.rootErrors : load.partErrors
            // the importer can report the same failure twice (loading manager and loader); keep the one with a message
            if (!map.get(e.path)) map.set(e.path, msg)
        })
        this._card.querySelector('.lr-close')!.addEventListener('click', () => this.hide())
        this._card.querySelector('.lr-toggle')!.addEventListener('click', () => this._toggleDetails())
        this._card.querySelector('.lr-copy')!.addEventListener('click', () => this._copy())
        this._card.querySelector('.lr-allow')!.addEventListener('click', () => this._allow())
        this._note.querySelector('.ln-allow')!.addEventListener('click', () => this._allow())
        this._note.querySelector('.ln-open')!.addEventListener('click', () => {
            if (this._last) this._showCard(this._last.kind, this._last.load, true)
        })
        this._note.querySelector('.ln-close')!.addEventListener('click', () => this._hideNoteNow())
        // the note waits while the pointer is on it
        this._note.addEventListener('mouseenter', () => clearTimeout(this._hideNote))
        this._note.addEventListener('mouseleave', () => this._armNoteHide())
        // A load whose promise rejects never reaches the end of the dropzone (for example a .txt file: the importer
        // loads it as text and then fails on the string). If the importer then stays quiet for a moment, the load is
        // ended here, so it is reported instead of left spinning. A normal end (load resolved, dropzone 'drop') wins.
        window.addEventListener('unhandledrejection', (ev) => {
            const load = this._load
            if (!load) return
            load.rejection = messageOf(ev.reason)
            this._armIdleEnd()
        })
        // Escape closes the card first (before the page's own Escape, which closes the model)
        window.addEventListener('keydown', (ev) => {
            if (ev.key !== 'Escape') return
            if (!this._card.hidden) { this.hide(); ev.stopPropagation(); ev.preventDefault() }
            else if (!this._note.hidden) { this._hideNoteNow(); ev.stopPropagation(); ev.preventDefault() }
        }, true)
    }

    /** Starts collecting for a load. `paths` are the requested files (urls or file names). */
    begin(paths: string[], ext?: string, files?: Map<string, IFile>) {
        if (this._load) return
        this.clear()
        this._renderReported = false
        const main = paths.find(p => !LINKED_EXTS.includes(extOf(p))) ?? paths[0] ?? ''
        const file = files?.get(main) as (File | undefined)
        this._lastName = baseName(main)
        this._load = {
            name: baseName(main),
            main,
            isUrl: isUrlPath(main),
            ext: (ext || extOf(main)).toLowerCase(),
            size: file?.size,
            rootErrors: new Map(), partErrors: new Map(), warnings: [],
            previewReplaced: false, blocked: [],
        }
        const original = console.warn
        this._warn = original
        console.warn = (...args: unknown[]) => {
            original.apply(console, args)
            const line = warnLine(args)
            // threepipe's download cache saying it couldn't keep a file (CacheStorage takes only http(s) URLs: the
            // app's tauri:// and files:// files): not about the model, which loaded
            if (line && /^\[threepipe cache\]/.test(line)) return
            if (line && this._load && !this._load.warnings.includes(line)) this._load.warnings.push(line)
        }
    }

    /** Linked files of this load that the app may not read (paths on disk, and why), told by the app at the end of the load */
    setBlocked(reads: {path: string, reason?: string}[]) {
        if (!this._load) return
        this._load.blocked = reads.map(r => r.path)
        this._load.blockedReasons = new Map(reads.filter(r => r.reason).map(r => [r.path, r.reason!]))
    }

    /** For loads of a File object (the Mac app, QuickLook): its size */
    setSize(size?: number) {
        if (this._load && size) this._load.size = size
    }

    /** An error thrown by viewer.load itself */
    error(e: unknown) {
        const load = this._load
        if (load) load.rootErrors.set(load.main, messageOf(e))
    }

    /** showBlendPreview's result: the .blend preview image stands in for an empty model */
    previewReplaced(replaced: boolean) {
        if (this._load && replaced) this._load.previewReplaced = true
    }

    /** Ends the load and shows what is needed. Returns true when the file didn't open at all. */
    end(): boolean {
        const load = this._load
        if (!load) return false
        this._load = null
        clearTimeout(this._idleEnd)
        if (load.rejection && !load.rootErrors.size) load.warnings.push('Error: ' + load.rejection)
        if (this._warn) console.warn = this._warn
        this._warn = null

        const failed = load.rootErrors.size > 0
        if (failed) {
            this._show('error', load)
            this._opts.onFailed()
            return true
        }
        const modelRoot = this._opts.modelRoot()
        const added = modelRoot.children.length > 0
        if (added && !load.previewReplaced && !MODEL_FORMATS_WITHOUT_GEOMETRY_AT_LOAD.includes(load.ext) && !hasGeometry(modelRoot)) {
            let objects = -1 // not counting the root
            modelRoot.traverse(() => { objects++ })
            load.warnings.unshift(`Info: the file has ${objects} object${objects === 1 ? '' : 's'}, none with meshes, lines or points to show`)
            this._show('empty', load)
            return false
        }
        if (load.partErrors.size || load.blocked.length || load.warnings.some(w => PROBLEM_WARNING.test(w))) this._show('partial', load)
        return false
    }

    /**
     * A shader failed (RenderManager 'shaderError'): the objects with that material aren't drawn. One card for each
     * model, with the material and the GPU's log in the details. Not in QuickLook (the model is still shown).
     */
    renderError(e: ShaderErrorInfo) {
        if (this._renderReported) return
        this._renderReported = true
        const lines = [`Error: material ${e.materialName ? `"${e.materialName}" ` : ''}${e.tooManyTextures ? 'needs more textures than this GPU allows' : 'could not be compiled'}`]
        for (const log of [e.programLog, e.fragmentLog, e.vertexLog])
            for (const line of log.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 6)) lines.push('Info: ' + line.slice(0, 200))
        const load: Load = {
            name: this._lastName || 'this model', main: '', isUrl: false, ext: '',
            rootErrors: new Map(), partErrors: new Map(), warnings: [...new Set(lines)],
            previewReplaced: false, tooManyTextures: e.tooManyTextures, blocked: [],
        }
        this._last = {kind: 'render', load}
        if (this._opts.quicklook) return
        this._showCard('render', load, false)
    }

    hide() {
        this._card.hidden = true
    }

    /** hides the card and the note, e.g. when the model is closed */
    clear() {
        this.hide()
        this._hideNoteNow()
    }

    private _armIdleEnd() {
        clearTimeout(this._idleEnd)
        this._idleEnd = window.setTimeout(() => {
            const load = this._load
            if (!load || load.rejection === undefined) return
            if (!load.rootErrors.size) this.error(load.rejection)
            this.end()
        }, 1500)
    }

    private _isRoot(load: Load, path: string) {
        if (load.main === path) return true
        const p = path.replace(/\?.*$/, '')
        return load.main.replace(/\?.*$/, '') === p || (!isUrlPath(p) && baseName(load.main) === baseName(p))
    }

    private _show(kind: Kind, load: Load) {
        this._last = {kind, load}
        if (kind === 'partial') {
            if (this._opts.quicklook) return // no interruptions in QuickLook
            this._showNote(load)
            return
        }
        this._showCard(kind, load, false)
    }

    private _showCard(kind: Kind, load: Load, openDetails: boolean) {
        this._hideNoteNow()
        const c = this._card
        c.dataset.kind = kind
        const blocked = (kind === 'partial' || kind === 'error') && load.blocked.length > 0
        c.querySelector('.lr-title')!.textContent = kind === 'error' && blocked ? `${load.name} needs ${linkedWhat(load.blocked)} from a folder 3D Viewer can't open yet`
            : kind === 'error' ? `Couldn't open ${load.name}`
            : kind === 'render' ? `Part of ${load.name} can't be drawn on this device`
            : kind === 'empty' ? `${load.name} opened, but there's nothing in it this viewer can show yet`
            : blocked ? `${load.name} opened without ${linkedWhat(load.blocked)} from another folder`
                : `${load.name} opened with some parts missing`
        c.querySelector('.lr-reason')!.textContent = this._reason(kind, load)
        const lines = this._lines(load)
        const details = c.querySelector<HTMLElement>('.lr-details')!
        details.textContent = lines.join('\n')
        const toggle = c.querySelector<HTMLButtonElement>('.lr-toggle')!
        toggle.hidden = lines.length === 0
        c.querySelector<HTMLElement>('.lr-allow')!.hidden = !blocked || !this._opts.allowFolder
        this._setDetails(openDetails && lines.length > 0)
        c.hidden = false
    }

    private _showNote(load: Load) {
        const allow = this._note.querySelector<HTMLElement>('.ln-allow')!
        allow.hidden = !load.blocked.length || !this._opts.allowFolder
        if (load.blocked.length) {
            // waits for the person: no timer
            const what = linkedWhat(load.blocked)
            this._note.querySelector('.ln-text')!.textContent = `${what[0].toUpperCase()}${what.slice(1)} ${load.blocked.length > 1 ? 'need' : 'needs'} folder access`
            this._note.hidden = false
            clearTimeout(this._hideNote)
            return
        }
        const n = load.partErrors.size
        const images = [...load.partErrors.keys()].filter(p => IMAGE_EXTS.includes(extOf(p))).length
        const what = images === n ? (n > 1 ? 'textures' : 'texture') : (n > 1 ? 'linked files' : 'linked file')
        const missing = [...load.partErrors.values()].every(isMissing)
        const text = !n ? `Some parts of ${load.name} couldn't be shown`
            : missing ? `${n} ${what} ${n > 1 ? 'weren\'t' : 'wasn\'t'} found` : `${n} ${what} couldn't be loaded`
        this._note.querySelector('.ln-text')!.textContent = text
        this._note.hidden = false
        this._armNoteHide()
    }

    private _armNoteHide() {
        if (this._last?.load.blocked.length) return // waits for Allow Access or close
        clearTimeout(this._hideNote)
        this._hideNote = window.setTimeout(() => this._hideNoteNow(), 12000)
    }

    private _hideNoteNow() {
        clearTimeout(this._hideNote)
        this._note.hidden = true
    }

    private _reason(kind: Kind, load: Load): string {
        if (kind === 'empty') return load.ext === 'blend'
            ? 'It may only hold things that aren\'t imported yet, like curves, armatures or Geometry Nodes.'
            : 'It doesn\'t contain any meshes, lines or points.'
        if (load.blocked.length && (kind === 'error' || kind === 'partial')) {
            // the folder that holds the model and the files: the one to choose in the picker
            const model = filesUrlPath(load.main)
            const folder = commonFolder([...(model ? [model] : []), ...load.blocked].map(dirOf))
            const where = folder ? `“${folderLabel(folder)}”` : 'the folder with the model and its files'
            return (kind === 'partial' ? 'The model is shown without them. ' : '') +
                `Allow access to ${where}, and it opens ${kind === 'partial' ? 'complete' : ''}, now and the next time.`.replace(' ,', ',')
        }
        if (kind === 'partial') return 'The model is shown, but some files it links to couldn\'t be found or read.'
        if (kind === 'render') return load.tooManyTextures
            ? 'A material needs more textures than this device\'s graphics can use at once, so the objects that use it are hidden. A computer with a newer graphics card may show it.'
            : 'A material couldn\'t be prepared for this device\'s graphics, so the objects that use it are hidden.'
        const msgs = [...load.rootErrors.values()].join(' ')
        const ext = load.ext ? `.${load.ext}` : 'This kind of'
        if (/Unable to find loader/i.test(msgs) || !OPENS.includes(load.ext))
            return `${ext} files can't be opened here. 3D Viewer opens gltf, glb, fbx, obj, stl, step, blend, usdz and 23 more formats.`
        // the decoder of the format is downloaded when used (rhino3dm, in the Mac's QuickLook): it didn't download
        // (offline, or the CDN failed), though the file itself may have. Before the link reasons: the link isn't the problem
        const decoder = DOWNLOADED_DECODERS[load.ext]
        const decoderFailed = /rhino3dm/i.test(msgs) || [...load.partErrors.keys()].some(p => /rhino3dm/i.test(p)) ||
            !load.isUrl && !navigator.onLine
        if (decoder && decoderFailed)
            return `${decoder} support is downloaded for this preview, and ${navigator.onLine ? 'the download failed' : 'there is no internet connection'}. Open the file in 3D Viewer, which has it built in.`
        // the model opened, but files it links to (a .gltf's .bin) aren't next to it: on iOS, a file shared to the app
        // (from Mail, a chat) comes alone
        const missingParts = [...load.partErrors].filter(([, m]) => isMissing(m)).map(([p]) => baseName(p))
        if (!load.isUrl && missingParts.length)
            return `It links to ${missingParts.length > 1 ? `${missingParts.length} files` : 'a file'} that ${missingParts.length > 1 ? 'aren\'t' : 'isn\'t'} next to it (${missingParts.slice(0, 2).join(', ')}${missingParts.length > 2 ? '…' : ''}). Open it from the folder that has them, or use a file with everything inside, like .glb.`
        const status = msgs.match(/responded with (\d{3})/)?.[1]
        if (load.isUrl && status === '404') return 'The link says the file doesn\'t exist (404). Check the address, and that the file is public.'
        if (load.isUrl && (status === '401' || status === '403')) return `The server didn't allow the download (${status}). The file may be private.`
        if (load.isUrl && status) return `The server answered with an error (${status}) instead of the file.`
        if (load.isUrl && (/fetch|network|load failed|cors/i.test(msgs) || !msgs))
            return 'The file couldn\'t be downloaded. The link may be wrong, you may be offline, or the server doesn\'t let other sites load it (CORS).'
        if (/NotReadable|NotFoundError|could not be read|permission/i.test(msgs)) return 'The file couldn\'t be read. It may have moved, or the app may not have access to it.'
        return `The file seems to be damaged, or it isn't a valid ${ext} file.`
    }

    /** the technical messages of the load, deduplicated, at most MAX_LINES */
    private _lines(load: Load): string[] {
        const lines: string[] = []
        for (const [p, m] of load.rootErrors) lines.push(`Error: ${baseName(p)}${m ? ': ' + m : ' failed to load'}`)
        const blocked = new Set(load.blocked)
        for (const p of load.blocked) {
            const reason = load.blockedReasons?.get(p)
            lines.push(`No access: ${p.length > 120 ? '…' + p.slice(-120) : p}${reason ? ' (' + reason + ')' : ''}`)
        }
        for (const [p, m] of load.partErrors) {
            const disk = filesUrlPath(p)
            if (disk && blocked.has(disk)) continue // listed above
            const short = p.length > 120 ? '…' + p.slice(-120) : p
            lines.push(isMissing(m) ? `Not found: ${short}${m ? ' (' + m + ')' : ''}` : `Couldn't load: ${short}: ${m.replace(/^AssetImporter: /, '')}`)
        }
        for (const w of load.warnings) lines.push(/^(Info|Error): /.test(w) ? w : 'Warning: ' + w)
        const unique = [...new Set(lines)]
        if (unique.length > MAX_LINES) return [...unique.slice(0, MAX_LINES), `and ${unique.length - MAX_LINES} more`]
        return unique
    }

    /** Allow Access: asks for the folder of the files the app may not read, then the model loads again */
    private async _allow() {
        const last = this._last
        if (!last || !last.load.blocked.length || !this._opts.allowFolder) return
        if (await this._opts.allowFolder(last.load.main, last.load.blocked)) this.clear()
    }

    private _toggleDetails() {
        this._setDetails(this._card.querySelector<HTMLElement>('.lr-details')!.hidden)
    }

    private _setDetails(open: boolean) {
        this._card.querySelector<HTMLElement>('.lr-details')!.hidden = !open
        const toggle = this._card.querySelector<HTMLButtonElement>('.lr-toggle')!
        toggle.setAttribute('aria-expanded', String(open))
        toggle.textContent = open ? 'Hide details' : 'Details'
    }

    private async _copy() {
        const last = this._last
        if (!last) return
        const {load} = last
        const text = [
            `File: ${load.name}`,
            `Size: ${formatBytes(load.size)}`,
            `Format: ${load.ext || 'unknown'}`,
            `Opened from: ${load.isUrl ? load.main : 'a local file'}`,
            `3D Viewer: ${this._opts.version} (${this._opts.app})`,
            `Browser: ${navigator.userAgent}`,
            '',
            ...this._lines(load),
        ].join('\n')
        const button = this._card.querySelector<HTMLButtonElement>('.lr-copy')!
        try {
            await navigator.clipboard.writeText(text)
            button.textContent = 'Copied'
        } catch {
            button.textContent = 'Couldn\'t copy'
        }
        setTimeout(() => { button.textContent = 'Copy details' }, 1500)
    }
}
