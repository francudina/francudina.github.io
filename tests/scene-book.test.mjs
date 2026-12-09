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
