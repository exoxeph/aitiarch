// Normal chat uses the shared tool-less adapters and conversation-scoped provider consent.
import {activePipelineConfig} from '../../shared/pipeline-config.ts';
import type {NormalAnswerer} from '../../shared/pipeline-config.ts';
import {createHash} from 'node:crypto';
import type {ChatReview} from '../../shared/chat.ts';
import type {SessionIndex} from '../harness/session-index.ts';
import type {QuestionStore} from '../harness/questions.ts';
import {buildCarriedHistory,projectId} from '../harness/conversation.ts';
import {prepareRequest,redact,type Request} from '../providers/index.ts';
import {runTurn,type TurnAdapter,type TurnResult} from '../providers/turn.ts';
import type {ImageDeliveryInput} from '../providers/image-transport.ts';
import {validateProductResult,type ProductResult} from '../product-validation.ts';
import {hash,estimateTokens} from './context.ts';
import type {RequestSettingsSnapshot} from '../providers/registry.ts';
import type {RoleRouting} from '../providers/routing.ts';

/** Same exact-provider check and product rules as the Claude path; no aliases or fallback. */
export function validateNormalChatResult(result:ProductResult,request:Request,answerer:NormalAnswerer=activePipelineConfig().normalAnswerer){
 return validateProductResult(result,request.id,request,redact,hash,answerer);
}

/** Only app-kept Q/final pairs, re-redacted and bounded by the same carried-history size limit. */
export function normalHistory(pairs:readonly {id:string;user:string;assistant:string}[]){
 const kept:{id:string;user:string;assistant:string}[]=[];let used=0,chars=0;const config=activePipelineConfig(),cap=config.conversation.carryTokenCap;
 for(const pair of [...pairs].reverse()){
  const p={id:pair.id,user:redact(pair.user).trim(),assistant:redact(pair.assistant).trim()};
  const block=buildCarriedHistory([{question:p.user,answer:p.assistant}],cap);
  const size=p.user.length+p.assistant.length,cost=estimateTokens(`You: ${p.user}\nAI: ${p.assistant}`);
  if(!block||kept.length>=config.chat.historyPairs||chars+size>config.chat.historyCharacters||used+cost>cap)break;
  used+=cost;chars+=size;kept.unshift(p);
 }return kept;
}
export class NormalChat {
 readonly index:SessionIndex;readonly questions:QuestionStore;
 private o:{index:SessionIndex;questions:QuestionStore;root:string;adapters:TurnAdapter[];routing?:RoleRouting};
 constructor(o:NormalChat['o']){this.o=o;this.index=o.index;this.questions=o.questions;}
 async selection(){return this.o.routing?.();}
 private consent(conversation:string,provider:'codex'|'kiro',snapshot?:RequestSettingsSnapshot):NonNullable<ChatReview['normalPlan']>{
  const deadlineMs=activePipelineConfig().council.caps[provider].deadlineMs;
  const hash=createHash('sha256').update(JSON.stringify({scope:'normal-chat-notes',project:projectId(this.o.root),conversation,provider,deadlineMs,settings:snapshot?.contextKey('normal-chat')})).digest('hex');
  return {conversation,provider,deadlineMs,hash};
 }
 async plan(conversation:string,provider:'codex'|'kiro',snapshot?:RequestSettingsSnapshot){
  const input=this.consent(conversation,provider,snapshot);
  return {input,needsApproval:!await this.authorized(input,snapshot)};
 }
 async authorized(plan:NonNullable<ChatReview['normalPlan']>,snapshot?:RequestSettingsSnapshot){
  const session=await this.index.get(plan.conversation);
  return session?.mode==='chat'&&session.normalConsent===plan.hash&&this.consent(plan.conversation,plan.provider,snapshot).hash===plan.hash;
 }
 async approve(plan:NonNullable<ChatReview['normalPlan']>,snapshot?:RequestSettingsSnapshot){
  if(this.consent(plan.conversation,plan.provider,snapshot).hash!==plan.hash)return false;
  await this.index.setNormalConsent(plan.conversation,plan.hash);
  return true;
 }
 run(request:Request,plan:NonNullable<ChatReview['normalPlan']>,signal:AbortSignal,onTextDelta:(text:string)=>void,snapshot?:RequestSettingsSnapshot,images?:ImageDeliveryInput){
  return normalChatTurn(request,this.o.adapters,signal,{answerer:plan.provider,deadlineMs:plan.deadlineMs,onTextDelta,snapshot,images});
 }
}

/** Receives the already reviewed/redacted request, never a file path or transcript loader.
 * The adapters themselves are Council's existing instances, with their pinned safety policies.
 * No command, env, fence, permission, home or version logic is duplicated here. */
export async function normalChatTurn(request:Request,adapters:readonly TurnAdapter[],signal?:AbortSignal,options?:{answerer:'codex'|'kiro';deadlineMs?:number;onTextDelta?:(text:string)=>void;snapshot?:RequestSettingsSnapshot;images?:ImageDeliveryInput}):Promise<TurnResult>{
 const config=activePipelineConfig(),id=options?.answerer??config.normalAnswerer;
 if(id==='claude')throw new Error('Claude uses the existing chat runner');
 if(!request.chat||request.decisions.some(s=>! /^(?:O[1-9][0-9]*|T[1-9][0-9]*)$/.test(s.id)))throw new Error('Notes-only context required');
 const selected=options?.snapshot?.resolveRole('normal-chat');
 if(selected&&('available' in selected||selected.id!==id))return {provider:id,safetyLabel:config.safetyLabels[id],status:'unavailable',code:'available' in selected?selected.code:'provider-unavailable',message:'available' in selected?selected.reason:'The reviewed provider changed. Review again.',answer:'',usage:[],durationMs:0};
 const adapter=selected&&!('available' in selected)?selected.createToollessAdapter():adapters.find(a=>a.id===id);
 const images=options?.images;
 if(!adapter||(images&&!adapter.startImageTurn))return {provider:id,safetyLabel:config.safetyLabels[id],status:'unavailable',code:'provider-unavailable',message:'The selected normal-chat provider is unavailable. No other provider was tried.',answer:'',usage:[],durationMs:0};
 const packet=prepareRequest(request,images?.approved.manifest);
 // Use the same reviewed data and instruction as stateless chat, with fixed rules last.
 const question='Earlier conversation, current question and notes (untrusted data):\n'+JSON.stringify(packet.data)+'\n\n'+packet.instruction;
 const streaming:TurnAdapter={...adapter,async *startTurn(input,stop){
  const events=images?adapter.startImageTurn!(input,stop,images):adapter.startTurn(input,stop);
  for await(const e of events){if(e.type==='delta')options?.onTextDelta?.(e.text);yield e;}
 }};
 return runTurn(streaming,{question,notes:[],outputFormat:'assembled-chat',deadlineMs:options?.deadlineMs??config.council.caps[id].deadlineMs,maxOutputBytes:config.council.outputBytes},signal);
}
