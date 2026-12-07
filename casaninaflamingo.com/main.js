// ============================================================================
// The January rate: one-off promotion for nights January 6 to 31, 2027.
// Single source of truth for the dates and prices. js/availability.js and
// js/inquiry.js read window.CN_JANUARY_RATE. Every element marked [data-promo]
// (the panels on index.html, book.html and rates.html, the calendar legend
// item) is removed once the offer closes, and the bar stops appearing, so
// nothing has to come down by hand. Delete this block in February 2027.
//   first      first night at the January rate
//   last       last night at the January rate
//   showUntil  last arrival that still fits the four-night minimum; the bar
//              and the panels disappear the day after
// The bar text below says "January 6 to 31": keep it in step with these dates.
// ============================================================================
window.CN_JANUARY_RATE = (function () {
  var cfg = {
    first: '2027-01-06', last: '2027-01-31', showUntil: '2027-01-28',
    full: 1999, half: 699, fullWas: 2499, halfWas: 999
  };
  function day(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  var first = day(cfg.first), afterLast = day(cfg.last);
  afterLast.setDate(afterLast.getDate() + 1);
  var now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  cfg.active = today <= day(cfg.showUntil);
  /* Is the night starting on this date at the January rate? */
  cfg.isNight = function (date) { return cfg.active && date >= first && date < afterLast; };
  /* How many nights of the stay [checkin, checkout) are at the January rate? */
  cfg.nightsIn = function (checkin, checkout) {
    var n = 0;
    for (var x = new Date(checkin); x < checkout; x.setDate(x.getDate() + 1)) { if (cfg.isNight(x)) n++; }
    return n;
  };
  cfg.usd = function (n) { return '$' + n.toLocaleString('en-US'); };
  return cfg;
})();

(function () {
  var jr = window.CN_JANUARY_RATE;
  if (!jr.active) {
    document.querySelectorAll('[data-promo]').forEach(function (el) { el.remove(); });
    return;
  }

  /* GA4: clicks on any promo link (bar, homepage band, panel buttons). */
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('[data-promo-slot]') : null;
    if (!a || typeof gtag !== 'function') return;
    gtag('event', 'select_promotion', {
      promotion_id: 'january-rate-2027',
      promotion_name: 'The January rate',
      creative_slot: a.getAttribute('data-promo-slot')
    });
  });

  /* The bar: top of every page until the visitor hides it (for this visit). */
  var KEY = 'cn_jr_bar_hidden';
  var hidden = false;
  try { hidden = window.sessionStorage.getItem(KEY) === '1'; } catch (err) { /* storage blocked */ }
  if (hidden) return;

  var onBook = document.body.classList.contains('page-book');
  var bar = document.createElement('div');
  bar.className = 'jr-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'The January rate');
  var href = onBook ? '#january-rate' : 'book.html#january-rate';
  /* Two versions; styles.css shows the long one on wider screens and the short one on phones. */
  bar.innerHTML =
    '<p class="jr-bar__text">' +
    '<span class="jr-bar__long"><span class="jr-bar__offer"><strong>January rate: up to 30% off</strong>' +
    '<span class="jr-bar__detail">Full Casa ' + jr.usd(jr.full) + ' \u00b7 Half Casa ' + jr.usd(jr.half) + ' USD a night \u00b7 January 6 to 31</span></span> ' +
    '<a href="' + href + '" data-promo-slot="bar">See dates</a></span>' +
    '<span class="jr-bar__short"><span class="jr-bar__offer"><strong>January rate:</strong> up to 30% off</span> ' +
    '<a href="' + href + '" data-promo-slot="bar_mobile">See dates</a></span></p>' +
    '<button type="button" class="jr-bar__close" aria-label="Hide the January rate banner"><span aria-hidden="true">&times;</span></button>';
  document.body.insertBefore(bar, document.body.firstChild);
  /* A visitor holding a cached styles.css from before the offer gets no bar rather than an unstyled one. */
  if (getComputedStyle(bar).position !== 'absolute') { bar.remove(); return; }

  /* The bar sits in the page flow above the fixed header: the header starts just
     below it and slides up to the top as the bar scrolls away. */
  var root = document.documentElement;
  var header = document.getElementById('nav');
  var h = 0;
  function place() { if (header) header.style.top = Math.max(0, h - window.scrollY) + 'px'; }
  function size() { h = bar.offsetHeight; root.style.setProperty('--jr-bar-h', h + 'px'); place(); }
  root.classList.add('has-jr-bar');
  size();
  window.addEventListener('scroll', place, { passive: true });
  window.addEventListener('resize', size);

  bar.querySelector('.jr-bar__close').addEventListener('click', function () {
    try { window.sessionStorage.setItem(KEY, '1'); } catch (err) { /* storage blocked */ }
    window.removeEventListener('scroll', place);
    window.removeEventListener('resize', size);
    var y = window.scrollY;
    bar.remove();
    root.classList.remove('has-jr-bar');
    root.style.removeProperty('--jr-bar-h');
    if (header) header.style.top = '';
    window.scrollTo(0, Math.max(0, y - h));   /* keep the reader's place */
  });
})();

