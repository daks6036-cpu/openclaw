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
const finish = (code, note) => { if (done) return; done = true; console.log(note); try { ws.close(); } catch {} setTimeout(() => process.exit(code), 200); };
ws.on("message", (data) => {
  let msg; try { msg = JSON.parse(data.toString()); } catch { return; }
  if (msg.type === "event" && msg.event === "connect.challenge") {
    const signedAt = msg.payload.ts;
    const nonce = msg.payload.nonce;
    const payload = ["v2", deviceId, "openclaw-control-ui", "webchat", "operator", SCOPES.join(","), String(signedAt), "", nonce].join("|");
    const signature = b64url(crypto.sign(null, Buffer.from(payload), privateKey));
    send({ type: "req", id: "1:connect", method: "connect", params: {
      minProtocol: 4, maxProtocol: 4,
      client: { id: "openclaw-control-ui", version: "2026.12.2", platform: "linux", mode: "webchat", buildId: "2026.12.2-d54dc8fddbf7-2026-12-11T17-34-47.913Z" },
      role: "operator", scopes: [...SCOPES], caps: [], commands: [], permissions: {}, auth: {}, locale: "en",
      device: { id: deviceId, publicKey: publicKeyB64, signature, signedAt, nonce },
    }});
    return;
  }
  if (msg.type === "res" && msg.id === "1:connect") {
    if (!msg.ok) return finish(1, "CONNECT FAILED " + JSON.stringify(msg.error));
    const methods = msg.payload?.features?.methods ?? [];
    const modelMethods = methods.filter((m) => /model/i.test(typeof m === "string" ? m : m.method ?? ""));
    console.log("CONNECT OK; model-ish methods:", JSON.stringify(modelMethods).slice(0, 600));
    const listMethod = modelMethods.map((m) => (typeof m === "string" ? m : m.method)).find((m) => /list|catalog|available/i.test(m));
    if (!listMethod) return finish(1, "NO list method found");
    console.log("calling", listMethod);
    send({ type: "req", id: "2:list", method: listMethod, params: {} });
    return;
  }
  if (msg.type === "res" && msg.id === "2:list") {
    if (!msg.ok) return finish(1, "LIST FAILED " + JSON.stringify(msg.error));
    const s = JSON.stringify(msg.payload);
    for (const id of ["qwen3-0.6b", "tinyllama-1.1b-chat", "deepseek-chat", "llama-3.3-70b-versatile", "meta-llama/Llama-3.3-70B-Instruct-Turbo", "qwen/qwen-2.5-72b-instruct", "grok-3-mini", "llama3.2", "gpt-4o-mini", "claude-3-5-sonnet-latest", "gemini-2.5-flash"]) console.log(id, s.includes(id) ? "PRESENT" : "MISSING");
    return finish(0, "DONE");
  }
});
ws.on("error", (e) => finish(1, "WS ERROR " + e.message));
setTimeout(() => finish(1, "TIMEOUT"), 30000);
