const Stripe = require('stripe');

function json(res, status, data) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(data));
}

// Plan catalog: Vercel env var takes priority; fallbackPriceId or inline fallbackPriceData keeps checkout working out of the box.
const SETUP_FEES = {
  ai: {
    env: 'STRIPE_PRICE_AI_SETUP_ONETIME',
    amountLabel: '$299',
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 29900,
      product_data: {
        name: 'AI Receptionist — One-Time Setup',
        description: 'Discovery call, script writing, receptionist build & testing, and call-forwarding setup (month-to-month option; waived with 3+ month commitment).',
      },
    },
  },
  reviews: {
    env: 'STRIPE_PRICE_REVIEWS_SETUP_ONETIME',
    amountLabel: '$149',
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 14900,
      product_data: {
        name: 'Follow-Up & Reviews — One-Time Setup',
        description: 'Discovery, SMS/email follow-up sequences, missed-call text-back, and Google review link automation setup (month-to-month option; waived with 3+ month commitment).',
      },
    },
  },
};

const PLANS = {
  // Website Builds & Hosting
  Starter: { env: 'STRIPE_PRICE_BUILD_STARTER_ONETIME', returnHash: '#websites' },
  Growth: { env: 'STRIPE_PRICE_BUILD_GROWTH_ONETIME', returnHash: '#websites' },
  BackendGrowth: { env: 'STRIPE_PRICE_BACKEND_GROWTH_ONETIME', returnHash: '#websites' },
  HostingHandsOff: {
    env: 'STRIPE_PRICE_HOSTING_HANDSOFF_MONTHLY',
    fallbackPriceId: 'price_1TUqlB2KV2wDniiLT5X8j83D',
    returnHash: '#websites',
  },
  HostingSmallBusiness: {
    env: 'STRIPE_PRICE_HOSTING_SMALLBUSINESS_MONTHLY',
    fallbackPriceId: 'price_1TUqlC2KV2wDniiLZp48cWw3',
    returnHash: '#websites',
  },
  HostingEcommerce: {
    env: 'STRIPE_PRICE_HOSTING_ECOMMERCE_MONTHLY',
    fallbackPriceId: 'price_1TUqwL2KV2wDniiLoboCts6d',
    returnHash: '#websites',
  },

  // AI Receptionist
  AIStarter: {
    env: 'STRIPE_PRICE_AI_STARTER_MONTHLY',
    returnHash: '#ai',
    subscription: true,
    setupGroup: 'ai',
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
    returnHash: '#ai',
    subscription: true,
    setupGroup: 'ai',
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
    returnHash: '#ai',
    subscription: true,
    setupGroup: 'ai',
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

  // Business Profile & Local SEO (halved intro pricing)
  GBPTuneup: {
    env: 'STRIPE_PRICE_GBP_TUNEUP_ONETIME',
    returnHash: '#business-profile',
    subscription: false,
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 19900,
      product_data: {
        name: 'Business Profile — One-Time Tune-Up',
        description: 'Full Google Business Profile overhaul: categories, service descriptions, photo optimization, NAP citation audit, and local SEO schema setup.',
      },
    },
  },
  GBPMonthly: {
    env: 'STRIPE_PRICE_GBP_MONTHLY',
    returnHash: '#business-profile',
    subscription: true,
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 9900,
      recurring: { interval: 'month' },
      product_data: {
        name: 'Business Profile — Local SEO Monthly',
        description: 'Ongoing Google Business Profile management, local citation upkeep, monthly Google Maps posts, Q&A updates, and monthly local ranking reports.',
      },
    },
  },
  GBPMulti: {
    env: 'STRIPE_PRICE_GBP_MULTI_MONTHLY',
    returnHash: '#business-profile',
    subscription: true,
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 14900,
      recurring: { interval: 'month' },
      product_data: {
        name: 'Business Profile — Multi-Location & Priority',
        description: 'Everything in Local SEO Monthly for up to 3 locations, priority listing updates, competitor Maps tracking, and monthly growth reviews.',
      },
    },
  },

  // Automated Follow-Up & Google Reviews (halved intro pricing)
  ReviewsStarter: {
    env: 'STRIPE_PRICE_REVIEWS_STARTER_MONTHLY',
    returnHash: '#reviews',
    subscription: true,
    setupGroup: 'reviews',
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 4900,
      recurring: { interval: 'month' },
      product_data: {
        name: 'Follow-Up & Reviews — Starter',
        description: 'Instant SMS/email inquiry acknowledgement plus automated 1-tap Google review requests sent after completed jobs.',
      },
    },
  },
  ReviewsPro: {
    env: 'STRIPE_PRICE_REVIEWS_PRO_MONTHLY',
    returnHash: '#reviews',
    subscription: true,
    setupGroup: 'reviews',
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 7500,
      recurring: { interval: 'month' },
      product_data: {
        name: 'Follow-Up & Reviews — Pro Engine',
        description: 'Everything in Starter plus missed-call text-back, multi-step quote follow-up sequences, review reply templates, and monthly conversion summary.',
      },
    },
  },

  // Workflow & CRM Automation (halved intro pricing)
  CrmStarter: {
    env: 'STRIPE_PRICE_CRM_STARTER_ONETIME',
    returnHash: '#crm',
    subscription: false,
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 24900,
      product_data: {
        name: 'CRM Automation — Starter Pack',
        description: 'Up to 2 connected automations: route website & phone leads straight into your CRM or Google Sheets with instant SMS/email alerts.',
      },
    },
  },
  CrmGrowth: {
    env: 'STRIPE_PRICE_CRM_GROWTH_ONETIME',
    returnHash: '#crm',
    subscription: false,
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 49900,
      product_data: {
        name: 'CRM Automation — Full Ops Pack',
        description: 'Up to 5 connected workflows across your forms, CRM (HubSpot, Jobber, Pipedrive, etc.), calendar reminders, quote follow-ups, and invoice triggers.',
      },
    },
  },
  CrmCustom: {
    env: 'STRIPE_PRICE_CRM_CUSTOM_ONETIME',
    returnHash: '#crm',
    subscription: false,
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 74900,
      product_data: {
        name: 'CRM Automation — Custom Suite',
        description: 'Up to 10 custom multi-step automations, webhooks, and API integrations with failure logging, end-to-end testing, and team walkthrough.',
      },
    },
  },
  CrmRetainer: {
    env: 'STRIPE_PRICE_CRM_RETAINER_MONTHLY',
    returnHash: '#crm',
    subscription: true,
    fallbackPriceData: {
      currency: 'usd',
      unit_amount: 9900,
      recurring: { interval: 'month' },
      product_data: {
        name: 'CRM Automation — Monitoring & Retainer',
        description: 'Ongoing workflow monitoring, webhook/API error fixes, and up to 2 hours/month of automation updates as your tools evolve.',
      },
    },
  },
};

