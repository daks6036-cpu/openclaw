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
        auth: { password: "openclaw2026" },
        locale: "en",
        device: { id: deviceId, publicKey: publicKeyB64, signature, signedAt, nonce },
      },
    });
    return;
  }

  if (msg.type === "res" && msg.id === "1:connect") {
    if (!msg.ok) return finish(1, `CONNECT FAILED: ${JSON.stringify(msg.error)}`);
    console.log(
      `CONNECT OK proto=${msg.payload?.protocol} methods=${msg.payload?.features?.methods?.length} events=${msg.payload?.features?.events?.length} auth=${JSON.stringify(msg.payload?.auth)}`,
    );
    console.log("calling openclaw.setup.verify ...");
    send({ type: "req", id: "2:verify", method: "openclaw.setup.verify", params: {} });
    return;
  }

  if (msg.type === "res" && msg.id === "2:verify") {
    if (!msg.ok) return finish(1, `VERIFY RPC FAILED: ${JSON.stringify(msg.error)}`);
    const r = msg.payload;
    console.log(`VERIFY RESULT: ${JSON.stringify(r)}`);
    if (!(r && r.ok)) return finish(1, `SETUP VERIFY NOT OK: status=${r?.status} error=${r?.error}`);
    console.log("calling openclaw.chat (the path that produced the user error) ...");
    send({
      type: "req",
      id: "3:chat",
      method: "openclaw.chat",
      params: { sessionId: "probe-e2e-11", message: "Reply with the single word OK, then in one short sentence say who you are." },
    });
    return;
  }

  if (msg.type === "res" && msg.id === "3:chat") {
    if (!msg.ok) return finish(1, `CHAT RPC FAILED: ${JSON.stringify(msg.error)}`);
    const r = msg.payload;
    const s = JSON.stringify(r);
    console.log(`CHAT RESULT (len=${s.length}): ${s.slice(0, 3000)}`);
    const errText = s.includes("requires working inference") || s.includes("timed out");
    return errText ? finish(1, "CHAT STILL SHOWS INFERENCE ERROR") : finish(0, "CHAT OK — NO INFERENCE ERROR");
  }
  // ignore heartbeats/other events
});

ws.on("error", (e) => finish(1, `WS error: ${e.message}`));
ws.on("close", (code, reason) => {
  if (!done) finish(1, `WS closed early code=${code} reason=${reason?.toString()}`);
});
setTimeout(() => finish(1, "TIMEOUT (600s)"), 600000);
