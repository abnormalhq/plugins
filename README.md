# AbnormalHQ plugins

Install a plugin in Codex or Claude Code.

| Plugin | Skills and connection |
| --- | --- |
| [Abnormal Mail](./plugins/abnormal-mail/) | Nine skills for managing domains and mailboxes, troubleshooting delivery and webhook failures, and reviewing workspace access through the hosted Mail MCP server. |
| [Doppel](./plugins/doppel/) | Three skills for managing local profiles, connecting Playwright and adjusting privacy in individual Doppel Browser windows. A bundled MCP server connects to the profile manager on your Mac. |
| [Doppel Worker](./plugins/doppel-worker/) | Run checks on your own devices through the hosted MCP server. Start fresh or choose a browser identity to reuse a signed-in session. |

## Install in Codex

Add the marketplace once with `codex plugin marketplace add abnormalhq/plugins`. Choose the installation command for your plugin.

| Plugin | Command |
| --- | --- |
| Abnormal Mail | `codex plugin add abnormal-mail@abnormalhq` |
| Doppel | `codex plugin add doppel@abnormalhq` |
| Doppel Worker | `codex plugin add doppel-worker@abnormalhq` |

Start a new session after setup. Run `codex mcp list` to check the configured servers.

## Install in Claude Code

Add the marketplace once with `claude plugin marketplace add abnormalhq/plugins`. Choose the installation command for your plugin.

| Plugin | Command |
| --- | --- |
| Abnormal Mail | `claude plugin install abnormal-mail@abnormalhq` |
| Doppel | `claude plugin install doppel@abnormalhq` |
| Doppel Worker | `claude plugin install doppel-worker@abnormalhq` |

Start a new session after setup and open `/mcp` to check the connection.

## Connect Doppel

Follow the [Doppel setup guide](./plugins/doppel/README.md#connect-the-local-profile-manager) to enable the Local API and start the client with Node.js 20+ and `DOPPEL_API_KEY` in its environment. The [window privacy guide](./plugins/doppel/skills/window-privacy/SKILL.md) works without an API key.

## Connect a Doppel worker

Register your device in [Console → Doppel](https://console.abnormalhq.com/doppel), then follow the [Doppel Worker guide](./plugins/doppel-worker/README.md). Install Worker 0.5.0 or later with the matching commercial kernel. Start the worker online to activate it and keep it running for agent tasks. Sign in to `doppel_worker` through OAuth and select browser permissions for the same workspace. Keep the device token on the device.

Checks start in a temporary session. To reuse a saved identity, enable API and agent access for that identity in [Doppel → Identities](https://console.abnormalhq.com/doppel#identities). Sign in to the site yourself on the device. Browser permissions grant no access to mail.

## Connect an Abnormal Mail workspace

In Codex, choose **Authenticate** in MCP settings or run `codex mcp login abnormal_mail`. In Claude Code, open `/mcp`, select the Abnormal Mail server and authenticate.

Sign in as a workspace admin at [console.abnormalhq.com](https://console.abnormalhq.com). Check the workspace and permissions on the OAuth consent page. For an initial test, choose custom permissions and grant domains read access only. Try this request in either client.

> How many domains are in my Abnormal Mail workspace? Return only the total.

Each client manages its own sign-in. Installation alone grants no access to a workspace. If you previously set up a direct MCP connection, check which server and workspace are active before making changes. You only need one connection per client for this plugin.

See the [skill guide](./plugins/abnormal-mail/README.md) for sample requests, required permissions and troubleshooting. The [MCP guide](https://developers.abnormalhq.com/guides/mcp/) covers authentication and available operations.

## Maintain the marketplace

Each plugin lives in `plugins/<name>/`. The [Codex catalog](./.agents/plugins/marketplace.json) and [Claude Code catalog](./.claude-plugin/marketplace.json) both point to that directory. Both clients load the same `skills/<name>/SKILL.md` files.

| Client | Abnormal Mail and Doppel Worker (remote) | Doppel (local) |
| --- | --- | --- |
| [Codex](https://developers.openai.com/plugins/build/plugins) | `plugin.json` and `mcp.json` with `streamable-http` | `.codex-plugin/plugin.json` and `mcp.json` with `stdio` |
| [Claude Code](https://code.claude.com/docs/en/plugins/create-marketplace) | `.claude-plugin/plugin.json` and `.mcp.json` with `http` | `.claude-plugin/plugin.json` and `.mcp.json` with `stdio` |

Doppel uses the Codex compatibility manifest so its server can receive `DOPPEL_API_KEY` and `DOPPEL_API_PORT` through `env_vars`. Keep the two client manifest versions in sync for each plugin.

Use Node.js 24 and the Codex and Claude Code versions in the [marketplace workflow](.github/workflows/check.yml). Older Codex builds may reject the isolated profile’s `mcp_oauth_credentials_store = "disabled"` setting. Run both checks from the repository root. They use a mock Local API and temporary client configurations. No workspace sign-in or Doppel key is needed.

```sh
node --test scripts/doppel-mcp.test.mjs
node scripts/check.mjs
```

Keep exports, credentials, session files and customer examples out of plugin packages and bug reports.

## License

[MIT](./LICENSE)
