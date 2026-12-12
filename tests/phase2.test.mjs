import {test} from "node:test";
import assert from "node:assert/strict";
import {validateProjection} from "../enterprise-projection.mjs";
import "../network-topology.js";

function fixture(version){
 const d={id:"a",name:"a",model:"synthetic",collectedAt:"2026-01-01T00:00:00Z",verdict:"UNKNOWN",cpu:null,memory:null,storage:null,alarmsComplete:false,ports:[],neighbors:[],alarms:[]};
 if(version>=2)Object.assign(d,{hardware:[],sensors:[],aggregates:[],topology:null,unresolvedCount:0,cpuProcesses:[]});
 if(version>=3)Object.assign(d,{stpDomains:[],relationshipStatus:{stp:null,mlag:null,lldp:null,lacp:null,mlagGroupCount:null}});
 if(version>=4){d.vlanInventory=[];d.relationshipStatus.vlan=null}
 if(version>=5){d.vrrpGroups=[];d.relationshipStatus.vrrp=null}
 if(version>=6){d.routingPeers=[{protocol:"BGP",peerIp:"192.0.2.2",peerRouterId:null,localRouterId:null,interface:null,state:"Established",areaId:null,sessionAge:null,processId:null,priority:null,localAs:65001,remoteAs:65002,prefixesReceived:0,enabled:null}];Object.assign(d.relationshipStatus,{ospf:null,bgp:null})}
 return {schemaVersion:version,classification:"FICTIONAL_ENTERPRISE_TEST",devices:[d]};
}
for(let i=1;i<=7;i++)test("schema v"+i,()=>assert.equal(validateProjection(fixture(i)).schemaVersion,i));
for(const [name,key,value] of [["bad IP","peerIp","999.1.1.1"],["bad AS","remoteAs",4294967296],["negative prefixes","prefixesReceived",-1],["extra credential","password","fictional"]]){
 test(name,()=>{const f=fixture(6);f.devices[0].routingPeers[0][key]=value;assert.throws(()=>validateProjection(f))});
}
test("logical relationships without LLDP",()=>{
 const d=fixture(6).devices[0];d.vrrpGroups=[{vrid:1,virtualIp:"192.0.2.1"}];
 const m=globalThis.NetAssureTopology.graph([d]);
 assert.deepEqual(m.edges.map(e=>e.protocol),["VRRP","BGP"]);
 assert.ok(m.edges.every(e=>!e.reciprocal));
});

const a={id:"A",name:"A",collectedAt:"2026-01-01T00:00:00Z",ports:["p1"],neighbors:[{device:"B",interface:"p1",port:"p2"}]};
const b={id:"B",name:"B",collectedAt:a.collectedAt,ports:["p2"],neighbors:[{device:"A",interface:"p2",port:"p1"}]};
const graph=globalThis.NetAssureTopology.graph;
test("reciprocal LLDP deduplication",()=>{
 const m=graph([a,b]);assert.equal(m.edges.length,1);assert.equal(m.edges[0].reciprocal,true);
});
test("stale capture not reciprocal",()=>{
 const m=graph([a,{...b,collectedAt:"2026-01-01T00:06:00Z"}]);assert.ok(m.edges.every(e=>!e.reciprocal));
});
test("ambiguous peer identity",()=>{
 const m=graph([a,b,{...b,id:"C"}]);assert.ok(m.edges.some(e=>e.state==="Ambiguous identity"));
});
test("all seven logical protocols without LLDP",()=>{
 const m=graph([{...a,neighbors:[],aggregates:[{name:"LAG1",members:[{port:"p1"}]}],vlanInventory:[{vlanId:10,name:"test"}],stpDomains:[{name:"s"}],relationshipStatus:{mlag:"reported_groups"},vrrpGroups:[{vrid:1}],routingPeers:[{protocol:"OSPF",peerRouterId:"192.0.2.1"},{protocol:"BGP",peerIp:"192.0.2.2"}]}]);
 assert.equal(new Set(m.edges.map(e=>e.protocol)).size,7);assert.ok(m.edges.every(e=>!e.reciprocal));
});

test("reserved management VLAN inventory",()=>{
 const f=fixture(6), row={vlanId:4095,name:"Mgmt",activePorts:null,totalPorts:null,virtualRouter:null,stpReported:null,vrrpReported:null};
 f.devices[0].vlanInventory=[row];assert.equal(validateProjection(f).schemaVersion,6);
 for(const [id,name] of [[4095,"Other"],[4096,"Mgmt"],[0,"Mgmt"]]){
  f.devices[0].vlanInventory=[{...row,vlanId:id,name}];assert.throws(()=>validateProjection(f));
 }
});
test("same chassis retains parallel LLDP observations",()=>{
 const m=graph([{...a,neighbors:[{device:"B",chassis:"00:11:22:33:44:55",interface:"p1",port:"p2"},{device:"B",chassis:"00:11:22:33:44:55",interface:"p3",port:"p4"}]}]);
 assert.equal(m.nodes.length,2);assert.equal(m.edges.length,2);assert.equal(m.edges[0].to,m.edges[1].to);
});
test("conflicting chassis names are not merged",()=>{
 const m=graph([{...a,neighbors:[{device:"B",chassis:"00:11:22:33:44:55",interface:"p1",port:"p2"},{device:"C",chassis:"00:11:22:33:44:55",interface:"p3",port:"p4"}]}]);
 assert.equal(m.nodes.length,3);assert.ok(m.edges[0].to!==m.edges[1].to);
});

function hardwareFixture(){
 const f=fixture(7),d=f.devices[0];
 d.hardware=[{name:"Fan 1",state:"NORMAL",speedPercent:null,watts:null,voltageV:null,currentA:null,ratedWatts:null,running:true,rpm:3000,reportedState:"normal"}];
 d.sensors=[{name:"Switch",health:"UNKNOWN",celsius:35.25,warning:null,critical:null,reportedNormalMaxC:60,reportedMaxC:70}];
 return f;
}
test("schema v7 hardware evidence",()=>assert.deepEqual(validateProjection(hardwareFixture()),hardwareFixture()));
for(const [key,value] of [["rpm",-1],["rpm",1.5],["reportedState","arbitrary text"],["password","fictional"]]){
 test("v7 rejects invalid hardware "+key+" "+value,()=>{const f=hardwareFixture();f.devices[0].hardware[0][key]=value;assert.throws(()=>validateProjection(f))});
}
test("truncated LLDP chassis stays separate",()=>{
 const neighbors=["p1","p3"].map(portName=>({device:"B",chassis:"00:11:22:33:44:55",truncated:true,interface:portName,port:portName}));
 const m=graph([{...a,neighbors}]);assert.equal(m.nodes.length,3);
});
