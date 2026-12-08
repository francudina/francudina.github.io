import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { lampVariants } from '../assets/lamp-variants.mjs';

// Exercise the actual browser list logic with a minimal DOM, without mail or network.
function setup(saved = null) {
  class Element {
    dataset = {}; style = {}; children = []; attributes = {}; handlers = {}; textContent = '';
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener(name, callback) { this.handlers[name] = callback; }
  }
  const ids = Object.fromEntries(['notificationSummary','launchCombination','addCurrentCombination','notificationListBar','notificationListCount','notificationSelectionStatus','clearNotificationList'].map(id => ['#'+id,new Element()]));
  const buttons = lampVariants.map(variant => { const button = new Element(); button.dataset.notifyVariant = variant.id; return button; });
  const storage = new Map(saved === null ? [] : [['nioquant.lamp-notifications.v1', JSON.stringify(saved)]]);
  const events = [];
  const context = vm.createContext({ track:(name,params) => events.push({name,params}), lampNotificationStorageKey:'nioquant.lamp-notifications.v1', loadLampNotifications:() => storage.has('nioquant.lamp-notifications.v1') ? JSON.parse(storage.get('nioquant.lamp-notifications.v1')) : null, saveLampNotifications:ids => storage.set('nioquant.lamp-notifications.v1',JSON.stringify(ids)), lampVariants, currentVariant:lampVariants[0], motion:{matches:true}, $:id => ids[id], document:{ createElement:() => new Element(), querySelectorAll:selector => selector === '[data-add-current]' ? [ids['#addCurrentCombination']] : buttons }, localStorage:{ getItem:key => storage.get(key) ?? null, setItem:(key,value) => storage.set(key,value) } });
  const source = readFileSync(new URL('../assets/lamps.mjs',import.meta.url),'utf8');
  vm.runInContext(source.slice(source.indexOf('const notificationStorageKey'),source.indexOf('function updateSwatches')),context);
  return { context, ids, buttons, storage, events, run:code => vm.runInContext(code,context) };
}

test('notification list supports adding multiple rows, removing and preserving the explicit choices when preview changes', () => {
  const ui = setup();
  ui.run("toggleNotification(lampVariants.find(v => v.id === 'brown-white'))");
  ui.run("toggleNotification(lampVariants.find(v => v.id === 'white-yellow'))");
  assert.equal(ui.ids['#notificationListCount'].textContent,'2');
  assert.equal(ui.ids['#notificationSummary'].children[0].children[1].textContent,'White base / Yellow shade');
  ui.run("toggleNotification(lampVariants.find(v => v.id === 'matcha-white'))");
  assert.equal(ui.ids['#notificationSummary'].children[0].children[1].textContent,'Matcha Green base / White shade');
  assert.equal(ui.ids['#notificationSummary'].style.gridTemplateRows,'repeat(2, auto)');
  ui.run("toggleNotification(lampVariants.find(v => v.id === 'matcha-white'))");
  assert.equal(ui.ids['#notificationSummary'].children.length,2);
  assert.equal(ui.ids['#notificationSummary'].style.gridTemplateRows,'repeat(1, auto)');
  assert.equal(ui.ids['#notificationListBar'].hidden,false);
  ui.run("currentVariant = lampVariants.find(v => v.id === 'olive-white'); updateNotificationList()");
  assert.equal(ui.ids['#notificationSummary'].children.length,2);
  assert.equal(ui.buttons.find(b=>b.dataset.notifyVariant==='olive-white').attributes['aria-pressed'],'false');
  ui.run("toggleNotification(lampVariants.find(v => v.id === 'brown-white'))");
  assert.equal(ui.ids['#notificationListCount'].textContent,'1');
  assert.deepEqual(JSON.parse(ui.storage.get('nioquant.lamp-notifications.v1')),['white-yellow']);
});

