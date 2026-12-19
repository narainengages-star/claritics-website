'use strict';
const { PRODUCTS, json, creds, api, parseBody } = require('./lib/rzp');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });
  const c = creds();
  if (!c) return json(500, { error: 'not_configured' });
  const body = parseBody(event);
  const items = body && Array.isArray(body.items) ? body.items : [];
  if (items.length !== 1 || !PRODUCTS[items[0]]) return json(400, { error: 'bad_items' });
  const product = PRODUCTS[items[0]];
  try {
    const r = await api('/orders', {
      method: 'POST',
      body: {
        amount: product.amount,          // set here, never taken from the browser
        currency: product.currency,
        receipt: 'clr_' + Date.now().toString(36),
        notes: { product: items[0] }
      }
    });
    if (!r.ok || !r.data.id) return json(502, { error: 'razorpay_error' });
    return json(200, {
      orderId: r.data.id, amount: r.data.amount, currency: r.data.currency,
      keyId: c.id,                       // the public Key ID only
      mode: c.id.startsWith('rzp_test_') ? 'test' : 'live'
    });
  } catch (e) {
    return json(502, { error: 'unavailable' });
  }
};
