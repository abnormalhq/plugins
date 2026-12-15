# Doppel

Install `doppel@abnormalhq` from the AbnormalHQ marketplace in [Codex](https://github.com/abnormalhq/plugins#install-in-codex) or [Claude Code](https://github.com/abnormalhq/plugins#install-in-claude-code). The plugin includes three skills and a local MCP server.

In a running Claude Code session, you can also install directly with `/plugin install doppel --marketplace abnormalhq/plugins`.

| Skill | Example request |
| --- | --- |
| [Profile management](skills/profile-management/SKILL.md) | Which profiles in my QA group are running? |
| [Browser connection](skills/browser-connection/SKILL.md) | Help me connect Playwright to a running Doppel profile without closing its tabs. |
| [Window privacy](skills/window-privacy/SKILL.md) | How can I block third-party cookies and send Do Not Track in just one private window? |

To select a skill, use `$doppel:window-privacy` in Codex or `/doppel:window-privacy` in Claude Code. This guide works without a key. In standalone **Doppel Browser**, open the shield beside the address bar of the target window. The manager's API cannot set these switches.

## Connect the local profile manager

1. Run your agent on the same Mac as Doppel 0.4.0 or later. Install Node.js 20 or later on the agent's `PATH`. The plugin starts its bundled server over standard input and output. It requires no npm packages or additional listening port.
2. Open **Browser settings → Local API** in the Doppel manager. Enable the API, check for **Running** and leave the app open.
3. Supply `DOPPEL_API_KEY` through the environment of the process launching Codex or Claude Code. Set `DOPPEL_API_PORT` only if you changed the default port of `50325`. Use a local secret manager or a hidden terminal prompt. Keep the key out of chat, shell history and configuration files.
4. Start a new client session from that environment. Check `codex mcp get doppel` or open `/mcp` in Claude Code and look for `plugin:doppel:doppel`. Try a read-only request.

> Check my Doppel connection and report the app version and number of running browsers.

For a single macOS terminal session, run the following in zsh, paste the copied key into the hidden prompt and press Return. Replace `codex` with `claude` to use Claude Code. The subshell discards the variable on exit.

```zsh
(
  read -rs 'DOPPEL_API_KEY?Doppel Local API key (hidden) ' || exit 1
  echo
  export DOPPEL_API_KEY
  codex
)
```

## Available tools

| Tool | Operation |
| --- | --- |
| `doppel_status` | Verify access and read the app version and running count. |
| `doppel_list_profiles` | List saved profiles, optionally filtering by exact group. |
| `doppel_get_profile` | Check a profile by ID, including running state and CDP availability. |
| `doppel_list_proxies` | List proxy IDs, labels and cached status for profile creation. |
| `doppel_create_profiles` | Save 1–50 new profiles with optional metadata and fingerprint preferences. |
| `doppel_start_profile` | Start or reuse a browser for a profile ID. |
| `doppel_stop_profile` | Request closure of the profile and all its tabs. Check the profile again to confirm. |

The server sends requests only to `127.0.0.1`. Tool results can contain private profile metadata visible to the agent. Only use a trusted client and project. Processes that receive the key can open browsers with access to saved sessions. Debugger endpoints grant control of a running browser. The server hides them by default. Leave `include_cdp` unset and use the local connection example to keep endpoints out of transcripts. Never share API keys, cookies or debugging URLs.

For another local MCP client, configure a stdio server named `doppel` with command `node` and the absolute path to [scripts/mcp.mjs](scripts/mcp.mjs) as its only argument. Pass the environment variables above to that process. Allow at least 140 seconds for tool calls to accommodate browser startup.

## Troubleshooting

- **Server missing** — check that the plugin is enabled and Node.js is on the client's path. Restart the client after changing its environment.
- **Configuration or authorization error** — check the port and key locally. Regenerating a key immediately invalidates the old one.
- **API unavailable** — confirm the manager is running and the port matches. A remote agent's loopback address points to its own machine.
- **Launch timeout** — recheck the profile before retrying. Startup can take two minutes. A browser opened from the desktop may lack a debugging port. Preserve any open work before reopening it through the API.
- **Disconnect** — turn off the Local API in Doppel and exit the agent. Regenerate the key if it was exposed.
