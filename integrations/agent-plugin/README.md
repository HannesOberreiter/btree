# b.tree agent plugin

Agent plugin for the [b.tree](https://www.btree.at) beekeeping app. It contains:

- `skills/btree-beekeeping-manager/SKILL.md`: the b.tree Beekeeping Manager skill.
- `.mcp.json`: the b.tree MCP server at `https://api.btree.at/api/v1/mcp`. The user signs in with OAuth.
- `.claude-plugin/plugin.json`: the plugin manifest. OpenClaw and Claude Code read it.

The b.tree tools need a b.tree premium subscription.

Privacy: https://www.btree.at/data-privacy/

## Maintenance

- The web app shows `SKILL.md` as the skill template on the Agent Keys page (`apps/web/src/components/ListAgentKeys.vue`). The web app replaces `https://api.btree.at/api` with the URL of its own backend.
- release-please releases this folder as the component `btree-agent-plugin`. It writes the version into `.claude-plugin/plugin.json`. The release job in `.github/workflows/release-please.yml` publishes the release to ClawHub as `@hannesoberreiter/btree`.
- The web app deploys a change to `SKILL.md` only with its next release, because release-please assigns a commit to an app by its changed paths.
- Do not change `version` in `.claude-plugin/plugin.json` by hand.

Check the bundle before you publish by hand:

```sh
claude plugin validate integrations/agent-plugin
clawhub package publish integrations/agent-plugin \
  --owner hannesoberreiter --name @hannesoberreiter/btree \
  --version 1.0.0 --dry-run
```
