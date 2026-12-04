---
description: Beekeeping assistant for the b.tree app. Manage apiaries, hives, feeding, Varroa treatments, checkups, harvests and todos from your AI agent.
---

# b.tree Beekeeping Manager

Connect your AI agent to [b.tree](https://www.btree.at), the beekeeping app. Your agent can then read and record your beekeeping work, for example:

- "List my apiaries and hives."
- "Record a feeding of 3:2 sugar syrup for all hives in the forest apiary."
- "Which colonies got a Varroa treatment this year?"
- "Compare my honey harvests of the last two years."
- "What is the weather at my apiary this weekend?"

The plugin contains:

- the b.tree MCP server (`https://api.btree.at/api/v1/mcp`) with more than 50 tools for apiaries, hives, feeding, treatments, checkups, harvests, todos, movements, queens, stock, wax and statistics,
- the b.tree Beekeeping Manager skill. It tells your agent the b.tree conventions, for example to resolve hive IDs before it writes a record and to confirm changes with you.

## Requirements

- A b.tree account with a [Premium subscription](https://app.btree.at/premium).
- A b.tree role that can write data, if your agent must create or change records. Read-only members can only use the read tools.

## Install in OpenClaw

1. Install the plugin:

   ```bash
   openclaw plugins install @hannesoberreiter/btree
   ```

2. Sign in to b.tree:

   ```bash
   openclaw mcp login btree
   ```

3. Your browser opens b.tree. Sign in, review the requested access, and approve it.
4. Start a new session and ask your agent to list your apiaries.

You can revoke the access at any time in b.tree under **Settings → Profile → MCP**.

## More information

- Documentation: https://www.btree.at/doc-agent/
- Privacy: https://www.btree.at/data-privacy/
- Source: https://github.com/HannesOberreiter/btree/tree/main/integrations/agent-plugin
