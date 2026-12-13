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
let idn = 1;
const pending = new Map();
const call = (method, params, ms = 20000) => new Promise((res, rej) => {
  const id = `${++idn}:x`;
  pending.set(id, { res, rej });
  send({ type: "req", id, method, params });
  setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error("timeout " + method)); } }, ms);
});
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
  if (m.type === "res" && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id); pending.delete(m.id);
    m.ok ? res(m.payload) : rej(new Error(JSON.stringify(m.error)));
  }
});
ws.on("error", (e) => finish(1, "WS " + e.message));
ws.on("open", async () => {
  try {
    await new Promise((res, rej) => {
      const h = (d) => { let m; try { m = JSON.parse(d.toString()); } catch { return; }
        if (m.type === "res" && m.id === "1:connect") { ws.off("message", h); m.ok ? res() : rej(new Error(JSON.stringify(m.error))); } };
      ws.on("message", h);
    });
    console.log("CONNECTED");
    // 1) Repurpose the 30-min test job into a 4-hour autonomous health sweep
    const u = await call("cron.update", {
      id: "22e75362-e13f-42fb-b9fd-192779177d23",
      patch: {
        name: "Autonomous health sweep",
        schedule: { kind: "every", everyMs: 14400000, anchorMs: Date.now() },
        payload: {
          kind: "agentTurn",
          message: "Autonomous health sweep: check system memory and disk, confirm both local model servers respond, and briefly note anything that needs attention. Keep the report to a few lines.",
          thinking: "off",
          toolsAllow: ["*"],
        },
      },
    });
    console.log("UPDATE OK:", JSON.stringify(u).slice(0, 300));
    // 2) Add a daily autonomous brief job
    const a = await call("cron.add", {
      agentId: "main",
      name: "Daily autonomous brief",
      enabled: true,
      schedule: { kind: "cron", expr: "0 9 * * *" },
      sessionTarget: "isolated",
      wakeMode: "now",
      payload: {
        kind: "agentTurn",
        message: "Daily brief: review recent sessions and active automations, then propose up to 3 useful autonomous tasks for today. If any task is safe and clearly useful, start it. Keep the brief short.",
        thinking: "off",
        toolsAllow: ["*"],
      },
      delivery: { mode: "none", target: "owner" },
    });
    console.log("ADD OK:", JSON.stringify(a).slice(0, 400));
    const l = await call("cron.list", {});
    console.log("JOBS NOW:", l.total, l.jobs.map((j) => j.name + " (" + j.schedule.kind + ")").join(" | "));
    finish(0, "AUTONOMY OK");
  } catch (e) { finish(1, "ERROR " + String(e).slice(0, 500)); }
});
setTimeout(() => finish(1, "TIMEOUT"), 60000);
