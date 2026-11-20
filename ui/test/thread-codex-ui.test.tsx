import {renderToStaticMarkup} from 'react-dom/server';
import {expect,it} from 'vitest';
import {ReplyView,failureLabels} from '../src/threads/ThreadPanel.tsx';
it('labels every saved AI message by its own provider in a mixed-provider thread',()=>{
 const html=renderToStaticMarkup(<>{(['claude','codex','chatgpt-plan'] as const).map((provider,n)=><ReplyView key={provider} reply={{id:'r'+n,parentId:'root',body:'Synthetic answer.',generation:{requestId:'r'+n,action:'ask',provider,model:null,status:'complete',evidence:[],dismissed:false,createdAt:'2026-11-18T00:00:00Z'}}}/>)}</>);
 for(const label of ['Claude','Codex','ChatGPT plan'])expect(html).toContain(label);
});
it('shows a plain stale-review failure',()=>{
 expect(failureLabels.review_changed).toContain('Review again');
});
