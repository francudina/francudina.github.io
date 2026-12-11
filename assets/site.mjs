import { lampVariants } from './lamp-variants.mjs?v=20261211-bluetransparent-white';
import { loadLampNotifications, saveLampNotifications, onLampNotificationsChange, lampNotificationLines } from './lamp-notification-store.mjs?v=20261208-list-sync-85';
import { mountSiteHeader } from './site-header.mjs?v=20261208-nav-trim-81';
import { mountSiteFooter } from './site-footer.mjs?v=20261208-nav-trim-81';
import { catalog, storageKey, normalizeSelection, selectionLines } from './catalog.mjs?v=20261208-lamps';
import { selectionMetrics, createInquiryTracker } from './inquiry-analytics.mjs?v=20261209-mail-diagnostics';
import { createInquirySender, loadTurnstile } from './mail-client.mjs?v=20261209-mail-diagnostics';
import * as siteConfig from './site-config.mjs';

mountSiteHeader();
mountSiteFooter();

// Older cached configuration files may predate optional spam-protection settings.
// Keep list controls working while those files refresh independently.
const { inquiryEndpoint = '', turnstileSiteKey = '' } = siteConfig;

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const plus = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const cross = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>';
let selection = [];
let lampNotificationIds = loadLampNotifications() || [];
let storageWorks = true;
let toastTimer;
let busy = false;

try { selection = normalizeSelection(JSON.parse(localStorage.getItem(storageKey) || '[]')); } catch { selection = []; }

function track(name, params = {}) {
  try {
    if (window.nioquantAnalytics) window.nioquantAnalytics.track(name, params);
    else {
      const queue = window.nioquantAnalyticsQueue ||= [];
      if (queue.length < 100) queue.push([name, params]);
    }
  } catch { /* Tracking must never affect the list or form. */ }
}
function itemParams(value, source) {
  const item = catalog.find(item => item.id === value.id);
  const service = item?.kind === 'service';
  const laboratory = item?.collection === 'laboratory_stands';
  const labSection = { laboratory_home:'lab-work', laboratory_hero:'lab-intro', laboratory_feature:'selected-work', laboratory_cta:'custom-fit' }[source] || 'lab-designs';
  return {
    items:[value], catalog_item_id:value.id, catalog_item_kind:item?.kind,
    license_type:value.license, link_location:source,
    section_id:source === 'contact_list' ? 'inquiry_list' : laboratory ? labSection : service ? 'packages' : 'collection',
    item_list_id:laboratory ? 'laboratory_stands' : service ? 'modeling_packages' : 'lamps', item_count:selection.length
  };
}

