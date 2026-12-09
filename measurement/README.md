# Nioquant growth measurement

Status: local implementation, not deployed. Property 527256323 / G-4W5N770LK6.
Baseline: 2026-11-11 through 2026-12-08, Europe/Zagreb.

## Executive view

Show new users, engaged sessions, confirmed leads and session lead rate, compared with the previous 28 days; add a daily trend and release/campaign annotations. Segment lamp, software and custom design: their traffic and conversion goals are different. Do not equate aggregate event growth with business growth.

Baseline: 172 new users vs 97 (+77.3%); 190 sessions vs 106 (+79.2%); 229 page views vs 118 (+94.1%); engagement rate 33.7% vs 31.1% (+2.6 percentage points). These comparisons do not establish which site changes caused growth.

## Acquisition and growth opportunities

Use firstUserSourceMedium + newUsers for acquisition. Use sessionSourceMedium + sessions/engagedSessions for visit quality. Do not substitute session-source users for first-touch new users. Show campaigns, manual ad content, landing pages, device and country; provide channel comparisons over time. Normalize ig and instagram for presentation without rewriting history.

First-touch new users: direct 126, ig/social 13, m.facebook.com/referral 12, apps.garmin.com/referral 8, ChatGPT/ai-assistant 5, facebook.com/referral 3, Google/organic 3, Bing/organic 1, gipkd.com/referral 1. Direct is unresolved attribution, not proof of brand demand.

Test channels beyond Instagram:

| Opportunity | Experiment | Primary outcome | Additional source needed |
|---|---|---|---|
| Search | Useful, indexable product and use-case pages; relevant lamp/design content | Non-brand organic acquisition and confirmed leads | Search Console impressions, queries, CTR and indexing |
| Garmin Store | Improve app listings and relevant links to app landing pages | Qualified app visits and outbound store clicks | Garmin installation/sales data; outbound clicks are not installs |
| Referral partnerships | Interior designers, makers, blogs and relevant communities | Engaged new visitors and leads per placement | Consistent UTM links; partner activity log |
| Pinterest | Distinct images and room-use cases linking to relevant lamp pages | Qualified visits and signup rate per pin | Platform impressions/saves and publishing log |
| Video and social | Compare creative ideas across Instagram, Facebook, YouTube and other suitable platforms | Qualified acquisition and signup rate per creative | Platform reach and spend |
| Email and returning audience | Launch updates after explicit signup; consistent email UTMs | Returning engaged visitors and eventual purchases | Email delivery/clicks and actual commerce events |
| Paid acquisition | Small isolated audience/creative tests after conversion tracking is validated | Cost per confirmed lead, later customer acquisition cost | Ad costs, impressions, clicks; actual sales |

Use a common UTM vocabulary across every external channel. Examples: source=instagram/pinterest/newsletter/partner_name; medium=social/email/referral/paid_social; campaign=lamp01_launch; content=creative_or_placement. Every campaign needs source, medium and campaign. Do not place UTMs on internal links.

## Content and attention

Rank pages by users, views, userEngagementDuration and engagement seconds per active user (use a consistent denominator). Baseline total engagement seconds: CoachPulse 1655, home 1557, RacketScore 1131. This is page attention, not section attention or proof of reading.

New section_attention sends active_seconds increments every 15 seconds and on hide/pagehide. Only one visible section (largest observed visible area) accrues time at once. Component time overlaps section time and must never be added to it. Hidden time is excluded; activity expires after 60 seconds without pointerdown, touchstart, keydown or scroll. Reading without activity can be undercounted. No mouse coordinates, keystroke values or form text are collected.

section_id uses stable DOM IDs. Exposure uses existing view_section; new component_view identifies sceneRail and lightComparison. Component visibility is any non-zero observed intersection, not a minimum dwell guarantee. Rank by summed seconds, users reached and seconds/user. Section time is available only after deployment; do not reconstruct it from old view_section counts.

scroll_depth sends 25/50/75/90/100 once per document when the threshold is reached. It measures document travel, not reading or book navigation. Short documents do not emit depth events.

## Product experience and conversion

- Book: component_view(content_id=sceneRail) -> lamp_book_turn; users with a manual turn / exposed users. Segment GA deviceCategory separately from responsive book_layout/screen_size. Count methods, direction, page_index and to_scenes. Autoplay is excluded from manual turns. A completed-book metric requires a separate unique-scene coverage implementation; page_index alone does not establish completion.
- Light: component_view(content_id=lightComparison) -> light_compare; users interacting / exposed users. State is on/off/mixed, method is label/keyboard/mouse_drag/touch_drag/pen_drag. Position 0 is on; 100 is off. Treat final slider position as interaction context, not demonstrated purchase preference.
- Colours: lamp_colour_select by variant_id/base_colour/shade_colour, changed vs unchanged. Compare users and downstream confirmed leads, not just clicks.
- Signup funnel: notify section -> inquiry_form_start(form_id=launch) -> inquiry_submit_attempt -> inquiry_send_started -> generate_lead(form_id=launch). Segment contact inquiries separately with form_id=inquiry. Show errors, blocked submissions, validation errors and abandonment. Count confirmed leads, not selected combinations or inquiry_item_lead.
- Session lead rate: distinct sessions containing a confirmed lead / eligible sessions. A raw eventCount/sessions ratio is leads per session, not necessarily converting-session rate. For ordered same-session funnels use GA4 Explore or BigQuery; do not divide independently aggregated user totals and call it a funnel.
- Compare behavior and leads across channels; association does not establish that the book or slider caused conversion.

## Required GA4 configuration

The connected MCP currently exposes read/report tools only. These definitions have NOT been created by this change.

