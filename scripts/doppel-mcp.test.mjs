import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { createInterface } from "node:readline";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../plugins/doppel/scripts/mcp.mjs", import.meta.url));
const key = "mock-key-never-send-to-client";
const id = "20261114T083015123456Z-a1b2c3d4e5f6";
const proxy_id = "3f6c0e2a9b8d4c71a5e2f0b1c3d4e5f6";
const endpoints = {
  debug_port: 53127,
  ws_endpoint: "ws://127.0.0.1:53127/devtools/browser/abcd-1234",
  http_endpoint: "http://127.0.0.1:53127",
};

// No inherited environment, real API key, global app connection or checkout working directory.
async function fixture(t, env = {}) {
  const requests = [];
  const replies = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push({ method: req.method, url: req.url, body, headers: req.headers });
    const [status, data, headers] = replies.shift() ?? [500, {}];
    res.writeHead(status, headers).end(typeof data === "string" ? data : JSON.stringify(data));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = String(server.address().port);
  const child = spawn(process.execPath, [script], {
    cwd: tmpdir(), env: { DOPPEL_API_PORT: port, DOPPEL_API_KEY: key, ...env },
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  t.after(() => {
    child.kill();
    server.close();
    assert.equal(stderr, "");
  });
  const write = (value) => child.stdin.write((typeof value === "string" ? value : JSON.stringify(value)) + "\n");
  let next = 0;
  async function rpc(method, params) {
    const expected = ++next;
    write({ jsonrpc: "2.0", id: expected, method, params });
    const response = JSON.parse((await lines.next()).value);
    assert.equal(response.jsonrpc, "2.0");
    assert.equal(response.id, expected);
    return response;
  }
  async function call(name, args, reply, isError = false) {
    if (reply) replies.push(reply);
    const { result } = await rpc("tools/call", { name: "doppel_" + name, arguments: args });
    assert.equal(Boolean(result.isError), isError);
    assert.equal(result.content[0].type, "text");
    const serialized = JSON.stringify(result);
    assert.ok(!serialized.includes(key));
    assert.doesNotMatch(serialized, /sensitive-value/);
    if (!args?.include_cdp) assert.doesNotMatch(serialized, /53127|ws_endpoint|http_endpoint|debug_port/);
    return JSON.parse(result.content[0].text);
  }
  return { rpc, call, write, lines, requests, port };
}

test("stdio lifecycle and discovery work before the user configures the API", async (t) => {
  const { write, rpc, lines, call, requests } = await fixture(t, { DOPPEL_API_KEY: "" });
  const { result } = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {} });
  assert.equal(result.protocolVersion, "2025-06-18");
  assert.deepEqual(result.capabilities.tools, {});
  write({ jsonrpc: "2.0", method: "notifications/initialized" });
  write({ jsonrpc: "2.0", method: "tools/call", params: { name: "doppel_create_profiles" } });
  assert.deepEqual((await rpc("ping")).result, {});
  const { tools } = (await rpc("tools/list")).result;
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [
    "doppel_create_profiles", "doppel_get_profile", "doppel_list_profiles", "doppel_list_proxies",
    "doppel_start_profile", "doppel_status", "doppel_stop_profile",
  ]);
  for (const tool of tools) assert.equal(tool.inputSchema.additionalProperties, false);
  write("{");
  assert.equal(JSON.parse((await lines.next()).value).error.code, -32700);
  write(null);
  assert.equal(JSON.parse((await lines.next()).value).error.code, -32600);
  assert.equal((await rpc("not_a_method")).error.code, -32601);
  assert.match((await call("status", {}, null, true)).message, /DOPPEL_API_KEY/);
  assert.equal(requests.length, 0);
});

