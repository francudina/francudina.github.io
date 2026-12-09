import test from 'node:test';
import assert from 'node:assert/strict';
import {bookPair} from '../assets/scene-book.mjs';
test('book spreads retain ordered left/right pages including the odd final scene',()=>{
 assert.deepEqual(bookPair(0,7,true),[0,1]);
 assert.deepEqual(bookPair(2,7,true),[2,3]);
 assert.deepEqual(bookPair(6,7,true),[6,0]);
 assert.deepEqual(bookPair(4,7,false),[4]);
});
