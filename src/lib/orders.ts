import 'server-only';
import { getDb } from '@/lib/db';
import {
  PROMO_CODES,
  computeTotals,
  estimateDelivery,
  regionFor,
  round2,
} from '@/lib/pricing';

export interface OrderInput {
  customerName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode?: string;
  country: string;
  promoCode?: string;
  items: { productId: string; size: string; quantity: number }[];
}

export class OrderError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function clean(v: unknown, max = 200): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function generateOrderNumber(): string {
  const db = getDb();
  for (let i = 0; i < 10; i++) {
    const n = `ZNJ-${Math.floor(100000 + Math.random() * 900000)}`;
    if (!db.prepare('SELECT 1 FROM orders WHERE order_number = ?').get(n)) return n;
  }
  throw new OrderError('Could not generate an order number, please retry.', 500);
}

export function createOrder(raw: OrderInput) {
  const db = getDb();

  const name = clean(raw.customerName, 100);
  const email = clean(raw.email, 150).toLowerCase();
  const phone = clean(raw.phone, 30);
  const address = clean(raw.address, 300);
  const city = clean(raw.city, 100);
  const postal = clean(raw.postalCode, 20);
  const country = clean(raw.country, 80);
  const promo = clean(raw.promoCode, 30).toUpperCase();

  if (name.length < 2) throw new OrderError('Please enter your full name.');
  if (!EMAIL_RE.test(email)) throw new OrderError('Please enter a valid email address.');
  if (phone.replace(/\D/g, '').length < 7) throw new OrderError('Please enter a valid phone number.');
  if (address.length < 5) throw new OrderError('Please enter your full delivery address.');
  if (city.length < 2) throw new OrderError('Please enter your city.');
  if (country.length < 2) throw new OrderError('Please select your country.');

  if (!Array.isArray(raw.items) || raw.items.length === 0) throw new OrderError('Your bag is empty.');
  if (raw.items.length > 30) throw new OrderError('Too many items in one order.');

  let promoRate = 0;
  if (promo) {
    if (!(promo in PROMO_CODES)) throw new OrderError('That promo code is not valid.');
    promoRate = PROMO_CODES[promo];
  }

  const tx = db.transaction(() => {
    // Merge duplicate lines & validate against the DB (never trust client prices)
    const lines = new Map<string, { productId: string; size: string; quantity: number }>();
    for (const it of raw.items) {
      const qty = Math.floor(Number(it.quantity));
      if (!it.productId || !it.size || !Number.isFinite(qty) || qty < 1 || qty > 20) {
        throw new OrderError('Invalid item in your bag.');
      }
      const key = `${it.productId}|${it.size}`;
      const prev = lines.get(key);
      lines.set(key, { productId: it.productId, size: it.size, quantity: (prev?.quantity ?? 0) + qty });
    }

    const demand = new Map<string, number>(); // total qty per product (stock is per product)
    const resolved: { id: string; name: string; size: string; qty: number; price: number }[] = [];

    for (const l of Array.from(lines.values())) {
      const row = db
        .prepare('SELECT id, name, price, sizes, stock FROM products WHERE id = ?')
        .get(l.productId) as { id: string; name: string; price: number; sizes: string; stock: number } | undefined;
      if (!row) throw new OrderError('One of the items is no longer in the archive.');
      const sizes: string[] = JSON.parse(row.sizes);
      if (!sizes.includes(l.size)) throw new OrderError(`${row.name} is not available in size ${l.size}.`);
      demand.set(row.id, (demand.get(row.id) ?? 0) + l.quantity);
      resolved.push({ id: row.id, name: row.name, size: l.size, qty: l.quantity, price: row.price });
    }

    for (const [pid, qty] of Array.from(demand.entries())) {
      const row = db.prepare('SELECT name, stock FROM products WHERE id = ?').get(pid) as { name: string; stock: number };
      if (row.stock <= 0) throw new OrderError(`${row.name} is sold out.`, 409);
      if (qty > row.stock) throw new OrderError(`Only ${row.stock} of ${row.name} left – please reduce the quantity.`, 409);
    }

    const subtotal = round2(resolved.reduce((s, r) => s + r.price * r.qty, 0));
    const totals = computeTotals(subtotal, promoRate);
    const placed = new Date();
    const est = estimateDelivery(country, placed);
    const orderNumber = generateOrderNumber();

    const info = db
      .prepare(
        `INSERT INTO orders (order_number, customer_name, email, phone, address, city, postal_code, country, region,
          status, payment_method, promo_code, subtotal, discount, shipping, total, est_delivery_min, est_delivery_max, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,'confirmed','cod',?,?,?,?,?,?,?,?)`
      )
      .run(
        orderNumber, name, email, phone, address, city, postal || null, country, regionFor(country),
        promo || null, totals.subtotal, totals.discount, totals.shipping, totals.total,
        est.min.toISOString(), est.max.toISOString(), placed.toISOString()
      );
    const orderId = Number(info.lastInsertRowid);

    const insItem = db.prepare(
      'INSERT INTO order_items (order_id, product_id, product_name, size, quantity, unit_price) VALUES (?,?,?,?,?,?)'
    );
    for (const r of resolved) insItem.run(orderId, r.id, r.name, r.size, r.qty, r.price);

    const dec = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?');
    for (const [pid, qty] of Array.from(demand.entries())) {
      if (dec.run(qty, pid, qty).changes === 0) throw new OrderError('Stock changed while ordering, please retry.', 409);
    }

    db.prepare('INSERT INTO order_events (order_id, status, note, created_at) VALUES (?,?,?,?)').run(
      orderId, 'confirmed', 'Order received and confirmed', placed.toISOString()
    );

    return {
      orderNumber,
      totals,
      estimatedDelivery: { from: est.min.toISOString(), to: est.max.toISOString(), label: est.window.label },
      items: resolved.map((r) => ({ name: r.name, size: r.size, quantity: r.qty, unitPrice: r.price })),
    };
  });

  return tx();
}

