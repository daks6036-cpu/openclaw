import WebSocket from "ws";
import crypto from "node:crypto";
const b64url = (buf) => Buffer.from(buf).toString("base64url");
const SCOPES = ["operator.admin","operator.read","operator.write","operator.approvals","operator.questions","operator.pairing"];
const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const spki = publicKey.export({ type: "spki", format: "der" });
const rawPub = spki.subarray(spki.length - 32);
const deviceId = crypto.createHash("sha256").update(rawPub).digest("hex");
const publicKeyB64 = b64url(rawPub);
const ws = new WebSocket("ws://127.0.0.1:18789", { headers: { Origin: "https://18789-test.e2b.app", Host: "https://18789-test.e2b.app" } });
const send = (obj) => ws.send(JSON.stringify(obj));
let done = false;
const finish = (code, note) => { if (done) return; done = true; console.log(note); try { ws.close(); } catch {} setTimeout(() => process.exit(code), 300); };
let idn = 1;
const pending = new Map();
const call = (method, params, ms = 30000) => new Promise((resolve, reject) => {
  const id = `${++idn}:x`;
  pending.set(id, { resolve, reject });
  send({ type: "req", id, method, params });
  setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error("rpc timeout " + method)); } }, ms);
});
ws.on("message", (data) => {
  let msg; try { msg = JSON.parse(data.toString()); } catch { return; }
  if (msg.type === "event" && msg.event === "connect.challenge") {
    const signedAt = msg.payload.ts, nonce = msg.payload.nonce;
    const payload = ["v2", deviceId, "openclaw-control-ui", "webchat", "operator", SCOPES.join(","), String(signedAt), "", nonce].join("|");
    const signature = b64url(crypto.sign(null, Buffer.from(payload), privateKey));
    send({ type: "req", id: "1:connect", method: "connect", params: {
      minProtocol: 4, maxProtocol: 4,
      client: { id: "openclaw-control-ui", version: "2026.12.2", platform: "linux", mode: "webchat", buildId: "x" },
      role: "operator", scopes: [...SCOPES], caps: [], commands: [], permissions: {},
      auth: { password: "openclaw2026" },
      locale: "en",
      device: { id: deviceId, publicKey: publicKeyB64, signature, signedAt, nonce },
    }});
    return;
  }
  if (msg.type === "res" && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
    msg.ok ? resolve(msg.payload) : reject(new Error(JSON.stringify(msg.error)));
  }
});
ws.on("error", (e) => finish(1, "WS ERROR " + e.message));
ws.on("open", async () => {
  try {
    await new Promise((res, rej) => { const h = (d) => { let m; try { m = JSON.parse(d.toString()); } catch { return; } if (m.type === "res" && m.id === "1:connect") { ws.off("message", h); m.ok ? res() : rej(new Error(JSON.stringify(m.error))); } }; ws.on("message", h); });
    console.log("CONNECTED (password auth OK)");
    const q = await call("sessions.create", { model: "local-qwen/qwen3-0.6b", label: "final-qwen" });
    const qs = await call("chat.send", { sessionKey: q.key, message: "Reply with the single word QWEN-OK.", idempotencyKey: crypto.randomUUID() });
    console.log("QWEN runId:", qs.runId, "session:", q.key);
    await new Promise((r) => setTimeout(r, 5000));
    const l = await call("sessions.create", { model: "local-llama/tinyllama-1.1b-chat", label: "final-llama" });
    const ls = await call("chat.send", { sessionKey: l.key, message: "Reply with the single word LLAMA-OK.", idempotencyKey: crypto.randomUUID() });
    console.log("LLAMA runId:", ls.runId, "session:", l.key);
    finish(0, "BOTH SENT");
  } catch (e) { finish(1, "ERROR " + String(e).slice(0, 400)); }
});
setTimeout(() => finish(1, "TIMEOUT"), 60000);
