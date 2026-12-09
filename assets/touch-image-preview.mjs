// A stationary touch opens a persistent image preview; scrolling cancels it.
export function mountTouchImagePreview(doc = document) {
  let pending;
  let suppressed;
  let dialog;
  let previousOverflow;
  let returnFocus;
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
      photo.decoding = 'async'; photo.loading = 'eager';
      dialog.append(photo, close);
      doc.body.append(dialog);
      close.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
      dialog.addEventListener('close', () => {
        doc.body.style.overflow = previousOverflow;
        returnFocus?.focus?.({ preventScroll:true });
      });
    }
    const photo = dialog.querySelector('img');
    photo.src = image.currentSrc || image.src;
    photo.alt = image.alt || 'Enlarged image';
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
      suppressed = { until:Date.now()+2000 };
      cancel();
      open(image);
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