// ---------- Lookup (privacy-gated) ----------

export interface OrderView {
  orderNumber: string;
  status: string;
  placedAt: string;
  customerName: string;
  items: { name: string; size: string; quantity: number; unitPrice: number }[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  promoCode: string | null;
  paymentMethod: string;
  country: string;
  city: string;
  trackingNumber: string | null;
  estDeliveryFrom: string;
  estDeliveryTo: string;
  timeline: { status: string; note: string | null; at: string }[];
}

const digits = (s: string) => s.replace(/\D/g, '');

/**
 * Returns the order only if `contact` (email, or phone number) matches the one
 * on the order. This stops strangers reading other people's orders.
 */
export function lookupOrder(orderNumber: string, contact: string): OrderView | 'not_found' | 'verify_failed' {
  const db = getDb();
  const o = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber.toUpperCase()) as
    | Record<string, any>
    | undefined;
  if (!o) return 'not_found';

  const c = contact.trim().toLowerCase();
  const emailOk = c.includes('@') && c === String(o.email).toLowerCase();
  const phoneOk = digits(c).length >= 7 && digits(String(o.phone)).endsWith(digits(c).slice(-7));
  if (!emailOk && !phoneOk) return 'verify_failed';

  const items = db
    .prepare('SELECT product_name, size, quantity, unit_price FROM order_items WHERE order_id = ?')
    .all(o.id) as { product_name: string; size: string; quantity: number; unit_price: number }[];
  const events = db
    .prepare('SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id')
    .all(o.id) as { status: string; note: string | null; created_at: string }[];

  return {
    orderNumber: o.order_number,
    status: o.status,
    placedAt: o.created_at,
    customerName: o.customer_name,
    items: items.map((i) => ({ name: i.product_name, size: i.size, quantity: i.quantity, unitPrice: i.unit_price })),
    subtotal: o.subtotal,
    discount: o.discount,
    shipping: o.shipping,
    total: o.total,
    promoCode: o.promo_code,
    paymentMethod: o.payment_method,
    country: o.country,
    city: o.city,
    trackingNumber: o.tracking_number,
    estDeliveryFrom: o.est_delivery_min,
    estDeliveryTo: o.est_delivery_max,
    timeline: events.map((e) => ({ status: e.status, note: e.note, at: e.created_at })),
  };
}
