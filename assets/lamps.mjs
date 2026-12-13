import { lampNotificationStorageKey, loadLampNotifications, saveLampNotifications, onLampNotificationsChange } from './lamp-notification-store.mjs?v=20261208-list-sync-85';
import { lampVariants } from './lamp-variants.mjs?v=20261213-purple-overview-2';
import { createInquirySender, loadTurnstile } from './mail-client.mjs?v=20261209-mail-diagnostics';
import { createInquiryTracker } from './inquiry-analytics.mjs?v=20261209-mail-diagnostics';
import { inquiryEndpoint, turnstileSiteKey } from './site-config.mjs';

const $ = selector => document.querySelector(selector);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const heroSection = document.querySelector('.lamp-hero');
if (heroSection) {
  const header = document.querySelector('[data-site-header]');
  const fitHero = () => {
    // Browser toolbars affect the visual viewport; pinch zoom should not resize content.
    const viewport = window.visualViewport;
    const height = viewport && viewport.scale === 1 ? viewport.height : window.innerHeight;
    heroSection.style.setProperty('--hero-viewport', `${height}px`);
    heroSection.style.setProperty('--hero-header', `${header?.getBoundingClientRect().height || 0}px`);
  };
  fitHero();
  window.addEventListener('resize', fitHero, { passive:true });
  window.visualViewport?.addEventListener('resize', fitHero, { passive:true });
  if ('ResizeObserver' in window && header) new ResizeObserver(fitHero).observe(header);
}
const heroPhoto = document.querySelector('.hero-image img');
if (heroPhoto) {
  const frame = heroPhoto.closest('.hero-image');
  const nextPhoto = heroPhoto.cloneNode();
  nextPhoto.className = 'hero-photo-next';
  nextPhoto.alt = '';
  nextPhoto.setAttribute('aria-hidden', 'true');
  nextPhoto.removeAttribute('fetchpriority');
  nextPhoto.src = heroPhoto.currentSrc || heroPhoto.src;
  frame.append(nextPhoto);
  const positionHero = () => {
    if (!heroPhoto.naturalWidth || !heroPhoto.naturalHeight) return;
    const renderedHeight = Math.max(frame.clientHeight, frame.clientWidth * heroPhoto.naturalHeight / heroPhoto.naturalWidth);
    // Apply the source offset once, keeping the original photograph intact.
    const offset = Math.min(renderedHeight * 0.25, Math.max(0, renderedHeight - frame.clientHeight));
    heroPhoto.style.objectPosition = `50% ${-offset}px`;
    nextPhoto.style.objectPosition = heroPhoto.style.objectPosition;
  };
  const startHero = async () => {
    const source = heroPhoto.currentSrc || heroPhoto.src;
    nextPhoto.src = source;
    try { await Promise.all([heroPhoto.decode(), nextPhoto.decode()]); }
    catch { return; }
    if ((heroPhoto.currentSrc || heroPhoto.src) !== source) return;
    positionHero();
    if (heroPhoto.naturalWidth) frame.classList.add('is-ready');
  };
  if ('ResizeObserver' in window) new ResizeObserver(positionHero).observe(frame);
  else window.addEventListener('resize', positionHero);
  heroPhoto.addEventListener('load', startHero);
  if (heroPhoto.complete) startHero();
}
// Some browsers/proxies cannot decode a selected modern source. Keep JPEG usable.
document.querySelectorAll('picture img').forEach(image => {
  const fallback = () => {
    if (!image.getAttribute('src') || image.hasAttribute('data-src')) return;
    image.closest('picture')?.querySelectorAll('source').forEach(source => source.remove());
    image.src = image.getAttribute('src');
  };
  image.addEventListener('error', fallback, { once:true });
  if (image.getAttribute('src') && !image.hasAttribute('data-src') && image.complete && !image.naturalWidth) fallback();
});
function track(name, params = {}) {
  try {
    if (window.nioquantAnalytics) window.nioquantAnalytics.track(name, params);
    else {
      const queue = window.nioquantAnalyticsQueue ||= [];
      if (queue.length < 100) queue.push([name, params]);
    }
  } catch { /* Optional reporting must not interrupt an interaction. */ }
}