function announce(message) {
  const toast = $('#selectionToast');
  if (!toast) return;
  $('#toastMessage').textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

function saveSelection() {
  try { localStorage.setItem(storageKey, JSON.stringify(selection)); }
  catch {
    storageWorks = false;
    // Keep the list across page navigation if persistent storage is unavailable.
    try { sessionStorage.setItem(storageKey, JSON.stringify(selection)); } catch { /* Memory only. */ }
    announce('Browser storage is unavailable. Your list may not survive leaving this page.');
  }
  renderSelection();
}

// Restore the session fallback only when local storage really is blocked.
try { localStorage.setItem('nioquant.storage-check', '1'); localStorage.removeItem('nioquant.storage-check'); }
catch {
  storageWorks = false;
  try { selection = normalizeSelection(JSON.parse(sessionStorage.getItem(storageKey) || '[]')); } catch { /* Memory only. */ }
}
// Retire old concept IDs without discarding valid custom-service selections.
try {
  const storage = storageWorks ? localStorage : sessionStorage;
  const saved = storage.getItem(storageKey);
  if (saved && saved !== JSON.stringify(selection)) storage.setItem(storageKey, JSON.stringify(selection));
} catch { /* Keep the normalized in-memory list if storage cannot be updated. */ }

function setSelection(id, source = 'item_card') {
  if (busy) return;
  const item = catalog.find(item => item.id === id);
  if (!item) return;
  const existing = selection.find(value => value.id === id);
  if (existing) {
    selection = selection.filter(value => value.id !== id);
    announce(`${item.name} removed from your list.`);
  } else {
    selection = normalizeSelection([...selection.filter(value => value.id !== id), { id }]);
    announce(`${item.name} ${existing ? 'updated' : 'added to your list'}.`);
  }
  saveSelection();
  const chosen = selection.find(value => value.id === id);
  if (!chosen) track('remove_from_cart', itemParams(existing, source));
  else track('add_to_cart', itemParams(chosen, source));
}

function setButtonState(button, item, chosen) {
  button.setAttribute('aria-pressed', String(chosen));
  button.setAttribute('aria-label', `${chosen ? 'Remove' : 'Add'} ${item.name} ${chosen ? 'from' : 'to'} your inquiry list`);
  if (button.classList.contains('add-button')) {
    // Keep one SVG so CSS can animate the same plus into a removal cross.
    if (!button.querySelector('svg')) button.innerHTML = plus;
  }
  else button.textContent = chosen ? 'Remove from my list' : 'Add to my inquiry';
  if (button === tooltipTarget) showInquiryTooltip(button);
}

function renderSelection() {
  const notificationChoices = [...lampNotificationIds].reverse().map(id => lampVariants.find(v => v.id === id)).filter(Boolean);
  const totalCount = selection.length + notificationChoices.length;
  $$('[data-list-count]').forEach(element => {
    element.textContent = totalCount;
    element.closest('.list-link')?.setAttribute('aria-label', `Review your inquiry list, ${totalCount} selected ${totalCount === 1 ? 'item' : 'items'}`);
  });
  $$('[data-add]').forEach(button => {
    const item = catalog.find(item => item.id === button.dataset.add);
    if (!item) return;
    const chosen = selection.some(value => value.id === item.id);
    setButtonState(button, item, chosen);
  });
  $$('[data-selection-for]').forEach(element => {
    element.hidden = !selection.some(value => value.id === element.dataset.selectionFor);
  });
  const list = $('#selectionItems');
  if (list) {
    list.replaceChildren();
    for (const selected of selection) {
      const item = catalog.find(item => item.id === selected.id);
      const row = document.createElement('li');
      row.className = 'selection-item';
      if (item.image) {
        const image = document.createElement('img');
        image.src = item.image; image.alt = ''; row.append(image);
      }
      const body = document.createElement('div'); body.className = 'selection-item-body';
      const name = document.createElement('strong'); name.textContent = item.name;
      const description = document.createElement('p');
      description.textContent = item.kind === 'service' ? item.scope : 'Coming soon · interest in the lamp launch';
      body.append(name, description);
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'remove-button'; remove.innerHTML = cross;
      remove.setAttribute('aria-label', `Remove ${item.name}`); remove.disabled = busy;
      remove.addEventListener('click', () => {
        const index = selection.findIndex(value => value.id === selected.id);
        selection = selection.filter(value => value.id !== selected.id);
        saveSelection();
        track('remove_from_cart', itemParams(selected, 'contact_list'));
        // Keep keyboard focus in the list after its DOM is rebuilt.
        const next = list.querySelectorAll('button');
        (next[Math.min(index, next.length - 1)] || $('#browseServices')).focus();
      });
      row.append(body, remove); list.append(row);
    }
    for (const variant of notificationChoices) {
      const row = document.createElement('li');
      row.className = 'selection-item';
      row.dataset.notificationVariant = variant.id;
      const image = document.createElement('img');
      image.src = `${variant.images[0]}?v=numbered-display-7`; image.alt = '';
      const body = document.createElement('div'); body.className = 'selection-item-body';
      const name = document.createElement('strong'); name.textContent = 'Lamp 01';
      const description = document.createElement('p'); description.textContent = variant.label;
      const intent = document.createElement('small'); intent.textContent = 'Launch notification';
      const manage = document.createElement('a'); manage.href = '/#notify'; manage.textContent = 'Manage notifications →';
      manage.className = 'selection-notification-link';
      body.append(name, description, intent, manage);
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'remove-button'; remove.innerHTML = cross;
      remove.setAttribute('aria-label', `Remove Lamp 01 — ${variant.label}`); remove.disabled = busy;
      remove.addEventListener('click', () => {
        const index = [...list.querySelectorAll('button')].indexOf(remove);
        saveLampNotifications((loadLampNotifications() || []).filter(id => id !== variant.id));
        announce('Lamp combination removed from your list.');
        const next = list.querySelectorAll('button');
        (next[Math.min(index, next.length - 1)] || $('#browseServices')).focus();
      });
      row.append(image, body, remove); list.append(row);
    }
    $('#emptySelection').hidden = totalCount > 0;
    $('#selectionTail').hidden = totalCount === 0;
    const clearButton = $('#clearSelection');
    if (clearButton) {
      clearButton.hidden = totalCount === 0;
      clearButton.disabled = busy;
    }
    $('#storageWarning').hidden = storageWorks;
    updateEmailPreview();
  }
}

function updateEmailPreview() {
  const preview = $('#emailPreview');
  if (!preview) return;
  const name = $('#inquiryName').value.trim() || '[Your name]';
  const email = $('#inquiryEmail').value.trim() || '[Your email]';
  const message = $('#inquiryMessage').value.trim() || '[Your message]';
  const selectedDetails = [selectionLines(selection), lampNotificationLines(lampNotificationIds)].filter(Boolean).join('\n\n') || 'General inquiry: no items selected.';
  preview.textContent = `From: ${name} <${email}>\n\n${message}\n\n--- Selected items · appended automatically ---\n${selectedDetails}\n\nThis is a request for information or a quote, not a purchase.`;
}

$$('[data-add]').forEach(button => button.addEventListener('click', () => setSelection(button.dataset.add, button.dataset.inquirySource || (button.closest('.package-grid') ? 'package_card' : 'item_card'))));
// A contact CTA keeps an existing choice selected instead of toggling it off.
$$('[data-inquire]').forEach(link => link.addEventListener('click', () => {
  const id = link.dataset.inquire;
  if (!selection.some(value => value.id === id)) setSelection(id, link.dataset.inquirySource || 'laboratory_cta');
}));
$('#clearSelection')?.addEventListener('click', () => {
  if (busy || (selection.length === 0 && lampNotificationIds.length === 0)) return;
  const removed = selection;
  selection = [];
  saveLampNotifications([]);
  saveSelection();
  track('remove_from_cart', { items:removed, item_count:0, link_location:'contact_list', method:'clear_all' });
  track('inquiry_list_clear', { ...selectionMetrics(removed), link_location:'contact_list' });
  announce('Your inquiry list has been cleared.');
  $('#browseServices').focus();
});

// One shared tooltip follows each inquiry-list icon, on hover or keyboard focus.
const inquiryTooltip = document.createElement('div');
inquiryTooltip.id = 'inquiryActionTooltip';
inquiryTooltip.className = 'inquiry-tooltip';
inquiryTooltip.setAttribute('role', 'tooltip');
inquiryTooltip.hidden = true;
document.body.append(inquiryTooltip);
let tooltipTarget = null;
let tooltipHideTimer;

function hideInquiryTooltip() {
  clearTimeout(tooltipHideTimer);
  tooltipTarget?.removeAttribute('aria-describedby');
  tooltipTarget = null;
  inquiryTooltip.hidden = true;
}

function showInquiryTooltip(button) {
  clearTimeout(tooltipHideTimer);
  if (tooltipTarget !== button) hideInquiryTooltip();
  tooltipTarget = button;
  inquiryTooltip.textContent = button.getAttribute('aria-label');
  inquiryTooltip.hidden = false;
  button.setAttribute('aria-describedby', inquiryTooltip.id);
  const anchor = button.getBoundingClientRect();
  if (anchor.bottom < 0 || anchor.top > innerHeight) { inquiryTooltip.hidden = true; return; }
  const box = inquiryTooltip.getBoundingClientRect();
  const left = Math.max(12, Math.min(anchor.right - box.width, innerWidth - box.width - 12));
  const top = anchor.top >= box.height + 22 ? anchor.top - box.height - 10 : anchor.bottom + 10;
  inquiryTooltip.style.left = `${left}px`;
  inquiryTooltip.style.top = `${top}px`;
}

function queueTooltipHide() {
  if (tooltipTarget?.matches(':focus-visible')) return;
  clearTimeout(tooltipHideTimer);
  tooltipHideTimer = setTimeout(hideInquiryTooltip, 120);
}

$$('.add-button').forEach(button => {
  button.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch') showInquiryTooltip(button);
  });
  button.addEventListener('pointerleave', queueTooltipHide);
  button.addEventListener('focus', () => {
    if (button.matches(':focus-visible')) showInquiryTooltip(button);
  });
  button.addEventListener('blur', hideInquiryTooltip);
});
inquiryTooltip.addEventListener('pointerenter', () => clearTimeout(tooltipHideTimer));
inquiryTooltip.addEventListener('pointerleave', queueTooltipHide);
document.addEventListener('keydown', event => { if (event.key === 'Escape') hideInquiryTooltip(); });
function repositionInquiryTooltip() {
  if (tooltipTarget) showInquiryTooltip(tooltipTarget);
}
window.addEventListener('scroll', repositionInquiryTooltip, { passive:true });
window.addEventListener('resize', repositionInquiryTooltip);

