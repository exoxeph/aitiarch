// What a newer Claude CLI (seen offline on 2.1.336) does at session start: it ships built-in plugins that load even in safe
// mode, and stamps its progress events with written_at. Synthetic events only, no executable.
import {describe,expect,it} from 'vitest';
import {chatSessionArguments,claudeArguments,investigateSessionArguments} from '../server/providers/claude-arguments.ts';
import {inspectClaudeCanary} from '../server/providers/claude-canary.ts';
import {IsolationMonitor,normalizeClaudeEvent} from '../server/providers/claude-events.ts';
import {inspectThinkingTokens} from '../server/providers/thinking-status.ts';

const session={id:'00000000-0000-4000-8000-000000000000',resume:false,addendumFile:'addendum.md'};
const settings=(args:string[])=>JSON.parse(args[args.indexOf('--settings')+1]);

describe('built-in plugins',()=>{
 it.each([['one-off',claudeArguments()],['chat',chatSessionArguments(session)],['investigate',investigateSessionArguments(session)]])('are switched off in the %s profile',(_,args)=>{
  const value=settings(args);
  expect(value.disableAllHooks).toBe(true);
  expect(Object.values(value.enabledPlugins).every(on=>on===false)).toBe(true);
  for(const name of ['agents-md','privacy','plugin-authoring','verbs','sec-default','you-should-know'])expect(value.enabledPlugins['cc-plugin-'+name+'@builtin']).toBe(false);
 });
 it('names a built-in plugin that still loads, and never any other plugin',()=>{
  const start=(source:string)=>new IsolationMonitor().observe(normalizeClaudeEvent({type:'system',subtype:'init',tools:[],mcp_servers:[],plugins:[{name:'x',source}]}));
  expect(()=>start('cc-plugin-brand-new@builtin')).toThrow('built-in cc-plugin-brand-new@builtin still loaded');
  expect(()=>start('someones-own@market')).toThrow(/plugins$/);
 });
});

describe('timestamped progress events',()=>{
 const id='00000000-0000-4000-8000-000000000000',written_at='2026-12-04T19:40:34.809Z';
 const events=(status:Record<string,unknown>)=>[
  {type:'system',subtype:'init',tools:[],mcp_servers:[],plugins:[]},
  {type:'system',subtype:'status',status:'requesting',uuid:id,session_id:id,...status},
  {type:'assistant',message:{content:[{type:'text',text:'ok'}]}},
  {type:'result',subtype:'success',is_error:false},
 ];
 it('passes the strict check with a written_at timestamp',()=>{
  expect(inspectClaudeCanary(events({written_at}),[])).toMatchObject({passed:true,unknownEvents:0});
  expect(inspectThinkingTokens({type:'system',subtype:'thinking_tokens',estimated_tokens:4,written_at}).valid).toBe(true);
 });
 it('still rejects anything else in that field, and any other new field',()=>{
  expect(inspectClaudeCanary(events({written_at:'free text'}),[]).passed).toBe(false);
  expect(inspectClaudeCanary(events({note:written_at}),[]).passed).toBe(false);
  expect(inspectThinkingTokens({type:'system',subtype:'thinking_tokens',written_at:'free text'}).valid).toBe(false);
 });
});
