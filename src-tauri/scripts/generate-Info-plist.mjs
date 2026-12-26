import path from 'node:path'
import fs from 'node:fs'
import {Default3DUtis, SupportedExtensions, SystemUtis} from "./supported-extensions.mjs";
import {copyrightText, utisPrefix} from "./mac-consts.js";

// ios: no .icns icons (macOS only), iOS draws a generic document icon
const template1 = (id, label, exts, mime, role = 'Viewer', handler = 'Default', ios = false)=>{
    return `
<dict>
 <key>CFBundleTypeExtensions</key>
 <array>
${exts.map(a=>'  <string>'+a+'</string>').join('\n')}
 </array>
 <key>CFBundleTypeName</key>
 <string>${label}</string>
 <key>CFBundleTypeRole</key>
 <string>${role}</string>
 <key>LSHandlerRank</key>
 <string>${handler}</string>
 <key>CFBundleTypeMIMETypes</key>
 <array>
${mime.map(a=>'  <string>'+a+'</string>').join('\n')}
 </array>
 <key>LSItemContentTypes</key>
 <array>
  <string>${utisPrefix}.utis.${id}</string>${SystemUtis[id] ? `
  <string>${SystemUtis[id]}</string>` : ''}
 </array>${ios ? '' : `
 <key>CFBundleTypeIconFile</key>
 <string>file-icon.icns</string>`}
</dict>
    `
}

const template2 = (id, label, exts, mime, role = 'Viewer', handler = 'Default', ios = false)=>{
    return `
<dict>
 <key>UTTypeConformsTo</key>
 <array>
  <string>public.data</string>
 </array>
 <key>UTTypeDescription</key>
 <string>${label}</string>
 <key>UTTypeIdentifier</key>
 <string>${utisPrefix}.utis.${id}</string>
 <key>UTTypeTagSpecification</key>
 <dict>
  <key>public.filename-extension</key>
  <array>
${exts.map(a=>'  <string>'+a+'</string>').join('\n')}
  </array>
 </dict>
${ios ? '' : ` <key>UTTypeIcons</key>
 <dict>
  <key>UTTypeIconFile</key>
  <string>file-icon.icns</string>
 </dict>
`}
</dict>
`
}


