import WebSocket from "ws";
const ws = new WebSocket("ws://127.0.0.1:18790");
ws.on("open", () => ws.send(JSON.stringify({ kind: "request", id: "ml", method: "models.list", params: {}, auth: "none" })));
ws.on("message", d => { const r = JSON.parse(d); if (r.id === "ml") { const res = r.result || r.error; console.log("keys:", Object.keys(res)); const provs = res.providers || res.entries || []; if (Array.isArray(provs)) { console.log("providers:", provs.length); for (const p of provs.slice(0,25)) console.log(" -", p.id || p.provider, p.status || "", (p.models||[]).length); } else console.log(JSON.stringify(res).slice(0,600)); process.exit(0); } });
setTimeout(() => { console.log("PLAIN TIMEOUT"); process.exit(1); }, 20000);
