import {createContext} from 'react';

export const NotebookScope=createContext('');
const REVIEW_KEY='aitiarch.review-before-send';

export function reviewBeforeSend():boolean{
 try{return localStorage.getItem(REVIEW_KEY)==='1';}catch{return false;}
}

export function saveReviewBeforeSend(enabled:boolean){
 try{localStorage.setItem(REVIEW_KEY,enabled?'1':'0');}catch{/* storage unavailable */}
}

export function needsSendReview(preference:boolean,specialized:boolean):boolean{
 return preference||specialized;
}

export function sendSummary(context:string,images:number):string{
 return `Sending: ${context} · ${images} ${images===1?'image':'images'}`;
}