test('restored notification choices reject retired IDs and removing the final choice leaves an empty list', () => {
  const ui = setup(['white-yellow','unknown','white-yellow']);
  ui.run('updateNotificationList()');
  assert.equal(ui.ids['#notificationSummary'].children.length,1);
  ui.ids['#notificationSummary'].children[0].children[2].handlers.click();
  assert.equal(ui.ids['#notificationListBar'].hidden,true);
  assert.equal(ui.run('selectedNotificationVariants().length'),0);
});

test('colour picker reaches every available combination in either order', () => {
  const source = readFileSync(new URL('../assets/lamps.mjs',import.meta.url),'utf8');
  const choose = source.slice(source.indexOf('function pickColour('),source.indexOf('let galleryRequest'));
  const events = [];
  const context = vm.createContext({ track:(name,params)=>events.push({name,params}), lampVariants, currentVariant:lampVariants[0] });
  vm.runInContext(source.slice(source.indexOf('function lampPlacement('),source.indexOf('function toggleNotification('))+'\nfunction chooseVariant(variant) { currentVariant = variant; }\n'+choose, context);
  for(const target of lampVariants) {
    context.base = target.base; context.shade = target.shade;
    vm.runInContext("pickColour('base',base); pickColour('shade',shade)", context);
    assert.equal(context.currentVariant.id,target.id);
    vm.runInContext("pickColour('shade',shade); pickColour('base',base)", context);
    assert.equal(context.currentVariant.id,target.id);
  }
  vm.runInContext("pickColour('base','olive'); pickColour('shade','yellow')",context);
  assert.equal(context.currentVariant.shade,'yellow');
  assert(events.every(event => event.name === 'lamp_colour_select'));
  assert.equal(events.at(-1).params.selected_colour, 'yellow');
  assert.equal(events.at(-1).params.method, 'paired_colour');
  assert(lampVariants.some(v => v.id === context.currentVariant.id));
});


test('current-combination Notify me button toggles into a removable selection', () => {
  const ui = setup();
  const add = ui.ids['#addCurrentCombination'];
  add.handlers.click({currentTarget:add});
  assert.equal(add.attributes['aria-pressed'],'true');
  assert.equal(add.disabled,false);
  assert.match(add.innerHTML, /<svg/);
  add.handlers.click({currentTarget:add});
  assert.equal(add.attributes['aria-pressed'],'false');
  assert.equal(ui.run('selectedNotificationVariants().length'),0);
});


test('clear button removes every notification choice and persisted selection', () => {
  const ui = setup(['matcha-white','white-yellow','brown-beige']);
  ui.run('updateNotificationList()');
  ui.ids['#clearNotificationList'].handlers.click();
  assert.equal(ui.run('selectedNotificationVariants().length'),0);
  assert.equal(ui.ids['#notificationSummary'].children.length,0);
  assert.equal(ui.ids['#notificationListBar'].hidden,true);
  assert.deepEqual(JSON.parse(ui.storage.get('nioquant.lamp-notifications.v1')),[]);
  for(const button of ui.buttons) assert.equal(button.attributes['aria-pressed'],'false');
});

test('notification analytics records actual additions, removals and clear count without restoration events', () => {
  const ui = setup(['matcha-white']);
  assert.equal(ui.events.length, 0);
  ui.run("toggleNotification(lampVariants.find(v => v.id === 'brown-white'))");
  assert.equal(ui.events[0].name, 'lamp_notification_toggle');
  assert.equal(ui.events[0].params.variant_id, 'brown-white');
  assert.equal(ui.events[0].params.state, 'added');
  assert.equal(ui.events[0].params.item_count, 2);
  ui.run("toggleNotification(lampVariants.find(v => v.id === 'brown-white'))");
  assert.equal(ui.events[1].params.state, 'removed');
  ui.run('clearNotificationList()');
  assert.equal(ui.events[2].name, 'lamp_notification_clear');
  assert.equal(ui.events[2].params.item_count, 1);
});
