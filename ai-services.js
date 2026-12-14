/* =========== AI Services Embedded Stripe Checkout =========== */
(function initAiCheckout(){
  const STRIPE_PUBLISHABLE_KEY = 'pk_live_51TRFGw2KV2wDniiLUGyRNOGh4WgTJS7Rm0oJSZnJJXmpS96esQNoxfDkdcIyUPPR4GVlFWLq74rJpwCuOwXAacCT00t3lXrUtk';
  const CONTACT_EMAIL_TO = 'waldronhq@gmail.com';
  const PLAN_NAMES = {
    AIStarter: 'AI Receptionist — Starter',
    AIBusiness: 'AI Receptionist — Business',
    AIGrowth: 'AI Receptionist — Growth',
  };

  const checkoutModal = document.getElementById('checkoutModal');
  if (!checkoutModal) return;
  const checkoutCard = checkoutModal.querySelector('.modal-card');
  const checkoutTitle = document.getElementById('checkoutTitle');
  const checkoutSub = document.getElementById('checkoutSub');
  const checkoutBody = document.getElementById('checkoutBody');
  const checkoutDone = document.getElementById('checkoutDone');
  const embeddedMount = document.getElementById('embeddedCheckout');
  const backgroundEls = [
    document.querySelector('.skip-link'),
    document.querySelector('.ai-header'),
    document.getElementById('main'),
    document.querySelector('.ai-footer'),
  ].filter(Boolean);

  let includeSetup = false;
  let embeddedCheckoutInstance = null;
  let checkoutToken = 0;
  let checkoutOpener = null;
  let stripeLoading = null;
  const checkoutIsOpen = () => checkoutModal.classList.contains('show');

  // Billing term toggle: 3+ month commitment (setup waived) vs month-to-month (+$299 setup).
  const termBtns = document.querySelectorAll('.term-btn[data-setup]');
  const setupHints = document.querySelectorAll('[data-setup-hint]');
  termBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      includeSetup = btn.dataset.setup === '1';
      termBtns.forEach(b => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      const text = includeSetup ? '+$299 one-time setup (month-to-month)' : 'Setup fee waived (3+ mo term)';
      setupHints.forEach(el => { el.textContent = text; });
    });
  });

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
    checkoutCard.focus({preventScroll:true});
  }

  function closeCheckoutModal(){
    if (!checkoutIsOpen()) return;
    checkoutToken++;
    checkoutModal.classList.remove('show');
    checkoutModal.setAttribute('aria-hidden', 'true');
    destroyEmbedded();
    backgroundEls.forEach(el => { el.inert = false; });
    const back = checkoutOpener && document.contains(checkoutOpener) ? checkoutOpener : document.getElementById('main');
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

  async function startEmbeddedCheckout(plan){
    const token = checkoutToken;
    const stale = () => token !== checkoutToken;
    checkoutSub.textContent = 'Loading secure checkout…';
    const secretPromise = fetch('/api/create-embedded-checkout-session', {
      method: 'POST',
      headers: {'content-type':'application/json'},
      body: JSON.stringify({ plan, includeSetup, returnPath: '/ai-services' }),
    }).then(async res => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.clientSecret) throw new Error('session');
      return data.clientSecret;
    });
    secretPromise.catch(() => {});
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

  document.querySelectorAll('[data-ai-plan]').forEach(btn => {
    btn.addEventListener('click', () => {
      const plan = btn.dataset.aiPlan;
      if (!plan || !PLAN_NAMES[plan]) return;
      const suffix = includeSetup ? ' (Month-to-Month)' : ' (3+ Mo Term)';
      openCheckoutModal('Checkout: ' + PLAN_NAMES[plan] + suffix);
      startEmbeddedCheckout(plan);
    });
  });

  document.querySelectorAll('[data-checkout-close="1"]').forEach(el => el.addEventListener('click', closeCheckoutModal));

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && checkoutIsOpen()) closeCheckoutModal();
  });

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

  // Verify redirect-based payment return status with Stripe before showing completion.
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
})();
