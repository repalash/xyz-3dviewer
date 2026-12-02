// Host-wide redirects on Cloudflare: for each host below, a proxied placeholder DNS record (AAAA 100::, so Cloudflare
// answers for the name) and a single redirect rule (301, path and query kept). Changes nothing without --apply; running
// it again changes nothing that's already right.
//
//   npm run website:redirects              # show what would change
//   npm run website:redirects -- --apply   # change it
//
// Needs CLOUDFLARE_API_TOKEN in .env with, for every zone below: Zone > Zone > Read, Zone > DNS > Edit and
// Zone > Single Redirect > Edit.

const REDIRECTS = [
    // www.3dviewer.dev/x -> https://3dviewer.dev/x
    {zone: '3dviewer.dev', host: 'www.3dviewer.dev', target: 'https://3dviewer.dev'},
]

const apply = process.argv.includes('--apply')
const token = process.env.CLOUDFLARE_API_TOKEN
if (!token) {
    console.error('Missing CLOUDFLARE_API_TOKEN in .env (Zone: Read, DNS: Edit, Single Redirect: Edit)')
    process.exit(1)
}

async function cf(method, path, body) {
    const res = await fetch('https://api.cloudflare.com/client/v4' + path, {
        method,
        headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
        body: body ? JSON.stringify(body) : undefined,
    })
    const json = await res.json().catch(() => ({}))
    if (res.status === 404 && method === 'GET') return null
    if (!json.success) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json.errors ?? json)}`)
    return json.result
}

const ruleRef = host => 'redirect-' + host.replace(/[^a-z0-9]+/g, '-')

function ruleFor({host, target}) {
    return {
        ref: ruleRef(host),
        description: `Redirect ${host} to ${target} (scripts/cf-redirects.mjs)`,
        expression: `(http.host eq "${host}")`,
        action: 'redirect',
        action_parameters: {
            from_value: {
                status_code: 301,
                target_url: {expression: `concat("${target}", http.request.uri.path)`},
                preserve_query_string: true,
            },
        },
        enabled: true,
    }
}

const sameRule = (a, b) => a.expression === b.expression && a.enabled !== false &&
    JSON.stringify(a.action_parameters?.from_value) === JSON.stringify(b.action_parameters.from_value)

const zoneIds = {}
async function zoneId(name) {
    if (!zoneIds[name]) {
        const zones = await cf('GET', `/zones?name=${encodeURIComponent(name)}`)
        if (!zones?.length) throw new Error(`Zone ${name} not found: is it in an account the token can see?`)
        zoneIds[name] = zones[0].id
    }
    return zoneIds[name]
}

async function ensureDns(r) {
    const zone = await zoneId(r.zone)
    const records = await cf('GET', `/zones/${zone}/dns_records?name=${encodeURIComponent(r.host)}`) ?? []
    if (records.some(d => d.proxied)) return console.log(`  DNS ${r.host}: a proxied record is there (${records.map(d => d.type).join(', ')})`)
    if (records.length) {
        // an unproxied record (an old target): don't touch it, Cloudflare must be in front for the rule to run
        return console.log(`  DNS ${r.host}: ${records.map(d => `${d.type} ${d.content} (not proxied)`).join(', ')}; delete or proxy it first`)
    }
    console.log(`  DNS ${r.host}: ${apply ? 'adding' : 'would add'} AAAA 100:: proxied`)
    if (apply) await cf('POST', `/zones/${zone}/dns_records`, {
        type: 'AAAA', name: r.host, content: '100::', proxied: true, comment: 'Redirect placeholder, scripts/cf-redirects.mjs',
    })
}

async function ensureRule(r) {
    const zone = await zoneId(r.zone)
    const phase = `/zones/${zone}/rulesets/phases/http_request_dynamic_redirect/entrypoint`
    const rule = ruleFor(r)
    const ruleset = await cf('GET', phase)
    if (!ruleset) {
        console.log(`  Rule ${r.host}: ${apply ? 'creating' : 'would create'} the zone's redirect rules with it`)
        if (apply) await cf('PUT', phase, {rules: [rule]})
        return
    }
    const existing = (ruleset.rules ?? []).find(x => x.ref === rule.ref || x.expression === rule.expression)
    if (existing && sameRule(existing, rule)) return console.log(`  Rule ${r.host}: in place`)
    if (existing) {
        console.log(`  Rule ${r.host}: ${apply ? 'updating' : 'would update'} the rule for this host`)
        if (apply) await cf('PATCH', `/zones/${zone}/rulesets/${ruleset.id}/rules/${existing.id}`, rule)
        return
    }
    console.log(`  Rule ${r.host}: ${apply ? 'adding' : 'would add'} -> ${r.target}`)
    if (apply) await cf('POST', `/zones/${zone}/rulesets/${ruleset.id}/rules`, rule)
}

let failed = false
for (const r of REDIRECTS) {
    console.log(`${r.host} -> ${r.target}`)
    try {
        await ensureDns(r)
        await ensureRule(r)
    } catch (e) {
        failed = true
        console.error('  ' + e.message)
    }
}
if (!apply) console.log('\nNothing changed. Run with --apply to make these changes.')
process.exit(failed ? 1 : 0)
