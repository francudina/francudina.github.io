// Single footer shared by the homepage, studio, software and policy pages.
export const footerMarkup = `<footer class="footer" data-site-footer>
  <div class="container">
    <div class="footer-top">
      <div class="footer-identity">
        <a href="/" class="footer-brand" aria-label="nioquant home"><img src="/assets/nioquant-logo.svg" width="26" height="26" alt="" decoding="async"><span>nioquant</span></a>
        <p class="footer-tagline">Thoughtful objects. A softer everyday.</p>
      </div>
      <nav class="footer-links" aria-label="Footer navigation">
        <a href="/#lamp">The Lamp</a>
        <a href="/design/">Custom Design</a>
        <a href="/software/">Software</a>
        <a href="/contact/">Contact</a>
        <a href="https://instagram.com/nioquant" target="_blank" rel="noopener noreferrer">Instagram ↗</a>
      </nav>
    </div>
    <div class="footer-legal">
      <p>© 2026 nioquant · Zagreb, Croatia</p>
      <div class="footer-legal-links">
        <a href="/legal/">Company Details</a>
        <a href="/contact/privacy-policy.html">Contact &amp; Launch Privacy</a>
        <a href="/racketscore/privacy-policy.html">App Privacy</a>
      </div>
    </div>
  </div>
</footer>`;

export function mountSiteFooter(root = document) {
  const footer = root.querySelector('footer.footer');
  if (!footer) return;
  const template = root.createElement('template');
  template.innerHTML = footerMarkup;
  footer.replaceWith(template.content.firstElementChild);
}
