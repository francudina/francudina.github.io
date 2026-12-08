import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLampNotificationStore, lampNotificationStorageKey, normalizeLampNotifications, lampNotificationLines } from '../assets/lamp-notification-store.mjs';

function storage() {
  const values = new Map();
  return { getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key) };
}
test('builder and Your List subscribers receive the same changes without replacing custom-service selections', () => {
  const persistent=storage();persistent.setItem('nioquant.inquiry.v1','[{"id":"model-sprint"}]');
  const store=createLampNotificationStore({getStorage:()=>persistent,getSession:()=>null,events:new EventTarget()});
  const builder=[],yourList=[];
  store.subscribe(ids=>builder.push(ids));store.subscribe(ids=>yourList.push(ids));
  store.save(['brown-white','matcha-yellow']);
  store.save(store.load().filter(id=>id!=='brown-white'));
  assert.deepEqual(builder,yourList);
  assert.deepEqual(store.load(),['matcha-yellow']);
  assert.equal(persistent.getItem('nioquant.inquiry.v1'),'[{"id":"model-sprint"}]');
  store.save([]);
  assert.deepEqual(builder.at(-1),[]);
  store.dispose();
});
test('notification choices restore on another page and synchronize across browser tabs', () => {
  const persistent=storage(),eventsA=new EventTarget(),eventsB=new EventTarget();
  const a=createLampNotificationStore({getStorage:()=>persistent,getSession:()=>null,events:eventsA});
  a.save(['olive-white','white-yellow']);
  const b=createLampNotificationStore({getStorage:()=>persistent,getSession:()=>null,events:eventsB});
  assert.deepEqual(b.load(),['olive-white','white-yellow']);
  let received;
  a.subscribe(ids=>received=ids);
  b.save(['white-yellow']);
  eventsA.dispatchEvent(Object.assign(new Event('storage'),{key:lampNotificationStorageKey}));
  assert.deepEqual(received,['white-yellow']);
  b.save([]);
  eventsA.dispatchEvent(Object.assign(new Event('storage'),{key:lampNotificationStorageKey}));
  assert.deepEqual(received,[]);
  a.dispose();b.dispose();
});
test('notification storage validates IDs and falls back when persistent storage is blocked', () => {
  const session=storage();
  const store=createLampNotificationStore({getStorage:()=>{throw new Error('blocked');},getSession:()=>session,events:new EventTarget()});
  store.save(['white-yellow','unknown','white-yellow']);
  assert.deepEqual(store.load(),['white-yellow']);
  assert.deepEqual(normalizeLampNotifications(['brown-white',null,'fake']),['brown-white']);
  assert.match(lampNotificationLines(store.load()),/White base \/ Yellow shade/);
  store.dispose();
});
