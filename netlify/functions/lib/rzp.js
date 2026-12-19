'use strict';
const crypto = require('crypto');

// The price and the product live here, on the server. The browser cannot change them.
const PRODUCTS = {
  habitos: {
    name: 'HabitOS',
    amount: 4900, // paise (₹49)
    currency: 'INR',
    accessUrl: process.env.HABITOS_ACCESS_URL ||
      'https://docs.google.com/spreadsheets/d/1Kd7zDmpWj9q-1h2-xXbN4UhgK_aqY8un9fShw5Hq03I/copy'
  }
};

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body)
});

// Credentials come from Netlify environment variables only.
function creds() {
  const id = process.env.RAZORPAY_KEY_ID, secret = process.env.RAZORPAY_KEY_SECRET;
  return id && secret ? { id, secret } : null;
}

async function api(path, options = {}) {
  const c = creds();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch('https://api.razorpay.com/v1' + path, {
      method: options.method || 'GET',
      headers: {
        Authorization: 'Basic ' + Buffer.from(c.id + ':' + c.secret).toString('base64'),
        'Content-Type': 'application/json'
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: ctl.signal
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } finally { clearTimeout(timer); }
}

// Razorpay signature: HMAC-SHA256 of "order_id|payment_id" with the Key Secret.
function signatureMatches(orderId, paymentId, signature) {
  const expected = crypto.createHmac('sha256', creds().secret).update(orderId + '|' + paymentId).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(String(signature || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const isId = (v, prefix) => typeof v === 'string' && new RegExp('^' + prefix + '_[A-Za-z0-9]{6,30}$').test(v);

function parseBody(event) {
  try { return JSON.parse(event.body || '{}'); } catch (e) { return null; }
}

// Decide the outcome from what Razorpay itself reports (never from the browser).
function summarise(order, payments) {
  const product = order && order.notes && PRODUCTS[order.notes.product];
  if (!product || order.amount !== product.amount || order.currency !== product.currency) return { status: 'invalid' };
  const mine = payments.filter(p => p.order_id === order.id && p.amount === product.amount && p.currency === product.currency);
  const paid = mine.find(p => p.status === 'captured' && !p.amount_refunded);
  if (paid) return { status: 'paid', paymentId: paid.id, accessUrl: product.accessUrl };
  if (mine.some(p => p.status === 'authorized' || p.status === 'created')) return { status: 'pending' };
  if (mine.some(p => p.status === 'failed' || p.status === 'refunded' || p.amount_refunded)) return { status: 'failed' };
  return { status: 'unpaid' };
}

module.exports = { PRODUCTS, json, creds, api, signatureMatches, isId, parseBody, summarise };
