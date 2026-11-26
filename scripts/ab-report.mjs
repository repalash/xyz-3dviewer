// A/B test report for the website designs (events from src/analytics.ts, stored by worker/index.ts).
// Needs CLOUDFLARE_ANALYTICS_TOKEN in .env: a Cloudflare API token with Account > Account Analytics > Read.
// Usage: npm run ab:report -- [--days=14]
import fs from 'node:fs'

const accountId = JSON.parse(fs.readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '')).account_id
const token = process.env.CLOUDFLARE_ANALYTICS_TOKEN
if (!token) {
    console.error('Missing CLOUDFLARE_ANALYTICS_TOKEN in .env (Account Analytics: Read)')
    process.exit(1)
}
const days = Number(process.argv.find(a => a.startsWith('--days='))?.split('=')[1] || 14)

// one row per page load and event: the largest visible time, and how the model was opened
const sql = `
SELECT blob5 AS page, blob2 AS design, blob1 AS event, blob3 AS source, max(double2) AS visible
FROM 3dviewer_website_events
WHERE timestamp > NOW() - INTERVAL '${days}' DAY
GROUP BY page, design, event, source
LIMIT 100000
FORMAT JSON`

const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/analytics_engine/sql`, {
    method: 'POST', headers: {Authorization: `Bearer ${token}`}, body: sql,
})
if (!res.ok) {
    console.error('Query failed', res.status, await res.text())
    process.exit(1)
}
const rows = (await res.json()).data

const pages = new Map() // page id -> {design, events: Set, visible, source}
for (const r of rows) {
    const p = pages.get(r.page) ?? {design: r.design, events: new Set(), visible: 0, source: ''}
    p.events.add(r.event)
    p.visible = Math.max(p.visible, Number(r.visible) || 0)
    if (r.event === 'model_open') p.source = r.source
    pages.set(r.page, p)
}

const median = a => {
    if (!a.length) return 0
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const pct = (n, d) => d ? (100 * n / d).toFixed(1) + '%' : '-'

console.log(`Last ${days} days, ${pages.size} page loads\n`)
const table = []
for (const design of ['a', 'b', 'c']) {
    const list = [...pages.values()].filter(p => p.design === design && p.events.has('view'))
    const opened = list.filter(p => p.events.has('model_open'))
    const sources = {}
    for (const p of opened) sources[p.source || '?'] = (sources[p.source || '?'] || 0) + 1
    table.push({
        design,
        'page loads': list.length,
        'opened a model': pct(opened.length, list.length),
        'mac download': pct(list.filter(p => p.events.has('download')).length, list.length),
        share: pct(list.filter(p => p.events.has('share')).length, list.length),
        'median visible (s)': median(list.map(p => p.visible)).toFixed(0),
        'opened by': Object.entries(sources).map(([k, v]) => `${k} ${v}`).join(', '),
    })
}
console.table(table)
console.log('Small numbers decide nothing: wait for a few hundred page loads per design before picking.')
