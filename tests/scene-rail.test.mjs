import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resumeSpeed} from '../assets/scene-rail.mjs';

test('autoplay resumes gradually and consistently across frame rates',()=>{
 let sixty=0,thirty=0;
 for(let i=0;i<60;i++)sixty=resumeSpeed(sixty,22,1000/60);
 for(let i=0;i<30;i++)thirty=resumeSpeed(thirty,22,1000/30);
 assert(Math.abs(sixty-thirty)<1e-8);
 assert(sixty>0&&sixty<22);
 assert(resumeSpeed(0,22,16)<1);
});
test('scene rail defers later cards and references existing colour image exports',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const rail=html.slice(html.indexOf('<div class="night-scenes"'),html.indexOf('</div>',html.indexOf('<div class="night-scenes"')));
 assert.equal((rail.match(/<figure>/g)||[]).length,15);
 assert.equal((rail.match(/data-src="/g)||[]).length,13);
 for(const pair of ['10-olive-white-v2','11-brown-white-v2','12-white-yellow-v2']) {
  assert(rail.includes(pair));
  for(const suffix of ['.jpg','.webp','-800.webp'])assert(existsSync(new URL('../assets/lamps/lamp01/matcha-beige/scenes/'+pair+suffix,import.meta.url)));
 }
});

