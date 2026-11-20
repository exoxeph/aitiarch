import {execFile} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {constants,type Stats} from 'node:fs';
import {lstat,mkdtemp,open,opendir,realpath,rmdir,unlink} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import {crc32,deflate,inflate} from 'node:zlib';
import {IMAGE_MAX_BYTES,IMAGE_MAX_PIXELS,IMAGE_SEND_MAX_BYTES,IMAGE_SEND_MAX_COUNT,type StagedImage} from '../shared/image-attachments.ts';
import {assertStoragePath,storageErrorCode} from './project-storage.ts';

const SIGNATURE=Buffer.from('89504e470d0a1a0a','hex');
const ID=/^[a-f0-9]{32}$/;
const OWNED_IMAGE=/^(?:stage|delivery)-([1-9][0-9]{0,9})-[a-f0-9]{32}\.png$/;
const DRAFT_LIFETIME_MS=15*60*1000;
const SENT_LIFETIME_MS=60*60*1000;
const MAX_STAGED=IMAGE_SEND_MAX_COUNT*2;
const inflateRows=promisify(inflate);
const deflateRows=promisify(deflate);
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const invalid=()=>new Error('Invalid processed image. A single-frame RGB or RGBA PNG is required.');

function pngChunk(type:string,data:Buffer){
 const bytes=Buffer.alloc(data.length+12);
 bytes.writeUInt32BE(data.length);
 bytes.write(type,4);
 data.copy(bytes,8);
 bytes.writeUInt32BE(crc32(bytes.subarray(4,-4)),bytes.length-4);
 return bytes;
}

/** The browser will submit its decoded, re-encoded pixels as PNG. Validate the
 * scanline shape independently and persist only a fresh canonical container. */
async function canonicalPng(input:Buffer){
 if(input.length>IMAGE_MAX_BYTES)throw Error('Image exceeds 5 MiB.');
 if(input.length<45||!input.subarray(0,8).equals(SIGNATURE))throw invalid();
 let header:Buffer|undefined;
 let width=0,height=0,stride=0,ended=false,dataEnded=false,chunkCount=0;
 const parts:Buffer[]=[];
 for(let at=8;at<input.length;){
  if(ended||at+12>input.length||++chunkCount>4096)throw invalid();
  const size=input.readUInt32BE(at),end=at+12+size;
  const type=input.toString('latin1',at+4,at+8),data=input.subarray(at+8,end-4);
  if(end>input.length||!/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type)||
     crc32(input.subarray(at+4,end-4))!==input.readUInt32BE(end-4))throw invalid();
  if(!header){
   if(type!=='IHDR'||size!==13)throw invalid();
   width=data.readUInt32BE(0);height=data.readUInt32BE(4);
   if(!width||!height||width*height>IMAGE_MAX_PIXELS)throw Error('Image exceeds the allowed pixel dimensions.');
   if(data[8]!==8||(data[9]!==2&&data[9]!==6)||data[10]||data[11]||data[12])throw invalid();
   stride=1+width*(data[9]===6?4:3);
   header=data;
  }else if(type==='IDAT'){
   if(dataEnded)throw invalid();
   parts.push(data);
  }else{
   if(parts.length)dataEnded=true;
   if(type==='IEND'){
    if(size||!parts.length)throw invalid();
    ended=true;
   }else if(/^[A-Z]/.test(type)||['acTL','fcTL','fdAT','tRNS'].includes(type))throw invalid();
  }
  at=end;
 }
 if(!header||!ended)throw invalid();
 const expected=stride*height;
 const payload=Buffer.concat(parts);
 let inflated:{buffer:Buffer;engine:{bytesWritten:number}};
 try{
  // Node's types describe only the default buffer result, even with info enabled.
  inflated=await inflateRows(payload,{maxOutputLength:expected,info:true}) as unknown as typeof inflated;
 }catch{throw invalid();}
 const rows=inflated.buffer;
 if(inflated.engine.bytesWritten!==payload.length||rows.length!==expected)throw invalid();
 for(let row=0;row<expected;row+=stride)if(rows[row]>4)throw invalid();
 const compressed=await deflateRows(rows);
 const bytes=Buffer.concat([SIGNATURE,pngChunk('IHDR',header),pngChunk('IDAT',compressed),pngChunk('IEND',Buffer.alloc(0))]);
 if(bytes.length>IMAGE_MAX_BYTES)throw Error('Processed image exceeds 5 MiB.');
 return {width,height,bytes};
}

interface Stage {
 descriptor:StagedImage;
 sha256:string;
 entry:Stats;
 until:number;
 sent?:true;
 timer:ReturnType<typeof setTimeout>;
}

function sameEntry(stat:Stats,expected:Stats){
 return stat.isFile()&&stat.nlink===1&&stat.ino===expected.ino&&stat.dev===expected.dev&&stat.birthtimeMs===expected.birthtimeMs;
}

