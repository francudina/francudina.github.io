// Visible, recent-activity time is a proxy for attention, not proof of reading.
export function startAttentionTracking(win, doc, track) {
  if (!win.IntersectionObserver || !win.setInterval) return;
  const records = new Map(), reached = new Set();
  let last = win.performance.now(), activity = last, foreground = !doc.hidden;
  const now = () => win.performance.now();
  const sample = () => {
    const time = now(), delta = Math.max(0, Math.min(time, activity + 60000) - last);
    last = time;
    if (!foreground) return;
    let primary;
    for (const record of records.values()) {
      if (!record.visible) continue;
      if (record.kind === 'component') record.ms += delta;
      else if (!primary || record.area > primary.area) primary = record;
    }
    if (primary) primary.ms += delta;
  };
  const flush = () => {
    for (const record of records.values()) {
      const seconds = Math.floor(record.ms / 1000);
      if (!seconds) continue;
      track(record.kind === 'component' ? 'component_attention' : 'section_attention', {
        section_id:record.section, content_id:record.id, active_seconds:seconds,
        measurement_version:'attention_v1'
      });
      record.ms -= seconds * 1000;
    }
  };
  const observer = new win.IntersectionObserver(entries => {
    sample();
    for (const entry of entries) {
      const record = records.get(entry.target);
      record.visible = entry.isIntersecting && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0;
      record.area = entry.intersectionRect.width * entry.intersectionRect.height;
      if (record.visible && !record.seen) {
        record.seen = true;
        if (record.kind === 'component') track('component_view', { section_id:record.section, content_id:record.id });
      }
    }
  }, { threshold:[0, .1, .25, .5, .75, 1] });
  for (const element of doc.querySelectorAll('main section[id], main .journey-section[id], #lightComparison, #sceneRail')) {
    const component = ['lightComparison', 'sceneRail'].includes(element.id);
    records.set(element, { id:element.id, section:component ? 'atmosphere' : element.id, kind:component ? 'component' : 'section', ms:0, visible:false, area:0, seen:false });
    observer.observe(element);
  }
  const scroll = () => {
    const height = doc.documentElement.scrollHeight - win.innerHeight;
    if (height <= 0) return;
    const percent = Math.min(100, Math.max(0, win.scrollY / height * 100));
    for (const depth of [25,50,75,90,100]) if (percent >= depth && !reached.has(depth)) {
      reached.add(depth); track('scroll_depth', { scroll_percent:depth });
    }
  };
  const active = () => { sample(); activity = now(); };
  for (const event of ['pointerdown','keydown','touchstart','scroll']) win.addEventListener(event, active, { passive:true });
  win.addEventListener('scroll', scroll, { passive:true });
  // Flush before visibility changes suspend timers; never count a hidden tab.
  doc.addEventListener('visibilitychange', () => { sample(); if (doc.hidden) flush(); foreground = !doc.hidden; last = now(); });
  win.addEventListener('pagehide', () => { sample(); flush(); });
  win.setInterval(() => { sample(); flush(); }, 15000);
  scroll();
}
