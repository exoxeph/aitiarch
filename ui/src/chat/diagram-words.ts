// What the chat says about diagrams in a conversation turn. Pure; the panel only renders it. Claude may open a diagram's picture with Read when the question needs it: the review card says which it may
// open, each Read shows as a live row on the reply's trail, and a turn the fence stopped says why.
import type {ChatReview,DiagramRead} from '../../shared/chat.ts';

const quoted=(d:{n:number;title:string})=>`D${d.n} '${d.title}'`;
/** The review card's line: "Claude may open these diagrams: D1 'title', D2 'title'". Null when it may open none. */
export function reviewDiagramsText(r:Pick<ChatReview,'diagrams'>):string|null{
 if(!r.diagrams?.length)return null;
 return `Claude may open ${r.diagrams.length===1?'this diagram':'these diagrams'}: ${r.diagrams.map(quoted).join(', ')}`;
}
/** A line of the review card for a diagram that is withheld: "D3 'title' withheld: no picture yet." */
export const withheldText=(d:{n:number;title:string;why:string})=>`${quoted(d)} withheld: ${d.why}.`;
/** A row on the reply's trail: "Opened D1 'title'". */
export const openedText=(d:Pick<DiagramRead,'n'|'title'>)=>`Opened ${quoted(d)}`;
/** A row on the reply's trail for a diagram it tried to open and could not: "Could not open D3 'title': no picture yet". */
export const unavailableText=(d:{n:number;title:string;why:string})=>`Could not open ${d.title?quoted(d):`D${d.n}`}: ${d.why}`;
