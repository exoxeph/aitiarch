import {NotebookScope} from './send-review.ts';
import {useContext,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {IMAGE_SEND_MAX_BYTES,IMAGE_SEND_MAX_COUNT,IMAGE_WARNING,type ImageAvailability,type SentImage,type StagedImage} from '../../shared/image-attachments.ts';
import {chatImageAvailability,removeChatImage,stageChatImage,type ImageSurface} from '../api.ts';
import {imageAsPng} from './image-source.ts';

export type ImagePreview=StagedImage&{src:string};
type ImageSupport=ImageAvailability|{available:false;status?:undefined;reason:string};
export const imageSupportText=(support:ImageSupport)=>support.status?(`${support.status[0].toUpperCase()}${support.status.slice(1)}. ${support.reason}`):support.reason;

export function clipboardImages(data:DataTransfer){
 return Array.from(data.files).filter(file=>file.type.startsWith('image/'));
}

function pngData(file:Blob):Promise<string>{
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result).split(',',2)[1]??'');
  reader.onerror=()=>reject(new Error('The image could not be read.'));
  reader.readAsDataURL(file);
 });
}

function discard(id:string){void removeChatImage(id).catch(()=>{});}

export function useChatImages(settings:unknown,showNotice:(text:string)=>void,surface?:ImageSurface,enabled=true){
 const [support,setSupport]=useState<ImageSupport>({available:false,reason:'Checking image delivery…'});
 const [images,setImages]=useState<ImagePreview[]>([]),[loading,setLoading]=useState(false);
 const [dismissed,setDismissed]=useState<string>();
 const current=useRef<ImagePreview[]>([]),alive=useRef(true),staging=useRef(false);
 const epoch=useRef(0);
 function clear(){
  epoch.current++;
  for(const image of current.current)discard(image.id);
  current.current=[];
  setImages([]);
 }
 useEffect(()=>{
  if(!enabled)return;
  let active=true;
  const check=()=>{void chatImageAvailability(surface).then(value=>{if(active)setSupport(value);}).catch(()=>{
   if(active)setSupport({available:false,reason:'Could not check image delivery.'});
  });};
  check();
  window.addEventListener('aitiarch:pipeline-changed',check);
  return()=>{active=false;window.removeEventListener('aitiarch:pipeline-changed',check);};
 },[settings,surface,enabled]);
 useEffect(()=>{
  alive.current=true;
  return()=>{
   alive.current=false;
   for(const image of current.current)discard(image.id);
   current.current=[];
  };
 },[]);
 async function add(files:readonly File[]){
  if(!enabled||!files.length||staging.current)return;
  if(!support.available){showNotice(imageSupportText(support));return;}
  staging.current=true;
  const generation=epoch.current;
  setLoading(true);
  try{
   for(const file of files){
    if(current.current.length>=IMAGE_SEND_MAX_COUNT)throw Error('Attach at most four images.');
    const encoded=await pngData(await imageAsPng(file));
    if(!alive.current||generation!==epoch.current)return;
    const staged=await stageChatImage(encoded,surface);
    if(!alive.current||generation!==epoch.current){discard(staged.id);return;}
    if(current.current.reduce((sum,image)=>sum+image.byteLength,0)+staged.byteLength>IMAGE_SEND_MAX_BYTES){
     discard(staged.id);
     throw Error('Attach at most 15 MiB of images per send.');
    }
    const image={...staged,src:`data:image/png;base64,${encoded}`};
    current.current=[...current.current,image];
    setImages(current.current);
   }
  }catch(error){if(alive.current&&generation===epoch.current)showNotice(error instanceof Error?error.message:'The image could not be attached.');}
  finally{staging.current=false;if(alive.current)setLoading(false);}
 }
 function remove(id:string){
  const image=current.current.find(item=>item.id===id);
  if(!image)return;
  discard(id);
  current.current=current.current.filter(item=>item.id!==id);
  setImages(current.current);
 }
 const info=support.status==='untested combination'&&support.reason!==dismissed?support.reason:undefined;
 return {images,support,loading,add,remove,clear,info,dismissInfo:()=>setDismissed(support.reason)};
}

const warningEvent='aitiarch:image-warning-dismissed';
const dismissedWarnings=new Set<string>();
function subscribeWarning(callback:()=>void){
 window.addEventListener(warningEvent,callback);
 return ()=>window.removeEventListener(warningEvent,callback);
}

