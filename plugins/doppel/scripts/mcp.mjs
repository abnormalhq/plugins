// Standalone stdio server. Keep the installed plugin independent of the user's project and npm.
import { request } from "node:http";
import { createInterface } from "node:readline";

const versions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const key = process.env.DOPPEL_API_KEY?.trim();
const port = process.env.DOPPEL_API_PORT || "50325";
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const knownErrors = new Set([
  "invalid_request", "invalid_json", "invalid_profile_id", "unauthorized", "forbidden",
  "not_found", "profile_not_found", "method_not_allowed", "profile_running_without_debug_port",
  "profile_not_running", "cannot_start", "body_too_large", "internal_error", "launch_failed", "launch_timeout",
]);

class ToolError extends Error {
  constructor(error, details = {}) {
    super(error);
    this.data = { error, ...details };
  }
}

async function api(path, method = "GET", body) {
  if (!key || !/^[!-~]+$/.test(key)) {
    throw new ToolError("configuration", { message: "Set DOPPEL_API_KEY in the MCP host environment." });
  }
  if (!/^\d+$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
    throw new ToolError("configuration", { message: "DOPPEL_API_PORT must be an integer from 1024 to 65535." });
  }
  // The local API waits up to 120 s for a browser. Never retry a write or follow redirects.
  const signal = AbortSignal.timeout(path.endsWith("/start") ? 130_000 : 15_000);
  const response = await new Promise((resolve, reject) => {
    const req = request({
      hostname: "127.0.0.1", port: Number(port), path: "/api/v1" + path, method, agent: false, signal,
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    }, resolve);
    req.on("error", reject);
    req.end(JSON.stringify(body));
  });
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response) {
    bytes += chunk.length;
    if (bytes > 16 * 1024 * 1024) throw new ToolError("response_too_large");
    chunks.push(chunk);
  }
  const status = response.statusCode;
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ToolError("invalid_response", { status });
  }
  // Core error messages can contain user data and local paths. Return only documented codes.
  if (status < 200 || status >= 300) {
    throw new ToolError(knownErrors.has(data?.error) ? data.error : "http_error", { status });
  }
  if (!isObject(data) || data.error !== undefined) throw new ToolError("invalid_response");
  return data;
}

async function profileRequest(id, action, body) {
  const base = "/profiles/" + id;
  const data = action ? await api(base + "/" + action, "POST", body) : await api(base);
  if (data.id !== id) throw new ToolError("invalid_response");
  return data;
}

// Select scalar fields explicitly. Do not pass through future API additions or nested objects.
function pick(data, fields) {
  if (!isObject(data)) throw new ToolError("invalid_response");
  return Object.fromEntries(fields.filter((field) => {
    const value = data[field];
    return value === null || ["string", "boolean", "number"].includes(typeof value);
  }).map((field) => [field, data[field]]));
}

function cdp(data, include) {
  const { debug_port, ws_endpoint, http_endpoint } = data;
  const match = typeof ws_endpoint === "string" && /^ws:\/\/127\.0\.0\.1:(\d{1,5})\/devtools\/browser\/[\w-]+$/.exec(ws_endpoint);
  const available = Number.isInteger(debug_port) && debug_port > 0 && debug_port <= 65535
    && http_endpoint === "http://127.0.0.1:" + debug_port && match?.[1] === String(debug_port);
  return include && available ? { cdp_available: true, debug_port, ws_endpoint, http_endpoint }
    : { cdp_available: available };
}

function summary(data, include = false) {
  return {
    ...pick(data, ["id", "name", "group", "proxy_mode", "last_opened_at", "running"]),
    tags: Array.isArray(data.tags) ? data.tags.filter((tag) => typeof tag === "string") : [],
    ...cdp(data, include),
  };
}

function summaries({ profiles }) {
  if (!Array.isArray(profiles)) throw new ToolError("invalid_response");
  return { profiles: profiles.map((profile) => summary(profile)) };
}

const object = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const string = (maxLength) => ({ type: "string", maxLength });
const id = { type: "string", pattern: "^\\d{8}T\\d{12}Z-[0-9a-f]{12}$", description: "Exact Doppel profile ID." };
const include_cdp = {
  type: "boolean", default: false,
  description: "Only on explicit request. Returns sensitive loopback debugger URLs and port for this profile.",
};
const advanced = object({
  allow_third_party_cookies: {
    type: "boolean", description: "Default for the new profile. Does not change individual window overrides.",
  },
});
const create = object({
  count: { type: "integer", minimum: 1, maximum: 50, default: 1 },
  meta: object({
    name: string(64), group: string(32), tags: { type: "array", items: { ...string(24), pattern: "^[^,，]*$" }, maxItems: 12 },
    proxy_id: { type: "string", pattern: "^[0-9a-f]{32}$", description: "A pool ID from doppel_list_proxies." },
  }),
  fingerprint: object({
    platform: { type: "string", enum: ["macos", "windows", "linux", "android", "ios"] },
    locale: { ...string(256), description: "BCP 47 language tag or comma-separated list." },
    timezone: { ...string(128), description: "IANA timezone." },
    advanced,
  }),
});

