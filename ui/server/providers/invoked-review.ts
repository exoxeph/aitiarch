/** Shared invoked/thread consent and native accounting; never constructs tool grants. */
import {randomUUID} from 'node:crypto';
import {PathError} from '../paths.ts';import {textHash} from '../anchor-cache.ts';
import {appendLedger,type LedgerStore} from '../ledger-store.ts';
import {activePipelineConfig} from '../../shared/pipeline-config.ts';
import {invokedUsage,type InvokedUsage} from '../../shared/invoked-usage.ts';
import type {CouncilCap} from '../../shared/council.ts';
import type {RoleRouting} from './routing.ts';import type {ProviderDescriptor} from './registry.ts';
import type {Provider,Request} from './index.ts';
import {CONFIRM_CODEX_SKILLS,type CodexSkillConsent} from './codex-skills.ts';
import type {ReviewedCodexSkill} from '../../shared/invocation.ts';
import {VISUALIZE_QUESTION} from '../../shared/diagram.ts';import type {InvokedTurnMetadata} from './invoked-bridge.ts';
import {claudeStructuredImageInput,imageDeliveryStatus} from './image-transport.ts';
import type {ReviewedImageManifest,ImageAvailability} from '../../shared/image-attachments.ts';
import {confirmImageManifest,reviewImageManifest} from '../chat/image-review.ts';
import type {ImageStore} from '../image-store.ts';
import type {ImageDeliveryInput} from './image-transport.ts';
export interface ReviewedInvocation {created:number;fingerprint:string;packet:string;contextKey:string;provider:ProviderDescriptor;cap:CouncilCap|null;images?:ReviewedImageManifest;skillKey?:string}
export const staleReview=()=>new PathError(409,'stale_review','The request or selected provider changed. Review again before sending. No provider was called.');
export class ProviderReviews {
 private reviews=new Map<string,ReviewedInvocation>();
 private role:'invoked'|'thread-reply'|'skill-diagram';private routing?:RoleRouting;private legacy:Provider;private skills?:CodexSkillConsent;
 constructor(role:ProviderReviews['role'],routing:RoleRouting|undefined,legacy:Provider,skills?:CodexSkillConsent){this.role=role;this.routing=routing;this.legacy=legacy;this.skills=skills;}
 private factory(provider:ProviderDescriptor){
  return this.role==='skill-diagram'?provider.createSkillDiagramProvider:
   this.role==='invoked'?provider.createInvokedProvider:provider.createThreadProvider;
 }
 async selection(){
  if(!this.routing)return undefined;
  const snapshot=await this.routing(),provider=snapshot.resolveRole(this.role);
  if('available' in provider)throw new PathError(409,provider.code,provider.reason);
  if(provider.id==='kiro'||provider.id==='codex'&&!this.factory(provider))throw new PathError(409,'role-unavailable','This provider has no verified bridge for this request. No other provider was tried.');
  if(provider.id==='claude'&&this.legacy.name&&this.legacy.name!=='claude')throw new PathError(409,'provider-unavailable','Claude is not configured for this request. No other provider was tried.');
  const version=snapshot.providerVersions?.[provider.id],model=provider.selection?.model??null;
  return {provider,version,imageSupport:this.role==='skill-diagram'&&provider.id==='codex'
   ?{available:false,status:'unsupported' as const,reason:'Codex Skill diagrams use reviewed text only.'}
   :provider.id==='claude'
    ?imageDeliveryStatus(provider.id,version,model,snapshot.claudeRoleImageInput?.(this.role),await claudeStructuredImageInput(this.legacy,version))
    :imageDeliveryStatus(provider.id,version,model,snapshot.codexRoleImageInput?.(this.role),snapshot.codexImageFlag),
   contextKey:snapshot.contextKey(this.role),currentContextKey:snapshot.currentContextKey,
   modelNotice:this.role==='skill-diagram'?snapshot.skillModelNotice:undefined};
 }
 async imageAvailability():Promise<ImageAvailability>{
  try{return (await this.selection())?.imageSupport??{available:false,status:'unsupported',reason:'Image delivery requires a verified Claude or Codex role.'};}
  catch(e){return {available:false,status:'unsupported',reason:e instanceof PathError?e.message:'The selected provider could not be verified.'};}
 }
 async skillPacket(provider:string|undefined,request:Request){
  if(!this.skills||provider!=='codex'||(request.question===VISUALIZE_QUESTION&&request.skillFormat!=='codex-svg'))return {request,skills:[] as ReviewedCodexSkill[],key:undefined};
  const reviewed=await this.skills.reviewed(this.role).catch(()=>{throw staleReview();});
  return {request:reviewed.skills.length?{...request,skills:reviewed.block}:request,skills:reviewed.skills,key:reviewed.key};
 }
 async assert(review:ReviewedInvocation){
  const current=await this.selection();let freshKey:string|undefined;
  try{freshKey=await current?.currentContextKey?.(this.role);}catch{throw staleReview();}
  const cap=review.provider.id==='codex'?activePipelineConfig().council.caps.codex:null;
  if(!current||Date.now()-review.created>600000||review.contextKey!==current.contextKey||review.contextKey!==freshKey||review.provider.id!==current.provider.id||JSON.stringify(review.cap)!==JSON.stringify(cap))throw staleReview();
  if(review.images&&!current.imageSupport.available)throw staleReview();
  if(review.skillKey!==undefined){
   if(!this.skills)throw staleReview();
   await this.skills.matchReview(this.role,review.skillKey).catch(()=>{throw staleReview();});
  }
 }
 issue(selected:NonNullable<Awaited<ReturnType<ProviderReviews['selection']>>>,fingerprint:string,packet:unknown,images?:ReviewedImageManifest,skills?:{key?:string;skills:ReviewedCodexSkill[]}){
  const id=images?.sendId??randomUUID(),cap=selected.provider.id==='codex'?structuredClone(activePipelineConfig().council.caps.codex):null;
  for(const [key,value] of this.reviews)if(Date.now()-value.created>600000)this.reviews.delete(key);
  if(this.reviews.size>=100)this.reviews.delete(this.reviews.keys().next().value!);
  this.reviews.set(id,{created:Date.now(),fingerprint,packet:JSON.stringify(packet),contextKey:selected.contextKey,provider:selected.provider,cap,...(images?{images:structuredClone(images)}:{}),skillKey:skills?.key});
  return {id,provider:selected.provider.id,cap,modelSettings:selected.provider.selection??{model:null,effort:null},
   ...(selected.modelNotice?{modelNotice:selected.modelNotice}:{}),...(images?{images}:{}),...(skills?.skills.length?{codexSkills:skills.skills}:{})};
 }
 async reviewImages(store:ImageStore,selected:Awaited<ReturnType<ProviderReviews['selection']>>,ids:readonly string[]|undefined){
  if(!ids?.length)return undefined;
  if(!selected?.imageSupport.available||!selected.version||selected.provider.id==='kiro')
   throw new PathError(409,'image_unavailable',selected?.imageSupport.reason??'Image delivery requires a verified Claude or Codex role.');
  try{return await reviewImageManifest(store,ids,{sendId:randomUUID(),provider:selected.provider.id,model:selected.provider.selection?.model??null});}
  catch{throw new PathError(409,'image_unavailable','A staged image could not be read. Attach it again and review the request.');}
 }
 hasImages(id:string|undefined){return !!(id&&this.reviews.get(id)?.images);}
 async confirmImages(store:ImageStore,selected:Awaited<ReturnType<ProviderReviews['selection']>>,input:{reviewId?:string;imageIds?:string[];confirmImages?:boolean}):Promise<ImageDeliveryInput|undefined>{
  const manifest=input.reviewId?this.reviews.get(input.reviewId)?.images:undefined;
  if(!manifest&&!input.imageIds?.length)return undefined;
  if(!manifest||!selected?.imageSupport.available||!selected.version||selected.provider.id!==manifest.provider||
     (selected.provider.selection?.model??null)!==manifest.model)throw staleReview();
  try{
   const approved=await confirmImageManifest(store,manifest,{sendId:input.reviewId!,provider:selected.provider.id,model:selected.provider.selection?.model??null},
    {confirmImages:input.confirmImages,imageIds:input.imageIds??[]});
   return {approved,storage:store,version:selected.version};
  }catch{throw new PathError(409,'image_confirmation','Confirm the reviewed images, or attach them again if they changed.');}
 }
 async consume(id:string|undefined,fingerprint:string,packet:unknown,confirmSkills?:boolean){
  const review=id?this.reviews.get(id):undefined;if(!review)throw staleReview();
  if(review.skillKey&&confirmSkills!==true)throw new PathError(409,'skill_confirmation',CONFIRM_CODEX_SKILLS);
  await this.assert(review);
  if(review.fingerprint!==fingerprint||review.packet!==JSON.stringify(packet)||this.reviews.get(id!)!==review)throw staleReview();
  this.reviews.delete(id!);return review;
 }
 provider(review:ReviewedInvocation,ledger:LedgerStore,target:{id:string;requestId:string;note:string},report:(usage:InvokedUsage,notice?:string)=>void):Provider {
  if(review.provider.id!=='codex')return {...this.legacy,invoke:async(request,options)=>{
   await this.assert(review);
   return this.legacy.invoke(request,{...options,...(review.provider.selection?{selection:review.provider.selection}:{})});
  }};
  let accounted=false;
  const factory=this.factory(review.provider);
  return factory!({cap:review.cap!,beforeTurn:async(packet)=>{
   await this.assert(review);
   if(JSON.stringify(packet)!==review.packet)throw staleReview();
  },onTurn:async(metadata:InvokedTurnMetadata)=>{
   if(accounted)return;const usage=invokedUsage(metadata.usage,review.cap!.amount);accounted=true;report(usage);
   const saved=await appendLedger(ledger,{id:textHash('invoked:'+target.requestId),inkId:target.id,requestId:target.requestId,note:target.note,event:'invoked_turn',at:new Date().toISOString(),invoked:{...usage,status:metadata.status,durationMs:metadata.durationMs}});
   if(!saved)report(usage,'Usage ledger unavailable; the event is queued for retry. The answer is preserved.');
  }});
 }
}
