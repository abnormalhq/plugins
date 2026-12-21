import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const endpoint = "https://console.abnormalhq.com/api/mcp";
const plugins = [
  {
    name: "abnormal-mail",
    manifest: "plugin.json",
    skills: [
      "deliverability", "dns-diagnostics", "domain-management", "email-tracing",
      "forwarding-audit", "mailbox-management", "security-audit", "webhook-diagnostics", "workspace-report",
    ],
    server: "abnormal_mail",
    codex: { type: "streamable-http", url: endpoint },
    claude: { type: "http", url: endpoint },
  },
  {
    name: "doppel-worker",
    manifest: "plugin.json",
    skills: ["browser-tasks"],
    server: "doppel_worker",
    codex: { type: "streamable-http", url: endpoint },
    claude: { type: "http", url: endpoint },
  },
  {
    name: "doppel",
    manifest: ".codex-plugin/plugin.json",
    skills: ["browser-connection", "profile-management", "window-privacy"],
    server: "doppel",
    codex: {
      type: "stdio", command: "node", args: ["mcp.mjs"], cwd: "./scripts",
      env_vars: ["DOPPEL_API_KEY", "DOPPEL_API_PORT"], tool_timeout_sec: 140,
    },
    claude: { type: "stdio", command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/scripts/mcp.mjs"] },
  },
];

function checkManifests(path, plugin) {
  const read = (file) => JSON.parse(readFileSync(join(path, file), "utf8"));
  const manifest = read(plugin.manifest);
  const claude = read(".claude-plugin/plugin.json");
  assert.equal(manifest.name, plugin.name);
  for (const key of ["name", "version", "description", "license", "homepage", "repository", "keywords"]) {
    assert.ok(manifest[key], key);
    assert.deepEqual(claude[key], manifest[key], key);
  }
  assert.deepEqual(readFileSync(join(path, "LICENSE")), readFileSync(join(root, "LICENSE")));
  assert.deepEqual(read("mcp.json").mcpServers, { [plugin.server]: plugin.codex });
  assert.deepEqual(read(".mcp.json").mcpServers, { [plugin.server]: plugin.claude });
  const guide = readFileSync(join(path, "README.md"), "utf8");
  for (const name of plugin.skills) {
    assert.ok(guide.includes(`(skills/${name}/SKILL.md)`), `Missing guide entry for ${name}`);
  }
  if (plugin.name === "abnormal-mail") {
    const diagnostics = readFileSync(join(path, "skills/webhook-diagnostics/SKILL.md"), "utf8");
    for (const item of ["listWebhooks", "getWebhook", "listWebhookDeliveries", "webhooks:read"]) {
      assert.ok(diagnostics.includes("`" + item + "`"), `Missing webhook read contract for ${item}`);
    }
    assert.doesNotMatch(diagnostics, /webhooks:write|(?:create|update|delete|test|redeliver)Webhook/);
  }
  return manifest.version;
}

// Install from outside the checkout so repository discovery cannot mask a broken catalog.
// Codex refuses to create helper binaries when CODEX_HOME is under the system temp directory.
const sandbox = mkdtempSync(join(homedir(), ".abnormal-marketplace-"));
const env = {
  ...process.env,
  CODEX_HOME: join(sandbox, "codex"),
  CLAUDE_CONFIG_DIR: join(sandbox, "claude"),
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
};
delete env.DOPPEL_API_KEY;
delete env.DOPPEL_API_PORT;
function run(command, ...args) {
  return execFileSync(command, args, {
    env, cwd: sandbox, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout: 60_000,
  });
}
function validate(folder, ...flags) {
  const report = JSON.parse(run("claude", "plugin", "validate", "--json", "--strict", ...flags, folder));
  assert.ok(report.success);
  return report;
}
function checkFiles(path, installed, plugin) {
  const files = ["assets/icon.png", "mcp.json", ".mcp.json"];
  if (plugin.codex.type === "stdio") files.push("scripts/mcp.mjs");
  for (const name of plugin.skills) {
    files.push(`skills/${name}/SKILL.md`, `skills/${name}/agents/openai.yaml`);
  }
  for (const file of files) {
    assert.deepEqual(readFileSync(join(installed, file)), readFileSync(join(path, file)), file);
  }
}

// Start the installed entry point without any API credentials or tool calls.
function checkStdio({ command, args, cwd }, name, version) {
  const request = {
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "check", version: "1" } },
  };
  const response = execFileSync(command, args, {
    env, cwd, input: JSON.stringify(request) + "\n", encoding: "utf8", timeout: 10_000,
  });
  assert.deepEqual(JSON.parse(response).result.serverInfo, { name, version });
}

try {
  mkdirSync(env.CODEX_HOME);
  mkdirSync(env.CLAUDE_CONFIG_DIR);
  writeFileSync(join(env.CODEX_HOME, "config.toml"), 'mcp_oauth_credentials_store = "disabled"\n');
  validate(root);
  run("claude", "plugin", "marketplace", "add", root);
  run("codex", "plugin", "marketplace", "add", root);
  for (const plugin of plugins) {
    const { name, server, claude, codex } = plugin;
    const path = join(root, "plugins", name);
    const id = name + "@abnormalhq";
    const version = checkManifests(path, plugin);
    validate(join(path, "skills"));
    const { provides } = validate(path, "--profile", "directory");
    assert.deepEqual(provides.skills.sort(), plugin.skills.map((skill) => name + ":" + skill));
    const { type, command, url, ...options } = claude;
    assert.deepEqual(provides.mcpServers, [{ name: server, type, target: command ?? url, ...options }]);
    run("claude", "plugin", "install", id);
    const installed = JSON.parse(run("claude", "plugin", "list", "--json")).find((p) => p.id === id);
    assert.ok(installed?.enabled);
    assert.equal(installed.version, version);
    assert.deepEqual(installed.mcpServers[server], claude);
    checkFiles(path, installed.installPath, plugin);
    if (type === "stdio") {
      const args = claude.args.map((arg) => arg.replace("${CLAUDE_PLUGIN_ROOT}", installed.installPath));
      checkStdio({ command, args, cwd: sandbox }, server, version);
    }
    console.log("Claude Code verified", id, version);

    const install = JSON.parse(run("codex", "plugin", "add", id, "--json"));
    assert.equal(install.pluginId, id);
    assert.equal(install.version, version);
    checkFiles(path, install.installedPath, plugin);
    const mcp = JSON.parse(run("codex", "mcp", "get", server, "--json"));
    assert.ok(mcp.enabled);
    const { transport } = mcp;
    if (codex.type === "stdio") {
      assert.equal(transport.type, "stdio");
      assert.equal(transport.command, codex.command);
      assert.deepEqual(transport.args, codex.args);
      assert.deepEqual(transport.env_vars, codex.env_vars);
      assert.equal(resolve(transport.cwd), resolve(install.installedPath, codex.cwd));
      checkStdio(transport, server, version);
    } else {
      assert.equal(transport.type, "streamable_http");
      assert.equal(transport.url, codex.url);
    }
    console.log("Codex verified", id, version);
  }
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
