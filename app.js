
const assetMetadata=new Map();
const ciImpactLabels={"":"Unknown / Not classified","1":"1 — Extensive / Widespread","2":"2 — Significant / Large","3":"3 — Moderate / Limited","4":"4 — Minor / Localized"};
const lifecycleStates=["","Ordered","Received","Being Assembled","Deployed","In Repair","Down","End of Life","Transferred","In Inventory","On Loan","Disposed","Reserved","Return to Vendor","Retired"];
function assetMeta(d){const k=JSON.stringify([d.id,d.name,d.model]);if(!assetMetadata.has(k))assetMetadata.set(k,{impact:"",lifecycle:"",description:"",systemRole:"",environment:"",purchaseDate:"",receivedDate:"",installationDate:"",availableDate:"",returnDate:"",disposalDate:"",warrantyEnd:"",supportEnd:"",ciId:"",assetId:"",tag:"",serial:"",part:"",manufacturer:"",product:"",category1:"",category2:"",category3:"",supplier:"",company:"",region:"",siteGroup:"",site:"",floor:"",room:"",rack:"",rackUnit:"",owner:"",ownerContact:"",supportGroup:""});return assetMetadata.get(k)}
function ciImpactLabel(d){return ciImpactLabels[assetMeta(d).impact]||ciImpactLabels[""]}
function renderAssetMetadata(d,verdict){
 const v=assetMeta(d),ci=$("ci-impact-content"),life=$("asset-lifecycle-content");
 function field(parent,label,k,options,type="text"){const wrap=node("label",label),el=node(options?"select":"input");if(options){for(const [value,label] of options){const o=node("option",label);o.value=value;el.append(o)}}else{el.type=type;el.maxLength=160}el.value=v[k];el.addEventListener("change",()=>{v[k]=el.value;updateSummary()});wrap.append(el);parent.append(wrap)}
 const identityFields=node("div",undefined,"asset-finance-grid"),locationFields=node("div",undefined,"asset-finance-grid"),ownerFields=node("div",undefined,"asset-finance-grid"),ciFields=node("div",undefined,"asset-finance-grid"),lifeFields=node("div",undefined,"asset-finance-grid"),summary=node("div",undefined,"finding-values");
 function updateSummary(){summary.replaceChildren(metric("Configured CI impact",ciImpactLabel(d),v.impact?undefined:"UNKNOWN"),metric("Observed health",verdict,verdict),metric("Asset lifecycle",v.lifecycle||"Unknown",v.lifecycle?undefined:"UNKNOWN"),metric("Actual service impact","Unverified","UNKNOWN"));for(const el of document.querySelectorAll("[data-ci-impact]")){if(el.dataset.ciImpact===d.id)el.textContent=ciImpactLabel(d)}for(const el of document.querySelectorAll("[data-asset-lifecycle]")){if(el.dataset.assetLifecycle===d.id)el.textContent=v.lifecycle||"Unknown";for(const el of document.querySelectorAll("[data-asset-field]"))if(el.dataset.assetDevice===d.id)el.textContent=v[el.dataset.assetField]||"Unknown"}}
 for(const [l,k] of [["CI ID","ciId"],["Asset ID","assetId"],["Tag number","tag"],["Serial number","serial"],["Part number","part"],["Manufacturer","manufacturer"],["Product name","product"],["Category tier 1","category1"],["Category tier 2","category2"],["Category tier 3","category3"],["Supplier name","supplier"]])field(identityFields,l,k);
 for(const [l,k] of [["Region","region"],["Site group","siteGroup"],["Site","site"],["Floor","floor"],["Room","room"],["Rack","rack"],["Rack unit","rackUnit"]])field(locationFields,l,k);
 for(const [l,k] of [["Company","company"],["Owner name","owner"],["Owner contact","ownerContact"],["Support group","supportGroup"]])field(ownerFields,l,k);
 const general=node("div",undefined,"asset-general");general.append(node("h3","Selected asset · General"),metric("Collected device name",d.name),metric("Collected model / version label",d.model),node("h3","Identification & product categorization"),identityFields,node("h3","Site location"),locationFields,node("h3","Ownership & support"),ownerFields,node("p","Device name and model are from the synthetic snapshot. Editable catalog, location and ownership fields are independent fictional metadata; blank means unknown. Firmware and actual serial discovery are not established by this snapshot.","muted"));$("asset-inventory-content").append(general);
 field(ciFields,"CI Impact","impact",Object.entries(ciImpactLabels));field(ciFields,"CI Description","description");field(ciFields,"System role","systemRole");field(ciFields,"System environment","environment");
 field(lifeFields,"Lifecycle status","lifecycle",lifecycleStates.map(x=>[x,x||"Unknown / Not recorded"]));
 for(const [label,key] of [["Purchase date","purchaseDate"],["Received date","receivedDate"],["Installation date","installationDate"],["Available date","availableDate"],["Return date","returnDate"],["Disposal date","disposalDate"],["Warranty expiry","warrantyEnd"],["Support expiry","supportEnd"]])field(lifeFields,label,key,null,"date");
 ci.replaceChildren(node("p",d.name+" · "+d.model),summary,ciFields,node("p","Configured impact describes potential business impact. It does not change the technical verdict or determine incident priority. Fictional session-only inputs.","muted"));
 life.replaceChildren(node("p",d.name+" · "+d.model),lifeFields,metric("Last scan (discovery evidence)",syntheticStamp(d)||"Unknown",syntheticStamp(d)?undefined:"UNKNOWN"),node("p","Lifecycle status and dates are asset records, not inferred from network health. Fictional session-only inputs; no CMDB writes.","muted"));updateSummary();
}

function ciRelationships(devices,d){
 const rows=d.ports.map(p=>({kind:"Component",local:p.name,remoteDevice:d.name,remotePort:p.name,state:"Inventory observed",source:"Local interface inventory"}));
 for(const n of d.neighbors||[]){
  if(n.protocol.toUpperCase()!=="LLDP")continue;
  const local=d.ports.some(p=>p.name===n.local),matches=devices.filter(x=>x.name===n.name&&x.id!==d.id);
  const peer=matches.length===1?matches[0]:null,remote=peer?.ports.some(p=>p.name===n.remote);
  const reciprocal=local&&remote&&(peer.neighbors||[]).some(x=>x.protocol.toUpperCase()==="LLDP"&&x.name===d.name&&x.local===n.remote&&x.remote===n.local);
  rows.push({kind:"Connected to",local:n.local||"Unknown",remoteDevice:n.name,remotePort:n.remote,state:reciprocal?"Reciprocal evidence":!local?"Local port unresolved":matches.length>1?"Ambiguous peer":!peer?"Discovered neighbor":!remote?"Remote port unresolved":"One-sided evidence",source:"LLDP"});
 }
 return rows;
}
function ciDrift(d,previous){
 if(!previous)return null;
 const key=n=>JSON.stringify([n.local||null,n.name,n.remote]);
 const links=x=>new Map((x.neighbors||[]).filter(n=>n.protocol.toUpperCase()==="LLDP").map(n=>[key(n),n]));
 const old=links(previous),now=links(d);
 return [...[...now].filter(([k])=>!old.has(k)).map(([,n])=>({state:"New observation",n})),...[...old].filter(([k])=>!now.has(k)).map(([,n])=>({state:"Not observed in current capture",n}))];
}
function renderAssetInventory(d){
 const root=$("asset-inventory-content"),rel=$("ci-relationships-content"),devices=dataset?.devices||[d],rows=ciRelationships(devices,d),neighbors=rows.filter(r=>r.kind==="Connected to");
 const kpis=node("div",undefined,"finding-values");kpis.append(metric("Collected device CIs",devices.length),metric("Local interface CIs",d.ports.length),metric("LLDP observations",neighbors.length),metric("Reciprocal observations",neighbors.filter(r=>r.state==="Reciprocal evidence").length));
 const table=node("table",undefined,"ci-table"),head=node("tr");for(const label of ["CI name","Manufacturer","Product name","Model","Serial number","Site","Class","Interfaces","CI impact","Lifecycle","Source"])head.append(node("th",label));table.append(head);
 for(const dev of devices){const row=node("tr"),cell=node("td"),button=node("button",dev.name);button.type="button";button.addEventListener("click",()=>{$("device").value=dev.id;render(dev);focusEvidence($("asset-inventory"))});cell.append(button);const impact=node("td",ciImpactLabel(dev)),lifecycle=node("td",assetMeta(dev).lifecycle||"Unknown");impact.dataset.ciImpact=dev.id;lifecycle.dataset.assetLifecycle=dev.id;const assetCell=k=>{const el=node("td",assetMeta(dev)[k]||"Unknown");el.dataset.assetDevice=dev.id;el.dataset.assetField=k;return el};row.append(cell,assetCell("manufacturer"),assetCell("product"),node("td",dev.model),assetCell("serial"),assetCell("site"),node("td","Computer System (proposed)"),node("td",dev.ports.length),impact,lifecycle,node("td","Synthetic snapshot"));table.append(row)}
 const scroll=node("div",undefined,"ci-table-scroll");scroll.append(table);
 root.replaceChildren(kpis,scroll,node("p","CI identity: dataset device ID + name + model. Serial number, owner, site and finance-system identifiers require separate verified records.","muted"));
 const tools=node("div",undefined,"ci-controls"),filter=node("select"),search=node("input"),kind=node("label","Relationship "),query=node("label","Search ");
 for(const [v,l] of [["Connected to","LLDP connectivity"],["Component","Device components"],["","All relationships"]]){const o=node("option",l);o.value=v;filter.append(o)}kind.append(filter);search.type="search";search.placeholder="Interface or CI";query.append(search);tools.append(kind,query);
 const graph=node("div",undefined,"ci-graph"),hub=node("div",d.name,"ci-hub");graph.append(hub);
 const branches=node("div",undefined,"ci-branches");for(const r of neighbors.slice(0,24)){const tile=node("button",undefined,"ci-neighbor");tile.type="button";tile.append(node("strong",r.remoteDevice),node("small",r.local+" ↔ "+r.remotePort),node("span",r.state,r.state==="Reciprocal evidence"?"NORMAL":"UNKNOWN"));tile.addEventListener("click",()=>{filter.value="Connected to";search.value=r.remoteDevice;draw();focusEvidence(results)});branches.append(tile)}graph.append(branches);
 if(!neighbors.length)graph.append(node("p","No LLDP observations supplied. Connectivity remains unknown.","UNKNOWN"));
 const results=node("div",undefined,"ci-table-scroll");
 function draw(){const t=node("table",undefined,"ci-table"),h=node("tr");for(const l of ["Relationship","Local interface","Related CI","Remote interface","Evidence state","Source"])h.append(node("th",l));t.append(h);const q=search.value.toLowerCase();for(const r of rows.filter(r=>(!filter.value||r.kind===filter.value)&&Object.values(r).join(" ").toLowerCase().includes(q))){const tr=node("tr"),cell=node("td"),known=d.ports.some(p=>p.name===r.local);if(known){const button=node("button",r.local);button.type="button";button.addEventListener("click",()=>openPort(r.local));cell.append(button)}else cell.append(node("span",r.local));tr.append(node("td",r.kind),cell,node("td",r.remoteDevice),node("td",r.remotePort),node("td",r.state,r.state==="Reciprocal evidence"?"NORMAL":r.kind==="Connected to"?"UNKNOWN":undefined),node("td",r.source));t.append(tr)}results.replaceChildren(t)}
 filter.addEventListener("change",draw);search.addEventListener("input",draw);draw();
 const drift=node("div",undefined,"finding"),changes=ciDrift(d,browserHistoryEnabled?previousSyntheticDevice(d,browserSnapshots,browserSelection):null);drift.append(node("h3","Configuration drift · LLDP"));if(changes===null)drift.append(node("p","No comparable earlier timestamped capture.","UNKNOWN"));else if(!changes.length)drift.append(node("p","No differences in supplied LLDP observations; completeness unverified."));else for(const x of changes)drift.append(node("p",x.state+" · "+(x.n.local||"Unknown")+" ↔ "+x.n.name+" / "+x.n.remote));drift.append(node("p","Missing observations are not automatic CMDB deletions.","muted"));
 rel.replaceChildren(node("p","Selected device: "+d.name),graph,tools,results,drift,node("p","Connectivity is not a directional service dependency. Reciprocal LLDP is corroborating snapshot evidence, not a live path test. No CMDB writes.","muted"));
}
function resourceHealth(v,w=80,c=95){return !Number.isFinite(v)||!Number.isFinite(w)||!Number.isFinite(c)||w>=c?"UNKNOWN":v>=c?"CRITICAL":v>=w?"WARNING":"NORMAL"}

const assetFinancialEdits=new Map();
function assetFinance(v){
 const n=k=>{const x=v[k];return x===null||x===undefined||String(x).trim()===""?null:Number.isFinite(Number(x))&&Number(x)>=0?Number(x):null};
 const price=n("price"),tax=n("tax"),life=n("life"),age=n("age"),residual=n("residual");
 const total=price===null||tax===null?null:price*(1+tax/100);
 const eligible=v.ownership==="Purchase"&&v.fixed==="Yes";
 const annual=eligible&&total!==null&&life!==null&&life>0&&residual!==null&&residual<=total?(total-residual)/life:null;
 const book=annual!==null&&age!==null?Math.max(residual,total-annual*Math.min(age,life)):null;
 const costs=["installationCost","licenseCost","maintenanceCost","transportCost","sparesCost"].map(n);
 return {total,taxAmount:total===null?null:total-price,annual,book,accumulated:book===null?null:total-book,tco:total===null||costs.some(x=>x===null)?null:total+costs.reduce((a,b)=>a+b,0)};
}
function renderAssetFinance(d){
 const root=$("asset-finance-content"),key=JSON.stringify([d.id,d.name,d.model]);
 const defaults={ownership:"Purchase",fixed:"Yes",costCenter:"Network Infrastructure",budget:"LAB-CAPEX",project:"LAB-001",requisition:"",order:"",invoice:"",currency:"USD",price:"15000",tax:"0",life:"5",age:"2",residual:"0",market:"",credit:"0",account:"",installationCost:"0",licenseCost:"0",maintenanceCost:"0",transportCost:"0",sparesCost:"0"};
 const v=assetFinancialEdits.get(key)||{...defaults};assetFinancialEdits.set(key,v);
 const cards=node("div",undefined,"asset-finance-kpis"),fields=node("div",undefined,"asset-finance-grid"),extras=node("div",undefined,"asset-finance-grid");
 const money=x=>x===null||!Number.isFinite(x)?"Not available":x.toLocaleString("en-US",{style:"currency",currency:v.currency});
 const readouts={};
 function draw(){const r=assetFinance(v);cards.replaceChildren(...[["Total price (including sales tax)",r.total],["Annual depreciation",r.annual],["Book value",r.book],["Accumulated depreciation",r.accumulated],["Illustrative TCO",r.tco]].map(([l,n])=>metric(l,money(n))));readouts.taxAmount.value=money(r.taxAmount);readouts.total.value=money(r.total);}
 function field(parent,label,k,options,numeric=false){const wrap=node("label",label),el=node(options?"select":"input");if(options)for(const o of options){const opt=node("option",o);opt.value=o;el.append(opt)}else{el.type=numeric?"number":"text";if(numeric){el.min="0";el.step="any"}}el.value=v[k];el.addEventListener("input",()=>{v[k]=el.value;draw()});wrap.append(el);parent.append(wrap);}
 field(fields,"Ownership","ownership",["Purchase","Lease","Rental","Loan"]);field(fields,"Fixed asset","fixed",["Yes","No"]);
 for(const [l,k] of [["Cost center","costCenter"],["Budget code","budget"],["Project","project"],["Requisition","requisition"],["Order","order"],["Invoice","invoice"],["Unit price","price"],["Sales tax %","tax"],["Useful life years","life"],["Age years","age"],["Residual value","residual"],["Market value","market"],["Tax credit","credit"],["Accounting code","account"]])field(fields,l,k,null,["price","tax","life","age","residual","market","credit"].includes(k));
 field(fields,"Currency","currency",["USD","JMD","TTD","EUR","GBP"]);
 for(const [l,k] of [["Sales tax amount","taxAmount"],["Total Price (read-only)","total"]]){const wrap=node("label",l),el=node("input");el.readOnly=true;readouts[k]=el;wrap.append(el);fields.append(wrap)}
 for(const [l,k] of [["Installation","installationCost"],["Licensing","licenseCost"],["Maintenance","maintenanceCost"],["Transportation","transportCost"],["Spare parts","sparesCost"]])field(extras,l,k,null,true);
 const reset=node("button","Reset sample financials");reset.type="button";reset.addEventListener("click",()=>{assetFinancialEdits.delete(key);renderAssetFinance(d)});
 root.replaceChildren(node("p",d.name+" · "+d.model),node("p","Fictional financial inputs only. Session-only edits, separate from imported telemetry.","muted"),cards,fields,node("h3","Additional cost entries (same currency)"),extras,node("p","Illustrative straight-line calculation assumes capitalized tax and purchased fixed asset. Tax credit and market value are informational. Currency selection changes display only; no conversion. Lease accounting is not modeled.","muted"),reset);draw();
}
function osiBadge(label,layer){const names={1:"Physical",2:"Data Link",3:"Network",4:"Transport",7:"Application"};const el=node("span",label,"osi-badge");el.title=layer.map(n=>"Layer "+n+" — "+names[n]).join("; ");el.setAttribute("aria-label",el.title);return el}
function osiHeading(tag,label,layers){const el=node(tag,label);if(layers.length)el.append(osiBadge(layers.map(n=>"L"+n).join(" / "),layers));return el}
function osiLayers(label){const s=label.toLowerCase();if(/^(cpu|memory|storage|power supplies|cooling fans|temperature|hardware|active alarms|alarm records)/.test(s))return [];if(/\b(crc|fcs)\b/.test(s))return [2];if(/required active interfaces|interface availability/.test(s))return [1,2];if(/\b(sfp|optical|transceiver|physical link)\b/.test(s))return [1];if(/\b(lacp|m.lag|dfs|stp|spanning tree|vlan|lldp|static lag|vpc|erps)\b/.test(s))return [2];if(/\b(ospf|bgp|isis|is-is|vrrp|hsrp|ecmp|ip reachability|icmp)\b/.test(s))return [3];if(/\b(tcp|udp|transport)\b/.test(s))return [4];if(/\b(snmp|ssh|http|api)\b/.test(s))return [7];return []}
"use strict";
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);if(cls)el.className=cls;return el};
const healths=["NORMAL","WARNING","CRITICAL","UNKNOWN"];
const status=v=>healths.includes(v)||v==="NOT_APPLICABLE"?v:"UNKNOWN";
const metric=(label,value,cls)=>{const el=node("div",undefined,"metric");el.append(node("span",label,"muted"),node("strong",value,cls));return el};
const pct=v=>Number.isFinite(v)?v+"%":"Unknown";
const reading=(v,unit="")=>Number.isFinite(v)?String(v)+unit:"Unknown";
const rateLabel=(label,basis)=>label+(basis==="estimated"?" (estimated)":basis==="CLI"?" (CLI)":"");
const rate=v=>Number.isFinite(v)?v>=1000?reading(v/1000," Gbps"):v>=1?reading(v," Mbps"):
 v>=.001?reading(v*1000," Kbps"):reading(v*1e6," bps"):"Unknown";
const calculatedUtil=(bps,capacity)=>Number.isFinite(bps)&&capacity>0?
 new Intl.NumberFormat(undefined,{maximumSignificantDigits:5}).format(bps/(capacity*10000))+"%":"Unknown";
const evidence=v=>v===null||v===undefined?"Unknown":Array.isArray(v)?v.map(evidence).join(", "):
 typeof v==="object"?Object.entries(v).map(([key,value])=>key+": "+evidence(value)).join("; "):String(v);
let dataset,selectedPort;

const demoCounterKeys=["crc","inputErrors","outputErrors","inputDiscards","outputDiscards"];
function demoCaptureSeries(d,rows,selected){
 const stamp=syntheticStamp(d);if(!stamp||!selected)return [];
 const groups=new Map();
 for(const r of rows)for(const x of r.data.devices){
  const t=syntheticStamp(x);
  if(x.id!==d.id||x.name!==d.name||x.model!==d.model||!t||t>stamp)continue;
  if(!groups.has(t))groups.set(t,[]);groups.get(t).push(x);
 }
 if(groups.get(stamp)?.length!==1)return [];
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([timestamp,items])=>({timestamp,device:items.length===1?items[0]:null}));
}
function demoCounterIncrease(old,p,key){
 if(!old||!p||old.capacityMbps!==p.capacityMbps||!Number.isSafeInteger(old[key])||!Number.isSafeInteger(p[key])||p[key]<old[key])return null;
 if((old.counterEpoch!==undefined||p.counterEpoch!==undefined)&&old.counterEpoch!==p.counterEpoch)return null;
 return p[key]-old[key];
}
function demoPortSeries(captures,name,capacity){
 let previous=null;
 return captures.map(({timestamp,device})=>{
  const p=device?.ports.find(x=>x.name===name&&x.capacityMbps===capacity)||null;
  const result={timestamp,rxMbps:p?.rxMbps??null,txMbps:p?.txMbps??null,rx:p?100*p.rxMbps/capacity:null,tx:p?100*p.txMbps/capacity:null,state:p?.operStatus??p?.state??"unknown",counters:{}};
  for(const key of demoCounterKeys)result.counters[key]={total:p?.[key]??null,increase:demoCounterIncrease(previous,p,key)};
  previous=p;return result;
 });
}

function demoPsu(h){return /^(PSU|Power|PWR)/i.test(h.name)}
function psuReading(h){
 const get=k=>Number.isFinite(h[k])&&h[k]>=0?h[k]:null;
 const voltage=get("voltageV"),current=get("currentA"),watts=get("watts"),rated=get("ratedWatts");
 return {voltage,current,watts,rated,load:watts!==null&&rated>0?100*watts/rated:null};
}
function demoPsuSummary(hardware){
 const psus=hardware.filter(demoPsu),readings=psus.map(psuReading),known=readings.filter(x=>x.watts!==null);
 return {count:psus.length,known:known.length,total:known.length?known.reduce((a,b)=>a+b.watts,0):null};
}
function renderPsuCard(h){
 const r=psuReading(h),card=node("article",undefined,"hardware-card psu-card "+status(h.state)),head=node("div",undefined,"psu-heading");
 head.append(node("strong",h.name),node("span",status(h.state),"severity "+status(h.state)));card.append(head);
 const fields=node("div",undefined,"psu-metrics"),fmt=(v,u)=>v===null?"Unknown":Number(v.toFixed(2)).toLocaleString()+" "+u;
 for(const [label,v,u] of [["Actual power",r.watts,"W"],["Rated power",r.rated,"W"],["Reported voltage",r.voltage,"V"],["Reported current",r.current,"A"]])fields.append(metric(label,fmt(v,u),v===null?"UNKNOWN":undefined));
 card.append(fields);
 if(h.reportedState)card.append(node("small","Reported state: "+String(h.reportedState),"muted"));
 const load=node("div",undefined,"psu-load"),caption=node("div",undefined,"psu-heading");
 caption.append(node("small","Rated power utilization","muted"),node("strong",fmt(r.load,"%"),r.load===null?"UNKNOWN":undefined));load.append(caption);
 if(r.load!==null){const bar=node("progress");bar.max=100;bar.value=Math.min(100,r.load);bar.setAttribute("aria-label","Rated power utilization "+fmt(r.load,"%"));load.append(bar)}
 card.append(load);return card;
}

