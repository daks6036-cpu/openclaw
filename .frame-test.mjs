import WebSocket from "ws";
function tryFrame(label, frame, delayMs = 0) {
  return new Promise((resolve) => {
    const ws = new WebSocket("ws://127.0.0.1:18790");
    const t = setTimeout(() => { ws.terminate(); resolve(label + " => NO_REPLY/timeout"); }, 8000);
    ws.on("open", () => setTimeout(() => ws.send(JSON.stringify(frame)), delayMs));
    ws.on("message", d => { clearTimeout(t); const r = JSON.parse(d); resolve(label + " => " + JSON.stringify(r).slice(0, 220)); ws.close(); });
    ws.on("close", (c, r) => { clearTimeout(t); resolve(label + " => CLOSE " + c + " " + r.toString().slice(0, 80)); });
    ws.on("error", e => { clearTimeout(t); resolve(label + " => ERR " + e.message); });
  });
}
const results = [];
results.push(await tryFrame("probe", { kind: "request", id: "p1", method: "models.probe", params: { provider: "local-qwen", agentId: "main" }, auth: "none" }));
results.push(await tryFrame("list-noagent", { kind: "request", id: "l1", method: "models.list", params: {}, auth: "none" }));
results.push(await tryFrame("list-agent", { kind: "request", id: "l2", method: "models.list", params: { agentId: "main" }, auth: "none" }));
results.push(await tryFrame("list-delayed", { kind: "request", id: "l3", method: "models.list", params: { agentId: "main" }, auth: "none" }, 150));
results.push(await tryFrame("list-noauth", { kind: "request", id: "l4", method: "models.list", params: { agentId: "main" } }));
for (const r of results) console.log(r);
