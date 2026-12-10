import {decryptEnvelope} from "./enterprise-crypto.mjs";
import {validateProjection} from "./enterprise-projection.mjs";

const root=document.getElementById("enterprise-workspace");
const MAX_FILE=6*1024*1024, IDLE=15*60*1000, HARD=60*60*1000;
let generation=0, data=null, opened=0,last=0,busy=false;
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const button=(text,fn)=>{const b=node("button",text);b.type="button";b.addEventListener("click",fn);return b};
const file=node("input");file.type="file";file.accept=".json,application/json";file.setAttribute("aria-label","Encrypted Enterprise file");
const pass=node("input");pass.type="password";pass.autocomplete="off";pass.maxLength=256;pass.setAttribute("aria-label","Offline encryption passphrase");
const status=node("p","Locked · encrypted JSON and offline key required","muted");status.setAttribute("role","status");
const content=node("div"),drop=node("div",undefined,"enterprise-drop");
const fileLabel=node("label","Encrypted JSON file"),passLabel=node("label","Offline encryption passphrase");fileLabel.append(file);passLabel.append(pass);
const unlock=button("Decrypt and unlock Enterprise",()=>void load(file.files?.[0]));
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
async function load(selected){
 if(busy)return;
 let secret=pass.value;lock();if(!selected||selected.size>MAX_FILE||!secret){status.textContent="Choose a bounded encrypted JSON file and enter the passphrase";return}
 const epoch=generation;busy=true;unlock.disabled=true;status.textContent="Decrypting encrypted envelope…";
 let bytes;
 try{
  const envelope=JSON.parse(await selected.text());if(epoch!==generation)return;
  bytes=await decryptEnvelope(envelope,secret);if(epoch!==generation)return;
  const candidate=validateProjection(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)));
  if(candidate.classification==="ENTERPRISE_OPERATIONAL_PROJECTION"&&!approval.checked)throw Error("Organizational approval required");
  data=candidate;opened=last=Date.now();globalThis.NetAssureEnterpriseMain.show(candidate);content.replaceChildren(node("p","Imported evidence is displayed in the main dashboard."),button("Open dashboard",()=>document.getElementById("overview").scrollIntoView()));status.textContent=(candidate.classification==="FICTIONAL_ENTERPRISE_TEST"?"Fictional test":"Enterprise projection")+" unlocked · 15 min idle / 60 min maximum";
 }catch{if(epoch===generation)lock("Import rejected · invalid envelope, passphrase, schema or missing approval")}
 finally{secret="";bytes?.fill(0);if(epoch===generation){busy=false;unlock.disabled=false}}
}
const approval=node("input");approval.type="checkbox";const approvalLabel=node("label","I have organizational approval to decrypt operational data on this public origin.");approvalLabel.prepend(approval);
drop.append(node("p","Select encrypted Enterprise JSON or drop it here."),fileLabel,passLabel,approvalLabel,unlock);
drop.addEventListener("dragover",e=>{e.preventDefault()});drop.addEventListener("drop",e=>{e.preventDefault();if(e.dataTransfer.files.length===1)void load(e.dataTransfer.files[0])});
root.append(node("p","Offline key unlock only. Anyone holding the file and key can decrypt it. Use fictional files unless your organization approves this public origin. No centralized identity verification or revocation.","muted"),drop,button("Lock and clear",()=>lock()),status,content);
