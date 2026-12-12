// Strict allowlist for enterprise projection v1. Never pass this data to synthetic history.
export function validateProjection(data){
 const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join(",")===keys.split(",").sort().join(",");
 const str=(v,n=256)=>v===null||typeof v==="string"&&v.length<=n&&!/[\x00-\x1f]/.test(v);
 const num=v=>v===null||typeof v==="number"&&Number.isFinite(v);
 const list=(v,n)=>Array.isArray(v)&&v.length<=n;
 const fail=()=>{throw Error("Unsupported enterprise projection")};
 if(!exact(data,"schemaVersion,classification,devices")||![1,2,3,4,5,6,7].includes(data.schemaVersion)||!["ENTERPRISE_OPERATIONAL_PROJECTION","FICTIONAL_ENTERPRISE_TEST"].includes(data.classification)||!list(data.devices,64)||!data.devices.length)fail();
 const ids=new Set();
 for(const d of data.devices){
  if(!exact(d,"id,name,model,collectedAt,verdict,cpu,memory,storage,alarmsComplete,ports,neighbors,alarms"+(data.schemaVersion>=2?",hardware,sensors,aggregates,topology,unresolvedCount,cpuProcesses"+(data.schemaVersion>=3?",stpDomains,relationshipStatus"+(data.schemaVersion>=4?",vlanInventory"+(data.schemaVersion>=5?",vrrpGroups"+(data.schemaVersion>=6?",routingPeers":""):""):""):""):""))||!str(d.id,64)||!d.id||ids.has(d.id.toLowerCase())||!str(d.name)||!str(d.model)||!str(d.verdict,32)||!str(d.collectedAt,40)||!Number.isFinite(Date.parse(d.collectedAt))||!/(Z|[+-]\d\d:\d\d)$/.test(d.collectedAt)||![d.cpu,d.memory,d.storage].every(num)||typeof d.alarmsComplete!=="boolean"||!list(d.ports,1024)||!list(d.neighbors,2048)||!list(d.alarms,4096))fail();
  if(data.schemaVersion>=2){
   const shape=(o,t,n=[],b=[])=>exact(o,[...t,...n,...b].join(","))&&t.every(k=>str(o[k]))&&n.every(k=>num(o[k]))&&b.every(k=>typeof o[k]==="boolean");
   if(!Number.isSafeInteger(d.unresolvedCount)||d.unresolvedCount<0||!list(d.hardware,256)||!list(d.sensors,256)||!list(d.aggregates,256)||!list(d.cpuProcesses,512))fail();
   for(const h of d.hardware)if(!shape(h,["name","state",...(data.schemaVersion>=7?["reportedState"]:[])],["speedPercent","watts","voltageV","currentA","ratedWatts",...(data.schemaVersion>=7?["rpm"]:[])],["running"])||!h.name||data.schemaVersion>=7&&(h.rpm!==null&&(!Number.isSafeInteger(h.rpm)||h.rpm<0)||![null,"normal","supply","ok","fault","abnormal","failed","notsupply","off","empty","unknown"].includes(h.reportedState)))fail();
   for(const t of d.sensors)if(!shape(t,["name","health"],["celsius","warning","critical",...(data.schemaVersion>=7?["reportedNormalMaxC","reportedMaxC"]:[])])||!t.name||!Number.isFinite(t.celsius))fail();
   for(const c of d.cpuProcesses)if(!shape(c,["process"],["fiveSecondPercent","oneMinutePercent","peakPercent"])||!c.process)fail();
   for(const g of d.aggregates){
    if(!exact(g,"name,mode,selectedKnownMbps,selectedCapacityComplete,memberInventoryComplete,members")||!str(g.name)||!g.name||!str(g.mode)||!num(g.selectedKnownMbps)||typeof g.selectedCapacityComplete!=="boolean"||typeof g.memberInventoryComplete!=="boolean"||!list(g.members,1024))fail();
    for(const m of g.members)if(!shape(m,["port","selection","physical"],["capacityMbps"],["configured"])||!m.port)fail();
   }
   if(data.schemaVersion>=3){
    if(!list(d.stpDomains,256)||!shape(d.relationshipStatus,["stp","mlag","lldp","lacp",...(data.schemaVersion>=4?["vlan"]:[]),...(data.schemaVersion>=5?["vrrp"]:[]),...(data.schemaVersion>=6?["ospf","bgp"]:[])],["mlagGroupCount"]))fail();
    if(d.relationshipStatus.mlagGroupCount!==null&&(!Number.isSafeInteger(d.relationshipStatus.mlagGroupCount)||d.relationshipStatus.mlagGroupCount<0))fail();
    for(const r of d.stpDomains){
     if(!exact(r,"name,bridgeId,rootBridge,rootPort,tag,portCount,rootCost,enabled")||!r.name||!["name","bridgeId","rootBridge","rootPort"].every(k=>str(r[k]))||!["tag","portCount","rootCost"].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0)||![true,false,null].includes(r.enabled))fail();
    }
   }
   if(data.schemaVersion>=4){
    if(!list(d.vlanInventory,8192))fail();
    const count=v=>v===null||Number.isSafeInteger(v)&&v>=0&&v<=65535;
    for(const r of d.vlanInventory){
     if(!exact(r,"vlanId,name,activePorts,totalPorts,virtualRouter,stpReported,vrrpReported")||!Number.isSafeInteger(r.vlanId)||r.vlanId<1||(r.vlanId>4094&&!(r.vlanId===4095&&typeof r.name==='string'&&r.name.toLowerCase()==='mgmt'))||!str(r.name)||!r.name||!str(r.virtualRouter)||!count(r.activePorts)||!count(r.totalPorts)||r.activePorts!==null&&r.totalPorts!==null&&r.activePorts>r.totalPorts||![true,false,null].includes(r.stpReported)||![true,false,null].includes(r.vrrpReported))fail();
    }
   }
    const ip=v=>{if(v===null)return true;if(typeof v!=="string"||v.length>45)return false;if(/^(?:\d{1,3}\.){3}\d{1,3}$/.test(v))return v.split(".").every(x=>Number(x)<=255&&String(Number(x))===x);if(!/^[0-9a-fA-F:]+$/.test(v)||!v.includes(":"))return false;const parts=v.split("::");if(parts.length>2)return false;const groups=parts.flatMap(x=>x?x.split(":"):[]);return groups.every(x=>/^[0-9a-fA-F]{1,4}$/.test(x))&&(parts.length===2?groups.length<8:groups.length===8)};
   if(data.schemaVersion>=5){
    if(!list(d.vrrpGroups,8192))fail();

    for(const r of d.vrrpGroups){
     if(!exact(r,"scope,state,virtualIp,masterIp,masterMac,vrid,priority,enabled")||!str(r.scope)||!r.scope||!Number.isSafeInteger(r.vrid)||r.vrid<1||r.vrid>255||![null,"master","backup","init"].includes(r.state)||r.priority!==null&&(!Number.isSafeInteger(r.priority)||r.priority<0||r.priority>255)||!ip(r.virtualIp)||!ip(r.masterIp)||r.masterMac!==null&&(typeof r.masterMac!=="string"||! /^(?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$/.test(r.masterMac))||![true,false,null].includes(r.enabled))fail();
    }
   }
   if(data.schemaVersion>=6){
    if(!list(d.routingPeers,8192))fail();
    const boundedInt=(v,min,max)=>v===null||Number.isSafeInteger(v)&&v>=min&&v<=max;
    for(const r of d.routingPeers){
     if(!exact(r,"protocol,peerIp,peerRouterId,localRouterId,interface,state,areaId,sessionAge,processId,priority,localAs,remoteAs,prefixesReceived,enabled")||!["OSPF","BGP"].includes(r.protocol)||!str(r.state)||!r.state||!(r.peerIp||r.peerRouterId)||!["peerIp","peerRouterId","localRouterId","areaId"].every(k=>ip(r[k]))||!str(r.interface)||!str(r.sessionAge)||!boundedInt(r.processId,0,4294967295)||!boundedInt(r.priority,0,255)||!boundedInt(r.localAs,1,4294967295)||!boundedInt(r.remoteAs,1,4294967295)||!boundedInt(r.prefixesReceived,0,4294967295)||![true,false,null].includes(r.enabled))fail();
    }
   }
   const t=d.topology;
   if(t!==null){
    if(!exact(t,"role,dad,peerLink,peerLinkPhysical,stpRootBridge,dadSource,peerLinkSource,selectedAvailableMbps,links,members")||!["role","dad","peerLink","peerLinkPhysical","stpRootBridge","dadSource","peerLinkSource"].every(k=>str(t[k]))||!num(t.selectedAvailableMbps)||!shape(t.links,["dad","peerLink","heartbeat"])||!list(t.members,1024))fail();
    for(const m of t.members)if(!shape(m,["side","port","state"])||!m.port)fail();
   }
  }
  ids.add(d.id.toLowerCase());const ports=new Set();
  for(const p of d.ports){if(!exact(p,"name,state,physical,protocol,health,capacityMbps,rxMbps,txMbps,crc,rxUtil,txUtil")||!p.name||ports.has(p.name)||!["name","state","physical","protocol","health"].every(k=>str(p[k],128))||!["capacityMbps","rxMbps","txMbps","crc","rxUtil","txUtil"].every(k=>num(p[k])))fail();ports.add(p.name)}
  for(const n of d.neighbors)if(!exact(n,"interface,device,port,chassis,truncated")||!["interface","device","port","chassis"].every(k=>str(n[k]))||typeof n.truncated!=="boolean")fail();
  for(const a of d.alarms)if(!exact(a,"severity,interfaces,message")||!str(a.severity,32)||!list(a.interfaces,64)||!a.interfaces.every(v=>str(v,128))||a.message!=="Observed device alarm; details retained locally")fail();
 }
 return data;
}
