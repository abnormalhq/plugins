# Abnormal Mail

Use plain language in Codex or Claude Code to work with your connected Abnormal Mail workspace. The plugin bundles nine skills and one remote [MCP server](https://developers.abnormalhq.com/guides/mcp/). It runs no local mail service and ships no API keys.

[Install from the AbnormalHQ marketplace](https://github.com/abnormalhq/plugins#install-in-codex) or [follow the Claude Code instructions](https://github.com/abnormalhq/plugins#install-in-claude-code).

In a running Claude Code session, you can also install directly with `/plugin install abnormal-mail --marketplace abnormalhq/plugins`.

## Try a skill

| Skill | Example request | Access for this example |
| --- | --- | --- |
| [Domain management](skills/domain-management/SKILL.md) | List my domains, check for missing pages and export a local text file. | `domains:read` |
| [DNS diagnostics](skills/dns-diagnostics/SKILL.md) | Which required DNS records are missing for example.com? | `domains:read` |
| [Mailbox management](skills/mailbox-management/SKILL.md) | Show the ten mailboxes with the highest storage usage and when each measurement was synced. | `mailboxes:read` |
| [Email tracing](skills/email-tracing/SKILL.md) | Trace delivery to admin@example.com over the last hour. | `trace:read`, admin role and platform permission |
| [Forwarding audit](skills/forwarding-audit/SKILL.md) | Check forwarding and aliases for example.com and flag external destinations. | `domains:read`, `forwarders:read`, `aliases:read` |
| [Deliverability](skills/deliverability/SKILL.md) | Compare API delivery and bounce rates over the last two weeks. | `emails:read` |
| [Webhook diagnostics](skills/webhook-diagnostics/SKILL.md) | Which integrations have failed deliveries, and when will they retry? | `webhooks:read` and workspace admin role |
| [Security audit](skills/security-audit/SKILL.md) | Review workspace MFA enforcement and SSO exceptions. | `security:read` |
| [Workspace report](skills/workspace-report/SKILL.md) | Summarize this week's administrative activity and failed actions. | `audit_logs:read` |

Replace example addresses with your own. To select a specific skill, use `$abnormal-mail:domain-management` in Codex or `/abnormal-mail:domain-management` in Claude Code.

## Permissions and data

The plugin connects to `https://console.abnormalhq.com/api/mcp` over HTTPS. A workspace administrator chooses permissions on the Mail OAuth consent page. Each call uses the connected account's role and granted scopes. A tool can appear in the catalog even when its scope has not been granted.

The domain and mailbox management skills also support changes. Grant `domains:write` or `mailboxes:write` only when needed. The MCP server exposes additional operations beyond these workflows. Use a read-only grant if the client must never write. Keep secrets out of chat, and keep exports outside public repositories.

Queries send tool arguments to Abnormal Mail. Results return to the client and can include private workspace data. The webhook diagnostics skill reads up to 100 attempts per integration and never tests or replays an event. Treat receiver URLs as secrets. Message trace searches record their criteria in the activity log. Review the [Privacy Policy](https://abnormalhq.com/privacy/) and [Terms of Service](https://abnormalhq.com/terms/).

## Troubleshooting

- **Missing skills** — check the plugin is enabled and start a new session. Both clients load a cached copy after installation.
- **Sign-in required** — authenticate through the client's MCP settings. In Codex CLI you can run `codex mcp login abnormal_mail`. In Claude Code open `/mcp` and select `plugin:abnormal-mail:abnormal_mail`.
- **Access denied** — inspect the requested scope and role. Workspace admins also need the platform to enable message trace. A denied check gives no information about how many records exist.
- **Disconnect** — revoke the grant in the Mail console under **Account settings → Connected apps**. Remove the plugin from the client separately if you no longer need it.
