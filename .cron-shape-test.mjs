import WebSocket from "ws";
import crypto from "node:crypto";
const b64url = (b) => Buffer.from(b).toString("base64url");
const SCOPES = ["operator.admin","operator.read","operator.write","operator.approvals","operator.questions","operator.pairing"];
const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const spki = publicKey.export({ type: "spki", format: "der" });
const rawPub = spki.subarray(spki.length - 32);
const deviceId = crypto.createHash("sha256").update(rawPub).digest("hex");
const ws = new WebSocket("ws://127.0.0.1:18789", { headers: { Origin: "https://18789-test.e2b.app", Host: "https://18789-test.e2b.app" } });
const send = (o) => ws.send(JSON.stringify(o));
let done = false;
const finish = (c, n) => { if (done) return; done = true; console.log(n); try { ws.close(); } catch {} setTimeout(() => process.exit(c), 300); };
ws.on("message", (d) => {
  let m; try { m = JSON.parse(d.toString()); } catch { return; }
  if (m.type === "event" && m.event === "connect.challenge") {
    const p = m.payload, ts = p.ts, nonce = p.nonce;
    const payload = ["v2", deviceId, "openclaw-control-ui", "webchat", "operator", SCOPES.join(","), String(ts), "", nonce].join("|");
    send({ type: "req", id: "1:connect", method: "connect", params: {
      minProtocol: 4, maxProtocol: 4,
      client: { id: "openclaw-control-ui", version: "2026.12.2", platform: "linux", mode: "webchat", buildId: "x" },
      role: "operator", scopes: [...SCOPES], caps: [], commands: [], permissions: {},
      auth: {}, locale: "en",
      device: { id: deviceId, publicKey: b64url(rawPub), signature: b64url(crypto.sign(null, Buffer.from(payload), privateKey)), signedAt: ts, nonce },
    }});
    return;
  }
  if (m.type === "res" && m.id === "1:connect") {
    if (!m.ok) return finish(1, "CONNECT FAIL " + JSON.stringify(m.error));
    send({ type: "req", id: "2:list", method: "cron.list", params: {} });
    return;
  }
  if (m.type === "res" && m.id === "2:list") {
    if (!m.ok) return finish(1, "CRON.LIST FAIL " + JSON.stringify(m.error));
    console.log(JSON.stringify(m.payload, null, 1).slice(0, 4500));
    return finish(0, "LISTED");
  }
});
ws.on("error", (e) => finish(1, "WS " + e.message));
setTimeout(() => finish(1, "TIMEOUT"), 30000);