const _oldDefaultDocumentTypes = `
<dict>
 <key>CFBundleTypeExtensions</key>
 <array>
  <string>glb</string>
 </array>
 <key>CFBundleTypeName</key>
 <string>glb</string>
 <key>CFBundleTypeRole</key>
 <string>Editor</string>
</dict>
<dict>
 <key>CFBundleTypeRole</key>
 <string>QLGenerator</string>
 <key>LSItemContentTypes</key>
 <array>
  <string>${utisPrefix}.utis.glb</string>
 </array>
</dict>
`
const defaultDocumentTypes = `
<dict>
    <key>CFBundleTypeName</key>
    <string>GL Transmission Format</string>
    <key>CFBundleTypeRole</key>
    <string>Editor</string>
    <key>LSHandlerRank</key>
    <string>Default</string>
    <key>CFBundleTypeMIMETypes</key>
    <array>
        <string>model/gltf</string>
        <string>model/gltf-binary</string>
    </array>
    <key>LSItemContentTypes</key>
    <array>
        <string>org.khronos.gltf</string>
        <string>org.khronos.glb</string>
    </array>
</dict>
<dict>
    <key>CFBundleTypeName</key>
    <string>glTF Binary File</string>
    <key>CFBundleTypeRole</key>
    <string>None</string>
    <key>LSHandlerRank</key>
    <string>None</string>
    <key>LSItemContentTypes</key>
    <array>
        <string>org.khronos.bin</string>
    </array>
    <key>NSIsRelatedItemType</key>
    <true/>
</dict>
<dict>
    <key>CFBundleTypeName</key>
    <string>Wavefront Object File</string>
    <key>CFBundleTypeRole</key>
    <string>Viewer</string>
    <key>LSHandlerRank</key>
    <string>Default</string>
    <key>LSItemContentTypes</key>
    <array>
        <string>public.geometry-definition-format</string>
    </array>
</dict>
<dict>
    <key>CFBundleTypeName</key>
    <string>Wavefront Material File</string>
    <key>CFBundleTypeRole</key>
    <string>None</string>
    <key>LSHandlerRank</key>
    <string>None</string>
    <key>LSItemContentTypes</key>
    <array>
        <string>com.wavefront.mtl</string>
    </array>
    <key>NSIsRelatedItemType</key>
    <true/>
</dict>
<dict>
    <key>CFBundleTypeName</key>
    <string>FBX File</string>
    <key>CFBundleTypeRole</key>
    <string>Viewer</string>
    <key>LSHandlerRank</key>
    <string>Default</string>
    <key>LSItemContentTypes</key>
    <array>
        <string>com.autodesk.mac.fbx</string>
    </array>
</dict>
<dict>
    <key>CFBundleTypeExtensions</key>
    <array>
        <string>blend</string>
    </array>
    <key>CFBundleTypeIconFile</key>
    <string>Blender_Legacy_Document_Icon.icns</string>
    <key>CFBundleTypeName</key>
    <string>Blender File</string>
    <key>CFBundleTypeOSTypes</key>
    <array>
        <string>BLND</string>
    </array>
    <key>CFBundleTypeRole</key>
    <string>Viewer</string>
    <key>LSHandlerRank</key>
    <string>Alternate</string>
    <key>LSItemContentTypes</key>
    <array>
        <string>org.blenderfoundation.blender.file</string>
    </array>
    <key>CFBundleTypeIconSystemGenerated</key>
    <true/>
</dict>
<!--<dict>-->
<!--    <key>CFBundleTypeName</key>-->
<!--    <string>USD File</string>-->
<!--    <key>CFBundleTypeRole</key>-->
<!--    <string>Viewer</string>-->
<!--    <key>LSHandlerRank</key>-->
<!--    <string>Default</string>-->
<!--    <key>LSItemContentTypes</key>-->
<!--    <array>-->
<!--        <string>com.pixar.universal-scene-description</string>-->
<!--    </array>-->
<!--</dict>-->
<dict>
    <key>CFBundleTypeName</key>
    <string>USDZ Package</string>
    <key>CFBundleTypeRole</key>
    <string>Viewer</string>
    <key>LSHandlerRank</key>
    <string>Alternate</string>
    <key>LSItemContentTypes</key>
    <array>
        <string>com.pixar.universal-scene-description-mobile</string>
    </array>
</dict>
`
const defaultImportedTypeDecls = `
<dict>
<key>UTTypeConformsTo</key>
<array>
    <string>public.json</string>
    <string>public.3d-content</string>
</array>
<key>UTTypeDescription</key>
<string>GL Transmission Format - JSON</string>
<key>UTTypeIdentifier</key>
<string>org.khronos.gltf</string>
<key>UTTypeReferenceURL</key>
<string>https://www.khronos.org/gltf/</string>
<key>UTTypeTagSpecification</key>
<dict>
    <key>public.filename-extension</key>
    <array>
        <string>gltf</string>
    </array>
</dict>
</dict>
<dict>
<key>UTTypeConformsTo</key>
<array>
    <string>public.data</string>
</array>
<key>UTTypeDescription</key>
<string>glTF Binary File</string>
<key>UTTypeIdentifier</key>
<string>org.khronos.bin</string>
<key>UTTypeReferenceURL</key>
<string>https://www.khronos.org/gltf/</string>
<key>UTTypeTagSpecification</key>
<dict>
    <key>public.filename-extension</key>
    <array>
        <string>bin</string>
    </array>
</dict>
</dict>
<dict>
<key>UTTypeConformsTo</key>
<array>
    <string>public.data</string>
    <string>public.3d-content</string>
</array>
<key>UTTypeDescription</key>
<string>GL Transmission Format - Binary</string>
<key>UTTypeIdentifier</key>
<string>org.khronos.glb</string>
<key>UTTypeReferenceURL</key>
<string>https://www.khronos.org/gltf/</string>
<key>UTTypeTagSpecification</key>
<dict>
    <key>public.filename-extension</key>
    <array>
        <string>glb</string>
    </array>
</dict>
</dict>
<dict>
<key>UTTypeConformsTo</key>
<array>
    <string>public.data</string>
    <string>public.3d-content</string>
</array>
<key>UTTypeDescription</key>
<string>FBX File</string>
<key>UTTypeIdentifier</key>
<string>com.autodesk.mac.fbx</string>
<key>UTTypeReferenceURL</key>
<string>http://www.autodesk.com/fbx</string>
<key>UTTypeTagSpecification</key>
<dict>
    <key>public.filename-extension</key>
    <array>
        <string>fbx</string>
    </array>
</dict>
</dict>
<dict>
<key>UTTypeConformsTo</key>
<array>
    <string>public.text</string>
    <string>public.3d-content</string>
</array>
<key>UTTypeDescription</key>
<string>Wavefront Object File</string>
<key>UTTypeIdentifier</key>
<string>public.geometry-definition-format</string>
<key>UTTypeTagSpecification</key>
<dict>
    <key>public.filename-extension</key>
    <array>
        <string>obj</string>
    </array>
</dict>
</dict>
<dict>
<key>UTTypeConformsTo</key>
<array>
    <string>public.text</string>
</array>
<key>UTTypeDescription</key>
<string>Wavefront Material File</string>
<key>UTTypeIdentifier</key>
<string>com.wavefront.mtl</string>
<key>UTTypeTagSpecification</key>
<dict>
    <key>public.filename-extension</key>
    <array>
        <string>mtl</string>
    </array>
</dict>
</dict>
<dict>
<key>UTTypeConformsTo</key>
<array>
<string>public.data</string>
</array>
<key>UTTypeIdentifier</key>
<string>org.blenderfoundation.blender.file</string>
<key>UTTypeDescription</key>
<string>Blender File</string>
<key>UTTypeIcons</key>
<dict>
<key>UTTypeIconName</key>
<string>Blender File</string>
<key>UTTypeIconText</key>
<string>blend</string>
</dict>
<key>UTTypeTagSpecification</key>
<dict>
<key>public.filename-extension</key>
<array>
<string>blend</string>
</array>
</dict>
</dict>
`

