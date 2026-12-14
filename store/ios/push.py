#!/usr/bin/env python3
"""
Puts the App Store listing in store/ios into App Store Connect, without submitting anything for review:
  npm run store:push -- [--screenshots <dir>] [--what-to-test <build number>] [--dry-run]

- metadata/en-US: name.txt, subtitle.txt, privacy_url.txt (app info; the policy must be online), description.txt, keywords.txt, promotional_text.txt (the
  version being prepared), fastlane's layout
- review/notes.txt: the App Review notes; the contact is copied from TestFlight's review contact (set in App Store
  Connect), so no phone number or email is kept here
- testflight/description.txt: the TestFlight beta description; with --what-to-test <n>, testflight/what_to_test.txt
  becomes build <n>'s What to Test
- --screenshots <dir>: iphone-*.png (6.9", 1320 x 2868) and ipad-*.png (13", 2064 x 2752), in file-name order,
  replace the version's screenshots

The key: APPLE_API_KEY, APPLE_API_ISSUER and APPLE_API_KEY_PATH in .env (an App Store Connect API key).
Needs PyJWT (pip install pyjwt cryptography).
"""
import argparse, glob, hashlib, json, os, sys, time, urllib.error, urllib.request
import jwt

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
BUNDLE_ID = 'com.repalash.viewer3d'
SCREENSHOT_SETS = {'iphone': 'APP_IPHONE_67', 'ipad': 'APP_IPAD_PRO_3GEN_129'}


def load_env():
    env = dict(os.environ)
    path = os.path.join(ROOT, '.env')
    if os.path.exists(path):
        for line in open(path):
            if '=' in line and not line.lstrip().startswith('#'):
                k, v = line.strip().split('=', 1)
                env.setdefault(k, v.strip().strip('"').strip("'"))
    return env


ENV = load_env()
_token = None


def token():
    global _token
    if not _token or _token[1] < time.time() + 60:
        exp = int(time.time()) + 1100
        _token = (jwt.encode({'iss': ENV['APPLE_API_ISSUER'], 'iat': int(time.time()), 'exp': exp, 'aud': 'appstoreconnect-v1'},
                             open(ENV['APPLE_API_KEY_PATH']).read(), algorithm='ES256',
                             headers={'kid': ENV['APPLE_API_KEY'], 'typ': 'JWT'}), exp)
    return _token[0]


def api(method, path, body=None):
    req = urllib.request.Request('https://api.appstoreconnect.apple.com' + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req) as r:
            text = r.read().decode()
            return r.status, json.loads(text) if text else {}
    except urllib.error.HTTPError as e:
        text = e.read().decode()
        return e.code, json.loads(text) if text.startswith('{') else {'errors': [{'detail': text}]}


def check(status, data, what):
    if status >= 300:
        details = '; '.join(f"{x.get('code')}: {x.get('detail')}" for x in data.get('errors', []))
        sys.exit(f'{what} failed ({status}): {details}')
    return data


