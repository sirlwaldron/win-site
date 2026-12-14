/* =========== Site controller ===========
   One-page site with eight sections (home, websites, ai, business-profile, reviews, crm, work, contact).
   Sections are addressable by hash (#websites, #ai, etc.) and work with the browser Back button. */
const STRIPE_PUBLISHABLE_KEY = 'pk_live_51TRFGw2KV2wDniiLUGyRNOGh4WgTJS7Rm0oJSZnJJXmpS96esQNoxfDkdcIyUPPR4GVlFWLq74rJpwCuOwXAacCT00t3lXrUtk'; // publishable key: safe to ship
const CONTACT_EMAIL_TO = 'waldronhq@gmail.com';
const CONTACT_FORM_ENDPOINT = 'https://formspree.io/f/xaeebgpy';

const SLUGS = ['home','websites','ai','business-profile','reviews','crm','work','contact'];
const PLAN_NAMES = {
  Starter: 'Starter Website Build',
  Growth: 'Growth Website Build',
  BackendGrowth: 'Systems Build',
  HostingHandsOff: 'Hands-Off Hosting',
  HostingSmallBusiness: 'Small Business Hosting',
  HostingEcommerce: 'E-commerce / High Traffic Hosting',
  AIStarter: 'AI Receptionist — Starter',
  AIBusiness: 'AI Receptionist — Business',
  AIGrowth: 'AI Receptionist — Growth',
  GBPTuneup: 'Business Profile — Tune-Up',
  GBPMonthly: 'Business Profile — Local SEO Monthly',
  GBPMulti: 'Business Profile — Multi-Location',
  ReviewsStarter: 'Reviews & Follow-Up — Starter',
  ReviewsPro: 'Reviews & Follow-Up — Pro Engine',
  CrmStarter: 'CRM Automation — Starter Pack',
  CrmGrowth: 'CRM Automation — Full Ops Pack',
  CrmCustom: 'CRM Automation — Custom Suite',
  CrmRetainer: 'CRM Automation — Monitoring & Retainer',
};

const appEl = document.getElementById('app');
const pages = Array.from(document.querySelectorAll('.page'));
const pgBtns = document.querySelectorAll('.pg-btn');
const pgIndicator = document.getElementById('pgIndicator');
const tabProgressBar = document.getElementById('tabProgressBar');
const tabSweep = document.getElementById('tabSweep');
const stepBig = document.getElementById('stepBig');
const brandStripe = document.getElementById('brandStripe');
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const pgPrev = document.getElementById('pgPrev');
const pgNext = document.getElementById('pgNext');
let current = 0;
let leavingTimer = null;
let globeWakeTimer = null;
let globeControls = null;

// Fonts: loaded without blocking first paint (kept free of inline handlers so the CSP can forbid them).
const fontsCss = document.getElementById('fontsCss');
if (fontsCss) fontsCss.media = 'all';

// Screenshots that fail to load fall back to the empty frame.
document.querySelectorAll('.q-shot img').forEach(img => {
  const miss = () => img.classList.add('is-missing');
  img.addEventListener('error', miss);
  if (img.complete && img.currentSrc && img.naturalWidth === 0) miss();
});

// Older versions remembered the last section in localStorage; clean that up.
try { localStorage.removeItem('win.page'); } catch(e){}

function syncPagerIndicator(idx){
  const btn = pgBtns[idx];
  if (pgIndicator && btn && btn.offsetHeight) {
    pgIndicator.style.setProperty('--ind-y', btn.offsetTop + 'px');
    pgIndicator.style.height = btn.offsetHeight + 'px';
  }
  if (tabProgressBar) {
    tabProgressBar.style.transform = `scaleX(${(idx + 1) / pages.length})`;
  }
}

function setMobileMenuOpen(open){
  document.body.classList.toggle('mobile-menu-open', !!open);
  if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) requestAnimationFrame(() => syncPagerIndicator(current));
}
const menuIsOpen = () => document.body.classList.contains('mobile-menu-open');

// Keep off-screen sections out of the tab order and the accessibility tree.
function syncInert(idx){
  const focusInHidden = pages.some((p,i) => i !== idx && p.contains(document.activeElement));
  pages.forEach((p,i) => { p.inert = i !== idx; p.tabIndex = i === idx ? 0 : -1; });
  if (focusInHidden) pages[idx].focus({preventScroll:true});
}

function applyChromeForPage(idx){
  const dark = pages[idx].dataset.chrome === 'dark';
  document.body.classList.toggle('on-dark', dark);
  brandStripe.classList.toggle('on-dark', dark);
}

