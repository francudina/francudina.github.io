import test from 'node:test';
import assert from 'node:assert/strict';
import { startAttentionTracking } from '../assets/attention-analytics.mjs';

test('attention excludes hidden and idle time, flushes deltas and counts exposure/depth once', () => {
  let time=0, observe, tick;
  const handlers={}, documentHandlers={}, events=[];
  const section={id:'atmosphere'}, component={id:'sceneRail'};
  const win={performance:{now:()=>time}, innerHeight:100, scrollY:0,
    IntersectionObserver:class {constructor(cb){observe=cb;} observe(){}},
    addEventListener:(name,cb)=>{(handlers[name]||=[]).push(cb);}, setInterval:cb=>{tick=cb;}};
  const doc={hidden:false, documentElement:{scrollHeight:1100}, querySelectorAll:()=>[section,component], addEventListener:(name,cb)=>{documentHandlers[name]=cb;}};
  const fire=name=>handlers[name].forEach(cb=>cb());
  startAttentionTracking(win,doc,(name,params)=>events.push({name,...params}));
  const entry=target=>({target,isIntersecting:true,intersectionRect:{width:100,height:100}});
  observe([entry(section),entry(component)]); observe([entry(component)]);
  assert.equal(events.filter(e=>e.name==='component_view').length,1);
  time=5000; doc.hidden=true; documentHandlers.visibilitychange();
  assert.equal(events.find(e=>e.name==='section_attention').active_seconds,5);
  time=25000; tick();
  assert.equal(events.filter(e=>e.name==='section_attention').length,1);
  doc.hidden=false; documentHandlers.visibilitychange();
  time=30000; tick(); fire('pagehide');
  assert.equal(events.filter(e=>e.name==='section_attention').reduce((n,e)=>n+e.active_seconds,0),10);
  time=100000; tick();
  assert.equal(events.filter(e=>e.name==='section_attention').reduce((n,e)=>n+e.active_seconds,0),40);
  win.scrollY=950; fire('scroll'); fire('scroll');
  assert.deepEqual(events.filter(e=>e.name==='scroll_depth').map(e=>e.scroll_percent),[25,50,75,90]);
});
