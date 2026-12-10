/* Shared read-only topology renderer. No transport, persistence or credentials. */
(function(global){
"use strict";
const norm=v=>String(v??"").trim().toLowerCase();
function graph(devices){
 const nodes=new Map(devices.map(d=>[d.id,{id:d.id,label:d.name||d.id,captured:true}]));
 const edges=[],seen=new Set();
 for(const d of devices){
  for(const [i,n] of (d.neighbors||[]).entries()){
   const candidates=n.device?devices.filter(x=>norm(x.name)===norm(n.device)||norm(x.id)===norm(n.device)):[];
   const peer=candidates.length===1&&candidates[0].id!==d.id?candidates[0]:null;
   const id=peer?peer.id:"discovered:"+JSON.stringify([d.id,i]);
   if(!nodes.has(id))nodes.set(id,{id,label:n.device||"Unnamed neighbor",captured:false});
   const reverse=peer?(peer.neighbors||[]).filter(r=>r.device&&(norm(r.device)===norm(d.name)||norm(r.device)===norm(d.id))&&r.interface===n.port&&r.port===n.interface):[];
   const forward=(d.neighbors||[]).filter(r=>norm(r.device)===norm(n.device)&&r.interface===n.interface&&r.port===n.port);
   const uniqueSource=devices.filter(x=>norm(x.name)===norm(d.name)||norm(x.id)===norm(d.name)).length===1;
   const delta=peer?Math.abs(Date.parse(d.collectedAt)-Date.parse(peer.collectedAt)):NaN;
   const reciprocal=!!peer&&uniqueSource&&forward.length===1&&reverse.length===1&&d.ports.includes(n.interface)&&peer.ports.includes(n.port)&&Number.isFinite(delta)&&delta<=300000;
   const key=JSON.stringify([[d.id,n.interface],[id,n.port]].map(x=>JSON.stringify(x)).sort());
   if(reciprocal&&seen.has(key))continue;
   if(reciprocal)seen.add(key);
   edges.push({from:d.id,to:id,local:n.interface,remote:n.port,reciprocal,state:reciprocal?"Reciprocal LLDP":candidates.length>1?"Ambiguous identity":"One-sided discovery",capture:d.collectedAt,peerCapture:peer?.collectedAt});
  }
 }
 return {nodes:[...nodes.values()],edges};
}
function render(root,devices,openDevice){
 const model=graph(devices),el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
 const info=el("p","Physical LLDP topology · captured devices and discovered endpoints. Links do not establish forwarding, LACP or service impact.","muted");
 const detail=el("div","Select a node or link to inspect evidence.","finding");
 const tools=el("div",undefined,"topology-tools"),filter=el("select"),zoom=el("input");zoom.type="range";zoom.min="70";zoom.max="160";zoom.value="100";zoom.setAttribute("aria-label","Topology zoom");
 for(const [v,t] of [["all","All relationships"],["captured","Collected devices only"],["reciprocal","Reciprocal only"]]){const o=el("option",t);o.value=v;filter.append(o)}
 filter.setAttribute("aria-label","Topology relationship filter");tools.append(filter,el("span","Zoom"),zoom);
 const viewport=el("div",undefined,"topology-viewport"),ns="http://www.w3.org/2000/svg";
 const svg=document.createElementNS(ns,"svg");svg.setAttribute("role","img");svg.setAttribute("aria-label","Network topology graph");viewport.append(svg);
 const table=el("div",undefined,"topology-link-list");
 function draw(){
  const edges=model.edges.filter(e=>filter.value==="all"||filter.value==="reciprocal"&&e.reciprocal||filter.value==="captured"&&model.nodes.find(n=>n.id===e.to)?.captured);
  const visible=new Set(edges.flatMap(e=>[e.from,e.to]));const nodes=model.nodes.filter(n=>n.captured||visible.has(n.id)).slice(0,100);const ids=new Set(nodes.map(n=>n.id));
  const captured=nodes.filter(n=>n.captured),discovered=nodes.filter(n=>!n.captured),positions=new Map();
  const cols=4,w=880,h=Math.max(200,100+Math.ceil(captured.length/cols)*90+Math.ceil(discovered.length/cols)*85);
  captured.forEach((n,i)=>positions.set(n.id,[110+(i%cols)*220,45+Math.floor(i/cols)*90]));
  discovered.forEach((n,i)=>positions.set(n.id,[110+(i%cols)*220,105+Math.ceil(captured.length/cols)*90+Math.floor(i/cols)*85]));
  svg.setAttribute("viewBox","0 0 "+w+" "+h);svg.setAttribute("width",String(w*Number(zoom.value)/100));svg.setAttribute("height",String(h*Number(zoom.value)/100));svg.replaceChildren();
  function shape(tag,attrs,text){const x=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);if(text!==undefined)x.textContent=text;svg.append(x);return x}
  function inspect(e){detail.replaceChildren(el("strong",e.from+" · "+(e.local||"?")+" → "+(model.nodes.find(n=>n.id===e.to)?.label||e.to)+" · "+(e.remote||"?")),el("p",e.state),el("p","Capture: "+(e.capture||"Unknown")+" · Peer: "+(e.peerCapture||"Unknown"),"muted"));detail.classList.add("topology-selected")}
  const pairCounts=new Map();
  for(const e of edges.filter(e=>ids.has(e.from)&&ids.has(e.to))){const a=positions.get(e.from),b=positions.get(e.to),key=[e.from,e.to].sort().join("|"),n=pairCounts.get(key)||0;pairCounts.set(key,n+1);const offset=n%2===0?12+n*5:-12-n*5;const path=shape("path",{d:"M"+a[0]+" "+a[1]+" Q"+((a[0]+b[0])/2+offset)+" "+((a[1]+b[1])/2+offset)+" "+b[0]+" "+b[1],class:"topology-edge "+(e.reciprocal?"reciprocal":"unresolved"),fill:"none"});path.addEventListener("click",()=>inspect(e))}
  for(const n of nodes){const [x,y]=positions.get(n.id);const box=shape("rect",{x:x-90,y:y-21,width:180,height:42,rx:6,class:"topology-node "+(n.captured?"captured":"discovered")});const label=shape("text",{x,y:y+4,"text-anchor":"middle",class:"topology-label"},n.label.length>24?n.label.slice(0,23)+"…":n.label);for(const t of [box,label])t.addEventListener("click",()=>{detail.replaceChildren(el("strong",n.label),el("p",n.captured?"Collected NE":"Discovered endpoint; not independently collected"));if(n.captured){const b=el("button","Open device");b.type="button";b.addEventListener("click",()=>openDevice(n.id));detail.append(b)}detail.classList.add("topology-selected")})}
  table.replaceChildren(...edges.slice(0,200).map(e=>{const b=el("button",e.from+" "+(e.local||"?")+" ↔ "+(model.nodes.find(n=>n.id===e.to)?.label||e.to)+" "+(e.remote||"?")+" · "+e.state);b.type="button";b.addEventListener("click",()=>inspect(e));return b}));
  if(model.nodes.length>100||edges.length>200)table.append(el("p","Display bounded to 100 nodes and 200 relationship controls; use filters.","muted"));
 }
 filter.addEventListener("change",draw);zoom.addEventListener("input",draw);root.replaceChildren(info,tools,viewport,detail,table);draw();
}
global.NetAssureTopology={graph,render};
})(globalThis);