function idxFromHash(){
  const h = location.hash.replace(/^#/, '').toLowerCase();
  if (h === 'services' || h === 'pricing') return 1;
  if (h === 'ai-services') return 2;
  if (h === 'testimonials') return 6;
  return SLUGS.indexOf(h);
}

function goTo(idx, opts){
  opts = opts || {};
  idx = Math.max(0, Math.min(pages.length-1, idx));
  if (idx === current) return;
  const prevIdx = current;
  const dir = idx > prevIdx ? 'forward' : 'backward';
  if (appEl) appEl.dataset.dir = dir;
  if (leavingTimer) { clearTimeout(leavingTimer); leavingTimer = null; }
  if (globeWakeTimer) { clearTimeout(globeWakeTimer); globeWakeTimer = null; }

  if (opts.initial) {
    document.body.classList.add('no-page-anim');
    pages.forEach((p,i) => {
      p.classList.remove('active','prev','next','leaving');
      delete p.dataset.leave;
      if (i === idx) p.classList.add('active');
      else if (i < idx) p.classList.add('prev');
      else p.classList.add('next');
    });
  } else {
    // Pause globe immediately during transitions so 100% of GPU bandwidth goes to the tab switch.
    if (globeControls) globeControls.setActive(false);

    // Clean up any older leaving page so only prevIdx remains visibly underneath.
    pages.forEach((p,i) => {
      if (i !== prevIdx && i !== idx) {
        p.classList.remove('active','leaving','prev','next');
        delete p.dataset.leave;
        p.classList.add(i < idx ? 'prev' : 'next');
      }
    });
    // Snap incoming page to its directional pre-entry state before animating it active.
    const incoming = pages[idx];
    incoming.classList.remove('active','leaving','prev','next');
    delete incoming.dataset.leave;
    incoming.classList.add(dir === 'forward' ? 'next' : 'prev');
    void incoming.offsetWidth;

    // Hold outgoing page briefly while gliding out.
    const outgoing = pages[prevIdx];
    outgoing.classList.remove('active','prev','next');
    outgoing.dataset.leave = dir;
    outgoing.classList.add('leaving');

    // Trigger incoming page's GPU-composited transition.
    incoming.classList.remove('prev','next');
    incoming.classList.add('active');

    // Lightweight GPU shimmer sweep across the viewport.
    if (tabSweep) {
      tabSweep.classList.remove('sweep-fwd', 'sweep-back');
      void tabSweep.offsetWidth;
      tabSweep.classList.add(dir === 'forward' ? 'sweep-fwd' : 'sweep-back');
    }

    leavingTimer = setTimeout(() => {
      leavingTimer = null;
      pages.forEach((p,i) => {
        if (i === current) return;
        p.classList.remove('leaving','prev','next');
        delete p.dataset.leave;
        p.classList.add(i < current ? 'prev' : 'next');
      });
    }, 420);
  }

  current = idx;
  if (!opts.fromHash) pages[idx].scrollTop = 0;
  syncInert(idx);
  pgBtns.forEach((b,i) => {
    b.classList.toggle('active', i===idx);
    if (i===idx) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  syncPagerIndicator(idx);
  stepBig.textContent = String(idx+1).padStart(2,'0');
  if (!opts.initial) {
    stepBig.classList.remove('flip-up', 'flip-down');
    void stepBig.offsetWidth;
    stepBig.classList.add(dir === 'forward' ? 'flip-up' : 'flip-down');
  }
  applyChromeForPage(idx);
  if (globeControls) {
    if (idx === 0 && !opts.initial) {
      globeWakeTimer = setTimeout(() => { globeWakeTimer = null; if (current === 0) globeControls.setActive(true); }, 360);
    } else {
      globeControls.setActive(idx === 0);
    }
  }
  pgPrev.disabled = idx === 0;
  pgNext.disabled = idx === pages.length-1;
  document.title = idx === 0 ? DEFAULT_TITLE : `${pages[idx].getAttribute('aria-label')} | Waldron Innovation Network`;
  if (!opts.fromHash && !opts.initial) history.pushState(null, '', location.pathname + '#' + SLUGS[idx]);
  // Move focus to the new section so the keyboard can scroll it and screen readers announce it.
  if (opts.initial) {
    void document.body.offsetWidth;
    requestAnimationFrame(() => document.body.classList.remove('no-page-anim'));
  } else {
    pages[idx].focus({preventScroll:true});
  }
}
const DEFAULT_TITLE = document.title;

// Init state
pages.forEach((p,i) => { if (i !== 0) p.classList.add('next'); });
syncInert(0);
pgPrev.disabled = true;
{
  const i0 = idxFromHash();
  if (i0 > 0) goTo(i0, {initial:true});
  else syncPagerIndicator(0);
}
window.addEventListener('resize', () => syncPagerIndicator(current));
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => syncPagerIndicator(current));
}
window.addEventListener('popstate', () => {
  const i = idxFromHash();
  if (i >= 0) goTo(i, {fromHash:true});
  else if (!location.hash) goTo(0, {fromHash:true});
});

/* =========== Embedded Stripe Checkout =========== */
const checkoutModal = document.getElementById('checkoutModal');
const checkoutCard = checkoutModal.querySelector('.modal-card');
const checkoutTitle = document.getElementById('checkoutTitle');
const checkoutSub = document.getElementById('checkoutSub');
const checkoutBody = document.getElementById('checkoutBody');
const checkoutDone = document.getElementById('checkoutDone');
const embeddedMount = document.getElementById('embeddedCheckout');
const backgroundEls = [document.querySelector('.skip-link'), document.querySelector('.app')].filter(Boolean);
let embeddedCheckoutInstance = null;
let checkoutToken = 0;           // bumps on every open/close so late async work can tell it is stale
let checkoutOpener = null;
let stripeLoading = null;
const checkoutIsOpen = () => checkoutModal.classList.contains('show');

// Stripe.js is only fetched when someone starts checkout.
function loadStripe(){
  if (window.Stripe) return Promise.resolve(window.Stripe);
  if (stripeLoading) return stripeLoading;
  stripeLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://js.stripe.com/v3/';
    s.async = true;
    s.onload = () => window.Stripe ? resolve(window.Stripe) : reject(new Error('Stripe.js failed to load'));
    s.onerror = () => { stripeLoading = null; reject(new Error('Stripe.js failed to load')); };
    document.head.appendChild(s);
  });
  return stripeLoading;
}

function destroyEmbedded(){
  try { if (embeddedCheckoutInstance && embeddedCheckoutInstance.destroy) embeddedCheckoutInstance.destroy(); } catch(e){}
  embeddedCheckoutInstance = null;
  embeddedMount.innerHTML = '';
}

function openCheckoutModal(title){
  checkoutToken++;
  checkoutOpener = document.activeElement;
  checkoutTitle.textContent = title || 'Checkout';
  checkoutSub.textContent = 'Secure checkout powered by Stripe.';
  checkoutSub.hidden = false;
  checkoutBody.hidden = false;
  checkoutDone.hidden = true;
  checkoutModal.classList.add('show');
  checkoutModal.setAttribute('aria-hidden', 'false');
  backgroundEls.forEach(el => { el.inert = true; });
  setMobileMenuOpen(false);
  checkoutCard.focus({preventScroll:true});
}

function closeCheckoutModal(){
  if (!checkoutIsOpen()) return;
  checkoutToken++;
  checkoutModal.classList.remove('show');
  checkoutModal.setAttribute('aria-hidden', 'true');
  destroyEmbedded();
  backgroundEls.forEach(el => { el.inert = false; });
  const back = checkoutOpener && document.contains(checkoutOpener) ? checkoutOpener : pages[current];
  checkoutOpener = null;
  if (back && back.focus) back.focus({preventScroll:true});
}

function showCheckoutDone(){
  destroyEmbedded();
  checkoutTitle.textContent = 'Checkout complete';
  checkoutBody.hidden = true;
  checkoutDone.hidden = false;
  checkoutCard.focus({preventScroll:true});
}

function showCheckoutError(message){
  checkoutSub.textContent = '';
  checkoutSub.append(message + ' ');
  const a = document.createElement('a');
  a.href = 'mailto:' + CONTACT_EMAIL_TO;
  a.textContent = CONTACT_EMAIL_TO;
  checkoutSub.append(a);
}

