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
const call=(method,params,ms=40000)=>new Promise((res,rej)=>{const id=`${++idn}:x`;pending.set(id,{res,rej});send({type:"req",id,method,params});setTimeout(()=>{if(pending.has(id)){pending.delete(id);rej(new Error("timeout "+method))}},ms)});
ws.on("message",(d)=>{let m;try{m=JSON.parse(d.toString())}catch{return}
 if(m.type==="event"&&m.event==="connect.challenge"){const p=m.payload,ts=p.ts,nonce=p.nonce;
  const payload=["v2",deviceId,"openclaw-control-ui","webchat","operator",SCOPES.join(","),String(ts),"",nonce].join("|");
  send({type:"req",id:"1:connect",method:"connect",params:{minProtocol:4,maxProtocol:4,client:{id:"openclaw-control-ui",version:"2026.12.2",platform:"linux",mode:"webchat",buildId:"x"},role:"operator",scopes:[...SCOPES],caps:[],commands:[],permissions:{},auth:{},locale:"en",device:{id:deviceId,publicKey:b64url(rawPub),signature:b64url(crypto.sign(null,Buffer.from(payload),privateKey)),signedAt:ts,nonce}}});return}
 if(m.type==="res"&&pending.has(m.id)){const{res,rej}=pending.get(m.id);pending.delete(m.id);m.ok?res(m.payload):rej(new Error(JSON.stringify(m.error)))}});
ws.on("error",(e)=>finish(1,"WS "+e.message));
ws.on("open",async()=>{try{
 await new Promise((res,rej)=>{const h=(d)=>{let m;try{m=JSON.parse(d.toString())}catch{return}if(m.type==="res"&&m.id==="1:connect"){ws.off("message",h);m.ok?res():rej(new Error(JSON.stringify(m.error)))}};ws.on("message",h)});
 console.log("CONNECTED");
 for (const key of ["agent:main:dashboard:cf1bddb9-b837-47ca-b6c4-9f2c9dd11aca","agent:main:dashboard:b38d0fc7-b7b9-4b56-a0f6-1fd7de042d67"]) {
   try { const r = await call("sessions.delete",{key},15000); console.log("deleted", key.slice(-12), JSON.stringify(r).slice(0,80)); }
   catch(e){ console.log("del fail", key.slice(-12), String(e).slice(0,100)); }
 }
 const s = await call("sessions.create",{label:"solo-verify-"+Date.now(),model:"local-qwen/qwen3-0.6b"},30000);
 console.log("session:", JSON.stringify(s).slice(0,200));
 const key = s.sessionKey || s.key;
 const sendId = "solo-"+Date.now();
 const done = new Promise((res,rej)=>{ pending.set(sendId,{res,rej}); setTimeout(()=>rej(new Error("chat wait timeout")),1000000); });
 ws.send(JSON.stringify({type:"req",id:sendId,method:"chat.send",params:{sessionKey:key,message:"Reply with the single word: ready.",idempotencyKey:sendId}}));
 console.log("SENT, waiting for completion...");
 const v = await done;
 console.log("CHAT RESULT:", JSON.stringify(v).slice(0,500));
 finish(0,"SOLO DONE");
}catch(e){finish(1,"ERR "+String(e).slice(0,300))}});
setTimeout(()=>finish(1,"TIMEOUT"),1100000);