// Every comparison layer keeps its full dimensions; only the reveal edge moves.
const comparison = $('#lightComparison');
const range = $('#lightRange');
if (comparison && range) {
  const off = comparison.querySelector('.light-label-off');
  const on = comparison.querySelector('.light-label-on');
  let pointer;
  const paint = () => {
    const position = Number(range.value);
    comparison.style.setProperty('--position', `${position}%`);
    range.setAttribute('aria-valuetext', `${position}% light off, ${100 - position}% light on`);
    off.setAttribute('aria-pressed', String(position === 100));
    on.setAttribute('aria-pressed', String(position === 0));
  };
  const paintPointer = event => {
    const box = comparison.getBoundingClientRect();
    range.value = String(Math.round(Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * 100));
    paint();
  };
  const reportLight = (method) => {
    const position = Number(range.value);
    track('light_compare', { section_id:'atmosphere', content_id:'lightComparison', position, method, state:position === 0 ? 'on' : position === 100 ? 'off' : 'mixed' });
  };
  let pointerMethod = 'mouse_drag';
  const chooseLight = position => {
    range.value = String(position);
    paint();
    reportLight('label');
  };
  off.addEventListener('click', () => chooseLight(100));
  on.addEventListener('click', () => chooseLight(0));
  range.addEventListener('input', paint);
  range.addEventListener('change', () => { if (pointer === undefined) reportLight('keyboard'); });
  range.addEventListener('pointerdown', event => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    range.focus({ preventScroll:true });
    pointerMethod = event.pointerType === 'touch' ? 'touch_drag' : event.pointerType === 'pen' ? 'pen_drag' : 'mouse_drag';
    pointer = event.pointerId;
    range.setPointerCapture(pointer);
    paintPointer(event);
  });
  range.addEventListener('pointermove', event => { if (pointer === event.pointerId) paintPointer(event); });
  const release = event => {
    if (pointer !== event.pointerId) return;
    pointer = undefined;
    reportLight(pointerMethod);
  };
  range.addEventListener('pointerup', release);
  range.addEventListener('pointercancel', () => { pointer = undefined; });
  range.addEventListener('lostpointercapture', () => { pointer = undefined; });
  paint();
}