async function startEmbeddedCheckout(plan, includeSetup){
  const token = checkoutToken;
  const stale = () => token !== checkoutToken;
  checkoutSub.textContent = 'Loading secure checkout…';
  // Ask for the session while Stripe.js downloads.
  const secretPromise = fetch('/api/create-embedded-checkout-session', {
    method: 'POST',
    headers: {'content-type':'application/json'},
    body: JSON.stringify({ plan, includeSetup: Boolean(includeSetup), returnPath: '/' }),
  }).then(async res => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.clientSecret) throw new Error('session');
    return data.clientSecret;
  });
  secretPromise.catch(() => {});   // handled below; avoids an unhandled-rejection warning if the modal closed first
  try {
    const Stripe = await loadStripe();
    if (stale()) return;
    destroyEmbedded();
    const stripe = Stripe(STRIPE_PUBLISHABLE_KEY);
    const instance = await stripe.initEmbeddedCheckout({
      fetchClientSecret: () => secretPromise,
      onComplete: () => { if (!stale()) showCheckoutDone(); },
    });
    if (stale()) { try { instance.destroy(); } catch(e){} return; }
    embeddedCheckoutInstance = instance;
    instance.mount('#embeddedCheckout');
    checkoutSub.hidden = true;
  } catch (err) {
    if (!stale()) showCheckoutError('Checkout is unavailable right now. Please email');
  }
}

document.querySelectorAll('[data-checkout-close="1"]').forEach(el => el.addEventListener('click', closeCheckoutModal));

// Keep keyboard focus inside the dialog while it is open.
checkoutModal.addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const f = Array.from(checkoutCard.querySelectorAll('button:not([hidden]), a[href], iframe, [tabindex="0"]'))
    .filter(el => !el.closest('[hidden]') && el.offsetParent !== null);
  if (!f.length) { e.preventDefault(); checkoutCard.focus(); return; }
  const first = f[0], last = f[f.length-1];
  if (e.shiftKey && (document.activeElement === first || document.activeElement === checkoutCard)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
document.addEventListener('focusin', e => {
  if (checkoutIsOpen() && !checkoutModal.contains(e.target)) checkoutCard.focus({preventScroll:true});
});

// Returning from a redirect-based payment method (bank, wallet) lands on /?checkout=complete&session_id=...
{
  const q = new URLSearchParams(location.search);
  const sid = q.get('session_id') || '';
  if (q.get('checkout') === 'complete' && /^cs_(?:live|test)_[A-Za-z0-9]{10,200}$/.test(sid)) {
    history.replaceState(null, '', location.pathname + location.hash);
    openCheckoutModal('Checking payment status…');
    checkoutSub.textContent = 'Verifying your checkout with Stripe…';
    const token = checkoutToken;
    fetch('/api/checkout-session-status', {
      method: 'POST',
      headers: {'content-type':'application/json'},
      body: JSON.stringify({ sessionId: sid }),
    }).then(r => r.ok ? r.json() : Promise.reject(new Error('status')))
      .then(data => {
        if (token !== checkoutToken) return;
        if (data && data.complete) {
          showCheckoutDone();
        } else {
          checkoutTitle.textContent = 'Checkout not completed';
          showCheckoutError('Your payment was not completed and no charge was finalized. Need help? Email');
        }
      })
      .catch(() => {
        if (token !== checkoutToken) return;
        checkoutTitle.textContent = 'Checkout status';
        showCheckoutError('We couldn’t verify your payment status right now. If you paid, Stripe will email your receipt. Questions? Email');
      });
  }
}

// Links like /?topic=ai#contact or /?topic=ai-business#contact preselect the matching plan option.
{
  const q = new URLSearchParams(location.search);
  const topic = q.get('topic');
  const TOPIC_MAP = {
    'ai': /^AI Receptionist — Not sure/,
    'ai-starter': /^AI Receptionist — Starter/,
    'ai-business': /^AI Receptionist — Business/,
    'ai-growth': /^AI Receptionist — Growth/,
    'gbp': /^Business Profile — Local SEO/,
    'reviews': /^Reviews & Follow-Up — Pro/,
    'crm': /^CRM Automation — Full Ops/,
  };
  if (topic && TOPIC_MAP[topic]) {
    const sel = document.getElementById('f-plan');
    const opt = sel && Array.from(sel.options).find(o => TOPIC_MAP[topic].test(o.value));
    if (opt) sel.value = opt.value;
    history.replaceState(null, '', location.pathname + location.hash);
  }
}

/* =========== Billing term toggles (AI Receptionist & Reviews) =========== */
const TERM_CONFIG = {
  ai: { waived: 'Setup fee waived (3+ mo term)', m2m: '+$299 one-time setup (month-to-month)' },
  reviews: { waived: 'Setup fee waived (3+ mo term)', m2m: '+$149 one-time setup (month-to-month)' },
};
const termState = { ai: false, reviews: false };

document.querySelectorAll('.term-toggle[data-term-group]').forEach(groupEl => {
  const group = groupEl.dataset.termGroup;
  const cfg = TERM_CONFIG[group];
  if (!cfg) return;
  const btns = groupEl.querySelectorAll('.term-btn[data-setup]');
  const hints = document.querySelectorAll(`[data-setup-hint="${group}"]`);
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      const withSetup = btn.dataset.setup === '1';
      termState[group] = withSetup;
      btns.forEach(b => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      const text = withSetup ? cfg.m2m : cfg.waived;
      hints.forEach(el => { el.textContent = text; });
    });
  });
});

/* =========== Triggers =========== */
pgBtns.forEach(b => b.addEventListener('click', () => {
  goTo(parseInt(b.dataset.idx,10));
  setMobileMenuOpen(false);
}));
pgPrev.addEventListener('click', () => goTo(current-1));
pgNext.addEventListener('click', () => goTo(current+1));
if (mobileMenuBtn) {
  mobileMenuBtn.addEventListener('click', () => setMobileMenuOpen(!menuIsOpen()));
}
// Tap or click outside the menu to close it.
document.addEventListener('click', e => {
  if (menuIsOpen() && !e.target.closest('#pager, #mobileMenuBtn')) setMobileMenuOpen(false);
});

document.querySelectorAll('.p-cta[data-plan]').forEach(el => {
  el.addEventListener('click', () => {
    const plan = el.dataset.plan;
    if (!plan || !PLAN_NAMES[plan]) return;
    const group = el.dataset.termGroup;
    const includeSetup = Boolean(group && termState[group]);
    const suffix = group ? (includeSetup ? ' (Month-to-Month)' : ' (3+ Mo Term)') : '';
    openCheckoutModal('Checkout: ' + PLAN_NAMES[plan] + suffix);
    startEmbeddedCheckout(plan, includeSetup);
  });
});

