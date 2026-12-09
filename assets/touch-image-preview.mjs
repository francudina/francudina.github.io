// A stationary touch opens a persistent image preview; scrolling cancels it.
export function mountTouchImagePreview(doc = document) {
  let pending;
  let suppressed;
  let dialog;
  let previousOverflow;
  let returnFocus;
  let images = [];
  let imageIndex = 0;
  let arrows = [];
  function showImage(index) {
    imageIndex = (index + images.length) % images.length;
    const image = images[imageIndex];
    const photo = dialog.querySelector('img');
    photo.src = image.src;
    photo.alt = image.alt;
  }
  const cancel = () => { if (pending) clearTimeout(pending.timer); pending = undefined; };
  function open(image) {
    if (!dialog) {
      dialog = doc.createElement('dialog');
      dialog.className = 'touch-image-preview';
      dialog.setAttribute('aria-label', 'Image preview');
      const close = doc.createElement('button');
      close.type = 'button'; close.className = 'touch-preview-close';
      close.setAttribute('aria-label', 'Close image preview'); close.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
      const photo = doc.createElement('img');
      photo.decoding = 'sync'; photo.loading = 'eager'; photo.draggable = false;
      const frame = doc.createElement('div');
      frame.className = 'lightbox-photo-frame';
      arrows = [-1, 1].map(step => {
        const arrow = doc.createElement('button');
        arrow.type = 'button';
        arrow.className = `lightbox-arrow lightbox-arrow-${step < 0 ? 'prev' : 'next'}`;
        arrow.textContent = step < 0 ? '‹' : '›';
        arrow.setAttribute('aria-label', step < 0 ? 'Previous image' : 'Next image');
        arrow.addEventListener('click', () => showImage(imageIndex + step));
        return arrow;
      });
      frame.append(photo, ...arrows);
      dialog.append(frame, close);
      let start;
      photo.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        start = { id:event.pointerId, x:event.clientX, y:event.clientY };
        photo.setPointerCapture(event.pointerId);
      });
      photo.addEventListener('pointerup', event => {
        if (!start || start.id !== event.pointerId) return;
        const dx = event.clientX - start.x, dy = event.clientY - start.y;
        start = undefined;
        if (images.length > 1 && Math.abs(dx) >= 35 && Math.abs(dx) > Math.abs(dy) * 1.2) showImage(imageIndex + (dx < 0 ? 1 : -1));
      });
      for (const name of ['pointercancel', 'lostpointercapture']) photo.addEventListener(name, () => { start = undefined; });
      dialog.addEventListener('keydown', event => {
        if (images.length > 1 && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
          event.preventDefault();
          showImage(imageIndex + (event.key === 'ArrowRight' ? 1 : -1));
        }
      });
      doc.body.append(dialog);
      close.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
      dialog.addEventListener('close', () => {
        doc.body.style.overflow = previousOverflow;
        returnFocus?.focus?.({ preventScroll:true });
      });
    }
    const scene = image.closest?.('a.scene-image');
    const scenes = scene ? [...doc.querySelectorAll('#sceneRail a.scene-image[data-scene]')] : [];
    const uniqueScenes = scenes.filter((item, index) => scenes.findIndex(other => other.dataset.scene === item.dataset.scene) === index);
    images = uniqueScenes.length ? uniqueScenes.map(item => ({ src:item.href, alt:item.querySelector('img')?.alt || 'Enlarged image' })) : [{ src:image.currentSrc || image.src, alt:image.alt || 'Enlarged image' }];
    const selected = scene ? uniqueScenes.findIndex(item => item.dataset.scene === scene.dataset.scene) : 0;
    images.forEach(item => { const preload = doc.createElement('img'); preload.src = item.src; });
    showImage(Math.max(0, selected));
    arrows.forEach(arrow => { arrow.hidden = images.length < 2; });
    returnFocus = doc.activeElement;
    previousOverflow = doc.body.style.overflow;
    doc.body.style.overflow = 'hidden';
    dialog.showModal();
  }
  // Lifestyle scenes use the same preview for a regular click on any device.
  doc.addEventListener('click', event => {
    const scene = event.target.closest?.('a.scene-image');
    if (!scene || typeof HTMLDialogElement === 'undefined') return;
    const image = scene.querySelector('img');
    if (!image) return;
    event.preventDefault();
    open(image);
  });
  doc.addEventListener('pointerdown', event => {
    if (pending) { cancel(); return; }
    if (!['touch','pen'].includes(event.pointerType)) return;
    // A fresh gesture must never inherit click suppression from an earlier hold.
    suppressed = undefined;
    if (dialog?.open) return;
    const frame = event.target.closest?.('main [data-photo],main .scene-image,main .hero-image');
    const image = event.target.closest?.('main img') || frame?.querySelector('picture:not(.gallery-photo-outgoing) img, img');
    if (!image || image.closest('dialog,.light-comparison,.gallery-photo-outgoing') || !image.naturalWidth) return;
    const rect = image.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 100 || typeof HTMLDialogElement === 'undefined') return;
    pending = { id:event.pointerId, x:event.clientX, y:event.clientY, image, timer:setTimeout(() => {
      cancel();
      // Gallery holds must open its swipeable gallery, just like a regular tap.
      if (frame?.matches?.('[data-photo]')) frame.click();
      else open(image);
      suppressed = { until:Date.now()+2000 };
    }, 450) };
  }, { passive:true });
  doc.addEventListener('pointermove', event => {
    if (pending && (event.pointerId !== pending.id || Math.hypot(event.clientX-pending.x,event.clientY-pending.y) > 10)) cancel();
  }, { passive:true });
  for (const name of ['pointerup','pointercancel','scroll']) doc.addEventListener(name, cancel, { passive:true, capture:true });
  doc.addEventListener('contextmenu', event => {
    if (pending || (suppressed && Date.now() < suppressed.until)) event.preventDefault();
  });
  doc.addEventListener('click', event => {
    if (suppressed && Date.now() < suppressed.until) {
      event.preventDefault(); event.stopImmediatePropagation(); suppressed = undefined;
    }
  }, true);
}
if (typeof document !== 'undefined') mountTouchImagePreview();
