const Stripe = require('stripe');

function json(res, status, data) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(data));
}

// Plan catalog: env var name takes priority; optional fallbackPriceId or inline fallbackPriceData keeps checkout working out of the box.
const PLANS = {
  Starter: { env: 'STRIPE_PRICE_BUILD_STARTER_ONETIME' },
  Growth: { env: 'STRIPE_PRICE_BUILD_GROWTH_ONETIME' },
  BackendGrowth: { env: 'STRIPE_PRICE_BACKEND_GROWTH_ONETIME' },
  HostingHandsOff: {
    env: 'STRIPE_PRICE_HOSTING_HANDSOFF_MONTHLY',
    fallbackPriceId: 'price_1TUqlB2KV2wDniiLT5X8j83D',
  },
  HostingSmallBusiness: {
    env: 'STRIPE_PRICE_HOSTING_SMALLBUSINESS_MONTHLY',
    fallbackPriceId: 'price_1TUqlC2KV2wDniiLZp48cWw3',
  },
  HostingEcommerce: {
    env: 'STRIPE_PRICE_HOSTING_ECOMMERCE_MONTHLY',
    fallbackPriceId: 'price_1TUqwL2KV2wDniiLoboCts6d',
  },
  AIStarter: {
    env: 'STRIPE_PRICE_AI_STARTER_MONTHLY',
    returnPath: '/ai-services',
    subscription: true,
    allowSetupFee: true,
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 12900,
      recurring: { interval: 'month' },
      product_data: {
        name: 'AI Receptionist — Starter',
        description: '24/7 AI call answering, FAQs, message & lead summaries by text and email, urgent-call transfer, 1 business number, 250 call minutes/month included ($0.40/min overage).',
      },
    },
  },
  AIBusiness: {
    env: 'STRIPE_PRICE_AI_BUSINESS_MONTHLY',
    returnPath: '/ai-services',
    subscription: true,
    allowSetupFee: true,
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 24900,
      recurring: { interval: 'month' },
      product_data: {
        name: 'AI Receptionist — Business',
        description: 'Everything in Starter plus Google Calendar/Calendly booking, structured lead capture, optional call recordings & transcripts, script adjustments, 750 call minutes/month included ($0.40/min overage).',
      },
    },
  },
  AIGrowth: {
    env: 'STRIPE_PRICE_AI_GROWTH_MONTHLY',
    returnPath: '/ai-services',
    subscription: true,
    allowSetupFee: true,
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 37900,
      recurring: { interval: 'month' },
      product_data: {
        name: 'AI Receptionist — Growth',
        description: 'Everything in Business plus up to 3 numbers or locations, custom routing & call-flow setup, 2,000 call minutes/month included ($0.40/min overage).',
      },
    },
  },
};

const AI_SETUP_FEE = {
  env: 'STRIPE_PRICE_AI_SETUP_ONETIME',
  fallbackPriceData: {
    currency: 'usd',
    unit_amount: 29900,
    product_data: {
      name: 'AI Receptionist — One-Time Setup',
      description: 'Discovery call, script writing, receptionist build & testing, and call-forwarding setup (month-to-month option; waived with 3+ month commitment).',
    },
  },
};

// return_url is built from this fixed allowlist, never from request headers or env vars.
const RETURN_ORIGINS = ['https://waldronhq.com', 'https://www.waldronhq.com'];
const DEFAULT_RETURN_ORIGIN = 'https://waldronhq.com';

// Only our own pages may start checkout. Browsers always send Origin on a cross-origin or same-origin POST fetch,
// so a missing or foreign Origin (curl, another site) is refused.
function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.host;
  } catch (e) {
    return false;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST');
    return json(res, 405, { error: 'Method not allowed' });
  }
  if (!isSameOrigin(req)) return json(res, 403, { error: 'Forbidden' });

  // Reading req.body throws on malformed JSON, which is the caller's mistake (400), not a server fault.
  let plan, includeSetup = false;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    plan = body && body.plan;
    includeSetup = Boolean(body && body.includeSetup);
  } catch (e) {
    return json(res, 400, { error: 'Invalid request' });
  }
  const cfg = typeof plan === 'string' && Object.prototype.hasOwnProperty.call(PLANS, plan) ? PLANS[plan] : null;
  if (!cfg) return json(res, 400, { error: 'Invalid plan' });

  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) throw new Error('STRIPE_SECRET_KEY is not configured');

    const stripe = new Stripe(secretKey, { apiVersion: '2026-04-22.dahlia' });
    const appUrl = RETURN_ORIGINS.includes(req.headers.origin) ? req.headers.origin : DEFAULT_RETURN_ORIGIN;
    const returnPath = cfg.returnPath || '/';

    const priceId = (process.env[cfg.env] || '').trim() || cfg.fallbackPriceId || '';
    let isSubscription;
    const lineItems = [];

    if (priceId) {
      const price = await stripe.prices.retrieve(priceId);
      isSubscription = Boolean(price.recurring);
      lineItems.push({ price: priceId, quantity: 1 });
    } else if (cfg.fallbackPriceData) {
      isSubscription = Boolean(cfg.subscription || cfg.fallbackPriceData.recurring);
      lineItems.push({ price_data: cfg.fallbackPriceData, quantity: 1 });
    } else {
      throw new Error('Checkout is not configured for plan ' + plan);
    }

    const withSetup = Boolean(cfg.allowSetupFee && includeSetup);
    if (withSetup) {
      const setupPriceId = (process.env[AI_SETUP_FEE.env] || '').trim();
      lineItems.push(setupPriceId ? { price: setupPriceId, quantity: 1 } : { price_data: AI_SETUP_FEE.fallbackPriceData, quantity: 1 });
    }

    const commitment = cfg.allowSetupFee ? (withSetup ? 'month_to_month' : '3mo_setup_waived') : 'standard';
    const submitMessage = cfg.allowSetupFee && !withSetup
      ? 'Setup fee ($299) waived with a 3-month minimum term. By paying, you agree to our [Terms of Service](https://waldronhq.com/terms).'
      : 'By paying, you agree to our [Terms of Service](https://waldronhq.com/terms).';

    const session = await stripe.checkout.sessions.create({
      ui_mode: 'embedded_page',
      mode: isSubscription ? 'subscription' : 'payment',
      line_items: lineItems,
      // Card payments finish in place (the page shows a thank-you panel); only redirect-based methods use return_url.
      redirect_on_completion: 'if_required',
      return_url: `${appUrl}${returnPath}?checkout=complete&session_id={CHECKOUT_SESSION_ID}`,
      custom_text: { submit: { message: submitMessage } },
      custom_fields: [
        {
          key: 'businessname',
          label: { type: 'custom', custom: 'Business name' },
          type: 'text',
        },
      ],
      phone_number_collection: { enabled: true },
      ...(isSubscription ? { subscription_data: { metadata: { plan, commitment } } } : { customer_creation: 'always' }),
      metadata: { plan, commitment },
    });

    return json(res, 200, { clientSecret: session.client_secret });
  } catch (err) {
    // Details stay in the server log; callers only get a generic message.
    console.error('create-embedded-checkout-session failed:', err && err.message ? err.message : err);
    return json(res, 500, { error: 'Checkout is unavailable right now.' });
  }
};
