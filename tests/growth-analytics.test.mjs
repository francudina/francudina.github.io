import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrowthTracker, startTechnicalTracking } from '../assets/growth-analytics.mjs';
import { bootAnalytics } from '../assets/analytics.mjs';
const memory = () => { const data=new Map(); return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)}; };

test('first meaningful action and pre-conversion path survive navigation and expire after inactivity', () => {
  const win={sessionStorage:memory(),localStorage:memory()}; let now=1000000000;
  let tracker=createGrowthTracker(win,()=>now);
  assert.deepEqual(tracker.visit(),{return_bucket:'unknown_or_first'});
  assert.equal(tracker.observe('page_view',{}).first,false);
  assert.equal(tracker.observe('lamp_colour_select',{state:'unchanged'}).first,false);
  assert.equal(tracker.observe('light_compare',{}).first,true);
  tracker=createGrowthTracker(win,()=>now);
  assert.equal(tracker.visit(),null);
  const lead=tracker.observe('generate_lead',{});
  assert.equal(lead.first,false);
  assert.deepEqual(lead.params,{first_action:'light_compare',previous_action:'light_compare',journey_step:2});
  now+=1800001;
  tracker=createGrowthTracker(win,()=>now);
  assert.equal(tracker.observe('app_download',{}).first,true);
});

test('return bucket is browser-local and malformed or blocked storage cannot expose private values', () => {
  const win={localStorage:memory(),sessionStorage:memory()}; let now=1000000000;
  createGrowthTracker(win,()=>now).visit(); now+=8*86400000;
  assert.equal(createGrowthTracker(win,()=>now).visit().return_bucket,'7_27_days');
  win.sessionStorage.setItem('nioquant_analytics_journey_v1',JSON.stringify({last:now,first:'private@example.com',previous:'secret',step:-5}));
  assert.equal(createGrowthTracker(win,()=>now).observe('app_download',{}).params.first_action,'app_download');
  const blocked={get localStorage(){throw Error('blocked');},get sessionStorage(){throw Error('blocked');}};
  assert.equal(createGrowthTracker(blocked,()=>now).observe('lamp_book_turn',{}).first,true);
});

test('internal exclusion persists and re-enables; supplemental events retain safe context', () => {
  const localStorage=memory(),sessionStorage=memory();
  const boot=query=>{
    const scripts=[];
    const win={location:new URL('https://nioquant.com/'+query),localStorage,sessionStorage};
    const doc={readyState:'complete',referrer:'',head:{append:x=>scripts.push(x)},createElement:()=>({}),addEventListener(){},querySelectorAll:()=>[]};
    const api=bootAnalytics(win,doc); return {win,api,scripts};
  };
  let f=boot('?analytics_internal=1');
  f.api.track('light_compare',{email:'private@example.com',state:'on'});
  assert.equal(f.scripts.length,0);
  assert.equal(f.win.dataLayer.some(e=>e[0]==='event'),false);
  assert.equal(boot('').api.internal,true);
  f=boot('?analytics_internal=0');
  f.api.track('app_download',{app_id:'racketscore'});
  f.api.track('generate_lead',{});
  assert.equal(f.api.internal,false); assert.equal(f.scripts.length,1);
  assert.doesNotMatch(JSON.stringify(f.win.dataLayer),/private@/);
  const lead=f.win.dataLayer.find(e=>e[1]==='generate_lead');
  assert.equal(lead[2].previous_action,'app_download');
});

test('technical telemetry deduplicates errors without transmitting exception messages or resource URLs', () => {
  const handlers={}, dh={}, events=[];
  const win={addEventListener:(name,cb)=>{(handlers[name]||=[]).push(cb);}};
  const doc={addEventListener:(name,cb)=>{dh[name]=cb;}};
  startTechnicalTracking(win,doc,(name,params)=>events.push({name,...params}));
  for(let i=0;i<20;i++) handlers.error[0]({message:'private@example.com',target:{tagName:'IMG',src:'https://private/?token=secret'}});
  handlers.error[0]({message:'private message'});
  handlers.unhandledrejection[0]({reason:'private form text'});
  assert.equal(events.length,3);
  assert.doesNotMatch(JSON.stringify(events),/private|secret|token/);
});

test('performance captures navigation and buffered LCP/CLS once with correct units', () => {
  const handlers={}, dh={}, observers=[], events=[];
  class Observer {
    static supportedEntryTypes=['largest-contentful-paint','layout-shift'];
    constructor(cb){this.cb=cb;observers.push(this);}
    observe({type}){this.type=type;} takeRecords(){return [];} disconnect(){}
  }
  const win={PerformanceObserver:Observer,addEventListener:(name,cb)=>{handlers[name]=cb;},setTimeout:cb=>cb(),performance:{getEntriesByType:()=>[{startTime:0,responseStart:100,domContentLoadedEventEnd:200,loadEventEnd:500}]}};
  const doc={readyState:'complete',hidden:false,addEventListener:(name,cb)=>{dh[name]=cb;}};
  startTechnicalTracking(win,doc,(name,params)=>events.push({name,...params}));
  observers.find(o=>o.type==='largest-contentful-paint').cb({getEntries:()=>[{startTime:650}]});
  observers.find(o=>o.type==='layout-shift').cb({getEntries:()=>[{startTime:100,value:.1},{startTime:200,value:99,hadRecentInput:true},{startTime:300,value:.2},{startTime:3000,value:.05}]});
  doc.hidden=true;dh.visibilitychange();handlers.pagehide();
  assert.equal(events.filter(e=>e.performance_metric==='lcp').length,1);
  assert.equal(events.find(e=>e.performance_metric==='lcp').metric_value,650);
  assert.ok(Math.abs(events.find(e=>e.performance_metric==='cls').metric_value-.3)<.00001);
  assert.equal(events.find(e=>e.performance_metric==='ttfb').metric_value,100);
});
