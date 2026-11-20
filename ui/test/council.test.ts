import {expect,it,afterEach,vi} from 'vitest';import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {CouncilService} from '../server/council.ts';import {SessionIndex} from '../server/harness/session-index.ts';import {Store} from '../server/store.ts';import {InkStore} from '../server/ink-store.ts';import {LedgerStore} from '../server/ledger-store.ts';import type {TurnAdapter} from '../server/providers/turn.ts';
import {defaultMachineSetup} from '../shared/setup.ts';
import {saveMachineSetup} from '../server/setup-store.ts';
import {ProviderRegistry,descriptorFromAdapter} from '../server/providers/registry.ts';
import {NormalChat} from '../server/chat/normal-answerer.ts';
import {QuestionStore} from '../server/harness/questions.ts';
it('a normal-chat model approval cannot authorize a different Council model',async()=>{
 const f=await setup(),dir=path.join(f.root,'config');await mkdir(dir);const previous=process.env.AITIARCH_CONFIG_DIR;process.env.AITIARCH_CONFIG_DIR=dir;
 try{
  const adapter:TurnAdapter={id:'codex',label:'Codex',safetyLabel:'contained',async *startTurn(){}};
  const settings=defaultMachineSetup();settings.providers.codex.enabled=true;settings.roles['normal-chat']='codex';settings.providers.codex.roles['normal-chat']={model:'normal-model',effort:null};settings.providers.codex.roles.council={model:'council-model',effort:null};await saveMachineSetup(dir,settings);
  const registry=new ProviderRegistry([descriptorFromAdapter(adapter,{detect:async()=>({available:true,reason:null})})]),routing=()=>registry.snapshot(dir);
  const service=new CouncilService({...f,store:await Store.open(f.root),ink:await InkStore.open(f.root),adapters:[adapter],routing});
  const normal=new NormalChat({index:f.index,questions:new QuestionStore(f.index.dir),root:f.root,adapters:[adapter],routing});
  const n=await normal.plan(f.session.id,'codex',await routing()),input={conversation:f.session.id,providers:['codex'],notes:[],question:'Synthetic?'};
  expect(n.input.hash).not.toBe((await service.plan(input)).hash);
  expect(await normal.approve(n.input,await routing())).toBe(true);expect(await normal.authorized(n.input,await routing())).toBe(true);expect((await service.plan(input)).needsApproval).toBe(true);
 }finally{if(previous===undefined)delete process.env.AITIARCH_CONFIG_DIR;else process.env.AITIARCH_CONFIG_DIR=previous;}
});
it('Council pins requested model settings in approval and rejects changed settings before a run',async()=>{
 const f=await setup(),dir=path.join(f.root,'config');await mkdir(dir);const previous=process.env.AITIARCH_CONFIG_DIR;process.env.AITIARCH_CONFIG_DIR=dir;
 try{
  const seen:any[]=[];const adapter:TurnAdapter={id:'codex',label:'Codex',safetyLabel:'contained',async *startTurn(input){seen.push(input);yield {type:'complete',answer:'June.\n<claims>[{"source":"N1","quote":"Launch in June."}]</claims>'};}};
  const settings=defaultMachineSetup();settings.providers.codex.enabled=true;settings.providers.codex.model='selected-model';await saveMachineSetup(dir,settings);
  const registry=new ProviderRegistry([descriptorFromAdapter(adapter,{detect:async()=>({available:true,reason:null})})]);
  const service=new CouncilService({...f,store:await Store.open(f.root),ink:await InkStore.open(f.root),adapters:[adapter],routing:()=>registry.snapshot(dir)});
  const input={conversation:f.session.id,providers:['codex'],notes:['plan.md'],question:'Month?'};
  const p=await service.plan(input);expect(p.providers[0].selection).toEqual({model:'selected-model',effort:null});await service.approve({...input,hash:p.hash});
  await service.run(input);expect(seen[0].selection.model).toBe('selected-model');
  settings.providers.codex.model='changed-model';await saveMachineSetup(dir,settings);
  expect((await service.plan(input)).needsApproval).toBe(true);await expect(service.run(input)).rejects.toThrow('plan_required');expect(seen).toHaveLength(1);
 }finally{if(previous===undefined)delete process.env.AITIARCH_CONFIG_DIR;else process.env.AITIARCH_CONFIG_DIR=previous;}
});
it('explains a protected note without reading or sending it and keeps other context denials',async()=>{
 const f=await setup();const input={conversation:f.session.id,providers:['codex'],notes:['notebook.md'],question:'Synthetic?'};
 await expect(f.service.plan(input)).rejects.toThrow('protected_note');
 await expect(f.service.plan({...input,notes:['.env.md']})).rejects.toThrow('protected_note');
 await expect(f.service.plan({...input,notes:['../outside.md']})).rejects.toThrow('notes_only');
 expect(f.seen).toHaveLength(0);
});
const roots:string[]=[];afterEach(async()=>{vi.restoreAllMocks();for(const r of roots.splice(0)){console.info('CLEANUP TARGET:',r);await rm(r,{recursive:true,force:true});}});
async function setup(){const root=await mkdtemp(path.join(os.tmpdir(),'aitiarch-council-test-'));roots.push(root);await writeFile(path.join(root,'plan.md'),'Launch in June. api_key=sk-SYNTHETIC000000000000');const store=await Store.open(root),ink=await InkStore.open(root),index=await SessionIndex.open(path.join(root,'private-index')),session=await index.create({mode:'chat',label:'Synthetic'});const ledger=new LedgerStore(root);const seen:any[]=[];const adapter=(id:string,fail=false):TurnAdapter=>({id,label:id,safetyLabel:'contained',async *startTurn(input){seen.push(input);if(fail)throw Error('synthetic');yield {type:'complete',answer:'June.\n<claims>[{"source":"N1","quote":"Launch in June."}]</claims>'};}});const service=new CouncilService({store,ink,index,ledger,adapters:[adapter('codex'),adapter('kiro',true)]});return {root,service,index,session,ledger,seen};}
it('requires a council approval and rejects provider growth; notes approval does not cover council',async()=>{const f=await setup(),input={conversation:f.session.id,providers:['codex'],notes:['plan.md'],question:'What month?'};await expect(f.service.run(input)).rejects.toThrow('plan_required');const plan=await f.service.plan(input);expect(plan.profile).toBe('council');expect(plan.needsApproval).toBe(true);await f.service.approve({...input,hash:plan.hash});expect((await f.service.plan(input)).needsApproval).toBe(false);await expect(f.service.run({...input,providers:['codex','kiro']})).rejects.toThrow('plan_required');expect(f.seen).toHaveLength(0);});
it('records the Codex version once without prompt or answer content',async()=>{const f=await setup();const adapter:TurnAdapter={id:'codex',label:'Codex',safetyLabel:'contained',status:()=>({version:'0.167.0'}),async *startTurn(){yield {type:'complete',answer:'June.\n<claims>[{"source":"N1","quote":"Launch in June."}]</claims>'};}};const service=new CouncilService({store:await Store.open(f.root),ink:await InkStore.open(f.root),index:f.index,ledger:f.ledger,adapters:[adapter]});const input={conversation:f.session.id,providers:['codex'],notes:['plan.md'],question:'What month?'};const p=await service.plan(input);await service.approve({...input,hash:p.hash});await service.run(input);await service.run(input);const events=(await f.ledger.read()).events.filter(e=>e.event==='cli_version');expect(events).toHaveLength(1);expect(events[0].cli).toEqual({provider:'codex',version:'0.167.0',session:f.session.id});expect(JSON.stringify(events)).not.toMatch(/June|What month|Launch/);});
it('one failure leaves the other answer and records content-free ledger entries',async()=>{const f=await setup(),input={conversation:f.session.id,providers:['codex','kiro'],notes:['plan.md'],question:'What month?'};const plan=await f.service.plan(input);await f.service.approve({...input,hash:plan.hash});const r=await f.service.run(input);expect(r.results.map(x=>x.status)).toEqual(['ok','error']);expect(f.seen[0].notes[0].text).not.toContain('sk-SYNTHETIC');const ledger=await f.ledger.read();expect(ledger.events.filter(x=>x.event==='council_turn')).toHaveLength(2);expect(JSON.stringify(ledger)).not.toContain('Launch');expect(JSON.stringify(ledger)).not.toContain('What month');});
it('rejects repo, file, diagram and transcript context before reading or calling',async()=>{const f=await setup(),base={conversation:f.session.id,providers:['codex'],notes:['plan.md'],question:'What?'};for(const extra of [{repo:true},{files:['src/a.ts']},{diagrams:['x']},{context:[{moduleId:'codex-sessions'}]}])await expect(f.service.plan({...base,...extra})).rejects.toThrow('notes_only');for(const note of ['../a.md','.env.md','ui-state.json','private/secret.md'])await expect(f.service.plan({...base,notes:[note]})).rejects.toThrow();expect(f.seen).toHaveLength(0);});
it('refuses a forged approval hash',async()=>{const f=await setup(),input={conversation:f.session.id,providers:['codex'],notes:[],question:'Hello?'};await expect(f.service.approve({...input,hash:'0'.repeat(64)})).rejects.toThrow('plan_changed');});
it('ledger failure never loses a council reply',async()=>{const f=await setup();vi.spyOn(f.ledger,'append').mockRejectedValue(Error('synthetic lock'));vi.spyOn(console,'warn').mockImplementation(()=>{});const input={conversation:f.session.id,providers:['codex'],notes:['plan.md'],question:'What month?'};const p=await f.service.plan(input);await f.service.approve({...input,hash:p.hash});const r=await f.service.run(input);expect(r.results[0].status).toBe('ok');expect(r.ledgerUnavailable).toBe(true);expect(console.warn).toHaveBeenCalled();});
it('a damaged Council grant preserves the conversation but requires approval again',async()=>{const f=await setup(),file=path.join(f.root,'private-index','sessions.json'),saved=JSON.parse(await readFile(file,'utf8'));saved.sessions[0].councilGrant={profile:'council'};await writeFile(file,JSON.stringify(saved));const s=await f.index.get(f.session.id);expect(s?.id).toBe(f.session.id);expect(s?.councilGrant).toBeUndefined();});
it('runs providers concurrently and refuses invalid claims independently',async()=>{
 const f=await setup();let started=0,release!:()=>void;const barrier=new Promise<void>(r=>{release=r;});
 const adapter=(id:string,bad:boolean):TurnAdapter=>({id,label:id,safetyLabel:'contained',async *startTurn(){if(++started===2)release();await barrier;yield {type:'complete',answer:bad?'June.\n<claims>[{"source":"N1","quote":"Not in the note."}]</claims>':'June.\n<claims>[{"source":"N1","quote":"Launch in June."}]</claims>'};}});
 const service=new CouncilService({...f,store:await Store.open(f.root),ink:await InkStore.open(f.root),adapters:[adapter('codex',false),adapter('kiro',true)]});
 const input={conversation:f.session.id,providers:['codex','kiro'],notes:['plan.md'],question:'What month?'};const p=await service.plan(input);await service.approve({...input,hash:p.hash});const r=await service.run(input);expect(started).toBe(2);expect(r.results.map(r=>[r.status,r.code??null])).toEqual([['ok',null],['error','answer_validation']]);
});
