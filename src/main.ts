import {
    AmbientLight,
    CameraViewPlugin,
    CanvasSnapshotPlugin,
    ChromaticAberrationPlugin,
    ClearcoatTintPlugin,
    CustomBumpMapPlugin,
    DirectionalLight,
    DropzonePlugin,
    // EditorViewWidgetPlugin,
    FilmicGrainPlugin,
    FragmentClippingExtensionPlugin,
    FrameFadePlugin,
    // GBufferPlugin,
    getUrlQueryParam,
    GLTFAnimationPlugin,
    GLTFKHRMaterialVariantsPlugin,
    GLTFMeshOptDecodePlugin,
    // HalfFloatType,
    HDRiGroundPlugin,
    HemisphereLight,
    IAsset,
    InteractionPromptPlugin,
    KTX2LoadPlugin,
    KTXLoadPlugin,
    NoiseBumpMaterialPlugin,
    ParallaxMappingPlugin,
    PartialRecord,
    PLYLoadPlugin,
    ProgressivePlugin,
    Rhino3dmLoadPlugin,
    SSAAPlugin,
    // SSAOPlugin,
    STLLoadPlugin,
    ThreeViewer,
    timeout,
    // UnsignedByteType,
    USDZLoadPlugin,
    VignettePlugin
} from 'threepipe'
import './style.css'
import {extraImportPlugins} from '@threepipe/plugins-extra-importers'
import {initSamples} from './sample-files.ts'
import tippy from 'tippy.js';
import 'tippy.js/dist/tippy.css';
import {isHighPerformanceCheck, isMobileCheck} from './device-checks.ts'
import {nativeWrapper} from './tauri-helpers.ts'
import {MaterialConfiguratorPlugin, SwitchNodePlugin} from "@threepipe/plugin-configurator";
import {BlendLoadPlugin} from "@threepipe/plugin-blend-importer";

// todo
// import draco_decoder from './libs/draco_decoder.1.5.6.js?raw'
// DRACOLoader2.SetDecoderJsString(draco_decoder)
// todo preload also

function gid(elementId: string){
    return document.getElementById(elementId)
}

const elements = {
    ['dark-toggle-button']: gid('dark-toggle-button')!,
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
}
const tooltips: PartialRecord<keyof typeof elements, string> = {
    ['dark-toggle-button']: 'Toggle dark mode',
    ['github-button']: 'Github Library',
    ['close-button']: 'Close model',
    // ['choose-file-button']: 'Choose file',
    // ['enter-url-button']: 'Enter URL',
    // ['enter-url-load-button']: 'Load URL',
}

Object.entries(tooltips).forEach(([key, value])=>{
    tippy(elements[key as keyof typeof elements], {
        content: value,
        placement: 'bottom',
    })
})

const states = {
    popupModalOpen: null as null|string,
    modalLoadOptions: {
        autoCenter: true,
        autoScale: true,
        disposeSceneObjects: true,
    },
    darkMode: document.documentElement.classList.contains('dark'),
    isLoadingFile: false,
    canvasOverlayVisible: true,
}

function setDarkMode(dark = false){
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
    localStorage.theme = dark ? 'dark' : 'light'

    // todo Whenever the user explicitly chooses to respect the OS preference
    // localStorage.removeItem('theme')
}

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
}
elements['close-button'].style.display = 'none'
elements['modal-overlay'].style.opacity = '0'
elements['modal-overlay'].style.display = 'none'
elements['spinner-overlay'].style.display = 'none'
elements['spinner-overlay'].style.opacity = '0'

const checkTauri = nativeWrapper.check()
const checkQL = nativeWrapper.checkQL()
const native = checkTauri || checkQL
elements['canvas-overlay'].style.opacity = native ? '0' : '1'
elements['canvas-overlay'].style.display = native ? 'none' : 'block'

if(native){
    document.querySelectorAll('.web-only').forEach((v:any)=>v.style.display='none')
}

if(checkQL) {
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
    mac: '0.3.2',
    win: '0.0.0',
}
const downloadLinks = {
    mac: `https://release.3dviewer.xyz/macos/v${downloadVersions.mac}/3D%20Model%20Viewer_${downloadVersions.mac}_universal.dmg`,
    win: ''
} as const

