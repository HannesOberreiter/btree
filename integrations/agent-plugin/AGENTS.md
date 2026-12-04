# b.tree agent plugin

Bundle plugin for ClawHub (`@hannesoberreiter/btree`). OpenClaw and Claude Code read `.claude-plugin/plugin.json`.

- `.claude-plugin/plugin.json` declares the MCP server inline in `mcpServers` and the skill folder in `skills`. ClawHub lists only MCP servers and skills that the manifest declares; it does not read `.mcp.json` or scan `skills/` on its own.

- `skills/btree-beekeeping-manager/SKILL.md` is the only copy of the skill text. The web app shows it on the Agent Keys page (`apps/web/src/components/ListAgentKeys.vue`) and replaces `https://api.btree.at/api` with the URL of its own backend. Keep that URL in the skill.
- Tool names in `SKILL.md` must exist in `wizBeeToolDefinitions` (`apps/server/src/api/modules/wizbee_tools.module.ts`).
- `README.md` is the public page on ClawHub. Write it for beekeepers. Its frontmatter `description` is the ClawHub summary.
- `.clawhubignore` lists the files that must not go into the package. Add each new file that is only for maintainers.
- release-please releases this folder as the component `btree-agent-plugin` and writes the version into `.claude-plugin/plugin.json`. Do not change that version by hand.
- release-please rewrites `.claude-plugin/plugin.json` on `main` with 2-space indentation and one array item per line. Keep that format on `beta`, so that the merge of `beta` into `main` has no conflict.
- The job `publish-agent-plugin` in `.github/workflows/release-please.yml` publishes a release to ClawHub. It needs the repository secret `CLAWHUB_TOKEN`.
- The web app deploys a change to `SKILL.md` only with its next release, because release-please assigns a commit to an app by its changed paths.

Check the package before a release:

```sh
claude plugin validate integrations/agent-plugin
clawhub package publish integrations/agent-plugin \
  --owner hannesoberreiter --name @hannesoberreiter/btree \
  --version 0.0.0 --dry-run
```
