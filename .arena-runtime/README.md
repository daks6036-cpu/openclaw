# Running this checkout as a server

This directory holds the launcher for the Gateway (WebSocket + HTTP API + the
Control UI web app). Generated state lives in `state/` and `workspace/`, both
ignored by git.

```bash
# start (foreground, binds 0.0.0.0)
node .arena-runtime/start-server.mjs

# or pick a port / state dir
OPENCLAW_PORT=8080 node .arena-runtime/start-server.mjs
```

Environment:

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENCLAW_PORT` | `18789` | Listen port (`PORT` is also honored) |
| `OPENCLAW_STATE_DIR` | `.arena-runtime/state` | Config, sessions, logs, token |
| `OPENCLAW_WORKSPACE_DIR` | `.arena-runtime/workspace` | Agent workspace |
| `OPENCLAW_GATEWAY_TOKEN` | generated in state | Shared Gateway token |
| `OPENCLAW_AUTH_MODE` | `token` | `token`, `password`, or `none` |
| `OPENCLAW_SKIP_CHANNELS` | `1` | Skip messaging channel sidecars |

The token is written to `.arena-runtime/state/gateway-token` and reused across
restarts, so the Control UI keeps its session. To change auth, edit
`state/openclaw.json` (`gateway.auth`) and restart.

## Build

This checkout is built, not a bare source tree. Rebuild with:

```bash
pnpm install --frozen-lockfile --ignore-scripts
OPENCLAW_RUN_NODE_SKIP_DTS_BUILD=1 OPENCLAW_TSDOWN_MAX_OLD_SPACE_MB=3600 pnpm build:runtime
```

`build:runtime` emits the runtime JS bundles plus `dist/control-ui`, which is
everything the Gateway serves. Declaration (`.d.ts`) emission and the plugin
SDK export gate are skipped because this build host lacks the native tsgo
bindings; they are not part of the served artifacts.

## Connecting a model

The Gateway runs without a model provider; choose one to chat:

```bash
OPENCLAW_STATE_DIR=.arena-runtime/state node openclaw.mjs models set <provider/model>
# or export a provider key before starting the server
```

Provider keys can also live in `.arena-runtime/state/.env`.