function demoKpiSeries(d,captures,name){
 const fmt=x=>Number.isFinite(x)?x:null;
 const series=new Map(),add=(label,unit,timestamp,value)=>{
  if(!series.has(label))series.set(label,{unit,points:[]});series.get(label).points.push({stamp:timestamp,value:fmt(value)});
 };
 if(name){
  const p=d.ports.find(x=>x.name===name);if(!p)return series;
  for(const row of demoPortSeries(captures,name,p.capacityMbps)){
   for(const [label,key,unit] of [["Inbound bandwidth","rxMbps"," Mbps"],["Outbound bandwidth","txMbps"," Mbps"],["Inbound utilization","rx","%"],["Outbound utilization","tx","%"]])add(label,unit,row.timestamp,row[key]);
   for(const key of demoCounterKeys){add(key+" · cumulative","",row.timestamp,row.counters[key].total);add(key+" · increase","",row.timestamp,row.counters[key].increase)}
   add("Operational state · up=1 / down=0","",row.timestamp,row.state==="up"?1:["down","error-down"].includes(row.state)?0:null);
  }
 }else{
  const sensors=[...new Set(captures.flatMap(x=>(x.device?.sensors||[]).map(t=>t.name)))];
  const psuNames=[...new Set(captures.flatMap(x=>(x.device?.hardware||[]).filter(demoPsu).map(h=>h.name)))];
  for(const {timestamp,device} of captures){
   for(const [label,key] of [["CPU","cpu"],["Memory","memory"],["Storage","storage"]])add(label,"%",timestamp,device?.[key]);
   for(const name of psuNames){const matches=device?.hardware?.filter(h=>demoPsu(h)&&h.name===name)||[],r=matches.length===1?psuReading(matches[0]):{};for(const [label,key,unit] of [["Voltage","voltage"," V"],["Current","current"," A"],["Actual power","watts"," W"],["Rated power","rated"," W"],["Rated load","load","%"]])add(name+" · "+label,unit,timestamp,r[key]);}
   const power=demoPsuSummary(device?.hardware||[]);add("Total reported PSU power"," W",timestamp,power.count&&power.known===power.count?power.total:null);
   add("Alarm records","",timestamp,device?.alarms.length);
   for(const severity of ["CRITICAL","WARNING","NORMAL","UNKNOWN"])add(severity+" alarm records","",timestamp,device?device.alarms.filter(a=>a.severity===severity).length:null);
   for(const name of sensors){const matches=device?.sensors?.filter(t=>t.name===name)||[];add("Temperature · "+name," °C",timestamp,matches.length===1?matches[0].celsius:null)}
  }
 }return series;
}
function renderDemoKpis(root,d,captures,range,port){
 const panel=node("div",undefined,"demo-kpi-panel"),select=node("select"),chart=node("div"),label=node("label","KPI series ");
 const filtered=captures.filter(x=>!Number(range)||Date.parse(x.timestamp)>=Date.parse(captures.at(-1)?.timestamp)-Number(range)*3600000);
 const series=demoKpiSeries(d,captures,port);
 const allowed=new Set(filtered.map(x=>x.timestamp));
 const valid=[...series].filter(([,v])=>v.points.some(p=>allowed.has(p.stamp)&&Number.isFinite(p.value)));
 panel.append(node("h3",port?"Interface KPI history":"Device KPI history"),node("p","Capture-time observations only. Missing, ambiguous or incompatible samples are gaps. Counter differences are counts, not rates; a lower counter or changed epoch is unknown. Unobserved resets cannot be ruled out.","muted"));
 if(!valid.length){panel.append(node("p","No comparable timestamped captures for this selection. Import ordered snapshots to populate history.","muted"));root.append(panel);return}
 for(const [name] of valid){const o=node("option",name);o.value=name;select.append(o)}label.append(select);panel.append(label,chart);root.append(panel);
 function draw(){
  const {unit,points:all}=series.get(select.value),points=all.filter(p=>allowed.has(p.stamp)),measured=points.filter(p=>Number.isFinite(p.value));
  chart.replaceChildren();
  const fmt=v=>Number.isFinite(v)?Number(v.toFixed(2)).toLocaleString()+unit:"Unknown";
  const stats=node("div",undefined,"traffic-summary");
  stats.append(metric("Latest observation",fmt(points.at(-1).value)),metric("Observed samples",measured.length+"/"+points.length),metric("Maximum observed",fmt(Math.max(...measured.map(p=>p.value)))));chart.append(stats);
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 720 200");svg.setAttribute("role","img");svg.setAttribute("aria-label",select.value+" capture history");
  const add=(tag,attrs,text)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;svg.append(e);return e};
  const max=unit==="%"?Math.max(100,...measured.map(p=>p.value)):Math.max(1,...measured.map(p=>p.value)),min=0,first=Date.parse(points[0].stamp),span=Date.parse(points.at(-1).stamp)-first;
  const x=p=>span?85+(Date.parse(p.stamp)-first)*605/span:387,y=p=>155-125*(p.value-min)/(max-min);
  for(let i=0;i<=4;i++){const yy=155-i*31.25;add("line",{x1:85,x2:690,y1:yy,y2:yy,class:"chart-grid"});add("text",{x:80,y:yy+4,"text-anchor":"end",class:"chart-label"},fmt(max*i/4))}
  let run=[];for(const pt of [...points,{}]){if(Number.isFinite(pt.value)){run.push(pt);continue}if(run.length>1)add("polyline",{points:run.map(p=>x(p)+","+y(p)).join(" "),class:"rx-line"});run=[]}
  const readout=node("p","Select or hover a point for exact evidence.","traffic-readout");readout.setAttribute("aria-live","polite");
  for(const pt of measured){const text=pt.stamp+" · "+fmt(pt.value),dot=add("circle",{cx:x(pt),cy:y(pt),r:4,class:"rx-line traffic-dot",tabindex:0,"aria-label":text});const title=document.createElementNS(ns,"title");title.textContent=text;dot.append(title);for(const event of ["mouseenter","focus","click"])dot.addEventListener(event,()=>readout.textContent=text)}
  add("text",{x:85,y:180,class:"chart-label"},points[0].stamp.slice(0,16).replace("T"," "));add("text",{x:690,y:180,"text-anchor":"end",class:"chart-label"},points.at(-1).stamp.slice(0,16).replace("T"," "));chart.append(svg,readout);
  const details=node("details"),table=node("table"),head=node("tr");details.append(node("summary","Exact KPI observations · UTC"));for(const t of ["Collection time","Value"])head.append(node("th",t));table.append(head);for(const pt of points){const row=node("tr");row.append(node("td",pt.stamp),node("td",fmt(pt.value)));table.append(row)}details.append(table);chart.append(details);
 }select.addEventListener("change",draw);draw();
}

function trafficChart(d){
 const el=$("chart");el.replaceChildren();
 const captures=!d.private&&browserHistoryEnabled?demoCaptureSeries(d,browserSnapshots,browserSelection):[];
 const controls=node("div",undefined,"traffic-controls"),port=node("select"),range=node("select"),body=node("div"),kpis=node("div");
 for(const [v,label] of [["",d.private?"Choose an interface":"Aggregate"],...d.ports.map(p=>[p.name,p.name])]){const o=node("option",label);o.value=v;port.append(o)}
 for(const [v,label] of [["0","All available"],["1","1h"],["6","6h"],["24","24h"],["168","7d"],["720","30d"]]){const o=node("option",label);o.value=v;range.append(o)}
 for(const [label,control] of [["Interface",port],["Range ending at latest sample",range]]){const l=node("label",label+" ");l.append(control);controls.append(l)}el.append(controls,body,kpis);
 const fmt=v=>Number.isFinite(v)?(v>=1000?(v/1000).toFixed(2)+" Gbps":v.toFixed(2)+" Mbps"):"Unavailable";
 function draw(){
 body.replaceChildren();kpis.replaceChildren();if(!d.private)renderDemoKpis(kpis,d,captures,range.value,port.value);const p=d.ports.find(p=>p.name===port.value),all=p?(d.private?d.portHistory?.[p.name]:demoPortSeries(captures,p.name,p.capacityMbps)):d.history;
 const summary=node("div",undefined,"traffic-summary");
 if(p){for(const [label,v] of [["Current inbound",p.rxMbps],["Current outbound",p.txMbps]])summary.append(metric(rateLabel(label,label==="Current inbound"?p.rxBasis:p.txBasis),fmt(v)),metric(label+" utilization",Number.isFinite(label==="Current inbound"?p.rxUtil:p.txUtil)?pct(label==="Current inbound"?p.rxUtil:p.txUtil):p.capacityMbps>0&&Number.isFinite(v)?(100*v/p.capacityMbps).toFixed(2)+"%":"Unknown"));body.append(summary)}
 if(!Array.isArray(all)||!all.some(x=>Number.isFinite(x.rxMbps)||Number.isFinite(x.txMbps))){body.append(node("p","Historical samples unavailable for this selection. Current readings are not historical samples.","muted"));return}
 const last=Date.parse(all.at(-1).timestamp),history=all.filter(p=>!Number(range.value)||Date.parse(p.timestamp)>=last-Number(range.value)*3600000);
 const stats=node("div",undefined,"traffic-summary");for(const [key,label] of [["rxMbps","Inbound"],["txMbps","Outbound"]]){const values=history.map(p=>p[key]).filter(Number.isFinite);stats.append(metric(label+" latest sample",fmt(history.at(-1)[key])),metric(label+" sample average",fmt(values.length?values.reduce((a,b)=>a+b,0)/values.length:null)),metric(label+" peak",fmt(values.length?Math.max(...values):null)))}body.append(stats);
 const legend=node("div",undefined,"traffic-legend");legend.append(node("span","━━ Inbound (Rx)","rx-key"),node("span","┄┄ Outbound (Tx)","tx-key"));body.append(legend,node("p",(d.private?"Comparable capture rates":"Synthetic samples")+" · UTC · "+history.length+" samples · "+history[0].timestamp+" to "+history.at(-1).timestamp,"muted"));
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 720 240");svg.setAttribute("role","img");svg.setAttribute("aria-label","Historical inbound and outbound bandwidth; exact samples below");
 const add=(tag,attrs,label)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(label!==undefined)n.textContent=label;svg.append(n);return n};
 const max=Math.max(1,...history.flatMap(p=>[p.rxMbps,p.txMbps]).filter(Number.isFinite)),unit=max>=1000?1000:1,first=Date.parse(history[0].timestamp),span=last-first;
 const x=p=>span?80+(Date.parse(p.timestamp)-first)*620/span:390,y=v=>195-v*160/max;
 for(let i=0;i<=4;i++){const yy=195-i*40;add("line",{x1:80,x2:700,y1:yy,y2:yy,class:"chart-grid"});add("text",{x:72,y:yy+4,"text-anchor":"end",class:"chart-label"},(max*i/4/unit).toFixed(1))}
 add("text",{x:80,y:20,class:"chart-label"},unit===1000?"Gbps":"Mbps");
 const readout=node("p","Select or hover a sample for exact rates.","traffic-readout");readout.setAttribute("aria-live","polite");
 for(const [key,cls] of [["rxMbps","rx-line"],["txMbps","tx-line"]]){let run=[];for(const sample of [...history,{}]){if(Number.isFinite(sample[key])){run.push(sample);continue}if(run.length>1)add("polyline",{points:run.map(p=>x(p)+","+y(p[key])).join(" "),class:cls});run=[]}for(const p of history.filter(item=>Number.isFinite(item[key]))){const label=p.timestamp+" · Rx "+fmt(p.rxMbps)+" · Tx "+fmt(p.txMbps),dot=add("circle",{cx:x(p),cy:y(p[key]),r:4,class:cls+" traffic-dot",tabindex:0,"aria-label":label});const tip=document.createElementNS(ns,"title");tip.textContent=label;dot.append(tip);for(const event of ["mouseenter","focus","click"])dot.addEventListener(event,()=>{readout.textContent=label})}}
 add("text",{x:80,y:220,class:"chart-label"},history[0].timestamp.slice(0,16).replace("T"," "));add("text",{x:700,y:220,"text-anchor":"end",class:"chart-label"},history.at(-1).timestamp.slice(0,16).replace("T"," "));body.append(svg,readout);
 const details=node("details");details.append(node("summary","View exact historical samples"));const table=node("table"),head=node("tr");for(const name of ["Timestamp (UTC)","Inbound Mbps","Outbound Mbps"])head.append(node("th",name));table.append(head);for(const p of history){const row=node("tr");for(const v of [p.timestamp,fmt(p.rxMbps),fmt(p.txMbps)])row.append(node("td",v));table.append(row)}details.append(table);body.append(details);
 }
 if(d.private){
    const available=d.ports.find(p=>d.portHistory?.[p.name]?.length);
    if(available)port.value=available.name;
    appendOperationalHistory(el,d);
    evidenceTrends(el,d);
 }
 port.addEventListener("change",draw);range.addEventListener("change",draw);draw();
}
function appendOperationalHistory(root,d){
 const sections=[
  ["Historical utilization",["Timestamp","Interface","RX","TX"],d.utilizationHistory,
   row=>[row.timestamp,row.interface,pct(row.rx),pct(row.tx)]],
  ["Historical error comparisons",["Timestamp","Interface","Direction","Counter","Source","Increase"],d.errorHistory,
   row=>[row.timestamp,row.interface,row.direction,row.metric,row.source,row.reset?"Unknown (reset)":reading(row.increase)]],
 ];
 for(const [title,head,rows,project] of sections){
  const details=node("details");details.append(node("summary",title));
  if(!rows?.length)details.append(node("p","Comparable historical evidence unavailable.","muted"));
  else{
   const scroll=node("div",undefined,"private-history-scroll"),table=node("table"),header=node("tr");
   head.forEach(label=>header.append(node("th",label)));table.append(header);
   for(const data of rows){const row=node("tr");project(data).forEach(value=>row.append(node("td",value)));table.append(row)}
   scroll.append(table);details.append(scroll);
  }
  root.append(details);
 }
}
function evidenceTrends(root,d){
 const signals=new Map();
 function collect(label,stamp,value,unit){
  if(!signals.has(label))signals.set(label,{unit,points:[]});
  signals.get(label).points.push({stamp,value});
 }
 for(const row of d.utilizationHistory||[]){
  collect(row.interface+" · RX utilization",row.timestamp,row.rx,"%");
  collect(row.interface+" · TX utilization",row.timestamp,row.tx,"%");
 }
 for(const row of d.resourceHistory||[])collect(metricLabel(row.series),row.timestamp,row.value,row.series.startsWith("Temperature")?" °C":"%");
 for(const row of d.errorHistory||[])collect(row.interface+" · "+metricLabel(row.metric)+" · "+row.direction+" · "+row.source,
  row.timestamp,row.reset?null:row.increase,"");
 const trends=node("details"), chart=node("div"), label=node("label","Historical series "), select=node("select");
 trends.append(node("summary","Performance trends and interface rankings"));
 root.append(trends);
 const ranked=d.ports.filter(p=>Number.isFinite(p.rxUtil)||Number.isFinite(p.txUtil))
  .sort((a,b)=>Math.max(b.rxUtil??-1,b.txUtil??-1)-Math.max(a.rxUtil??-1,a.txUtil??-1)).slice(0,5);
 trends.append(node("h3","Highest observed utilization"));
 if(ranked.length){
  const list=node("ol");
  ranked.forEach(p=>list.append(node("li",p.name+" · RX "+pct(p.rxUtil)+" · TX "+pct(p.txUtil))));
  trends.append(list);
 }else trends.append(node("p","No utilization observations.","muted"));
 const latest=(d.errorHistory||[]).at(-1)?.timestamp;
 const counterRows=(d.errorHistory||[]).filter(row=>row.timestamp===latest&&Number.isFinite(row.increase)&&!row.reset);
 trends.append(node("h3","Largest recorded CRC and discard increases"));
 if(counterRows.some(row=>["crc_errors","discards"].includes(row.metric))){
  const list=node("ul");
  for(const key of ["crc_errors","discards"]){
   for(const row of counterRows.filter(row=>row.metric===key).sort((a,b)=>b.increase-a.increase).slice(0,5))
    list.append(node("li",row.interface+" · "+metricLabel(key)+" · "+row.direction+" · +"+row.increase+" · "+row.source));
  }
  trends.append(node("p","Latest comparable interval ending "+formatTime(latest,"dual")+". Values count events within that interval.","muted"),list);
 }else trends.append(node("p","No comparable CRC or discard increases for the latest interval.","muted"));
 const valid=[...signals].filter(([,series])=>new Set(series.points.filter(p=>Number.isFinite(p.value)).map(p=>p.stamp)).size>=2);
 if(!valid.length){trends.append(node("p","Trend graphs require at least two comparable measurements for a series.","muted"));return}
 for(const [name] of valid){const o=node("option",name);o.value=name;select.append(o)}
 label.append(select);trends.append(label,chart);
 function draw(){
  const {unit,points}=signals.get(select.value), measured=points.filter(p=>Number.isFinite(p.value));
  const ns="http://www.w3.org/2000/svg", svg=document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 720 165");svg.setAttribute("role","img");svg.setAttribute("aria-label",select.value);
  const values=measured.map(p=>p.value), low=Math.min(...values), high=Math.max(...values), start=Date.parse(points[0].stamp);
  const span=Date.parse(points.at(-1).stamp)-start, coords=p=>[
   65+630*(Date.parse(p.stamp)-start)/span,125-100*(p.value-low)/(high-low||1)];
  const add=(tag,attributes,value)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attributes))el.setAttribute(k,v);if(value!==undefined)el.textContent=value;svg.append(el);return el};
  for(const [v,y] of [[high,25],[low,125]])add("text",{x:58,y:y+4,"text-anchor":"end",class:"chart-label"},v+unit);
  const readout=node("p","Focus or select a point for its recorded value.","traffic-readout");readout.setAttribute("aria-live","polite");
  let run=[];
  for(const p of [...points,{}]){
   if(Number.isFinite(p.value)){run.push(coords(p).join(","));continue}
   if(run.length>1)add("polyline",{points:run.join(" "),class:"rx-line"});run=[];
  }
  for(const p of measured){
   const [cx,cy]=coords(p), text=formatTime(p.stamp,"dual")+" · "+p.value+unit;
   const dot=add("circle",{cx,cy,r:4,tabindex:0,class:"rx-line traffic-dot","aria-label":text});
   const tip=document.createElementNS(ns,"title");tip.textContent=text;dot.append(tip);
   for(const event of ["mouseenter","focus","click"])dot.addEventListener(event,()=>{readout.textContent=text});
  }
  chart.replaceChildren(svg,readout);
 }
 select.addEventListener("change",draw);draw();
}
function openPort(name){
 const port=[...$("ports").querySelectorAll("button")].find(button=>button.dataset.interface===name);
 if(!port)return;
 if(port.getAttribute("aria-expanded")!=="true")port.click();
 focusEvidence($("inspector"),"start");
}
function operationalFindings(d){
 const findings=[...(d.findings||[])].sort((a,b)=>Number(b.severity==="CRITICAL")-Number(a.severity==="CRITICAL"));
 return findings.length?findings.map(a=>{
  const el=node("article",undefined,"finding "+status(a.severity));
  const policy=a.threshold, expected=typeof policy==="string"||Array.isArray(policy)?policy:policy?.expected??policy?.target;
  const values=node("div",undefined,"finding-values");
  values.append(metric("Observed",evidence(a.observed)),metric("Expected",evidence(expected)),metric("Policy",evidence(policy)));
  const heading=metricLabel(a.metric)+(a.subject?" · "+a.subject:"");
  el.append(node("h3",a.severity+" · "+heading),values,node("p",a.reason));
  const alarm=a.metric.startsWith("active_alarm_");
  const port=d.ports.some(p=>p.name===a.subject);
  const next=alarm?"Review the underlying device alarms and confirm affected services before assigning impact.":
    port?"Inspect the interface state, expected role and comparable counters before escalating.":a.action;
  if(next)el.append(node("p","Next check: "+next));
  const source=(a.source||[]).join(", ")||"Unknown";
  el.append(node("p","Evidence: "+source+" · completeness: "+evidence(a.completeness),"muted"));
  if(port){
   const button=node("button","Inspect interface");button.type="button";
   button.addEventListener("click",()=>openPort(a.subject));el.append(button);
  }else if(alarm){
   const link=node("a","Review device alarms");link.href="#alarms";el.append(link);
  }
  return el;
 }):[node("p","No confirmed warning or critical assessment in this capture.")];
}
const metricLabels={
 cpu:"CPU utilization",memory:"Memory utilization",flash:"Storage utilization",hardware:"Hardware status",
 hardware_component:"Hardware component",fan_redundancy:"Cooling redundancy",power_redundancy:"Power supply redundancy",
 temperature:"Temperature",interface_state:"Interface state",interface_rx_utilization:"Inbound utilization",
 interface_tx_utilization:"Outbound utilization",crc_increase:"Input CRC increase",error_increase:"Interface error increase",
 lacp_members:"Active LACP members",mlag_dad:"Dual-active detection",mlag_peer_link:"Peer-link",mlag_heartbeat:"Heartbeat",
 snmp_versions:"SNMP versions",snmp_trap_targets:"Configured trap targets",snmp_error_increase:"SNMP error increase",
 active_alarm_severity:"Active alarm severity",active_alarm_classification:"Alarm classification"
};
const metricLabel=key=>metricLabels[key]||String(key).replace(/_/g," ").replace(/^./,ch=>ch.toUpperCase());
const timestampFormat=new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"medium",timeZone:"UTC"});
const localTimeFormat=new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"medium"});
function formatTime(value,basis){
 if(!value)return "Unknown";
 if(basis==="device clock")return value.replace("T"," ")+" (device time, zone unknown)";
 const millis=Date.parse(value);
 if(!Number.isFinite(millis))return "Unknown";
 const utc=timestampFormat.format(millis)+" UTC";
 return basis==="dual"?localTimeFormat.format(millis)+" local · "+utc:utc;
}
function portGroup(port,isPrivate){
 const speed=port.name.match(/^(100GE|40GE|25GE|10GE|XGE|GE)\d+\/\d+\/\d+$/i)?.[1]?.toUpperCase();
 if(speed&&(!isPrivate||port.kind==="physical"))return speed;
 if(!isPrivate)return port.name.match(/^[A-Za-z0-9-]+(?=\d+\/)/)?.[0]||(port.name.includes("/")?port.name.split("/")[0]:"Interfaces");
 return {physical:"Other physical ports",management:"Management",logical:"Logical interfaces",aggregate:"Aggregates",
         virtual:"Virtual interfaces",unknown:"Unclassified interfaces"}[port.kind]||"Unclassified interfaces";
}
function compactPort(port,kind){
 const suffix=port.name.match(/\d+(?:\.\d+)?$/)?.[0];
 if(!suffix)return port.name;
 return kind==="aggregate"?"LAG "+suffix:kind==="virtual"?"#"+suffix:suffix;
}

