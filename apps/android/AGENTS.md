## b.tree Android app

Play Store wrapper around the web app `https://app.btree.at`. It is a Trusted Web Activity (TWA): Chrome shows the web app without the address bar. The package name is `com.bnative`. PWABuilder generated the project once. Change the Gradle project by hand from now on, and do not replace it with a new PWABuilder or Bubblewrap export. The app makes no own API calls and has no own UI texts.

## Policy

- Follow the branch and PR rules in the root `AGENTS.md`.
- Do not commit the upload key, its passwords, or the Play service account key. The package name `com.bnative` and the certificate fingerprints are public.
- Play App Signing is on. Google signs the releases. The local keystore (alias `bnative`) is only the upload key.
- The TWA opens only URLs that `apps/web/public/.well-known/assetlinks.json` allows for `com.bnative`. That file has the SHA-256 fingerprints of the upload key and of the Play app signing key. When a key changes, update the file, or the app shows the Chrome address bar.
- The app sets no `app-platform` cookie, so the web app shows payment, unlike the iOS app.

## Where things are

- `app/build.gradle`: the `twaManifest` map (host, start URL, colors, shortcuts), `versionCode` and `versionName`.
- `app/src/main/java/com/bnative/`: `LauncherActivity` starts the TWA. The other classes come from android-browser-helper.
- `app/src/main/res/`: launcher icons, splash screen, and `raw/web_app_manifest.json`.

## Running and verifying

- The build needs JDK 17 or newer and the Android SDK. Android Studio has both: open this folder in Android Studio, or set `JAVA_HOME` to `/Applications/Android Studio.app/Contents/jbr/Contents/Home`.
- Build without signing: `./gradlew assembleDebug`.
- The CI job `android` only builds the debug APK and runs no tests. Test changes on a device or an emulator with Chrome.

## Releases

- release-please releases this folder as the component `btree-android`. It does not change `app/build.gradle`. Before an upload, increase `versionCode` by 1 and set `versionName` to the version of the release.
- fastlane uploads the build, the texts and the images. Run the lanes from `apps/android`. They need a Google Cloud service account with access to the app in the Play Console (no production rights), and the upload key. The settings are in `fastlane/.env` (see the head of `fastlane/Fastfile`). `fastlane/.env` and the key files are not in Git. The private infra repository has the script that prepares a Mac for releases.
  - `fastlane release`: build and sign the AAB with the upload key, and upload it with the texts of `fastlane/metadata` to the internal track. Write the "What's new" text of each build in `fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt` (max. 500 characters).
  - `fastlane metadata`: upload only the texts: `title.txt` (max. 30 characters), `short_description.txt` (max. 80), `full_description.txt` (max. 4000).
  - `fastlane screenshots`: replace the screenshots, the feature graphic and the icon with the images in `fastlane/metadata/android/<locale>/images/`. Make the images with `scripts/screenshots/take-appstore.mjs --android` of `btree_sites` and `SHOTS_PLAYSTORE_DIR=<this folder>/fastlane/metadata/android`. Only `images/icon.png` is in Git.
- Promote the build from the internal track to production in the Play Console.
- The btree.at news does not show Android releases.
