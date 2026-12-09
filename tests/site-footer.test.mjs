import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { footerMarkup } from '../assets/site-footer.mjs';
import { headerMarkup } from '../assets/site-header.mjs';

test('all content pages contain the identical shared footer and load its common stylesheet and module', async () => {
  const skip = new Set(['local','.git','node_modules','.wrangler','generated_images','previews','docs']);
  let count = 0;
  async function check(directory) {
    for(const entry of await readdir(directory,{withFileTypes:true})) {
      if(skip.has(entry.name)) continue;
      const path = new URL(entry.name+(entry.isDirectory()?'/':''),directory);
      if(entry.isDirectory()) { await check(path); continue; }
      if(!entry.name.endsWith('.html')) continue;
      const html = await readFile(path,'utf8');
      if(!html.includes('/assets/site.css')) {
        assert(/http-equiv="refresh"/i.test(html),`Missing shared footer on non-redirect page: ${path.pathname}`);
        continue;
      }
      assert(html.includes('data-site-footer'),`Missing shared footer: ${path.pathname}`);
      assert.equal((html.match(/<footer\b/g)||[]).length,1,path.pathname);
      assert(html.includes(footerMarkup),path.pathname);
      assert(html.includes(headerMarkup),`Header differs: ${path.pathname}`);
      assert.equal((html.match(/<header\b/g)||[]).length,1,path.pathname);
      assert(html.includes('/assets/site.css?v=20261209-touch-preview-105'),path.pathname);
      assert(html.includes('/assets/site.mjs?v=20261208-browser-fix-98'),path.pathname);
      count++;
    }
  }
  await check(new URL('../',import.meta.url));
  assert.equal(count,24);
});


test('shared header includes Software and consistent title casing; footer tagline follows the wordmark', () => {
  assert.match(headerMarkup, /href="\/software\/">Software<\/a>/);
  assert(!headerMarkup.includes('Our Studio'));
  assert(!footerMarkup.includes('Our Studio'));
  for(const label of ['The Lamp','Custom Design','Your List']) assert(headerMarkup.includes(label));
  assert(footerMarkup.indexOf('footer-tagline') > footerMarkup.indexOf('footer-brand'));
  assert(footerMarkup.includes('Thoughtful objects. A softer everyday.'));
  assert(!footerMarkup.includes('<br>'));
});
