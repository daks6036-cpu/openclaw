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
 const s = await call("sessions.create",{label:"google-test-"+Date.now(),model:"google/gemini-2.5-flash"},30000);
 console.log("session:", JSON.stringify(s).slice(0,140));
 const key = s.sessionKey || s.key;
 const t0 = Date.now();
 const sendId = "cloud-"+Date.now();
 // capture events: run status / errors
 const events = [];
 const evHandler = (m)=>{ if(m.type==="event"){ events.push(`${((Date.now()-t0)/1000).toFixed(1)}s ${m.event} ${JSON.stringify(m.payload||{}).slice(0,220)}`); } };
 ws.on("message",(d)=>{let m;try{m=JSON.parse(d.toString())}catch{return}evHandler(m)});
 ws.send(JSON.stringify({type:"req",id:sendId,method:"chat.send",params:{sessionKey:key,message:"Reply with the single word: ok.",idempotencyKey:sendId}}));
 pending.set(sendId,{res:(v)=>console.log("send ack:",JSON.stringify(v).slice(0,150)),rej:(e)=>console.log("send err:",String(e).slice(0,200))});
 // wait up to 60s, print events, then read session
 setTimeout(async()=>{
   console.log("--- events ---"); for(const e of events) console.log(e);
   try { const r = await call("sessions.get",{key},15000);
     const msgs = r.messages||[];
     console.log("messages:", msgs.length, msgs.map(x=>x.role+":"+(typeof x.content==="string"?x.content.slice(0,60):JSON.stringify(x.content).slice(0,90))).join(" || "));
   } catch(e){ console.log("get fail", String(e).slice(0,150)); }
   ws.close(); process.exit(0);
 }, 65000);
}catch(e){console.log("ERR",String(e).slice(0,300));process.exit(1)}});
setTimeout(()=>process.exit(1),90000);
