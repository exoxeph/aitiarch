import {expect,it} from 'vitest';
import {DEFAULT_PIPELINE_CONFIG} from '../shared/pipeline-config.ts';
import {PIPELINE_NODES,nodeById} from '../shared/pipeline-nodes.ts';
import {LAYOUT_KEY,MAIN_EDGES,MAIN_NODES,NODE_W,WORLD_W,clampShift,REGION_LABEL,REGION_PAD,pathAround,regionsOf,fitCamera,centerOn,clampPlace,clampZoom,deletePath,NODE_H,WORLD_H,isNarrow,loadLayout,overridesWith,overridesWithout,parseField,saveLayout,setPath,zoomAt} from '../src/studio/studio-model.ts';

const store=(initial?:string)=>{let v=initial;return {getItem:()=>v??null,setItem:(_k:string,x:string)=>{v=x;},get value(){return v;}};};

it('remembers places, and ignores anything unreadable, unknown or out of range',()=>{
 const s=store();expect(saveLayout({ledger:{x:10,y:20}},s)).toBe(true);expect(loadLayout(s)).toEqual({ledger:{x:10,y:20}});
 expect(loadLayout(store('not json'))).toEqual({});expect(loadLayout(store('[1]'))).toEqual({});
 expect(loadLayout(store(JSON.stringify({ledger:{x:1,y:2},nope:{x:1,y:2},tripwire:{x:'a',y:1},council:{x:99999,y:1}})))).toEqual({ledger:{x:1,y:2}});
 expect(LAYOUT_KEY).toBe('aitiarch.pipeline.layout');
});
it('never throws when storage is blocked',()=>{
 const broken={getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('blocked');}};
 expect(loadLayout(broken)).toEqual({});expect(saveLayout({},broken)).toBe(false);expect(loadLayout(null)).toEqual({});expect(saveLayout({},null)).toBe(false);
});
it('keeps nodes inside the world and zoom inside its limits',()=>{
 expect(clampPlace({x:-50,y:99999})).toEqual({x:0,y:WORLD_H-NODE_H});expect(clampZoom(10)).toBe(2);expect(clampZoom(.01)).toBe(.4);
});
it('keeps a whole lane inside the world when it is moved',()=>{
 const lane=[{x:100,y:50,h:NODE_H},{x:100,y:300,h:NODE_H}];
 expect(clampShift(lane,40.4,-10)).toEqual({dx:40,dy:-10});
 expect(clampShift(lane,-500,-500)).toEqual({dx:-100,dy:-50});
 expect(clampShift(lane,9999,9999)).toEqual({dx:WORLD_W-(100+NODE_W),dy:WORLD_H-(300+NODE_H)});
 expect(clampShift([],5,5)).toEqual({dx:0,dy:0});
});
it('zooms around the point under the pointer',()=>{
 const c=zoomAt({x:0,y:0,k:1},2,100,50);expect(c).toEqual({k:2,x:-100,y:-50});expect((100-c.x)/c.k).toBe(100);
 expect(centerOn({x:0,y:0},{w:800,h:600}).x).toBe(400-NODE_W/2);
});
it('knows the main path and everything upstream and downstream of a node',()=>{
 expect(MAIN_NODES.has('permission_gate')).toBe(true);expect(MAIN_NODES.has('ledger')).toBe(false);expect(MAIN_EDGES.has('redaction>permission_gate')).toBe(true);
 const edges=[{from:'a',to:'b'},{from:'b',to:'c'},{from:'x',to:'c'}],p=pathAround('b',edges);
 expect([...p.up]).toEqual(['a']);expect([...p.down]).toEqual(['c']);expect(pathAround('c',edges).up).toEqual(new Set(['b','a','x']));
});
it('draws one soft region per group, with room for its label',()=>{
 const regions=regionsOf(PIPELINE_NODES,n=>({x:n.x,y:n.y})),council=regions.find(r=>r.group==='council')!,ledger=nodeById('ledger')!;
 expect(regions.map(r=>r.group).sort()).toEqual([...new Set(PIPELINE_NODES.map(n=>n.group))].sort());
 expect(council.w).toBeGreaterThan(2*NODE_W);expect(council.y).toBeLessThan(nodeById('council-claude')!.y-REGION_LABEL);
 expect(regions.find(r=>r.group==='records')).toMatchObject({x:ledger.x-REGION_PAD});
});
it('keeps the lanes apart: no two group regions overlap in the default layout',()=>{
 const rs=regionsOf(PIPELINE_NODES,n=>({x:n.x,y:n.y}));
 for(const a of rs)for(const b of rs)if(a!==b)expect(a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h,`${a.group} / ${b.group}`).toBe(false);
});
it('fits every place in the view, centred, and never past 1:1',()=>{
 const places=[{x:40,y:40},{x:1490,y:850}],cam=fitCamera(places,{w:1400,h:780});
 for(const p of places){const sx=p.x*cam.k+cam.x,sy=p.y*cam.k+cam.y;expect(sx).toBeGreaterThanOrEqual(0);expect(sy).toBeGreaterThanOrEqual(0);expect(sx+NODE_W*cam.k).toBeLessThanOrEqual(1400);expect(sy+NODE_H*cam.k).toBeLessThanOrEqual(780);}
 // lane boxes (with their labels) count too, so a label above the top node is not cut off
 const withLane=fitCamera(places,{w:1400,h:780},12,[{x:10,y:-30,w:300,h:200}]);expect(-30*withLane.k+withLane.y).toBeGreaterThanOrEqual(0);
 expect(fitCamera([{x:0,y:0}],{w:2000,h:2000}).k).toBe(1);expect(fitCamera([],{w:10,h:10}).k).toBe(.75);
});
it('uses the readable list at 640 px and below',()=>{expect(isNarrow(360)).toBe(true);expect(isNarrow(640)).toBe(true);expect(isNarrow(641)).toBe(false);});
it('edits nested overrides without touching the rest and drops values equal to the default',()=>{
 const base={chat:{rollingRequestCap:8},normalAnswerer:'codex'};
 expect(setPath(base,'council.caps.codex.amount',5000)).toEqual({...base,council:{caps:{codex:{amount:5000}}}});
 expect(deletePath({council:{caps:{codex:{amount:5000}}}},'council.caps.codex.amount')).toEqual({});
 expect(overridesWith(base,{'chat.rollingRequestCap':DEFAULT_PIPELINE_CONFIG.chat.rollingRequestCap,'estimates.bytesPerToken':4},DEFAULT_PIPELINE_CONFIG)).toEqual({normalAnswerer:'codex',estimates:{bytesPerToken:4}});
 expect(overridesWithout({chat:{rollingRequestCap:8,historyPairs:2},normalAnswerer:'kiro'},nodeById('token-budget')!)).toEqual({chat:{historyPairs:2},normalAnswerer:'kiro'});
 expect(overridesWithout({normalAnswerer:'kiro'},nodeById('normal-answerer')!)).toEqual({normalAnswerer:'kiro'});
});
it('parses a typed number and leaves range checks to the server',()=>{
 expect(parseField(' 12 ')).toBe(12);expect(parseField('')).toBeNull();expect(parseField('abc')).toBeNull();expect(parseField('99999999')).toBe(99999999);
});
