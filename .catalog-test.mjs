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
let done=false; const finish=(c,n)=>{if(done)return;done=true;console.log(n);try{ws.close()}catch{}setTimeout(()=>process.exit(c),300)};
const pending=new Map(); let idn=1;
const call=(method,params,ms=240000)=>new Promise((res,rej)=>{const id=`${++idn}:x`;pending.set(id,{res,rej});send({type:"req",id,method,params});setTimeout(()=>{if(pending.has(id)){pending.delete(id);rej(new Error("timeout "+method))}},ms)});
ws.on("message",(d)=>{let m;try{m=JSON.parse(d.toString())}catch{return}
 if(m.type==="event"&&m.event==="connect.challenge"){const p=m.payload,ts=p.ts,nonce=p.nonce;
  const payload=["v2",deviceId,"openclaw-control-ui","webchat","operator",SCOPES.join(","),String(ts),"",nonce].join("|");
  send({type:"req",id:"1:connect",method:"connect",params:{minProtocol:4,maxProtocol:4,client:{id:"openclaw-control-ui",version:"2026.12.2",platform:"linux",mode:"webchat",buildId:"x"},role:"operator",scopes:[...SCOPES],caps:[],commands:[],permissions:{},auth:{},locale:"en",device:{id:deviceId,publicKey:b64url(rawPub),signature:b64url(crypto.sign(null,Buffer.from(payload),privateKey)),signedAt:ts,nonce}}});return}
 if(m.type==="res"&&pending.has(m.id)){const{res,rej}=pending.get(m.id);pending.delete(m.id);m.ok?res(m.payload):rej(new Error(JSON.stringify(m.error)))}});
ws.on("error",(e)=>finish(1,"WS "+e.message));
ws.on("open",async()=>{try{
 await new Promise((res,rej)=>{const h=(d)=>{let m;try{m=JSON.parse(d.toString())}catch{return}if(m.type==="res"&&m.id==="1:connect"){ws.off("message",h);m.ok?res():rej(new Error(JSON.stringify(m.error)))}};ws.on("message",h)});
 console.log("CONNECTED");
 const r = await call("models.list",{agentId:"main", refresh:true});
 console.log("refreshFailed:", r.refreshFailed, "| refreshFailures:", JSON.stringify(r.refreshFailures).slice(0,400));
 const outs = r.providerOutcomes || {};
 const olist = Array.isArray(outs) ? outs : Object.entries(outs).map(([k,v])=>({id:k,...(typeof v==="object"?v:{status:v})}));
 for (const o of olist) console.log("outcome:", o.id||o.provider, "|", o.status||"", o.error? "| "+String(o.error).slice(0,80):"");
 const models = r.models || [];
 console.log("models total:", Array.isArray(models)? models.length : typeof models);
 if (Array.isArray(models)) { const byp={}; for (const m of models) { const p2=m.provider||m.providerId||"?"; byp[p2]=(byp[p2]||0)+1; } console.log("by provider:", JSON.stringify(byp)); }
 finish(0,"LIST DONE");
}catch(e){finish(1,"ERR "+String(e).slice(0,400))}});
setTimeout(()=>finish(1,"TIMEOUT 250s"),250000);
