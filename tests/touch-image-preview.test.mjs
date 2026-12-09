import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

function setup() {
  const handlers = {}, timers = new Map(); let timerId=0, opens=0;
  const photo = {};
  const dialog = { open:false, setAttribute(){}, append(){}, addEventListener(){}, querySelector:()=>photo, showModal(){this.open=true;opens++;} };
  const doc = { activeElement:null, body:{style:{},append(){}}, addEventListener(name,fn,options){if(name==='click' && !options) handlers.sceneClick=fn; else handlers[name]=fn;},createElement(tag){return tag==='dialog'?dialog:{setAttribute(){},addEventListener(){},append(){}};} };
  const image = {naturalWidth:1000,currentSrc:'photo.webp',alt:'Lamp',closest:()=>null,getBoundingClientRect:()=>({width:200,height:250})};
  // Gallery images have pointer-events:none: the link is the event target.
  const link = {closest:selector=>selector==='main img'?null:link,querySelector:()=>image};
  const context = vm.createContext({document:doc,HTMLDialogElement:class{},setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id),Date,Math});
  const source=readFileSync(new URL('../assets/touch-image-preview.mjs',import.meta.url),'utf8').replace('export function','function');
  vm.runInContext(source,context);
  return { handlers,down:()=>handlers.pointerdown({pointerType:'touch',pointerId:1,clientX:10,clientY:10,target:link}),hold:()=>{for(const fn of [...timers.values()]) fn();},get opens(){return opens;} };
}
function click(ui) {
  const event={prevented:false,stopped:false,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;}};
  ui.handlers.click(event);return event;
}
test('short touch leaves the existing gallery click untouched',()=>{
  const ui=setup();ui.down();ui.handlers.pointerup();ui.hold();
  assert.equal(ui.opens,0);assert.equal(click(ui).prevented,false);
});
test('long press on the gallery link opens preview and consumes its release click',()=>{
  const ui=setup();ui.down();ui.hold();ui.handlers.pointerup();
  assert.equal(ui.opens,1);const event=click(ui);assert(event.prevented&&event.stopped);
  ui.down();assert.equal(click(ui).prevented,false);
});
test('scroll and finger movement cancel a pending long press',()=>{
  for(const action of ['scroll','pointermove']) {
    const ui=setup();ui.down();ui.handlers[action]({pointerId:1,clientX:40,clientY:10});ui.hold();assert.equal(ui.opens,0);
  }
});

test('lifestyle scene click prevents direct image navigation and opens the preview',()=>{
  const ui=setup();
  const image={src:'scene.webp',alt:'Slow down'};
  const scene={querySelector:()=>image};
  let prevented=false;
  ui.handlers.sceneClick({target:{closest:()=>scene},preventDefault(){prevented=true;}});
  assert(prevented);assert.equal(ui.opens,1);
});
