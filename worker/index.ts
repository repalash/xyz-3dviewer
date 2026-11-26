/**
 * 3dviewer.dev website.
 * The current site is served from the Worker's static assets (./dist), straight from the edge, without running this code.
 * This code runs only for paths that are not an asset: /versions/<version>/... serves older builds from the R2 website bucket.
 */
interface Env {
    ASSETS: Fetcher
    WEBSITE: R2Bucket
}

export default {
    async fetch(request, env): Promise<Response> {
        const url = new URL(request.url)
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