function demoInterfaceAssessment(p){
 const role=p.intent?.role||"unknown",admin=p.adminStatus||"unknown",oper=p.operStatus||p.state||"unknown",protocol=p.protocolStatus||"unknown";
 let label="State unverified",health="UNKNOWN",kind="unknown",reason="Administrative or intended state not established.";
 if(admin==="down"&&oper==="up"){label="Conflicting state";reason="Administrative down conflicts with operational up."}
 else if(oper==="error-down"){label="Protective error-down";health="CRITICAL";kind="fault";reason="Protective shutdown observed; confirm cause."}
 else if(admin==="down"&&oper==="down"){label="Administratively down";kind="disabled";health=role==="active"?"CRITICAL":["unused","reserved","decommissioned"].includes(role)?"NORMAL":"UNKNOWN";reason=role==="active"?"Required active interface is disabled.":"Administrative disablement observed; availability depends on intent."}
 else if(admin==="up"&&oper==="down"){label="Enabled / link down";kind="disconnected";health=role==="active"?"CRITICAL":["unused","reserved","decommissioned"].includes(role)?"NORMAL":"UNKNOWN";reason=role==="active"?"Required active interface is down.":role==="standby"?"Verify standby redundancy design.":"Down alone does not establish a fault."}
 else if(admin==="up"&&oper==="up"){label="Enabled / link up";kind="up";health=protocol==="down"&&role==="active"?"CRITICAL":protocol==="up"&&role==="active"?"NORMAL":"UNKNOWN";reason=protocol==="down"?"Physical link up; protocol down.":"Link evidence does not establish end-to-end service health."}
 else if(oper==="down"){label="Down / admin unknown";kind="unknown";}
 else if(oper==="up"){label="Up / admin unknown";kind="up";}
 return {role,admin,oper,protocol,label,health,kind,reason};
}

function chassisGroup(device,port){
 const name=port.name;
 if(/X690-48x-2q-4c/i.test(device.model)&&/^\d+$/.test(name)){
  const n=Number(name);
  if(n>=1&&n<=48)return "Front ports 1–48";
  if([49,53,57,61,65,69].includes(n))return "Additional ports";
 }
 if(!/CE6863/i.test(device.model)&&/^(?:[A-Za-z-]+)\d+\/\d+\/\d+(?:\/\d+)?$/.test(name)&&port.kind!=="logical"&&port.kind!=="virtual"){
  const m=name.match(/^[A-Za-z-]+(\d+\/\d+)\//);if(m)return "Interface bank "+m[1];
 }
 return portGroup(port,device.private);
}
function renderPorts(device){
 const groups=new Map();
 for(const port of device.ports){
  const group=chassisGroup(device,port);
  if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push(port);
 }
 const order=["25GE","100GE","Management","Aggregates","Logical interfaces","Virtual interfaces"];
 const rank=key=>order.includes(key)?order.indexOf(key):order.length;
 const sorted=[...groups].sort(([a],[b])=>rank(a)-rank(b)||a.localeCompare(b,undefined,{numeric:true}));
 const legend=node("div",undefined,"port-legend");
 legend.append(node("span","● Up","link-up"),node("span","● Down","link-down"),node("span","● Unknown state","link-unknown"),node("span","Dotted border = unknown health"),
               node("span","Link state is not a fault verdict."));
 if(!device.private){
 legend.append(node("span","A↓ administratively down","demo-admin-down"),node("span","L↓ enabled / link down","demo-oper-down"),node("span","E↓ protective error-down","demo-error-down"),node("span","? admin unknown","muted"));
 const summary=node("div",undefined,"finding-values");const kinds=[["disabled","Admin down"],["disconnected","Enabled / down"],["fault","Error-down"],["up","Link up"],["unknown","Other / unknown"]];
 for(const [kind,label] of kinds)summary.append(metric(label,device.ports.filter(p=>demoInterfaceAssessment(p).kind===kind).length));
 legend.prepend(summary);
 }
 const cards=sorted.map(([key,ports])=>{
  const group=node("div",undefined,"port-group"),grid=node("div",undefined,"port-bank");
  const extreme=key==="Front ports 1–48";
  const bank=key==="25GE"||extreme?48:key==="100GE"?6:0;
  const paired=extreme||(bank&&/CE6863/i.test(device.model)&&ports.every(port=>{
   const match=port.name.match(new RegExp("^"+key+"1/0/([0-9]+)$"));
   return match&&Number(match[1])>=1&&Number(match[1])<=bank;
  }));
  group.classList.add(key==="25GE"||extreme?"chassis-25ge":key==="100GE"?"chassis-100ge":"chassis-other");
  group.append(node("h3",key+" · "+ports.length+" interfaces"),grid);
  if(paired){
   grid.classList.add("paired-bank",key==="100GE"?"bank-100ge":"bank-25ge");
   grid.setAttribute("aria-label",key+" port bank");
   grid.tabIndex=0;
   group.append(node("small","Odd above even · illustrative numbering; physical orientation unverified","muted"));
  }
  for(const port of ports.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))){
   const physical=port.physical??port.state;
   const link=physical==="up"?"up":["down","administratively down","error down","shutdown","*down"].includes(physical)?"down":"unknown";
   const button=node("button",compactPort(port,port.kind),"port "+status(port.health)+" link-"+link);
   button.type="button";button.dataset.interface=port.name;button.title=port.name+" · "+evidence(physical)+" · "+status(port.health);
   button.setAttribute("aria-label",button.title);
   if(paired){
    const n=Number(port.name.split("/").at(-1)),pair=node("span",n%2?"▲":"▼","port-direction");
    pair.setAttribute("aria-hidden","true");button.prepend(pair);
    button.classList.add("pair-"+Math.ceil(n/2),n%2?"odd-port":"even-port");
   }
   if(!device.private){
 const a=demoInterfaceAssessment(port);button.classList.add("demo-state-"+a.kind);button.title=port.name+" · "+a.label+" · role "+a.role+" · reported health "+status(port.health);button.setAttribute("aria-label",button.title);
 button.append(node("small",({disabled:"A↓",disconnected:"L↓",fault:"E↓",up:a.admin==="unknown"?"U?":"UP",unknown:"?"})[a.kind]));
 }else button.append(node("small",link==="unknown"?"?":link));
   button.setAttribute("aria-expanded","false");button.setAttribute("aria-controls","inspector");
   button.addEventListener("click",()=>inspect(port,button));grid.append(button);
  }
  return group;
 });
 $("ports").replaceChildren(...cards,legend);
}
let inspectedDevice;

/* Synthetic assessment policy; not vendor-certified or a service outage detector. */
const demoSeverityRank={CRITICAL:3,WARNING:2,UNKNOWN:1,NORMAL:0};
function syntheticStamp(d){
 const v=d?.collectedAt;
 return typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v?v:null;
}
function previousSyntheticDevice(d,rows,selected){
 const stamp=syntheticStamp(d);
 if(!stamp||!selected)return null;
 if(rows.some(r=>r.id!==selected&&r.data.devices.some(x=>x.id===d.id&&x.model===d.model&&x.name===d.name&&syntheticStamp(x)===stamp)))return null;
 const candidates=rows.filter(r=>r.id!==selected).flatMap(r=>r.data.devices.filter(x=>x.id===d.id&&x.model===d.model&&x.name===d.name).map(device=>({device,row:r,stamp:syntheticStamp(device)}))).filter(x=>x.stamp&&x.stamp<stamp).sort((a,b)=>b.stamp.localeCompare(a.stamp));
 if(!candidates.length||candidates[1]?.stamp===candidates[0].stamp)return null;
 return candidates[0];
}

function demoAlarmKey(a){
 // Explicit occurrence identity takes precedence; scoped to the affected interface.
 if(typeof a.alarmId==="string"&&a.alarmId.trim())return JSON.stringify([a.interface,"id",a.alarmId]);
 // Narrow compatibility rule for the two existing fictional maintenance alarm texts.
 const legacy=/^Synthetic maintenance (?:link flapping; protective error-down|interface remains in protective error-down)$/i;
 if(legacy.test(a.message))return JSON.stringify([a.interface,"legacy","maintenance-error-down"]);
 return JSON.stringify([a.interface,"message",a.message]);
}
function compareDemoAlarms(before,after){
 const old=new Map(),current=new Map();
 for(const [list,map] of [[before,old],[after,current]])for(const a of list){
  const k=demoAlarmKey(a);if(!map.has(k))map.set(k,[]);map.get(k).push(a);
 }
 const result={newAlarms:[],persistent:[],absent:[],ambiguous:[]};
 for(const k of new Set([...old.keys(),...current.keys()])){
  const a=old.get(k)||[],b=current.get(k)||[];
  if(a.length>1||b.length>1){result.ambiguous.push(...b,...(!b.length?a:[]));continue}
  if(a.length&&b.length)result.persistent.push(b[0]);
  else if(b.length)result.newAlarms.push(b[0]);
  else result.absent.push(a[0]);
 }
 return result;
}

function syntheticComparison(d,prior){
 if(!prior)return null;
 const before=prior.device,oldPorts=new Map(before.ports.map(p=>[p.name,p]));
 const ports=d.ports.map(p=>{
  const old=oldPorts.get(p.name);
  if(!old||old.capacityMbps!==p.capacityMbps)return null;
  const delta=demoCounterIncrease(old,p,"crc");
  return {name:p.name,oldState:old.state,state:p.state,crcBefore:old.crc,crc:p.crc,delta,oldRx:old.rxMbps,rx:p.rxMbps,counterChanges:Object.fromEntries(demoCounterKeys.map(key=>[key,demoCounterIncrease(old,p,key)]))};
 }).filter(Boolean);
 const lifecycle=compareDemoAlarms(before.alarms,d.alarms);
 const delta=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?a-b:null;
 return {prior,ports,cpu:delta(d.cpu,before.cpu),memory:delta(d.memory,before.memory),
  ...lifecycle};
}
function syntheticFindings(d,comparison){
 const out=[],add=(severity,title,resource,observed,expected,action,source,alarms=[],port=null)=>{
  out.push({severity,title,resource,observed,expected,action,source,alarms,port});
 };
 for(const [label,value] of [["CPU",d.cpu],["Memory",d.memory]]){
  if(!Number.isFinite(value))continue;
  if(value>=80)add(value>=95?"CRITICAL":"WARNING",label+" utilization elevated",d.name,value+"%","Below 80% · demo policy","Check resource consumers and compare sustained utilization.","Synthetic resource reading");
 }
 for(const p of d.ports){
  const alarms=d.alarms.filter(a=>a.interface===p.name);
  const change=comparison?.ports.find(x=>x.name===p.name);
  const a=demoInterfaceAssessment(p);
  const reasons=[];
  const addedCounters=Object.entries(change?.counterChanges||{}).filter(([key,v])=>key!=="crc"&&v>0);
  if(addedCounters.length)reasons.push(...addedCounters.map(([key,v])=>v+" new "+key));
  if(a.health==="CRITICAL")reasons.push(a.reason);
  if(["CRITICAL","WARNING"].includes(p.health))reasons.push("Reported health "+p.health);
  if(p.state==="down")reasons.push("Link down");
  if(change?.delta>0)reasons.push(change.delta+" new CRC errors");
  const utilization=Math.max(p.rxMbps,p.txMbps)/p.capacityMbps*100;
  if(utilization>=90)reasons.push(utilization.toFixed(1)+"% directional utilization");
  if(!alarms.length&&a.health!=="CRITICAL"&&!["CRITICAL","WARNING"].includes(p.health)&&!(change?.delta>0)&&!addedCounters.length&&utilization<90)continue;
  const severity=[p.health,a.health==="CRITICAL"?"CRITICAL":"NORMAL",...alarms.map(a=>a.severity),change?.delta>0||addedCounters.length||utilization>=90?"WARNING":"NORMAL"].sort((a,b)=>(demoSeverityRank[b]||0)-(demoSeverityRank[a]||0))[0];
  const title=alarms.length?"Interface alarm group":change?.delta>0?"Increasing CRC counter":addedCounters.length?"Increasing error/discard counters":utilization>=90?"High bandwidth utilization":"Interface health concern";
  const action=addedCounters.length?"Review error and discard direction, congestion and queue evidence; compare the next capture.":change?.delta>0?"Inspect both link endpoints, optics and cabling; compare subsequent CRC counters.":p.state==="down"?"Confirm intended state and remote connectivity before recovery.":utilization>=90?"Review traffic demand, capacity and sustained utilization.":"Inspect interface evidence and associated alarms.";
  add(severity,title,p.name,[...reasons,...alarms.map(a=>a.message)].join(" · ")||"Alarm observed","Role: "+a.role+" · service impact unverified",action,"Synthetic interface and alarm evidence"+(change?.delta>0||addedCounters.length?" · ordered capture comparison":""),alarms,p.name);
 }
 for(const t of d.sensors||[]){
  if(t.celsius>=t.warning)add(t.celsius>=t.critical?"CRITICAL":"WARNING","Temperature threshold exceeded",t.name,t.celsius+" °C","Warning "+t.warning+" °C; critical "+t.critical+" °C","Review cooling, airflow and sensor history.","Synthetic sensor thresholds");
 }
 for(const h of d.hardware){
  if(["CRITICAL","WARNING"].includes(h.state))add(h.state,"Hardware concern",h.name,h.state,"NORMAL","Inspect component status and redundancy.","Synthetic hardware state");
 }
 const red=demoRedundancy(d);
 for(const g of red.groups)if(["WARNING","CRITICAL"].includes(g.state))add(g.state,"LACP capacity concern",g.name,g.selectedCount+"/"+g.expectedCount+" expected members selected","All expected active members selected","Verify expected members, local and remote LACP state, and capacity demand.","Synthetic aggregate evidence; service impact unknown");
 for(const [k,v] of Object.entries(red.mlag==="present"?d.topology?.links||{}:{})){
  if(["WARNING","CRITICAL","UNKNOWN"].includes(v))add(v,"Redundancy evidence: "+metricLabel(k),d.name,v,"NORMAL if applicable","Verify peer, member links and operational evidence; do not infer service outage.","Synthetic topology evidence");
 }
 for(const svc of demoServiceAssessment(d))if(["WARNING","CRITICAL"].includes(svc.state))add(svc.state,"Modeled service path concern",svc.name,svc.label+" · "+svc.available+"/"+svc.paths.length+" paths available","Minimum "+svc.minAvailablePaths+" available paths","Confirm remote connectivity, shared failure domains and service probes before declaring an outage.","Explicit synthetic service dependencies");
 return out.sort((a,b)=>(demoSeverityRank[b.severity]||0)-(demoSeverityRank[a.severity]||0));
}
function renderSyntheticFindings(d,comparison){
 const findings=syntheticFindings(d,comparison);
 if(!findings.length)return [node("p","No warning or critical findings under the demo policy. Missing evidence is not a health confirmation.")];
 return findings.map(f=>{
  const el=node("article",undefined,"finding "+f.severity),values=node("div",undefined,"finding-values");
  values.append(metric("Affected resource",f.resource),metric("Observed",f.observed),metric("Expected / policy",f.expected));
  el.append(node("h3",f.severity+" · "+f.title),values,node("p","Next check: "+f.action),node("p","Evidence: "+f.source+" · Service impact unverified","muted"));
  if(f.alarms.length){const details=node("details");details.append(node("summary",f.alarms.length+" associated alarm record(s)"));for(const a of f.alarms)details.append(node("p",a.severity+" · "+a.message));el.append(details)}
  if(f.port){const btn=node("button","Inspect interface");btn.type="button";btn.addEventListener("click",()=>openPort(f.port));el.append(btn)}
  return el;
 });
}
function renderSyntheticComparison(root,d,c){
 const section=node("div",undefined,"finding comparison-panel");
 section.append(node("h3","Changes since previous capture"));
 if(!c){section.append(node("p","No unambiguous earlier capture with the same device identity and valid collection timestamp. Import time is not used as evidence time.","muted"));root.append(section);return}
 const old=c.prior.device,fmt=v=>v===null?"Unknown":(v>0?"+":"")+v+" pp";
 section.append(node("p","Compared with "+c.prior.row.filename+" · "+formatTime(c.prior.stamp,"dual"),"muted"));
 const values=node("div",undefined,"finding-values");
 values.append(metric("CPU change",fmt(c.cpu)),metric("Memory change",fmt(c.memory)),metric("Alarm records",old.alarms.length+" → "+d.alarms.length),metric("New / persistent / not observed",c.newAlarms.length+" / "+c.persistent.length+" / "+c.absent.length));
 section.append(values);
 if(c.ambiguous.length)section.append(node("p",c.ambiguous.length+" alarm records have ambiguous identities; excluded from lifecycle counts.","muted"));
 const changes=c.ports.filter(p=>p.delta===null||p.delta>0||p.oldState!==p.state||Object.values(p.counterChanges||{}).some(v=>v>0));
 const details=node("details");details.append(node("summary",changes.length+" interface counter or state changes"));
 for(const p of changes)details.append(node("p",p.name+" · "+p.oldState+" → "+p.state+" · CRC "+p.crcBefore+" → "+p.crc+" · "+(p.delta===null?"Reset/wrap possible; increase unknown":"Increase "+p.delta)+" · "+Object.entries(p.counterChanges||{}).filter(([key])=>key!=="crc").map(([key,v])=>key+": "+(v===null?"Unknown":v)).join(" · ")));
 if(!changes.length)details.append(node("p","No CRC increases or state changes among comparable interfaces."));
 section.append(details);
 const alarmDetails=node("details");alarmDetails.append(node("summary","Alarm lifecycle comparison"));
 for(const [label,items] of [["New",c.newAlarms],["Persistent",c.persistent],["Not observed",c.absent],["Ambiguous identity",c.ambiguous]])for(const a of items)alarmDetails.append(node("p",label+" · "+a.interface+" · "+a.message));
 section.append(alarmDetails,node("p","Not observed does not prove clearance. CRC differences are counter changes, not rates; lower counters are treated as unknown.","muted"));root.append(section);
}



function demoRedundancy(d){
 const r=d.redundancy||{}, applicability=(key,positive)=>r[key]?.configured===false?(positive?"unknown":"absent"):positive||r[key]?.configured===true?"present":"unknown";
 const mlag=applicability("mlag",!!d.topology),groups=r.lacp?.groups||[],stpPorts=r.stp?.ports||[];
 const lacp=applicability("lacp",groups.length>0),stp=applicability("stp",stpPorts.length>0);
 const assessments=groups.map(g=>{
  const expected=g.members.filter(m=>m.expected),known=expected.filter(m=>m.state!=="Unknown"),selected=expected.filter(m=>m.state==="Selected"),unknown=expected.length-known.length;
  const planned=expected.reduce((n,m)=>n+m.capacityMbps,0),available=selected.reduce((n,m)=>n+m.capacityMbps,0);
  const state=!expected.length?"UNKNOWN":selected.length===0&&!unknown?"CRITICAL":known.some(m=>m.state==="Unselected")?"WARNING":unknown?"UNKNOWN":"NORMAL";
  return {...g,state,planned,available,unknown,expectedCount:expected.length,selectedCount:selected.length};
 });
 return {mlag,lacp,stp,groups:assessments,stpPorts};
}

function demoVlanDependencies(d){
 const groups=new Map(demoRedundancy(d).groups.map(g=>[g.name,g]));
 return (d.vlanDependencies||[]).map(v=>{
  const paths=v.aggregates.map(name=>{const g=groups.get(name);return {name,state:g?.state??"UNKNOWN",planned:g?.planned??null,available:g?.available??null,unknown:g?.unknown??null}});
  const state=paths.some(p=>p.state==="CRITICAL")?"CRITICAL":paths.some(p=>p.state==="WARNING")?"WARNING":paths.some(p=>p.state==="UNKNOWN")?"UNKNOWN":"NORMAL";
  return {...v,paths,state};
 });
}
function renderVlanDependencies(root,d){
 const rows=demoVlanDependencies(d);
 const panel=node("article",undefined,"finding vlan-dependencies");
 panel.append(node("h3","VLAN and LACP dependencies"),node("p","Documented synthetic VLAN assignments, correlated with observed local aggregate membership. VLAN forwarding and remote service availability are not established.","muted"));
 if(!rows.length){panel.append(node("p","No approved VLAN-to-aggregate mapping supplied.","muted"));root.append(panel);return}
 const groups=[...new Set(rows.flatMap(r=>r.aggregates))],scroll=node("div",undefined,"vlan-matrix-scroll"),table=node("table"),head=node("tr");
 for(const title of ["Traffic / VLAN","Tagging",...groups,"Local path concern"])head.append(node("th",title));table.append(head);
 for(const v of rows){
  const tr=node("tr");tr.append(node("td",v.name+" · VLAN "+v.vlanId),node("td",v.tagging));
  for(const name of groups){const path=v.paths.find(p=>p.name===name),td=node("td");if(path){const button=node("button",path.state,"vlan-path "+path.state);button.type="button";button.title="View "+name+" aggregate evidence";button.addEventListener("click",()=>{const card=[...root.querySelectorAll("[data-lacp-group]")].find(e=>e.dataset.lacpGroup===name);focusEvidence(card)});td.append(button)}else td.textContent="—";tr.append(td)}
  tr.append(node("td",v.state,v.state));table.append(tr);
 }
 scroll.append(table);panel.append(scroll,node("p","Status is the highest concern among mapped local aggregates, not a VLAN outage verdict. Alternative paths, tagging, STP and remote forwarding require verification.","muted"));root.append(panel);
}