function downloadApp(type: keyof typeof downloadLinks){
    const link =  downloadLinks[type]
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
const envMap = 'https://threejs.org/examples/textures/equirectangular/venice_sunset_1k.hdr'

elements['enter-url-button'].onclick = ()=> showModal('enter-url-popup')
elements['modal-overlay'].onclick = (ev)=>{
    if(ev.target !== elements['modal-overlay']) return
    closeModal()
}
elements['alert-popup-ok-button'].onclick = closeModal
elements['download-popup-close-button'].onclick = closeModal

async function init() {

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

    const viewer = new ThreeViewer({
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
    viewer.scene.backgroundColor = null;
    // viewer.scene.setBackgroundColor(states.darkMode ? darkColor : lightColor)

    const processingPlugins = [
        GLTFAnimationPlugin,
        // new EditorViewWidgetPlugin("bottom-left"),
        CameraViewPlugin,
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
        // TransfrSharePlugin,
    ]
    const postProcessPlugins = [
        new ProgressivePlugin(),
        // new GBufferPlugin(HalfFloatType, true, true, true),
        new SSAAPlugin(),
        new FrameFadePlugin(),
        new VignettePlugin(false),
        new ChromaticAberrationPlugin(false),
        new FilmicGrainPlugin(false),
        // new SSAOPlugin(UnsignedByteType, 1),
    ]

    const importPlugins = [
        KTX2LoadPlugin,
        KTXLoadPlugin,
        PLYLoadPlugin,
        Rhino3dmLoadPlugin,
        STLLoadPlugin,
        USDZLoadPlugin,
        BlendLoadPlugin,
        new GLTFMeshOptDecodePlugin(false, document.head), // todo test
        ...extraImportPlugins,
    ]

    await viewer.addPlugins(postProcessPlugins)
    await viewer.addPlugins(importPlugins)
    await viewer.addPlugins(processingPlugins)

    const gltfAnim = viewer.getPlugin(GLTFAnimationPlugin)!
    gltfAnim.autoplayOnLoad = true
    viewer.canvas.addEventListener('keypress', (ev)=>{
        if(ev.key === 'Space' || ev.key === ' ') gltfAnim.playPauseAnimation()
    })

    const loadModel = async (url: string|IAsset)=> viewer.load(url, states.modalLoadOptions)

    const loadEnteredUrl = async ()=>{
        const value = elements['enter-url-input'].value
        if(!checkUrl(value)) return
        await Promise.all([
            closeModal(),
            loadModel(value)])
    }

    const removeModel = ()=>{
        if(states.isLoadingFile) return
        viewer.canvas.blur()
        viewer.scene.disposeSceneModels(true)
        viewer.scene.backgroundColor = null;
        fadeOverlay(true)
    }

    elements['choose-file-button'].onclick = ()=> viewer.getPlugin(DropzonePlugin)!.promptForFile()
    elements['close-button'].onclick = removeModel
    elements['enter-url-load-button'].onclick = loadEnteredUrl
    elements['enter-url-input'].onkeydown = (ev)=>{
        if(ev.key === 'Enter') loadEnteredUrl()
    }
    elements['dark-toggle-button'].onclick = ()=> {
        // viewer.scene.setBackgroundColor(states.darkMode ? lightColor : darkColor)
        setDarkMode(!states.darkMode)
    }

    // remove model on escape key
    if(handleEscapeKey) document.onkeydown = (ev)=>{
        if(!states.canvasOverlayVisible && ev.key === 'Escape') removeModel()
    }

    initSamples(loadModel)

    viewer.scene.addObject(new HemisphereLight(0xffffff, 0x444444, 3), {addToRoot: true})
    viewer.scene.addObject(new DirectionalLight(0xeeeeff, 3), {addToRoot: true})
    viewer.scene.addObject(new AmbientLight(0xeeeeff, 0.25), {addToRoot: true})

    viewer.scene.addEventListener('addSceneObject', ()=> {
        toggleSpinner(false)
        // fadeOverlay(false)
    })

    let fileStates:any = {}
    function checkStates(){
        const fStates = Object.values(fileStates)
        if(fStates.every((v:any)=>v === 'error')){
            showAlert(
                'Unable to load file(s)',
                'There was an error during import. The following files cannot be imported: \n'
                + Object.keys(fileStates)
                    .map(a=>a.replace(/^.*[\\\/]/, '')) // remove path
                    .map((a, i)=>(i+1).toString() + '. ' + a)
                    .join('\n'));
            // alert('Error loading file')
            fileStates = {}
            toggleSpinner(false)
            fadeOverlay(true)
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
        if(states.canvasOverlayVisible) fadeOverlay(false)
        if(!states.isLoadingFile) toggleSpinner(true)
        fileStates[e.path] = e.state
        checkStates()
    })
    const envPromise = viewer.setEnvironmentMap(envMap)
    const promises: Promise<any>[] = [envPromise]

    const loadFile = async (op?: { file?: File, path: string })=>{
        if (!op?.file) console.log('no file')
        else return loadModel(op).catch(e => console.error(e))
    }

    const nativePromises = nativeWrapper.init(loadFile)

    if(nativePromises.length > 0)
        promises.push(...nativePromises)
    else if(native && states.canvasOverlayVisible)
        await fadeOverlay(true, 0)

    await Promise.all(promises)

    if(native && states.canvasOverlayVisible)
        await fadeOverlay(true, 0) // no file

    await nativeWrapper.finish()

    const updateCheck = nativeWrapper.checkUpdate()

    const updateResponse = await updateCheck;
    console.log(updateResponse)
    if(updateResponse?.available && await nativeWrapper.askUpdate(updateResponse)){
        nativeWrapper.doUpdate(updateResponse)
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
    }
}

document.addEventListener('DOMContentLoaded', init)
