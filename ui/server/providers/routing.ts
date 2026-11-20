// Runtime policy only. Reuses the exact existing adapters, never rebuilds a fence.
import type {SetupProvider} from '../../shared/setup.ts';
import type {MachineSetup} from '../../shared/setup.ts';
import type {ModelCatalog} from '../../shared/models.ts';
import type {TurnAdapter} from './turn.ts';
import {ProviderRegistry,descriptorFromAdapter,compatibleDefaults,type RequestSettingsSnapshot,type InvokedBridgeFactory} from './registry.ts';
import {CouncilAvailability,type AvailabilityCheck} from './council-availability.ts';
import type {createInvokedCodexBridge} from './invoked-bridge.ts';
import {initializeDefaultRoles} from '../setup-store.ts';

export type RoleRouting=()=>Promise<RequestSettingsSnapshot>;
export function roleRouting(o:{dir:string;adapters:TurnAdapter[];checks:AvailabilityCheck[];legacyAnswerer:()=>SetupProvider;claudeBridge?:boolean;codexInvokedBridge?:typeof createInvokedCodexBridge;codexThreadReplies?:boolean;codexSkillDiagrams?:boolean;catalogFor?:(id:SetupProvider)=>ModelCatalog|undefined}):RoleRouting&{initializeDefaults:(preferred?:readonly SetupProvider[])=>Promise<MachineSetup>} {
 const availability=new CouncilAvailability(o.checks);
 const bridge=(a:TurnAdapter,profile?:'skill-diagram'):InvokedBridgeFactory|undefined=>a.id==='codex'&&o.codexInvokedBridge?options=>o.codexInvokedBridge!({...options,adapter:a,profile,checkAvailability:async()=>{
  const state=(await availability.get()).find(p=>p.id==='codex');
  return state?.available?{available:true}:{available:false,code:'unsupported_cli',message:state?.reason??'Codex local availability could not be verified. No other provider was tried.'};
 }}):undefined;
 const descriptors=o.adapters.map(a=>descriptorFromAdapter(a,{detect:async()=>{
  const state=(await availability.get()).find(p=>p.id===a.id);
  return state?{available:state.available,reason:state.reason,version:state.version,notices:state.notices,codexImageFlag:state.codexImageFlag}:{available:false,reason:'Provider local metadata could not be verified. No other provider was tried.'};
 },invokedBridge:bridge(a),threadReplyBridge:o.codexThreadReplies?bridge(a):undefined,skillDiagramBridge:o.codexSkillDiagrams?bridge(a,'skill-diagram'):undefined,bridges:a.id==='claude'&&o.claudeBridge?{invoked:true,'thread-reply':true,'investigate-read':true,'skill-diagram':true}:undefined}));
 const registry=new ProviderRegistry(descriptors);
 let initial:Promise<MachineSetup>|undefined;
 const routing=()=>registry.snapshot(o.dir,async()=>{
  // A first-run suggestion is selected once, never recomputed as runtime fallback.
  initial??=availability.get().then(states=>compatibleDefaults(descriptors.filter(d=>states.some(s=>s.id===d.id&&s.available))));
  const setup=structuredClone(await initial),legacy=o.legacyAnswerer();
  // Preserve an explicit pre-machine-setup Pipeline choice, even if unavailable.
  // The legacy default Claude permits first-run compatible-only setup suggestions.
  if(legacy!=='claude'){setup.roles['normal-chat']=legacy;setup.providers[legacy].enabled=true;}
  return setup;
 },o.catalogFor);
 return Object.assign(routing,{initializeDefaults:(preferred:readonly SetupProvider[]=[])=>{
  const legacy=o.legacyAnswerer();return initializeDefaultRoles(o.dir,descriptors,preferred,legacy==='claude'?{}:{'normal-chat':legacy});
 }});
}
