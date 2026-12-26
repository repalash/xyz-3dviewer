import {featuredSamples} from './sample-files.ts'
import {nativeFolders, nativeWrapper} from './tauri-helpers.ts'
import {openFolders} from './folders.ts'

/**
 * The iOS app's layout, in Apple's style (iOS 26 and later; sizes measured from Apple's own components on iOS 27):
 * - the start screen: <template id="design-ios"> (index.html), with sample cards and an All Formats page;
 * - the model screen: the top bar's buttons, moved into a close button and a share button at the top with the file's
 *   name between them, and a toolbar at the bottom (fit in view, play/pause, lighting, effects, appearance). Moving the buttons keeps every
 *   handler main.ts gave them;
 * - the popups as bottom sheets (src/ios.css).
 * Everything is scoped to `html.ios`. Used when the iOS app runs, or on the website with `?design=ios` to try it.
 */
export function mountIosLayout(overlay: HTMLElement) {
    document.documentElement.classList.add('ios')
    // WebKit on iOS applies :active (the buttons' pressed look) only when the page listens for touches
    document.addEventListener('touchstart', () => {}, {passive: true})
    renderFeatured(overlay)
    fitStartScreen(overlay)
    setupAllFormats(overlay)
    setupMoreMenu(overlay)
    buildModelChrome()
}

const SHARE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v11M8 7.2l4-3.7 4 3.7"/><path d="M8.5 10.5H7A2 2 0 0 0 5 12.5v6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1.5"/></g></svg>'
const CLOSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>'
const EFFECTS_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><path d="M10 3.5l1.6 4.4 4.4 1.6-4.4 1.6L10 15.5l-1.6-4.4L4 9.5l4.4-1.6z"/><path d="M17.5 13l.9 2.3 2.3.9-2.3.9-.9 2.4-.9-2.4-2.3-.9 2.3-.9z"/></g></svg>'

/**
 * The start screen was a few points taller than the screen (by about the notch and home bar), so it scrolled a little
 * and stopped: it looked like a fixed screen that moves. The hero art gives up that height, down to 120pt; a phone too
 * short even then scrolls. Measured, not a constant: the page's height depends on the font's line breaks.
 */
function fitStartScreen(overlay: HTMLElement) {
    const art = overlay.querySelector<HTMLElement>('.ios-hero-art')
    if (!art) return
    const fit = () => {
        if (!overlay.clientHeight) return // hidden (a model is open): fitted when it shows again
        art.style.height = ''
        const over = overlay.scrollHeight - overlay.clientHeight
        if (over > 0) art.style.height = Math.max(120, art.offsetHeight - over) + 'px'
    }
    new ResizeObserver(fit).observe(overlay)
    document.fonts?.ready.then(fit)
}

function renderFeatured(root: HTMLElement) {
    const carousel = root.querySelector<HTMLElement>('[data-ios-featured]')
    if (!carousel) return
    carousel.replaceChildren(...featuredSamples.map(([key, name, format, badge, image], i) => {
        const card = document.createElement('button')
        card.type = 'button'
        card.className = 'ios-card'
        card.dataset.sample = key
        card.setAttribute('aria-label', `Open the ${name} sample (${format})`)
        card.innerHTML = `<span class="ios-card-art ios-tint-${i % 6}"><span class="ios-badge">${badge}</span><img src="${image}" alt="" loading="lazy"></span>`
            + `<span class="ios-card-name">${name}</span><span class="ios-card-format">${format}</span>`
        return card
    }))
}

// See All: a page that slides in from the right, as a navigation push does
function setupAllFormats(root: HTMLElement) {
    const page = root.querySelector<HTMLElement>('#ios-all-formats')
    if (!page) return
    const show = (open: boolean) => {
        page.classList.toggle('open', open)
        page.setAttribute('aria-hidden', String(!open))
    }
    root.querySelector('#ios-see-all')?.addEventListener('click', () => show(true))
    root.querySelector('#ios-all-back')?.addEventListener('click', () => show(false))
    // opening a sample leaves the page, so the start screen is there again after the model is closed
    page.querySelector('.ios-format-list')?.addEventListener('click', () => setTimeout(() => show(false), 400))
}

