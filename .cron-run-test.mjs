import WebSocket from "ws";
import crypto from "node:crypto";

const b64url = (buf) => Buffer.from(buf).toString("base64url");
const SCOPES = ["operator.admin","operator.read","operator.write","operator.approvals","operator.questions","operator.pairing"];
const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const spki = publicKey.export({ type: "spki", format: "der" });
const rawPub = spki.subarray(spki.length - 32);
const deviceId = crypto.createHash("sha256").update(rawPub).digest("hex");
const publicKeyB64 = b64url(rawPub);
const JOB = "22e75362-e13f-42fb-b9fd-192779177d23";

const ws = new WebSocket("ws://127.0.0.1:18789", {
  headers: { Origin: "https://18789-test.e2b.app", Host: "https://18789-test.e2b.app" },
});
const send = (obj) => ws.send(JSON.stringify(obj));
let done = false;
const finish = (code, note) => { if (done) return; done = true; console.log(note); try { ws.close(); } catch {} setTimeout(() => process.exit(code), 200); };
let reqId = 0;
const call = (method, params) => { reqId += 1; send({ type: "req", id: `r${reqId}`, method, params }); return `r${reqId}`; };

let baseline = 0;
let polls = 0;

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
    call("cron.get", { id: JOB });
    return;
  }
  if (msg.type === "res" && msg.id === "r1") {
    if (!msg.ok) return finish(1, `CRON.GET FAILED`);
    const job = msg.payload?.job ?? msg.payload;
    baseline = job?.lastRunAtMs ?? 0;
    console.log(`baseline lastRunAtMs=${baseline} status=${job?.lastRunStatus}`);
    console.log("forcing cron.run ...");
    call("cron.run", { id: JOB, mode: "force" });
    return;
  }
  if (msg.type === "res" && msg.id === "r2") {
    if (!msg.ok) return finish(1, `CRON.RUN FAILED: ${JSON.stringify(msg.error)}`);
    console.log(`CRON.RUN accepted: ${JSON.stringify(msg.payload).slice(0, 400)}`);
    setTimeout(() => call("cron.get", { id: JOB }), 10000);
    return;
  }
  if (msg.type === "res" && msg.id.startsWith("r") && msg.id !== "r1" && msg.id !== "r2") {
    polls += 1;
    const job = msg.payload?.job ?? msg.payload;
    const cur = job?.lastRunAtMs ?? 0;
    console.log(`poll#${polls}: lastRunAtMs=${cur} status=${job?.lastRunStatus} duration=${job?.lastDurationMs} err=${job?.lastError ?? "-"}`);
    if (cur > baseline && job?.lastRunStatus) {
      return finish(job.lastRunStatus === "ok" ? 0 : 1, `RUN FINISHED: ${job.lastRunStatus}`);
    }
    if (polls >= 24) return finish(1, "RUN DID NOT FINISH IN 4 MIN");
    setTimeout(() => call("cron.get", { id: JOB }), 10000);
    return;
  }
});
ws.on("error", (e) => finish(1, `WS error: ${e.message}`));
setTimeout(() => finish(1, "TIMEOUT 300s"), 300000);
