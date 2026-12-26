import {
    AmbientLight,
    AssetExporterPlugin,
    Box3B,
    IObject3D,
    MathUtils,
    Sphere,
    Vector3,
    CanvasSnapshotPlugin,
    ChromaticAberrationPlugin,
    ClearcoatTintPlugin,
    CustomBumpMapPlugin,
    DirectionalLight,
    DropzonePlugin,
    FilmicGrainPlugin,
    FragmentClippingExtensionPlugin,
    getUrlQueryParam,
    GLTFAnimationPlugin,
    GLTFKHRMaterialVariantsPlugin,
    HDRiGroundPlugin,
    HemisphereLight,
    IAsset,
    ImportAddOptions,
    InteractionPromptPlugin,
    DRACOLoader2,
    KTX2LoadPlugin,
    KTXLoadPlugin,
    NoiseBumpMaterialPlugin,
    ParallaxMappingPlugin,
    PartialRecord,
    PLYLoadPlugin,
    ProgressivePlugin,
    Rhino3dmLoadPlugin,
    SSAAPlugin,
    SSAOPlugin,
    STLLoadPlugin,
    ThreeViewer,
    timeout,
    TonemapPlugin,
    NoToneMapping,
    LinearToneMapping,
    AgXToneMapping,
    NeutralToneMapping,
    UnsignedByteType,
    USDZLoadPlugin,
    VignettePlugin,
    Rhino3dmLoader2,
    Matrix4,
    Mesh,
    Object3D,
} from 'threepipe'
import {extraImportPlugins, OCCTLoader} from '@threepipe/plugins-extra-importers'
import {STLExporter} from 'three/examples/jsm/exporters/STLExporter.js'
// EXT_meshopt_compression: the decoder is bundled (works offline). threepipe's glTF loader uses window.MeshoptDecoder when
// it is set; GLTFMeshOptDecodePlugin would load it from unpkg, and only once initialized.
import {MeshoptDecoder} from 'meshoptimizer'
import {initSamples} from './sample-files.ts'
import tippy from 'tippy.js';
import 'tippy.js/dist/tippy.css';
import {isHighPerformanceCheck, isMobileCheck} from './device-checks.ts'
import {filesUrlPath, nativeFolders, nativeWrapper} from './tauri-helpers.ts'
import {allowFolderFor, openFolders, setupFolders} from './folders.ts'
import {clearBlendPreview, onBlendLoad, showBlendPreview, showBlendPreviewsFirst, showEarlyBlendPreview, takeBlendViewport, takeBlendViewSettings} from './blend-preview.ts'
import {MaterialConfiguratorPlugin, SwitchNodePlugin} from "@threepipe/plugin-configurator";
import {BlendLoadPlugin, type BlendViewport} from "@threepipe/plugin-blend-importer";
import {
    AnisotropyPlugin,
    BloomPlugin,
    DepthOfFieldPlugin,
    OutlinePlugin,
    SSContactShadowsPlugin,
    SSGIPlugin,
    SSReflectionPlugin,
    TemporalAAPlugin,
    VelocityBufferPlugin,
} from '@threepipe/webgi-plugins'
import {
    B3DMLoadPlugin,
    CMPTLoadPlugin,
    DeepZoomImageLoadPlugin,
    EnvironmentControlsPlugin,
    GlobeControlsPlugin,
    I3DMLoadPlugin,
    PNTSLoadPlugin,
    TilesRendererPlugin,
} from '@threepipe/plugin-3d-tiles-renderer'
import {TransfrSharePlugin} from "@threepipe/plugin-network";
import {GaussianSplattingPlugin} from "@threepipe/plugin-gaussian-splatting";
import {mountDesign} from './designs.ts'
import {setIosModelTitle} from './ios-layout.ts'
import {track} from './analytics.ts'
import {LoadReport} from './load-report.ts'

// the drop screen design of this page load (A/B test). Puts its markup in #canvas-overlay, so it runs before the lookups below
// the iOS app has its own layout (src/ios-layout.ts); not its Quick Look preview, which shows only the model
mountDesign(nativeWrapper.check() && !nativeWrapper.checkQL() && nativeWrapper.platform() === 'ios')

function gid(elementId: string){
    return document.getElementById(elementId)
}

window.MeshoptDecoder = MeshoptDecoder

const elements = {
    ['share-button']: gid('share-button')!,
    ['dark-toggle-button']: gid('dark-toggle-button')!,
    ['post-process-toggle-button']: gid('post-process-toggle-button')!,
    ['lighting-toggle-button']: gid('lighting-toggle-button')!,
    ['fit-view-button']: gid('fit-view-button')!,
    ['animation-button']: gid('animation-button')!,
    ['github-button']: gid('github-button')!,
    ['dark-mode-svg']: gid('dark-mode-svg')!,
    ['light-mode-svg']: gid('light-mode-svg')!,
    ['close-button']: gid('close-button')!,
    ['choose-file-button']: gid('choose-file-button')!,
    ['enter-url-button']: gid('enter-url-button')!,
    ['enter-url-input']: gid('enter-url-input')! as HTMLInputElement,
    ['enter-url-load-button']: gid('enter-url-load-button')!,
    ['alert-popup-title']: gid('alert-popup-title')!,
    ['alert-popup-text']: gid('alert-popup-text')!,
    ['alert-popup-ok-button']: gid('alert-popup-ok-button')!,
    ['modal-overlay']: gid('modal-overlay')!,
    ['canvas-overlay']: gid('canvas-overlay')!,
    ['webgi-canvas']: gid('webgi-canvas')!,
    ['spinner-overlay']: gid('spinner-overlay')!,
    ['top-bar-side-buttons']: gid('top-bar-side-buttons')!,
    ['download-popup-title-mac']: gid('download-popup-title-mac')!,
    ['download-popup-title-win']: gid('download-popup-title-win')!,
    ['download-popup-text-mac']: gid('download-popup-text-mac')!,
    ['download-popup-text-win']: gid('download-popup-text-win')!,
    ['download-popup-link']: gid('download-popup-link')! as HTMLAnchorElement,
    ['download-popup-close-button']: gid('download-popup-close-button')! as HTMLAnchorElement,
    ['download-button-mac']: gid('download-button-mac')! as HTMLButtonElement,
    ['download-button-win']: gid('download-button-win')! as HTMLButtonElement,
    ['share-popup-input']: gid('share-popup-input')! as HTMLInputElement,
    ['share-copy-button']: gid('share-copy-button')!,
    ['share-popup-close-button']: gid('share-popup-close-button')!,
    ['share-popup-close-button-2']: gid('share-popup-close-button-2')!,
    ['share-encrypt-checkbox']: gid('share-encrypt-checkbox')! as HTMLInputElement,
    ['share-password-input']: gid('share-password-input')! as HTMLInputElement,
    ['share-generate-button']: gid('share-generate-button')!,
    ['share-new-link-button']: gid('share-new-link-button')!,
    ['share-kind-original']: gid('share-kind-original')! as HTMLInputElement,
    ['share-kind-glb']: gid('share-kind-glb')! as HTMLInputElement,
    ['share-kind-stl']: gid('share-kind-stl')! as HTMLInputElement,
    ['share-original-name']: gid('share-original-name')!,
    ['share-file-button']: gid('share-file-button')! as HTMLButtonElement,
    ['share-download-button']: gid('share-download-button')! as HTMLButtonElement,
    ['share-link-native-button']: gid('share-link-native-button')!,
    ['share-step-1']: gid('share-step-1')!,
    ['share-step-2']: gid('share-step-2')!,
}
const tooltips: PartialRecord<keyof typeof elements, string> = {
    ['share-button']: 'Share model',
    ['dark-toggle-button']: 'Toggle dark mode',
    ['post-process-toggle-button']: 'Toggle post-processing',
    ['lighting-toggle-button']: 'Scene lights / studio lights',
    ['fit-view-button']: 'Fit in view',
    ['animation-button']: 'Pause',
    ['github-button']: 'Star on Github',
    ['close-button']: 'Close model',
    // ['choose-file-button']: 'Choose file',
    // ['enter-url-button']: 'Enter URL',
    // ['enter-url-load-button']: 'Load URL',
}