// the ••• menu of the start screen: appearance (the top bar's dark mode button), the folders the app may read, links
function setupMoreMenu(root: HTMLElement) {
    const button = root.querySelector<HTMLElement>('#ios-more-button')
    if (!button) return
    const menu = document.createElement('div')
    menu.className = 'ios-menu'
    menu.setAttribute('role', 'menu')
    menu.hidden = true
    const item = (label: string, icon: string, action: () => void) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.setAttribute('role', 'menuitem')
        b.innerHTML = `<span>${label}</span>${icon}`
        b.addEventListener('click', () => { close(); action() })
        return b
    }
    const moon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>'
    const globe = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8.8"/><path d="M3.2 12h17.6M12 3.2c2.4 2.5 3.6 5.4 3.6 8.8s-1.2 6.3-3.6 8.8c-2.4-2.5-3.6-5.4-3.6-8.8s1.2-6.3 3.6-8.8z"/></g></svg>'
    const hand = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12m0-6.5V5a1.5 1.5 0 0 1 3 0v7m0-5.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.6a6 6 0 0 1-4.6-2.2L3 16.2a1.5 1.5 0 0 1 2.2-2L8 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    const doc = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M14 3v5h5M9 13h6M9 17h6" stroke-linecap="round"/></g></svg>'
    const folder = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'
    const separator = document.createElement('div')
    separator.className = 'ios-menu-separator'
    menu.append(
        item('Dark Appearance', moon, () => document.getElementById('dark-toggle-button')?.click()),
        ...(nativeFolders.available() ? [item('Folders', folder, () => openFolders())] : []),
        separator,
        item('Privacy Policy', hand, () => nativeWrapper.openExternal('https://3dviewer.dev/privacy')),
        item('Terms of Use', doc, () => nativeWrapper.openExternal('https://3dviewer.dev/terms')),
        item('3dviewer.dev', globe, () => nativeWrapper.openExternal('https://3dviewer.dev/')),
    )
    // the privacy row of the start screen opens the policy
    root.querySelector('.ios-privacy')?.addEventListener('click', () => nativeWrapper.openExternal('https://3dviewer.dev/privacy'))
    root.querySelector('.ios-start')?.append(menu)
    const close = () => { menu.hidden = true; button.setAttribute('aria-expanded', 'false') }
    button.addEventListener('click', (e) => {
        e.stopPropagation()
        menu.hidden = !menu.hidden
        button.setAttribute('aria-expanded', String(!menu.hidden))
    })
    document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target as Node)) close() })
}

// the model screen: close and share at the top with the file's name between them, the other buttons in a toolbar
function buildModelChrome() {
    const byId = (id: string) => document.getElementById(id)
    const close = byId('close-button'), share = byId('share-button')
    const lighting = byId('lighting-toggle-button'), effects = byId('post-process-toggle-button'), dark = byId('dark-toggle-button')
    const fit = byId('fit-view-button'), animation = byId('animation-button')
    if (!close || !share || !lighting || !effects || !dark || !fit || !animation) return

    const top = document.createElement('div')
    top.id = 'ios-model-top'
    const title = document.createElement('div')
    title.id = 'ios-model-title'
    title.className = 'ios-glass'
    title.innerHTML = '<b></b><span></span>'
    top.append(close, title, share)

    const toolbar = document.createElement('div')
    toolbar.id = 'ios-toolbar'
    toolbar.className = 'ios-glass'
    toolbar.append(fit, animation, lighting, effects, dark)

    for (const b of [close, share]) b.classList.add('ios-glass', 'ios-round')
    close.innerHTML = CLOSE_ICON
    share.innerHTML = SHARE_ICON
    effects.innerHTML = EFFECTS_ICON
    document.body.append(top, toolbar)
}

/** The file's name and a short description (format · size) in the model screen's title. */
export function setIosModelTitle(name: string, detail: string) {
    const title = document.getElementById('ios-model-title')
    if (!title) return
    title.querySelector('b')!.textContent = name
    title.querySelector('span')!.textContent = detail
    title.hidden = !name
}