function renderRedundancySummary(root,d,r){
 const labels={present:"Detected",absent:"NOT APPLICABLE",unknown:"UNKNOWN"},summary=node("div",undefined,"finding-values");
 for(const [name,key] of [["M-LAG / DFS","mlag"],["LACP / link aggregation","lacp"],["Spanning Tree","stp"]])summary.append(metric(name,labels[r[key]],r[key]==="unknown"?"UNKNOWN":undefined));
 root.append(summary,node("p","Detection is based on explicit synthetic evidence, not device model or missing fields. Multiple technologies can coexist.","muted"));
 if(r.mlag==="absent")root.append(node("p","M-LAG explicitly not configured. DAD, peer-link and heartbeat checks are not applicable."));
 if(r.mlag==="unknown")root.append(node("p","M-LAG applicability unknown; no peer relationship is inferred.","muted"));
 for(const g of r.groups){
  const card=node("article",undefined,"finding "+g.state);card.dataset.lacpGroup=g.name;card.append(osiHeading("h3","LACP · "+g.name+" · "+g.state,[2]));
  const values=node("div",undefined,"finding-values");values.append(metric("Expected members",g.expectedCount),metric("Selected expected members",g.selectedCount),metric("Confirmed selected capacity / expected",rate(g.available)+" / "+rate(g.planned)));card.append(values);
  const bank=node("div",undefined,"lacp-members");for(const m of g.members){const tile=node("div",undefined,"member "+(m.state==="Selected"?"NORMAL":m.state==="Unknown"?"UNKNOWN":m.expected?"WARNING":"NORMAL"));tile.append(node("strong",m.port),node("span",m.state+" · "+rate(m.capacityMbps)),node("small",m.expected?"Expected active":"Not required active"));bank.append(tile)}card.append(bank,node("p","Expected capacity not confirmed selected: "+(g.planned?((g.planned-g.available)/g.planned*100).toFixed(1)+"%":"Unknown")+" · Unknown members: "+g.unknown+". Selected capacity is nominal, not measured throughput or service availability.","muted"));root.append(card);
 }
 renderVlanDependencies(root,d);
 if(r.stp==="present"){
  const card=node("article",undefined,"finding");card.append(osiHeading("h3","Spanning Tree · observed port roles",[2]));
  if(!r.stpPorts.length)card.append(node("p","Configured; operational port evidence missing.","muted"));
  const bank=node("div",undefined,"lacp-members");for(const p of r.stpPorts){const tile=node("div",undefined,"member "+(p.state==="forwarding"?"NORMAL":p.state==="discarding"&&["alternate","backup"].includes(p.role)?"NORMAL":"UNKNOWN"));tile.append(node("strong",p.port),node("span",p.role+" · "+p.state));bank.append(tile)}card.append(bank,node("p","Alternate/discarding is a normal loop-prevention behavior; no remote endpoint or end-to-end reachability is inferred.","muted"));root.append(card);
 }
}


function demoServiceAssessment(d){
 const ports=new Map(d.ports.map(p=>[p.name,p])),groups=new Map(demoRedundancy(d).groups.map(g=>[g.name,g])),stp=new Map((d.redundancy?.stp?.ports||[]).map(p=>[p.port,p]));
 function portState(p){
  if(!p)return "unknown";
  const a=demoInterfaceAssessment(p),span=stp.get(p.name);
  if(a.admin==="down"&&a.oper==="up")return "unknown";
  if(a.admin==="down"||["down","error-down"].includes(a.oper)||a.protocol==="down")return "unavailable";
  if(span?.state==="discarding")return "standby";
  if(span&&span.state!=="forwarding")return "unknown";
  return a.admin==="up"&&a.oper==="up"&&a.protocol==="up"?"available":"unknown";
 }
 return (d.services||[]).map(service=>{
  const paths=service.paths.map(path=>{
   const resources=path.resources.map(r=>{
    if(r.kind==="interface")return {...r,state:portState(ports.get(r.name))};
    const g=groups.get(r.name);
    if(!g)return {...r,state:"unknown"};
    const members=g.members.filter(m=>m.expected),observed=members.map(m=>m.state==="Unselected"?"unavailable":m.state==="Unknown"?"unknown":portState(ports.get(m.port)));
    const state=observed.includes("available")?"available":!observed.length||observed.includes("unknown")?"unknown":observed.includes("standby")?"standby":"unavailable";
    return {...r,state,degraded:g.state==="WARNING"||g.state==="CRITICAL"||observed.includes("unavailable")};
   });
   const state=resources.some(r=>r.state==="unavailable")?"unavailable":resources.some(r=>r.state==="unknown")?"unknown":resources.some(r=>r.state==="standby")?"standby":"available";
   return {...path,resources,state,degraded:resources.some(r=>r.degraded)};
  });
  const available=paths.filter(p=>p.state==="available").length,unknown=paths.filter(p=>p.state==="unknown").length,standby=paths.filter(p=>p.state==="standby").length,failed=paths.filter(p=>p.state==="unavailable").length;
  let state="UNKNOWN",label="Insufficient path evidence";
  if(available>=service.minAvailablePaths){
   if(failed||paths.some(p=>p.degraded)){state="WARNING";label="Potential redundancy or capacity loss"}
   else if(unknown){label="Available paths observed; redundancy unverified"}
   else if(standby){label="Available path observed; standby failover unverified"}
   else{state="NORMAL";label="Modeled local paths available"}
  }else if(available+unknown+standby<service.minAvailablePaths){state="CRITICAL";label="Potential service impact — insufficient available paths"}
  return {...service,paths,available,unknown,standby,failed,state,label};
 });
}
function renderDemoServices(d){
 const root=$("service-impact-list"),services=demoServiceAssessment(d);
 if(!services.length){root.replaceChildren(node("p","Service impact unknown: no explicit service-to-resource dependencies supplied.","muted"));return}
 const totals=node("div",undefined,"finding-values health-summary");
 for(const [state,label] of [["NORMAL","Paths available"],["WARNING","Potential degradation"],["CRITICAL","Potential impact"],["UNKNOWN","Unverified"]])totals.append(metric(label,services.filter(s=>s.state===state).length,state));
 root.replaceChildren(totals);
 for(const service of services){
  const card=node("article",undefined,"finding "+service.state);card.append(node("h3",service.name+" · "+service.label),node("p",service.available+"/"+service.paths.length+" modeled paths available; minimum "+service.minAvailablePaths+" · End-to-end service unverified.","muted"));
  const paths=node("div",undefined,"service-path-grid");
  for(const path of service.paths){
   const cls=({available:"NORMAL",unavailable:"CRITICAL",standby:"WARNING",unknown:"UNKNOWN"})[path.state],tile=node("div",undefined,"service-path "+cls);
   tile.append(node("strong",path.name+" · "+path.state.toUpperCase()));
   for(const r of path.resources){
    const row=node("div",undefined,"service-resource"),button=node(r.kind==="interface"?"button":"span",r.name);if(r.kind==="interface"){button.type="button";button.addEventListener("click",()=>openPort(r.name))}
    row.append(button,node("span",r.state," "+({available:"NORMAL",unavailable:"CRITICAL",standby:"WARNING",unknown:"UNKNOWN"})[r.state]));tile.append(row);
   }paths.append(tile);
  }
  card.append(paths,node("p","Local synthetic dependencies only. Shared failure domains, remote connectivity, traffic forwarding and actual customer impact require independent verification.","muted"));root.append(card);
 }
}

function demoHealthChecks(d,c){
 const rows=[],add=(name,state,observed,expected,source,reason)=>rows.push({name,state,observed,expected,source,reason});
 for(const [name,value] of [["CPU",d.cpu],["Memory",d.memory],["Storage",d.storage]])add(name,Number.isFinite(value)?value>=95?"CRITICAL":value>=80?"WARNING":"NORMAL":"UNKNOWN",Number.isFinite(value)?value+"%":"Unavailable","Below 80%; critical at 95%","Synthetic resource reading","Illustrative threshold; not vendor-certified.");
 for(const [label,pattern] of [["Power supplies",/^(PSU|Power|PWR)/i],["Cooling fans",/^Fan/i]]){
  const items=d.hardware.filter(h=>pattern.test(h.name));
  const state=!items.length?"UNKNOWN":items.some(h=>h.state==="CRITICAL")?"CRITICAL":items.some(h=>h.state==="WARNING")?"WARNING":items.some(h=>h.state!=="NORMAL")?"UNKNOWN":"NORMAL";
  add(label,state,items.length?items.filter(h=>h.state==="NORMAL").length+"/"+items.length+" reported normal":"No evidence","All observed components normal","Synthetic hardware inventory","Installed component count and independent redundancy not verified.");
 }
 const sensors=d.sensors||[];
 if(!sensors.length)add("Temperature","UNKNOWN","Unavailable","Sensor-specific limits","Synthetic sensor inventory","No sensor samples.");
 for(const t of sensors)add("Temperature · "+t.name,t.celsius>=t.critical?"CRITICAL":t.celsius>=t.warning?"WARNING":"NORMAL",t.celsius+" °C","Warning "+t.warning+" °C; critical "+t.critical+" °C","Synthetic sensor reading","Compared with fixture thresholds.");
 const ports=d.ports.map(demoInterfaceAssessment),active=ports.filter(p=>p.role==="active"),fail=active.filter(p=>p.health==="CRITICAL").length,unknown=active.filter(p=>p.health==="UNKNOWN").length,unclassified=ports.filter(p=>p.role==="unknown").length;
 add("Required active interfaces",fail?"CRITICAL":!active.length||unknown||unclassified?"UNKNOWN":"NORMAL",active.length+" active · "+fail+" failed · "+unknown+" unknown · "+unclassified+" unclassified","Active links and protocol available","Synthetic interface intent and state","Does not establish end-to-end reachability.");
 const comparable=c?.ports||[],resets=comparable.filter(p=>p.delta===null).length,increase=comparable.reduce((n,p)=>n+(p.delta??0),0);
 add("CRC counter increases",increase>0?"WARNING":!comparable.length||resets||comparable.length!==d.ports.length?"UNKNOWN":"NORMAL",comparable.length?increase+" observed increase · "+resets+" reset/unknown · "+comparable.length+"/"+d.ports.length+" matched":"No comparable earlier capture","No additional CRC errors","Ordered synthetic capture comparison","Resets and unmatched ports prevent a full pass.");
 const redundancy=demoRedundancy(d);
 for(const [key,label] of [["peerLink","M-LAG peer-link"],["heartbeat","M-LAG heartbeat"],["dad","Dual-active detection"]])add(label,redundancy.mlag==="absent"?"NA":redundancy.mlag==="present"?d.topology?.links?.[key]||"UNKNOWN":"UNKNOWN",redundancy.mlag==="absent"?"Not configured":d.topology?.links?.[key]||"Unavailable","Normal when applicable","Synthetic topology evidence","Independent peer verification not performed.");
 if(redundancy.lacp!=="present"||!redundancy.groups.length)add("LACP applicability",redundancy.lacp==="absent"?"NA":"UNKNOWN",redundancy.lacp,"Explicit group and member evidence","Synthetic configuration","Absence of records alone is not proof of absence.");
 for(const g of redundancy.groups)add("LACP · "+g.name,g.state,g.selectedCount+"/"+g.expectedCount+" expected members selected","All expected active members selected","Synthetic group membership","Service impact unverified.");
 add("STP evidence",redundancy.stp==="absent"?"NA":"UNKNOWN",redundancy.stpPorts.length?redundancy.stpPorts.length+" port roles observed":redundancy.stp,"Topology policy required","Synthetic STP evidence","Port roles alone do not validate the complete spanning tree.");
 const alarms=d.alarms||[];
 add("Active alarm records",alarms.some(a=>a.severity==="CRITICAL")?"CRITICAL":alarms.some(a=>a.severity==="WARNING")?"WARNING":alarms.some(a=>a.severity==="UNKNOWN")?"UNKNOWN":"NORMAL",alarms.length+" records","No warning or critical records","Synthetic alarm list","Not proof of service outage.");
 add("SNMP trap delivery","UNKNOWN","Not tested","Verified receipt and processing","No runtime evidence","Configured targets cannot prove delivery.");
 add("Service reachability","UNKNOWN","Not tested","End-to-end probe succeeds","No runtime evidence","Interface state alone cannot prove availability.");
 return rows;
}
function renderDemoHealthChecks(d,c){
 const root=$("health-checks-list"),rows=demoHealthChecks(d,c),summary=node("div",undefined,"finding-values health-summary");
 for(const [state,label] of [["NORMAL","Passed"],["WARNING","Warning"],["CRITICAL","Failed"],["UNKNOWN","Unknown"],["NA","Not applicable"]])summary.append(metric(label,rows.filter(r=>r.state===state).length,state));
 const filter=node("select"),label=node("label","Filter results ");
 for(const [value,title] of [["","All checks"],["NORMAL","Passed"],["WARNING","Warning"],["CRITICAL","Failed"],["UNKNOWN","Unknown"],["NA","Not applicable"]]){const o=node("option",title);o.value=value;filter.append(o)}label.append(filter);
 const list=node("div",undefined,"health-check-grid");
 function draw(){list.replaceChildren(...rows.filter(r=>!filter.value||r.state===filter.value).map(r=>{
  const el=node("article",undefined,"finding "+r.state);el.append(osiHeading("h3",r.name+" · "+({NORMAL:"PASS",WARNING:"WARNING",CRITICAL:"FAIL",UNKNOWN:"UNKNOWN",NA:"NOT APPLICABLE"})[r.state],osiLayers(r.name)),node("p","Observed: "+r.observed),node("p","Expected: "+r.expected),node("p","Evidence: "+r.source,"muted"),node("p",r.reason,"muted"));return el;
 }))}filter.addEventListener("change",draw);draw();root.replaceChildren(summary,label,list);
}
function demoTroubleshooting(d,p,c){
 const a=demoInterfaceAssessment(p),delta=c?.ports.find(x=>x.name===p.name)?.delta,alarms=d.alarms.filter(x=>x.interface===p.name),actions=[],causes=[];
 if(a.oper==="error-down"){causes.push("Protective shutdown observed; trigger requires confirmation.");actions.push("Review associated alarms and protective recovery policy before any recovery attempt.")}
 else if(a.oper==="down"){causes.push(a.role==="active"?"Required link unavailable; cause unverified.":"Down state may be intentional; confirm role and connection.");actions.push("Verify intended role, administrative state and remote endpoint.")}
 if(delta>0){causes.push("CRC counter increased; optics, cabling or signal quality are possible causes.");actions.push("Inspect both link endpoints and compare error counters over another interval.")}
 if(a.protocol==="down"&&a.oper==="up"){causes.push("Physical link up, protocol down; logical configuration or remote negotiation requires review.");actions.push("Check protocol and aggregation configuration at both ends.")}
 if(!actions.length)actions.push("Review interface state, counters and associated alarm evidence.");
 let commands=[];
 const safe=/^[A-Za-z0-9][A-Za-z0-9/.-]{0,63}$/.test(p.name);
 if(/Huawei/i.test(d.model))commands=["display interface brief",...(safe?["display interface "+p.name]:[]),"display alarm active","display error-down recovery"];
 else if(/Cisco/i.test(d.model))commands=["show interfaces status",...(safe?["show interfaces "+p.name]:[]),"show logging"];
 else if(/Extreme/i.test(d.model))commands=["show ports information","show ports statistics","show log"];
 return {causes,actions,commands,alarms,delta};
}
function renderDemoTroubleshooting(d,p,c){
 const info=demoTroubleshooting(d,p,c),panel=node("div",undefined,"inspector-troubleshooting");
 panel.append(osiHeading("h3","Troubleshooting guidance",[1,2]),node("p","Service impact: unknown · no end-to-end dependency evidence","muted"));
 for(const cause of info.causes)panel.append(node("p",cause));
 const list=node("ol");for(const action of info.actions)list.append(node("li",action));panel.append(list);
 if(info.alarms.length){const details=node("details");details.append(node("summary",info.alarms.length+" associated alarms"));for(const a of info.alarms)details.append(node("p",a.severity+" · "+a.message));panel.append(details)}
 if(info.commands.length){const pre=node("pre",info.commands.join("\n")),copy=node("button","Copy read-only commands");copy.type="button";copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(info.commands.join("\n"));copy.textContent="Copied"}catch{copy.textContent="Copy unavailable; select command text"}});panel.append(node("p","Suggested CLI commands · verify platform support","muted"),pre,copy)}
 return panel;
}



function demoDeviceVerdict(d,c){
 const rows=[],add=(domain,name,state,observed,section,port=null)=>rows.push({domain,name,state,observed,section,port});
 const worst=items=>items.reduce((a,b)=>demoSeverityRank[b]>demoSeverityRank[a]?b:a,"NORMAL");
 for(const p of d.ports){
  const a=demoInterfaceAssessment(p),change=c?.ports.find(x=>x.name===p.name),util=Math.max(p.rxMbps,p.txMbps)/p.capacityMbps*100;
  const increases=Object.entries(change?.counterChanges||{}).filter(([,v])=>v>0);
  const state=worst([status(p.health),a.health,util>=90||change?.delta>0||increases.length?"WARNING":"NORMAL"]);
  add("Interfaces",p.name,state,"Reported health "+status(p.health)+" · "+a.reason+" · Peak direction "+util.toFixed(1)+"%"+(increases.length?" · "+increases.map(([k,v])=>k+" +"+v).join(", "):""),"interfaces",p.name);
 }
 if(!d.ports.length)add("Interfaces","Interface inventory","UNKNOWN","No interfaces observed","interfaces");
 const checks=demoHealthChecks(d,c);
 for(const r of checks){
  let domain,section;
  if(["CPU","Memory","Storage"].includes(r.name)){domain="Resources";section="hardware"}
  else if(["Power supplies","Cooling fans"].includes(r.name)){domain="Hardware";section="hardware"}
  else if(r.name.startsWith("Temperature")){domain="Environment";section="hardware"}
  else if(/^(M-LAG|Dual-active|LACP|STP)/.test(r.name)){domain="Redundancy";section="topology"}
  else if(r.name==="CRC counter increases"){domain="Interfaces";section="history"}
  else continue;
  add(domain,r.name,r.state,r.observed+" · "+r.reason,section);
 }
 for(const h of d.hardware)add("Hardware",h.name,status(h.state),"Reported component state "+h.state,"hardware");
 for(const a of d.alarms)add("Alarms",a.message,status(a.severity),"Affected interface "+a.interface,"alarms");
 if(!d.alarms.length)add("Alarms","Alarm records","NORMAL","No records in synthetic fixture; not proof of complete collection","alarms");
 const domains=["Interfaces","Resources","Hardware","Environment","Redundancy","Alarms"].map(name=>{
  const all=rows.filter(r=>r.domain===name),applicable=all.filter(r=>r.state!=="NA");
  return {name,state:applicable.length?worst(applicable.map(r=>r.state)):all.length?"NA":"UNKNOWN",rows:all};
 });
 const state=worst(domains.filter(r=>r.state!=="NA").map(r=>r.state));
 return {state,domains,rows,unknown:rows.filter(r=>r.state==="UNKNOWN").length};
}
function showDeviceEvidence(assessment,domain=null){
 const root=$("findings-list"),state=domain?domain.state:assessment.state;
 root.querySelector(".overview-evidence")?.remove();
 const panel=node("article",undefined,"finding overview-evidence "+state);
 const rows=(domain?domain.rows:assessment.rows).filter(r=>r.state===state);
 panel.append(node("h3",state+" · "+(domain?domain.name:"Device verdict")+" supporting evidence"),node("p",rows.length+" matching assessment records. Service impact remains a separate assessment.","muted"));
 for(const r of rows){
  const row=node("div",undefined,"overview-evidence-row"),button=node("button",r.domain+" · "+r.name+" ↗");button.type="button";button.addEventListener("click",()=>r.port?openPort(r.port):focusEvidence($(r.section)));
  row.append(button,node("span",r.observed,"muted"));panel.append(row);
 }
 if(!rows.length)panel.append(node("p","No matching assessment evidence."));
 const close=node("button","Dismiss overview evidence");close.type="button";close.addEventListener("click",()=>{panel.remove();$("overview-verdict-link")?.focus()});panel.append(close);root.prepend(panel);focusEvidence(panel);
}

function overviewPortEvidence(d,state){
 return d.ports.filter(p=>status(p.health)===state);
}
function clearEvidenceHighlight(){
 document.querySelectorAll(".evidence-highlight").forEach(el=>el.classList.remove("evidence-highlight"));
 document.querySelectorAll(".evidence-location-label").forEach(el=>el.remove());
}
function focusEvidence(el,block="start"){
 if(!el)return;
 clearEvidenceHighlight();
 el.classList.add("evidence-highlight");
 const label=node("div","Selected evidence","evidence-location-label");
 el.prepend(label);
 if(!el.hasAttribute("tabindex"))el.tabIndex=-1;
 el.scrollIntoView({block});el.focus({preventScroll:true});
}
function showOverviewEvidence(d,state){
 const ports=overviewPortEvidence(d,state),root=$("findings-list");
 if(!root)return;
 root.querySelector(".overview-evidence")?.remove();
 const panel=node("article",undefined,"finding overview-evidence "+state);
 panel.append(node("h3",state+" · Overview port evidence"),node("p",ports.length+" interface(s) with reported "+state.toLowerCase()+" health. This is the basis of the port-only overview, not a complete device verdict.","muted"));
 for(const p of ports){
  const row=node("div",undefined,"overview-evidence-row"),button=node("button",p.name+" · Inspect interface");button.type="button";button.addEventListener("click",()=>openPort(p.name));
  const a=demoInterfaceAssessment(p);row.append(button,node("span",a.label+" · "+a.reason,"muted"));panel.append(row);
 }
 if(!ports.length)panel.append(node("p",d.ports.length?"No interfaces with this reported health status.":"No interface evidence available."));
 const close=node("button","Dismiss overview evidence");close.type="button";close.addEventListener("click",()=>{panel.remove();$("overview-verdict-link")?.focus()});panel.append(close);root.prepend(panel);focusEvidence(panel);
}
function overviewMetric(label,value,cls,action){
 const el=metric(label,value,cls),button=node("button",undefined,"overview-metric");
 button.type="button";button.append(...el.childNodes);button.setAttribute("aria-label",label+": "+value+". View supporting evidence");button.addEventListener("click",action);el.replaceChildren(button);return el;
}

function renderSharedNetworkTopology(){
 const root=$("network-topology");if(!root||!globalThis.NetAssureTopology)return;
 const operational=activeMode==="private";
 if(operational){root.replaceChildren();return}
 const devices=(dataset?.devices||[]).map(d=>({...(activeMode==="enterprise"?d:{}),id:d.id,name:d.name,collectedAt:d.collectedAt,ports:d.ports.map(p=>p.name),neighbors:(d.neighbors||[]).filter(n=>String(n.protocol).toUpperCase()==="LLDP").map(n=>({interface:n.local,device:n.name,port:n.remote}))}));
 if(!devices.length){root.replaceChildren(node("p","No captured topology evidence available.","muted"));return}
 NetAssureTopology.render(root,devices,id=>{const d=dataset?.devices.find(x=>x.id===id);if(d){$("device").value=id;render(d)}});
}


