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
const call = (method, params) => new Promise((resolve, reject) => {
  const id = `${++idn}:x`;
  pending.set(id, { resolve, reject });
  send({ type: "req", id, method, params });
  setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error("rpc timeout " + method)); } }, 30000);
});
ws.on("message", (data) => {
  let msg; try { msg = JSON.parse(data.toString()); } catch { return; }
  if (msg.type === "event" && msg.event === "connect.challenge") {
    const signedAt = msg.payload.ts, nonce = msg.payload.nonce;
    const payload = ["v2", deviceId, "openclaw-control-ui", "webchat", "operator", SCOPES.join(","), String(signedAt), "", nonce].join("|");
    const signature = b64url(crypto.sign(null, Buffer.from(payload), privateKey));
    send({ type: "req", id: "1:connect", method: "connect", params: {
      minProtocol: 4, maxProtocol: 4,
      client: { id: "openclaw-control-ui", version: "2026.12.2", platform: "linux", mode: "webchat", buildId: "2026.12.2-x" },
      role: "operator", scopes: [...SCOPES], caps: [], commands: [], permissions: {}, auth: { password: "openclaw2026" }, locale: "en",
      device: { id: deviceId, publicKey: publicKeyB64, signature, signedAt, nonce },
    }});
    return;
  }
  if (msg.type === "res" && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
    msg.ok ? resolve(msg.payload) : reject(new Error(JSON.stringify(msg.error)));
    return;
  }
});
ws.on("error", (e) => finish(1, "WS ERROR " + e.message));
ws.on("open", async () => {
  try {
    await new Promise((res, rej) => { const h = (d) => { let m; try { m = JSON.parse(d.toString()); } catch { return; } if (m.type === "res" && m.id === "1:connect") { ws.off("message", h); m.ok ? res() : rej(new Error(JSON.stringify(m.error))); } }; ws.on("message", h); });
    console.log("CONNECTED");
    const list = await call("sessions.list", {});
    const sessions = Array.isArray(list) ? list : (list?.sessions ?? list?.entries ?? []);
    console.log("found", sessions.length, "sessions");
    let deleted = 0, reset = 0, failed = 0;
    for (const s of sessions) {
      const key = s.key;
      if (!key) continue;
      if (s.isMain) {
        try { await call("sessions.reset", { key }); console.log("RESET ", key); reset++; }
        catch (e) { console.log("RESET FAIL", key, String(e).slice(0, 160)); failed++; }
        continue;
      }
      try { await call("sessions.delete", { key }); console.log("DELETED", key); deleted++; }
      catch (e) { console.log("DELETE FAIL", key, String(e).slice(0, 200)); failed++; }
    }
    finish(failed ? 1 : 0, `DONE deleted=${deleted} reset=${reset} failed=${failed}`);
  } catch (e) { finish(1, "ERROR " + String(e).slice(0, 400)); }
});
setTimeout(() => finish(1, "TIMEOUT"), 120000);
