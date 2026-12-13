import WebSocket from "ws";
import crypto from "node:crypto";
const b64url = (buf) => Buffer.from(buf).toString("base64url");
const SCOPES = ["operator.admin","operator.read","operator.write","operator.approvals","operator.questions","operator.pairing"];
const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const spki = publicKey.export({ type: "spki", format: "der" });
const rawPub = spki.subarray(spki.length - 32);
const deviceId = crypto.createHash("sha256").update(rawPub).digest("hex");
const publicKeyB64 = b64url(rawPub);
const ws = new WebSocket("ws://127.0.0.1:18789", { headers: { Origin: "https://18789-test.e2b.app", Host: "https://18789-test.e2b.app" } });
const send = (o) => ws.send(JSON.stringify(o));
let done=false; const finish=(c,n)=>{if(done)return;done=true;console.log(n);try{ws.close()}catch{};setTimeout(()=>process.exit(c),200)};
ws.on("message",(data)=>{let msg;try{msg=JSON.parse(data.toString())}catch{return}
 if(msg.type==="event"&&msg.event==="connect.challenge"){const signedAt=msg.payload.ts,nonce=msg.payload.nonce;
  const payload=["v2",deviceId,"openclaw-control-ui","webchat","operator",SCOPES.join(","),String(signedAt),"",nonce].join("|");
  const signature=b64url(crypto.sign(null,Buffer.from(payload),privateKey));
  send({type:"req",id:"1:connect",method:"connect",params:{minProtocol:4,maxProtocol:4,client:{id:"openclaw-control-ui",version:"2026.12.2",platform:"linux",mode:"webchat",buildId:"2026.12.2-d54dc8fddbf7-2026-12-11T17-34-47.913Z"},role:"operator",scopes:[...SCOPES],caps:[],commands:[],permissions:{},auth:{},locale:"en",device:{id:deviceId,publicKey:publicKeyB64,signature,signedAt,nonce}}});return}
 if(msg.type==="res"&&msg.id==="1:connect"){if(!msg.ok)return finish(1,JSON.stringify(msg.error));send({type:"req",id:"2:list",method:"sessions.list",params:{limit:50}});return}
 if(msg.type==="res"&&msg.id==="2:list"){if(!msg.ok)return finish(1,`sessions.list FAILED ${JSON.stringify(msg.error)}`);
  const rows=msg.payload?.sessions??msg.payload?.rows??msg.payload;
  console.log(JSON.stringify(rows,null,1).slice(0,4000));return finish(0,"LISTED")}
});
ws.on("error",(e)=>finish(1,e.message));setTimeout(()=>finish(1,"TIMEOUT"),30000);
