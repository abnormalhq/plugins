import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const path = "plugins/abnormal-mail";
const endpoint = "https://console.abnormalhq.com/api/mcp";
const skills = [
  "deliverability",
  "dns-diagnostics",
  "domain-management",
  "email-tracing",
  "forwarding-audit",
  "mailbox-management",
  "security-audit",
  "workspace-report",
];

const read = (file) => readFileSync(join(root, file), "utf8");
const manifest = JSON.parse(read(path + "/plugin.json"));
const claude = JSON.parse(read(path + "/.claude-plugin/plugin.json"));
for (const key of ["name", "version", "description", "license", "homepage", "repository"]) {
  assert.ok(manifest[key], key);
  assert.deepEqual(claude[key], manifest[key], key);
}
assert.equal(read(path + "/LICENSE"), read("LICENSE"));
assert.deepEqual(JSON.parse(read(path + "/mcp.json")).mcpServers, {
  abnormal_mail: { type: "streamable-http", url: endpoint },
});
assert.deepEqual(JSON.parse(read(path + "/.mcp.json")).mcpServers, {
  abnormal_mail: { type: "http", url: endpoint },
});

// Install from outside the checkout so repository discovery cannot mask a broken catalog.
// Codex refuses to create helper binaries when CODEX_HOME is under the system temp directory.
const sandbox = mkdtempSync(join(homedir(), ".abnormal-marketplace-"));
const env = {
  ...process.env,
  CODEX_HOME: join(sandbox, "codex"),
  CLAUDE_CONFIG_DIR: join(sandbox, "claude"),
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
};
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
function checkSkills(dir) {
  for (const name of skills) {
    for (const file of ["SKILL.md", "agents/openai.yaml"]) {
      const relative = `skills/${name}/${file}`;
      assert.equal(readFileSync(join(dir, relative), "utf8"), read(join(path, relative)));
    }
  }
}
try {
  mkdirSync(env.CODEX_HOME);
  mkdirSync(env.CLAUDE_CONFIG_DIR);
  writeFileSync(join(env.CODEX_HOME, "config.toml"), 'mcp_oauth_credentials_store = "disabled"\n');
  const id = "abnormal-mail@abnormalhq";
  validate(root);
  validate(join(root, path, "skills"));
  const { provides } = validate(join(root, path), "--profile", "directory");
  assert.deepEqual(provides.skills.sort(), skills.map((name) => "abnormal-mail:" + name));
  assert.deepEqual(provides.mcpServers, [{ name: "abnormal_mail", type: "http", target: endpoint }]);
  run("claude", "plugin", "marketplace", "add", root);
  run("claude", "plugin", "install", id);
  const plugin = JSON.parse(run("claude", "plugin", "list", "--json")).find((p) => p.id === id);
  assert.ok(plugin?.enabled);
  assert.equal(plugin.version, manifest.version);
  assert.equal(plugin.mcpServers.abnormal_mail.url, endpoint);
  checkSkills(plugin.installPath);
  console.log("Claude Code verified", id, plugin.version);

  run("codex", "plugin", "marketplace", "add", root);
  const install = JSON.parse(run("codex", "plugin", "add", id, "--json"));
  assert.equal(install.pluginId, id);
  assert.equal(install.version, manifest.version);
  checkSkills(install.installedPath);
  const mcp = JSON.parse(run("codex", "mcp", "get", "abnormal_mail", "--json"));
  assert.ok(mcp.enabled);
  assert.equal(mcp.transport.type, "streamable_http");
  assert.equal(mcp.transport.url, endpoint);
  console.log("Codex verified", id, install.version);
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
