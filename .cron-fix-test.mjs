import WebSocket from "ws";
import crypto from "node:crypto";

const b64url = (buf) => Buffer.from(buf).toString("base64url");
const SCOPES = ["operator.admin","operator.read","operator.write","operator.approvals","operator.questions","operator.pairing"];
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
const finish = (code, note) => { if (done) return; done = true; console.log(note); try { ws.close(); } catch {} setTimeout(() => process.exit(code), 200); };
let reqId = 0;
const call = (method, params) => { reqId += 1; send({ type: "req", id: `r${reqId}`, method, params }); return `r${reqId}`; };

ws.on("message", (data) => {
  let msg; try { msg = JSON.parse(data.toString()); } catch { return; }
  if (msg.type === "event" && msg.event === "connect.challenge") {
    const signedAt = msg.payload.ts, nonce = msg.payload.nonce;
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
    if (!msg.ok) return finish(1, `CONNECT FAILED ${JSON.stringify(msg.error)}`);
    console.log("CONNECT OK — patching delivery to announce/owner ...");
    call("cron.update", {
      id: "22e75362-e13f-42fb-b9fd-192779177d23",
      patch: { delivery: { mode: "announce", target: "owner" } },
    });
    return;
  }
  if (msg.type === "res" && msg.id === "r1") {
    if (!msg.ok) return finish(1, `CRON.UPDATE FAILED: ${JSON.stringify(msg.error)}`);
    console.log(`CRON.UPDATE OK: ${JSON.stringify(msg.payload).slice(0, 1200)}`);
    // verify the patch landed
    call("cron.get", { id: "22e75362-e13f-42fb-b9fd-192779177d23" });
    return;
  }
  if (msg.type === "res" && msg.id === "r2") {
    if (!msg.ok) return finish(1, `CRON.GET FAILED: ${JSON.stringify(msg.error)}`);
    const job = msg.payload?.job ?? msg.payload;
    console.log(`DELIVERY NOW: ${JSON.stringify(job?.delivery)}`);
    const ok = job?.delivery?.mode === "announce";
    return ok ? finish(0, "DELIVERY FIXED — mode=announce") : finish(1, "DELIVERY NOT UPDATED");
  }
});
ws.on("error", (e) => finish(1, `WS error: ${e.message}`));
setTimeout(() => finish(1, "TIMEOUT 60s"), 60000);