// Enterprise test mode reuses operational renderers, never synthetic assessment or history.
function enterpriseAdapter(p){
 if(!["FICTIONAL_ENTERPRISE_TEST","ENTERPRISE_OPERATIONAL_PROJECTION"].includes(p.classification))throw Error("Unsupported projection");
 return {classification:p.classification,devices:p.devices.map(d=>({...d,
 ports:d.ports.map(x=>({...x,kind:/^(?:Eth-Trunk|Port-channel|Bundle-Ether)\d+$/i.test(x.name)?"aggregate":/^(?:100GE|40GE|25GE|10GE|XGE|GE)\d+\/\d+\/\d+$/i.test(x.name)?"physical":"unknown",intent:null,assessmentReason:"Imported evidence; expected intent unavailable"})),
 neighbors:d.neighbors.map(n=>({protocol:"LLDP",role:"Observed",name:n.device||"Unnamed neighbor",local:n.interface,remote:n.port})),
 hardware:d.hardware??[],sensors:d.sensors??[],aggregates:d.aggregates??[],topology:d.topology??null,findings:[],unresolved:[],history:[],portHistory:{},errorHistory:[],protocolEvidence:[],managementEvidence:[],
 interfaceCoverage:{observed:d.ports.filter(x=>["up","down"].includes(x.physical)).length,total:d.ports.length,assessed:d.ports.filter(x=>["NORMAL","WARNING","CRITICAL"].includes(x.health)).length,applicable:d.ports.length,missingIntent:d.ports.length}
 }))};
}
function showEnterpriseMain(p){
 if(importBusy||activeMode==="private")throw Error("Finish current operation first");
 const adapted=enterpriseAdapter(p);
 ++modeEpoch;clearPrivateDashboard();activeMode="enterprise";dataset=adapted;
 $("device").replaceChildren(...dataset.devices.map(d=>{const o=node("option",d.name);o.value=d.id;return o}));
 const fictional=p.classification==="FICTIONAL_ENTERPRISE_TEST";
 $("source").textContent=fictional?"Encrypted fictional Enterprise projection":"Encrypted Enterprise operational projection";
 $("status").textContent="Enterprise imported data · temporary memory only";
 $("clear-synthetic-history")?.setAttribute("hidden","");
 $("reset").textContent="Lock Enterprise / restore demo";$("reset").disabled=false;
 $("mode-controls").hidden=false;
 $("dashboard-mode").value="enterprise";
 modeBanner(fictional?"Enterprise Test Mode":"Enterprise Offline Mode","Encrypted saved projection · no live collection","mode-private");
 document.querySelector("footer").textContent="NetAssure · Enterprise offline · temporary imported evidence";
 $("collector-management").hidden=true;
 $("history").querySelector(".muted").textContent="Historical samples not included in projection v1.";
 render(dataset.devices[0]);
}
function clearEnterpriseMain(){
 if(activeMode!=="enterprise")return;
 clearPrivateDashboard();
 for(const id of ["health-checks-list","service-impact-list","asset-inventory-content","ci-relationships-content","asset-lifecycle-content","ci-impact-content","asset-finance-content"])$(id)?.replaceChildren();
 $("collector-management").hidden=false;
 $("clear-synthetic-history")?.removeAttribute("hidden");
 activeMode="synthetic";void setMode("synthetic");
}
globalThis.NetAssureEnterpriseMain={show:showEnterpriseMain,clear:clearEnterpriseMain};
function renderEnterpriseAlarms(){
 const panel=$("events"),all=dataset.devices.flatMap(d=>d.alarms.map(a=>({...a,id:d.id})));
 const rank=s=>({CRITICAL:0,MAJOR:1,MINOR:2,WARNING:3})[s]??4;
 const t=node("table",undefined,"alarm-table"),head=node("tr");
 for(const k of ["NE","Severity","Interfaces","Alarm"])head.append(node("th",k));t.append(head);
 for(const a of all.sort((a,b)=>rank(a.severity)-rank(b.severity))){const r=node("tr"),c=node("td"),btn=node("button",a.id);btn.type="button";btn.addEventListener("click",()=>{if(activeMode!=="enterprise")return;const d=dataset.devices.find(x=>x.id===a.id);$("device").value=d.id;render(d)});c.append(btn);r.append(c,node("td",a.severity,"severity "+a.severity),node("td",a.interfaces.join(", ")),node("td",a.message));t.append(r)}
 $("alarms").querySelector("h2").textContent="Consolidated alarms · All NEs";
 panel.replaceChildren(node("p",dataset.devices.filter(d=>!d.alarmsComplete).length+" NEs with incomplete alarm coverage; absence of evidence is not clearance.","muted"),t);
}

function renderCollectedRelationships(root,d){
 const panel=node("div",undefined,"relationship-details");
 panel.append(node("h3","Link aggregation · independent of LLDP"),node("p","Local membership and selection evidence; remote endpoint and forwarding are not inferred.","muted"));
 for(const g of d.aggregates||[]){
  const card=node("article",undefined,"relationship-detail");
  card.append(node("strong",g.name),node("p","Mode: "+evidence(g.mode)+" · "+(g.selectedCapacityComplete?"Selected operational member capacity":"Partial or unknown selected capacity")+": "+rate(g.selectedKnownMbps),"muted"));
  const members=node("div",undefined,"lacp-members");
  for(const m of g.members||[]){
   const tile=node("button",undefined,"member "+(m.selection==="Selected"?"NORMAL":"UNKNOWN"));tile.type="button";
   tile.append(node("strong",m.port),node("span",m.selection||"Unknown"),node("small","Link "+evidence(m.physical)+" · "+rate(m.capacityMbps)));
   tile.disabled=!d.ports.some(p=>p.name===m.port);tile.addEventListener("click",()=>openPort(m.port));members.append(tile);
  }
  card.append(members,node("p",g.memberInventoryComplete?"Member inventory complete":"Member inventory completeness not established","muted"));panel.append(card);
 }
 if(!d.aggregates?.length)panel.append(node("p","No aggregation evidence in this projection; configuration status unknown.","muted"));
 if(d.cpuProcesses?.length){
  const cpu=node("details");cpu.append(node("summary","CPU process measurements (not overall CPU)"));
  const table=node("table",undefined,"alarm-table"),header=node("tr");
  for(const x of ["Process","5 seconds %","1 minute %","Peak %"])header.append(node("th",x));table.append(header);
  for(const c of d.cpuProcesses){const r=node("tr");for(const x of [c.process,reading(c.fiveSecondPercent),reading(c.oneMinutePercent),reading(c.peakPercent)])r.append(node("td",x));table.append(r)}cpu.append(table);$("resources").append(cpu);
 }
 root.append(panel);
}

function renderVrrpTopology(root,devices,selectedId){
 const panel=node("article",undefined,"finding");
 panel.append(osiHeading("h3","VRRP logical gateway relationships",[3]),node("p","Candidate matches use VRID and virtual IP. Network context is not independently verified; matching groups may belong to separate routing domains. No physical link is inferred.","muted"));
 const local=devices.find(d=>d.id===selectedId);
 if(!local){panel.append(node("p","No captured redundancy evidence available.","muted"));root.append(panel);return}
 const groups=local.vrrpGroups||[];
 for(const g of groups){
  const card=node("div",undefined,"relationship-detail"),graph=node("div",undefined,"lldp-graph"),hub=node("div","VRID "+g.vrid+" · "+(g.virtualIp||"VIP unknown"),"lldp-hub"),bank=node("div",undefined,"lldp-bank");
  const candidates=g.virtualIp?devices.filter(d=>d.id!==local.id).flatMap(d=>(d.vrrpGroups||[]).filter(p=>p.vrid===g.vrid&&p.virtualIp===g.virtualIp).map(p=>({d,p}))):[];
  const fresh=candidates.filter(({d})=>{const delta=Math.abs(Date.parse(d.collectedAt)-Date.parse(local.collectedAt));return Number.isFinite(delta)&&delta<=300000});
  const tile=(d,p,label)=>{const el=node("div",undefined,"lldp-tile");el.append(node("strong",d.name||d.id),node("small",(p.scope||"Unknown scope")+" · "+(p.state||"Unknown")+" · Priority "+(p.priority??"Unknown")),node("small",label));return el};
  bank.append(tile(local,g,"Selected device · "+(local.collectedAt||"Unknown capture time")));
  for(const {d,p} of candidates.slice(0,32))bank.append(tile(d,p,(fresh.some(x=>x.d===d&&x.p===p)?"Candidate · comparable capture window":"Candidate · capture window differs")+" · "+(d.collectedAt||"Unknown")));
  graph.append(hub,bank);card.append(graph);
  const masters=(g.state==="master"?1:0)+fresh.filter(x=>x.p.state==="master").length;
  card.append(node("p",masters>1?"Multiple master observations among candidate groups; verify routing domain and capture timing before diagnosing a conflict.":fresh.length?"Candidate redundancy roles observed; shared network and failover remain unverified.":"No contemporaneous peer candidate; redundancy remains unverified.","muted"));
  if(candidates.length>32)card.append(node("p","Showing first 32 peer observations.","muted"));
  panel.append(card);
 }
 if(!groups.length)panel.append(node("p","No VRRP group evidence in this capture.","muted"));
 root.append(panel);
}

function renderRoutingTopology(root,devices,selectedId){
 const panel=node("article",undefined,"finding");panel.setAttribute("data-routing-topology","");
 panel.append(osiHeading("h3","Layer 3 routing topology",[3]),node("p","Observed logical sessions, independent of LLDP. Router ID matches are candidates unless reciprocal evidence and routing context agree. BGP peer addresses are not assumed to be router IDs.","muted"));
 const local=devices.find(d=>d.id===selectedId),peers=local?.routingPeers||[];
 for(const protocol of ["OSPF","BGP"]){
  const rows=peers.filter(p=>p.protocol===protocol);
  panel.append(node("h4",protocol+" relationships"));
  if(!rows.length){panel.append(node("p","No usable peer observations in this capture.","muted"));continue}
  const graph=node("div",undefined,"lldp-graph"),hub=node("div",local.name||local.id,"lldp-hub"),bank=node("div",undefined,"lldp-bank");
  for(const p of rows.slice(0,64)){
   const candidates=protocol==="OSPF"&&p.peerRouterId?devices.filter(d=>d.id!==local.id&&(d.routingPeers||[]).some(q=>q.protocol==="OSPF"&&q.localRouterId===p.peerRouterId)):[];
   const reciprocal=candidates.length===1&&p.localRouterId&&p.areaId!=null&&(candidates[0].routingPeers||[]).some(q=>q.protocol==="OSPF"&&q.localRouterId===p.peerRouterId&&q.peerRouterId===p.localRouterId&&q.areaId===p.areaId)&&Number.isFinite(Date.parse(local.collectedAt))&&Math.abs(Date.parse(local.collectedAt)-Date.parse(candidates[0].collectedAt))<=300000;
   const tile=node("div",undefined,"lldp-tile");
   tile.append(node("strong",p.peerRouterId||p.peerIp||"Unknown peer"),node("small",(p.state||"Unknown state")+(protocol==="BGP"?" · Remote AS "+(p.remoteAs??"Unknown"):" · Area "+(p.areaId??"Unknown"))),node("small",p.interface||"Interface unknown"),node("small",reciprocal?"Reciprocal router-ID and area observations · "+(candidates[0].name||candidates[0].id)+" · routing domain unverified":candidates.length===1?"Candidate device: "+(candidates[0].name||candidates[0].id):candidates.length>1?"Ambiguous router ID match":"Remote device identity unverified"));
   bank.append(tile);
  }
  graph.append(hub,bank);panel.append(graph);
  if(rows.length>64)panel.append(node("p","First 64 observations shown; full peer list remains in the table.","muted"));
 }
 root.append(panel);
}

function renderRoutingPeers(root,d){
 const panel=node("article",undefined,"finding");
 panel.append(osiHeading("h3","Observed routing relationships",[3]),node("p","Routing sessions are logical evidence, not physical links or proof of forwarding. Missing records are not proof of protocol failure.","muted"));
 const peers=Array.isArray(d.routingPeers)?d.routingPeers:[];
 for(const protocol of ["OSPF","BGP"]){
  const rows=peers.filter(p=>p.protocol===protocol);
  panel.append(node("h4",protocol+" peers"));
  if(!rows.length){panel.append(node("p",d.relationshipStatus?.[protocol.toLowerCase()]==="valid_empty"?"No peers reported.":"Peer evidence unavailable or incomplete.","muted"));continue}
  const columns=protocol==="OSPF"?[["Router ID","peerRouterId"],["Peer IP","peerIp"],["Interface","interface"],["Area","areaId"],["Process","processId"],["State","state"],["Priority","priority"]]:[["Peer IP","peerIp"],["Local AS","localAs"],["Remote AS","remoteAs"],["State","state"],["Received prefixes","prefixesReceived"],["Session age","sessionAge"]];
  const search=node("input");search.type="search";search.placeholder="Filter "+protocol+" peers";search.setAttribute("aria-label",search.placeholder);
  const wrap=node("div",undefined,"ci-table-scroll"),table=node("table",undefined,"alarm-table"),head=node("thead"),header=node("tr"),body=node("tbody");
  for(const [label] of columns){const th=node("th",label);th.scope="col";header.append(th)}head.append(header);table.append(head,body);wrap.append(table);
  const count=node("p",undefined,"muted");
  function refresh(){const q=search.value.trim().toLowerCase(),visible=rows.filter(r=>columns.some(([,k])=>String(r[k]??"").toLowerCase().includes(q)));body.replaceChildren();for(const r of visible){const tr=node("tr");for(const [,k] of columns)tr.append(node("td",String(r[k]??"Unknown")));body.append(tr)}count.textContent=visible.length+" of "+rows.length+" observed peers"}
  search.addEventListener("input",refresh);refresh();panel.append(search,count,wrap);
 }
 root.append(panel);
}

function renderVrrpGroups(root,d){
 const panel=node("article",undefined,"finding");
 panel.append(osiHeading("h3","Observed VRRP groups",[3]),node("p","Logical gateway redundancy only. A virtual IP or reported master address does not establish a physical neighbor.","muted"));
 const groups=Array.isArray(d.vrrpGroups)?d.vrrpGroups:[];
 if(!groups.length){panel.append(node("p",d.relationshipStatus?.vrrp==="valid_empty"?"No VRRP entries reported.":"VRRP group evidence unavailable for this capture or profile.","muted"));root.append(panel);return}
 const wrap=node("div",undefined,"ci-table-scroll"),table=node("table",undefined,"alarm-table"),header=node("tr");
 for(const k of ["Interface / VLAN","VRID","State","Priority","Virtual IP","Master IP","Reported MAC","Enabled"]){const c=node("th",k);c.scope="col";header.append(c)}table.append(header);
 for(const g of groups){const row=node("tr");for(const v of [g.scope,g.vrid,g.state,g.priority,g.virtualIp,g.masterIp,g.masterMac,g.enabled===true?"Yes":g.enabled===false?"No":"Unknown"])row.append(node("td",String(v??"Unknown")));table.append(row)}
 wrap.append(table);panel.append(wrap);root.append(panel);
}

function renderVlanInventory(root,d){
 const panel=node("article",undefined,"finding");
 const entries=Array.isArray(d.vlanInventory)?d.vlanInventory:[];
 panel.append(osiHeading("h3","Observed VLAN inventory",[2]),node("p","Source: show vlan. Port counts are not individual membership or tagging evidence. STP and VRRP flags do not identify peers.","muted"));
 if(!entries.length){
  panel.append(node("p",d.relationshipStatus?.vlan==="valid_empty"||d.relationshipStatus?.vlan==="parsed"?"No VLAN entries reported.":"VLAN inventory unavailable for this capture or profile.","muted"));
  root.append(panel);return;
 }
 const search=node("input");search.type="search";search.placeholder="Filter VLAN ID, name or virtual router";search.setAttribute("aria-label","Filter observed VLAN inventory");
 const count=node("p",undefined,"muted"),wrap=node("div",undefined,"ci-table-scroll"),table=node("table",undefined,"alarm-table");
 const header=node("tr");for(const name of ["VLAN ID","Name","Active ports","Total ports","Virtual router","STP flag","VRRP flag"]){const cell=node("th",name);cell.scope="col";header.append(cell)}
 const head=node("thead"),body=node("tbody");head.append(header);table.append(head,body);wrap.append(table);
 const flag=v=>v===true?"Reported":v===false?"Not reported":"Unknown";
 function refresh(){
  const q=search.value.trim().toLowerCase();
  const visible=entries.filter(v=>[v.vlanId,v.name,v.virtualRouter].some(x=>String(x??"").toLowerCase().includes(q)));
  count.textContent=visible.length+" of "+entries.length+" observed VLAN entries";
  body.replaceChildren();
  for(const v of visible){const row=node("tr");for(const value of [v.vlanId,v.name,v.activePorts,v.totalPorts,v.virtualRouter,flag(v.stpReported),flag(v.vrrpReported)])row.append(node("td",String(value??"Unknown")));body.append(row)}
 }
 search.addEventListener("input",refresh);refresh();panel.append(search,count,wrap);root.append(panel);
}

function renderProtocolCoverage(root,d){
 const s=d.relationshipStatus;if(!s)return;
 const panel=node("article",undefined,"finding");
 panel.append(node("h3","Protocol evidence coverage"));
 const labels={parsed:"Collected",valid_empty:"Collected · no entries",not_collected:"Not collected",missing:"Missing",collection_failed:"Collection failed",cli_error:"CLI error",incomplete:"Partial evidence",unparsed:"Unparsed",unknown:"Unknown",not_configured:"Not configured",reported_groups:"Groups reported · peer details unavailable"};
 const values=node("div",undefined,"finding-values");
 for(const [label,key] of [["LLDP","lldp"],["LACP","lacp"],["STP","stp"],["M-LAG","mlag"],["VLAN","vlan"],["VRRP","vrrp"],["OSPF","ospf"],["BGP","bgp"]])values.append(metric(label,labels[s[key]]||"Unknown"));
 panel.append(values);
 if(Number.isInteger(s.mlagGroupCount))panel.append(node("p","Reported M-LAG groups: "+s.mlagGroupCount,"muted"));
 if(d.stpDomains?.length){
  panel.append(node("h3","Spanning-tree domains · independent of LLDP"));
  const table=node("table",undefined,"alarm-table"),header=node("tr");
  for(const k of ["Domain","Tag","State","Ports","Bridge ID","Root bridge","Root port","Root cost"])header.append(node("th",k));table.append(header);
  for(const r of d.stpDomains){const row=node("tr");for(const v of [r.name,r.tag,r.enabled===true?"Enabled":r.enabled===false?"Disabled":"Unknown",r.portCount,r.bridgeId,r.rootBridge,r.rootPort,r.rootCost])row.append(node("td",String(v??"Unknown")));table.append(row)}
  const wrap=node("div",undefined,"ci-table-scroll");wrap.append(table);panel.append(wrap,node("p","Root bridge relationships are logical; the reported root port does not establish a directly connected remote device.","muted"));
 }
 root.append(panel);
}

