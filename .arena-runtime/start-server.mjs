#!/usr/bin/env node
/**
 * OpenClaw server launcher for this checkout.
 *
 * Runs the Gateway (WebSocket + HTTP API + the Control UI web app) in the
 * foreground on 0.0.0.0 so it is reachable through the sandbox preview proxy.
 *
 * Environment (all optional):
 *   OPENCLAW_PORT           listen port                  (default 18789)
 *   OPENCLAW_STATE_DIR      state directory              (default .arena-runtime/state)
 *   OPENCLAW_WORKSPACE_DIR  agent workspace              (default .arena-runtime/workspace)
 *   OPENCLAW_GATEWAY_TOKEN  shared auth token            (generated once, kept in state)
 *   OPENCLAW_AUTH_MODE      token | password | none      (default token)
 *   OPENCLAW_SKIP_CHANNELS  1 to skip channel sidecars   (default 1)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");

const port = process.env.OPENCLAW_PORT ?? process.env.PORT ?? "18789";
const stateDir = path.resolve(
  process.env.OPENCLAW_STATE_DIR ?? path.join(repoRoot, ".arena-runtime/state"),
);
const workspaceDir = path.resolve(
  process.env.OPENCLAW_WORKSPACE_DIR ?? path.join(repoRoot, ".arena-runtime/workspace"),
);
const authMode = process.env.OPENCLAW_AUTH_MODE ?? "token";

fs.mkdirSync(stateDir, { recursive: true });
fs.mkdirSync(workspaceDir, { recursive: true });

const configPath = path.join(stateDir, "openclaw.json");
const tokenFile = path.join(stateDir, "gateway-token");

// One stable shared token across restarts keeps already-open tabs connected.
let token = process.env.OPENCLAW_GATEWAY_TOKEN?.trim();
if (!token && authMode === "token") {
  try {
    token = fs.readFileSync(tokenFile, "utf8").trim();
  } catch {
    token = "";
  }
  if (!token) {
    token = crypto.randomBytes(32).toString("hex");
  }
  fs.writeFileSync(tokenFile, `${token}\n`, { mode: 0o600 });
}

// The preview proxy serves this Gateway from a public hostname, which is
// neither loopback nor RFC1918, so browser origins cannot rely on the private
// same-origin rule. Host-header fallback is the supported setting for that
// deployment; gateway auth still gates every WebSocket and HTTP call.
if (!fs.existsSync(configPath)) {
  const config = {
    gateway: {
      mode: "local",
      bind: "lan",
      port: Number(port),
      controlUi: {
        enabled: true,
        dangerouslyAllowHostHeaderOriginFallback: true,
      },
    },
    agents: { defaults: { workspace: workspaceDir } },
  };
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
}

const env = {
  ...process.env,
  OPENCLAW_STATE_DIR: stateDir,
  OPENCLAW_WORKSPACE_DIR: workspaceDir,
  OPENCLAW_GATEWAY_PORT: port,
  OPENCLAW_CONFIG_PATH: configPath,
  OPENCLAW_SKIP_CHANNELS: process.env.OPENCLAW_SKIP_CHANNELS ?? "1",
  ...(authMode === "token" ? { OPENCLAW_GATEWAY_TOKEN: token } : {}),
};

const args = [
  path.join(repoRoot, "openclaw.mjs"),
  "gateway",
  "run",
  "--allow-unconfigured",
  "--bind",
  "lan",
  "--port",
  port,
  ...(authMode === "none" ? ["--auth", "none"] : []),
];

const child = spawn(process.execPath, args, { cwd: repoRoot, env, stdio: "inherit" });

// Forward stop signals so the Gateway drains state and closes SQLite cleanly.
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
