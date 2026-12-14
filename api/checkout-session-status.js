const Stripe = require('stripe');

function json(res, status, data) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(data));
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.host;
  } catch (e) {
    return false;
  }
}

const SESSION_ID_RE = /^cs_(?:live|test)_[A-Za-z0-9]{10,200}$/;

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST');
    return json(res, 405, { error: 'Method not allowed' });
  }
  if (!isSameOrigin(req)) return json(res, 403, { error: 'Forbidden' });

  let sessionId;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    sessionId = body && body.sessionId;
  } catch (e) {
    return json(res, 400, { error: 'Invalid request' });
  }
  if (typeof sessionId !== 'string' || !SESSION_ID_RE.test(sessionId)) {
    return json(res, 400, { error: 'Invalid session' });
  }

  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) throw new Error('Stripe is not configured');

    const stripe = new Stripe(secretKey, { apiVersion: '2026-04-22.dahlia' });
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    return json(res, 200, {
      complete: session.status === 'complete',
      status: session.status,
    });
  } catch (err) {
    console.error('checkout-session-status failed:', err && err.message ? err.message : err);
    return json(res, 500, { error: 'Unable to verify checkout status.' });
  }
};
