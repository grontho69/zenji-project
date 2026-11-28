#!/usr/bin/env node
// Small admin CLI for the order database.
//   node scripts/orders.mjs list [status]
//   node scripts/orders.mjs show ZNJ-123456
//   node scripts/orders.mjs status ZNJ-123456 shipped [TRACKING123]
// Statuses: confirmed | processing | shipped | delivered | cancelled
import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'zenji.db');
if (!fs.existsSync(DB_PATH)) {
  console.error(`No database at ${DB_PATH} yet – start the site once (npm run dev) and place an order.`);
  process.exit(1);
}
const db = new Database(DB_PATH);
db.pragma('foreign_keys = ON');
const STATUSES = ['confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const NOTES = {
  confirmed: 'Order received and confirmed',
  processing: 'Preparing your parcel',
  shipped: 'Parcel handed to courier',
  delivered: 'Parcel delivered',
  cancelled: 'Order cancelled',
};

const [cmd, a, b, c] = process.argv.slice(2);

if (cmd === 'list') {
  const rows = a
    ? db.prepare('SELECT order_number, status, customer_name, email, total, created_at FROM orders WHERE status = ? ORDER BY id DESC').all(a)
    : db.prepare('SELECT order_number, status, customer_name, email, total, created_at FROM orders ORDER BY id DESC LIMIT 50').all();
  console.table(rows);
} else if (cmd === 'show' && a) {
  const o = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(a.toUpperCase());
  if (!o) { console.error('Order not found'); process.exit(1); }
  console.log(o);
  console.table(db.prepare('SELECT product_name, size, quantity, unit_price FROM order_items WHERE order_id = ?').all(o.id));
  console.table(db.prepare('SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id').all(o.id));
} else if (cmd === 'status' && a && b) {
  const status = b.toLowerCase();
  if (!STATUSES.includes(status)) { console.error(`Status must be one of: ${STATUSES.join(', ')}`); process.exit(1); }
  const o = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(a.toUpperCase());
  if (!o) { console.error('Order not found'); process.exit(1); }
  if (o.status === status) { console.log('Already', status); process.exit(0); }
  db.transaction(() => {
    if (status === 'cancelled' && o.status !== 'cancelled') {
      for (const it of db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(o.id)) {
        db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(it.quantity, it.product_id);
      }
    }
    const tracking = status === 'shipped' ? (c || o.tracking_number || `ZJ${Date.now().toString().slice(-9)}`) : o.tracking_number;
    db.prepare('UPDATE orders SET status = ?, tracking_number = ? WHERE id = ?').run(status, tracking, o.id);
    db.prepare('INSERT INTO order_events (order_id, status, note, created_at) VALUES (?,?,?,?)').run(o.id, status, NOTES[status], new Date().toISOString());
  })();
  console.log(`${o.order_number}: ${o.status} -> ${status}`);
} else {
  console.log('Usage:\n  node scripts/orders.mjs list [status]\n  node scripts/orders.mjs show ZNJ-123456\n  node scripts/orders.mjs status ZNJ-123456 <confirmed|processing|shipped|delivered|cancelled> [tracking]');
}
