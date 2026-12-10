import {decryptEnvelope} from "./enterprise-crypto.mjs";
import {validateProjection} from "./enterprise-projection.mjs";

const root=document.getElementById("enterprise-workspace");
const MAX_FILE=6*1024*1024, IDLE=15*60*1000, HARD=60*60*1000;
let generation=0, data=null, opened=0,last=0,busy=false;
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const button=(text,fn)=>{const b=node("button",text);b.type="button";b.addEventListener("click",fn);return b};
const file=node("input");file.type="file";file.accept=".json,application/json";file.setAttribute("aria-label","Encrypted Enterprise test file");
const pass=node("input");pass.type="password";pass.autocomplete="off";pass.maxLength=256;pass.setAttribute("aria-label","Offline encryption passphrase");
const status=node("p","Locked · fictional encrypted test files only","muted");status.setAttribute("role","status");
const content=node("div"),drop=node("div",undefined,"enterprise-drop");
const fileLabel=node("label","Encrypted JSON file"),passLabel=node("label","Offline encryption passphrase");fileLabel.append(file);passLabel.append(pass);
const unlock=button("Decrypt and view test file",()=>void load(file.files?.[0]));
function lock(reason="Locked"){
 globalThis.NetAssureEnterpriseMain?.clear();
 generation++;data=null;opened=last=0;busy=false;file.value="";pass.value="";content.replaceChildren();status.textContent=reason;unlock.disabled=false;
}
function expired(){const now=Date.now();return !!data&&(now-last>=IDLE||now-opened>=HARD||now<last)}
function check(){if(expired())lock("Session expired · data cleared")}
function touch(e){if(!e.isTrusted)return;check();if(data)last=Date.now()}
for(const event of ["pointerdown","keydown","touchstart"])document.addEventListener(event,touch);
window.addEventListener("netassure-enterprise-lock",()=>lock());
setInterval(check,1000);window.addEventListener("focus",check);document.addEventListener("visibilitychange",check);
window.addEventListener("pagehide",()=>lock());window.addEventListener("pageshow",e=>{if(e.persisted)lock("Session locked after browser restoration")});
function table(headers,rows){
 const t=node("table",undefined,"alarm-table"),head=node("thead"),tr=node("tr");for(const h of headers)tr.append(node("th",h));head.append(tr);t.append(head);
 const body=node("tbody");for(const cells of rows){const row=node("tr");for(const v of cells){const td=node("td");if(v instanceof Node)td.append(v);else {td.textContent=String(v??"Unknown");const state=String(v??"unknown").toLowerCase();if(["up","normal","down","critical","major","warning","unknown"].includes(state))td.classList.add("enterprise-state-"+state)}row.append(td)}body.append(row)}t.append(body);const wrap=node("div",undefined,"ci-table-scroll");wrap.append(t);return wrap;
}
function render(){
 check();if(!data)return;
 const select=node("select"),view=node("div"),topology=node("div"),alarms=node("div");
 for(const d of data.devices){const o=node("option",d.name||d.id);o.value=d.id;select.append(o)}
 select.setAttribute("aria-label","Enterprise network element");
 const rank=s=>({CRITICAL:0,MAJOR:1,MINOR:2,WARNING:3})[s]??4;
 function device(){
  if(!data||expired()){check();return}
  const d=data.devices.find(x=>x.id===select.value);if(!d)return;
  view.replaceChildren(node("h3",d.name+" · "+d.model),node("p","Capture: "+d.collectedAt+" · Verdict: "+(d.verdict||"Unknown")),table(["CPU %","Memory %","Storage %","Alarm coverage"],[[d.cpu,d.memory,d.storage,d.alarmsComplete?"Complete":"Incomplete"]]),node("h3","Interfaces"),table(["Port","Physical","Protocol","Health","Capacity Mbps","RX Mbps","TX Mbps","CRC"],d.ports.map(p=>[p.name,p.physical,p.protocol,p.health,p.capacityMbps,p.rxMbps,p.txMbps,p.crc])));
 }
 select.addEventListener("change",device);
 const all=data.devices.flatMap(d=>d.alarms.map(a=>({...a,id:d.id}))).sort((a,b)=>rank(a.severity)-rank(b.severity));
 alarms.append(node("h3","Consolidated alarms · all NEs"),node("p",data.devices.filter(d=>!d.alarmsComplete).length+" devices with incomplete alarm evidence","muted"),table(["NE","Severity","Interfaces","Alarm"],all.map(a=>[button(a.id,()=>{if(!data)return;select.value=a.id;device()}),a.severity,a.interfaces.join(", "),a.message])));
 content.replaceChildren(node("h3","Fictional Enterprise test projection"),select,view,node("h3","Network topology"),topology,alarms);
 globalThis.NetAssureTopology?.render(topology,data.devices.map(d=>({id:d.id,name:d.name,collectedAt:d.collectedAt,ports:d.ports.map(p=>p.name),neighbors:d.neighbors})),id=>{if(data){select.value=id;device()}});
 device();
}
async function load(selected){
 if(busy)return;
 let secret=pass.value;lock();if(!selected||selected.size>MAX_FILE||!secret){status.textContent="Choose a bounded encrypted JSON file and enter the passphrase";return}
 const epoch=generation;busy=true;unlock.disabled=true;status.textContent="Decrypting test envelope…";
 let bytes;
 try{
  const envelope=JSON.parse(await selected.text());if(epoch!==generation)return;
  bytes=await decryptEnvelope(envelope,secret);if(epoch!==generation)return;
  const candidate=validateProjection(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)));
  if(candidate.classification!=="FICTIONAL_ENTERPRISE_TEST")throw Error("Operational imports are not enabled");
  data=candidate;opened=last=Date.now();globalThis.NetAssureEnterpriseMain.show(candidate);content.replaceChildren(node("p","Imported evidence is displayed in the main dashboard."),button("Open dashboard",()=>document.getElementById("overview").scrollIntoView()));status.textContent="Fictional test unlocked · 15 min idle / 60 min maximum";
 }catch{if(epoch===generation)lock("Import rejected · invalid envelope, passphrase, schema or operational classification")}
 finally{secret="";bytes?.fill(0);if(epoch===generation){busy=false;unlock.disabled=false}}
}
drop.append(node("p","Select encrypted fictional test JSON or drop it here."),fileLabel,passLabel,unlock);
drop.addEventListener("dragover",e=>{e.preventDefault()});drop.addEventListener("drop",e=>{e.preventDefault();if(e.dataTransfer.files.length===1)void load(e.dataTransfer.files[0])});
root.append(node("p","Test workspace only. Do not import operational data. This static page has no server-side access-key verifier.","muted"),drop,button("Lock and clear",()=>lock()),status,content);