function render(d){
 renderSharedNetworkTopology();
 clearEvidenceHighlight();
 d={...d,private:activeMode==="enterprise"||(activeMode==="private"&&privateAuthorized)};
 inspectedDevice=d;
 trafficChart(d);
 selectedPort=null;$("inspector").hidden=true;$("inspector").replaceChildren();
 const counts=Object.fromEntries(healths.map(s=>[s,d.ports.filter(p=>status(p.health)===s).length]));
 const comparison=!d.private&&browserHistoryEnabled?syntheticComparison(d,previousSyntheticDevice(d,browserSnapshots,browserSelection)):null;
 const assessment=d.private?null:demoDeviceVerdict(d,comparison);
 const verdict=d.private?status(d.verdict):assessment.state;
 $("verdict").className="verdict-panel "+verdict;
 $("verdict").replaceChildren(node("div",verdict,"verdict-word"),node("div",d.model+" · "+d.name,"verdict-device"),node("p",d.private?"Saved capture · "+formatTime(d.collectedAt)+" · "+(activeMode==="enterprise"?(Number.isInteger(d.unresolvedCount)?d.unresolvedCount+" unresolved mandatory assessments; details not included.":"Assessment details not included."):d.unresolved.length+" unresolved mandatory assessments."):assessment.domains.filter(x=>x.state==="CRITICAL").length+" critical domains · "+assessment.domains.filter(x=>x.state==="WARNING").length+" warning domains · "+assessment.unknown+" unknown evidence records. Synthetic device assessment; service impact separate.","muted"));
 if(!d.private){
  const original=$("verdict").querySelector(".verdict-word"),button=node("button",undefined,"verdict-word overview-verdict-link");
  button.type="button";button.id="overview-verdict-link";button.append(node("span",verdict),node("small","View supporting evidence ↗"));button.setAttribute("aria-label",verdict+" — view device assessment evidence");button.addEventListener("click",()=>showDeviceEvidence(assessment));original.replaceWith(button);
  const domains=node("div",undefined,"assessment-domains");for(const domain of assessment.domains)domains.append(overviewMetric(domain.name,domain.state==="NA"?"N/A":domain.state,domain.state,()=>showDeviceEvidence(assessment,domain)));$("verdict").append(domains,node("p","Routing protocols (BGP, OSPF, VRRP) are not assessed by this demo profile.","muted"));
 }
 const coverage=d.interfaceCoverage;
 const percent=(n,total)=>total?Math.round(100*n/total)+"% ("+n+"/"+total+")":"Unknown";
 if(d.private&&coverage){
  $("kpis").replaceChildren(metric("Critical interfaces",counts.CRITICAL,"CRITICAL"),
   metric("Warning interfaces",counts.WARNING,"WARNING"),
   metric("Observed state coverage",percent(coverage.observed,coverage.total)),
   metric("Health assessment coverage",percent(coverage.assessed,coverage.applicable)),
   metric("Observed active alarms",d.alarmsComplete===false?d.alarms.length+" · Incomplete":d.alarms.length));
  $("kpis").append(node("p",coverage.missingIntent+" observed interfaces lack configured intent. "+
   "Known link states do not establish interface health.","coverage-note"));
 }else $("kpis").replaceChildren(overviewMetric("Critical ports",counts.CRITICAL,"CRITICAL",()=>showOverviewEvidence(d,"CRITICAL")),overviewMetric("Warning ports",counts.WARNING,"WARNING",()=>showOverviewEvidence(d,"WARNING")),
   overviewMetric("Active demo alarms",d.alarms.length,undefined,()=>focusEvidence($("alarms"))),overviewMetric("Unknown ports",counts.UNKNOWN,"UNKNOWN",()=>showOverviewEvidence(d,"UNKNOWN")),
   overviewMetric("Port assessment coverage",d.ports.length?Math.round(100*(d.ports.length-counts.UNKNOWN)/d.ports.length)+"%":"Unavailable",undefined,()=>focusEvidence($("interfaces"))));
 if(d.private){
  const domains=node("div",undefined,"assessment-domains");
  const redundancy=d.protocolEvidence?.filter(item=>item.metric.startsWith("mlag_"))??[];
  domains.append(metric("Device health assessment",verdict,verdict),
   metric("Device alarm severities",d.alarms.length?[...new Set(d.alarms.map(a=>a.severity))]
     .map(level=>level+" "+d.alarms.filter(a=>a.severity===level).length).join(" · "):"No records observed"),
   metric("Interface health",d.interfaceCoverage.assessed+" of "+d.interfaceCoverage.applicable+" assessed"),
   metric("Service impact","Unknown · dependencies unverified"),
   metric("Redundancy",redundancy.map(item=>metricLabel(item.metric)+" "+status(item.state)).join(" · ")||"Unknown"),
   metric("Security findings","Not assessed by this capture"),
   metric("Evidence completeness",activeMode==="enterprise"?(Number.isInteger(d.unresolvedCount)?d.unresolvedCount+" mandatory assessments unresolved":"Not included in projection"):d.unresolved.length+" mandatory assessments unresolved"));
  $("verdict").append(domains);
 }

 $("findings-list").replaceChildren(...(d.private?operationalFindings(d):renderSyntheticFindings(d,comparison)));
 if(!d.private&&browserHistoryEnabled)renderSyntheticComparison($("findings-list"),d,comparison);
 $("health-checks").hidden=d.private;
 if(!d.private)renderDemoHealthChecks(d,comparison);
 $("service-impact").hidden=d.private;
 if(!d.private)renderDemoServices(d);

 $("asset-finance").hidden=d.private;
 if(!d.private)renderAssetFinance(d);
 $("asset-inventory").hidden=d.private;$("ci-relationships").hidden=d.private;
 if(!d.private)renderAssetInventory(d);
 $("ci-impact").hidden=d.private;$("asset-lifecycle").hidden=d.private;
 if(!d.private)renderAssetMetadata(d,verdict);
 renderPorts(d);
 const ns="http://www.w3.org/2000/svg";
 function gauge(label,v){const state=d.private?"UNKNOWN":resourceHealth(v),el=node("div",undefined,"gauge "+state),svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 100 100");svg.setAttribute("role","img");svg.setAttribute("aria-label",label+" "+pct(v));for(const cls of ["gauge-track","gauge-value"]){const c=document.createElementNS(ns,"circle");for(const [k,val] of Object.entries({cx:50,cy:50,r:40,class:cls,fill:"none","stroke-width":9}))c.setAttribute(k,val);if(cls==="gauge-value"){c.setAttribute("pathLength","100");c.setAttribute("stroke-dasharray",Number.isFinite(v)?Math.max(0,Math.min(100,v))+" 100":"100 100");c.setAttribute("transform","rotate(-90 50 50)")}svg.append(c)}const t=document.createElementNS(ns,"text");t.setAttribute("x",50);t.setAttribute("y",55);t.setAttribute("text-anchor","middle");t.textContent=Number.isFinite(v)?pct(v):"?";svg.append(t);el.append(svg,node("strong",label),node("small",Number.isFinite(v)?state==="UNKNOWN"?"Threshold unverified":state+" · 80 / 95%":"Unavailable",state));return el}
 const gauges=node("div",undefined,"gauges");gauges.append(gauge("CPU",d.cpu),gauge("Memory",d.memory),gauge("Storage",d.storage??null));
 const fans=node("div",undefined,"hardware-grid"), power=node("div",undefined,"hardware-grid");
 for(const h of d.hardware){const card=node("div",undefined,"hardware-card "+status(h.state));const fan=/^Fan /i.test(h.name);if(demoPsu(h)){power.append(renderPsuCard(h));continue}if(fan&&h.running===true)card.className+=" running";if(fan){const svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 40 40");svg.setAttribute("class","fan-icon");svg.setAttribute("aria-hidden","true");for(const a of [0,90,180,270]){const p=document.createElementNS(ns,"path");p.setAttribute("d","M20 17 C7 13 12 1 19 5 Q26 9 20 17");p.setAttribute("transform","rotate("+a+" 20 20)");svg.append(p)}card.append(svg)}card.append(node("strong",h.name),node("span",status(h.state)),node("small",fan?([Number.isFinite(h.rpm)?h.rpm.toLocaleString()+" RPM":null,Number.isFinite(h.speedPercent)?h.speedPercent+"% speed":null].filter(Boolean).join(" · ")||"Speed unavailable"):(h.watts==null?"Power reading unavailable":h.watts+" W"),"muted"));(fan?fans:power).append(card)}
 const thermal=node("div",undefined,"thermal");thermal.append(node("h3","Temperature sensors"));for(const t of d.sensors||[]){const state=d.private?status(t.health):resourceHealth(t.celsius,t.warning,t.critical),row=node("div",undefined,"thermal-row "+state),bar=node("meter");bar.min=0;bar.max=Math.max(t.critical,t.celsius);bar.value=t.celsius;bar.low=t.warning;bar.high=t.critical;bar.optimum=0;bar.title=(d.private?"Configured":"Illustrative")+" thresholds: warning "+t.warning+" °C; critical "+t.critical+" °C";row.append(node("strong",t.name+" · "+t.celsius+" °C"));if(Number.isFinite(t.critical)&&Number.isFinite(t.warning)&&t.celsius>=0&&t.critical>0)row.append(bar);row.append(node("small",state+" · warning "+reading(t.warning," °C")+" · critical "+reading(t.critical," °C")));if(Number.isFinite(t.reportedNormalMaxC)||Number.isFinite(t.reportedMaxC))row.append(node("small","Vendor-reported normal maximum "+reading(t.reportedNormalMaxC," °C")+" · maximum "+reading(t.reportedMaxC," °C"),"muted"));thermal.append(row)}if(!d.sensors?.length)thermal.append(node("p","Temperature evidence unavailable.","UNKNOWN"));
 const cooling=node("div",undefined,"cooling");
 if(!d.private){power.classList.add("psu-grid");const p=demoPsuSummary(d.hardware);if(p.count){const total=node("div",undefined,"psu-total");total.append(metric(p.known===p.count?"Total reported PSU power":"Partial reported PSU power",p.total===null?"Unknown":Number(p.total.toFixed(2))+" W"),node("small",p.known+"/"+p.count+" PSU power readings · reported electrical values may not be incoming mains measurements.","muted"));power.prepend(total)}}
 cooling.append(node("h3","Cooling fans"),fans.children.length?fans:node("p","Cooling evidence unavailable.","muted"),
                node("h3","Power supplies"),power.children.length?power:node("p","Power supply inventory unavailable.","muted"));
 $("resources").replaceChildren(gauges,thermal,cooling);
 const extra=node("div",undefined,"discovery");extra.append(node("h3","Neighbor and management evidence"));for(const n of d.neighbors||[])extra.append(metric(n.protocol+" · "+n.role,n.name),node("p","Remote port: "+n.remote+" · physical adjacency not verified.","muted"));if(!d.neighbors?.length)extra.append(node("p","Neighbor discovery evidence unavailable.","muted"));if(d.snmp)extra.append(...[["SNMP version",d.snmp.version],["Security mode",d.snmp.security],["Configured targets",d.snmp.targets],["Trap delivery","Unknown"]].map(([k,v])=>{const row=node("div",undefined,"kv");row.append(node("span",k,"muted"),node("strong",v));return row}),node("p","Configuration does not establish trap delivery.","muted"));else if(d.private){
  const reported=d.managementEvidence||[];
  const versions=reported.find(item=>item.metric==="snmp_versions");
  const targets=reported.find(item=>item.metric==="snmp_trap_targets");
  extra.append(metric("Configured SNMP versions",evidence(versions?.observed),status(versions?.state)),
               metric("Configured trap targets observed",evidence(targets?.observed),status(targets?.state)));
  const counters=reported.filter(item=>item.metric==="snmp_error_increase"&&item.observed);
  if(!counters.length)extra.append(metric("Cumulative SNMP errors","Unknown"),metric("Historical SNMP error increases","Unknown"));
  for(const counter of counters){
   const label=counter.subject?"SNMP "+metricLabel(counter.subject):"SNMP errors";
   extra.append(metric(label+" · cumulative",evidence(counter.observed.cumulative)),
                metric(label+" · historical increase",evidence(counter.observed.increase),status(counter.state)));
  }
  extra.append(node("p","Trap delivery remains unknown. Configuration alone cannot establish delivery.","muted"));
  const runtime=node("details");
  runtime.append(node("summary","SNMP runtime verification"),node("p","Polling availability and success: unverified."),
   node("p","Trap listener availability, receipt and processing: unverified by this capture."));
  extra.append(runtime);
 }else extra.append(node("p","SNMP evidence unavailable.","muted"));
 $("management").replaceChildren(extra);
 const paths=$("paths");paths.replaceChildren();
 if(d.private)renderProtocolCoverage(paths,d);
 if(activeMode==="enterprise"){renderVlanInventory(paths,d);renderVrrpGroups(paths,d);renderRoutingPeers(paths,d);renderVrrpTopology(paths,dataset.devices,d.id);renderRoutingTopology(paths,dataset.devices,d.id);}
 if(d.private)renderCollectedRelationships(paths,d);
 if(d.private&&d.documentedLinks?.length){
  const documented=node("div",undefined,"relationship-details");
  for(const link of d.documentedLinks){
   const card=node("article",undefined,"relationship-detail");
   card.append(node("strong",link.localDevice+" · "+link.interface+" → "+link.remoteDevice+" · "+link.remotePort),
    node("p",link.provenance+" · "+link.role+" · "+rate(link.documentedMbps),"muted"),
    node("p","Observed local CLI: "+evidence(link.physical)+"/"+evidence(link.protocol)+" · "+rate(link.operatingMbps)),
    node("p","STP: "+evidence(link.stpRole)+" · "+evidence(link.stpState)),
    node("p","VLAN mapping: "+(link.vlanMappings.map(([outer,inner])=>outer+" → "+inner).join(", ")||"Unknown")),
    node("small","Remote endpoint is documented. No automatic discovery claim.","muted"));
   for(const observation of (d.cliNeighbors||[]).filter(row=>row.interface.toLowerCase()===link.interface.toLowerCase())){
    const agrees=observation.device.toLowerCase()===link.remoteDevice.toLowerCase()&&observation.port===link.remotePort;
    card.append(node("p","CLI LLDP: "+observation.device+" · "+observation.port+
     (agrees?" · Matches documented endpoint":" · Different reported endpoint or naming"),"muted"));
   }
   documented.append(card);
  }
  paths.append(documented);
 }
 if(d.private){
  const other=(d.cliNeighbors||[]).filter(row=>!(d.documentedLinks||[]).some(link=>link.interface.toLowerCase()===row.interface.toLowerCase()));
  for(const row of other)paths.append(node("p","CLI LLDP: "+row.interface+" → "+row.device+" · "+row.port,"muted"));
 }
 const redundancy=d.private?null:demoRedundancy(d);
 if(redundancy)renderRedundancySummary(paths,d,redundancy);
 if(d.topology&&(d.private||redundancy.mlag==="present")){
 const t=d.topology,peer=(d.neighbors||[]).find(n=>n.protocol==="DFS"),svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 900 250");svg.setAttribute("class","topology-svg detailed-topology");svg.setAttribute("role","img");svg.setAttribute("aria-label",(d.private?"Saved M-LAG evidence: DAD ":"Synthetic M-LAG relationship: DAD ")+status(t.links?.dad)+", peer-link "+status(t.links?.peerLink)+", heartbeat "+status(t.links?.heartbeat));
 const add=(tag,attrs,label)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(label!==undefined)n.textContent=label;svg.append(n);return n};
 const short=(v,max=30)=>String(v??"Unknown").length>max?String(v).slice(0,max-1)+"…":String(v??"Unknown");
 const relationships=[["DAD",t.dad,"dad","M240 95 Q450 -20 660 95",42,"Dual-Active Detection (DAD): helps detect split-brain when the peer-link fails. Loss reduces independent detection protection."],["Peer-link",t.peerLink,"peerLink","M240 125 H660",125,"Peer-link: synchronizes peer state and carries traffic as required. Check member state, CRC deltas and utilization if degraded."],["Heartbeat",null,"heartbeat","M240 155 Q450 250 660 155",207,"Heartbeat: monitors peer liveness. Check reachability and detection configuration; loss alone does not prove peer failure."]];
 for(const [label,id,key,path,y,help] of relationships){const state=status(t.links?.[key]);const unverified=d.private&&(!peer||!id);
 add("path",{d:path,class:"path "+state+(unverified?" unverified":"")+(key==="dad"?" dad-path":"")});const rect=add("rect",{x:318,y:y-15,width:264,height:30,rx:7,class:"relationship "+state});const tip=document.createElementNS(ns,"title");tip.textContent=help+" Status: "+state+". Interface: "+(id??"Not collected");rect.append(tip);add("text",{x:450,y:y+5,"text-anchor":"middle",class:"relationship-label "+state},label+" · "+state).append(tip.cloneNode(true))}
 for(const [x,name,role,model,side] of [[10,d.name,t.role,d.model,"Local device"],[660,peer?.name??"Peer unavailable",peer?.role??t.peerRole??"Unknown",peer?.model??"Model not collected",peer?"Reported peer":"Peer identity unverified"]]){add("rect",{x,y:76,width:230,height:100,rx:10,class:"device-box"});add("rect",{x:x+75,y:85,width:80,height:15,rx:3,class:"switch-face"});for(let i=0;i<8;i++)add("rect",{x:x+80+i*9,y:90,width:5,height:5,rx:1,class:"switch-port"});add("text",{x:x+115,y:118,"text-anchor":"middle"},short(name,25));add("text",{x:x+115,y:137,"text-anchor":"middle",class:"sub"},short(model,32));add("text",{x:x+115,y:158,"text-anchor":"middle",class:"role-label"},short(role)+" · "+side)}
 paths.append(svg);
 const legend=node("div",undefined,"topology-legend");for(const state of healths)legend.append(node("span",state,"severity "+state));paths.append(legend);
 const members=node("div",undefined,"lacp-sides");for(const side of ["Local","Peer"]){const group=node("div",undefined,"lacp-side");group.append(osiHeading("h3",side+" switch · LACP members",[2]));const bank=node("div",undefined,"lacp-members");for(const m of (t.members||[]).filter(m=>m.side===side)){const tile=node("div",undefined,"member "+({Selected:"NORMAL",Unselected:"WARNING",Unknown:"UNKNOWN"}[m.state]));tile.append(node("strong",m.port),node("span",m.state));tile.tabIndex=0;tile.title="LACP (Link Aggregation Control Protocol). "+(m.state==="Selected"?"Selected for aggregation; forwarding requires additional evidence.":m.state==="Unselected"?"Not selected for aggregation; investigate expected membership.":"Member state not established.");tile.setAttribute("aria-label",m.port+" "+m.state+". "+tile.title);bank.append(tile)}group.append(bank.children.length?bank:node("p","Member evidence unavailable.","muted"));members.append(group)}paths.append(members);
 const details=node("div",undefined,"relationship-details");for(const [label,id,key,path,y,help] of relationships){const card=node("div",undefined,"relationship-detail");const info=node("details");info.append(node("summary","ⓘ "+(label==="DAD"?"Dual-Active Detection (DAD)":"About "+label)),node("p",help));info.className="topology-help";card.append(node("small",id??"Interface or endpoint not collected","muted"),info);details.append(card)}paths.append(details);
 if(d.private){
  paths.append(node("p","Dotted paths are unverified relationships. Observed status does not prove physical connectivity or peer identity.","muted"));
  if(t.peerLinkSource)paths.append(node("p","Peer-link: "+t.peerLink+" · "+t.peerLinkSource+
   " · Local link "+evidence(t.peerLinkPhysical)+" · Available selected capacity per direction "+rate(t.selectedAvailableMbps),"muted"));
  if(t.localDfsAddress||t.peerDfsAddress)paths.append(node("p","DFS address evidence · Local "+
   evidence(t.localDfsAddress)+" · Peer "+evidence(t.peerDfsAddress),"muted"));
  if(t.dfsLocalInterface)paths.append(node("p","Local DFS endpoint matches routed interface "+
   t.dfsLocalInterface+" · Independent DAD state remains "+status(t.links?.dad),"muted"));
  if(t.dadSource)paths.append(node("p","DAD: "+t.dad+" · "+t.dadSource,"muted"));
  if(t.stpRootBridge)paths.append(node("p","CLI STP root bridge: "+t.stpRootBridge+" · Direct neighbor unverified","muted"));
  if(t.rolesReported?.length&&t.role==="Unknown")paths.append(node("p","Reported DFS roles (device attribution unverified): "+t.rolesReported.join(", "),"muted"));
 }else paths.append(node("p","Synthetic evidence only. DFS roles do not imply active/standby forwarding. Unknown peer-side members are not confirmed failures; aggregate identity and downstream endpoint are not established.","muted"));
 }else if(d.private&&d.protocolEvidence?.length){
  for(const item of d.protocolEvidence)paths.append(metric(metricLabel(item.metric),evidence(item.observed),status(item.state)),node("p",item.source.join(", ")||"Source unavailable","muted"));
  paths.append(node("p","Observed states do not establish physical connectivity or peer identity.","muted"));
 }else if(d.private&&d.relationshipStatus?.mlag!=="not_configured")paths.append(node("p","Detailed redundancy evidence unavailable for this profile.","muted"));
 renderAlarms(d);
}
function renderAlarms(device){
 if(activeMode==="enterprise"){renderEnterpriseAlarms();return}
 const panel=$("events"),alarms=device.alarms;
 const sectionHeading=$("alarms")?.querySelector("h2");
 if(sectionHeading)sectionHeading.textContent=device.private?"Device alarms":"Active demo alarms";
 const absent=device.absentAlarms||[];
 const history=node("details");
 history.append(node("summary","No longer present in the selected complete alarm capture ("+absent.length+")"));
 for(const alarm of absent)history.append(node("p",alarm.severity+" · "+alarm.message));
 if(!alarms.length){
  panel.replaceChildren(node("p",device.private?"No active alarm records observed.":"No alarms in this fixture."));
  if(absent.length)panel.append(history);
  return;
 }
 const names=alarm=>alarm.interfaces??(alarm.interface?[alarm.interface]:[]);
 const filters=node("div",undefined,"alarm-filters");
 function filter(label,options){
  const field=node("label",label),select=node("select");
  for(const [value,title] of options){
   const option=node("option",title);option.value=value;select.append(option);
  }
  select.addEventListener("change",update);field.append(select);filters.append(field);return select;
 }
 const severity=filter("Severity",[["","All severities"],...[...new Set(alarms.map(a=>a.severity))].map(v=>[v,v])]);
 const interfaces=[...new Set(alarms.flatMap(names))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const iface=filter("Affected interface",[["","All interfaces"],...interfaces.map(v=>[v,v]),["?","Unknown interface"]]);
 const order=filter("Sort by",[["new","Newest first"],["old","Oldest first"]]);
 const table=node("table",undefined,"alarm-table"),head=node("thead"),header=node("tr"),body=node("tbody");
 for(const title of ["Device severity","Interface","Alarm","Since",...(device.private?["Capture comparison"]:[])]){
  const cell=node("th",title);cell.scope="col";header.append(cell);
 }
 const count=node("p",undefined,"muted");count.setAttribute("role","status");
 const grouping=node("p",undefined,"muted");
 table.setAttribute("aria-label","Active alarms");head.append(header);table.append(head,body);
 function compare(a,b){
  const basis=alarm=>!alarm.timestamp?2:alarm.timestampBasis==="device clock"?1:0;
  const group=basis(a)-basis(b);
  if(group||basis(a)===2)return group;
  const difference=basis(a)===1?a.timestamp.localeCompare(b.timestamp):Date.parse(a.timestamp)-Date.parse(b.timestamp);
  return order.value==="old"?difference:-difference;
 }
 function update(){
  const matched=alarms.filter(alarm=>(!severity.value||alarm.severity===severity.value)&&
    (!iface.value||(iface.value==="?"?!names(alarm).length:names(alarm).includes(iface.value)))).sort(compare);
  count.textContent=matched.length+" of "+alarms.length+" alarms"+(alarms.some(a=>a.timestampBasis==="device clock")?
    " · Device-clock times are sorted separately.":"");
  const groups=new Map();
  for(const alarm of matched)for(const name of names(alarm))groups.set(name,(groups.get(name)||0)+1);
  grouping.textContent=[...groups].filter(([,count])=>count>1).map(([name,count])=>name+" · "+count+" related alarms").join(" | ");
  grouping.hidden=!grouping.textContent;
  body.replaceChildren(...matched.map(alarm=>{
   const row=node("tr"),level=node("td"),affected=node("td"),chips=node("div",undefined,"alarm-interfaces");
   const color=device.private?"device-"+alarm.severity.toLowerCase():status(alarm.severity);
   level.append(node("span",alarm.severity,"severity "+color));
   for(const name of names(alarm)){
    const selectable=device.ports.some(port=>port.name===name);
    const chip=node(selectable?"button":"span",name,"alarm-interface");
    if(selectable){chip.type="button";chip.setAttribute("aria-label","Inspect "+name);chip.addEventListener("click",()=>openPort(name))}
    chips.append(chip);
    const description=device.ports.find(port=>port.name===name)?.description;
    if(description)chips.append(node("small",description,"muted"));
   }
   affected.append(chips.children.length?chips:node("span","Unknown","muted"));
   const since=node("td",formatTime(alarm.timestamp,alarm.timestampBasis));
   if(device.private){
    const age=Date.parse(device.collectedAt)-Date.parse(alarm.timestamp);
    if(alarm.timestampBasis==="offset"&&Number.isFinite(age)&&age>=0)
     since.append(node("small",Math.floor(age/60000)+" min old at capture","muted"));
   }
   row.append(level,affected,node("td",alarm.message),since);
   if(device.private)row.append(node("td",alarm.persistence||"Unknown"));
   [...row.children].forEach((cell,i)=>cell.dataset.label=["Device severity","Interface","Alarm","Since","Capture comparison"][i]);
   return row;
  }));
  table.hidden=!matched.length;
 }
 panel.replaceChildren(filters,count,grouping,table);if(absent.length)panel.append(history);update();
}
function inspectorStateColor(value){
 const state=String(value??"unknown").trim().toLowerCase().replace(/[-_]+/g," ");
 if(["up","normal"].includes(state))return "NORMAL";
 if(["down","error down","critical","administratively down","admin down","*down","shutdown","^down"].includes(state)||/^(?:down|error down)\s*\(/.test(state))return "CRITICAL";
 if(state==="warning")return "WARNING";
 return "UNKNOWN";
}
function inspectorStateMetric(label,value){
 return metric(label,evidence(value),inspectorStateColor(value));
}
function inspect(p,button){
 const el=$("inspector");
 if(el.classList.contains("evidence-highlight"))clearEvidenceHighlight();
 const collapse=()=>{if(el.classList.contains("evidence-highlight"))clearEvidenceHighlight();el.hidden=true;selectedPort?.setAttribute("aria-expanded","false");selectedPort?.focus();selectedPort=null};
 if(selectedPort===button&&!el.hidden){collapse();return}
 selectedPort?.setAttribute("aria-expanded","false");selectedPort=button;button.setAttribute("aria-expanded","true");
 const close=node("button","×");close.type="button";close.className="inspector-close";close.setAttribute("aria-label","Close interface inspector");close.title="Close inspector (Escape)";close.addEventListener("click",collapse);
 const heading=node("div",undefined,"inspector-heading");heading.append(node("h3",p.name+" · Interface inspector"),close);
 const grid=node("div",undefined,"inspector-metrics");grid.append(inspectorStateMetric("Physical state",p.physical??p.state),inspectorStateMetric("Protocol state",p.protocolStatus??p.protocol),metric("Assessed health",status(p.health),status(p.health)),metric("Capacity",p.capacityMbps>=1000?p.capacityMbps/1000+" Gbps":reading(p.capacityMbps," Mbps")),metric(rateLabel("Input",p.rxBasis),rate(p.rxMbps)),metric(rateLabel("Output",p.txBasis),rate(p.txMbps)),metric("CRC counter",reading(p.crc)));
 if(!inspectedDevice?.private&&activeMode!=="private"){
 const a=demoInterfaceAssessment(p);grid.append(inspectorStateMetric("Administrative status",a.admin),inspectorStateMetric("Operational status",a.oper),metric("Intended role",a.role),metric("Availability assessment",a.health,a.health));
 const reason=metric("Assessment reason",a.reason);reason.classList.add("inspector-reason");grid.append(reason);
 }
 if(p.kind){
  grid.append(metric("Physical port capability",rate(p.nominalPortMbps)),
   metric("Reported RX / TX utilization",pct(p.rxUtil)+" / "+pct(p.txUtil)),
   metric("Calculated RX / TX utilization",calculatedUtil(p.rxBasis==="CLI"?p.rxMbps*1e6:null,p.capacityMbps)+" / "+
    calculatedUtil(p.txBasis==="CLI"?p.txMbps*1e6:null,p.capacityMbps)),
   metric("CLI averaging window",reading(p.rateWindow," s")),
   metric("Recorded RX / TX peak",rate(Number.isFinite(p.inputPeakBps)?p.inputPeakBps/1e6:null)+" / "+
    rate(Number.isFinite(p.outputPeakBps)?p.outputPeakBps/1e6:null)),
   metric("Recorded peak RX / TX utilization",calculatedUtil(p.inputPeakBps,p.capacityMbps)+" / "+calculatedUtil(p.outputPeakBps,p.capacityMbps)),
   metric("Input errors · cumulative",reading(p.inputErrors)),
   metric("RX / TX discards · cumulative",reading(p.inputDiscards)+" / "+reading(p.outputDiscards)),
   metric("Switchport mode",evidence(p.switchport)),
   metric("VLAN translation",p.vlanMappings?.map(([a,b])=>a+" → "+b).join(", ")||"Unknown"));
  const knownRoles=["active","standby","reserved","unused","decommissioned","unknown"];
  const role=typeof p.intent?.role==="string"?p.intent.role.toLowerCase():null;
  const recognized=knownRoles.includes(role)?role:null;
  const candidate=!p.intent&&/reserved for commissioning/i.test(p.description||"");
  grid.append(metric("Operator intent",recognized||p.intent?.role||"Unknown"),
   metric("Interface description",p.description||"Unknown"),
   metric("Description-based intent candidate",candidate?"Reserved · confirm with operator":"None identified"));
  const crc=inspectedDevice?.errorHistory?.filter(row=>row.interface===p.name&&row.metric==="crc_errors"
   &&row.direction==="input"&&row.timestamp===inspectedDevice.collectedAt)??[];
  const changes=new Set(crc.filter(row=>!row.reset).map(row=>row.increase));
  const reset=crc.some(row=>row.reset);
  grid.append(metric("Comparable input CRC change",reset?"Unknown · counter reset or wrap":
    changes.size===1?reading([...changes][0]):"Unknown"),
   metric("Output errors · cumulative",reading(p.outputErrors)));
  const reason=metric("Assessment reason",evidence(p.assessmentReason));reason.classList.add("inspector-reason");
  grid.append(metric("Interface type",p.kind),metric("Expected intent",evidence(p.intent)),reason);
 }
 el.replaceChildren(heading,grid);if(activeMode==="synthetic"&&inspectedDevice){const c=browserHistoryEnabled?syntheticComparison(inspectedDevice,previousSyntheticDevice(inspectedDevice,browserSnapshots,browserSelection)):null;el.append(renderDemoTroubleshooting(inspectedDevice,p,c))}el.hidden=false;el.onkeydown=e=>{if(e.key==="Escape"){e.preventDefault();collapse()}};button.onkeydown=e=>{if(e.key==="Escape"&&selectedPort===button&&!el.hidden){e.preventDefault();collapse()}};
}
function preference(key,value){
 try{if(value===undefined)return localStorage.getItem("netassure-ui-"+key);localStorage.setItem("netassure-ui-"+key,value)}catch{}
}
$("theme").addEventListener("click",()=>setTheme(!document.body.classList.contains("dark")));
function setTheme(dark){
 document.body.classList.toggle("dark",dark);$("theme").setAttribute("aria-pressed",String(dark));
 preference("theme",dark?"dark":"light");
}
$("device").addEventListener("change",()=>{const d=dataset?.devices.find(d=>d.id===$("device").value);if(d)render(d)});
let demo;
function normalizeImport(data){
 if(data?.schemaVersion===1)return data;
 if(data?.source!=="synthetic-browser"||data.parsing_status!=="synthetic_fixture"||!Array.isArray(data.records)||data.records.length>1024)throw Error("Unsupported format: expected NetAssure v1 or synthetic Network Engineering export");
 const dev=data.records.find(r=>r.type==="device"), ports=[];
 for(const r of data.records.filter(r=>typeof r.name==="string"&&r.counters)){
 const c=r.counters,capacityMbps=r.speedGbps*1000;
 if(!Number.isFinite(c.intervalSeconds)||c.intervalSeconds<=0||!Number.isFinite(c.rxDeltaOctets)||!Number.isFinite(c.txDeltaOctets))throw Error("Missing valid counter interval or deltas");
 ports.push({name:r.name,capacityMbps,state:["up","down"].includes(r.oper)?r.oper:"unknown",health:"UNKNOWN",rxMbps:c.rxDeltaOctets*8/c.intervalSeconds/1e6,txMbps:c.txDeltaOctets*8/c.intervalSeconds/1e6,crc:c.crcErrors});
 }
 if(!dev||!ports.length)throw Error("Missing device or interface records");
 return {schemaVersion:1,synthetic:true,devices:[{id:data.ci,name:data.ci,model:dev.model,cpu:null,memory:null,ports,hardware:[],alarms:[],topology:null}]};
}
function validate(data){
 const fail=()=>{throw Error("Invalid synthetic dataset schema")};
 const str=v=>typeof v==="string"&&v.length>0&&v.length<=160;
 const num=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e12;
 const percent=v=>v===null||(num(v)&&v<=100);
 const list=(v,max)=>Array.isArray(v)&&v.length<=max;
 const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 if(!obj(data)||data.schemaVersion!==1||data.synthetic!==true||!list(data.devices,32)||!data.devices.length)fail();
 const ids=new Set();
 for(const d of data.devices){
  if(!obj(d)||!str(d.id)||ids.has(d.id)||!str(d.model)||!str(d.name)||!percent(d.cpu)||!percent(d.memory)||!list(d.ports,512)||!list(d.hardware,128)||!list(d.alarms,512))fail();
  ids.add(d.id);const ports=new Set();
  for(const p of d.ports){
   if(!obj(p)||!str(p.name)||ports.has(p.name)||!["up","down","unknown"].includes(p.state)||!healths.includes(p.health)||!num(p.capacityMbps)||p.capacityMbps===0||!num(p.rxMbps)||!num(p.txMbps)||p.rxMbps>p.capacityMbps||p.txMbps>p.capacityMbps||!Number.isSafeInteger(p.crc)||p.crc<0)fail();
   for(const key of ["inputErrors","outputErrors","inputDiscards","outputDiscards"])if(p[key]!==undefined&&(!Number.isSafeInteger(p[key])||p[key]<0))fail();
   if(p.counterEpoch!==undefined&&!str(p.counterEpoch))fail();
   if(p.adminStatus!==undefined&&!["up","down","unknown"].includes(p.adminStatus))fail();
   if(p.operStatus!==undefined&&!["up","down","error-down","unknown"].includes(p.operStatus))fail();
   if(p.protocolStatus!==undefined&&!["up","down","unknown"].includes(p.protocolStatus))fail();
   if(p.intent!==undefined&&(!obj(p.intent)||!["active","standby","reserved","unused","decommissioned","unknown"].includes(p.intent.role)))fail();
   if(p.operStatus!==undefined&&p.state!==(p.operStatus==="error-down"?"down":p.operStatus))fail();
   ports.add(p.name);
  }
  for(const h of d.hardware)if(!obj(h)||!str(h.name)||!healths.includes(h.state))fail();
  for(const a of d.alarms)if(!obj(a)||!str(a.message)||!ports.has(a.interface)||!healths.includes(a.severity)||(a.alarmId!==undefined&&!str(a.alarmId)))fail();
  if(d.topology!==null&&(!obj(d.topology)||!str(d.topology.role)||!["peerLink","dad"].every(k=>d.topology[k]===null||str(d.topology[k]))))fail();
  if(d.topology?.links!==undefined&&(!obj(d.topology.links)||!["dad","peerLink","heartbeat"].every(k=>healths.includes(d.topology.links[k]))))fail();
  if(d.topology?.members!==undefined&&(!list(d.topology.members,128)||d.topology.members.some(m=>!obj(m)||!["Local","Peer"].includes(m.side)||!str(m.port)||!["Selected","Unselected","Unknown"].includes(m.state))))fail();
  if(d.redundancy!==undefined){
   const r=d.redundancy;if(!obj(r))fail();
   for(const k of ["mlag","lacp","stp"])if(r[k]!==undefined&&(!obj(r[k])||![true,false,null].includes(r[k].configured)))fail();
   if(r.mlag?.configured===false&&d.topology!==null)fail();
   if(r.lacp?.groups!==undefined){
    if(!list(r.lacp.groups,128)||r.lacp.configured===false&&r.lacp.groups.length)fail();
    const groupNames=new Set(),used=new Set();
    for(const g of r.lacp.groups){if(!obj(g)||!str(g.name)||groupNames.has(g.name)||!list(g.members,128)||!g.members.length)fail();groupNames.add(g.name);
     for(const m of g.members){if(!obj(m)||!ports.has(m.port)||used.has(m.port)||!["Selected","Unselected","Unknown"].includes(m.state)||typeof m.expected!=="boolean"||!num(m.capacityMbps)||m.capacityMbps<=0||d.ports.find(p=>p.name===m.port).capacityMbps!==m.capacityMbps)fail();used.add(m.port)}
    }
   }
   if(r.stp?.ports!==undefined){
    if(!list(r.stp.ports,512)||r.stp.configured===false&&r.stp.ports.length)fail();
    const seen=new Set();for(const p of r.stp.ports){if(!obj(p)||!ports.has(p.port)||seen.has(p.port)||!["root","designated","alternate","backup","unknown"].includes(p.role)||!["forwarding","discarding","learning","disabled","unknown"].includes(p.state))fail();seen.add(p.port)}
   }
  }
  if(d.vlanDependencies!==undefined){
   if(!list(d.vlanDependencies,256))fail();const vlanIds=new Set(),groups=new Set((d.redundancy?.lacp?.groups||[]).map(g=>g.name));
   for(const v of d.vlanDependencies){if(!obj(v)||!str(v.name)||!Number.isInteger(v.vlanId)||v.vlanId<1||v.vlanId>4094||vlanIds.has(v.vlanId)||!["tagged","untagged","unknown"].includes(v.tagging)||!list(v.aggregates,128)||!v.aggregates.length||new Set(v.aggregates).size!==v.aggregates.length||v.aggregates.some(g=>!groups.has(g)))fail();vlanIds.add(v.vlanId)}
  }
  if(d.services!==undefined){
   if(!list(d.services,128))fail();const names=new Set(),groupNames=new Set((d.redundancy?.lacp?.groups||[]).map(g=>g.name));
   for(const svc of d.services){
    if(!obj(svc)||!str(svc.name)||names.has(svc.name)||!list(svc.paths,32)||!svc.paths.length||!Number.isInteger(svc.minAvailablePaths)||svc.minAvailablePaths<1||svc.minAvailablePaths>svc.paths.length)fail();names.add(svc.name);
    const paths=new Set(),used=new Set();
    for(const path of svc.paths){
     if(!obj(path)||!str(path.name)||paths.has(path.name)||!list(path.resources,32)||!path.resources.length)fail();paths.add(path.name);
     for(const r of path.resources){
      if(!obj(r)||!str(r.name)||!["interface","lacp"].includes(r.kind)||!(r.kind==="interface"?ports.has(r.name):groupNames.has(r.name)))fail();
      const physical=r.kind==="interface"?[r.name]:d.redundancy.lacp.groups.find(g=>g.name===r.name).members.map(m=>m.port);
      for(const port of physical){if(used.has(port))fail();used.add(port)}
     }
    }
   }
  }
  if(d.storage!==undefined&&!percent(d.storage))fail();
  if(d.sensors!==undefined&&(!list(d.sensors,128)||d.sensors.some(t=>!obj(t)||!str(t.name)||!num(t.celsius)||!num(t.warning)||!num(t.critical)||t.warning>=t.critical||t.celsius>200||t.critical>200)))fail();
  for(const h of d.hardware)for(const key of ["voltageV","currentA","ratedWatts"])if(h[key]!==undefined&&!num(h[key]))fail();
  for(const h of d.hardware)if((h.running!==undefined&&typeof h.running!=="boolean")||(h.speedPercent!==undefined&&!percent(h.speedPercent))||(h.watts!==undefined&&!num(h.watts)))fail();
  if(d.neighbors!==undefined&&(!list(d.neighbors,512)||d.neighbors.some(n=>!obj(n)||!str(n.name)||!str(n.protocol)||!str(n.role)||!str(n.remote))))fail();
  if(d.snmp!==undefined&&(!obj(d.snmp)||!str(d.snmp.version)||!str(d.snmp.security)||!Number.isSafeInteger(d.snmp.targets)||d.snmp.targets<0))fail();
  if(d.history!==undefined){
   if(!list(d.history,288))fail();let previous=-Infinity;
   for(const p of d.history){if(!obj(p)||!str(p.timestamp)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(p.timestamp)||!Number.isFinite(Date.parse(p.timestamp))||new Date(p.timestamp).toISOString()!==p.timestamp||Date.parse(p.timestamp)<=previous||!num(p.rxMbps)||!num(p.txMbps))fail();previous=Date.parse(p.timestamp)}
  }
 }
 return data;
}
function load(data,label){validate(data);dataset=data;$("device").replaceChildren(...data.devices.map(d=>{const opt=node("option",d.model+" · "+d.name);opt.value=d.id;return opt}));render(data.devices[0]);$("source").textContent=label;$("status").textContent="Synthetic telemetry loaded. No live devices connected."}

/* Static portfolio history: fictional datasets only, scoped to this site and browser. */
let browserHistoryEnabled=false, browserSnapshots=[], browserSelection="";
const browserHistoryLimit=20;
function admitBrowserDataset(parsed){
 if(!parsed||typeof parsed!=="object")throw Error("Invalid dataset");
 const stack=[parsed];
 while(stack.length){
  const v=stack.pop();if(!v||typeof v!=="object")continue;
  if(v.private===true||v.synthetic===false||typeof v.classification==="string"&&/private|confidential|operational/i.test(v.classification))throw Error("Private or operational data is not accepted");
  for(const value of Object.values(v))if(value&&typeof value==="object")stack.push(value);
 }
 if(parsed.schemaVersion!==1&&!(parsed.source==="synthetic-browser"&&parsed.parsing_status==="synthetic_fixture"))throw Error("Synthetic dataset required");
 return validate(normalizeImport(parsed));
}
function browserHistoryDatabase(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open("netassure-synthetic-history-v1:"+location.pathname,1);
  request.onupgradeneeded=()=>request.result.createObjectStore("captures",{keyPath:"id"});
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error("Browser history database blocked"));
 });
}
function browserHistoryOperation(mode,operation){
 return browserHistoryDatabase().then(db=>new Promise((resolve,reject)=>{
  const tx=db.transaction("captures",mode),store=tx.objectStore("captures");
  let result;
  tx.oncomplete=()=>{db.close();resolve(result)};
  tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error("Browser history transaction failed"))};
  try{operation(store,v=>{result=v})}catch(e){tx.abort();reject(e)}
 }));
}
function sortBrowserCaptures(rows){
 return rows.sort((a,b)=>b.importedAt.localeCompare(a.importedAt)||b.id.localeCompare(a.id));
}
async function readBrowserHistory(){
 const rows=await browserHistoryOperation("readonly",(store,done)=>{const req=store.getAll();req.onsuccess=()=>done(req.result)});
 return sortBrowserCaptures(rows.filter(row=>{
  try{return typeof row.id==="string"&&typeof row.filename==="string"&&typeof row.importedAt==="string"&&Number.isFinite(Date.parse(row.importedAt))&&admitBrowserDataset(row.data)}catch{return false}
 })).slice(0,browserHistoryLimit);
}
async function saveBrowserCapture(data,filename){
 data=admitBrowserDataset(data);
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(data)));
 const id=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
 return browserHistoryOperation("readwrite",(store,done)=>{
  const req=store.getAll();
  req.onsuccess=()=>{
   const rows=req.result;
   if(rows.some(row=>row.id===id)){done({id,duplicate:true});return}
   const item={id,filename:String(filename).slice(0,255),importedAt:new Date().toISOString(),data};
   store.put(item);
   for(const old of sortBrowserCaptures([...rows,item]).slice(browserHistoryLimit))store.delete(old.id);
   done({id,duplicate:false});
  };
 });
}
function showBrowserCapture(id){
 browserSelection=id;
 const row=browserSnapshots.find(x=>x.id===id);
 if(!row){load(demo,"Synthetic demo");$("capture-meta").hidden=true;$("file-info").textContent="Synthetic JSON only · Max 2 MiB";return}
 load(admitBrowserDataset(row.data),"Browser synthetic history (not uploaded)");
 const el=$("capture-meta");
 const stamps=row.data.devices.map(d=>d.collectedAt);
 const stamp=stamps[0];
 const valid=!!syntheticStamp(row.data.devices[0])&&stamps.every(t=>t===stamp);
 el.replaceChildren(node("strong",row.filename),node("p","Imported "+formatTime(row.importedAt,"dual")+" · Browser-local synthetic history","muted"),node("p","Capture time: "+(valid?formatTime(stamp,"dual"):"Unknown · individual sample timestamps appear in the data"),"muted"));
 el.hidden=false;
 $("file-info").textContent="Synthetic JSON only · saved in this browser";
 $("status").textContent="Synthetic snapshot displayed. No data uploaded.";
}
function browserCaptureOptions(){
 const control=$("capture-select"),base=node("option","Bundled demo");base.value="";
 const options=browserSnapshots.map((row,i)=>{const o=node("option",(i===0?"Latest import · ":"")+row.filename+" · "+formatTime(row.importedAt,"dual"));o.value=row.id;return o});
 control.replaceChildren(base,...options);control.value=browserSelection;
 $("capture-control").hidden=false;
}
async function restoreBrowserHistory(){
 try{browserSnapshots=await readBrowserHistory();browserSelection=browserSnapshots[0]?.id||"";browserCaptureOptions();showBrowserCapture(browserSelection)}
 catch{$("status").textContent="Browser history unavailable. Synthetic imports still work in memory."}
}
async function clearBrowserHistory(){
 if(activeMode!=="synthetic"||importBusy||!confirm("Delete all saved synthetic snapshots in this browser?"))return;
 importBusy=true;$("import").disabled=true;$("reset").disabled=true;
 try{await browserHistoryOperation("readwrite",(store,done)=>{store.clear();done(true)});browserSnapshots=[];browserSelection="";browserCaptureOptions();showBrowserCapture("");$("status").textContent="Browser synthetic history cleared."}
 catch{$("status").textContent="Unable to clear browser history."}
 finally{importBusy=false;$("import").disabled=false;$("reset").disabled=false}
}

