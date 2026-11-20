import {describe,expect,it} from 'vitest';
import {applyEvent,errorText,type Turn} from '../src/chat/chat-model.ts';
import {CHAT_MESSAGES,ABORT_CAUSES} from '../shared/chat.ts';

// The cancelled banner names the cause.
const turn=():Turn=>({id:'t1',question:'q',status:'streaming',text:''});


describe('the cancelled banner',()=>{
 it('says "You pressed Stop" only when the cause is user_stop',()=>{
  const said=(cause?:typeof ABORT_CAUSES[number])=>{const [t]=applyEvent([turn()],{type:'error',id:'t1',code:'cancelled',...(cause?{cause}:{})});return errorText(t.error!.code,t.error!.reason,t.error!.errorName,t.error);};
  expect(said('user_stop')).toMatch(/^You pressed Stop/);
  for(const cause of ABORT_CAUSES.filter(c=>c!=='user_stop'))expect(said(cause),cause).not.toMatch(/You pressed Stop/);
  expect(said()).toBe(CHAT_MESSAGES.cancelled); // an older event with no cause keeps the plain sentence, which does not claim a person did it
  expect(CHAT_MESSAGES.cancelled).not.toMatch(/You pressed Stop/);
 });
});