let currentVariant = lampVariants[0];
const colourNames = { matcha:'Matcha Green', morandigreen:'Morandi Green', morandipurple:'Morandi Purple', bluetransparent:'Blue Transparent', olive:'Olive Green', brown:'Brown', white:'White', beige:'Beige', yellow:'Yellow' };
const variantSelect = $('#launchVariant');
const photoTemplate = $('#lampGallery .lamp-photo')?.cloneNode(true);
const colourValues = { matcha:'#9da879', morandigreen:'#315b59', morandipurple:'#865c70', bluetransparent:'#397ab8', olive:'#555c38', brown:'#695044', white:'#f4f1e9', beige:'#d9c5a1', yellow:'#f1cf4d' };
const notificationStorageKey = lampNotificationStorageKey;
let notificationIds = new Set();
let notificationListEdited = false;
let notificationRequestBusy = false;
try {
  const saved = loadLampNotifications();
  if (Array.isArray(saved)) {
    notificationIds = new Set(saved.filter(id => lampVariants.some(v => v.id === id)));
    notificationListEdited = true;
  }
} catch { /* Notification selection also works without storage. */ }
function selectedNotificationVariants() {
  return notificationListEdited ? [...notificationIds].reverse().map(id => lampVariants.find(v => v.id === id)).filter(Boolean) : [currentVariant];
}
function saveNotificationList() {
  saveLampNotifications([...notificationIds]);
}
// Decorative colour tokens use viewport coordinates and never affect layout.
function notificationFlightOrigin(source) {
  if (motion.matches || !document.body) return null;
  const bar = $('#notificationListBar');
  const barRect = !bar.hidden && !bar.classList.contains('is-at-form') ? bar.getBoundingClientRect() : null;
  const row = source?.closest('.variant-row');
  const picker = source?.closest('.lamp-colours, .launch-colour-controls');
  const dots = row ? [...row.querySelectorAll('.variant-colour-dot')] : ['base','shade'].map(part => picker?.querySelector(`[data-colour-part="${part}"][aria-pressed="true"]>span`));
  const sourceRect = source?.getBoundingClientRect();
  const fallback = sourceRect ? { x:sourceRect.x+sourceRect.width/2, y:sourceRect.y+sourceRect.height/2 } : null;
  const points = [0,1].map(i => {
    const rect = dots[i]?.getBoundingClientRect();
    return rect ? { x:rect.x+rect.width/2, y:rect.y+rect.height/2 } : fallback;
  });
  const summaryRect = $('#notificationSummary')?.getBoundingClientRect();
  return { barRect, points, exitRect:barRect || summaryRect };
}
function animateNotificationExit(origin) {
  if (!origin?.barRect) return;
  const ghost = $('#notificationListBar').cloneNode(true);
  ghost.removeAttribute('id');
  ghost.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  ghost.classList.add('notification-list-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  const r = origin.barRect;
  Object.assign(ghost.style, { left:`${r.x}px`, top:`${r.y}px`, bottom:'auto', width:`${r.width}px`, height:`${r.height}px`, maxWidth:'none', transform:'none', margin:'0', pointerEvents:'none' });
  document.body.append(ghost);
  const animation = ghost.animate([{ opacity:1, transform:'translateY(0) scale(1)' }, { opacity:0, transform:'translateY(14px) scale(.96)' }], { duration:300, easing:'ease-out', fill:'forwards' });
  animation.finished.then(() => ghost.remove(), () => ghost.remove());
}
function animateNotificationColours(variant, added, origin, index = 0) {
  if (!origin || motion.matches) return;
  const bar = $('#notificationListBar');
  const barVisible = !bar.hidden && !bar.classList.contains('is-at-form');
  const target = barVisible ? $('#notificationListCount') : $('#notificationSummary');
  const targetRect = target.getBoundingClientRect();
  const incoming = { x:targetRect.x+targetRect.width/2, y:targetRect.y+Math.min(targetRect.height/2,32) };
  const exit = origin.exitRect;
  if (!added && (!exit || !exit.width)) return;
  ['base','shade'].forEach((part, i) => {
    const from = added ? origin.points[i] : { x:exit.x+exit.width/2+(i ? 12 : -12), y:exit.y+exit.height/2 };
    if (!from) return;
    const to = added ? { x:incoming.x+(i ? 5 : -5), y:incoming.y } : { x:from.x+(i ? 70 : -70)+(index-1)*24, y:from.y-110-index*12 };
    const token = document.createElement('span');
    token.className = 'notification-colour-flight';
    token.setAttribute('aria-hidden', 'true');
    token.style.background = colourValues[variant[part]];
    document.body.append(token);
    const dx = to.x-from.x, dy = to.y-from.y;
    const transform = (x,y,scale) => `translate3d(${x-24}px,${y-24}px,0) scale(${scale})`;
    const animation = token.animate([
      { offset:0, transform:transform(from.x,from.y,1), opacity:1 },
      { offset:.42, transform:transform(from.x+dx*.42+(i ? 14 : -14),from.y+dy*.42-45,1.08), opacity:1 },
      { offset:.85, transform:transform(from.x+dx*.85,from.y+dy*.85,.72), opacity:.95 },
      { offset:1, transform:transform(to.x,to.y,.3), opacity:0 }
    ], { duration:added ? 620 : 440, delay:i*55+index*25, easing:'cubic-bezier(.25,.65,.3,1)', fill:'both' });
    animation.finished.then(() => token.remove(), () => token.remove());
  });
  if (added && barVisible) {
    $('#notificationListCount').animate([{ transform:'scale(1)' }, { transform:'scale(1.3)' }, { transform:'scale(1)' }], { delay:530, duration:260, easing:'ease-out' });
  }
}
function lampPlacement(source) {
  if (source?.closest?.('.variant-row')) return 'colour_overview';
  if (source?.closest?.('#notificationSummary')) return 'launch_summary';
  if (source?.closest?.('#notify')) return 'launch_builder';
  return 'gallery_builder';
}
function lampMetrics(variant) {
  return { variant_id:variant.id, base_colour:variant.base, shade_colour:variant.shade };
}
function toggleNotification(variant, source) {
  if (notificationRequestBusy) return;
  const origin = notificationFlightOrigin(source);
  const added = !notificationIds.has(variant.id);
  notificationListEdited = true;
  if (added) notificationIds.add(variant.id);
  else notificationIds.delete(variant.id);
  if (!added && !notificationIds.size) animateNotificationExit(origin);
  saveNotificationList();
  updateNotificationList();
  animateNotificationColours(variant, added, origin);
  track('lamp_notification_toggle', { ...lampMetrics(variant), state:added ? 'added' : 'removed', link_location:lampPlacement(source), item_count:notificationIds.size });
}
function updateNotificationList() {
  const selected = selectedNotificationVariants();
  document.querySelectorAll('[data-notify-variant]').forEach(button => {
    const added = notificationIds.has(button.dataset.notifyVariant);
    button.disabled = notificationRequestBusy;
    button.setAttribute('aria-pressed', String(added));
    button.innerHTML = added ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>' : '+ Notify me';
    button.setAttribute('aria-label', `${added ? 'Remove' : 'Add'} ${lampVariants.find(v => v.id === button.dataset.notifyVariant).label} ${added ? 'from' : 'to'} notification list`);
  });
  const formClear = $('#clearLaunchCombinations');
  if (formClear) { formClear.hidden = notificationIds.size === 0; formClear.disabled = notificationRequestBusy; }
  const summary = $('#notificationSummary');
  if (summary) {
    summary.style.gridTemplateRows = `repeat(${Math.max(1, Math.ceil(selected.length / 2))}, auto)`;
    summary.replaceChildren(...selected.map(variant => {
      const item = document.createElement('div');
      item.className = 'notification-summary-item';
      const photo = document.createElement('img');
      photo.src = `${variant.images[0]}?v=numbered-display-7`;
      photo.alt = ''; photo.width = 42; photo.height = 52;
      const label = document.createElement('span');
      label.textContent = variant.label;
      const remove = document.createElement('button');
      remove.type = 'button'; remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
      remove.setAttribute('aria-label', `Remove ${variant.label} from notification list`);
      remove.addEventListener('click', () => {
        if (!notificationListEdited) notificationIds = new Set(selected.map(v => v.id));
        toggleNotification(variant, remove);
      });
      item.append(photo, label, remove);
      return item;
    }));
  }
  $('#launchCombination').textContent = selected.length ? `${selected.length} combination${selected.length === 1 ? '' : 's'} selected` : 'No combinations selected';
  document.querySelectorAll('[data-add-current]').forEach(add => {
    const added = notificationIds.has(currentVariant.id);
    add.disabled = notificationRequestBusy;
    add.setAttribute('aria-pressed', String(added));
    add.setAttribute('aria-label', `${added ? 'Remove' : 'Add'} ${currentVariant.label} ${added ? 'from' : 'to'} notification list`);
    add.innerHTML = added ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>' : '+ Notify me';
  });
  document.querySelectorAll('[data-combination-feedback]').forEach(feedback => {
    feedback.innerHTML = notificationIds.has(currentVariant.id) ? 'You can add more colours<br>or continue below.' : '';
  });
  const bar = $('#notificationListBar');
  if (bar) bar.hidden = notificationIds.size === 0;
  $('#notificationListCount').textContent = String(notificationIds.size);
  const clear = $('#clearNotificationList');
  if (clear) clear.disabled = notificationRequestBusy;
  $('#notificationSelectionStatus').innerHTML = `${selected.length ? 'Add more combinations above or choose rows in ' : 'Add a combination above or choose rows in '}<a href="#allLampColours" data-open-all-colours>Check All Color Options</a>.`;
}
document.querySelectorAll('[data-add-current]').forEach(button => button.addEventListener('click', event => {
  toggleNotification(currentVariant, event.currentTarget);
}));

function clearNotificationList(event) {
  if (notificationRequestBusy) return;
  const origin = notificationFlightOrigin(event?.currentTarget);
  const removed = lampVariants.filter(v => notificationIds.has(v.id));
  animateNotificationExit(origin);
  if (removed.length) track('lamp_notification_clear', { link_location:event?.currentTarget?.id === 'clearLaunchCombinations' ? 'launch_form' : 'notification_bar', item_count:removed.length });
  notificationIds.clear();
  notificationListEdited = true;
  saveNotificationList();
  updateNotificationList();
  removed.forEach((variant, i) => animateNotificationColours(variant, false, origin, i));
  $('.gallery-combination-action [data-add-current]')?.focus({ preventScroll:true });
}
$('#clearNotificationList')?.addEventListener('click', clearNotificationList);
$('#clearLaunchCombinations')?.addEventListener('click', event => {
  if (!notificationListEdited) notificationIds = new Set(selectedNotificationVariants().map(v => v.id));
  clearNotificationList(event);
  $('#addCurrentCombination')?.focus({ preventScroll:true });
});

function updateSwatches() {
  document.querySelectorAll('[data-colour-picker]').forEach(picker => {
    for (const part of ['base','shade']) {
      picker.querySelector(`[data-colour-name="${part}"]`).textContent = colourNames[currentVariant[part]];
      picker.querySelectorAll(`[data-colour-part="${part}"]`).forEach(button => {
        const other = part === 'base' ? 'shade' : 'base';
        const compatible = lampVariants.some(v => v[part] === button.dataset.colour && v[other] === currentVariant[other]);
        button.hidden = false;
        button.setAttribute('aria-pressed', String(currentVariant[part] === button.dataset.colour));
        button.dataset.compatible = String(compatible);
        button.title = `${colourNames[button.dataset.colour]}${compatible ? '' : ` — also changes the ${other} colour`}`;
        button.setAttribute('aria-description', compatible ? `Available with ${colourNames[currentVariant[other]]}` : `Requires a different ${other} colour. Selecting this will update both colours.`);
      });
    }
  });
}
function pickColour(part, colour, source) {
  const other = part === 'base' ? 'shade' : 'base';
  const variant = lampVariants.find(v => v[part] === colour && v[other] === currentVariant[other]) || lampVariants.find(v => v[part] === colour);
  if (variant) {
    track('lamp_colour_select', { ...lampMetrics(variant), colour_part:part, selected_colour:colour, previous_variant_id:currentVariant.id, state:variant.id === currentVariant.id ? 'unchanged' : 'changed', link_location:lampPlacement(source), method:variant[other] === currentVariant[other] ? 'single_colour' : 'paired_colour' });
    chooseVariant(variant);
  }
}
let galleryRequest = 0;
let displayedVariant = lampVariants[0];
async function chooseVariant(variant) {
  const request = ++galleryRequest;
  currentVariant = variant;
  variantSelect.value = variant.id;
  $('#lampCombination').textContent = variant.label;
  updateSwatches();
  updateNotificationList();
  const figures = variant.images.map((src, i) => {
    const figure = photoTemplate.cloneNode(true);
    const link = figure.querySelector('[data-photo]');
    link.dataset.photo = String(i);
    const img = link.querySelector('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    link.href = `${src}?v=numbered-display-7`;
    img.width = variant.dimensions[i].width; img.height = variant.dimensions[i].height;
    img.srcset = [600,1000,1600].map(w => `${src.replace('.jpg', `-${w}.webp`)}?v=numbered-display-7 ${w}w`).join(', ');
    img.sizes = '(max-width:600px) 90vw, 30vw';
    img.src = `${src}?v=numbered-display-7`;
    img.alt = `Lamp 01 — ${variant.label}, photograph ${i + 1}`;
    link.setAttribute('aria-label', `Enlarge ${img.alt}`);
    figure.querySelector('figcaption>span').textContent = `${String(i + 1).padStart(2, '0')} / ${i === 0 ? 'Full view' : 'Another perspective'}`;
    figure.querySelector('figcaption p').textContent = ['A warm first impression.', 'Soft curves. Quiet character.', 'Made of little details.'][i % 3];
    return figure;
  });
  const galleryNode = $('#lampGallery');
  galleryNode.setAttribute('aria-busy', 'true');
  const previous = [...galleryNode.querySelectorAll('.photo-open>picture:not(.gallery-photo-outgoing)')];
  galleryNode.replaceChildren(...figures);
  displayedVariant = variant;
  galleryNode.removeAttribute('aria-busy');
  if (!motion.matches) {
    figures.forEach((figure, i) => {
      if (!previous[i]) return;
      const overlay = previous[i].cloneNode(true);
      overlay.classList.add('gallery-photo-outgoing');
      overlay.setAttribute('aria-hidden', 'true');
      figure.querySelector('.photo-open').append(overlay);
      const image = figure.querySelector('picture:not(.gallery-photo-outgoing) img');
      let finished = false;
      const reveal = () => {
        if (finished) return;
        finished = true;
        const fade = overlay.animate([{ opacity:1 }, { opacity:0 }], { duration:420, easing:'ease-in-out', fill:'forwards' });
        fade.finished.then(() => overlay.remove(), () => overlay.remove());
      };
      image.addEventListener('load', reveal, { once:true });
      image.addEventListener('error', reveal, { once:true });
      if (image.complete) reveal();
    });
  }
}
if (photoTemplate && lampVariants.length) {
  document.querySelectorAll('[data-colour-options]').forEach(group => {
    const part = group.dataset.colourOptions;
    for (const colour of new Set(lampVariants.map(v => v[part]))) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'colour-swatch';
      button.dataset.colourPart = part;
      button.dataset.colour = colour;
      button.style.setProperty('--swatch', colourValues[colour]);
      button.setAttribute('aria-label', `${colourNames[colour]} ${part}`);
      button.innerHTML = '<span aria-hidden="true"></span>';

      button.addEventListener('click', () => pickColour(part, colour, button));
      group.append(button);
    }
  });
  document.querySelectorAll('[data-colour-picker]').forEach(picker => {
    const hint = document.createElement('p');
    hint.className = 'swatch-hint';
    hint.textContent = 'Crossed colours need a different base or shade.';
    picker.append(hint);
  });
  updateSwatches();
  updateNotificationList();
}

const seeAllButton = $('#seeAllColours');
const allColoursPanel = $('#allLampColours');
let allColoursRendered = false;
function renderAllColours() {
  const rows = lampVariants.map(variant => {
    const row = document.createElement('article');
    row.className = 'variant-row';
    row.dataset.variant = variant.id;
    const heading = document.createElement('div');
    heading.className = 'variant-row-heading';
    const colours = document.createElement('div');
    colours.className = 'variant-colour-labels';
    for (const part of ['base', 'shade']) {
      const label = document.createElement('div');
      label.className = 'variant-colour-label';
      const dot = document.createElement('span');
      dot.className = 'variant-colour-dot';
      dot.style.setProperty('--swatch', colourValues[variant[part]]);
      dot.setAttribute('aria-hidden', 'true');
      const text = document.createElement('div');
      const title = document.createElement('span');
      title.textContent = part === 'base' ? 'Base' : 'Shade';
      const name = document.createElement('strong');
      name.textContent = colourNames[variant[part]];
      text.append(title, name);
      label.append(dot, text);
      colours.append(label);
    }
    const notify = document.createElement('button');
    notify.type = 'button';
    notify.className = 'variant-notify';
    notify.dataset.notifyVariant = variant.id;
    notify.addEventListener('click', event => toggleNotification(variant, event.currentTarget));
    heading.append(colours, notify);
    const images = document.createElement('div');
    images.className = 'variant-photo-grid';
    variant.images.forEach((src, i) => {
      const figure = photoTemplate.cloneNode(true);
      figure.querySelector('figcaption').remove();
      const link = figure.querySelector('[data-photo]');
      link.dataset.photo = String(i);
      link.href = `${src}?v=numbered-display-7`;
      link.setAttribute('aria-label', `Enlarge Lamp 01: ${variant.label}, photograph ${i + 1}`);
      const img = link.querySelector('img');
      img.width = variant.dimensions[i].width;
      img.height = variant.dimensions[i].height;
      img.loading = 'lazy';
      img.srcset = [600,1000,1600].map(w => `${src.replace('.jpg', `-${w}.webp`)}?v=numbered-display-7 ${w}w`).join(', ');
      img.sizes = '(max-width:760px) 28vw, 30vw';
      img.src = `${src}?v=numbered-display-7`;
      img.alt = `Lamp 01 — ${variant.label}, photograph ${i + 1}`;
      images.append(figure);
    });
    row.append(heading, images);
    return row;
  });
  $('#allColourRows').replaceChildren(...rows);
  allColoursRendered = true;
  updateNotificationList();
}
function setAllColoursOpen(open, location = 'gallery_toolbar') {
  track('lamp_overview_toggle', { state:open ? 'open' : 'closed', link_location:location });
  if (open && !allColoursRendered) renderAllColours();
  allColoursPanel.hidden = !open;
  seeAllButton.setAttribute('aria-expanded', String(open));
  seeAllButton.hidden = open;
  seeAllButton.ownerDocument?.querySelectorAll('[data-overview-toggle]').forEach(button => {
    button.setAttribute('aria-expanded', String(open));
    button.hidden = open;
  });
  if (open && !motion.matches) allColoursPanel.animate([{ opacity:0 }, { opacity:1 }], { duration:250, easing:'ease-out' });
  if (open) requestAnimationFrame(() => {
    allColoursPanel.querySelector('.overview-collapse-row')?.scrollIntoView({ behavior:motion.matches ? 'instant' : 'smooth', block:'start' });
  });
}

seeAllButton?.addEventListener('click', () => setAllColoursOpen(true));
document.querySelectorAll('[data-overview-toggle]').forEach(button => {
  button.addEventListener('click', () => setAllColoursOpen(true, 'gallery_bottom'));
});
document.querySelectorAll('[data-collapse-colours]').forEach(button => {
  button.addEventListener('click', () => {
    setAllColoursOpen(false, 'overview_collapse');
    const target = document.querySelector('.gallery-toolbar .colour-picker');
    target?.scrollIntoView({ behavior:motion.matches ? 'instant' : 'smooth', block:'center' });
    target?.querySelector('[data-colour-part]')?.focus({ preventScroll:true });
  });
});
$('#notificationSelectionStatus')?.addEventListener('click', event => {
  const link = event.target.closest('[data-open-all-colours]');
  if (!link) return;
  event.preventDefault();
  setAllColoursOpen(true, 'launch_form');
});

const gallery = $('#lampGallery');
if (gallery) {
  let activePhotos = [];
  const photos = () => activePhotos;
  const dialog = $('#lampLightbox');
  let photoIndex = 0;
  let previousOverflow;
  function showPhoto(index) {
    photoIndex = (index + photos().length) % photos().length;
    const image = $('#lightboxImage');
    image.src = photos()[photoIndex].href;
    image.alt = photos()[photoIndex].querySelector('img').alt;
  }
  $('#details').addEventListener('click', event => {
    const photo = event.target.closest('[data-photo]');
    if (!photo) return;
    const row = photo.closest('.variant-row');
    const group = row?.querySelector('.variant-photo-grid') || gallery;
    activePhotos = [...group.querySelectorAll('[data-photo]')];
    activePhotos.forEach(photo => { const preload = document.createElement('img'); preload.src = photo.href; });
    const i = photos().indexOf(photo);
    if (!dialog?.showModal || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    showPhoto(i);
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    track('lamp_gallery', { section_id:'details', image_index:i + 1, method:'enlarge' });
  });
  $('#lightboxClose')?.addEventListener('click', () => dialog.close());
  dialog?.addEventListener('close', () => { document.body.style.overflow = previousOverflow || ''; });
  dialog?.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog?.querySelectorAll('[data-lightbox-step]').forEach(button => button.addEventListener('click', () => showPhoto(photoIndex + Number(button.dataset.lightboxStep))));
  const lightboxImage = $('#lightboxImage');
  let swipeStart;
  lightboxImage?.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    swipeStart = { x:event.clientX, y:event.clientY, id:event.pointerId };
    lightboxImage.setPointerCapture(event.pointerId);
  });
  lightboxImage?.addEventListener('pointerup', event => {
    if (!swipeStart || event.pointerId !== swipeStart.id) return;
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    swipeStart = undefined;
    if (Math.abs(dx) >= 35 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      showPhoto(photoIndex + (dx < 0 ? 1 : -1));
    }
  });
  lightboxImage?.addEventListener('pointercancel', () => { swipeStart = undefined; });
  lightboxImage?.addEventListener('lostpointercapture', () => { swipeStart = undefined; });
  dialog?.addEventListener('keydown', event => { if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); showPhoto(photoIndex + (event.key === 'ArrowRight' ? 1 : -1)); } });
}