window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  try { selection = normalizeSelection(JSON.parse(event.newValue || '[]')); } catch { selection = []; }
  renderSelection();
});

// Back/forward cache restores can otherwise show a list from before a contact-page edit.
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  try {
    const saved = storageWorks ? localStorage.getItem(storageKey) : sessionStorage.getItem(storageKey);
    selection = normalizeSelection(JSON.parse(saved || '[]'));
  } catch { /* Keep the in-memory list if storage is unavailable. */ }
  renderSelection();
});

// Lightweight theme and mobile navigation, with readable content even without JS.
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const savedTheme = (() => { try { return localStorage.getItem('theme'); } catch { return null; } })();
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('meta[name="theme-color"]').content = theme === 'dark' ? '#141613' : '#faf8f3';
  $('#themeToggle')?.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`);
}
setTheme(savedTheme || (darkQuery.matches ? 'dark' : 'light'));
$('#themeToggle')?.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(theme);
  try { localStorage.setItem('theme', theme); } catch { /* Theme still works for this page. */ }
});
darkQuery.addEventListener('change', () => {
  let stored; try { stored = localStorage.getItem('theme'); } catch { /* Use system. */ }
  if (!stored) setTheme(darkQuery.matches ? 'dark' : 'light');
});
function closeMenu() { $('#navLinks')?.classList.remove('open'); $('#navToggle')?.setAttribute('aria-expanded', 'false'); }
$('#navToggle')?.addEventListener('click', () => {
  const open = $('#navLinks').classList.toggle('open');
  $('#navToggle').setAttribute('aria-expanded', String(open));
});
$$('#navLinks a').forEach(link => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });

const form = $('#inquiryForm');
if (form) {
  const analytics = createInquiryTracker(track);
  let attemptRecorded = false;
  $('#submitInquiry').addEventListener('click', () => {
    if (busy || completed || !sendingReady) return;
    analytics.attempt(selection);
    attemptRecorded = true;
  });
  form.addEventListener('invalid', event => analytics.invalid(event.target.id), true);
  function trackFormProgress(event) {
    if (!['inquiryName', 'inquiryEmail', 'inquiryMessage', 'inquiryConsent'].includes(event.target.id)) return;
    analytics.start(selection);
    const fields = ['inquiryName', 'inquiryEmail', 'inquiryMessage'].map(id => $(`#${id}`));
    if (fields.every(field => field.validity.valid && field.value.trim()) && $('#inquiryConsent').checked) analytics.completeFields(selection);
  }
  form.addEventListener('input', trackFormProgress);
  form.addEventListener('change', trackFormProgress);
  window.addEventListener('pagehide', () => analytics.abandon(selection));
  const send = createInquirySender(inquiryEndpoint);
  let completed = false;
  let turnstileWidgetId = null;
  const endpointReady = (() => {
    if (!inquiryEndpoint) return false;
    try {
      const url = new URL(inquiryEndpoint);
      const localHosts = ['localhost', '127.0.0.1', '[::1]'];
      return url.protocol === 'https:' || (url.protocol === 'http:' && localHosts.includes(location.hostname) && localHosts.includes(url.hostname));
    } catch { return false; }
  })();
  const sendingReady = endpointReady && Boolean(turnstileSiteKey);
  $('#submitInquiry').disabled = !sendingReady;
  $('#setupNote').hidden = sendingReady;
  if (turnstileSiteKey) {
    loadTurnstile().then(api => {
      turnstileWidgetId = api.render('#turnstile', {
        sitekey: turnstileSiteKey,
        action: 'contact',
        size: $('#turnstile').clientWidth < 300 ? 'compact' : 'normal',
        theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
      });
    }).catch(() => { $('#submitInquiry').disabled = true; $('#setupNote').hidden = false; analytics.failed('verification_load'); });
  }
  $$('[data-preview-field]').forEach(field => field.addEventListener('input', () => {
    field.setCustomValidity('');
    updateEmailPreview();
  }));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || completed || !sendingReady) return;
    if (!attemptRecorded) analytics.attempt(selection);
    attemptRecorded = false;
    for (const id of ['inquiryName', 'inquiryMessage']) {
      const input = $(`#${id}`);
      input.setCustomValidity(input.value.trim() ? '' : 'Please enter a value.');
    }
    if (!form.reportValidity()) return;
    const turnstileToken = turnstileWidgetId === null ? '' : window.turnstile?.getResponse(turnstileWidgetId);
    if (!turnstileToken) {
      analytics.blocked('verification_required');
      $('#formStatus').dataset.kind = 'error';
      $('#formStatus').textContent = 'Please complete the verification before sending.';
      return;
    }
    const selectedAtSend = selection.map(value => ({ ...value }));
    const notificationsAtSend = [...lampNotificationIds];
    const payload = {
      name: $('#inquiryName').value.trim(), email: $('#inquiryEmail').value.trim(),
      message: $('#inquiryMessage').value.trim(), selection: selectedAtSend, notificationVariants:notificationsAtSend,
      consent: $('#inquiryConsent').checked, website: $('#inquiryWebsite').value
    };
    busy = true;
    const status = $('#formStatus');
    status.textContent = 'Sending your inquiry…'; status.dataset.kind = '';
    $('#submitInquiry').disabled = true;
    $('#submitInquiry').textContent = 'Sending…';
    form.querySelector('fieldset').disabled = true;
    renderSelection();
    analytics.sending(selectedAtSend);
    try {
      const { response, result } = await send(payload, turnstileToken);
      completed = true;
      analytics.confirmed(selectedAtSend, response, result);
      // Remove only the exact submitted choices; retain later changes made in another tab.
      selection = selection.filter(value => !selectedAtSend.some(sent => sent.id === value.id && sent.license === value.license));
      saveLampNotifications((loadLampNotifications() || []).filter(id => !notificationsAtSend.includes(id)));
      busy = false; saveSelection();
      form.hidden = true;
      $('#successPanel').hidden = false;
      $('#successTitle').focus();
    } catch (error) {
      analytics.failed(error.failureType || 'network', error.status || 0, error);
      status.dataset.kind = 'error';
      status.textContent = error.name === 'TimeoutError'
        ? 'Sending took too long. Your list and message are still here. Retry to check this same inquiry.'
        : `${error.message || 'We could not confirm sending.'} Your list and message are still here. Please retry, or contact info@nioquant.com.`;
      if (turnstileWidgetId !== null) window.turnstile?.reset(turnstileWidgetId);
      busy = false;
      form.querySelector('fieldset').disabled = false;
      $('#submitInquiry').disabled = false;
      $('#submitInquiry').textContent = 'Send inquiry';
      renderSelection();
    }
  });
}

