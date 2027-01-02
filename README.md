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

## Disposable lab

`scripts/lab.sh` reuses the build, migration and seed steps of `scripts/e2e.sh`, but keeps a fresh web+API instance running until Ctrl+C instead of running Playwright and cleaning up immediately. It defaults to loopback only. To expose the disposable lab to a local security-testing tool, set `LAB_HOST` to one specific IPv4 address assigned to your Mac; replace the TEST-NET-1 documentation address in this example:

```bash
LAB_HOST=192.0.2.76 ./scripts/lab.sh
```

**Warning:** a non-loopback `LAB_HOST` exposes the disposable web app and API to other hosts on that network. Use only a trusted, isolated network. Use this lab only on systems you own or are explicitly authorized to test. Security-tool configuration, credentials, and evidence stay outside this repository.

Startup and Ctrl+C reset only the fixed `btree-app-lab` Compose project and its volumes, never the development database or `btree-test`; other project names are rejected. The script prints the exact web and API scopes and the log directory.

Run the safety tests with a fake Docker CLI and a local TCP round-trip:

```bash
cd apps/web
node --test scripts/lab.test.mjs
```

Related repositories:

- [b.tree Database Infrastructure](https://github.com/HannesOberreiter/btree_database)
- [b.tree Documentation](https://github.com/HannesOberreiter/btree_sites)

## License

[GNU Affero General Public License v3.0](LICENSE)