Create event-scoped dimensions (existing section_id, content_id registration status differs: section_id already exists, content_id needs registration):

| Priority | Parameters |
|---|---|
| Essential | content_id, method, form_id, measurement_version |
| Book | book_layout, screen_size, direction, to_scenes, page_index |
| Product | variant_id, base_colour, shade_colour, colour_part, selected_colour |
| Diagnostics | error_type, reason, field_id |
| Scroll | scroll_percent |

Create custom metric active_seconds (unit seconds). Dashboard must SUM increments. Existing state, section_id, link_location, page_type and control_id can be reused. Optional position and from_scenes can be added if an actual report needs them. Never register arbitrary URL/query/form content.

Keep generate_lead as a key event. Do not make exposure, scroll, heartbeat or every click a key event. Existing lead default monetary value is EUR 1: do not present this as actual revenue or ROAS. Legacy download_link_racketscore key event does not match the current app_download event; review goal mapping without deleting historical definitions blindly.

For technical monitoring use error_type and HTTP status; do not forward raw exceptions or private response bodies. Configure internal/developer traffic exclusion after checking real test traffic. Changes are prospective; allow normal processing latency and verify in DebugView and Realtime first.

## Validation and release

Local tests cover hidden-tab exclusion, idle cutoff, incremental flushes, once-only exposure/depth, event sanitization and existing book/light flows. Deploy through the normal site workflow, register definitions, test real phone and desktop, verify exact event parameters, then compare data after processing. Mark the deployment date so the dashboard does not compare the new event volume with older incomplete instrumentation.

Dashboard has not been created in Looker Studio by this implementation. Search Console, ad costs, email, Garmin installs and sales are additional integrations, not available GA4 metrics in this audit.

## Growth telemetry implemented in release 20261209-growth-158

### Events and interpretation

| Event / parameter | Meaning | Scope / limit |
|---|---|---|
| first_meaningful_interaction / first_action | First deliberate product, app, contact or form action | Once per tab-local journey, renewed after 30 minutes idle; not a GA4 session identifier |
| first_action, previous_action, journey_step | First and immediately preceding meaningful actions, attached to meaningful events including generate_lead | Cross-page within a tab while storage is available; not a complete clickstream or causal attribution |
| visit_context / return_bucket | Time since the browser's last document visit: same_day, 1_6_days, 7_27_days, 28_plus_days | Timestamp only; unknown_or_first when no valid prior timestamp; resets with browser storage and does not link devices |
| site_error / error_type, resource_type | Runtime, unhandled promise and failed image/script/link/video/source categories | Deduplicated by category/type, maximum 10 per document; no messages, stacks, resource URLs or form payloads |
| site_performance / performance_metric, metric_value | ttfb, dom_ready, page_load and LCP in milliseconds; CLS is unitless | Browser support varies; LCP/CLS emit once at first hide/pagehide. INP is not implemented. |
| release_id | Instrumentation/site release label on every application event | Update together with a release log entry; a release label is not evidence that a release caused growth |

A meaningful interaction excludes unchanged colour selections and removing a notification selection. Generic scrolling, automatic book turns, visibility, time increments and theme/menu clicks are not meaningful interactions. There is no arbitrary combined engagement score. Compare acquisition, deliberate exploration and confirmed leads separately.

Journey state is stored in sessionStorage; visit time in localStorage. Both fail safely to memory/unknown if blocked. visit_context is supplementary: use native GA4 newVsReturning and cohort reports for real retention. Build GA4 Explore cohorts with first acquisition as inclusion, return activity as the return criterion, daily granularity and 7/28-day windows; incomplete cohorts must not be compared with mature cohorts. Query aggregate user counts cannot establish cohort retention.

### Excluding your own tests

After deploying, visit https://nioquant.com/?analytics_internal=1 once in each browser/profile used for testing. This persists the exclusion in that browser: the loader and application events are suppressed. Re-enable with https://nioquant.com/?analytics_internal=0. Other devices are unaffected. analytics_debug=1 enables debug output but does NOT exclude traffic. Internal mode was implemented, not activated on the user's behalf. Browser storage clearing removes the setting.

### Additional GA4 definitions

Register event dimensions first_action, previous_action, return_bucket, release_id, performance_metric and resource_type. Register custom metric metric_value with standard units because it carries both millisecond timing and unitless CLS; always filter to exactly one performance_metric before aggregating. Use averages/distributions for timings; do not sum milliseconds or mix CLS with timings. journey_step is optional as an event dimension if needed for path-length distributions. Combine these with native firstUserSourceMedium, sessionSourceMedium, campaign, landing page, country and deviceCategory for channel-independent reports.

### Search Console and revenue dependencies

No Search Console connector or mutation tools were present in the available tool inventory. Browser administration was attempted, but the Admin navigation did not render the admin screen, so no remote settings were saved. Link the verified nioquant.com Search Console property to the matching GA4 web stream in GA4 Admin > Product links > Search Console links, and add query/impression/click/CTR/position reports. This requires an existing verified Search Console property and suitable permissions; no ownership verification or account connection is fabricated by frontend code.

There is no checkout or order-confirmation flow in this site, so purchase tracking is not emitted. When commerce exists, send purchase only on trusted confirmed orders with transaction_id, currency, actual value and items, deduplicate orders, and add refund events. Prefer payment/backend confirmation. A launch signup and the configured EUR 1 lead value are not revenue. Garmin outbound clicks remain intent signals, not installs or sales.

### Dashboard implementation status

This change implements collection and the reporting specification. It does not create a Looker Studio dashboard, GA4 custom definitions, a native retention exploration, Search Console verification/linking or ad/sales integrations. The read-only GA4 MCP cannot save those settings. Configuration must be completed through working admin UI or an authorized Admin API connection.
