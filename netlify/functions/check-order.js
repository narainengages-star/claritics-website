'use strict';
// Used for pending payments and for returning to the order page later.
const { json, creds, api, isId, parseBody, summarise } = require('./lib/rzp');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });
  if (!creds()) return json(500, { error: 'not_configured' });
  const b = parseBody(event) || {};
  if (!isId(b.orderId, 'order')) return json(400, { status: 'invalid' });
  try {
    const [order, pays] = await Promise.all([api('/orders/' + b.orderId), api('/orders/' + b.orderId + '/payments')]);
    if (order.status >= 500 || pays.status >= 500) return json(502, { status: 'unavailable' });
    if (!order.ok || !pays.ok) return json(400, { status: 'invalid' });
    return json(200, Object.assign({ orderId: b.orderId }, summarise(order.data, pays.data.items || [])));
  } catch (e) {
    return json(502, { status: 'unavailable' });
  }
};
