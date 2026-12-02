/**
 * 3dviewer.dev website.
 * POST /api/e records an anonymous A/B test event (src/analytics.ts) in Workers Analytics Engine. No IP address,
 * cookie or user id is stored: only the event, the design, a random per-page-load id, the platform and the country.
 * www.3dviewer.dev redirects to 3dviewer.dev (both are the Worker's custom domains, wrangler.jsonc).
 * The current site is the Worker's static assets (./dist). The Worker runs first for every request (run_worker_first), so
 * the www redirect covers the site's files too; /versions/<version>/... serves older builds from the R2 website bucket.
 */
interface Env {
    ASSETS: Fetcher
    WEBSITE: R2Bucket
    EVENTS: AnalyticsEngineDataset
}

const events = new Set(['view', 'model_open', 'download', 'share', 'leave'])
const designs = new Set(['a', 'b', 'c'])
const sources = new Set(['', 'drop', 'file', 'sample', 'url', 'link'])
const platforms = new Set(['mac', 'win', 'linux', 'ios', 'android', 'other'])

async function recordEvent(request: Request, env: Env): Promise<Response> {
    const noContent = new Response(null, {status: 204})
    const text = await request.text()
    if (text.length > 1000) return noContent
    let d: any
    try { d = JSON.parse(text) } catch { return noContent }
    if (!events.has(d?.e) || !designs.has(d?.d) || !sources.has(d?.s ?? '') || !platforms.has(d?.os)) return noContent
    if (typeof d.p !== 'string' || !/^[0-9a-f-]{36}$/.test(d.p)) return noContent
    const seconds = (v: unknown) => typeof v === 'number' && isFinite(v) ? Math.min(Math.max(v, 0), 86400) : 0
    const country = typeof request.cf?.country === 'string' ? request.cf.country : ''
    env.EVENTS?.writeDataPoint({
        indexes: [d.d],
        // blob1 event, blob2 design, blob3 open source, blob4 platform, blob5 page load id, blob6 country
        blobs: [d.e, d.d, d.s ?? '', d.os, d.p, country],
        // double1 seconds since load, double2 visible seconds
        doubles: [seconds(d.t), seconds(d.a)],
    })
    return noContent
}

export default {
    async fetch(request, env): Promise<Response> {
        const url = new URL(request.url)
        if (url.hostname === 'www.3dviewer.dev') {
            url.protocol = 'https:'
            url.hostname = '3dviewer.dev'
            return Response.redirect(url.toString(), 301)
        }
        if (url.pathname === '/api/e') return request.method === 'POST' ? recordEvent(request, env) : new Response('Method Not Allowed', {status: 405})
        if (!url.pathname.startsWith('/versions/')) return env.ASSETS.fetch(request)
        if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method Not Allowed', {status: 405, headers: {allow: 'GET, HEAD'}})

        let key = decodeURIComponent(url.pathname.slice(1))
        if (key.endsWith('/')) key += 'index.html'

        const object = await env.WEBSITE.get(key, {onlyIf: request.headers, range: request.headers})
        if (!object) {
            // /versions/0.3.2 -> /versions/0.3.2/, so the build's relative asset paths resolve
            if (!url.pathname.endsWith('/') && await env.WEBSITE.head(key + '/index.html')) {
                url.pathname += '/'
                return Response.redirect(url.toString(), 301)
            }
            return new Response('Not Found', {status: 404})
        }

        const headers = new Headers()
        object.writeHttpMetadata(headers)
        headers.set('etag', object.httpEtag)
        headers.set('cache-control', key.endsWith('.html') ? 'public, max-age=300' : 'public, max-age=31536000, immutable')

        if (!('body' in object)) return new Response(null, {status: 304, headers}) // onlyIf failed: not modified
        const status = request.headers.has('range') && object.range ? 206 : 200
        if (status === 200) headers.set('content-length', String(object.size))
        return new Response(request.method === 'HEAD' ? null : object.body, {status, headers})
    },
} satisfies ExportedHandler<Env>
