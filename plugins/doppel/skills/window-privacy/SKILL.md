---
name: window-privacy
description: Guide a user through independent privacy settings in regular and private Doppel Browser windows. Covers location, camera, microphone, notification requests, third-party cookies and Do Not Track.
---

# Adjust privacy in a Doppel Browser window

Use this guide for the standalone **Doppel Browser** on macOS. Its shield controls are separate from the Doppel manager's Local API. No API key is needed. The MCP tools cannot read or change these window settings. Give the user steps for the selected window and avoid claiming a change you cannot observe.

1. Focus the intended regular or private window. Select the **shield** next to its address bar. Changes apply to tabs in this window, including new tabs.
2. Under **This window · Permissions**, choose **Block location**, **Block camera**, **Block microphone** or **Block notification requests**. **Block all** and **Reset** affect only these four switches. They start off in each new window. Turning a block off restores normal permission handling. It does not grant access.
3. Under **This window · Web privacy**, set **Block third-party cookies** and **Send Do Not Track requests** independently. Each switch follows its profile default until changed in this window. Managed preferences are read-only. Do Not Track signals a preference that sites may ignore.
4. For either web privacy switch, open a new page or use **Reload this page** after saving any edits. Reload each existing tab that needs the change, including tabs moved from another window. Closing the window discards its overrides.

## Verify the scope

To block third-party cookies in window A while leaving window B unchanged, check B's shield first. Turn on cookie blocking in A, leave its Do Not Track switch alone and reload the relevant page. Reopen B's shield and verify both switches retained their previous values. Use the same procedure to change only Do Not Track.

Windows in one profile still share their cookie store. Blocking third-party cookies leaves existing cookies, partitioned cookies and site exceptions in place. Shared background workers use the profile defaults.

Permission switches block new HTTP(S) requests for access. Active calls, pending prompts, background notifications and saved site permissions can remain in effect. To stop a live capture, use the site's stop control. To review a site rule, open **Permissions for this site**. Keep changes under **All windows in this profile** out of a single-window task.
