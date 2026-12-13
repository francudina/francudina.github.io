import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

test('form See All link opens the same overview and scrolls to the top controls, even when already open', () => {
  const button={attrs:{'aria-expanded':'false'},handlers:{},getAttribute(name){return this.attrs[name];},setAttribute(name,value){this.attrs[name]=value;},addEventListener(name,fn){this.handlers[name]=fn;}};
  const status={handlers:{},addEventListener(name,fn){this.handlers[name]=fn;}};
  const scrolls=[];
  const panel={hidden:true,querySelector:()=>({scrollIntoView:options=>scrolls.push(options)})};
  const context=vm.createContext({document:{querySelectorAll:()=>[]},track:()=>{},seeAllButton:button,allColoursPanel:panel,allColoursRendered:false,motion:{matches:true},requestAnimationFrame:fn=>fn(),$:()=>status});
  vm.runInContext('let renders=0; function renderAllColours(){renders++;allColoursRendered=true;}',context);
  const source=readFileSync(new URL('../assets/lamps.mjs',import.meta.url),'utf8');
  vm.runInContext(source.slice(source.indexOf('function setAllColoursOpen('),source.indexOf('const gallery =')),context);
  let prevented=false;
  const event={target:{closest:()=>({})},preventDefault:()=>{prevented=true;}};
  status.handlers.click(event);
  assert(prevented);assert.equal(panel.hidden,false);assert.equal(button.attrs['aria-expanded'],'true');
  status.handlers.click(event);
  assert.equal(panel.hidden,false);assert.equal(vm.runInContext('renders',context),1);
  assert.equal(scrolls.length,2);
  assert.equal(scrolls[0].block,'start');
  assert.equal(button.hidden,true);
  vm.runInContext('setAllColoursOpen(false)',context);
  assert.equal(panel.hidden,true);assert.equal(button.hidden,false);
  status.handlers.click(event);assert.equal(panel.hidden,false);
});
