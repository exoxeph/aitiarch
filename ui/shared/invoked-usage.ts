/** Native, provider-reported usage. Missing usage is recorded explicitly. */
export interface InvokedUsage {provider:'codex';unit:'tokens';amount:number|null}
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0;

export function invokedUsage(usage:readonly {unit:string;amount:number;afterTurn:boolean}[]):InvokedUsage {
 if(usage.length>1||usage.some(u=>u.unit!=='tokens'||!finite(u.amount)||u.afterTurn!==true))throw new Error('Invalid native invoked usage.');
 return {provider:'codex',unit:'tokens',amount:usage[0]?.amount??null};
}

export function validInvokedUsage(v:unknown):v is InvokedUsage {
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 const x=v as InvokedUsage;
 return x.provider==='codex'&&x.unit==='tokens'&&(x.amount===null||finite(x.amount));
}