onLampNotificationsChange(ids => {
  lampNotificationIds = ids;
  renderSelection();
});

renderSelection();

// Existing Garmin stats, kept on the software overview.
if (!document.body.classList.contains('app-detail') && $('#stats_racketscore')) {
  const apps = { racketscore:'3e320d95-a886-4f6a-96dc-dc9dd225bae3', coachpulse:'e8e7a400-f711-495c-b9a5-eaed8cc5f349', tictactoe:'1166f5c7-6b4e-46c9-b00c-e67081076a7e', connect4:'726d6a2b-6781-4b48-96a1-54011a8f4de1', dotsandboxes:'70d5c00b-9ce7-4a2f-a9f0-27a39d0196c1', raindrop:'9437bbd2-e218-4e8a-bc53-a1d3a5bad911', '3dtime':'e79296f1-a375-4742-8358-8cbb8be84996', gradient:'831da381-871f-48cd-892d-9e467eb434cb', bubbledive:'da38ce90-cf33-4e31-b7e0-57026405850d', simple3dtime:'be324f2c-7dbc-46e3-9e75-dab936a54b4b' };
  fetch('https://garmin-stats.cudina-fran.workers.dev/developer').then(response => response.ok ? response.json() : {}).then(stats => {
    for (const [key, id] of Object.entries(apps)) {
      const element = $(`#stats_${key}`), data = stats[id];
      if (!element || !data) continue;
      const count = Number(data.downloadCount), rating = Number(data.averageRating);
      if (!Number.isFinite(count) || !Number.isFinite(rating)) continue;
      element.textContent = `${count.toLocaleString()}+ downloads · ${rating.toFixed(1)} / 5`;
      element.classList.add('app-stat');
    }
  }).catch(() => { /* Stats are optional; every app link stays available. */ });
}
