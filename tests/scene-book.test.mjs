import test from 'node:test';
import assert from 'node:assert/strict';
import {bookPair} from '../assets/scene-book.mjs';
test('book spreads retain ordered left/right pages including the odd final scene',()=>{
 assert.deepEqual(bookPair(0,7,true),[0,1]);
 assert.deepEqual(bookPair(2,7,true),[2,3]);
 assert.deepEqual(bookPair(6,7,true),[6,0]);
 assert.deepEqual(bookPair(4,7,false),[4]);
});

test('book analytics distinguishes manual input, screen layout and direction; autoplay is excluded',async()=>{
 const {bookTurnMetrics}=await import('../assets/scene-book.mjs');
 const input={manual:true,method:'mouse_drag',spread:true,direction:1,from:['staircase','home-office'],to:['reading','bedroom'],index:2};
 const desktop=bookTurnMetrics(input);
 assert.equal(desktop.book_layout,'spread');assert.equal(desktop.screen_size,'large');
 assert.equal(desktop.from_scenes,'staircase home-office');assert.equal(desktop.to_scenes,'reading bedroom');
 assert.equal(desktop.page_index,3);assert.equal(desktop.method,'mouse_drag');
 const mobile=bookTurnMetrics({...input,spread:false,method:'touch_swipe',direction:-1});
 assert.equal(mobile.axis,'vertical');assert.equal(mobile.direction,'previous');assert.equal(mobile.screen_size,'small');
 assert.equal(bookTurnMetrics({...input,manual:false,method:'auto'}),null);
});

test('spiral curl holds every binding point and preserves paper length while bending',async()=>{
 const {spiralCurlPoints}=await import('../assets/scene-book-curl.mjs');
 const width=340,height=320,columns=6,rows=22;
 for(const t of [0,.15,.35,.55,.8,1]){
  const points=spiralCurlPoints(width,height,t,1,columns,rows);
  for(let col=0;col<=columns;col++){
   assert.deepEqual(points[col],[col/columns*width,0,0]);
   let length=0;
   for(let row=1;row<=rows;row++){
    const a=points[(row-1)*(columns+1)+col],b=points[row*(columns+1)+col];
    length+=Math.hypot(...b.map((v,i)=>v-a[i]));
   }
   assert.ok(Math.abs(length-height)<1e-8);
  }
 }
});

test('spiral curl starts and lands flat, with an asymmetric moving corner between',async()=>{
 const {spiralCurlPoints}=await import('../assets/scene-book-curl.mjs');
 for(const t of [0,1]){
  const points=spiralCurlPoints(340,320,t);
  points.forEach(([x,y,z],i)=>{
   assert.ok(Math.abs(z)<1e-8);
   assert.ok(Math.abs(y-Math.floor(i/7)*320/22)<1e-8);
  });
 }
 const early=spiralCurlPoints(340,320,.2),later=spiralCurlPoints(340,320,.35);
 assert.ok(Math.abs(early.at(-1)[2]-early.at(-7)[2])>1,'one free corner leads the other');
 assert.ok(Math.abs(early.at(-1)[2]-later.at(-1)[2])>1,'the crest travels during the turn');
 const previous=spiralCurlPoints(340,320,.2,-1);
 assert.equal(previous.at(-1)[2],early.at(-7)[2],'the other corner leads a previous turn');
});

test('desktop curl keeps the spine fixed and lands the reverse on the opposite page',async()=>{
 const {spreadCurlPoints}=await import('../assets/scene-book-curl.mjs');
 const width=500,height=420,columns=22,rows=6;
 for(const direction of [1,-1]){
  const start=spreadCurlPoints(width,height,0,direction);
  const middle=spreadCurlPoints(width,height,.25,direction);
  const end=spreadCurlPoints(width,height,1,direction);
  for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
   const i=row*(columns+1)+col,x=col*width/columns,y=row*height/rows;
   assert.ok(Math.abs(start[i][0]-x)<1e-8);
   assert.ok(Math.abs(start[i][1]-y)<1e-8);
   assert.ok(Math.abs(end[i][0]-(direction>0?-x:2*width-x))<1e-8);
   assert.ok(Math.abs(end[i][2])<1e-8);
   if(col===(direction>0?0:columns))assert.ok(Math.abs(middle[i][2])<1e-8);
  }
  const free=direction>0?columns:0;
  assert.ok(Math.abs(middle[free][2]-middle[rows*(columns+1)+free][2])>1,'corner leads across the sheet');
 }
});
