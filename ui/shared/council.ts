/** Separate, additive grant profile. Existing notes/diagram/Investigate grants confer no Council rights. */
export type CouncilProvider='claude'|'codex'|'kiro';
export interface CouncilGrant {v:1;profile:'council';project:string;session:string;providers:CouncilProvider[];deadlinesMs:Partial<Record<CouncilProvider,number>>;settingsKeys?:Partial<Record<CouncilProvider,string>>;confirmed:string}
export function validCouncilGrant(v:unknown):v is CouncilGrant{
 if(!v||typeof v!=='object'||Array.isArray(v))return false;const g=v as CouncilGrant;
 if(g.settingsKeys!==undefined){
  if(!g.settingsKeys||typeof g.settingsKeys!=='object'||Array.isArray(g.settingsKeys)||!Array.isArray(g.providers))return false;
  for(const [id,key]of Object.entries(g.settingsKeys))if(!g.providers.includes(id as CouncilProvider)||typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))return false;
 }
 return Object.keys(g).filter(k=>k!=='settingsKeys').sort().join()==='confirmed,deadlinesMs,profile,project,providers,session,v'&&g.v===1&&g.profile==='council'&&typeof g.project==='string'&&/^[a-f0-9]{16}$/.test(g.project)&&typeof g.session==='string'&&/^[a-f0-9-]{36}$/.test(g.session)&&typeof g.confirmed==='string'&&/^[a-f0-9]{64}$/.test(g.confirmed)&&Array.isArray(g.providers)&&g.providers.length>0&&g.providers.length<=3&&new Set(g.providers).size===g.providers.length&&g.providers.every(id=>['claude','codex','kiro'].includes(id))&&!!g.deadlinesMs&&Object.keys(g.deadlinesMs).sort().join()===g.providers.slice().sort().join()&&g.providers.every(id=>{const deadline=g.deadlinesMs[id];return typeof deadline==='number'&&Number.isInteger(deadline)&&deadline>=100&&deadline<=180000;});
}