let privateToken=null, privateRevision=null, pollActive=false, privateAuthorized=false;
let activeMode="synthetic", modeEpoch=0, lastRefresh=null, selectedCapture="";
const launcherHelp="Run Start-NetAssurePrivate.ps1 to open a fresh authorized tab without restarting the server.";
function modeBanner(title,detail,tone=""){
 $("mode-title").textContent=title;
 $("mode-help").textContent=detail;
 $("mode-banner").className=("mode-banner "+tone).trim();
}
function clearPrivateDashboard(){
 $("network-topology")?.replaceChildren();
 dataset=null;inspectedDevice=null;privateRevision=null;privateAuthorized=false;selectedPort=null;lastRefresh=null;
 for(const id of ["device","verdict","kpis","findings-list","ports","inspector","chart","resources","management","paths","events","capture-meta"]){
  $(id).replaceChildren();
 }
 $("capture-meta").hidden=true;
 $("capture-control").hidden=true; $("capture-select").replaceChildren(); selectedCapture="";
 $("inspector").hidden=true;
 $("import").disabled=true;
}
function refreshMetadata(){
 const device=dataset?.devices[0],stamp=device?.collectedAt;
 const el=$("capture-meta");
 if(activeMode!=="private"||!stamp){el.hidden=true;return}
 const milliseconds=Date.now()-Date.parse(stamp);
 const age=Number.isFinite(milliseconds)&&milliseconds>=0?milliseconds:null;
 const minutes=age===null?null:Math.floor(age/60000);
 const ageText=minutes===null?"Unknown":minutes<60?minutes+" min":Math.floor(minutes/60)+" h";
 const freshness=age===null?"Unknown":age>86400000?"Stale (>24 h)":"Recent (≤24 h)";
 const meta=device.capture||{};
 const wasOpen=el.querySelector("details")?.open??false;
 const identity=node("div",undefined,"capture-identity");
 identity.append(node("strong",device.name),node("span","Alias "+device.id,"muted"),
   node("span",meta.latest?"Latest imported capture":"Historical capture","capture-state"),
   node("p",meta.filename||"Unknown · original filename was not retained","capture-filename"));
 const timing=node("dl",undefined,"capture-timing");
 function field(label,value){
  const cell=node("div");cell.append(node("dt",label,"muted"),node("dd",value));return cell;
 }
 timing.append(field("Capture time",formatTime(stamp,"dual")),field("Capture age",ageText+" · "+freshness),
   field("Last successful refresh",formatTime(lastRefresh,"dual")));
 const details=node("details",undefined,"capture-details");details.open=wasOpen;
 const extra=node("dl",undefined,"capture-timing");
 extra.append(field("File generation",formatTime(meta.generatedAt,"dual")),field("Imported at",formatTime(meta.importedAt,"dual")));
 details.append(node("summary","Source timestamps"),extra);
 el.replaceChildren(identity,timing,details);
 el.hidden=false;
}
function captureOptions(captures){
 const control=$("capture-select"),latest=node("option","Latest");latest.value="";
 const options=captures.slice(1).map(capture=>{
  const option=node("option",formatTime(capture.timestamp,"dual")+(capture.filename?" · "+capture.filename:""));
  option.value=capture.timestamp;return option;
 });
 if(selectedCapture&&selectedCapture===captures[0]?.timestamp){
  const pinned=node("option",formatTime(captures[0].timestamp,"dual")+" · selected capture");
  pinned.value=selectedCapture;options.unshift(pinned);
 }
 control.replaceChildren(latest,...options);control.value=selectedCapture;
 $("capture-control").hidden=!captures.length;
}
$("capture-select")?.addEventListener("change",event=>{
 if(browserHistoryEnabled&&activeMode==="synthetic"){if(!importBusy)showBrowserCapture(event.target.value);else event.target.value=browserSelection;return}
 selectedCapture=event.target.value;
 void refreshPrivate();
});
async function privateRequest(path,options={}){
 const response=await fetch("/_local/"+path,{...options,headers:{...options.headers,Authorization:"Bearer "+privateToken},
                                           cache:"no-store",redirect:"error",credentials:"omit"});
 const body=await response.json();
 if(!response.ok){const error=Error(body.error||"Private local server unavailable");error.status=response.status;throw error}
 return body;
}
async function refreshPrivate(){
 if(activeMode!=="private"||!privateToken||pollActive||importBusy)return;
 const epoch=modeEpoch,requested=selectedCapture;
 pollActive=true;
 try{
  const query=requested?"?capture="+encodeURIComponent(requested):"";
  const data=await privateRequest("snapshot"+query);
  if(epoch!==modeEpoch||requested!==selectedCapture)return;
  privateAuthorized=true;
  lastRefresh=new Date().toISOString();
  modeBanner("Private Operational Mode","Authorized loopback session · saved captures stay on this computer.","private-mode");
  $("source").textContent="Private operational · local only";
  if(!importBusy)$("import").disabled=false;
  captureOptions(data.captures||[]);
  if(data.revision!==privateRevision&&data.devices.length){
   dataset=data;privateRevision=data.revision;
   const d=data.devices[0],option=node("option",d.model+" · "+d.name);option.value=d.id;
   $("device").replaceChildren(option);render(d);
  }
  refreshMetadata();
  $("status").textContent=data.devices.length?"Private capture displayed. Checks for saved updates every 60 seconds.":"Private mode authorized. Drop a saved collector JSON report to begin.";
 }catch(error){
  if(epoch!==modeEpoch)return;
  if(error.status===404&&requested){selectedCapture="";return}
  if(error.status===401){
   privateToken=null;
   clearPrivateDashboard();
   modeBanner("Private Session Expired",launcherHelp,"mode-unverified");
   $("source").textContent="Authorization required";
   $("status").textContent="Private authorization expired. Import is disabled in this tab.";
   return;
  }
  if(!privateAuthorized)modeBanner("Private Mode Unverified",launcherHelp,"mode-unverified");
  $("status").textContent="Private refresh unavailable. Last successful view retained.";
 }finally{
  pollActive=false;
  if((epoch!==modeEpoch||requested!==selectedCapture)&&activeMode==="private"&&privateToken)void refreshPrivate();
 }
}
async function setMode(mode){
 if(activeMode==="enterprise"){window.dispatchEvent(new Event("netassure-enterprise-lock"));if(activeMode==="enterprise")clearEnterpriseMain();return}
 if(mode==="enterprise"){$("dashboard-mode").value=activeMode;document.getElementById("enterprise-test").scrollIntoView();return}
 if(importBusy){$("dashboard-mode").value=activeMode;return}
 const epoch=++modeEpoch;
 activeMode=mode;
 clearPrivateDashboard();
 $("dashboard-mode").value=mode;
 const operational=mode==="private";
 $("reset").textContent=operational?"Exit private mode":"Restore demo";
 $("reset").disabled=!operational&&!demo;
 document.querySelector("footer").textContent=operational?
  "NetAssure Web · Private saved-capture mode · No live device connections":
  "NetAssure Web · Synthetic portfolio demonstration · Not a live monitoring system";
 document.querySelector("#alarms h2").textContent=operational?"Active alarms":"Active demo alarms";
 document.querySelector("#history > .muted").textContent=operational?
  "Historical rates use comparable observations from private SQLite history.":
  "Synthetic aggregate input/output rates, Mbps · UTC";
 $("file-info").textContent=operational?"Saved collector JSON only · Max 4 MiB":"Synthetic JSON only · Max 2 MiB";
 if(operational){
  $("source").textContent=privateToken?"Verifying private session":"Authorization required";
  modeBanner(privateToken?"Verifying Private Mode":"Private Authorization Required",
             privateToken?"Checking authorization with the local server.":launcherHelp,"mode-unverified");
  $("status").textContent=privateToken?"Checking private session.":launcherHelp;
  await refreshPrivate();
  return;
 }
 modeBanner("Synthetic Demo Mode","Fictional data only. Operational captures require an authorized private tab.");
 try{
  if(!demo){
   const response=await fetch("data/demo.json");
   if(!response.ok)throw Error("Fixture unavailable");
   demo=validate(await response.json());
  }
  if(epoch!==modeEpoch)return;
  load(demo,"Synthetic demo");
  if(browserHistoryEnabled){browserSelection="";browserCaptureOptions()}
  $("import").disabled=false;$("reset").disabled=false;
 }catch{
  if(epoch===modeEpoch)$("status").textContent="Unable to load the demo dataset.";
 }
}
let importBusy=false;
async function importFile(file){
 if(!file||importBusy||$("import").disabled||(activeMode==="private"&&!privateAuthorized))return;
 importBusy=true;$("import").disabled=true;$("reset").disabled=true;
 try{
  if(!/\.json$/i.test(file.name))throw Error("Choose a .json file");
  if(file.size>(privateAuthorized?4:2)*1024*1024)throw Error("File exceeds "+(privateAuthorized?4:2)+" MiB limit");
  if(privateAuthorized){
   if(pollActive)throw Error("Wait for the current refresh and try again");
   await privateRequest("import",{method:"POST",headers:{"Content-Type":"application/json","X-NetAssure-Source-Filename":encodeURIComponent(file.name)},body:file});
   importBusy=false;selectedCapture="";
   await refreshPrivate();
   return;
  }
  let raw;
  try{raw=await file.text()}catch(e){throw Error("Browser cannot read this file. Copy it to a readable local folder and select it again; check Windows permissions")}
  const parsed=JSON.parse(raw.replace(/^\uFEFF/,""));
  if(parsed?.classification?.includes("PRIVATE")||parsed?.synthetic===false)throw Error("Private operational capture detected. This tab is in Synthetic Demo Mode. Run Start-NetAssurePrivate.ps1 and import in the tab marked Private Operational Mode");
  let data;
  try{data=browserHistoryEnabled?admitBrowserDataset(parsed):validate(normalizeImport(parsed))}catch(e){throw Error("Unsupported JSON schema. Use a synthetic NetAssure schema v1 dataset or supported synthetic capture")}

  if(browserHistoryEnabled){
   try{const saved=await saveBrowserCapture(data,file.name);browserSnapshots=await readBrowserHistory();browserSelection=saved.id;browserCaptureOptions();showBrowserCapture(saved.id);$("status").textContent=saved.duplicate?"Duplicate synthetic capture already saved.":"Synthetic capture saved in this browser. No upload.";return}
   catch{$("status").textContent="Browser storage unavailable; using memory only.";load(data,"Local synthetic file (not saved or uploaded)");$("capture-meta").hidden=true;browserSelection="";browserCaptureOptions();$("status").textContent="Browser storage unavailable; dataset loaded in memory only.";return}
  }
  load(data,"Local synthetic file (not uploaded)");
  $("file-info").textContent=file.name+" · "+(file.size/1024).toFixed(2)+" KiB";
  $("status").textContent="Import successful. "+data.devices.length+" device(s). Synthetic telemetry only.";
 }catch(e){
  if(activeMode==="private"&&privateToken&&e.status===401){
   importBusy=false;await refreshPrivate();return;
  }
  $("status").textContent="Import rejected: "+(e instanceof SyntaxError?"Invalid JSON syntax":e.message)+". Previous dataset retained.";
 }
 finally{importBusy=false;$("import").disabled=activeMode==="private"?!privateAuthorized:!demo;$("reset").disabled=activeMode!=="private"&&!demo;$("import").value=""}
}
$("import").addEventListener("change",()=>importFile($("import").files[0]));
const dropZone=$("drop-zone");
function fileDrag(e){return Array.from(e.dataTransfer?.types||[]).includes("Files")}
window.addEventListener("dragover",e=>{if(fileDrag(e))e.preventDefault()});
window.addEventListener("drop",e=>{if(fileDrag(e))e.preventDefault()});
dropZone.addEventListener("dragover",e=>{if(!fileDrag(e))return;e.preventDefault();e.dataTransfer.dropEffect=$("import").disabled?"none":"copy";dropZone.classList.add("drag-active")});
dropZone.addEventListener("dragleave",e=>{if(!dropZone.contains(e.relatedTarget))dropZone.classList.remove("drag-active")});
dropZone.addEventListener("drop",e=>{e.preventDefault();dropZone.classList.remove("drag-active");if($("import").disabled)return;const files=e.dataTransfer.files;if(files.length!==1){$("status").textContent="Drop one JSON file at a time.";return}importFile(files[0])});
$("reset").addEventListener("click",()=>{if(!importBusy)void setMode("synthetic")});
$("dashboard-mode").addEventListener("change",()=>void setMode($("dashboard-mode").value));
async function start(){
 const theme=preference("theme");
 if(theme)setTheme(theme==="dark");
 if(location.protocol==="file:"){
  $("status").textContent="Serve this dashboard over HTTP. Run Start-NetAssurePrivate.ps1 to use private mode.";
  $("import").disabled=true;$("reset").disabled=true;return;
 }
 let local=false;
 if(location.protocol==="http:"&&location.hostname==="127.0.0.1"){
  try{
   const response=await fetch("/_local/mode",{cache:"no-store",redirect:"error"});
   local=response.ok&&(await response.json()).privateMode===true;
  }catch{}
 }
 $("mode-controls").hidden=false;
 if(!local)$("dashboard-mode").querySelector('option[value="private"]')?.remove();
 if(local){
  const authorizeTab=()=>{
   const token=new URLSearchParams(location.hash.slice(1)).get("private");
   if(!token||!/^[A-Za-z0-9_-]{32,}$/.test(token))return false;
   privateToken=token;
   const section=preference("navigation");
   history.replaceState(null,"",location.pathname+location.search+
                        (section&&document.getElementById(section.slice(1))?section:""));
   return true;
  };
  window.addEventListener("hashchange",()=>{if(authorizeTab())void setMode("private")});
  authorizeTab();
  setInterval(refreshPrivate,60000);
 }
 browserHistoryEnabled=!local&&location.protocol==="https:"&&typeof indexedDB!=="undefined"&&!!globalThis.crypto?.subtle;
 await setMode(privateToken?"private":"synthetic");
 if(browserHistoryEnabled&&demo){
  importBusy=true;$("import").disabled=true;$("reset").disabled=true;
  const clear=node("button","Clear browser history");clear.id="clear-synthetic-history";clear.type="button";clear.addEventListener("click",()=>void clearBrowserHistory());$("reset").after(clear);
  try{await restoreBrowserHistory()}finally{importBusy=false;$("import").disabled=false;$("reset").disabled=false}
  modeBanner("Synthetic Demo Mode","Fictional data only · imports stay in this browser · never import production captures.");
 }
}
start();

