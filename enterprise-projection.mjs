// Strict allowlist for enterprise projection v1. Never pass this data to synthetic history.
export function validateProjection(data){
 const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join(",")===keys.split(",").sort().join(",");
 const str=(v,n=256)=>v===null||typeof v==="string"&&v.length<=n&&!/[\x00-\x1f]/.test(v);
 const num=v=>v===null||typeof v==="number"&&Number.isFinite(v);
 const list=(v,n)=>Array.isArray(v)&&v.length<=n;
 const fail=()=>{throw Error("Unsupported enterprise projection")};
 if(!exact(data,"schemaVersion,classification,devices")||data.schemaVersion!==1||!["ENTERPRISE_OPERATIONAL_PROJECTION","FICTIONAL_ENTERPRISE_TEST"].includes(data.classification)||!list(data.devices,64)||!data.devices.length)fail();
 const ids=new Set();
 for(const d of data.devices){
  if(!exact(d,"id,name,model,collectedAt,verdict,cpu,memory,storage,alarmsComplete,ports,neighbors,alarms")||!str(d.id,64)||!d.id||ids.has(d.id.toLowerCase())||!str(d.name)||!str(d.model)||!str(d.verdict,32)||!str(d.collectedAt,40)||!Number.isFinite(Date.parse(d.collectedAt))||!/(Z|[+-]\d\d:\d\d)$/.test(d.collectedAt)||![d.cpu,d.memory,d.storage].every(num)||typeof d.alarmsComplete!=="boolean"||!list(d.ports,1024)||!list(d.neighbors,2048)||!list(d.alarms,4096))fail();
  ids.add(d.id.toLowerCase());const ports=new Set();
  for(const p of d.ports){if(!exact(p,"name,state,physical,protocol,health,capacityMbps,rxMbps,txMbps,crc,rxUtil,txUtil")||!p.name||ports.has(p.name)||!["name","state","physical","protocol","health"].every(k=>str(p[k],128))||!["capacityMbps","rxMbps","txMbps","crc","rxUtil","txUtil"].every(k=>num(p[k])))fail();ports.add(p.name)}
  for(const n of d.neighbors)if(!exact(n,"interface,device,port,chassis,truncated")||!["interface","device","port","chassis"].every(k=>str(n[k]))||typeof n.truncated!=="boolean")fail();
  for(const a of d.alarms)if(!exact(a,"severity,interfaces,message")||!str(a.severity,32)||!list(a.interfaces,64)||!a.interfaces.every(v=>str(v,128))||a.message!=="Observed device alarm; details retained locally")fail();
 }
 return data;
}