// Enforce the subset of JSON Schema used above even when a client skips validation.
function valid(schema, value) {
  switch (schema.type) {
    case "object":
      return isObject(value) && schema.required.every((name) => Object.hasOwn(value, name))
        && Object.entries(value).every(([name, item]) => Object.hasOwn(schema.properties, name)
          && valid(schema.properties[name], item));
    case "string":
      return typeof value === "string" && (!schema.maxLength || [...value].length <= schema.maxLength)
        && (!schema.pattern || new RegExp(schema.pattern).test(value)) && (!schema.enum || schema.enum.includes(value));
    case "boolean": return typeof value === "boolean";
    case "array": return Array.isArray(value) && value.length <= schema.maxItems && value.every((v) => valid(schema.items, v));
    case "integer": return Number.isInteger(value) && value >= schema.minimum && value <= schema.maximum;
    default: return false;
  }
}

const read = { readOnlyHint: true, openWorldHint: false };
const tools = [
  {
    name: "doppel_status", description: "Check the local Doppel app version and running browser count.",
    inputSchema: object({}), annotations: read,
    async run() {
      const status = await api("/status");
      if (status.app !== "doppel") throw new ToolError("invalid_response");
      return pick(status, ["app", "version", "running"]);
    },
  },
  {
    name: "doppel_list_profiles", description: "List profile summaries, optionally filtered by exact group.",
    inputSchema: object({ group: string(32) }), annotations: read,
    async run({ group }) {
      const query = group ? "?" + new URLSearchParams({ group }) : "";
      return summaries(await api("/profiles" + query));
    },
  },
  {
    name: "doppel_get_profile", description: "Read one profile's settings, running state and CDP availability.",
    inputSchema: object({ id, include_cdp }, ["id"]), annotations: read,
    async run({ id, include_cdp }) {
      const data = await profileRequest(id);
      const fingerprint = data.fingerprint ?? {};
      return {
        ...summary(data, include_cdp),
        fingerprint: {
          ...pick(fingerprint, ["platform", "locale", "timezone"]),
          advanced: pick(fingerprint.advanced ?? {}, Object.keys(advanced.properties)),
        },
      };
    },
  },
  {
    name: "doppel_create_profiles", description: "Create 1–50 saved profiles without opening them. Omitted settings use app defaults.",
    inputSchema: create, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    run: async (args) => summaries(await api("/profiles", "POST", args)),
  },
  {
    name: "doppel_start_profile", description: "Open a saved profile with local debugging. Startup can take 120 seconds.",
    inputSchema: object({
      id, include_cdp, record: { type: "boolean", description: "Override the app's action recording preference for this launch." },
    }, ["id"]),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async run({ id, record, include_cdp }) {
      const data = await profileRequest(id, "start", record === undefined ? undefined : { record });
      return { ...pick(data, ["id", "already_running"]), ...cdp(data, include_cdp) };
    },
  },
  {
    name: "doppel_stop_profile", description: "Ask Doppel to close this profile. Poll doppel_get_profile until running is false.",
    inputSchema: object({ id }, ["id"]), annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    run: async ({ id }) => pick(await profileRequest(id, "stop"), ["id", "stopping"]),
  },
  {
    name: "doppel_list_proxies", description: "List proxy pool IDs and cached status without addresses or credentials.",
    inputSchema: object({}), annotations: read,
    async run() {
      const { proxies } = await api("/proxies");
      if (!Array.isArray(proxies)) throw new ToolError("invalid_response");
      return { proxies: proxies.map((item) => pick(item, ["id", "label", "status", "usage", "country", "timezone", "latency_ms"])) };
    },
  },
];

function send(id, result, error) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result, error }) + "\n");
}

async function handle(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return send(null, undefined, { code: -32700, message: "Parse error" });
  }
  const { id, method, params = {} } = message ?? {};
  if (message?.jsonrpc !== "2.0" || typeof method !== "string"
      || (id !== undefined && typeof id !== "string" && !Number.isInteger(id))) {
    return send(null, undefined, { code: -32600, message: "Invalid request" });
  }
  if (id === undefined) return; // Notifications must never execute tool calls or receive replies.
  const invalid = () => send(id, undefined, { code: -32602, message: "Invalid parameters" });
  if (!isObject(params)) return invalid();
  switch (method) {
    case "initialize":
      return send(id, {
        protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0],
        capabilities: { tools: {} }, serverInfo: { name: "doppel", version: "1.0.0" },
      });
    case "ping": return send(id, {});
    case "tools/list": return send(id, { tools: tools.map(({ run, ...spec }) => spec) });
    case "tools/call": {
      const tool = tools.find(({ name }) => name === params.name);
      const { arguments: args = {} } = params;
      if (!tool || !valid(tool.inputSchema, args)) return invalid();
      try {
        const text = JSON.stringify(await tool.run(args));
        if (text.includes(key)) throw new ToolError("invalid_response");
        return send(id, { content: [{ type: "text", text }] });
      } catch (err) {
        const data = err instanceof ToolError ? err.data : {
          error: err.name === "AbortError" ? "timeout" : "unavailable",
          message: "Check the local Doppel API and DOPPEL_API_PORT. Check profile state before retrying writes.",
        };
        return send(id, { isError: true, content: [{ type: "text", text: JSON.stringify(data) }] });
      }
    }
    default: return send(id, undefined, { code: -32601, message: "Method not found" });
  }
}

createInterface({ input: process.stdin, crlfDelay: Infinity }).on("line", handle);