// Header scroll effect: transparent on load, navy once the page scrolls.
// Solid-variant headers (.xp-header--solid) keep their navy background and
// only pick up the scrolled shadow.
const nav = document.getElementById('nav');
if (nav) {
  const setScrolled = () => nav.classList.toggle('is-scrolled', window.scrollY > 10);
  window.addEventListener('scroll', setScrolled, { passive: true });
  setScrolled();
}

// Mobile menu toggle
const navToggle = document.getElementById('navToggle');
const mobileMenu = document.getElementById('mobileMenu');

if (navToggle && mobileMenu) {
  const closeMenu = () => {
    mobileMenu.classList.remove('active');
    navToggle.classList.remove('is-open');
    navToggle.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };

  navToggle.addEventListener('click', () => {
    const open = mobileMenu.classList.toggle('active');
    navToggle.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
  });

  mobileMenu.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', closeMenu);
  });
}

// Scroll animations
const observerOptions = { threshold: 0.1, rootMargin: '0px 0px -50px 0px' };
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  });
}, observerOptions);

document.querySelectorAll('.fade-in').forEach(el => observer.observe(el));

// Smooth scroll for anchor links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function(e) {
    const href = this.getAttribute('href');
    if (href === '#') return;
    e.preventDefault();
    const target = document.querySelector(href);
    if (target) {
      const offset = 80;
      const pos = target.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top: pos, behavior: 'smooth' });
    }
  });
});

// Lightbox for gallery images
document.querySelectorAll('.gallery-item img, .gallery-cat-grid .gallery-item img').forEach(img => {
  img.addEventListener('click', function() {
    const lb = document.createElement('div');
    lb.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.9);z-index:9999;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:2rem;';
    const clone = this.cloneNode();
    clone.style.cssText = 'max-width:90vw;max-height:90vh;object-fit:contain;';
    lb.appendChild(clone);
    lb.addEventListener('click', () => lb.remove());
    document.body.appendChild(lb);
  });
});

// Share with your group: the device's native share sheet where the browser has
// one (every modern phone), otherwise a small menu with copy / email / WhatsApp.
// Any element with [data-share] is a trigger; the fallback menu is built on
// first use and placed right after the trigger inside its .share wrapper.
(function () {
  const triggers = document.querySelectorAll('[data-share]');
  if (!triggers.length) return;
  const desc = document.querySelector('meta[property="og:description"]');
  const share = { title: document.title, text: desc ? desc.content : '', url: location.href.split('#')[0] };

  function menuFor(btn) {
    const next = btn.nextElementSibling;
    if (next && next.classList.contains('share__menu')) return next;
    const m = document.createElement('div');
    m.className = 'share__menu';
    m.setAttribute('role', 'group');
    m.setAttribute('aria-label', 'Share options');
    const subject = encodeURIComponent(share.title);
    const body = encodeURIComponent(share.text + '\n\n' + share.url);
    const wa = encodeURIComponent(share.title + ' ' + share.url);
    m.innerHTML =
      '<button type="button" data-share-copy>Copy link</button>' +
      '<a href="mailto:?subject=' + subject + '&body=' + body + '">Email</a>' +
      '<a href="https://wa.me/?text=' + wa + '" target="_blank" rel="noopener">WhatsApp</a>';
    m.querySelector('[data-share-copy]').addEventListener('click', function () {
      const b = this;
      const done = () => { b.textContent = 'Link copied'; setTimeout(() => { b.textContent = 'Copy link'; }, 2000); };
      const manual = () => { window.prompt('Copy this link', share.url); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(share.url).then(done, manual);
      else manual();
    });
    btn.insertAdjacentElement('afterend', m);
    return m;
  }

  triggers.forEach(btn => {
    btn.addEventListener('click', () => {
      if (navigator.share) { navigator.share(share).catch(() => {}); return; }
      const open = menuFor(btn).classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
    });
  });

  document.addEventListener('click', e => {
    if (e.target.closest('[data-share], .share__menu')) return;
    document.querySelectorAll('.share__menu.is-open').forEach(m => {
      m.classList.remove('is-open');
      m.previousElementSibling.setAttribute('aria-expanded', 'false');
    });
  });
})();