function ownerAlive(pid:number){
 try{process.kill(pid,0);return true;}
 catch(error){return storageErrorCode(error)!=='ESRCH';}
}

async function removeOwned(file:string,entry:Stats){
 await assertStoragePath({lstat},file);
 if(!sameEntry(await lstat(file),entry))throw Error('Staged image changed.');
 await unlink(file);
}

function userTempPrefix(){
 const {uid,homedir,username}=os.userInfo();
 const user=hash(Buffer.from(uid===-1?JSON.stringify([homedir.toLowerCase(),username.toLowerCase()]):String(uid)));
 return `aitiarch-images-${user.slice(0,20)}-`;
}

async function privateDirectory(dir:string){
  await assertStoragePath({lstat},dir);
 const stat=await lstat(dir);
 const uid=process.getuid?.();
 if(!stat.isDirectory()||(uid!==undefined&&(stat.uid!==uid||(stat.mode&0o077)!==0)))
  throw Error('Image temp storage is not private.');
 return stat;
}

// Windows does not implement POSIX modes. Set a protected ACL before writing any image bytes.
async function windowsDirectoryAcl(dir:string,mode:'restrict'|'verify'){
 const systemRoot=process.env.SystemRoot;
 if(!systemRoot||!path.isAbsolute(systemRoot))throw Error('Windows system directory unavailable.');
 const powershell=path.join(systemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const script=[
  "$ErrorActionPreference='Stop'",
  '$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User',
  ...(mode==='restrict'?[
   '$acl=[Security.AccessControl.DirectorySecurity]::new()',
   '$acl.SetOwner($sid)',
   '$acl.SetAccessRuleProtection($true,$false)',
   "$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))",
   'Set-Acl -LiteralPath $env:AITIARCH_IMAGE_TEMP -AclObject $acl',
  ]:[
   '$acl=Get-Acl -LiteralPath $env:AITIARCH_IMAGE_TEMP',
   'if ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value) { exit 1 }',
  ]),
 ].join(';');
 await promisify(execFile)(powershell,['-NoProfile','-NonInteractive','-Command',script],{
  env:{SystemRoot:systemRoot,AITIARCH_IMAGE_TEMP:dir},shell:false,windowsHide:true,timeout:10_000,
 });
}

let processDirectory:Promise<{dir:string;identity:Stats}>|undefined;
function imageDirectory(){
 processDirectory??=(async()=>{
  const dir=await mkdtemp(path.join(await realpath(os.tmpdir()),`${userTempPrefix()}${process.pid}-`));
  if(process.platform==='win32')await windowsDirectoryAcl(dir,'restrict');
  return {dir,identity:await privateDirectory(dir)};
 })().catch(error=>{processDirectory=undefined;throw error;});
 return processDirectory;
}

export class ImageStore {
 private readonly notebookRoot:string;
 private readonly now:()=>number;
 private readonly isAlive:typeof ownerAlive;
 private readonly tempPrefix:typeof userTempPrefix;
 private readonly stages=new Map<string,Stage>();
 private staging=false;
 constructor(notebookRoot:string,now=Date.now,isAlive=ownerAlive,tempPrefix=userTempPrefix){
  this.notebookRoot=notebookRoot;
  this.now=now;
  this.isAlive=isAlive;
  this.tempPrefix=tempPrefix;
 }

 private setExpiry(id:string,record:Stage,lifetime:number){
  clearTimeout(record.timer);
  record.until=this.now()+lifetime;
  record.timer=setTimeout(()=>void this.discard(id).catch(()=>{}),lifetime);
  record.timer.unref();
 }

 private async ownedPath(kind:'stage'|'delivery',id:string){
  if(!ID.test(id))throw Error('Invalid staged image ID.');
  const {dir,identity}=await imageDirectory();
  const relative=path.relative(this.notebookRoot,dir);
  if(relative===''||(!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep)))
   throw Error('Image temp storage cannot be inside the notebook.');
  const current=await privateDirectory(dir);
  if(current.ino!==identity.ino||current.dev!==identity.dev||current.birthtimeMs!==identity.birthtimeMs)
   throw Error('Image temp directory changed.');
  const file=path.join(dir,`${kind}-${process.pid}-${id}.png`);
  await assertStoragePath({lstat},file);
  return file;
 }

 async recoverAbandoned(){
  const root=await realpath(os.tmpdir()),prefix=this.tempPrefix();
  const entries=await opendir(root);
  for await(const entry of entries){
   if(!entry.isDirectory()||!entry.name.startsWith(prefix))continue;
   const owner=/^([1-9][0-9]{0,9})-[a-zA-Z0-9]{6}$/.exec(entry.name.slice(prefix.length));
   if(!owner||Number(owner[1])===process.pid||this.isAlive(Number(owner[1])))continue;
   const dir=path.join(root,entry.name);
   try{
    await privateDirectory(dir);
    if(process.platform==='win32')await windowsDirectoryAcl(dir,'verify');
    const files=await opendir(dir);
    for await(const candidate of files){
     if(!candidate.isFile()||OWNED_IMAGE.exec(candidate.name)?.[1]!==owner[1])continue;
     const file=path.join(dir,candidate.name);
     await removeOwned(file,await lstat(file)).catch(()=>{});
    }
    await rmdir(dir);
   }catch{/* Changed, inaccessible or held files remain private. */}
  }
 }

 private async writeOwned(kind:'stage'|'delivery',id:string,bytes:Buffer){
  const file=await this.ownedPath(kind,id),handle=await open(file,'wx',0o600);
  let entry:Stats|undefined;
  try{
   try{entry=await handle.stat();await handle.writeFile(bytes);}
   finally{await handle.close();}
  }catch(error){
   if(entry)await removeOwned(file,entry).catch(()=>{});
   throw error;
  }
  return {file,entry};
 }

 /** Provider copies use the same temp directory and startup sweep as stages. */
 async copyForTransport(bytes:Buffer){
  if(!bytes.length||bytes.length>IMAGE_MAX_BYTES)throw Error('Invalid transport image size.');
  const {file,entry}=await this.writeOwned('delivery',randomBytes(16).toString('hex'),bytes);
  return {file,discard:()=>removeOwned(file,entry)};
 }

 async stage(input:Buffer):Promise<StagedImage>{
  if(this.staging||Array.from(this.stages.values()).filter(stage=>!stage.sent).length>=MAX_STAGED)
   throw Error('Image staging is full or busy.');
  this.staging=true;
  try{
   const {width,height,bytes}=await canonicalPng(input);
   const id=randomBytes(16).toString('hex'),{entry}=await this.writeOwned('stage',id,bytes);
   const descriptor:StagedImage={id,mime:'image/png',width,height,byteLength:bytes.length};
   const timer=setTimeout(()=>void this.discard(id).catch(()=>{}),DRAFT_LIFETIME_MS);
   timer.unref();
   this.stages.set(id,{descriptor,entry,sha256:hash(bytes),until:this.now()+DRAFT_LIFETIME_MS,timer});
   return {...descriptor};
  }finally{this.staging=false;}
 }

 markSent(ids:readonly string[]){
  if(ids.some(id=>(this.stages.get(id)?.until??0)<=this.now()))throw Error('A staged image expired.');
  return ids.map(id=>{
   const record=this.stages.get(id)!;
   record.sent=true;
   this.setExpiry(id,record,SENT_LIFETIME_MS);
   return {...record.descriptor,expiresAt:record.until};
  });
 }

 async readSent(id:string){
  if(!this.stages.get(id)?.sent)throw Error('Unknown sent image.');
  return this.read(id);
 }

 async releaseDraft(id:string){
  if(!this.stages.get(id)?.sent)await this.discard(id);
 }

 async read(id:string){
  const record=this.stages.get(id);
  if(!record)throw Error('Unknown staged image.');
  if(record.until<=this.now()){
   await this.discard(id);
   throw Error('Staged image expired.');
  }
  const file=await this.ownedPath('stage',id);
  const handle=await open(file,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
  try{
   const stat=await handle.stat();
   const size=record.descriptor.byteLength;
   if(!sameEntry(stat,record.entry)||stat.size!==size)throw Error('Staged image changed.');
   const bytes=Buffer.alloc(size);
   const {bytesRead}=await handle.read(bytes,0,size,0);
   if(bytesRead!==size)throw Error('Staged image changed.');
   if(hash(bytes)!==record.sha256||(await handle.stat()).size!==size)throw Error('Staged image changed.');
   return {...record.descriptor,sha256:record.sha256,bytes};
  }finally{await handle.close();}
 }

 async readManifest(ids:readonly string[]){
  if(ids.length>IMAGE_SEND_MAX_COUNT||new Set(ids).size!==ids.length)throw Error('Use at most four distinct images per send.');
  const images=[];
  let total=0;
  for(const id of ids){
   const image=await this.read(id);
   total+=image.byteLength;
   if(total>IMAGE_SEND_MAX_BYTES)throw Error('Images exceed 15 MiB for this send.');
   images.push(image);
  }
  return images;
 }

 async discard(id:string){
  const record=this.stages.get(id);
  if(!record)return;
  try{
   await removeOwned(await this.ownedPath('stage',id),record.entry);
  }catch(error){if(storageErrorCode(error)!=='ENOENT')throw error;}
  finally{clearTimeout(record.timer);this.stages.delete(id);}
 }
}
