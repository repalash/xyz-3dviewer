/**
 * Anonymous A/B test of the website designs.
 * - No cookies, nothing stored on the device. A random id per page load ties that load's events together and is
 *   forgotten on reload. The Worker does not record IP addresses (see worker/index.ts).
 * - Only on the website: the Mac app and QuickLook are not tested and always use design 'a'.
 * Events go to POST /api/e on the 3dviewer.dev Worker, which writes them to Workers Analytics Engine.
 */

export const designs = ['a', 'b', 'c'] as const
/** 'ios': the iOS app's native layout (src/ios-layout.ts); not part of the test */
export type Design = typeof designs[number] | 'ios'
export type TrackEvent = 'view' | 'model_open' | 'download' | 'share' | 'leave'
export type OpenSource = 'drop' | 'file' | 'sample' | 'url' | 'link'

const isWeb = (location.protocol === 'https:' || location.protocol === 'http:') && !(window as any).__TAURI__ && !(window as any).quicklook
const pageId = isWeb ? crypto.randomUUID() : ''
let design: Design = 'a'
let activeMs = 0
let visibleSince = document.visibilityState === 'visible' ? performance.now() : -1
const sentOnce = new Set<TrackEvent>()

/**
 * Picks this page load's design: 'ios' in the iOS app, 'a' in the Mac app and QuickLook; on the website `?design=b`
 * forces one (`?design=ios` too, to try the iOS layout in a browser), otherwise random among the tested ones.
 */
export function pickDesign(iosApp = false): Design {
    const forced = new URLSearchParams(location.search).get('design') as Design | null
    design = iosApp ? 'ios' : !isWeb ? 'a' : forced === 'ios' || (forced && (designs as readonly string[]).includes(forced)) ? forced
        : designs[Math.floor(Math.random() * designs.length)]
    return design
}

function platform() {
    const ua = navigator.userAgent
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
    if (/Android/.test(ua)) return 'android'
    if (/Macintosh|Mac OS X/.test(ua)) return 'mac'
    if (/Windows/.test(ua)) return 'win'
    if (/Linux|CrOS/.test(ua)) return 'linux'
    return 'other'
}

function currentActiveMs() {
    return activeMs + (visibleSince >= 0 ? performance.now() - visibleSince : 0)
}

/**
 * Records one event. 'view', 'model_open', 'download' and 'share' are sent once per page load (the first time);
 * 'leave' is sent each time the page is hidden, with the total visible time so far (the report keeps the largest).
 */
export function track(event: TrackEvent, source?: OpenSource) {
    if (!isWeb) return
    if (event !== 'leave') {
        if (sentOnce.has(event)) return
        sentOnce.add(event)
    }
    const body = JSON.stringify({
        e: event, d: design, p: pageId, s: source ?? '', os: platform(),
        t: Math.round(performance.now()) / 1000, // seconds since the page started loading
        a: Math.round(currentActiveMs()) / 1000, // seconds the page was visible
    })
    try {
        navigator.sendBeacon('/api/e', new Blob([body], {type: 'text/plain'}))
    } catch { /* analytics must never break the page */ }
}

if (isWeb) {
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            activeMs = currentActiveMs()
            visibleSince = -1
            track('leave')
        } else {
            visibleSince = performance.now()
        }
    })
}