document.querySelectorAll('[data-goto]').forEach(el => {
  el.addEventListener('click', () => {
    const raw = (el.dataset.goto || '').trim().toLowerCase();
    const bySlug = SLUGS.indexOf(raw);
    const target = bySlug >= 0 ? bySlug : parseInt(raw, 10);
    if (!Number.isNaN(target) && target >= 0) goTo(target);
    setMobileMenuOpen(false);
  });
});

document.querySelectorAll('[data-quote-plan]').forEach(el => {
  el.addEventListener('click', () => {
    const wanted = el.dataset.quotePlan;
    const sel = document.getElementById('f-plan');
    if (sel && wanted) {
      const opt = Array.from(sel.options).find(o => o.value === wanted);
      if (opt) sel.value = opt.value;
    }
    goTo(SLUGS.indexOf('contact'));
    setMobileMenuOpen(false);
  });
});

// Skip link: jump to the active section.
document.querySelector('.skip-link')?.addEventListener('click', e => {
  e.preventDefault();
  pages[current].focus();
});

/* =========== Keyboard =========== */
// Scrolling keys (arrows up/down, Page Up/Down, Space) are left alone so long sections scroll natively.
// 1-8 jump to a section; Left/Right step through sections.
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (checkoutIsOpen()) { closeCheckoutModal(); return; }
    if (menuIsOpen()) { setMobileMenuOpen(false); mobileMenuBtn && mobileMenuBtn.focus(); }
    return;
  }
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (checkoutIsOpen()) return;
  const t = e.target;
  if (t.closest && t.closest('input,textarea,select,[contenteditable="true"]')) return;
  if (/^[1-8]$/.test(e.key)) { goTo(parseInt(e.key,10)-1); return; }
  if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !(t.closest && t.closest('.pricing-grid,.care-grid'))) {
    e.preventDefault();
    goTo(current + (e.key === 'ArrowRight' ? 1 : -1));
  }
});

// Note: we intentionally do NOT change sections on scroll or swipe. Scrolling only scrolls the active section.

/* =========== Contact form =========== */
const contactForm = document.getElementById('contactForm');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const REQUIRED = [
  {id:'f-name',  empty:'Please enter your name.'},
  {id:'f-biz',   empty:'Please enter your business name.'},
  {id:'f-email', empty:'Please enter your email address.', invalid:'Enter a valid email address, like you@example.com.'},
];

function buildEmailBody(data){
  return [
    `Name: ${data.name || ''}`,
    `Business: ${data.biz || ''}`,
    `Email: ${data.email || ''}`,
    `Phone: ${data.phone || ''}`,
    `Plan: ${data.plan || ''}`,
    '',
    (data.message || '').trim()
  ].join('\n');
}
function mailtoLink(data){
  const subject = encodeURIComponent(`New WaldronHQ inquiry: ${data.biz || data.name || 'WIN'}`);
  return `mailto:${CONTACT_EMAIL_TO}?subject=${subject}&body=${encodeURIComponent(buildEmailBody(data))}`;
}

function setFieldError(id, message){
  const el = document.getElementById(id);
  const field = el.closest('.field');
  let err = field.querySelector('.field-error');
  if (message) {
    if (!err) {
      err = document.createElement('p');
      err.className = 'field-error';
      err.id = id + '-err';
      field.appendChild(err);
    }
    err.textContent = message;
    el.setAttribute('aria-invalid', 'true');
    el.setAttribute('aria-describedby', err.id);
  } else {
    if (err) err.remove();
    el.removeAttribute('aria-invalid');
    el.removeAttribute('aria-describedby');
  }
}
function validateField(r){
  const v = document.getElementById(r.id).value.trim();
  let msg = '';
  if (!v) msg = r.empty;
  else if (r.id === 'f-email' && !EMAIL_RE.test(v)) msg = r.invalid;
  setFieldError(r.id, msg);
  return !msg;
}
function formAlert(message, mailtoData){
  let node = document.getElementById('formError');
  if (!node) {
    node = document.createElement('div');
    node.id = 'formError';
    node.className = 'form-error';
    node.setAttribute('role', 'alert');
    contactForm.querySelector('.submit').insertAdjacentElement('afterend', node);
  }
  node.textContent = '';
  node.hidden = !message;
  if (!message) return;
  const b = document.createElement('b');
  b.textContent = message;
  node.append(b);
  if (mailtoData) {
    node.append(' Please try again, or email us directly at ');
    const a = document.createElement('a');
    a.href = mailtoLink(mailtoData);
    a.textContent = CONTACT_EMAIL_TO;
    node.append(a, '.');
  }
}
function showSuccess(){
  contactForm.querySelectorAll(':scope > .field, :scope > .hp, :scope > .submit, #formError').forEach(el => { el.hidden = true; });
  const node = document.getElementById('formSuccess');
  node.classList.add('show');
  node.setAttribute('tabindex', '-1');
  node.focus();
}
function resetContactForm(){
  contactForm.reset();
  REQUIRED.forEach(r => setFieldError(r.id, ''));
  formAlert('');
  contactForm.querySelectorAll(':scope > .field, :scope > .hp, :scope > .submit').forEach(el => { el.hidden = false; });
  const node = document.getElementById('formSuccess');
  node.classList.remove('show');
  document.getElementById('f-name').focus();
}
document.getElementById('formResetBtn')?.addEventListener('click', resetContactForm);

REQUIRED.forEach(r => {
  const el = document.getElementById(r.id);
  el.addEventListener('input', () => { if (el.getAttribute('aria-invalid') === 'true') validateField(r); });
  el.addEventListener('blur', () => { if (el.value.trim()) validateField(r); });
});

contactForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  formAlert('');
  const results = REQUIRED.map(r => [r, validateField(r)]);
  const firstBad = results.find(([, ok]) => !ok);
  if (firstBad) {
    formAlert('Please fix the highlighted fields.');
    document.getElementById(firstBad[0].id).focus();
    return;
  }
  const fd = new FormData(contactForm);
  const data = Object.fromEntries(fd.entries());
  const btn = contactForm.querySelector('.submit');
  const btnLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Sending…';
  fd.set('_subject', 'New WaldronHQ inquiry');
  fd.set('_replyto', (data.email || '').trim());
  // The _gotcha honeypot is included from the hidden field (left empty by real users).
  try {
    const res = await fetch(CONTACT_FORM_ENDPOINT, { method:'POST', headers:{'Accept':'application/json'}, body: fd });
    if (!res.ok) throw new Error('Bad response: ' + res.status);
    showSuccess();
  } catch(err) {
    formAlert('Sorry, your message didn’t go through.', data);
  } finally {
    btn.disabled = false;
    btn.textContent = btnLabel;
  }
});

