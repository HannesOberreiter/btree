## b.tree iOS app

App Store wrapper around the web app `https://app.btree.at`. A WKWebView (Swift, UIKit) shows the web app. PWABuilder generated the project once; the code has changed by hand since then, so do not replace it with a new PWABuilder export. The app makes no own API calls. Its few own UI texts, such as OK and Cancel in JavaScript dialogs, are in English.

## Policy

- Follow the branch and PR rules in the root `AGENTS.md`.
- Do not commit signing certificates, provisioning profiles, or App Store Connect keys. The team ID `X49TN2GN85` and the bundle ID `at.btree.app` are public.
- The web app hides payment when the cookie `app-platform` contains `iOS` (`apps/web/src/pages/PremiumDonation.vue`). The wrapper sets that cookie in `btree/WebView.swift`. Keep both sides in sync.

## Where things are

- `btree/Settings.swift`: start URL, `allowedOrigins` (open in the main web view) and `authOrigins` (open with a Done toolbar). Every domain that the web view loads must also be in `WKAppBoundDomains` in `btree/Info.plist`.
- `btree/WebView.swift`: web view setup, navigation rules, popups of `window.open('')`, and the `window.print` bridge.
- `btree/Printer.swift`: native print dialog. `btree/SceneDelegate.swift`: universal links and home screen shortcuts.
- Universal links need `apps/web/public/.well-known/apple-app-site-association` with the app ID `X49TN2GN85.at.btree.app`.

## Running and verifying

- Open `btree.xcodeproj` in Xcode. The app has no dependencies (no CocoaPods, no Swift packages), and no push notifications.
- Build for the simulator without signing: `xcodebuild -project btree.xcodeproj -scheme btree -sdk iphonesimulator -destination 'platform=iOS Simulator,name=<device>' CODE_SIGNING_ALLOWED=NO build`.
- CI does not build the iOS app, because macOS runners wait too long in the queue. Before a PR, build the app locally with the command above. Test changes in the simulator, and on a device for printing, NFC, and universal links.

## Releases

- release-please releases this folder as the component `btree-ios`. It does not change the Xcode project. Before an upload, set `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in `btree.xcodeproj/project.pbxproj` to the version of the release.
- fastlane uploads the build, the texts and the screenshots. Run the lanes from `apps/ios`. They need the team App Store Connect API key (role App Manager): `ASC_KEY_ID` and `ASC_ISSUER_ID` in `fastlane/.env`, and the key file `AuthKey_<ASC_KEY_ID>.p8` in `~/.appstoreconnect/private_keys/` or at `ASC_KEY_PATH`. `fastlane/.env` and the key file are not in Git.
  - `fastlane release`: archive, sign, upload the build, and upload the texts of `fastlane/metadata`. Signing uses the keychain of the Mac and the Apple ID in Xcode > Settings > Accounts (the API key role App Manager cannot sign).
  - `fastlane metadata`: upload only the texts. Write the "What's New" text of each version in `fastlane/metadata/<locale>/release_notes.txt`.
  - `fastlane screenshots`: replace the screenshots with the images in `fastlane/screenshots/<locale>/`. Make the images with `scripts/screenshots/take-appstore.mjs` of `btree_sites` and `SHOTS_APPSTORE_DIR=<this folder>/fastlane/screenshots`.
- The lanes do not submit for review. Submit the version in App Store Connect.
- The contact data and the demo login for App Review are only in App Store Connect. `fastlane/metadata/review_information/` is Git-ignored.
- The btree.at news does not show iOS releases.
