import WebSocket from "ws";
import crypto from "node:crypto";
const b64url=(b)=>Buffer.from(b).toString("base64url");
const SCOPES=["operator.admin","operator.read","operator.write"];
const {publicKey,privateKey}=crypto.generateKeyPairSync("ed25519");
const spki=publicKey.export({type:"spki",format:"der"}); const rawPub=spki.subarray(spki.length-32);
const deviceId=crypto.createHash("sha256").update(rawPub).digest("hex");
const ws=new WebSocket("ws://127.0.0.1:18789",{headers:{Origin:"https://18789-test.e2b.app",Host:"https://18789-test.e2b.app"}});
const send=(o)=>ws.send(JSON.stringify(o));
const pending=new Map(); let idn=1;
const call=(m,p,ms=60000)=>new Promise((res,rej)=>{const id=`${++idn}:x`;pending.set(id,{res,rej});send({type:"req",id,method:m,params:p});setTimeout(()=>{if(pending.has(id)){pending.delete(id);rej(new Error("timeout "+m))}},ms)});
ws.on("message",(d)=>{let m;try{m=JSON.parse(d.toString())}catch{return}
 if(m.type==="event"&&m.event==="connect.challenge"){const p=m.payload,ts=p.ts,nonce=p.nonce;
  const payload=["v2",deviceId,"openclaw-control-ui","webchat","operator",SCOPES.join(","),String(ts),"",nonce].join("|");
  send({type:"req",id:"1:connect",method:"connect",params:{minProtocol:4,maxProtocol:4,client:{id:"openclaw-control-ui",version:"2026.12.2",platform:"linux",mode:"webchat",buildId:"x"},role:"operator",scopes:[...SCOPES],caps:[],commands:[],permissions:{},auth:{},locale:"en",device:{id:deviceId,publicKey:b64url(rawPub),signature:b64url(crypto.sign(null,Buffer.from(payload),privateKey)),signedAt:ts,nonce}}});return}
 if(m.type==="res"&&pending.has(m.id)){const{res,rej}=pending.get(m.id);pending.delete(m.id);m.ok?res(m.payload):rej(new Error(JSON.stringify(m.error)))}});
ws.on("open",async()=>{try{
 await new Promise((res,rej)=>{const h=(d)=>{let m;try{m=JSON.parse(d.toString())}catch{return}if(m.type==="res"&&m.id==="1:connect"){ws.off("message",h);m.ok?res():rej(new Error(JSON.stringify(m.error)))}};ws.on("message",h)});
 console.log("CONNECTED");
 // purge all dashboard test sessions
 const list = await call("sessions.list",{limit:100});
 const keys = (list.sessions||list.items||[]).map(s=>s.key||s.sessionKey).filter(k=>k&&k.includes("dashboard"));
 for (const k of keys){ try{ await call("sessions.delete",{key:k},15000); console.log("purged",k.slice(-12)); }catch(e){ console.log("purge fail",k.slice(-12)); } }
 console.log("purged total:", keys.length);
 // cron check
 const cron = await call("cron.list",{});
 const jobs = cron.jobs||cron.items||[];
 console.log("cron jobs:", jobs.length, jobs.map(j=>`${j.name}(${j.enabled?"on":"off"})`).join(" | "));
 // probes
 for (const provider of ["local-llama","local-qwen"]) {
   try { const r = await call("models.probe",{provider,agentId:"main"},30000); console.log("probe",provider,"→",r.status, r.latencyMs+"ms"); }
   catch(e){ console.log("probe",provider,"FAIL",String(e).slice(0,120)); }
 }
 finish(0,"VERIFY DONE");
}catch(e){console.log("ERR",String(e).slice(0,300));process.exit(1)}});
function finish(c,n){console.log(n);try{ws.close()}catch{}setTimeout(()=>process.exit(c),300)}
setTimeout(()=>finish(1,"TIMEOUT"),180000);
