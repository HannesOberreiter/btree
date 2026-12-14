# b.tree Beekeeping Webapplication

[![ci](https://github.com/HannesOberreiter/btree/actions/workflows/ci.yml/badge.svg)](https://github.com/HannesOberreiter/btree/actions/workflows/ci.yml)
[![release-please](https://github.com/HannesOberreiter/btree/actions/workflows/release-please.yml/badge.svg)](https://github.com/HannesOberreiter/btree/actions/workflows/release-please.yml)

The b.tree application is for managing your honey bee colonies in a modern way. More infos at <https://www.btree.at>.

This repository contains the b.tree server, the b.tree web app, the iOS app, and the Android app:

- [`apps/server`](apps/server) - Backend API, written in TypeScript with Node.js, Fastify, Kysely, and Knex migration tooling.
  - Live: <https://api.btree.at>
  - Beta: <https://api-beta.btree.at>
  - Docker image: [`hannesoberreiter/btree_server`](https://hub.docker.com/r/hannesoberreiter/btree_server)
- [`apps/web`](apps/web) - Frontend, written in TypeScript with Vue 3 and Quasar.
  - Live: <https://app.btree.at>
  - Beta: <https://beta.btree.at>
- [`apps/ios`](apps/ios) - iOS app for the App Store, a WKWebView wrapper around the web app, written in Swift.
  - App Store: <https://apps.apple.com/app/id1115267587>
- [`apps/android`](apps/android) - Android app for the Play Store, a Trusted Web Activity around the web app.
  - Play Store: <https://play.google.com/store/apps/details?id=com.bnative>

Related repositories:

- [b.tree Database Infrastructure](https://github.com/HannesOberreiter/btree_database)
- [b.tree Documentation](https://github.com/HannesOberreiter/btree_sites)

## License

[GNU Affero General Public License v3.0](LICENSE)