test("seven tools use the loopback API and limit sensitive fields to explicit single-profile requests", async (t) => {
  const { call, requests, port } = await fixture(t);
  const group = "A&B / 隐私";
  const fingerprint = { platform: "windows", locale: "zh-CN", timezone: "Asia/Shanghai", advanced: { allow_third_party_cookies: false } };
  const profile = {
    id, group, name: "Test", tags: ["qa"], running: true, ...endpoints, notes: "sensitive-value",
    fingerprint: { ...fingerprint, advanced: { ...fingerprint.advanced, search_engine: "sensitive-value" } },
  };
  const status = { app: "doppel", version: "0.4.0", running: 1 };
  assert.deepEqual(await call("status", undefined, [200, { ...status, key }]), status);
  const list = await call("list_profiles", { group }, [200, { profiles: [profile, profile] }]);
  assert.equal(list.profiles[1].cdp_available, true);
  const create = { count: 2, meta: { group, name: "Test", tags: ["qa"], proxy_id }, fingerprint };
  const created = await call("create_profiles", create, [201, { profiles: [profile] }]);
  assert.equal(created.profiles[0].id, id);
  const details = await call("get_profile", { id }, [200, profile]);
  assert.deepEqual(details.fingerprint, fingerprint);
  assert.equal((await call("get_profile", { id, include_cdp: true }, [200, profile])).ws_endpoint, endpoints.ws_endpoint);
  const start = { id, already_running: false, ...endpoints };
  assert.equal((await call("start_profile", { id, record: false }, [200, start])).already_running, false);
  assert.equal((await call("start_profile", { id, include_cdp: true }, [200, start])).http_endpoint, endpoints.http_endpoint);
  const ui = await call("get_profile", { id }, [200, { id, running: true }]);
  assert.equal(ui.cdp_available, false);
  const stop = { id, stopping: true };
  assert.deepEqual(await call("stop_profile", { id }, [202, stop]), stop);
  const proxy = { id: proxy_id, label: "P", status: "ok", country: "US" };
  const proxies = [{ ...proxy, address: "sensitive-value", exit_ip: "sensitive-value", password: key }];
  assert.deepEqual(await call("list_proxies", {}, [200, { proxies }]), { proxies: [proxy] });
  for (const { headers } of requests) {
    assert.equal(headers.host, "127.0.0.1:" + port);
    assert.equal(headers.authorization, "Bearer " + key);
    assert.equal(headers.origin, undefined);
  }
  const path = "/api/v1/profiles/" + id;
  assert.deepEqual(requests.map(({ method, url, body }) => [method, url, body]), [
    ["GET", "/api/v1/status", ""],
    ["GET", "/api/v1/profiles?" + new URLSearchParams({ group }), ""],
    ["POST", "/api/v1/profiles", JSON.stringify(create)],
    ["GET", path, ""], ["GET", path, ""],
    ["POST", path + "/start", '{"record":false}'], ["POST", path + "/start", ""],
    ["GET", path, ""], ["POST", path + "/stop", ""], ["GET", "/api/v1/proxies", ""],
  ]);
});

test("rejects unsafe or malformed arguments before connecting", async (t) => {
  const { rpc, requests, call } = await fixture(t, { DOPPEL_API_PORT: "50325/elsewhere" });
  for (const [name, args] of [
    ["not_a_tool", {}], ["get_profile", { id: "../status" }], ["get_profile", { id, include_cdp: "true" }],
    ["start_profile", { id, record: 0 }], ["stop_profile", {}], ["list_profiles", { include_cdp: true }],
    ["create_profiles", { count: 51 }], ["create_profiles", { meta: { proxy: "sensitive-value" } }],
    ["create_profiles", { fingerprint: { advanced: { allow_third_party_cookies: "false" } } }],
  ]) {
    const { error } = await rpc("tools/call", { name: "doppel_" + name, arguments: args });
    assert.equal(error.code, -32602);
  }
  assert.match((await call("status", {}, null, true)).message, /DOPPEL_API_PORT/);
  assert.equal(requests.length, 0);
});

test("API failures hide raw errors, redirect targets and non-local debug addresses", async (t) => {
  const { port, call, requests } = await fixture(t);
  const failure = { error: "launch_failed", message: "sensitive-value " + key, ...endpoints };
  assert.deepEqual(await call("start_profile", { id }, [502, failure], true), { error: "launch_failed", status: 502 });
  const location = "http://127.0.0.1:" + port + "/sensitive-value";
  assert.equal((await call("status", {}, [307, {}, { location }], true)).status, 307);
  assert.equal(requests.length, 2);
  assert.equal((await call("status", {}, [401, { error: key }], true)).error, "http_error");
  assert.equal((await call("status", {}, [200, "sensitive-value"], true)).error, "invalid_response");
  assert.equal((await call("status", {}, [200, { app: "doppel", version: key }], true)).error, "invalid_response");
  const wrongProfile = { id: "another-profile", ...endpoints };
  assert.equal((await call("get_profile", { id, include_cdp: true }, [200, wrongProfile], true)).error, "invalid_response");
  const invalid = { id, ...endpoints, ws_endpoint: "ws://sensitive-value/devtools/browser/test" };
  const result = await call("get_profile", { id, include_cdp: true }, [200, invalid]);
  assert.equal(result.cdp_available, false);
  assert.equal(result.http_endpoint, undefined);
});
