import 'server-only';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { PRODUCTS } from '@/data/products';
import { FAQ_SEED } from '@/lib/faq-seed';

export const DB_PATH =
  process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'zenji.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  japanese_title TEXT,
  drop_number TEXT,
  price REAL NOT NULL,
  original_price REAL,
  category TEXT NOT NULL,
  fit TEXT,
  gsm INTEGER,
  sizes TEXT NOT NULL,
  stock INTEGER NOT NULL,
  colorway TEXT,
  anime TEXT,
  description TEXT,
  details TEXT,
  image TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  postal_code TEXT,
  country TEXT NOT NULL,
  region TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed',
  payment_method TEXT NOT NULL DEFAULT 'cod',
  promo_code TEXT,
  subtotal REAL NOT NULL,
  discount REAL NOT NULL DEFAULT 0,
  shipping REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL,
  tracking_number TEXT,
  est_delivery_min TEXT NOT NULL,
  est_delivery_max TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(email);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  size TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS faqs (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  keywords TEXT NOT NULL,
  question TEXT NOT NULL,
  answer_en TEXT NOT NULL,
  answer_bn TEXT NOT NULL
);
`;

function init(): Database.Database {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);

  // Catalog: refresh descriptive fields from the source catalog on boot,
  // but NEVER overwrite live stock for products that already exist.
  const upsertProduct = db.prepare(`
    INSERT INTO products (id, name, japanese_title, drop_number, price, original_price, category, fit, gsm,
      sizes, stock, colorway, anime, description, details, image)
    VALUES (@id, @name, @japanese_title, @drop_number, @price, @original_price, @category, @fit, @gsm,
      @sizes, @stock, @colorway, @anime, @description, @details, @image)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, japanese_title=excluded.japanese_title, drop_number=excluded.drop_number,
      price=excluded.price, original_price=excluded.original_price, category=excluded.category,
      fit=excluded.fit, gsm=excluded.gsm, sizes=excluded.sizes, colorway=excluded.colorway,
      anime=excluded.anime, description=excluded.description, details=excluded.details,
      image=excluded.image
  `);
  const upsertFaq = db.prepare(`
    INSERT INTO faqs (id, topic, keywords, question, answer_en, answer_bn)
    VALUES (@id, @topic, @keywords, @question, @answer_en, @answer_bn)
    ON CONFLICT(id) DO UPDATE SET topic=excluded.topic, keywords=excluded.keywords,
      question=excluded.question, answer_en=excluded.answer_en, answer_bn=excluded.answer_bn
  `);

  db.transaction(() => {
    for (const p of PRODUCTS) {
      upsertProduct.run({
        id: p.id,
        name: p.name,
        japanese_title: p.japaneseTitle,
        drop_number: p.dropNumber,
        price: p.price,
        original_price: p.originalPrice ?? null,
        category: p.category,
        fit: p.fit,
        gsm: p.gsmWeight,
        sizes: JSON.stringify(p.sizes),
        stock: p.stockCount,
        colorway: p.colorway ?? null,
        anime: p.animeInspiration ?? null,
        description: p.description,
        details: JSON.stringify(p.details),
        image: p.images[0] ?? null,
      });
    }
    for (const f of FAQ_SEED) upsertFaq.run(f);
  })();

  return db;
}

const g = globalThis as unknown as { __zenjiDb?: Database.Database };

export function getDb(): Database.Database {
  if (!g.__zenjiDb) g.__zenjiDb = init();
  return g.__zenjiDb;
}

// ---------- Typed product queries ----------

export interface DbProduct {
  id: string;
  name: string;
  japaneseTitle: string;
  dropNumber: string;
  price: number;
  originalPrice: number | null;
  category: string;
  fit: string;
  gsm: number;
  sizes: string[];
  stock: number;
  colorway: string | null;
  anime: string | null;
  description: string;
  details: string[];
  image: string | null;
}

interface ProductRow {
  id: string;
  name: string;
  japanese_title: string;
  drop_number: string;
  price: number;
  original_price: number | null;
  category: string;
  fit: string;
  gsm: number;
  sizes: string;
  stock: number;
  colorway: string | null;
  anime: string | null;
  description: string;
  details: string;
  image: string | null;
}

function mapProduct(r: ProductRow): DbProduct {
  return {
    id: r.id,
    name: r.name,
    japaneseTitle: r.japanese_title,
    dropNumber: r.drop_number,
    price: r.price,
    originalPrice: r.original_price,
    category: r.category,
    fit: r.fit,
    gsm: r.gsm,
    sizes: JSON.parse(r.sizes),
    stock: r.stock,
    colorway: r.colorway,
    anime: r.anime,
    description: r.description,
    details: JSON.parse(r.details || '[]'),
    image: r.image,
  };
}

export function allProducts(): DbProduct[] {
  const rows = getDb().prepare('SELECT * FROM products ORDER BY rowid').all() as ProductRow[];
  return rows.map(mapProduct);
}

export function productById(id: string): DbProduct | null {
  const r = getDb().prepare('SELECT * FROM products WHERE id = ?').get(id) as ProductRow | undefined;
  return r ? mapProduct(r) : null;
}

export interface FaqRow {
  id: string;
  topic: string;
  keywords: string;
  question: string;
  answer_en: string;
  answer_bn: string;
}

export function allFaqs(): FaqRow[] {
  return getDb().prepare('SELECT * FROM faqs').all() as FaqRow[];
}
