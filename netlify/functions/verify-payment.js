'use strict';
const { json, creds, api, signatureMatches, isId, parseBody, summarise } = require('./lib/rzp');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });
  if (!creds()) return json(500, { error: 'not_configured' });
  const b = parseBody(event) || {};
  const orderId = b.razorpay_order_id, paymentId = b.razorpay_payment_id, signature = b.razorpay_signature;
  if (!isId(orderId, 'order') || !isId(paymentId, 'pay') || typeof signature !== 'string') return json(400, { status: 'invalid' });
  // 1. The signature proves Razorpay issued this payment for this order.
  if (!signatureMatches(orderId, paymentId, signature)) return json(400, { status: 'invalid' });
  try {
    // 2. Ask Razorpay directly: right order, right amount, actually captured.
    const [order, payment] = await Promise.all([api('/orders/' + orderId), api('/payments/' + paymentId)]);
    if (!order.ok || !payment.ok) return json(order.status >= 500 || payment.status >= 500 ? 502 : 400, { status: order.status >= 500 || payment.status >= 500 ? 'unavailable' : 'invalid' });
    const result = summarise(order.data, [payment.data]);
    // Only a verified, captured payment ever receives the product link.
    return json(200, Object.assign({ orderId }, result));
  } catch (e) {
    return json(502, { status: 'unavailable' });
  }
};