// <!-- https://developer.apple.com/documentation/bundleresources/information_property_list/cfbundledocumenttypes -->
const base = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Note: Do not edit this file. Edit the template in the script generate-Info-plist.mjs -->
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
    <dict>
        <key>CFBundleDocumentTypes</key>
        <array>
${defaultDocumentTypes}
${SupportedExtensions.map(i=>template1(...i)).join('\n')}
        </array>
        <key>UTImportedTypeDeclarations</key>
        <array>
${defaultImportedTypeDecls}
${SupportedExtensions.map(i=>template2(...i)).join('\n')}
        </array>

        <key>LSSupportsOpeningDocumentsInPlace</key>
        <true/>
        
        <key>UISupportsDocumentBrowser</key>
        <true/>
        
        <!--<key>UIFileSharingEnabled</key>-->
        <!--<true/>-->
        
        <!--NSDownloadsUbiquitousContents-->

        <key>NSHumanReadableCopyright</key>
        <string>${copyrightText}</string>
        
    </dict>
</plist>
`

const _removedFromBase = `
        <!--<key>QLNeedsToBeRunInMainThread</key>-->
        <!--<false/>-->
        <!--<key>QLPreviewHeight</key>-->
        <!--<integer>400</integer>-->
        <!--<key>QLPreviewWidth</key>-->
        <!--<integer>400</integer>-->
        <!--<key>QLSupportsConcurrentRequests</key>-->
        <!--<false/>-->
        <!--<key>QLThumbnailMinimumSize</key>-->
        <!--<real>17</real>-->
