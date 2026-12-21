# Doppel Worker

The [browser-tasks skill](skills/browser-tasks/SKILL.md) uses the hosted [AbnormalHQ MCP server](https://developers.abnormalhq.com/guides/mcp/) to schedule checks on a device you own. The browser runs on that device. The local Doppel profile manager can stay closed.

1. Check [download availability](https://abnormalhq.com/doppel/#downloads) for your device. Install Worker 0.5.0 or later and the matching commercial kernel. Upgrade both together if you have an older installation. In [Console → Doppel](https://console.abnormalhq.com/doppel), activate a plan through checkout or redeem a code. Register one worker per installation and configure the allowed origins on your device using the [setup guide](https://developers.abnormalhq.com/guides/api-browser-workers/).
2. Start `doppel-worker` online. The first launch binds the registration to this installation and obtains a signed license. Keep it running and connected for agent tasks. The `--activate` command only activates or renews the license. The `--offline` command opens a browser for manual use and cannot process agent tasks.
3. Install `doppel-worker@abnormalhq` from the [marketplace](../../README.md) in Codex or Claude Code. Restart the session.
4. In Codex, run `codex mcp login doppel_worker --scopes browser:read,browser:write` to run tasks or `codex mcp login doppel_worker --scopes browser:read` to inspect them. In Claude Code, open `/mcp` and authenticate the Doppel Worker connection.
5. Only workspace admins can authorize the plugin. Use the account and workspace that registered the device. Select **Custom**, deselect any unrelated permissions and grant only the browser permissions you need. Keep device tokens, activation codes, installation keys, licenses and payment details out of chat.

| Scope | Tools |
| --- | --- |
| `browser:read` | `listBrowserWorkers`, `listBrowserTasks`, `getBrowserTask` |
| `browser:write` | `createBrowserTask`, `cancelBrowserTask` |

Start with “Which of my Doppel workers are online?” To run a check, grant both permissions and ask “Use the QA worker to read the first heading on https://example.com/.” The device must allow that origin. The service stores task URLs, inputs and results in the workspace. Avoid credentials and confidential form data.

Check **Doppel license → Site access** for the current blocked domains. Tasks, redirects and page resources must satisfy the license and the device's allowed origins. Administrators can change the lists while workers are online. A change may interrupt a running task. If that happens, check what the site already received before retrying. An agent cannot change site access.

## Choose a session

By default a check starts in a fresh browser profile. Use this for a public page or a new signup. To reuse a signed-in session, follow these steps.

1. Open [Doppel → Identities](https://console.abnormalhq.com/doppel#identities) and assign an identity to the worker. Start manual sign-in from the console and sign in yourself on the device.
2. Enable API and agent access for that identity only if you trust the connected clients to act in its session. The agent can see its name and ID and submit browser tasks with the saved settings. It cannot start manual sign-in. Browser permissions give no access to Mail.
3. Ask “Which identities can I use on my QA worker?” Then select one explicitly. For example, “On QA with the Speaker identity, read the heading on https://example.com/dashboard.” Confirm the worker, identity, URL and steps before the task runs.

For a conference site you manage, keep separate Speaker and Attendee identities. Choose the matching identity for each check. Confirm any actions that could change the signed-in account. You can turn off agent access for an identity in the console.

If a command is missing, check the selected workspace and the browser scopes granted at sign-in. A queued task waits for its device. A failed task reports its error in Console. Cancelling a task cannot undo clicks already made on a page.