// return_url is built from this fixed allowlist, never from request headers or env vars.
const RETURN_ORIGINS = ['https://waldronhq.com', 'https://www.waldronhq.com'];
const DEFAULT_RETURN_ORIGIN = 'https://waldronhq.com';
const ALLOWED_RETURN_PATHS = ['/', '/ai-services'];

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

  let plan, includeSetup = false, requestedPath = '/';
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    plan = body && body.plan;
    includeSetup = Boolean(body && body.includeSetup);
    if (body && typeof body.returnPath === 'string' && ALLOWED_RETURN_PATHS.includes(body.returnPath)) {
      requestedPath = body.returnPath;
    }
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
    const returnHash = requestedPath === '/' ? (cfg.returnHash || '') : '';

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

    const setupCfg = cfg.setupGroup ? SETUP_FEES[cfg.setupGroup] : null;
    const withSetup = Boolean(setupCfg && includeSetup);
    if (withSetup) {
      const setupPriceId = (process.env[setupCfg.env] || '').trim();
      lineItems.push(setupPriceId ? { price: setupPriceId, quantity: 1 } : { price_data: setupCfg.fallbackPriceData, quantity: 1 });
    }

    const commitment = setupCfg ? (withSetup ? 'month_to_month' : '3mo_setup_waived') : 'standard';
    const submitMessage = setupCfg && !withSetup
      ? `Setup fee (${setupCfg.amountLabel}) waived with a 3-month minimum term. By paying, you agree to our [Terms of Service](https://waldronhq.com/terms).`
      : 'By paying, you agree to our [Terms of Service](https://waldronhq.com/terms).';

    const session = await stripe.checkout.sessions.create({
      ui_mode: 'embedded_page',
      mode: isSubscription ? 'subscription' : 'payment',
      line_items: lineItems,
      redirect_on_completion: 'if_required',
      return_url: `${appUrl}${requestedPath}?checkout=complete&session_id={CHECKOUT_SESSION_ID}${returnHash}`,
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
    console.error('create-embedded-checkout-session failed:', err && err.message ? err.message : err);
    return json(res, 500, { error: 'Checkout is unavailable right now.' });
  }
};