def text(rel):
    return open(os.path.join(HERE, rel)).read().strip()


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--screenshots')
    p.add_argument('--what-to-test')
    p.add_argument('--dry-run', action='store_true')
    a = p.parse_args()

    apps = check(*api('GET', f'/v1/apps?filter%5BbundleId%5D={BUNDLE_ID}'), 'finding the app')['data']
    app = apps[0]['id']
    infos = check(*api('GET', f'/v1/apps/{app}/appInfos'), 'app info')['data']
    # the app info that can still change (a live app also has the one in the store, which can't)
    info = next((i for i in infos if i['attributes'].get('state') != 'READY_FOR_DISTRIBUTION'), infos[0])
    versions = check(*api('GET', f'/v1/apps/{app}/appStoreVersions?filter%5BappStoreState%5D=PREPARE_FOR_SUBMISSION,DEVELOPER_REJECTED,REJECTED,METADATA_REJECTED'), 'the version')['data']
    if not versions:
        sys.exit('no App Store version being prepared')
    version = versions[0]
    print(f"app {app}, version {version['attributes']['versionString']} ({version['attributes']['appStoreState']})")

    md = 'metadata/en-US/'
    info_loc = check(*api('GET', f"/v1/appInfos/{info['id']}/appInfoLocalizations"), 'app info localizations')['data'][0]
    ver_loc = check(*api('GET', f"/v1/appStoreVersions/{version['id']}/appStoreVersionLocalizations"), 'version localizations')['data'][0]
    privacy = text(md + 'privacy_url.txt') if os.path.exists(os.path.join(HERE, md + 'privacy_url.txt')) else None
    if privacy:  # a policy that isn't online is a rejection: check it answers before sending it
        try:
            # Cloudflare turns away Python's default user agent
            urllib.request.urlopen(urllib.request.Request(privacy, method='HEAD', headers={'User-Agent': 'Mozilla/5.0 (compatible; 3dviewer-store-push)'}), timeout=20)
        except Exception as e:
            print(f'privacy policy URL not changed: {privacy} is not online ({e}); deploy the website, then run this again')
            privacy = None
    info_attrs = {'name': text(md + 'name.txt'), 'subtitle': text(md + 'subtitle.txt'), **({'privacyPolicyUrl': privacy} if privacy else {})}
    changes = [
        ('appInfoLocalizations', info_loc['id'], info_attrs),
        ('appStoreVersionLocalizations', ver_loc['id'], {'description': text(md + 'description.txt'), 'keywords': text(md + 'keywords.txt'),
                                                         'promotionalText': text(md + 'promotional_text.txt')}),
    ]
    beta_loc = check(*api('GET', f'/v1/apps/{app}/betaAppLocalizations'), 'TestFlight localizations')['data'][0]
    changes.append(('betaAppLocalizations', beta_loc['id'], {'description': text('testflight/description.txt'), **({'privacyPolicyUrl': privacy} if privacy else {})}))
    for kind, id_, attrs in changes:
        print(f'{kind}: ' + ', '.join(attrs))
        if not a.dry_run:
            check(*api('PATCH', f'/v1/{kind}/{id_}', {'data': {'type': kind, 'id': id_, 'attributes': attrs}}), kind)

    # App Review: the contact from TestFlight's review contact, the notes from review/notes.txt
    beta_review = check(*api('GET', f'/v1/apps/{app}/betaAppReviewDetail'), 'TestFlight review contact')['data']['attributes']
    contact = {k: beta_review[k] for k in ('contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail')}
    if not all(contact.values()):
        sys.exit("TestFlight's review contact is incomplete: set it in App Store Connect first")
    attrs = {**contact, 'demoAccountRequired': False, 'notes': text('review/notes.txt')}
    status, existing = api('GET', f"/v1/appStoreVersions/{version['id']}/appStoreReviewDetail")
    print('appStoreReviewDetail: contact (from TestFlight), notes')
    if not a.dry_run:
        if status == 200 and existing.get('data'):
            rid = existing['data']['id']
            check(*api('PATCH', f'/v1/appStoreReviewDetails/{rid}', {'data': {'type': 'appStoreReviewDetails', 'id': rid, 'attributes': attrs}}), 'review details')
        else:
            check(*api('POST', '/v1/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': attrs,
                  'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': version['id']}}}}}), 'review details')

    if a.what_to_test:
        builds = check(*api('GET', f"/v1/builds?filter%5Bapp%5D={app}&filter%5Bversion%5D={version['attributes']['versionString']}.{a.what_to_test}"), 'the build')['data']
        if not builds:
            sys.exit(f'no build {a.what_to_test}')
        bl = check(*api('GET', f"/v1/builds/{builds[0]['id']}/betaBuildLocalizations"), 'build localizations')['data']
        print(f'build {a.what_to_test}: What to Test')
        if not a.dry_run:
            check(*api('PATCH', f"/v1/betaBuildLocalizations/{bl[0]['id']}", {'data': {'type': 'betaBuildLocalizations', 'id': bl[0]['id'],
                  'attributes': {'whatsNew': text('testflight/what_to_test.txt')}}}), 'What to Test')

    if a.screenshots:
        sets = check(*api('GET', f"/v1/appStoreVersionLocalizations/{ver_loc['id']}/appScreenshotSets"), 'screenshot sets')['data']
        by_type = {s['attributes']['screenshotDisplayType']: s['id'] for s in sets}
        for device, display_type in SCREENSHOT_SETS.items():
            files = sorted(glob.glob(os.path.join(a.screenshots, f'{device}-*.png')))
            if not files:
                continue
            print(f'{display_type}: ' + ', '.join(os.path.basename(f) for f in files))
            if a.dry_run:
                continue
            set_id = by_type.get(display_type)
            if set_id:
                for old in check(*api('GET', f'/v1/appScreenshotSets/{set_id}/appScreenshots'), 'old screenshots')['data']:
                    check(*api('DELETE', f"/v1/appScreenshots/{old['id']}"), 'deleting a screenshot')
            else:
                set_id = check(*api('POST', '/v1/appScreenshotSets', {'data': {'type': 'appScreenshotSets', 'attributes': {'screenshotDisplayType': display_type},
                               'relationships': {'appStoreVersionLocalization': {'data': {'type': 'appStoreVersionLocalizations', 'id': ver_loc['id']}}}}}), 'screenshot set')['data']['id']
            for f in files:
                data = open(f, 'rb').read()
                shot = check(*api('POST', '/v1/appScreenshots', {'data': {'type': 'appScreenshots', 'attributes': {'fileName': os.path.basename(f), 'fileSize': len(data)},
                             'relationships': {'appScreenshotSet': {'data': {'type': 'appScreenshotSets', 'id': set_id}}}}}), 'reserving a screenshot')['data']
                for op in shot['attributes']['uploadOperations']:
                    req = urllib.request.Request(op['url'], data=data[op['offset']:op['offset'] + op['length']], method=op['method'],
                                                 headers={h['name']: h['value'] for h in op['requestHeaders']})
                    urllib.request.urlopen(req, timeout=120).read()
                check(*api('PATCH', f"/v1/appScreenshots/{shot['id']}", {'data': {'type': 'appScreenshots', 'id': shot['id'],
                      'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(data).hexdigest()}}}), 'finishing a screenshot')
                print('  uploaded', os.path.basename(f))
    print('done' + (' (dry run: nothing changed)' if a.dry_run else ': nothing was submitted for review'))


if __name__ == '__main__':
    main()
