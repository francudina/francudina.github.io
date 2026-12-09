import './touch-image-preview.mjs?v=20261209-instant-preview-161';
// Images never gate page initialization. Native lazy loading works without JS.
export function watchImages(root = document) {
  const watched = new WeakSet();
  const animations = new WeakMap();
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function reveal(image) {
    if (!image.naturalWidth || image.closest('.hero-image,.scene-book,dialog')) return;
    const source = image.currentSrc || image.src;
    if (image.dataset.revealedSource === source) return;
    image.dataset.revealedSource = source;
    animations.get(image)?.cancel();
    if (!reduced() && typeof image.animate === 'function') {
      const animation = image.animate([{ opacity:0 }, { opacity:1 }], { duration:420, easing:'ease-out' });
      animations.set(image, animation);
    }
  }
  function watch(image) {
    if (watched.has(image)) return;
    watched.add(image);
    if (image.closest('dialog')) return;
    image.decoding = 'async';
    // Hero and brand marks are immediately visible and must not wait for scrolling.
    if (!image.closest('.hero-image,.nav-logo,.footer-brand') && image.fetchPriority !== 'high') image.loading = 'lazy';
    image.addEventListener('load', () => reveal(image));
    if (image.complete) reveal(image);
  }
  function scan(node) {
    if (node.matches?.('img')) watch(node);
    node.querySelectorAll?.('img').forEach(watch);
  }
  scan(root);
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'childList') record.addedNodes.forEach(scan);
      else if (record.target.matches('img') && record.target.complete) reveal(record.target);
    }
  });
  observer.observe(root, { subtree:true, childList:true, attributes:true, attributeFilter:['src','srcset'] });
  return () => observer.disconnect();
}
if (typeof document !== 'undefined') watchImages();