/* =========== Dotted Earth globe (canvas 2D) ===========
   Land is a dot lattice sampled from a 0.5° land mask (Natural Earth 50m, public domain),
   run-length encoded in globe-land.js. The sphere (ocean shading, day/night terminator,
   atmosphere rim + halo) is pre-rendered once per resize; each frame only draws the dots,
   graticule, arcs and cities. */
(function initGlobe(){
  const canvas = document.getElementById('globeCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, R = 0, cx = 0, cy = 0, DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  let pageActive = true, inView = true, tabVisible = !document.hidden;
  let active = false;
  let rafId = null;
  let spawnInterval = null;

  // Camera orientation
  const TILT = 0.36; // ~21 deg
  const START_YAW = 1.25;
  let yaw = START_YAW;    // starts centered near the Americas (Cleveland hub); auto-rotates west->east

  // Sun direction in camera space (x right, y up, z toward viewer): upper-left, in front.
  const SUN = (() => { const v=[-0.62, 0.38, 0.69], n=Math.hypot(v[0],v[1],v[2]); return [v[0]/n, v[1]/n, v[2]/n]; })();

  // Brand palette
  const NAVY = [10, 22, 40];
  const BLUE = [30, 111, 255];
  const COL = {
    grid: 'rgba(10, 22, 40, 0.07)',
    gridStrong: 'rgba(10, 22, 40, 0.14)',
    arc: 'rgba(30, 111, 255, 1)',
    arcGlow: 'rgba(30, 111, 255, 0.35)',
    label: 'rgba(10, 22, 40, 0.85)',
    labelDim: 'rgba(10, 22, 40, 0.45)',
  };

  function latLonToUnit(lat, lon){
    const phi = lat*Math.PI/180, th = lon*Math.PI/180;
    return [Math.cos(phi)*Math.sin(th), Math.sin(phi), Math.cos(phi)*Math.cos(th)];
  }

  // Cities (precomputed unit vectors so drawCities does zero trig per frame)
  const cities = [
    {n:'New York', lat:40.7, lon:-74.0, s:1.15},
    {n:'San Francisco', lat:37.8, lon:-122.4, s:1.05},
    {n:'Mexico City', lat:19.4, lon:-99.1, s:0.95},
    {n:'São Paulo', lat:-23.5, lon:-46.6, s:1.0},
    {n:'London', lat:51.5, lon:-0.1, s:1.15},
    {n:'Paris', lat:48.9, lon:2.3, s:0.95},
    {n:'Cairo', lat:30.0, lon:31.2, s:0.95},
    {n:'Lagos', lat:6.5, lon:3.4, s:0.9},
    {n:'Johannesburg', lat:-26.2, lon:28.0, s:0.9},
    {n:'Dubai', lat:25.2, lon:55.3, s:0.95},
    {n:'Mumbai', lat:19.1, lon:72.9, s:0.95},
    {n:'Singapore', lat:1.35, lon:103.8, s:0.95},
    {n:'Shanghai', lat:31.2, lon:121.5, s:1.0},
    {n:'Tokyo', lat:35.7, lon:139.7, s:1.15},
    {n:'Sydney', lat:-33.9, lon:151.2, s:0.95},
  ].map(c => Object.assign(c, { u: latLonToUnit(c.lat, c.lon) }));

  // Precomputed graticule unit-vector polylines (eliminates ~2,200 trig calls per frame)
  const GRID_PARALLELS = [];
  for (let lat = -60; lat <= 60; lat += 30) {
    const pts = [];
    for (let lon = -180; lon <= 180; lon += 10) {
      const u = latLonToUnit(lat, lon);
      pts.push(u[0], u[1], u[2]);
    }
    GRID_PARALLELS.push({ strong: lat === 0, pts: new Float32Array(pts) });
  }
  const GRID_MERIDIANS = [];
  for (let lon = -180; lon < 180; lon += 30) {
    const pts = [];
    for (let lat = -80; lat <= 80; lat += 10) {
      const u = latLonToUnit(lat, lon);
      pts.push(u[0], u[1], u[2]);
    }
    GRID_MERIDIANS.push(new Float32Array(pts));
  }

  /* ---- Land mask: decode run-length bitmap (alternating sea/land runs, varint, base64) ---- */
  let mask = null, MW = 0, MH = 0;
  function decodeMask(){
    const L = window.WIN_LAND;
    if (!L) return false;
    MW = L.w; MH = L.h;
    const bin = atob(L.rle);
    mask = new Uint8Array(MW * MH);
    let pos = 0, i = 0, v = 0;
    while (i < bin.length && pos < mask.length){
      let n = 0, shift = 0, b;
      do { b = bin.charCodeAt(i++); n |= (b & 127) << shift; shift += 7; } while (b & 128);
      if (v) mask.fill(1, pos, Math.min(mask.length, pos + n));
      pos += n; v ^= 1;
    }
    return true;
  }
  function isLand(lat, lon){
    let x = Math.floor((lon + 180) / 360 * MW) % MW; if (x < 0) x += MW;
    let y = Math.floor((90 - lat) / 180 * MH); y = y < 0 ? 0 : y >= MH ? MH - 1 : y;
    return mask[y * MW + x] === 1;
  }

  // Land dots: latitude rows with equal arc spacing (hex-ish stagger), kept only where land.
  let dots = null, nDots = 0;
  function buildDots(spacingPx){
    if (!mask && !decodeMask()) { dots = new Float32Array(0); nDots = 0; return; }
    const step = spacingPx / R;               // radians between dots
    const rows = Math.round(Math.PI / step);
    const out = [];
    for (let r = 0; r <= rows; r++){
      const phi = -Math.PI/2 + (r / rows) * Math.PI;
      const lat = phi * 180 / Math.PI;
      const cphi = Math.cos(phi);
      const cnt = Math.max(1, Math.round(2 * Math.PI * cphi / step));
      const off = (r & 1) ? 0.5 : 0;
      for (let k = 0; k < cnt; k++){
        const lon = ((k + off) / cnt) * 360 - 180;
        if (!isLand(lat, lon)) continue;
        const th = lon * Math.PI / 180;
        out.push(cphi * Math.sin(th), Math.sin(phi), cphi * Math.cos(th));
      }
    }
    dots = new Float32Array(out);
    nDots = dots.length / 3;
  }

  /* ---- Pre-rendered sphere: ocean shading, terminator, atmosphere ---- */
  let sphere = null;
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function buildSphere(){
    // Smooth gradients, so shade at half device resolution (4x fewer pixels) and upscale; a crisp rim stroke is drawn per frame.
    const SC = 0.5;
    const S = Math.max(2, Math.round(W * DPR * SC));
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const img = g.createImageData(S, S);
    const d = img.data;
    const half = S / 2, Rp = R * DPR * SC, haloR = Math.min(half, Rp * 1.14);
    // Day -> twilight -> night ocean colours (kept in the site's cool blue/navy family)
    const DAY = [228, 238, 254], TWI = [204, 219, 247], NIGHT = [112, 136, 190];
    for (let py = 0; py < S; py++){
      for (let px = 0; px < S; px++){
        const x = (px + 0.5 - half) / Rp, y = (half - (py + 0.5)) / Rp;
        const r2 = x*x + y*y, r = Math.sqrt(r2);
        const o = (py * S + px) * 4;
        if (r > haloR / Rp) continue;
        if (r <= 1.0 + 1/Rp){
          const nz = Math.sqrt(Math.max(0, 1 - r2));
          const lam = x*SUN[0] + y*SUN[1] + nz*SUN[2];
          const day = smooth(-0.18, 0.42, lam);
          const twi = Math.exp(-Math.pow((lam - 0.02) / 0.16, 2));
          let cr = NIGHT[0] + (DAY[0]-NIGHT[0])*day, cg = NIGHT[1] + (DAY[1]-NIGHT[1])*day, cb = NIGHT[2] + (DAY[2]-NIGHT[2])*day;
          // warm-free twilight band: a slightly more saturated blue along the terminator
          cr += (TWI[0]-cr)*twi*0.55; cg += (TWI[1]-cg)*twi*0.55; cb += (TWI[2]-cb)*twi*0.55;
          // soft sun glint on the ocean
          const rx = 2*lam*x - SUN[0], ry = 2*lam*y - SUN[1], rz = 2*lam*nz - SUN[2];
          const spec = Math.pow(Math.max(0, rz), 60) * 0.55 * day;
          cr += (255-cr)*spec; cg += (255-cg)*spec; cb += (255-cb)*spec;
          // atmosphere: fresnel rim in brand blue, stronger on the lit side
          const fres = Math.pow(1 - nz, 2.6);
          const rim = fres * (0.18 + 0.5 * day);
          cr += (BLUE[0]-cr)*rim*0.8; cg += (BLUE[1]-cg)*rim*0.8; cb += (BLUE[2]-cb)*rim*0.8;
          // edge anti-aliasing
          const cov = Math.max(0, Math.min(1, (1 - r) * Rp + 0.5));
          d[o] = cr; d[o+1] = cg; d[o+2] = cb; d[o+3] = 255 * cov;
          if (cov < 1){ // blend halo underneath at the edge
            const hh = 0.20 * (0.35 + 0.65 * day);
            const ha = hh * (1 - cov);
            const a = d[o+3]/255 + ha * (1 - d[o+3]/255);
            d[o] = (cr*cov + BLUE[0]*ha*(1-cov)) / (cov + ha*(1-cov));
            d[o+1] = (cg*cov + BLUE[1]*ha*(1-cov)) / (cov + ha*(1-cov));
            d[o+2] = (cb*cov + BLUE[2]*ha*(1-cov)) / (cov + ha*(1-cov));
            d[o+3] = 255 * a;
          }
        } else {
          // outer halo
          const t = (r - 1) / (haloR / Rp - 1);
          const lam = x*SUN[0] + y*SUN[1];
          const lit = smooth(-0.6, 0.7, lam / r);
          const a = 0.22 * Math.pow(1 - t, 2.6) * (0.3 + 0.7 * lit);
          d[o] = BLUE[0]; d[o+1] = BLUE[1]; d[o+2] = BLUE[2]; d[o+3] = 255 * a;
        }
      }
    }
    g.putImageData(img, 0, 0);
    sphere = c;
  }

  /* ---- Math helpers ---- */
  function slerp(a, b, t){
    const dot = Math.max(-1, Math.min(1, a[0]*b[0]+a[1]*b[1]+a[2]*b[2]));
    const om = Math.acos(dot);
    if (om < 1e-6) return a.slice();
    const s = Math.sin(om);
    const k1 = Math.sin((1-t)*om)/s, k2 = Math.sin(t*om)/s;
    return [a[0]*k1+b[0]*k2, a[1]*k1+b[1]*k2, a[2]*k1+b[2]*k2];
  }
  let cosY = 1, sinY = 0, cosT = Math.cos(TILT), sinT = Math.sin(TILT);
  function setCamera(){ cosY = Math.cos(yaw); sinY = Math.sin(yaw); }

  // Active flying arcs (3D path points precomputed once per arc spawn — zero slerp per frame)
  const ARC_STEPS = 32;
  const hub = {n:'Cleveland', lat:41.4, lon:-81.8, u: latLonToUnit(41.4, -81.8)};
  const partners = cities;
  const arcs = [];
  function spawnArc(){
    const to = partners[Math.floor(Math.random()*partners.length)];
    const pts = new Float32Array((ARC_STEPS + 1) * 3);
    for (let i = 0; i <= ARC_STEPS; i++) {
      const u = i / ARC_STEPS;
      const p = slerp(hub.u, to.u, u);
      const scale = 1 + Math.sin(u * Math.PI) * 0.25;
      pts[i*3] = p[0] * scale;
      pts[i*3+1] = p[1] * scale;
      pts[i*3+2] = p[2] * scale;
    }
    arcs.push({
      pts,
      t0: performance.now(),
      dur: 2200 + Math.random()*1500,
    });
    if (arcs.length > 6) arcs.shift();
  }
  // Respect prefers-reduced-motion: draw a single static frame (no rotation or flying arcs).
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const globeModeLabel = document.getElementById('globeModeLabel');
  if (reduceMotion && globeModeLabel) globeModeLabel.textContent = 'STATIC VIEW';
  if (reduceMotion && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (W && H) drawScene(); });
  }

  let needsBuild = true;
  function resize(){
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    const rect = canvas.getBoundingClientRect();
    W = rect.width; H = rect.height;
    if (!W || !H) return;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
    cx = W/2; cy = H/2;
    R = Math.min(W, H) * 0.44;
    needsBuild = true;
  }
  window.addEventListener('resize', () => { resize(); if (reduceMotion) drawScene(); });
  resize();

  function strokePolyline(pts){
    let started = false;
    for (let i = 0; i < pts.length; i += 3){
      const ux = pts[i], uy = pts[i+1], uz = pts[i+2];
      const z = -ux*sinY + uz*cosY;
      const z2 = uy*sinT + z*cosT;
      if (z2 > -0.02){
        const px = cx + (ux*cosY + uz*sinY)*R;
        const py = cy - (uy*cosT - z*sinT)*R;
        if (!started){ ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      } else {
        started = false;
      }
    }
  }

  function drawGrid(){
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.clip();
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = COL.grid;
    ctx.beginPath();
    for (let i = 0; i < GRID_PARALLELS.length; i++){
      if (!GRID_PARALLELS[i].strong) strokePolyline(GRID_PARALLELS[i].pts);
    }
    for (let i = 0; i < GRID_MERIDIANS.length; i++){
      strokePolyline(GRID_MERIDIANS[i]);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < GRID_PARALLELS.length; i++){
      if (GRID_PARALLELS[i].strong) strokePolyline(GRID_PARALLELS[i].pts);
    }
    ctx.strokeStyle = COL.gridStrong;
    ctx.stroke();
    ctx.restore();
  }

  // Land dots: 4 opacity buckets + hardware Math.sqrt + precomputed fill strings (5x faster per frame).
  const NB = 4;
  const DAY_STYLES = Array.from({length: NB}, (_, i) => `rgba(${NAVY[0]},${NAVY[1]},${NAVY[2]},${(0.26 + 0.64 * ((i + 0.5) / NB)).toFixed(3)})`);
  const NIGHT_STYLES = Array.from({length: NB}, (_, i) => `rgba(206,226,255,${(0.22 + 0.56 * ((i + 0.5) / NB)).toFixed(3)})`);
  const dayPaths = new Array(NB), nightPaths = new Array(NB);
  function drawLand(){
    if (!dots) return;
    const baseR = Math.max(1.0, R / 178);
    for (let i = 0; i < NB; i++){ dayPaths[i] = new Path2D(); nightPaths[i] = new Path2D(); }
    for (let i = 0; i < nDots; i++){
      const o = i * 3;
      const ux = dots[o], uy = dots[o+1], uz = dots[o+2];
      const z = -ux*sinY + uz*cosY;
      const z2 = uy*sinT + z*cosT;
      if (z2 <= 0.01) continue;
      const x = ux*cosY + uz*sinY;
      const y2 = uy*cosT - z*sinT;
      const lam = x*SUN[0] + y2*SUN[1] + z2*SUN[2];
      const day = smooth(-0.12, 0.38, lam);
      const depth = Math.sqrt(z2);
      const rad = baseR * (0.48 + 0.72 * depth);
      const px = cx + x*R, py = cy - y2*R;
      if (day > 0.5){
        const a = Math.min(NB-1, Math.max(0, Math.floor(((day - 0.5) * 0.7 + 0.65 * depth * day) * NB)));
        const path = dayPaths[a];
        path.moveTo(px + rad, py); path.arc(px, py, rad, 0, Math.PI*2);
      } else {
        const a = Math.min(NB-1, Math.max(0, Math.floor(depth * (0.45 + 1.1 * day) * NB)));
        const path = nightPaths[a];
        path.moveTo(px + rad, py); path.arc(px, py, rad, 0, Math.PI*2);
      }
    }
    for (let i = 0; i < NB; i++){
      ctx.fillStyle = DAY_STYLES[i];
      ctx.fill(dayPaths[i]);
      ctx.fillStyle = NIGHT_STYLES[i];
      ctx.fill(nightPaths[i]);
    }
  }


  /* ---- Ring text: precomputed glyph unit vectors & tangents (zero trig per glyph per frame) ---- */
  const RING_PHRASE = 'WALDRON INNOVATION NETWORK \u00B7 BUILT FOR REAL REVENUE';
  let ring = null;
  function buildRing(){
    const size = Math.max(8.5, Math.min(11, R * 0.082));
    const font = '600 ' + size.toFixed(1) + 'px "JetBrains Mono", ui-monospace, monospace';
    const stacked = R < 150;
    const defs = stacked
      ? [{t:'WALDRON INNOVATION NETWORK \u00B7', lat:-3,  acc:false}, {t:'BUILT FOR REAL REVENUE', lat:-13, acc:true}]
      : [{t:RING_PHRASE, lat:-9, acc:false}];
    const d = 0.012;
    const builtIdx = RING_PHRASE.indexOf('BUILT');
    const glyphs = [];
    for (const def of defs) {
      const lat = def.lat * Math.PI / 180, cl = Math.cos(lat), sl = Math.sin(lat);
      const cl2 = Math.cos(lat + d), sl2 = Math.sin(lat + d);
      const natural = (size * 0.6 + 0.8) / (R * cl);
      const step = Math.max(natural, 1.85 / 53);
      const len = def.t.length;
      const copies = len * step * 2 <= 2 * Math.PI * 0.92 ? 2 : 1;
      const th0 = -START_YAW - (len - 1) * step / 2;
      const invE = 1 / (cl * d), invN = 1 / d;
      for (let c = 0; c < copies; c++){
        for (let k = 0; k < len; k++){
          const ch = def.t.charAt(k);
          if (ch === ' ') continue;
          const th = th0 + c * Math.PI + k * step;
          const s = Math.sin(th), co = Math.cos(th);
          const sE = Math.sin(th + d), coE = Math.cos(th + d);
          glyphs.push({
            ch,
            u0x: s*cl, u0y: sl, u0z: co*cl,
            eDx: (sE - s)*cl*invE, eDz: (coE - co)*cl*invE,
            nDx: s*(cl2 - cl)*invN, nDy: (sl2 - sl)*invN, nDz: co*(cl2 - cl)*invN,
            color: (def.acc || (def.t === RING_PHRASE && k >= builtIdx)) ? '#1a62e8' : '#0a1628',
          });
        }
      }
    }
    ring = { font, glyphs };
  }
  function drawRingText(){
    if (!ring) return;
    ctx.save();
    ctx.font = ring.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(255,255,255,0.82)';
    const glyphs = ring.glyphs;
    for (let i = 0; i < glyphs.length; i++){
      const g = glyphs[i];
      const z = -g.u0x*sinY + g.u0z*cosY;
      const z2 = g.u0y*sinT + z*cosT;
      if (z2 < 0.12) continue;
      const x = g.u0x*cosY + g.u0z*sinY;
      const y2 = g.u0y*cosT - z*sinT;
      const px = cx + x*R, py = cy - y2*R;

      const ex = g.eDx*cosY + g.eDz*sinY;
      const ez = -g.eDx*sinY + g.eDz*cosY;
      const ey = ez*sinT;

      const nx = g.nDx*cosY + g.nDz*sinY;
      const nz = -g.nDx*sinY + g.nDz*cosY;
      const ny = -(g.nDy*cosT - nz*sinT);

      ctx.setTransform(DPR*ex, DPR*ey, -DPR*nx, -DPR*ny, DPR*px, DPR*py);
      ctx.globalAlpha = smooth(0.12, 0.5, z2) * 0.92;
      ctx.strokeText(g.ch, 0, 0);
      ctx.fillStyle = g.color;
      ctx.fillText(g.ch, 0, 0);
    }
    ctx.restore();
  }

  function drawCities(now){
    ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
    const minSize = R < 150 ? 1.1 : 0.9;
    for (let i = 0; i < cities.length; i++){
      const c = cities[i], u = c.u;
      const z = -u[0]*sinY + u[2]*cosY;
      const z2 = u[1]*sinT + z*cosT;
      if (z2 <= 0.05) continue;
      const px = cx + (u[0]*cosY + u[2]*sinY)*R;
      const py = cy - (u[1]*cosT - z*sinT)*R;
      const alpha = Math.min(1, 0.4 + z2);
      ctx.fillStyle = `rgba(30,111,255,${(alpha*0.18).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = `rgba(10,22,40,${alpha.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(px, py, 1.8*c.s, 0, Math.PI*2); ctx.fill();
      if (z2 > 0.25 && c.s >= minSize){
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
        ctx.strokeText(c.n, px + 6, py - 4);
        ctx.fillStyle = z2 > 0.6 ? COL.label : COL.labelDim;
        ctx.fillText(c.n, px + 6, py - 4);
      }
    }
    const hu = hub.u;
    const hz = -hu[0]*sinY + hu[2]*cosY;
    const hz2 = hu[1]*sinT + hz*cosT;
    if (hz2 > 0){
      const hpx = cx + (hu[0]*cosY + hu[2]*sinY)*R;
      const hpy = cy - (hu[1]*cosT - hz*sinT)*R;
      const pulse = reduceMotion ? 0.5 : 0.5 + 0.5*Math.sin(now/500);
      ctx.fillStyle = `rgba(30,111,255,${(0.15 + pulse*0.2).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(hpx, hpy, 6 + pulse*4, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = '#1E6FFF';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(hpx, hpy, 4, 0, Math.PI*2); ctx.stroke();
      ctx.fillStyle = '#1E6FFF';
      ctx.beginPath(); ctx.arc(hpx, hpy, 1.8, 0, Math.PI*2); ctx.fill();
    }
  }

  function drawArcs(now){
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let a = 0; a < arcs.length; a++){
      const arc = arcs[a];
      const t = Math.min(1, (now - arc.t0)/arc.dur);
      const startIdx = Math.max(0, Math.floor((t - 0.4) * ARC_STEPS));
      const endIdx = Math.min(ARC_STEPS, Math.ceil(t * ARC_STEPS));
      const pts = arc.pts;

      const path = new Path2D();
      let moved = false, headX = 0, headY = 0, headZ = -1;
      for (let i = startIdx; i <= endIdx; i++){
        const o = i * 3;
        const ux = pts[o], uy = pts[o+1], uz = pts[o+2];
        const z = -ux*sinY + uz*cosY;
        const z2 = uy*sinT + z*cosT;
        if (z2 < -0.2) { moved = false; continue; }
        const px = cx + (ux*cosY + uz*sinY)*R;
        const py = cy - (uy*cosT - z*sinT)*R;
        if (!moved){ path.moveTo(px, py); moved = true; }
        else path.lineTo(px, py);
        if (i === endIdx) { headX = px; headY = py; headZ = z2; }
      }

      ctx.strokeStyle = COL.arcGlow;
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = Math.max(0, Math.min(1, 0.5 * (1 - Math.max(0, t-0.85)*6)));
      ctx.stroke(path);

      ctx.strokeStyle = COL.arc;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = Math.max(0, Math.min(1, 1 - Math.max(0, t-0.9)*10));
      ctx.stroke(path);
      ctx.globalAlpha = 1;

      if (t > 0 && t < 1 && headZ > -0.1){
        ctx.fillStyle = 'rgba(30,111,255,0.28)';
        ctx.beginPath(); ctx.arc(headX, headY, 5, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#1E6FFF';
        ctx.beginPath(); ctx.arc(headX, headY, 2, 0, Math.PI*2); ctx.fill();
      }
    }
    for (let i=arcs.length-1;i>=0;i--){
      if ((now - arcs[i].t0) > arcs[i].dur + 100) arcs.splice(i,1);
    }
  }

  function drawScene(now){
    if (!W || !H) return;
    const t = now || performance.now();
    if (needsBuild){
      buildSphere();
      buildDots(Math.max(5.2, R / 35));
      buildRing();
      needsBuild = false;
    }
    setCamera();
    ctx.clearRect(0,0,W,H);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sphere, 0, 0, W, H);
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2);
    ctx.strokeStyle = 'rgba(26, 98, 232, 0.28)'; ctx.lineWidth = 1; ctx.stroke();
    drawGrid();
    drawLand();
    drawArcs(t);
    drawRingText();
    drawCities(t);
  }

  // Cap globe redraw to ~30fps: silky smooth at slow 0.08 rad/s rotation with 50-75% less CPU/GPU load on 60-120Hz screens.
  let last = performance.now();
  let lastDraw = 0;
  function frame(now){
    rafId = null;
    if (!active) return;
    if (!reduceMotion && lastDraw && (now - lastDraw) < 31) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    const dt = Math.min(0.1, (now - last)/1000);
    last = now;
    lastDraw = now;
    if (!reduceMotion) yaw += dt * 0.08;
    drawScene(now);
    if (!reduceMotion) rafId = requestAnimationFrame(frame);
  }

  // Run only while Home is showing, the globe is in the viewport, and the tab is visible.
  let spawnTimers = [];
  function update(){
    const next = pageActive && inView && tabVisible;
    if (next === active) return;
    active = next;
    if (active){
      last = performance.now();
      if (!reduceMotion && !spawnInterval){
        if (!arcs.length) {
          for (let i=0;i<4;i++) spawnTimers.push(setTimeout(spawnArc, i*400));
        }
        spawnInterval = setInterval(spawnArc, 900);
      }
      if (!rafId) rafId = requestAnimationFrame(frame);
    } else {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      spawnTimers.forEach(id => clearTimeout(id));
      spawnTimers = [];
      if (spawnInterval) clearInterval(spawnInterval);
      spawnInterval = null;
    }
  }
  function setActive(on){ pageActive = !!on; update(); }

  document.addEventListener('visibilitychange', () => { tabVisible = !document.hidden; update(); });
  if ('IntersectionObserver' in window){
    inView = false;
    new IntersectionObserver((entries) => {
      for (const e of entries) inView = e.isIntersecting;
      update();
    }).observe(canvas);
  }

  globeControls = { setActive };
  setActive(current === 0);
})();