Object.entries(tooltips).forEach(([key, value])=>{
    tippy(elements[key as keyof typeof elements], {
        content: value,
        placement: 'bottom',
        touch: false, // on a touch screen a tap would show the tooltip and leave it there
    })
})

/** where the model on screen came from, for Share file: one file, a URL, or several files (a dropped glTF with its parts) */
let modelSource: {file?: File, url?: string, name: string, several?: boolean} | null = null
const formatBytes = (n: number)=> n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' MB'
// the file's name in a URL or path; a file opened in the app has its whole path in one URL segment (asset://), so
// the name is taken after the last slash once decoded
const fileName = (path: string)=> decodeURIComponent(path.split(/[?#]/)[0].split('/').pop() || '').split(/[\\/]/).pop() || 'model'

const states = {
    popupModalOpen: null as null|string,
    modalLoadOptions: {
        autoCenter: true,
        autoScale: true,
        disposeSceneObjects: true,
        cacheAsset: false, // one model at a time: don't keep the opened file (it can be 100+ MB) in the importer's cache
        onBlendLoad, // keeps the preview image of .blend files, shown when the file imports empty
    },
    darkMode: document.documentElement.classList.contains('dark'),
    isLoadingFile: false,
    canvasOverlayVisible: true,
    postProcessing: true,
    lighting: 'scene' as 'scene'|'studio', // the user's choice for files that bring their own lights
}

/** `save`: the user chose it (the toggle); without a saved choice the page follows the system's appearance */
function setDarkMode(dark = false, save = false){
    if(dark){
        document.documentElement.classList.add('dark')
        elements['dark-mode-svg'].style.display = 'none'
        elements['light-mode-svg'].style.display = 'block'
    }else{
        document.documentElement.classList.remove('dark')
        elements['dark-mode-svg'].style.display = 'block'
        elements['light-mode-svg'].style.display = 'none'
    }
    states.darkMode = dark
    if(save) localStorage.appearance = dark ? 'dark' : 'light'
}
// no choice saved: follow the system's appearance when it changes (an iPhone's automatic dark mode at sunset)
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e)=>{
    if(localStorage.appearance === undefined && !checkQL) setDarkMode(e.matches)
})

async function showAlert(title: string, description: string){
    elements['alert-popup-title'].innerText = title
    elements['alert-popup-text'].innerText = description
    return showModal('alert-popup')
}

function toggleSpinner(visible: boolean){
    states.isLoadingFile = visible
    elements['spinner-overlay'].style.display = visible ? 'flex' : 'none'
    elements['spinner-overlay'].style.opacity = visible ? '1' : '0'
}

const modalPopups = {
    ['enter-url-popup']: gid('enter-url-popup')!,
    ['alert-popup']: gid('alert-popup')!,
    ['download-popup']: gid('download-popup')!,
    ['share-popup']: gid('share-popup')!,
    ['folders-popup']: gid('folders-popup')!,
}
elements['close-button'].style.display = 'none'
elements['share-button'].style.display = 'none'
elements['post-process-toggle-button'].style.display = 'none'
elements['lighting-toggle-button'].style.display = 'none'
elements['fit-view-button'].style.display = 'none'
elements['animation-button'].style.display = 'none'
elements['modal-overlay'].style.opacity = '0'
elements['modal-overlay'].style.display = 'none'
elements['spinner-overlay'].style.display = 'none'
elements['spinner-overlay'].style.opacity = '0'

const checkTauri = nativeWrapper.check()
const checkQL = nativeWrapper.checkQL()

// The Draco decoder, the Basis transcoder and the Rhino library ship with the page (libs/, vite.config.ts), so Draco,
// KTX2 and .3dm files open offline and the app downloads no code. Not in the Mac's QuickLook: its page can read only its own file (quicklookjs loadFileURL), so it keeps the
// CDN. The iOS preview serves the page with all its files (ql3d://app/, PreviewViewController.swift), and its sandbox
// has no network, so it uses them like the app.
const pageHasItsFiles = !checkQL || location.protocol === 'ql3d:'
if(pageHasItsFiles){
    DRACOLoader2.DRACO_LIBRARY_PATH = new URL('./libs/draco/', location.href).href
    KTX2LoadPlugin.TRANSCODER_LIBRARY_PATH = new URL('./libs/basis/', location.href).href
    Rhino3dmLoader2.LIBRARY_PATH = new URL('./libs/rhino3dm/', location.href).href
    OCCTLoader.LIBRARY_PATH = new URL('./libs/occt/', location.href).href
}
const native = checkTauri || checkQL
elements['canvas-overlay'].style.opacity = native ? '0' : '1'
elements['canvas-overlay'].style.display = native ? 'none' : 'block'
// the drop screen is visible from the start on the website, except when a share link (?m=) opens a model
if(!native && !getUrlQueryParam('m') && !getUrlQueryParam('model')) track('view')

if(native){
    document.querySelectorAll('.web-only').forEach((v:any)=>v.style.display='none')
}

if(checkQL) {
    document.documentElement.classList.add('quicklook') // minimal branding, see style.css
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'
    elements['canvas-overlay'].style.background = 'transparent'

    elements['top-bar-side-buttons'].style.display = 'none'
}else {
    document.body.style.transition = 'background-color .3s cubic-bezier(0.4, 0, 0.2, 1)'
}

setDarkMode(states.darkMode)

Object.values(modalPopups).forEach(v=>v.style.display = 'none')

// const _fadeOverlay = async (show: boolean, _timeout = 300)=>{
//     let a = show ? elements['canvas-overlay'] : elements['close-button']
//     let b = !show ? elements['canvas-overlay'] : elements['close-button']
//     a.style.display = 'block'
//     b.style.opacity = '0'
//     states.canvasOverlayVisible = show
//     await timeout(20)
//     a.style.opacity = '1'
//     await timeout(_timeout)
//     b.style.display = 'none'
// }
const _fadeOverlay = async (show: boolean, _timeout = 300)=>{
    if(show) track('view') // sent once per page load, the first time the drop screen shows
    elements['close-button'].style.display = show ? 'none' : 'block'
    elements['github-button'].style.display = !show ? 'none' : 'block'
    let a = elements['canvas-overlay']
    if(show) a.style.display = 'block'
    else a.style.opacity = '0'
    states.canvasOverlayVisible = show
    await timeout(20)
    if(show) a.style.opacity = '1'
    await timeout(_timeout)
    if(!show) a.style.display = 'none'
}
let fadingOverlay: Promise<void>|null = null
const fadeOverlay = async (show: boolean, _timeout = 300)=>{
    if(fadingOverlay) fadingOverlay = fadingOverlay.then(()=>_fadeOverlay(show, _timeout))
    else fadingOverlay = _fadeOverlay(show, _timeout)
}

const showModal = async (id: keyof typeof modalPopups)=>{
    if(!modalPopups[id]) return
    elements['modal-overlay'].style.display = 'flex'
    modalPopups[id].style.display = 'flex'
    await timeout(20)
    elements['modal-overlay'].style.opacity = '1'
    await timeout(500)
    states.popupModalOpen = id

}
const closeModal = async ()=>{
    if(!states.popupModalOpen) return
    elements['modal-overlay'].style.opacity = '0'
    await timeout(500)
    elements['modal-overlay'].style.display = 'none'
    Object.values(modalPopups).forEach(v=>v.style.display = 'none')
    states.popupModalOpen = null
}
const checkUrl = (url: string)=>{
    if(!url) return false;
    try {
        new URL(url);
        return true;
    } catch (_) {
        return false;
    }
}

const downloadVersions = {
    mac: '0.3.4',
    win: '0.0.0',
}
const downloadLinks = {
    mac: `https://release.3dviewer.dev/macos/v${downloadVersions.mac}/3D%20Model%20Viewer_${downloadVersions.mac}_universal.dmg`,
    win: ''
} as const

function downloadApp(type: keyof typeof downloadLinks){
    const link =  downloadLinks[type]
    if(type === 'mac') track('download')
    elements['download-popup-title-mac'].style.display = type==='mac' ? 'block' : 'none'
    elements['download-popup-title-win'].style.display = type==='win' ? 'block' : 'none'
    elements['download-popup-text-mac'].style.display = type==='mac' ? 'block' : 'none'
    elements['download-popup-text-win'].style.display = type==='win' ? 'block' : 'none'
    elements['download-popup-link'].href = link
    showModal('download-popup')
    open(link, '_blank')
}

elements['download-button-mac'].onclick = ()=> downloadApp('mac')
elements['download-button-win'].onclick = ()=> downloadApp('win')

// const darkColor = '#0e0e10'
// const lightColor = '#e5e5e7'
const handleEscapeKey = !checkQL
// shipped with the page (public/env, CC0 from Poly Haven), so the lighting works offline; the Mac's QuickLook keeps the CDN (above)
const envMap = getUrlQueryParam('env') ?? (!pageHasItsFiles ? 'https://threejs.org/examples/textures/equirectangular/venice_sunset_1k.hdr'
    : new URL('./env/venice_sunset_1k.hdr', location.href).href)

elements['enter-url-button'].onclick = ()=> showModal('enter-url-popup')
elements['modal-overlay'].onclick = (ev)=>{
    if(ev.target !== elements['modal-overlay']) return
    closeModal()
}
elements['alert-popup-ok-button'].onclick = closeModal
elements['download-popup-close-button'].onclick = closeModal
function closeSharePopup(){
    closeModal()
    // Reset to step 1 after closing
    elements['share-step-1'].style.display = 'block'
    elements['share-step-2'].style.display = 'none'
    elements['share-encrypt-checkbox'].checked = false
    elements['share-password-input'].style.display = 'none'
    elements['share-password-input'].value = ''
}
elements['share-popup-close-button'].onclick = closeSharePopup
elements['share-popup-close-button-2'].onclick = closeSharePopup
elements['share-encrypt-checkbox'].onchange = ()=>{
    const checked = elements['share-encrypt-checkbox'].checked
    elements['share-password-input'].style.display = checked ? 'block' : 'none'
    if(checked) elements['share-password-input'].focus()
}
elements['share-copy-button'].onclick = async ()=>{
    const link = elements['share-popup-input'].value
    if(!link) return
    try {
        await navigator.clipboard.writeText(link)
        // Optionally show a success message
        const originalText = elements['share-copy-button'].innerHTML
        elements['share-copy-button'].innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-5 h-5"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/></svg>'
        await timeout(1500)
        elements['share-copy-button'].innerHTML = originalText
    } catch (err) {
        console.error('Failed to copy:', err)
    }
}

/**
 * Why 3D graphics can't start here, or undefined when they can: WebGL off (a setting, a blocklisted GPU, a remote
 * desktop, a GPU-less virtual machine) or a context that is lost from the start. The check is the call three.js
 * makes first and that fails on such devices (getShaderPrecisionFormat).
 */
function webglUnavailable(): string | undefined {
    try {
        const canvas = document.createElement('canvas')
        const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null
        if(!gl) return 'WebGL is not available'
        if(gl.isContextLost()) return 'the WebGL context was lost'
        if(!gl.getShaderPrecisionFormat(gl.VERTEX_SHADER, gl.HIGH_FLOAT)) return 'WebGL did not answer (no GPU)'
        gl.getExtension('WEBGL_lose_context')?.loseContext()
        return undefined
    } catch (e) {
        return 'WebGL failed: ' + (e as Error)?.message
    }
}

const no3dTitle = "3D graphics aren't available"
const no3dText = "This device couldn't start 3D graphics (WebGL), so models can't be shown here. Turning on hardware acceleration in the browser's settings, or another browser or device, can help."

/**
 * The page without the 3D viewer, when WebGL can't start: the start screen with a notice, and the ways to open a file
 * say why instead of doing nothing. `?no3d` forces it, and with it `?ui=model` or `?ui=share` shows the model screen's
 * controls or the share sheet over an empty view, to check the layout where WebGL is missing (the iOS simulator in a
 * virtual machine).
 */
async function startWithout3D(reason: string) {
    console.error('3D viewer not started:', reason)
    document.documentElement.classList.add('no-3d')
    const notice = document.getElementById('no-3d-notice')!
    notice.querySelector('b')!.textContent = no3dTitle
    notice.querySelector('span')!.textContent = no3dText
    notice.hidden = false
    const explain = ()=> { showAlert(no3dTitle, no3dText) }
    elements['dark-toggle-button'].onclick = ()=> setDarkMode(!states.darkMode, true)
    elements['choose-file-button'].onclick = explain
    elements['enter-url-button'].onclick = explain
    document.querySelectorAll<HTMLElement>('[data-sample], [data-sample-chips] button').forEach(b => b.onclick = explain)
    nativeWrapper.init(async ()=> explain()) // files opened from other apps
    if(checkQL) nativeWrapper.finish()
    else await fadeOverlay(true, 0)

    const ui = getUrlQueryParam('ui')
    if(ui === 'model' || ui === 'share'){
        await fadeOverlay(false, 0)
        document.documentElement.classList.add('has-model')
        setIosModelTitle('DamagedHelmet.glb', 'GLB · 3.8 MB')
        for (const id of ['share-button', 'post-process-toggle-button', 'lighting-toggle-button', 'fit-view-button'] as const) elements[id].style.display = 'block'
        notice.hidden = true
        if(ui === 'share'){
            elements['share-kind-original'].checked = true
            await showModal('share-popup')
        }
    }
}

async function init() {
    const no3d = getUrlQueryParam('no3d') !== null ? 'turned off with ?no3d' : webglUnavailable()
    if(no3d) return startWithout3D(no3d)

    const isMobile = isMobileCheck()
    const isHighPerformance = isHighPerformanceCheck()

    console.log('isMobile', isMobile)
    console.log('isHighPerformance', isHighPerformance)

    // disable desktop only elements on mobile
    // if(isMobile){ // todo: this can be done in css
    //     const elems = document.getElementsByClassName('desktop-only')
    //     for(let i = 0; i < elems.length; i++){
    //         (elems[i] as HTMLElement).style.opacity = '0'
    //         setTimeout(()=>(elems[i] as HTMLElement).style.display = 'none', 500)
    //     }
    // }

    // fadeOverlay(false, 1)

    let viewer: ThreeViewer
    try {
    viewer = new ThreeViewer({
        canvas: document.getElementById('webgi-canvas') as HTMLCanvasElement,
        msaa: !isMobile && isHighPerformance,
        rgbm: false,
        dropzone: {
            domElement: document.getElementById('webgi-canvas-container')||undefined,
            // allowedExtensions: ['gltf', 'glb', 'hdr', 'bin', 'png', 'jpeg', 'webp', 'jpg', 'exr', 'fbx', 'obj'],
            addOptions: {
                autoSetEnvironment: true, // when hdr is dropped
                autoSetBackground: true,
                ...states.modalLoadOptions,
            },
            importOptions: {
                autoImportZipContents: true,
            }
        },
        debug: getUrlQueryParam('debug') !== null,
        renderScale: Math.min(window.devicePixelRatio, isHighPerformance ? 2 : 1.5)
    })
    } catch (e) {
        // WebGL passed the check above but the renderer still couldn't start
        return startWithout3D('the 3D viewer failed to start: ' + ((e as Error)?.message ?? e))
    }
    viewer.scene.backgroundColor = null;
    // viewer.scene.setBackgroundColor(states.darkMode ? darkColor : lightColor)

    const processingPlugins = [
        GLTFAnimationPlugin,
        // new EditorViewWidgetPlugin("bottom-left"),
        // GLTFDracoExportPlugin,
        ClearcoatTintPlugin,
        FragmentClippingExtensionPlugin,
        NoiseBumpMaterialPlugin,
        CustomBumpMapPlugin,
        new ParallaxMappingPlugin(false),
        GLTFKHRMaterialVariantsPlugin,
        // VirtualCamerasPlugin,
        new HDRiGroundPlugin(false, true),
        CanvasSnapshotPlugin,
        MaterialConfiguratorPlugin,
        SwitchNodePlugin,
        InteractionPromptPlugin,
        TransfrSharePlugin,
    ]
    const postProcessPlugins = [
        new ProgressivePlugin(),
        // new GBufferPlugin(HalfFloatType, true, true, true),
        new SSAAPlugin(),
        // new FrameFadePlugin(),
        new VignettePlugin(false),
        new ChromaticAberrationPlugin(false),
        new FilmicGrainPlugin(false),
        new SSAOPlugin(UnsignedByteType, 1),
        AnisotropyPlugin,
        BloomPlugin,
        new DepthOfFieldPlugin(false),
        // OutlinePlugin,
        new SSContactShadowsPlugin(false),
        new SSGIPlugin(UnsignedByteType, 1, false),
        SSReflectionPlugin,
        TemporalAAPlugin,
        new VelocityBufferPlugin(UnsignedByteType, false),
    ]

    const importPlugins = [
        KTX2LoadPlugin,
        KTXLoadPlugin,
        PLYLoadPlugin,
        Rhino3dmLoadPlugin,
        STLLoadPlugin,
        USDZLoadPlugin,
        BlendLoadPlugin,
        ...extraImportPlugins,
        B3DMLoadPlugin, I3DMLoadPlugin, PNTSLoadPlugin, CMPTLoadPlugin,
        GlobeControlsPlugin, EnvironmentControlsPlugin,
        TilesRendererPlugin, DeepZoomImageLoadPlugin,
        /* SlippyMapTilesLoadPlugin,*/
        GaussianSplattingPlugin, // .splat
    ]

    await viewer.addPlugins(postProcessPlugins)
    await viewer.addPlugins(importPlugins)
    await viewer.addPlugins(processingPlugins)

    // .blend packed textures: shrink while decoding to save memory (blend-importer 0.4+, older versions ignore these).
    // QuickLook previews are small and get the least memory, so 1024 and no mipmaps there; phones 1024; else 2048.
    const blendLoader = viewer.getPlugin(BlendLoadPlugin) as (BlendLoadPlugin & {maxTextureSize?: number, downsizedMipmaps?: boolean}) | undefined
    if(blendLoader){
        blendLoader.maxTextureSize = checkQL || isMobile ? 1024 : 2048
        if(checkQL) blendLoader.downsizedMipmaps = false
    }

    const bloom = viewer.getPlugin(BloomPlugin)
    if(bloom){
        bloom.enabled = false
    }

    const sharePlugin = viewer.getPlugin(TransfrSharePlugin)!
    sharePlugin.queryParam = 'm' // this is the default
    // share links open the website, also from the app and quicklook
    sharePlugin.pageUrl = native ? 'https://3dviewer.dev/' : window.location.origin + '/'

    const assetExporterPlugin = viewer.getPlugin(AssetExporterPlugin)!

    const interactionPrompt = viewer.getPlugin(InteractionPromptPlugin)!
    interactionPrompt.disable('viewer') // Start disabled
    // store screenshots (scripts/store-screenshots): ?screenshot on the website gives the script the viewer, to place
    // the camera, and leaves out the hand animation, which turns it
    const screenshotMode = !native && getUrlQueryParam('screenshot') !== null
    if(screenshotMode) (window as any).viewer = viewer

    const gltfAnim = viewer.getPlugin(GLTFAnimationPlugin)!
    gltfAnim.autoplayOnLoad = true
    viewer.canvas.addEventListener('keypress', (ev)=>{
        if(ev.key === 'Space' || ev.key === ' ') gltfAnim.playPauseAnimation()
    })
    // Play/pause for a model with animations (a phone has no Space key). The plugin has no event for its state, which
    // also changes when a non-looping animation ends or with Space; each change asks for a frame (setDirty), so the
    // button follows the state after each frame.
    const animationButton = elements['animation-button']
    let shownAnimationState = ''
    const syncAnimationButton = ()=>{
        const has = gltfAnim.animations.some(a => a.clips.length > 0) && document.documentElement.classList.contains('has-model')
        animationButton.style.display = has ? 'block' : 'none'
        const playing = gltfAnim.animationState === 'playing'
        if(shownAnimationState === String(has) + playing) return
        shownAnimationState = String(has) + playing
        animationButton.classList.toggle('playing', playing)
        animationButton.setAttribute('aria-label', playing ? 'Pause the animation' : 'Play the animation')
        ;(animationButton as any)._tippy?.setContent(playing ? 'Pause' : 'Play')
    }
    animationButton.onclick = ()=> { gltfAnim.playPauseAnimation(); syncAnimationButton() }
    gltfAnim.addEventListener('addAnimation', syncAnimationButton)
    gltfAnim.addEventListener('removeAnimation', syncAnimationButton)
    viewer.addEventListener('postFrame', syncAnimationButton)

    // todo add this to docs
    gltfAnim.addEventListener('checkpointBegin', ()=>{
        const velocity = viewer.getPlugin(VelocityBufferPlugin)
        if(velocity && !velocity.enabled){
            velocity.enabled = true
        }
    })
    gltfAnim.addEventListener('checkpointEnd', ()=>{
        const velocity = viewer.getPlugin(VelocityBufferPlugin)
        if(velocity && velocity.enabled){
            velocity.enabled = false
        }
    })

    // tells people when a file doesn't open, opens empty, or opens with parts missing
    const loadReport = new LoadReport(viewer.assetManager.importer, {
        quicklook: checkQL,
        version: __APP_VERSION__,
        app: checkQL ? 'Quick Look' : !checkTauri ? 'web' : nativeWrapper.platform() === 'ios' ? 'iOS app' : 'Mac app',
        ignore: (path)=> path === envMap,
        modelRoot: ()=> viewer.scene.modelRoot,
        onFailed: ()=> {
            fileStates = {}
            toggleSpinner(false)
            if(!checkQL) clearBlendPreview() // quicklook keeps the .blend's own preview image when the file didn't open
            if(!checkQL && !states.canvasOverlayVisible) fadeOverlay(true)
        },
        // the app may not read some files the model links to: ask for their folder, then open the model again
        allowFolder: nativeFolders.available() ? async (main, blocked)=> {
            if(!await allowFolderFor(filesUrlPath(main), blocked)) return false
            loadModel(main)
            return true
        } : undefined,
    })
    if(nativeFolders.available()){
        setupFolders({show: showModal, close: closeModal, alert: showAlert})
        ;(window as any).openFolders = openFolders // the Mac app's menu: 3D Viewer > Folders… (src-tauri/src/lib.rs)
    }

    // a material whose shader fails isn't drawn (three.js only logs it): say so, once for each model
    viewer.renderManager.addEventListener('shaderError', (e)=> loadReport.renderError(e))

    const canvasContainer = document.getElementById('webgi-canvas-container')!
    // a .blend dropped or picked: show its preview image while it loads (the importer's event has the File)
    viewer.assetManager.importer.addEventListener('importFiles', (e: any)=>{
        if(e.state !== 'start' || !e.files) return
        for (const [p, f] of e.files as Map<string, File>) showEarlyBlendPreview(canvasContainer, f, p)
    })

    // QuickLook shows its own spinner over the page until finishedLoading (quicklookjs loadingStrategy 'waitForSignal',
    // bundle-mac-quicklook.mjs). Reveal the page as soon as it shows something: a .blend's preview image, our spinner after
    // a second, or the model
    let quickLookRevealed = false
    const revealQuickLook = ()=>{
        if(quickLookRevealed) return
        quickLookRevealed = true
        nativeWrapper.finish()
    }

    const loadModel = async (url: string|IAsset, ops?: ImportAddOptions)=> {
        const path = typeof url === 'string' ? url : url.path
        const blob = typeof url !== 'string' && url.file instanceof Blob ? url.file : undefined
        modelSource = blob ? {file: blob instanceof File ? blob : new File([blob], fileName(path)), name: (blob as File).name || fileName(path)}
            : {url: path, name: fileName(path)}
        // a local file (QuickLook, opened in the app): its preview is painted before the import blocks the page;
        // a URL: shown while it downloads
        if(typeof url === 'string') showEarlyBlendPreview(canvasContainer, url, path)
        else if(url.file && await showBlendPreviewsFirst(canvasContainer, [[path, url.file]]) && checkQL) revealQuickLook()
        // a file in the app (files:// protocol): the reads it refuses are counted from here (src-tauri/src/files.rs)
        const onDisk = nativeFolders.available() && typeof url === 'string' && filesUrlPath(url) !== undefined
        if(onDisk) await nativeFolders.takeBlockedReads()
        loadReport.begin([path], ops?.fileExtension)
        if(typeof url !== 'string') loadReport.setSize(url.file?.size)
        try {
            const a = await viewer.load(url, {...states.modalLoadOptions, ...ops|| {}})
            if(a?.userData?.library) delete a.userData.library // for collada files, todo remove in next threepipe update
        } catch (e) {
            // reported to the user by loadReport; not rethrown, so the app and quicklook still finish loading
            console.error('Error loading model:', e)
            loadReport.error(e)
        } finally {
            if(onDisk) loadReport.setBlocked(await nativeFolders.takeBlockedReads())
            loadReport.end()
        }
    }

    const loadEnteredUrl = async (value?: string)=>{
        value = value || elements['enter-url-input'].value
        if(!checkUrl(value)) return
        track('model_open', 'url')
        await Promise.all([
            closeModal(),
            loadModel(value)])
    }

    const removeModel = ()=>{
        if(states.isLoadingFile) return
        modelSource = null
        viewer.canvas.blur()
        viewer.scene.disposeSceneModels(true)
        clearBlendPreview()
        loadReport.clear()
        viewer.scene.backgroundColor = null;
        if(interactionPrompt) interactionPrompt.disable('viewer')
        elements['share-button'].style.display = 'none'
        elements['post-process-toggle-button'].style.display = 'none'
        elements['lighting-toggle-button'].style.display = 'none'
        elements['fit-view-button'].style.display = 'none'
        elements['animation-button'].style.display = 'none'
        document.documentElement.classList.remove('has-model')
        setIosModelTitle('', '')
        fadeOverlay(true)
    }

    const setPostProcessing = (enable: boolean)=>{
        const plugins = [SSReflectionPlugin,
            SSAOPlugin, TonemapPlugin, BloomPlugin,
            TemporalAAPlugin, VelocityBufferPlugin,
            VignettePlugin, ChromaticAberrationPlugin, FilmicGrainPlugin,
            DepthOfFieldPlugin, OutlinePlugin, SSContactShadowsPlugin, SSGIPlugin,
        ]
        for (const plugin of plugins) {
            const p  = viewer.getPlugin(plugin.PluginType)
            if(p){
                if(enable) p.enable('viewer')
                else p.disable('viewer')
            }
        }
        if(enable) for (const plugin of heavyEffects) viewer.getPlugin(plugin.PluginType)?.enable('performance')
        states.postProcessing = enable
        elements['post-process-toggle-button'].setAttribute('aria-pressed', String(enable))
    }

    // heavy screen-space effects start off in quicklook (tight time and memory limits) and on phones and tablets.
    // the post-processing button turns them on.
    const heavyEffects = [SSReflectionPlugin, SSAOPlugin, TemporalAAPlugin, VelocityBufferPlugin,
        SSGIPlugin, SSContactShadowsPlugin, DepthOfFieldPlugin, BloomPlugin]
    if(checkQL || isMobile){
        for (const plugin of heavyEffects) viewer.getPlugin(plugin.PluginType)?.disable('performance')
        states.postProcessing = false
    }
    // the button shows whether the effects are on (the iOS toolbar tints it)
    elements['post-process-toggle-button'].setAttribute('aria-pressed', String(states.postProcessing))

    // Share: the model's own file ("original", when that file is the whole model: glb, blend, usdz, stl...) or the
    // scene converted to one GLB. Formats that point to other files (a .gltf with its .bin and textures, an .obj with
    // its .mtl) and models dropped as several files can only be shared converted. Either can go to the system share
    // sheet (where the browser can share files; on iPhone and iPad it also has Save to Files), be downloaded, or be
    // uploaded as a link. A password is only possible for the converted GLB: threepipe encrypts the GLB it exports.
    // Safari only opens the share sheet right after a tap, so the chosen file is prepared before the tap.
    // An STL for 3D printing: the meshes, in the file's own units (millimetres for CAD, STL, 3MF and most mesh formats;
    // the metre formats are made millimetres), Z up, as slicers expect. Not the scaled and centred model on screen.
    type ShareKind = 'original'|'glb'|'stl'
    const selfContained = ['glb', 'blend', 'usdz', 'stl', 'ply', '3mf', '3dm', 'fbx', 'splat', 'drc', 'pcd', 'xyz', 'vox',
        'amf', 'gcode', 'vtk', 'b3dm', 'i3dm', 'pnts', 'cmpt', 'mpd', 'step', 'stp', 'iges', 'igs', 'brep', 'brp']
    const canShareFiles = typeof navigator.canShare === 'function' &&
        navigator.canShare({files: [new File([''], 'model.glb', {type: 'model/gltf-binary'})]})
    // iPhone and iPad: the share sheet has Save to Files, so no separate download
    const shareSheetSaves = canShareFiles && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
    let shareKind: ShareKind = 'glb'
    let prepared = new Map<ShareKind, Promise<File|null>>()
    const originalIsWhole = ()=> !!modelSource && !modelSource.several &&
        selfContained.includes(modelSource.name.split('.').pop()?.toLowerCase() ?? '')
    const readOriginal = async (): Promise<File|null> => {
        const source = modelSource
        if(source?.file) return source.file
        if(source?.url) {
            const res = await fetch(source.url) // loaded a moment ago: from the browser cache
            if(res.ok) return new File([await res.blob()], source.name)
        }
        return null
    }
    const convertToGlb = async (): Promise<File|null> => {
        const blob = await viewer.exportScene({format: 'glb'})
        if(!blob) return null
        return new File([blob], (modelSource?.name ?? 'model').replace(/\.[^.]+$/, '') + '.glb', {type: 'model/gltf-binary'})
    }
    const metreFormats = ['gltf', 'glb', 'blend', 'usdz', 'usda', 'usdc', 'vrm']
    const meshesToExport = ()=> {
        const meshes: {mesh: IObject3D, root: IObject3D}[] = []
        for (const root of viewer.scene.modelRoot.children) root.traverseVisible((o: IObject3D) => {
            if(o.isMesh && o.geometry?.getAttribute('position')) meshes.push({mesh: o, root})
        })
        return meshes
    }
    const convertToStl = async (): Promise<File|null> => {
        const meshes = meshesToExport()
        if(!meshes.length) return null
        const ext = modelSource?.name.split('.').pop()?.toLowerCase() ?? ''
        const unit = metreFormats.includes(ext) ? 1000 : 1
        // Y up to Z up, and the unit
        const toPrint = new Matrix4().makeRotationX(Math.PI / 2).multiply(new Matrix4().makeScale(unit, unit, unit))
        const group = new Object3D()
        for (const {mesh, root} of meshes) {
            root.updateWorldMatrix(true, true)
            // the mesh in its file's space (undoing the viewer's centring and scaling), turned as the file is shown
            const fileSpace = new Matrix4().makeRotationFromQuaternion(root.quaternion)
                .multiply(new Matrix4().copy(root.matrixWorld).invert()).multiply(mesh.matrixWorld)
            const copy = new Mesh(mesh.geometry!)
            copy.matrixAutoUpdate = false
            copy.matrix.copy(toPrint).multiply(fileSpace)
            group.add(copy)
        }
        group.updateMatrixWorld(true)
        const data = new STLExporter().parse(group, {binary: true}) as DataView
        return new File([data.buffer as ArrayBuffer], (modelSource?.name ?? 'model').replace(/\.[^.]+$/, '') + '.stl', {type: 'model/stl'})
    }
    const prepare = (kind: ShareKind)=> {
        if(!prepared.has(kind)) prepared.set(kind, (kind === 'original' ? readOriginal() : kind === 'stl' ? convertToStl() : convertToGlb())
            .catch(e => { console.error('Share: could not prepare the ' + kind + ' file', e); return null }))
        return prepared.get(kind)!
    }
    const setShareKind = async (kind: ShareKind)=> {
        shareKind = kind
        elements['share-kind-original'].checked = kind === 'original'
        elements['share-kind-glb'].checked = kind === 'glb'
        elements['share-kind-stl'].checked = kind === 'stl'
        const encrypt = elements['share-encrypt-checkbox']
        encrypt.disabled = kind !== 'glb'
        if(encrypt.disabled){
            encrypt.checked = false
            elements['share-password-input'].style.display = 'none'
        }
        const buttons = [elements['share-file-button'], elements['share-download-button']]
        for (const b of buttons) b.disabled = true
        const file = await prepare(kind)
        if(shareKind !== kind) return
        for (const b of buttons) b.disabled = !file
    }
    const shareFile = async ()=>{
        const file = await prepare(shareKind)
        if(!file) return
        try {
            await navigator.share({files: [file], title: file.name})
            track('share')
        } catch (e) {
            if((e as Error)?.name !== 'AbortError') console.error('Share file failed:', e)
        }
    }
    const downloadFile = async ()=>{
        const file = await prepare(shareKind)
        if(!file) return
        const a = document.createElement('a')
        a.href = URL.createObjectURL(file)
        a.download = file.name
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    }
    const shareLinkNative = async ()=>{
        const url = elements['share-popup-input'].value
        if(!url.startsWith('http')) return
        try {
            await navigator.share({url, title: '3D model'})
        } catch (e) {
            if((e as Error)?.name !== 'AbortError') console.error('Share link failed:', e)
        }
    }

    const handleShare = async ()=>{
        prepared = new Map() // the model may have changed since the popup was last open
        const whole = originalIsWhole()
        elements['share-kind-original'].disabled = !whole
        elements['share-kind-stl'].disabled = meshesToExport().length === 0 // a point cloud, lines only
        elements['share-original-name'].textContent = whole ? modelSource!.name
            : modelSource?.several ? 'Several files: share the optimized GLB' : 'Points to other files: share the optimized GLB'
        elements['share-file-button'].style.display = canShareFiles ? 'inline-flex' : 'none'
        elements['share-download-button'].style.display = shareSheetSaves ? 'none' : 'inline-flex'
        elements['share-link-native-button'].style.display = typeof navigator.share === 'function' ? 'inline-flex' : 'none'
        // Reset to step 1 and show modal
        elements['share-step-1'].style.display = 'block'
        elements['share-step-2'].style.display = 'none'
        elements['share-encrypt-checkbox'].checked = false
        elements['share-password-input'].style.display = 'none'
        elements['share-password-input'].value = ''
        void setShareKind(whole ? 'original' : 'glb')
        await showModal('share-popup')
    }

    // the original file as it is, or the STL: uploaded under its own name, so the viewer knows its format from the link
    const uploadFile = async (kind: 'original'|'stl'): Promise<string> => {
        const file = await prepare(kind)
        if(!file) throw new Error('the ' + kind + ' file could not be made')
        const res = await fetch(new URL(sharePlugin.serverUrl).origin + '/' + encodeURIComponent(file.name), {method: 'PUT', body: file})
        if(res.status !== 200) throw new Error('upload failed: ' + res.status)
        const url = (await res.text()).trim()
        new URL(url) // throws when the service did not return a link
        return url + sharePlugin.rawSuffix
    }

    const generateShareLink = async ()=>{
        try {
            const useEncryption = shareKind === 'glb' && elements['share-encrypt-checkbox'].checked
            const password = elements['share-password-input'].value

            if(useEncryption && !password){
                elements['share-password-input'].focus()
                return
            }

            // Show step 2 with loading state
            elements['share-step-1'].style.display = 'none'
            elements['share-step-2'].style.display = 'block'
            elements['share-popup-input'].value = 'Generating link...'

            assetExporterPlugin.exportOptions.encrypt = useEncryption
            assetExporterPlugin.exportOptions.encryptKey = useEncryption ? password : ''

            const fileUrl = shareKind === 'glb' ? await sharePlugin.getLink() : await uploadFile(shareKind)
            const link = `${sharePlugin.pageUrl}?${sharePlugin.queryParam}=${fileUrl}`

            elements['share-popup-input'].value = link
            track('share')

            // Auto-copy to clipboard
            try {
                await navigator.clipboard.writeText(link)
            } catch (err) {
                console.error('Failed to auto-copy:', err)
            }
        } catch (err) {
            console.error('Failed to generate share link:', err)
            elements['share-popup-input'].value = 'Error generating link'
        }
    }

    const dropzone = viewer.getPlugin(DropzonePlugin)!
    elements['choose-file-button'].onclick = ()=> dropzone.promptForFile()
    // the dropzone handles both: a drag and drop (native 'drop' event) and the file picker of promptForFile ('change')
    dropzone.addEventListener('drop', (e)=> {
        loadReport.end() // begun by the importer's 'importFiles' event
        const files = [...e.files.values()]
        modelSource = files.length === 1 ? {file: files[0], name: files[0].name} : {name: files[0]?.name ?? 'model', several: true}
        track('model_open', e.nativeEvent?.type === 'drop' ? 'drop' : 'file')
    })
    elements['close-button'].onclick = removeModel
    elements['share-button'].onclick = handleShare
    elements['share-generate-button'].onclick = generateShareLink
    elements['share-new-link-button'].onclick = handleShare
    elements['share-file-button'].onclick = shareFile
    elements['share-download-button'].onclick = downloadFile
    elements['share-kind-original'].onchange = ()=> setShareKind('original')
    elements['share-kind-glb'].onchange = ()=> setShareKind('glb')
    elements['share-kind-stl'].onchange = ()=> setShareKind('stl')
    elements['share-link-native-button'].onclick = shareLinkNative
    elements['enter-url-load-button'].onclick = ()=>loadEnteredUrl()
    elements['enter-url-input'].onkeydown = (ev)=>{
        if(ev.key === 'Enter') loadEnteredUrl()
    }
    elements['dark-toggle-button'].onclick = ()=> {
        // viewer.scene.setBackgroundColor(states.darkMode ? lightColor : darkColor)
        setDarkMode(!states.darkMode, true)
    }
    elements['post-process-toggle-button'].onclick = ()=> {
        // viewer.scene.setBackgroundColor(states.darkMode ? lightColor : darkColor)
        setPostProcessing(!states.postProcessing)
    }

    // remove model on escape key
    if(handleEscapeKey) document.onkeydown = (ev)=>{
        if(!states.canvasOverlayVisible && ev.key === 'Escape') removeModel()
    }

    initSamples((url)=>{
        track('model_open', 'sample')
        return loadModel(url)
    })

    // studio lights: for models without lights of their own (most glTF). See setLighting
    const studioLights = [
        new HemisphereLight(0xffffff, 0x444444, 3),
        new DirectionalLight(0xeeeeff, 3),
        new AmbientLight(0xeeeeff, 0.25),
    ]
    for (const l of studioLights) viewer.scene.addObject(l, {addToRoot: true})

    /**
     * Lighting of the model: 'scene' = the lights that came with the file (a Blender scene) and the environment map
     * dimmed for reflections; 'studio' = our lights and the full environment map, the file's lights hidden (they then
     * draw nothing and cast no shadows). QuickLook always uses studio lights (consistent, fewer draws and shadow
     * passes); elsewhere a file with lights opens with them, and the lighting button switches.
     */
    const defaultEnvIntensity = viewer.scene.environmentIntensity
    const fileLights = ()=>{
        const lights: any[] = []
        viewer.scene.modelRoot.traverse((o: any)=>{ if(o.isLight && !o.isAmbientLight) lights.push(o) })
        return lights
    }
    const setLighting = (mode: 'scene'|'studio')=>{
        const lights = fileLights()
        const scene = mode === 'scene' && lights.length > 0
        for (const l of lights) l.visible = scene
        for (const l of studioLights) l.visible = !scene
        viewer.scene.environmentIntensity = scene ? defaultEnvIntensity * 0.25 : defaultEnvIntensity
        states.lighting = mode
        elements['lighting-toggle-button'].setAttribute('aria-pressed', String(scene))
        viewer.renderManager.shadowBudgetNeedsUpdate() // only visible lights count for the shadow budget
        viewer.setDirty()
    }
    elements['lighting-toggle-button'].onclick = ()=> setLighting(states.lighting === 'scene' ? 'studio' : 'scene')

    // tone mapping: a .blend brings Blender's view transform and exposure; any other model gets the viewer's defaults back
    const tonemap = viewer.getPlugin(TonemapPlugin)
    const defaultTonemap = tonemap ? {toneMapping: tonemap.toneMapping, exposure: tonemap.exposure} : undefined
    const toneMappings = {NoToneMapping, LinearToneMapping, AgXToneMapping, NeutralToneMapping}
    // autoScale gives every model the same size, and the camera stays where it is: on a narrow (portrait) screen the
    // horizontal view is small, so a wide model is cut off at the sides. Move the camera back along its view until
    // the model's bounding sphere fits the narrower of the two view angles: it then stays in view from any side the
    // camera orbits to (the hand animation turns it at once; a box fit for the current view is cut off as soon as
    // the camera turns). Where it fits already (most models on a wide screen), the framing stays as it is
    const fitCameraToModel = ()=>{
        const camera = viewer.scene.mainCamera
        const box = new Box3B().expandByObject(viewer.scene.modelRoot, false, true)
        if(box.isEmpty() || !camera.isPerspectiveCamera || camera.fov === undefined) return
        const sphere = box.getBoundingSphere(new Sphere())
        const vFov = MathUtils.degToRad(camera.fov)
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect)
        const target = camera.target
        const fitting = sphere.radius / Math.sin(Math.min(vFov, hFov) / 2) + sphere.center.distanceTo(target)
        const distance = camera.position.distanceTo(target)
        if(!(fitting > distance) || distance <= 0) return
        camera.position.sub(target).multiplyScalar(fitting / distance).add(target)
        camera.setDirty()
    }

    // A .blend opens with the view Blender opens it with: its saved 3D viewport, or the scene's camera when that
    // viewport looked through it. The view is in the file's space: autoCenter and autoScale moved and scaled the
    // model, so it goes through the model's world matrix. Blender fits the view's angle to the window's larger side.
    // The orbit controls keep the camera upright, so a rolled view comes out level.
    const defaultFov = viewer.scene.mainCamera.fov
    // where the camera starts: each model that doesn't bring its own view (a .blend's) is framed from here. Without it
    // a model opened after a .blend (or after the person zoomed out) kept that camera: fitCameraToModel only moves back
    const defaultView = {position: viewer.scene.mainCamera.position.clone(), target: viewer.scene.mainCamera.target.clone()}
    // Whether a view shows the model: its bounding sphere at least partly on screen and at least a tenth of the view's
    // narrower side across. A file saved with a view that doesn't (Blender's untouched startup view on a small model,
    // or a view turned away from it) opens framed like any other model instead of as a dot.
    const showsModel = (object: IObject3D, position: Vector3, target: Vector3, fovDeg: number, aspect: number)=>{
        const box = new Box3B().expandByObject(object, false, true)
        if(box.isEmpty()) return true
        const sphere = box.getBoundingSphere(new Sphere())
        const toCenter = sphere.center.clone().sub(position)
        const distance = toCenter.length()
        if(distance <= sphere.radius) return true // the view is inside the model (a room, a landscape)
        const vFov = MathUtils.degToRad(fovDeg)
        const halfView = Math.min(vFov, 2 * Math.atan(Math.tan(vFov / 2) * aspect)) / 2
        const angularRadius = Math.asin(sphere.radius / distance)
        const offAxis = toCenter.angleTo(target.clone().sub(position))
        return angularRadius >= 0.1 * halfView && offAxis - angularRadius < halfView
    }
    const applyBlendViewport = (object: IObject3D, view: BlendViewport)=>{
        const camera = viewer.scene.mainCamera
        if(!camera.isPerspectiveCamera || camera.fov === undefined) return false
        object.updateMatrixWorld(true)
        const sceneCamera = view.type === 'camera' && view.camera ? object.getObjectByName(view.camera) as IObject3D|undefined : undefined
        const position = new Vector3(), target = new Vector3()
        let fov: number
        if(sceneCamera?.isCamera){
            // through the scene's camera: its place and angle; it orbits around the model's centre, at its depth
            sceneCamera.getWorldPosition(position)
            const forward = sceneCamera.getWorldDirection(new Vector3())
            const center = new Box3B().expandByObject(object, false, true).getCenter(new Vector3())
            const depth = Math.max(center.clone().sub(position).dot(forward), 1e-3)
            target.copy(position).addScaledVector(forward, depth)
            fov = (sceneCamera as any).fov ?? camera.fov
        } else {
            position.fromArray(view.position).applyMatrix4(object.matrixWorld)
            target.fromArray(view.target).applyMatrix4(object.matrixWorld)
            const aspect = camera.aspect || 1
            const larger = MathUtils.degToRad(view.fov)
            fov = MathUtils.radToDeg(aspect >= 1 ? 2 * Math.atan(Math.tan(larger / 2) / aspect) : larger)
        }
        if(!(position.distanceTo(target) > 0)) return false
        if(!showsModel(object, position, target, fov, camera.aspect || 1)) return false
        camera.position.copy(position)
        camera.target.copy(target)
        camera.fov = fov
        camera.setDirty()
        return true
    }

    // Fit in view: the whole model, from where the camera looks now (threepipe's fit, as the editor's Fit View button)
    elements['fit-view-button'].onclick = ()=> viewer.fitToView(undefined, 1.5, 600)

    viewer.scene.addEventListener('addSceneObject', (e)=> {
        const viewport = takeBlendViewport()
        if(!(viewport && e.object && applyBlendViewport(e.object, viewport))){
            const camera = viewer.scene.mainCamera
            if(defaultFov !== undefined) camera.fov = defaultFov // back from a .blend's view angle
            camera.position.copy(defaultView.position)
            camera.target.copy(defaultView.target)
            camera.setDirty()
            fitCameraToModel()
        }
        const view = takeBlendViewSettings()
        if(tonemap && defaultTonemap){
            tonemap.toneMapping = view ? toneMappings[view.toneMapping] ?? defaultTonemap.toneMapping : defaultTonemap.toneMapping
            tonemap.exposure = view ? view.toneMappingExposure : defaultTonemap.exposure
        }
        toggleSpinner(false)
        loadReport.previewReplaced(showBlendPreview(document.getElementById('webgi-canvas-container')!, viewer.scene.modelRoot, checkQL))
        if(interactionPrompt && !checkQL && !screenshotMode) interactionPrompt.enable('viewer') // no hand animation in quicklook
        elements['share-button'].style.display = 'block'
        elements['post-process-toggle-button'].style.display = 'block'
        elements['fit-view-button'].style.display = 'block'
        document.documentElement.classList.add('has-model')
        if(modelSource){
            const ext = modelSource.name.split('.').pop()?.toUpperCase() ?? ''
            const size = modelSource.file?.size
            setIosModelTitle(modelSource.name, [ext, size ? formatBytes(size) : ''].filter(Boolean).join(' · '))
        }
        const hasLights = fileLights().length > 0
        elements['lighting-toggle-button'].style.display = hasLights && !checkQL ? 'block' : 'none'
        setLighting(checkQL ? 'studio' : states.lighting)
        // fadeOverlay(false)
    })

    let fileStates:any = {}
    function checkStates(){
        const fStates = Object.values(fileStates)
        if(fStates.every((v:any)=>v === 'error')){
            // a failed file can be a part of a model that is still loading, like a texture. Whether the load failed
            // is decided by loadReport when it ends (onFailed: spinner off, back to the drop screen)
            fileStates = {}
        }
        if(fStates.every((v:any)=>v === 'done')){
            fileStates = {}
            toggleSpinner(false)
            // fadeOverlay(false)
        }
    }

    viewer.assetManager.importer.addEventListener('importFile', (e)=>{
        if(!e.path) return
        if(e.path === envMap) return
        // console.log('importFile', e.path, e)
        // a download starting shows the spinner; the error of a part that comes after a failed load (a .gltf's textures,
        // once its .bin failed) leaves the drop screen as it is
        if(e.state === 'downloading'){
            if(states.canvasOverlayVisible) fadeOverlay(false)
            if(!states.isLoadingFile && !viewer.scene.modelRoot.children.length) toggleSpinner(true)
        }
        fileStates[e.path] = e.state
        checkStates()
    })
    const envPromise = viewer.setEnvironmentMap(envMap)
    const promises: Promise<any>[] = [envPromise]

    const loadFile = async (op?: { file?: File, path: string, url?: string })=>{
        if(checkQL) setTimeout(revealQuickLook, 1000)
        if (op?.url) return loadModel(op.url) // a file opened in the app, through the asset protocol (tauri-helpers.ts)
        if (!op?.file) {
            console.log('No file provided');
        } else {
            op.path = op.path.replace(/^file:\/\//, '') // remove file:// for tauri files
            return loadModel(op).catch(e => {
                console.error('Error loading model:', e);
                throw e;
            })
        }
    }

    const nativePromises = nativeWrapper.init(loadFile)

    if(nativePromises.length > 0)
        promises.push(...nativePromises)
    else if(native && states.canvasOverlayVisible)
        await fadeOverlay(true, 0)

    await Promise.all(promises)

    if(native && states.canvasOverlayVisible)
        await fadeOverlay(true, 0) // no file

    revealQuickLook()

    const updateCheck = nativeWrapper.checkUpdate()

    const updateResponse = await updateCheck;
    // console.log(updateResponse)
    if(updateResponse?.available && await nativeWrapper.askUpdate(updateResponse)){
        nativeWrapper.doUpdate(updateResponse)
    } else if(checkTauri && !checkQL && nativeWrapper.platform() === 'macos' && !localStorage.getItem('movedNoticeShown')){
        // one-time notice about the new name and domain (0.3.4), for the Mac app's users: the iOS app is new
        localStorage.setItem('movedNoticeShown', '1')
        await showAlert('3D Model Viewer is now 3D Viewer',
            'The website has moved to 3dviewer.dev. This app still tells you when an update is out, and a new version with more features is on the way.')
    }

    // const result = await viewer.load('https://threejs.org/examples/models/gltf/DamagedHelmet/glTF/DamagedHelmet.gltf', {
    //     autoCenter: true,
    //     autoScale: true,
    // })
    // console.log(result)
    // await timeout(500)
    // fadeOverlay(true, 300)

    if(!native){
        const download = getUrlQueryParam('download')!==null
        const isMac = getUrlQueryParam('mac')!==null
        const isWin = getUrlQueryParam('win')!==null
        if(download){
            await timeout(200)
            if(isMac) downloadApp('mac')
            else if(isWin) downloadApp('win')
        }
        const model = getUrlQueryParam('m') || getUrlQueryParam('model')
        if (model) {
            const ext = getUrlQueryParam('ext') || getUrlQueryParam('model-extension') || undefined
            track('model_open', 'link')
            await Promise.all([
                closeModal(),
                loadModel(model, {fileExtension: ext})]
            )
        }
    }


}

document.addEventListener('DOMContentLoaded', init)
