import WebSocket from "ws";
import crypto from "node:crypto";
const b64url = (buf) => Buffer.from(buf).toString("base64url");
const SCOPES = ["operator.admin","operator.read","operator.write","operator.approvals","operator.questions","operator.pairing"];
const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const spki = publicKey.export({ type: "spki", format: "der" });
const rawPub = spki.subarray(spki.length - 32);
const deviceId = crypto.createHash("sha256").update(rawPub).digest("hex");
const publicKeyB64 = b64url(rawPub);
function tryConnect(password) {
  return new Promise((resolve) => {
    const ws = new WebSocket("ws://127.0.0.1:18789", { headers: { Origin: "https://18789-test.e2b.app", Host: "https://18789-test.e2b.app" } });
    const t = setTimeout(() => { try { ws.close(); } catch {} resolve("TIMEOUT"); }, 15000);
    ws.on("message", (data) => {
      let msg; try { msg = JSON.parse(data.toString()); } catch { return; }
      if (msg.type === "event" && msg.event === "connect.challenge") {
        const signedAt = msg.payload.ts, nonce = msg.payload.nonce;
        const payload = ["v2", deviceId, "openclaw-control-ui", "webchat", "operator", SCOPES.join(","), String(signedAt), "", nonce].join("|");
        const signature = b64url(crypto.sign(null, Buffer.from(payload), privateKey));
        ws.send(JSON.stringify({ type: "req", id: "1:connect", method: "connect", params: {
          minProtocol: 4, maxProtocol: 4,
          client: { id: "openclaw-control-ui", version: "2026.12.2", platform: "linux", mode: "webchat", buildId: "x" },
          role: "operator", scopes: [...SCOPES], caps: [], commands: [], permissions: {},
          auth: password ? { password } : {},
          locale: "en",
          device: { id: deviceId, publicKey: publicKeyB64, signature, signedAt, nonce },
        }}));
        return;
      }
      if (msg.type === "res" && msg.id === "1:connect") {
        clearTimeout(t);
        try { ws.close(); } catch {}
        resolve(msg.ok ? "OK" : `REJECTED: ${JSON.stringify(msg.error).slice(0, 200)}`);
      }
    });
    ws.on("error", (e) => { clearTimeout(t); resolve("WSERROR " + e.message); });
    ws.on("close", () => { clearTimeout(t); resolve("CLOSED"); });
  });
}
console.log("no password :", await tryConnect(null));
console.log("wrong pass  :", await tryConnect("wrongpass"));
console.log("right pass  :", await tryConnect("openclaw2026"));
process.exit(0);
