# b.tree

Monorepo of the b.tree beekeeping app. `apps/server` and `apps/web` are separate pnpm projects with their own lockfiles, so run pnpm commands inside the app directory.

- `apps/server`: the API server. Read `apps/server/AGENTS.md` before you change it.
- `apps/web`: the web app (PWA). Read `apps/web/AGENTS.md` before you change it.
- `apps/ios`: the iOS App Store wrapper around the web app. Read `apps/ios/AGENTS.md` before you change it.
- `apps/android`: the Android Play Store wrapper (TWA) around the web app. Read `apps/android/AGENTS.md` before you change it.
- `integrations/agent-plugin`: the agent skill and plugin that ClawHub publishes, and the source of the skill template in the web app. Read its `AGENTS.md` before you change it.

## Branches and PRs

- `beta` is the default branch. Branch from `beta`, and open the PR against `beta`. Rulesets block direct pushes to `beta` and `main` for everybody.
- PRs to `beta` are squash merged. The PR title becomes the commit on `beta` and the changelog entry, so write it as a Conventional Commit.
- Start every PR description with the `## User impact` section of `.github/pull_request_template.md`: one or two plain sentences on what a beekeeper notices and where in the app, or `None.` The btree.at news generator in btree_sites reads this section.
- release-please assigns a commit to an app by its changed paths. `feat`, `fix`, `perf`, `chore`, `refactor` and `style` start a release of that app; `build`, `ci`, `docs` and `test` do not.
- `main` gets only PRs from `beta` (merge commit) and the release-please PR. The CI job `pull-protection` enforces this.
- release-please commits only to `main`, and squash merges do not bring these commits to `beta`. A PR that changes `.release-please-manifest.json` on `beta`, for example to add a component, therefore causes a merge conflict in the next PR from `beta` to `main`. Before such a PR, or when the conflict occurs, merge `main` into `beta`: branch from `beta`, run `git merge origin/main`, keep the manifest of `beta` (versions of `main` plus the new entries), and open a PR `build: sync beta with main`. Merge it with "Create a merge commit" (admin bypass); a squash merge does not fix the conflict.
- A merge to `beta` deploys beta.btree.at and the `beta` server image. A release on `main` deploys production.

## AI tools

The section "AI tools" in `CONTRIBUTING.md` applies to every change that you help to write. Do not add a `Co-authored-by` trailer for an AI tool. An `Assisted-by: <tool>:<model>` trailer is optional. Keep PR descriptions short, and start them with the `## User impact` summary. Tell the contributor to review every changed line before they open the PR.

## CI

- `infra/test/compose.yml` has the MariaDB and Redis for the tests, locally and in CI. `scripts/e2e.sh` runs the Playwright tests of `apps/web` the same way as the `e2e` CI job; it needs Docker. `scripts/server-test.sh` runs the Vitest tests of `apps/server` the same way as the `server` CI job, on an empty database; it needs Docker.
- `.github/workflows/ci.yml` runs on every PR. Jobs that the changed paths do not need are skipped and count as passed. All jobs are required checks, also `e2e`. `pull-protection` is required only for PRs to `main`.
- `.github/workflows/pr-title.yml` checks that the title of a PR to `beta` is a Conventional Commit. It is a required check.
- Dependabot opens only security update PRs for npm, and one grouped PR for GitHub Actions once a month (`.github/dependabot.yml`). npm version updates are off; upgrade dependencies by hand. Production dependencies get `fix(deps)` and release the app; development dependencies get `build(deps-dev)`. Do not set `target-branch`: it makes Dependabot ignore these options for security updates.
- After an HTTP contract change in `apps/server`, run `pnpm api:update` in `apps/web` against the server of the branch, and commit `apps/web/src/api/generated/schema.d.ts` in the same PR. The `server` job fails when the file differs.
- `ai-review` reviews a PR against `beta` once when it opens. Add the label `ai-review` for another review. The workflow reads `.github/ai-review/` from the PR base, so a change to it takes effect after the merge.

## Documentation and videos

The documentation, the app screenshots and the tutorial videos of the app are in the repository `HannesOberreiter/btree_sites`. After a change to the visible UI, to UI texts or to the HTTP API, check in that repository which of these show or describe the changed part:

- documentation pages in `packages/btree_info/src/pages`, English and German,
- screenshots from `scripts/screenshots/take.mjs`,
- videos, one episode per file in `scripts/videos/episodes`. `scripts/videos/record.mjs` renders them.

Report each page, screenshot and episode that needs an update, or report that none does.

## Quasar MCP

The `quasar` MCP server is configured in `.mcp.json` at the repository root. Start the agent from the repository root to load it. Usage is in `apps/web/AGENTS.md`.
