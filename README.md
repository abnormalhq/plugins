# AbnormalHQ plugins

Install [Abnormal Mail](./plugins/abnormal-mail/) in Codex or Claude Code. The plugin connects to the hosted Mail MCP server and includes eight skills for managing domains and mailboxes, troubleshooting delivery and reviewing workspace access.

## Install in Codex

Run these commands in a terminal with the Codex CLI installed.

```sh
codex plugin marketplace add abnormalhq/plugins
codex plugin add abnormal-mail@abnormalhq
```

Start a new session. If the server needs authentication, choose **Authenticate** in MCP settings or run `codex mcp login abnormal_mail`. Run `codex mcp list` to check the connection.

## Install in Claude Code

```sh
claude plugin marketplace add abnormalhq/plugins
claude plugin install abnormal-mail@abnormalhq
```

Start a new session. Open `/mcp`, select the Abnormal Mail server and authenticate. Run `claude plugin details abnormal-mail@abnormalhq` to check the installed skills and server.

## Connect a workspace

Sign in as a workspace admin at [console.abnormalhq.com](https://console.abnormalhq.com). Check the workspace and permissions on the OAuth consent page. For an initial test, choose custom permissions and grant domains read access only. Try this request in either client.

> How many domains are in my Abnormal Mail workspace? Return only the total.

Each client manages its own sign-in. Installation alone grants no access to a workspace. If you previously set up a direct MCP connection, check which server and workspace are active before making changes. You only need one connection per client for this plugin.

See the [skill guide](./plugins/abnormal-mail/README.md) for sample requests, required permissions and troubleshooting. The [MCP guide](https://developers.abnormalhq.com/guides/mcp/) covers authentication and available operations.

## Maintain the marketplace

Each plugin lives in `plugins/<name>/`. The [Codex catalog](./.agents/plugins/marketplace.json) and [Claude Code catalog](./.claude-plugin/marketplace.json) both point to that directory. Both clients load the same `skills/<name>/SKILL.md` files.

| Client | Manifest | Remote MCP connection |
| --- | --- | --- |
| [Codex](https://developers.openai.com/plugins/build/plugins) | `plugin.json` | `mcp.json` with `streamable-http` |
| [Claude Code](https://code.claude.com/docs/en/plugins/create-marketplace) | `.claude-plugin/plugin.json` | `.mcp.json` with `http` |

Keep the two manifest versions in sync when releasing changes. With Node.js 24, Codex and Claude Code on your path, run `node scripts/check.mjs` from the repository root. It validates both catalogs and installs the plugin into temporary configuration directories. No workspace sign-in is needed.

Keep exports, credentials, session files and customer examples out of plugin packages and bug reports.

## License

[MIT](./LICENSE)