function initNavigation(){
 const nav=document.querySelector(".grouped-nav"),buttons=[...nav.querySelectorAll(".nav-category")],panels=[...nav.querySelectorAll(".nav-subgroup")];
 const entries=[...nav.querySelectorAll('a[href^="#"]')].map(link=>({link,section:document.getElementById(link.hash.slice(1)),group:panels.indexOf(link.closest(".nav-subgroup"))})).filter(x=>x.section);
 entries.sort((a,b)=>a.section.compareDocumentPosition(b.section)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
 const toggle=$("mobile-nav-toggle"),mobileLabel=$("mobile-nav-label");
 function mobileOpen(open){toggle.setAttribute("aria-expanded",String(open));nav.classList.toggle("mobile-open",open)}
 toggle.addEventListener("click",()=>mobileOpen(toggle.getAttribute("aria-expanded")!=="true"));
 nav.addEventListener("keydown",e=>{if(e.key==="Escape"){mobileOpen(false);toggle.focus()}});
 let selected=0;
 function select(i){selected=i;buttons.forEach((b,j)=>b.setAttribute("aria-expanded",String(i===j)));panels.forEach((p,j)=>p.hidden=i!==j)}
 function activate(entry,follow=false){for(const {link} of entries){if(link===entry.link)link.setAttribute("aria-current","location");else link.removeAttribute("aria-current")}buttons.forEach((b,i)=>b.classList.toggle("nav-current",i===entry.group));if(follow)select(entry.group);mobileLabel.textContent=buttons[entry.group].textContent.trim().replace(/⌄$/,"").trim()+" · "+entry.link.textContent.trim()}
 buttons.forEach((b,i)=>b.addEventListener("click",()=>select(i)));
 for(const e of entries)e.link.addEventListener("click",()=>{activate(e,true);mobileOpen(false);preference("navigation",e.link.hash)});
 function sync(){const top=window.innerWidth>820?(document.querySelector("aside")?.getBoundingClientRect().bottom||0)+24:24;const visible=entries.filter(e=>!e.section.hidden&&e.section.getClientRects().length);let current=visible[0];for(const e of visible)if(e.section.getBoundingClientRect().top<=top)current=e;if(current)activate(current)}
 function hash(){const e=entries.find(x=>x.link.hash===location.hash);if(e)activate(e,true);else sync()}
 let pending=false;window.addEventListener("scroll",()=>{if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;sync()})}},{passive:true});window.addEventListener("resize",sync);window.addEventListener("hashchange",hash);hash();
}
initNavigation();

function initBackToTop(){const button=document.getElementById("back-to-top");if(!button)return;function sync(){button.hidden=window.scrollY<400}button.addEventListener("click",()=>{window.scrollTo({top:0,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"})});window.addEventListener("scroll",sync,{passive:true});sync()}
initBackToTop();


/* Fictional collector inventory sandbox. No SSH, credentials, storage or API writes. */
const collectorColumns=["id","profile","host","port","credential","jumpHost","jumpCredential","interval","enabled"];
function validateCollectorRow(r){
 if(!r||Object.keys(r).sort().join(",")!==[...collectorColumns].sort().join(","))throw Error("Unexpected inventory fields");
 if(!/^DEMO-[A-Za-z0-9_-]{1,40}$/.test(r.id))throw Error("Use fictional DEMO- aliases");
 if(!["extreme-exos","ce6863","huawei-vrp","cisco-ios"].includes(r.profile))throw Error("Unsupported profile");
 const host=x=>typeof x==="string"&&(/^[a-z0-9][a-z0-9.-]*\.example\.invalid$/i.test(x)||/^(192\.0\.2|198\.51\.100|203\.0\.113)\.(?:[1-9]|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])$/.test(x));
 if(!host(r.host)||r.jumpHost&&!host(r.jumpHost))throw Error("Use reserved documentation addresses or example.invalid hosts");
 if(!["EXOS","HUAWEI","CISCO"].includes(r.credential)|| (r.jumpHost?!["JUMP_A","JUMP_B","EXOS","HUAWEI","CISCO"].includes(r.jumpCredential):r.jumpCredential!==""))throw Error("Choose a fictional credential reference and consistent jump route");
 if(!/^\d+$/.test(String(r.port))||Number(r.port)<1||Number(r.port)>65535||!/^\d+$/.test(String(r.interval))||Number(r.interval)<1||Number(r.interval)>10080||!["true","false"].includes(r.enabled))throw Error("Invalid port, interval or enabled value");
 return {...r,port:String(Number(r.port)),interval:String(Number(r.interval))};
}
function parseCollectorCsv(raw){
 if(typeof raw!=="string"||raw.length>65536)throw Error("CSV exceeds 64 KiB");
 const lines=raw.replace(/^\uFEFF/,"").trim().split(/\r?\n/);
 if(lines.shift()!==collectorColumns.join(","))throw Error("Use exact template header; credentials are references only");
 if(!lines.length||lines.length>64)throw Error("Use 1–64 rows");
 return lines.map((line,i)=>{try{const cells=line.split(",");if(cells.length!==collectorColumns.length)throw Error("Unexpected column count");return validateCollectorRow(Object.fromEntries(collectorColumns.map((k,j)=>[k,cells[j].trim()]))) }catch(e){throw Error("Row "+(i+2)+": "+e.message)}});
}
function mergeCollectorRows(existing,added){
 if(existing.length+added.length>64)throw Error("Maximum 64 configured NEs");
 const seen=new Set(existing.map(r=>r.id.toLowerCase()));
 for(const r of added){validateCollectorRow(r);if(seen.has(r.id.toLowerCase()))throw Error("Duplicate NE alias: "+r.id);seen.add(r.id.toLowerCase())}
 return [...existing,...added];
}
function collectorYaml(rows){
 const q=JSON.stringify;
 return ["retention_days: 30","devices:"+(!rows.length?" []":""),...rows.flatMap(r=>["  - id: "+q(r.id),"    enabled: "+r.enabled,"    profile: "+q(r.profile),"    host: "+q(r.host),"    port: "+r.port,"    username_env: "+q(r.credential+"_USER"),"    password_env: "+q(r.credential+"_PASSWORD"),"    interval_minutes: "+r.interval,...(r.jumpHost?["    jump:","      host: "+q(r.jumpHost),"      port: 22","      username_env: "+q(r.jumpCredential+"_USER"),"      password_env: "+q(r.jumpCredential+"_PASSWORD")]:[])])].join("\n");
}
function initCollectorManagement(){
 const root=$("collector-content");if(!root)return;
 let rows=parseCollectorCsv(collectorColumns.join(",")+"\nDEMO-EXOS-01,extreme-exos,192.0.2.10,22,EXOS,,,15,false\nDEMO-CE-01,ce6863,192.0.2.20,22,HUAWEI,jump-a.example.invalid,JUMP_A,15,false"),pending=null,editing=null;
 const n=(tag,label,cls)=>node(tag,label,cls),btn=(label,fn)=>{const b=n("button",label);b.type="button";b.addEventListener("click",fn);return b};
 const statusLine=n("p","Fictional configuration only. No collection or credential entry.","muted");statusLine.setAttribute("role","status");
 const controls=n("div",undefined,"asset-finance-grid"),fields={};
 const options={profile:["extreme-exos","ce6863","huawei-vrp","cisco-ios"],credential:["EXOS","HUAWEI","CISCO"],jumpCredential:["","JUMP_A","JUMP_B","EXOS","HUAWEI","CISCO"],enabled:["false","true"]};
 const labels={id:"NE alias",profile:"Vendor profile",host:"Management IP / host",port:"SSH port",credential:"Device credential profile",jumpHost:"Jump server IP / hostname",jumpCredential:"Jump credential profile",interval:"Collection interval (min)",enabled:"Enabled"};
 for(const k of collectorColumns){const l=n("label",labels[k]),el=n(options[k]?"select":"input");if(options[k])for(const v of options[k]){const o=n("option",v||"None");o.value=v;el.append(o)}else{el.type="text";el.maxLength=160}fields[k]=el;l.append(el);controls.append(l)}
 const routeLabel=n("label","Connection method"),route=n("select");
 for(const [value,label] of [["direct","Direct SSH"],["jump","Jump Server"]]){const o=n("option",label);o.value=value;route.append(o)}
 routeLabel.append(route);controls.prepend(routeLabel);
 function syncRoute(){const jump=route.value==="jump";for(const k of ["jumpHost","jumpCredential"]){fields[k].closest("label").hidden=!jump;fields[k].disabled=!jump;if(!jump)fields[k].value=""}}
 route.addEventListener("change",syncRoute);
 const reset=()=>{editing=null;const v={id:"DEMO-EXOS-03",profile:"extreme-exos",host:"192.0.2.30",port:"22",credential:"EXOS",jumpHost:"",jumpCredential:"",interval:"15",enabled:"false"};for(const k of collectorColumns)fields[k].value=v[k];route.value="direct";syncRoute()};
 reset();
 const stats=n("div",undefined,"finding-values"),table=n("div",undefined,"ci-table-scroll"),yaml=n("pre",undefined,"collector-yaml");
 function draw(){stats.replaceChildren(metric("Configured NEs",rows.length),metric("Direct SSH",rows.filter(r=>!r.jumpHost).length),metric("Jump Server",rows.filter(r=>r.jumpHost).length),metric("Enabled",rows.filter(r=>r.enabled==="true").length));const t=n("table",undefined,"ci-table"),head=n("tr");for(const l of ["NE","Profile","Host","Route","Credential","Interval","Enabled","Actions"])head.append(n("th",l));t.append(head);for(const r of rows){const tr=n("tr"),act=n("td");act.append(btn("Edit",()=>{editing=r.id;for(const k of collectorColumns)fields[k].value=r[k];route.value=r.jumpHost?"jump":"direct";syncRoute();statusLine.textContent="Editing "+r.id}),btn("Remove",()=>{rows=rows.filter(x=>x.id!==r.id);if(editing===r.id)reset();draw()}));tr.append(...[r.id,r.profile,r.host,r.jumpHost?"Jump Server · "+r.jumpHost:"Direct SSH",r.credential,r.interval+" min",r.enabled].map(x=>n("td",x)),act);t.append(tr)}table.replaceChildren(t);yaml.textContent=collectorYaml(rows)}
 const save=btn("Save demo NE",()=>{try{if(route.value==="jump"&&!fields.jumpHost.value.trim())throw Error("Jump server address required");const r=validateCollectorRow(Object.fromEntries(collectorColumns.map(k=>[k,fields[k].value.trim()])));rows=mergeCollectorRows(rows.filter(x=>x.id!==editing),[r]);reset();draw();statusLine.textContent="Fictional inventory updated in memory."}catch(e){statusLine.textContent=e.message}});
 const bulk=n("textarea");bulk.rows=5;bulk.maxLength=65536;bulk.placeholder=collectorColumns.join(",");const preview=n("div");const apply=btn("Apply validated demo rows",()=>{try{if(!pending)return;rows=mergeCollectorRows(rows,pending);pending=null;apply.disabled=true;bulk.value="";preview.replaceChildren();draw();statusLine.textContent="Fictional bulk inventory updated in memory."}catch(e){statusLine.textContent=e.message}});apply.disabled=true;
 bulk.addEventListener("input",()=>{pending=null;apply.disabled=true;preview.replaceChildren()});
 const sample=btn("Load CSV template",()=>{bulk.value=collectorColumns.join(",")+"\nDEMO-EXOS-04,extreme-exos,198.51.100.4,22,EXOS,,,15,false\nDEMO-CE-04,ce6863,198.51.100.5,22,HUAWEI,jump-a.example.invalid,JUMP_A,15,false";bulk.dispatchEvent(new Event("input"))});
 const check=btn("Validate CSV",()=>{try{pending=parseCollectorCsv(bulk.value);mergeCollectorRows(rows,pending);preview.textContent=pending.length+" validated rows ready: "+pending.map(r=>r.id).join(", ");apply.disabled=false;statusLine.textContent="Validation passed."}catch(e){pending=null;apply.disabled=true;preview.textContent=e.message}});
 const creds=n("div",undefined,"finding-values");for(const x of ["EXOS","HUAWEI","CISCO","JUMP_A","JUMP_B"])creds.append(metric(x,"Credential reference"));
 root.replaceChildren(stats,table,n("h3","Add / edit network element"),controls,save,btn("Reset form",reset),n("h3","Credential profiles"),creds,n("p","Actual username and password entry is local-only. Never enter real addresses or secrets into this demo.","muted"),n("h3","Bulk onboarding · CSV"),n("p","Paste template CSV from Excel. Plain fields only; exact header required. Preview validates all rows before applying.","muted"),sample,bulk,check,apply,preview,n("h3","Generated YAML · Preview only"),yaml,statusLine);draw();
}
initCollectorManagement();