export function ComposerImages({draft,disabled}:{draft:ReturnType<typeof useChatImages>;disabled:boolean}){
 const notebook=useContext(NotebookScope), warningKey=`aitiarch.image-warning:${notebook}`;
 const dismissed=useSyncExternalStore(subscribeWarning,()=>{
  if(dismissedWarnings.has(warningKey))return true;
  try{return localStorage.getItem(warningKey)==='1';}catch{return false;}
 },()=>false);
 const dismissWarning=()=>{
  dismissedWarnings.add(warningKey);
  try{localStorage.setItem(warningKey,'1');}catch{/* remember only in this tab */}
  window.dispatchEvent(new Event(warningEvent));
 };
 if(!draft.images.length&&!draft.loading)return null;
 return <div className="composer-images">
  <ImageThumbnails images={draft.images} loading={draft.loading} onRemove={disabled?undefined:draft.remove}/>
  {draft.images.length>0&&!dismissed&&<div className="chat-image-info small muted"><span>{IMAGE_WARNING}</span><button type="button" aria-label="Dismiss image privacy notice" onClick={dismissWarning}>?</button></div>}
  {draft.info&&<div className="chat-image-info small muted" role="status">
   <span>{draft.info}</span>
   <button type="button" aria-label="Dismiss image delivery notice" onClick={draft.dismissInfo}>×</button>
  </div>}
 </div>;
}

export function ImageThumbnails({images,onRemove,onUnavailable,loading=false}:{images:readonly ImagePreview[];onRemove?:(id:string)=>void;onUnavailable?:(id:string)=>void;loading?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [view,setView]=useState<{image:ImagePreview;index:number}|null>(null);
 useEffect(()=>{if(view&&!dialog.current?.open)dialog.current?.showModal();},[view]);
 useEffect(()=>{if(view&&!images.some(image=>image.id===view.image.id))dialog.current?.close();},[images,view]);
 return <>
  <ul className="chat-image-list" aria-label="Attached images">{images.map((image,index)=>
   <li key={image.id}>
    <button type="button" className="chat-image-enlarge" aria-label={`Enlarge image ${index+1}`} onClick={()=>setView({image,index})}>
     <img src={image.src} alt={`Attached image ${index+1}`} width={64} height={48} onError={()=>onUnavailable?.(image.id)}/>
    </button>
    {onRemove&&<button type="button" className="chat-image-remove" aria-label={`Remove image ${index+1}`} onClick={()=>onRemove(image.id)}>×</button>}
   </li>
  )}
  {loading&&<li className="chat-image-loading"><span role="status">Preparing image…</span></li>}
  </ul>
  <dialog ref={dialog} className="chat-image-dialog" aria-label="Image preview" onClose={()=>setView(null)} onKeyDown={event=>event.stopPropagation()}>
   {view&&<>
    <button type="button" autoFocus aria-label="Close image preview" onClick={()=>dialog.current?.close()}>×</button>
    <img src={view.image.src} alt={`Attached image ${view.index+1}`}/>
   </>}
  </dialog>
 </>;
}

export function SentImages({images}:{images:readonly SentImage[]}){
 const [now,setNow]=useState(Date.now),[missing,setMissing]=useState<string[]>([]);
 const available=images.filter(image=>image.expiresAt>now&&!missing.includes(image.id));
 const nextExpiry=Math.min(...available.map(image=>image.expiresAt));
 useEffect(()=>{
  if(!Number.isFinite(nextExpiry))return;
  const timer=setTimeout(()=>setNow(Date.now()),Math.max(0,nextExpiry-Date.now()));
  return()=>clearTimeout(timer);
 },[nextExpiry]);
 return <>
  {available.length>0&&<ImageThumbnails images={available.map(image=>({...image,src:'/api/chat/image-preview?id='+encodeURIComponent(image.id)}))}
   onUnavailable={id=>setMissing(ids=>ids.includes(id)?ids:[...ids,id])}/>}
  {available.length<images.length&&<p className="small muted">image no longer available</p>}
 </>;
}

export function ReviewedImages({images}:{images:readonly ImagePreview[]}){
 return <fieldset className="chat-image-confirm">
  <legend>Images for this send</legend>
  <ImageThumbnails images={images}/>
  <p className="small muted">Image token cost is unknown before sending.</p>
 </fieldset>;
}

export function ImageInterpretationNotice({shown}:{shown?:true}){
 return shown?<span className="image-origin-chip" role="note" title="Interpretation of your image, not verified">from your image</span>:null;
}
