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
for(let i=1;i<=6;i++)test("schema v"+i,()=>assert.equal(validateProjection(fixture(i)).schemaVersion,i));
for(const [name,key,value] of [["bad IP","peerIp","999.1.1.1"],["bad AS","remoteAs",4294967296],["negative prefixes","prefixesReceived",-1],["extra credential","password","fictional"]]){
 test(name,()=>{const f=fixture(6);f.devices[0].routingPeers[0][key]=value;assert.throws(()=>validateProjection(f))});
}
test("logical relationships without LLDP",()=>{
 const d=fixture(6).devices[0];d.vrrpGroups=[{vrid:1,virtualIp:"192.0.2.1"}];
 const m=globalThis.NetAssureTopology.graph([d]);
 assert.deepEqual(m.edges.map(e=>e.protocol),["VRRP","BGP"]);
 assert.ok(m.edges.every(e=>!e.reciprocal));
});
