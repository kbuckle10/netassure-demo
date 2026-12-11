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
   // Consolidate repeated chassis IDs, never merge ambiguous names alone.
   const completeChassis=r=>r.truncated===true||/[>…]|\.\.\./.test(norm(r.chassis))?"":norm(r.chassis);
   const chassis=completeChassis(n);
   const compatible=chassis&&(d.neighbors||[]).filter(r=>completeChassis(r)===chassis);
   const names=compatible?new Set(compatible.map(r=>norm(r.device)).filter(Boolean)):new Set();
   const identity=chassis&&names.size<=1?["chassis",chassis]:["observation",i];
   const id=peer?peer.id:"discovered:"+JSON.stringify([d.id,...identity]);
   if(!nodes.has(id))nodes.set(id,{id,label:n.device||"Unnamed neighbor",captured:false});else if(!peer&&nodes.get(id).label==="Unnamed neighbor"&&n.device)nodes.get(id).label=n.device;
   const reverse=peer?(peer.neighbors||[]).filter(r=>r.device&&(norm(r.device)===norm(d.name)||norm(r.device)===norm(d.id))&&r.interface===n.port&&r.port===n.interface):[];
   const forward=(d.neighbors||[]).filter(r=>norm(r.device)===norm(n.device)&&r.interface===n.interface&&r.port===n.port);
   const uniqueSource=devices.filter(x=>norm(x.name)===norm(d.name)||norm(x.id)===norm(d.name)).length===1;
   const delta=peer?Math.abs(Date.parse(d.collectedAt)-Date.parse(peer.collectedAt)):NaN;
   const reciprocal=!!peer&&uniqueSource&&forward.length===1&&reverse.length===1&&d.ports.includes(n.interface)&&peer.ports.includes(n.port)&&Number.isFinite(delta)&&delta<=300000;
   const key=JSON.stringify([[d.id,n.interface],[id,n.port]].map(x=>JSON.stringify(x)).sort());
   if(reciprocal&&seen.has(key))continue;
   if(reciprocal)seen.add(key);
   const localGroups=(d.aggregates||[]).filter(g=>(g.members||[]).some(m=>norm(m.port)===norm(n.interface)));
   const aggregate=localGroups.length===1?localGroups[0]:null;
   const member=aggregate?.members.find(m=>norm(m.port)===norm(n.interface));
   const aggregateEvidence=aggregate?{name:aggregate.name,selection:member.selection||"Unknown",selectedKnownMbps:aggregate.selectedKnownMbps??null,selectedCapacityComplete:aggregate.selectedCapacityComplete===true}:null;
   edges.push({protocol:"LLDP",aggregateEvidence,from:d.id,to:id,local:n.interface,remote:n.port,reciprocal,state:reciprocal?"Reciprocal LLDP":candidates.length>1?"Ambiguous identity":"One-sided discovery",capture:d.collectedAt,peerCapture:peer?.collectedAt});
  }
 }
 for(const d of devices){
  let seq=0;
  function logical(protocol,label,local,state,detail){
   const id="logical:"+JSON.stringify([d.id,protocol,seq++]);
   nodes.set(id,{id,label,captured:false,logical:true,protocol});
   edges.push({protocol,from:d.id,to:id,local,remote:detail,reciprocal:false,state,capture:d.collectedAt});
  }
  for(const g of d.aggregates||[])logical("LACP",g.name,"Local aggregate","Observed aggregate membership",(g.members||[]).map(m=>m.port+" ("+(m.selection||"Unknown")+")").join(", "));
  for(const v of d.vlanInventory||[])logical("VLAN","VLAN "+v.vlanId+" · "+v.name,v.virtualRouter,"Observed VLAN inventory",String(v.activePorts??"?")+"/"+String(v.totalPorts??"?")+" active/total ports; membership unknown");
  for(const v of d.vlanDependencies||[])logical("VLAN","VLAN "+v.vlanId+" · "+v.name,"Documented mapping","Design evidence only",(v.aggregates||[]).join(", ")+" · "+v.tagging);
  for(const t of d.stpDomains||[])logical("STP",t.name,"Local STP domain",t.enabled===true?"Enabled":t.enabled===false?"Disabled":"State unknown","Root "+(t.rootBridge||"unknown")+" · "+(t.rootPort||"unknown"));
  if(d.topology||d.relationshipStatus?.mlag==="reported_groups")logical("M-LAG","M-LAG redundancy",d.topology?.peerLink||"Local evidence",d.topology?.role||"Group reported; peer unverified","DAD "+(d.topology?.dad||"unknown"));
  for(const g of d.vrrpGroups||[])logical("VRRP","VRID "+g.vrid+" · "+(g.virtualIp||"VIP unknown"),g.scope,g.state||"Unknown","Priority "+(g.priority??"unknown"));
  for(const p of d.routingPeers||[])if(["OSPF","BGP"].includes(p.protocol))logical(p.protocol,p.peerRouterId||p.peerIp||"Unknown peer",p.interface,p.state||"Unknown",p.protocol==="BGP"?"Remote AS "+(p.remoteAs??"unknown"):"Area "+(p.areaId??"unknown"));
 }
 return {nodes:[...nodes.values()],edges};
}
function bundles(edges){
 const groups=new Map();
 for(const e of edges){
  if(e.protocol!=="LLDP"||!e.aggregateEvidence)continue;
  const key=JSON.stringify([e.from,e.to,e.aggregateEvidence.name]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(e);
 }
 return [...groups.values()].filter(g=>new Set(g.map(e=>norm(e.local))).size>1);
}
function render(root,devices,openDevice){
 const model=graph(devices),el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
 const info=el("p","Unified topology · physical LLDP and local logical protocol evidence. Logical nodes are not confirmed remote devices; forwarding and service impact remain unverified.","muted");
 const detail=el("div","Select a node or link to inspect evidence.","finding");
 const tools=el("div",undefined,"topology-tools"),filter=el("select"),zoom=el("input");zoom.type="range";zoom.min="70";zoom.max="160";zoom.value="100";zoom.setAttribute("aria-label","Topology zoom");
 for(const [v,t] of [["all","All relationships"],["LLDP","Physical · LLDP"],["LACP","LACP"],["M-LAG","M-LAG"],["VLAN","VLAN"],["STP","STP"],["VRRP","VRRP"],["OSPF","OSPF"],["BGP","BGP"],["captured","Collected devices only"],["reciprocal","Reciprocal LLDP only"]]){const o=el("option",t);o.value=v;filter.append(o)}
 filter.value="LLDP";
 filter.setAttribute("aria-label","Topology relationship filter");tools.append(filter,el("span","Zoom"),zoom);
 const viewport=el("div",undefined,"topology-viewport"),ns="http://www.w3.org/2000/svg";
 const svg=document.createElementNS(ns,"svg");svg.setAttribute("role","img");svg.setAttribute("aria-label","Network topology graph");viewport.append(svg);
 const table=el("div",undefined,"topology-link-list");
 function draw(){
  const edges=model.edges.filter(e=>filter.value==="all"||filter.value===e.protocol||filter.value==="reciprocal"&&e.reciprocal||filter.value==="captured"&&model.nodes.find(n=>n.id===e.to)?.captured);
  const visible=new Set(edges.flatMap(e=>[e.from,e.to]));const nodes=model.nodes.filter(n=>n.captured||visible.has(n.id)).slice(0,100);const ids=new Set(nodes.map(n=>n.id));
  const captured=nodes.filter(n=>n.captured),discovered=nodes.filter(n=>!n.captured),positions=new Map();
  const cols=4,w=880,h=Math.max(200,100+Math.ceil(captured.length/cols)*90+Math.ceil(discovered.length/cols)*85);
  captured.forEach((n,i)=>positions.set(n.id,[110+(i%cols)*220,45+Math.floor(i/cols)*90]));
  discovered.forEach((n,i)=>positions.set(n.id,[110+(i%cols)*220,105+Math.ceil(captured.length/cols)*90+Math.floor(i/cols)*85]));
  svg.setAttribute("viewBox","0 0 "+w+" "+h);svg.setAttribute("width",String(w*Number(zoom.value)/100));svg.setAttribute("height",String(h*Number(zoom.value)/100));svg.replaceChildren();
  function shape(tag,attrs,text){const x=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);if(text!==undefined)x.textContent=text;svg.append(x);return x}
  function inspect(e){detail.replaceChildren(el("strong",e.from+" · "+(e.local||"?")+" → "+(model.nodes.find(n=>n.id===e.to)?.label||e.to)+" · "+(e.remote||"?")),el("p",e.protocol+" · "+e.state),el("p",e.aggregateEvidence?"Local "+e.aggregateEvidence.name+" · "+e.aggregateEvidence.selection+" · selected capacity "+(e.aggregateEvidence.selectedKnownMbps===null?"unknown":e.aggregateEvidence.selectedKnownMbps+" Mbps"+(e.aggregateEvidence.selectedCapacityComplete?"":" (partial evidence)"))+"; remote aggregate unverified":"No unique local aggregate association","muted"),el("p","Capture: "+(e.capture||"Unknown")+" · Peer: "+(e.peerCapture||"Unknown"),"muted"));detail.classList.add("topology-selected")}
  const pairCounts=new Map();
  for(const e of edges.filter(e=>ids.has(e.from)&&ids.has(e.to))){const a=positions.get(e.from),b=positions.get(e.to),key=[e.from,e.to].sort().join("|"),n=pairCounts.get(key)||0;pairCounts.set(key,n+1);const offset=n%2===0?12+n*5:-12-n*5;const path=shape("path",{d:"M"+a[0]+" "+a[1]+" Q"+((a[0]+b[0])/2+offset)+" "+((a[1]+b[1])/2+offset)+" "+b[0]+" "+b[1],class:"topology-edge "+(e.reciprocal?"reciprocal":"unresolved")+(e.aggregateEvidence?" aggregate-member":""),"stroke-dasharray":e.protocol==="LLDP"?"none":"5 4",fill:"none"});if(e.aggregateEvidence){const title=document.createElementNS(ns,"title");title.textContent=e.aggregateEvidence.name+" · "+e.local+" · "+e.aggregateEvidence.selection+" · local membership only";path.append(title)}path.addEventListener("click",()=>inspect(e))}
  const bundleOffsets=new Map();
  for(const group of bundles(edges.filter(e=>ids.has(e.from)&&ids.has(e.to)))){
   const first=group[0], a=positions.get(first.from),b=positions.get(first.to),ev=first.aggregateEvidence;
   const key=JSON.stringify([first.from,first.to]),index=bundleOffsets.get(key)||0;bundleOffsets.set(key,index+1);
   const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2+index*32;
   const count=new Set(group.map(e=>norm(e.local))).size;
   const label=ev.name+" · "+count+" links"+(ev.selectedKnownMbps!==null?" · "+(ev.selectedCapacityComplete?"":"≥")+ev.selectedKnownMbps/1000+" Gbps":"");
   const width=Math.min(210,Math.max(100,label.length*6.8+16));
   const badge=shape("rect",{x:x-width/2,y:y-13,width,height:26,rx:6,class:"topology-bundle"});
   const title=shape("text",{x,y:y+4,"text-anchor":"middle",class:"topology-bundle-label"},label.length>31?label.slice(0,30)+"…":label);
   for(const item of [badge,title])item.addEventListener("click",()=>{detail.replaceChildren(el("strong","Local "+ev.name+" · "+count+" observed physical links"),el("p",label+"; capacity is for the local aggregate, not necessarily this endpoint. Remote membership unverified."),...group.map(e=>el("p",e.local+" ↔ "+e.remote+" · "+e.aggregateEvidence.selection)));detail.classList.add("topology-selected")});
  }
  for(const n of nodes){const [x,y]=positions.get(n.id);const box=shape("rect",{x:x-90,y:y-21,width:180,height:42,rx:6,class:"topology-node "+(n.captured?"captured":n.logical?"logical":"discovered")});const label=shape("text",{x,y:y+4,"text-anchor":"middle",class:"topology-label"},n.label.length>24?n.label.slice(0,23)+"…":n.label);for(const t of [box,label])t.addEventListener("click",()=>{detail.replaceChildren(el("strong",n.label),el("p",n.captured?"Collected NE":n.logical?n.protocol+" logical evidence; not a physical device":"Discovered endpoint; not independently collected"));if(n.captured){const b=el("button","Open device");b.type="button";b.addEventListener("click",()=>openDevice(n.id));detail.append(b)}detail.classList.add("topology-selected")})}
  table.replaceChildren(...edges.slice(0,200).map(e=>{const b=el("button",e.from+" "+(e.local||"?")+" ↔ "+(model.nodes.find(n=>n.id===e.to)?.label||e.to)+" "+(e.remote||"?")+" · "+e.protocol+" · "+e.state+(e.aggregateEvidence?" · Local "+e.aggregateEvidence.name+" ("+e.aggregateEvidence.selection+")":""));b.type="button";b.addEventListener("click",()=>inspect(e));return b}));
  if(model.nodes.length>100||edges.length>200)table.append(el("p","Display bounded to 100 nodes and 200 relationship controls; use filters.","muted"));
 }
 filter.addEventListener("change",draw);zoom.addEventListener("input",draw);root.replaceChildren(info,tools,viewport,detail,table);draw();
}
global.NetAssureTopology={graph,render,bundles};
})(globalThis);
