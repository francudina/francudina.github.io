export const releaseId = '20261209-growth-158';
const SESSION_KEY = 'nioquant_analytics_journey_v1';
const VISIT_KEY = 'nioquant_analytics_visit_v1';
const meaningful = new Set(['lamp_book_turn','light_compare','lamp_colour_select','lamp_gallery','lamp_notification_toggle','lamp_notify_click','app_download','tool_open','source_code_open','select_item','add_to_cart','inquiry_form_start','inquiry_submit_attempt','contact_click','contact_email_click','generate_lead']);
const read = (storage, key) => { try { return JSON.parse(storage?.getItem(key) || 'null'); } catch { return null; } };
const write = (storage, key, value) => { try { storage?.setItem(key, JSON.stringify(value)); } catch { /* Memory-only fallback. */ } };
const storage = (win, name) => { try { return win[name]; } catch { return undefined; } };

// A tab-local journey aids interpretation; GA4 remains the authority for sessions/cohorts.
export function createGrowthTracker(win, clock = () => Date.now()) {
  const sessionStore = storage(win, 'sessionStorage'), visitStore = storage(win, 'localStorage');
  let journey = read(sessionStore, SESSION_KEY), announced = false;
  const valid = value => value && Number.isFinite(value.last) && value.last <= clock() && clock() - value.last < 1800000;
  if (!valid(journey)) journey = {last:clock(), first:'none', previous:'none', step:0, announced:false};
  // Stored values are never forwarded unless they match public event names.
  journey.first = meaningful.has(journey.first) ? journey.first : 'none';
  journey.previous = meaningful.has(journey.previous) ? journey.previous : 'none';
  journey.step = Number.isInteger(journey.step) && journey.step >= 0 ? Math.min(journey.step, 1000) : 0;
  journey.announced = journey.announced === true;
  const previousVisit = read(visitStore, VISIT_KEY);
  const days = Number.isFinite(previousVisit?.last) && previousVisit.last <= clock() ? Math.floor((clock() - previousVisit.last) / 86400000) : null;
  const returnBucket = days === null ? 'unknown_or_first' : days < 1 ? 'same_day' : days < 7 ? '1_6_days' : days < 28 ? '7_27_days' : '28_plus_days';
  write(visitStore, VISIT_KEY, {last:clock()});
  return {
    visit() {
      if (announced || journey.announced) return null;
      announced = true; journey.announced = true; journey.last = clock(); write(sessionStore, SESSION_KEY, journey);
      return { return_bucket:returnBucket };
    },
    observe(name, params) {
      if (!valid(journey)) journey = {last:clock(),first:'none',previous:'none',step:0,announced:false};
      let first = false;
      const action = meaningful.has(name) && !(name === 'lamp_colour_select' && params.state === 'unchanged') && !(name === 'lamp_notification_toggle' && params.state === 'removed');
      const previous = journey.previous;
      if (action || name === 'page_view') journey.last = clock();
      if (action) {
        first = journey.first === 'none';
        if (first) journey.first = name;
        journey.previous = name; journey.step = Math.min(1000, journey.step + 1);
      }
      write(sessionStore, SESSION_KEY, journey);
      return { first, action, params:action ? { first_action:journey.first, previous_action:previous, journey_step:journey.step } : {} };
    }
  };
}

export function startTechnicalTracking(win, doc, track) {
  if (!win.addEventListener) return;
  const errors = new Set();
  const report = (error_type, resource_type = 'script') => {
    const key = error_type + resource_type;
    if (errors.has(key) || errors.size >= 10) return;
    errors.add(key); track('site_error', {error_type, resource_type});
  };
  win.addEventListener('error', event => {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag && ['img','script','link','video','source'].includes(tag)) report('resource_load', tag);
    else report('runtime');
  }, true);
  win.addEventListener('unhandledrejection', () => report('unhandled_promise'));
  let navigationSent = false;
  const navigation = () => {
    if (navigationSent) return;
    const entry = win.performance?.getEntriesByType?.('navigation')?.[0];
    if (!entry || entry.loadEventEnd <= 0) return;
    navigationSent = true;
    for (const [performance_metric, metric_value] of [['ttfb',entry.responseStart-entry.startTime],['dom_ready',entry.domContentLoadedEventEnd-entry.startTime],['page_load',entry.loadEventEnd-entry.startTime]]) {
      if (Number.isFinite(metric_value) && metric_value >= 0) track('site_performance', {performance_metric, metric_value});
    }
  };
  if (doc.readyState === 'complete') win.setTimeout?.(navigation, 0);
  else win.addEventListener('load', () => win.setTimeout?.(navigation, 0), {once:true});
  // Buffered observers also capture an LCP that occurred before this module loaded.
  let lcp, cls = 0, windowScore = 0, windowStart = 0, lastShift = 0, sent = false;
  const observers = [];
  const collect = (type, consume) => {
    if (!win.PerformanceObserver?.supportedEntryTypes?.includes(type)) return;
    try {
      const observer = new win.PerformanceObserver(list => consume(list.getEntries()));
      observer.observe({type, buffered:true}); observers.push({observer,consume});
    } catch { /* Unsupported performance APIs do not affect the page. */ }
  };
  collect('largest-contentful-paint', entries => { for (const e of entries) lcp = e.startTime; });
  collect('layout-shift', entries => { for (const e of entries) {
    if (e.hadRecentInput) continue;
    if (e.startTime-lastShift > 1000 || e.startTime-windowStart > 5000) {windowScore=0; windowStart=e.startTime;}
    windowScore += e.value; lastShift=e.startTime; cls=Math.max(cls,windowScore);
  }});
  const flush = () => {
    if (sent) return; sent=true;
    for (const {observer,consume} of observers) {consume(observer.takeRecords()); observer.disconnect();}
    if (Number.isFinite(lcp)) track('site_performance', {performance_metric:'lcp',metric_value:lcp});
    if (win.PerformanceObserver?.supportedEntryTypes?.includes('layout-shift')) track('site_performance', {performance_metric:'cls',metric_value:cls});
  };
  doc.addEventListener('visibilitychange', () => {if (doc.hidden) flush();});
  win.addEventListener('pagehide', flush);
}
