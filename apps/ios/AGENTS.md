## b.tree iOS app

App Store wrapper around the web app `https://app.btree.at`. A WKWebView (Swift, UIKit) shows the web app. PWABuilder generated the project once; the code has changed by hand since then, so do not replace it with a new PWABuilder export. The app has no own UI texts and no own API calls.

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

- Open `btree.xcworkspace` in Xcode, not `btree.xcodeproj`. Run `pod install` first; the Podfile has no pods, but the workspace needs the generated `Pods` project.
- Build for the simulator without signing: `xcodebuild -workspace btree.xcworkspace -scheme btree -sdk iphonesimulator -destination 'platform=iOS Simulator,name=<device>' CODE_SIGNING_ALLOWED=NO build`.
- CI does not build this app. Test changes in the simulator, and on a device for printing, NFC, and universal links.

## Releases

- release-please releases this folder as the component `btree-ios`. It does not change the Xcode project. Before an upload, set `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in `btree.xcodeproj/project.pbxproj` to the version of the release.
- Upload by hand: Xcode, Product > Archive, then Organizer > Distribute App > App Store Connect.
- The btree.at news does not show iOS releases.