`

/**
 * iOS (Info.ios.plist, merged by the Tauri CLI into the app of `tauri ios init/build`): the same document types, so
 * 3D files shared from Files, Mail, Gmail or WhatsApp open in the app. Opened in place too: then Files' Quick Look
 * has an "Open in 3D Viewer" button and "Open With" lists the app (they only offer apps that open in place). The app
 * copies such a file under security-scoped access before the page loads it (opened_file_for_page in src/lib.rs); a
 * shared file is copied into the app's Documents/Inbox by iOS. No document browser and no .icns icons.
 */
const removeMacIcons = (types) => types
    .replace(/\s*<key>CFBundleTypeIconFile<\/key>\s*<string>[^<]*<\/string>/g, '')
    .replace(/\s*<key>CFBundleTypeIconSystemGenerated<\/key>\s*<true\/>/g, '')
    .replace(/\s*<key>UTTypeIcons<\/key>\s*<dict>[\s\S]*?<\/dict>/g, '')
const iosBase = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Note: Do not edit this file. Edit the template in the script generate-Info-plist.mjs -->
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
    <dict>
        <key>CFBundleDocumentTypes</key>
        <array>
${removeMacIcons(defaultDocumentTypes)}
${SupportedExtensions.map(i=>template1(...i.slice(0, 6), true)).join('\n')}
        </array>
        <key>UTImportedTypeDeclarations</key>
        <array>
${removeMacIcons(defaultImportedTypeDecls)}
${SupportedExtensions.map(i=>template2(...i.slice(0, 6), true)).join('\n')}
        </array>

        <key>LSSupportsOpeningDocumentsInPlace</key>
        <true/>

        <!-- store-3d-viewer:// lets the Teeny App Store see that the app is installed and open it. The app comes to the
             front and loads nothing (src-tauri/src/lib.rs drops these URLs). -->
        <key>CFBundleURLTypes</key>
        <array>
            <dict>
                <key>CFBundleURLName</key>
                <string>com.repalash.viewer3d.store</string>
                <key>CFBundleURLSchemes</key>
                <array>
                    <string>store-3d-viewer</string>
                </array>
            </dict>
        </array>

        <!-- The iOS build merges the macOS Info.plist too (tauri-cli 2.13: generated plist, Info.plist, Info.ios.plist,
             then bundle.fileAssociations, the last one winning), so keys of the Mac app that the iOS app must not
             have are set here. The Mac app's placeholder file association is emptied in tauri.ios.conf.json, or it
             would replace these document types. -->
        <key>UISupportsDocumentBrowser</key>
        <false/>

        <!-- only standard HTTPS: no export compliance question on each App Store Connect upload -->
        <key>ITSAppUsesNonExemptEncryption</key>
        <false/>

        <!-- The scene life cycle, required for apps built with the iOS 27 SDK (they fail to launch without it).
             tao (0.38+) switches to it when this key is present, and installs its own scene delegate, so no
             configurations are listed here. Files opened from other apps then arrive through scene:openURLContexts:. -->
        <key>UIApplicationSceneManifest</key>
        <dict>
            <key>UIApplicationSupportsMultipleScenes</key>
            <false/>
        </dict>

        <key>NSHumanReadableCopyright</key>
        <string>${copyrightText}</string>

    </dict>
</plist>
`

const __dirname = path.dirname(new URL(import.meta.url).pathname)

const out = path.join(__dirname, '..', 'Info.plist')
fs.writeFileSync(out, base)
fs.writeFileSync(path.join(__dirname, '..', 'Info.ios.plist'), iosBase)

/**
 * The iOS Quick Look preview extension (src-tauri/gen/apple/QuickLook, PreviewViewController.swift): the 3D Viewer page
 * as the preview of 3D files in Files, Mail, Messages and WhatsApp. It previews the file types the Mac extension
 * previews (bundle-mac-quicklook.mjs); its version is the app's (iOS wants an extension's version to match its app's).
 */
const appVersion = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8')).version
const quickLookUtis = [...SupportedExtensions.map(a => utisPrefix + '.utis.' + a[0]), ...Object.values(SystemUtis), ...Default3DUtis]
const iosQuickLook = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Note: Do not edit this file. Edit the template in the script src-tauri/scripts/generate-Info-plist.mjs -->
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key>
    <string>$(DEVELOPMENT_LANGUAGE)</string>
    <key>CFBundleDisplayName</key>
    <string>3D Viewer</string>
    <key>CFBundleExecutable</key>
    <string>$(EXECUTABLE_NAME)</string>
    <key>CFBundleIdentifier</key>
    <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>$(PRODUCT_NAME)</string>
    <key>CFBundlePackageType</key>
    <string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
    <key>CFBundleShortVersionString</key>
    <string>${appVersion}</string>
    <key>CFBundleVersion</key>
    <string>${appVersion}</string>
    <key>NSHumanReadableCopyright</key>
    <string>${copyrightText}</string>
    <key>NSExtension</key>
    <dict>
        <key>NSExtensionAttributes</key>
        <dict>
            <key>QLSupportedContentTypes</key>
            <array>
${quickLookUtis.map(uti => `                <string>${uti}</string>`).join('\n')}
            </array>
            <key>QLSupportsSearchableItems</key>
            <false/>
        </dict>
        <key>NSExtensionPointIdentifier</key>
        <string>com.apple.quicklook.preview</string>
        <key>NSExtensionPrincipalClass</key>
        <string>$(PRODUCT_MODULE_NAME).PreviewViewController</string>
    </dict>
</dict>
</plist>
`
const quickLookDir = path.join(__dirname, '..', 'gen', 'apple', 'QuickLook')
if (fs.existsSync(quickLookDir)) fs.writeFileSync(path.join(quickLookDir, 'Info.plist'), iosQuickLook)
