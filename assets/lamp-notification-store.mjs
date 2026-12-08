import { lampVariants } from './lamp-variants.mjs';

export const lampNotificationStorageKey = 'nioquant.lamp-notifications.v1';
export function normalizeLampNotifications(input) {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter(id => typeof id === 'string' && lampVariants.some(v => v.id === id)))];
}
export function lampNotificationLines(ids) {
  return normalizeLampNotifications(ids).map(id => {
    const variant = lampVariants.find(v => v.id === id);
    return `Lamp 01 — ${variant.label} [${id}]\n   Launch notification interest. Not an order, payment or reservation.`;
  }).join('\n\n');
}

// One store drives the builder, launch form, header badge and Your List.
export function createLampNotificationStore({ getStorage = () => globalThis.localStorage, getSession = () => globalThis.sessionStorage, events = globalThis.window } = {}) {
  let memory = null;
  const listeners = new Set();
  const emit = ids => { for (const listener of listeners) listener([...(ids || [])]); };
  const load = () => {
    for (const get of [getSession, getStorage]) {
      try {
        const raw = get()?.getItem(lampNotificationStorageKey);
        if (raw != null) return memory = normalizeLampNotifications(JSON.parse(raw));
      } catch { /* Continue with another storage or the in-memory list. */ }
    }
    return memory === null ? null : [...memory];
  };
  const save = values => {
    memory = normalizeLampNotifications(values);
    let persisted = false;
    try {
      const storage = getStorage();
      if (storage) { storage.setItem(lampNotificationStorageKey, JSON.stringify(memory)); persisted = true; }
    } catch { /* Use the session fallback. */ }
    if (persisted) { try { getSession()?.removeItem(lampNotificationStorageKey); } catch {} }
    else { try { getSession()?.setItem(lampNotificationStorageKey, JSON.stringify(memory)); } catch {} }
    emit(memory);
    return [...memory];
  };
  const onStorage = event => {
    if (event.key !== lampNotificationStorageKey && event.key !== null) return;
    memory = null;
    emit(load());
  };
  const onPageShow = () => emit(load());
  events?.addEventListener('storage', onStorage);
  events?.addEventListener('pageshow', onPageShow);
  return { load, save, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }, dispose() { events?.removeEventListener('storage', onStorage); events?.removeEventListener('pageshow', onPageShow); listeners.clear(); } };
}

const sharedStore = createLampNotificationStore();
export const loadLampNotifications = sharedStore.load;
export const saveLampNotifications = sharedStore.save;
export const onLampNotificationsChange = sharedStore.subscribe;
