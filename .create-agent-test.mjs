import WebSocket from "ws";
import crypto from "node:crypto";

const b64url = (buf) => Buffer.from(buf).toString("base64url");
const SCOPES = [
  "operator.admin",
  "operator.read",
  "operator.write",
  "operator.approvals",
  "operator.questions",
  "operator.pairing",
];

const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const spki = publicKey.export({ type: "spki", format: "der" });
const rawPub = spki.subarray(spki.length - 32);
const deviceId = crypto.createHash("sha256").update(rawPub).digest("hex");
const publicKeyB64 = b64url(rawPub);

const ws = new WebSocket("ws://127.0.0.1:18789", {
  headers: { Origin: "https://18789-test.e2b.app", Host: "https://18789-test.e2b.app" },
});

const send = (obj) => ws.send(JSON.stringify(obj));
let done = false;
const finish = (code, note) => {
  if (done) return;
  done = true;
  console.log(note);
  try { ws.close(); } catch {}
  setTimeout(() => process.exit(code), 200);
};

ws.on("open", () => console.log("WS open, waiting for challenge..."));
ws.on("message", (data) => {
  let msg;
  try { msg = JSON.parse(data.toString()); } catch { return; }

  if (msg.type === "event" && msg.event === "connect.challenge") {
    const signedAt = msg.payload.ts;
    const nonce = msg.payload.nonce;
    const payload = ["v2", deviceId, "openclaw-control-ui", "webchat", "operator", SCOPES.join(","), String(signedAt), "", nonce].join("|");
    const signature = b64url(crypto.sign(null, Buffer.from(payload), privateKey));
    send({
      type: "req",
      id: "1:connect",
      method: "connect",
      params: {
        minProtocol: 4,
        maxProtocol: 4,
        client: {
          id: "openclaw-control-ui",
          version: "2026.12.2",
          platform: "linux",
          mode: "webchat",
          buildId: "2026.12.2-d54dc8fddbf7-2026-12-11T17-34-47.913Z",
        },
        role: "operator",
        scopes: [...SCOPES],
        caps: [],
        commands: [],
        permissions: {},
        auth: {},
        locale: "en",
        device: { id: deviceId, publicKey: publicKeyB64, signature, signedAt, nonce },
      },
    });
    return;
  }

  if (msg.type === "res" && msg.id === "1:connect") {
    if (!msg.ok) return finish(1, `CONNECT FAILED: ${JSON.stringify(msg.error)}`);
    console.log(`CONNECT OK proto=${msg.payload?.protocol}`);
    console.log("calling agents.create (same call the app UI makes, onboarding=true) ...");
    send({
      type: "req",
      id: "2:create",
      method: "agents.create",
      params: { agentId: "preview-bot", name: "Preview Bot", onboarding: true, locale: "en" },
    });
    return;
  }

  if (msg.type === "res" && msg.id === "2:create") {
    if (!msg.ok) return finish(1, `AGENTS.CREATE RPC FAILED: ${JSON.stringify(msg.error)}`);
    const r = msg.payload;
    console.log(`AGENTS.CREATE RESULT: ${JSON.stringify(r)}`);
    if (!(r && r.ok)) return finish(1, "CREATE NOT OK");
    if (r.onboarding && r.onboarding.status === "error") {
      return finish(1, `AGENT CREATED BUT ONBOARDING ERROR: ${r.onboarding.error}`);
    }
    return finish(0, `AGENT DEPLOYED — id=${r.agentId} name=${r.name} workspace=${r.workspace} onboarding=${JSON.stringify(r.onboarding ?? null)}`);
  }
});

ws.on("error", (e) => finish(1, `WS error: ${e.message}`));
ws.on("close", (code, reason) => {
  if (!done) finish(1, `WS closed early code=${code} reason=${reason?.toString()}`);
});
setTimeout(() => finish(1, "TIMEOUT (600s)"), 600000);
