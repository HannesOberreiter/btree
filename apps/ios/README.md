# b.tree iOS app

iOS App Store wrapper for the b.tree beekeeping web app <https://app.btree.at>. More information: <https://www.btree.at>.

The first version of the project came from the PWABuilder iOS template (<https://github.com/pwa-builder/pwabuilder-ios>, MIT License, Copyright (c) 2021 PWABuilder).

Build and release steps are in `AGENTS.md`.

## NFC

WKWebView has no Web NFC. The bridge in `btree/NFC.swift` reads and writes tags with Core NFC, and `apps/web/src/composables/useNFC.ts` uses it when the wrapper sets `window.btreeNFCAvailable`. The wrapper sets this flag only on devices with NFC, so iPads show no NFC buttons. iOS shows a system sheet for each read or write. A read sheet stays open for 60 seconds and reads many tags, for example to select hives in a QuickTool.

## Test NFC on a device

The simulator has no NFC, so test NFC on an iPhone. The Debug configuration uses the App Store provisioning profile, and Xcode cannot install an app with that profile on a device. The production web app also has the new web code only after a release. Thus, test a local build against `beta.btree.at`.

1. Merge the web change to `beta` and wait for the deploy of `beta.btree.at`.
2. On Android Chrome, open `beta.btree.at` and test read, write, and the hive selection in a QuickTool, because both platforms use the same code for a scanned tag.
3. On the iPhone, turn on Developer Mode in Settings > Privacy & Security > Developer Mode, and connect the iPhone to the Mac.
4. In Xcode, open the target `btree` > Signing & Capabilities > Debug, and turn on "Automatically manage signing" with the b.tree team. Xcode makes a development profile. The App ID already has the capability "NFC Tag Reading".
5. Make these local changes. Do not commit them.
   - `btree/Settings.swift`: set `rootUrl` to `https://beta.btree.at`, and add `beta.btree.at` and `api-beta.btree.at` to `allowedOrigins`.
   - `btree/Info.plist`: add `beta.btree.at` and `api-beta.btree.at` to `WKAppBoundDomains`.
6. Run the app on the iPhone (Cmd+R). To see the console, open Safari > Develop > (iPhone) > btree.

Test these cases:

1. The NFC button in the header and the NFC buttons in the share dialog are visible and enabled.
2. Write: open a hive, tap Share > Write, and hold a tag near the iPhone. The sheet shows the success text.
3. Content: tap Share > Content and scan the tag. The dialog shows the URL record and its ID.
4. Read: tap the NFC button and scan a tag. The app opens the hive. Scan a second tag in the same sheet.
5. QuickTool: open a QuickTool, tap the NFC button, and scan 3 hive tags in a row. The app selects each hive, and the form keeps its data. Keep one tag near the iPhone for some seconds, and make sure that the app does not select it again and again.
6. Tap Cancel in the sheet: the NFC button becomes grey. Wait 60 seconds without a tag: the sheet closes and the NFC button becomes grey.
7. Clear: tap Share > Clear and scan the tag. Content then shows an empty record. Write the tag again.
8. Write a locked tag, if you have one: the sheet shows an error.
9. Background reading: close the app and hold a tag near the iPhone. Tap the notification: the app opens the hive.

For a release, the App Store profile already has "NFC Tag Reading", so `fastlane release` needs no new profile. The entitlement `com.apple.developer.nfc.readersession.formats` contains only `TAG`; check that App Store Connect accepts the first TestFlight upload.