onLampNotificationsChange(ids => {
  if (JSON.stringify([...notificationIds]) === JSON.stringify(ids)) return;
  notificationIds = new Set(ids);
  notificationListEdited = true;
  updateNotificationList();
});

const form = $('#launchForm');
if (form) {
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      $('#notificationListBar').classList.toggle('is-at-form', entries.some(entry => entry.isIntersecting));
    }).observe(form);
  }
  const email = $('#launchEmail');
  const message = $('#launchMessage');
  const consent = $('#launchConsent');
  const submit = $('#launchSubmit');
  const status = $('#launchStatus');
  const selected = [{ id:'lamp-01' }];
  let analytics = createInquiryTracker(track, { formId:'launch', location:'launch_form', method:'launch_notification' });
  const send = createInquirySender(inquiryEndpoint);
  let widget;
  let mounting = false;
  let busy = false;
  let completed = false;
  let attemptRecorded = false;
  const configured = (() => { try { return new URL(inquiryEndpoint).protocol === 'https:' && Boolean(turnstileSiteKey); } catch { return false; } })();
  $('#launchSetup').hidden = configured;
  async function mountVerification() {
    if (!configured || mounting || widget !== undefined) return;
    mounting = true;
    try {
      const api = await loadTurnstile();
      widget = api.render('#launchVerification', {
        sitekey:turnstileSiteKey, action:'contact', size:$('#launchVerification').clientWidth < 300 ? 'compact' : 'normal',
        theme:document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
        'error-callback':() => { status.dataset.kind = 'error'; status.textContent = 'Verification is unavailable. Please try again, or email info@nioquant.com.'; }
      });
      submit.disabled = false;
    } catch {
      $('#launchSetup').hidden = false;
      analytics.failed('verification_load');
    } finally { mounting = false; }
  }
  // Verification is deferred until the form approaches the viewport.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); mountVerification(); } }, { rootMargin:'500px' });
    observer.observe(form);
  } else mountVerification();
  form.addEventListener('focusin', mountVerification);
  form.addEventListener('invalid', event => analytics.invalid(event.target.id), true);
  submit.addEventListener('click', () => { if (!busy && !completed) { analytics.attempt(selected); attemptRecorded = true; } });
  const progress = () => { analytics.start(selected); if (email.validity.valid && email.value.trim() && message.validity.valid && consent.checked) analytics.completeFields(selected); };
  form.addEventListener('input', progress);
  form.addEventListener('change', progress);
  window.addEventListener('pagehide', () => analytics.abandon(selected));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || completed || !configured) return;
    if (!attemptRecorded) analytics.attempt(selected);
    attemptRecorded = false;
    if (!form.reportValidity()) return;
    const requestedVariants = selectedNotificationVariants();
    if (!requestedVariants.length) {
      status.dataset.kind = 'error';
      status.textContent = 'Add at least one colour combination to your notification list.';
      $('#addCurrentCombination').focus();
      return;
    }
    const token = widget === undefined ? '' : window.turnstile?.getResponse(widget);
    if (!token) {
      status.dataset.kind = 'error';
      status.textContent = 'Please complete the verification before subscribing.';
      analytics.blocked('verification_required');
      return;
    }
    busy = true;
    notificationRequestBusy = true;
    updateNotificationList();
    const fieldset = form.querySelector('fieldset');
    const originalButton = submit.innerHTML;
    const payload = { type:'launch-notification', variants:requestedVariants.map(v => v.id), email:email.value.trim(), message:message.value.trim(), selection:selected, consent:consent.checked, website:$('#launchWebsite').value };
    fieldset.disabled = true;
    form.setAttribute('aria-busy', 'true');
    submit.textContent = 'Sending…';
    status.dataset.kind = '';
    status.textContent = 'Sending your launch notification request…';
    analytics.sending(selected);
    try {
      const { response, result } = await send(payload, token);
      completed = true;
      analytics.confirmed(selected, response, result);
      form.hidden = true;
      $('#launchSuccess').hidden = false;
      $('#launchSuccess>p').textContent = `Thank you. We’ll email you when Lamp 01 is available in your chosen combinations: ${payload.variants.map(id => lampVariants.find(v => v.id === id).label).join('; ')}.`;
      $('#launchSuccessTitle').focus();
      notificationIds = new Set((loadLampNotifications() || []).filter(id => !payload.variants.includes(id)));
      notificationListEdited = true;
      saveNotificationList();
      updateNotificationList();
      // Keep the receipt visible briefly, then allow a follow-up message.
      window.setTimeout(() => {
        completed = false;
        attemptRecorded = false;
        analytics = createInquiryTracker(track, { formId:'launch', location:'launch_form', method:'launch_notification' });
        message.value = '';
        consent.checked = false;
        status.textContent = '';
        status.dataset.kind = '';
        fieldset.disabled = false;
        submit.innerHTML = originalButton;
        if (widget !== undefined) window.turnstile?.reset(widget);
        // Restore the submitted colours for a follow-up unless new choices were made.
        if (!(loadLampNotifications() || []).length) {
          notificationIds = new Set(payload.variants);
          notificationListEdited = true;
          saveNotificationList();
        }
        updateNotificationList();
        $('#launchSuccess').hidden = true;
        form.hidden = false;
        if (document.activeElement === $('#launchSuccessTitle')) message.focus({ preventScroll:true });
      }, 5000);
      // The separate custom inquiry list is unchanged.
    } catch (error) {
      analytics.failed(error.failureType || 'network', error.status || 0, error);
      status.dataset.kind = 'error';
      status.textContent = error.name === 'TimeoutError' ? 'Sending took too long. Your details are still here. Please retry.' : `${error.message || 'Sending could not be confirmed.'} Your details are still here. Please retry, or email info@nioquant.com.`;
      if (widget !== undefined) window.turnstile?.reset(widget);
      fieldset.disabled = false;
      submit.innerHTML = originalButton;
    } finally { busy = false; notificationRequestBusy = false; updateNotificationList(); form.removeAttribute('aria-busy'); }
  });
}
