import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('Light off/on buttons switch the whole scene and remain available to switch back', () => {
  const element = () => ({ value:'50', attributes:{}, handlers:{}, style:{}, setAttribute(name,value) { this.attributes[name]=value; }, addEventListener(name,handler) { this.handlers[name]=handler; } });
  const off=element(), on=element(), range=element();
  const comparison={ querySelector:selector => selector==='.light-label-off'?off:on, style:{ setProperty(name,value) { this[name]=value; } } };
  const source=readFileSync(new URL('../assets/lamps.mjs',import.meta.url),'utf8');
  const code=source.slice(source.indexOf("const comparison = $('#lightComparison');"),source.indexOf('let currentVariant'));
  vm.runInNewContext(code,{$:selector=>selector==='#lightComparison'?comparison:range,track:()=>{}});
  off.handlers.click();
  assert.equal(range.value,'100');
  assert.equal(comparison.style['--position'],'100%');
  assert.equal(off.attributes['aria-pressed'],'true');
  on.handlers.click();
  assert.equal(range.value,'0');
  assert.equal(on.attributes['aria-pressed'],'true');
  assert.equal(off.attributes['aria-pressed'],'false');
  assert.equal(off.style.opacity,undefined);
  assert.equal(on.style.opacity,undefined);
  range.value='50'; range.handlers.input();
  assert.equal(off.attributes['aria-pressed'],'false');
  assert.equal(on.attributes['aria-pressed'],'false');
});
