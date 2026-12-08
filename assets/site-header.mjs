// Single navigation shared by every content page.
export const headerMarkup = `<header class="nav" data-site-header><div class="container nav-inner">
<a href="/" class="nav-logo" aria-label="nioquant home"><img src="/assets/nioquant-logo.svg" width="31" height="31" alt="" decoding="async">nioquant</a>
<div class="nav-right"><nav aria-label="Main navigation"><ul class="nav-links" id="navLinks">
<li><a href="/#lamp">The Lamp</a></li><li><a href="/design/">Custom Design</a></li><li><a href="/software/">Software</a></li><li><a href="/contact/">Contact</a></li>
</ul></nav><div class="nav-tools">
<a href="/contact/" class="list-link" aria-label="Review your inquiry list"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01"/></svg><span class="list-label">Your List</span><span class="list-count" data-list-count>0</span></a>
<button class="icon-button" id="themeToggle" type="button" aria-label="Toggle colour theme"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M20.8 13A9 9 0 0 1 11 3.2 9 9 0 1 0 20.8 13Z"/></svg></button>
<button class="icon-button nav-toggle" id="navToggle" type="button" aria-label="Toggle navigation" aria-expanded="false" aria-controls="navLinks"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
</div></div></div></header>`;

export function mountSiteHeader(root = document) {
  const header = root.querySelector('header.nav');
  if (!header) return;
  const template = root.createElement('template');
  template.innerHTML = headerMarkup;
  header.replaceWith(template.content.firstElementChild);
}
