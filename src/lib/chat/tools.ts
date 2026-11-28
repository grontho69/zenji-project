import 'server-only';
import { allFaqs, allProducts, productById, type DbProduct } from '@/lib/db';
import { lookupOrder, type OrderView } from '@/lib/orders';
import { discountPercent } from '@/lib/pricing';

// ------------------------------------------------------------------
// Data tools shared by the rule-based engine and the (optional) Gemini
// agent. Everything the assistant says comes out of the database.
// ------------------------------------------------------------------

export interface ProductCardData {
  id: string;
  name: string;
  price: number;
  originalPrice: number | null;
  discountPercent: number;
  stock: number;
  image: string | null;
  url: string;
}

export function toCard(p: DbProduct): ProductCardData {
  return {
    id: p.id,
    name: p.name,
    price: p.price,
    originalPrice: p.originalPrice,
    discountPercent: discountPercent(p.price, p.originalPrice),
    stock: p.stock,
    image: p.image,
    url: `/product/${p.id}`,
  };
}

export function normalize(s: string): string {
  return ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
}

/** whole-word / whole-phrase match against a normalized string */
export function has(norm: string, kw: string): boolean {
  const k = kw.trim().toLowerCase();
  if (!k) return false;
  if (/[^\x00-\x7f]/.test(k)) return norm.includes(k); // Bangla script etc.
  return norm.includes(` ${k.replace(/[^\p{L}\p{N}]+/gu, ' ')} `);
}

export function hasAny(norm: string, kws: string[]): boolean {
  return kws.some((k) => has(norm, k));
}

// ---------- Products ----------

const CATEGORY_WORDS: Record<string, string[]> = {
  tees: ['tee', 'tees', 't shirt', 't shirts', 'tshirt', 'tshirts', 'shirt', 'shirts', 'graphic tee', 'graphic tees', 'গেঞ্জি', 'টি শার্ট'],
  hoodies: ['hoodie', 'hoodies', 'hoody', 'hood', 'পার্কা'],
  pants: ['pants', 'pant', 'cargo', 'cargos', 'cargo pants', 'trouser', 'trousers', 'pajama', 'প্যান্ট'],
  sweaters: ['sweater', 'sweaters', 'knit', 'knitwear', 'jumper', 'sweatshirt', 'সোয়েটার'],
};

export function detectCategory(norm: string): string | null {
  for (const [cat, words] of Object.entries(CATEGORY_WORDS)) {
    if (hasAny(norm, words)) return cat;
  }
  return null;
}

const STOP = new Set([
  'tee', 'tees', 'the', 'of', 'will', 'and', 'for', 'with', 'hoodie', 'knit', 'cargos', 'cargo', 'pants',
  'sweater', 'shirt', 'a', 'an',
]);

function distinctWords(p: DbProduct): string[] {
  return normalize(p.name)
    .trim()
    .split(' ')
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

/** Rank products against free text. `strong` = confident match. */
export function matchProducts(text: string): { strong: DbProduct[]; weak: DbProduct[] } {
  const norm = normalize(text);
  const strong: { p: DbProduct; score: number }[] = [];
  const weak: DbProduct[] = [];
  for (const p of allProducts()) {
    const words = distinctWords(p);
    if (words.length === 0) continue;
    const hit = words.filter((w) => has(norm, w)).length;
    // phrase = name without generic words, e.g. "demon blood"
    const phrase = words.join(' ');
    const phraseHit = has(norm, phrase);
    const need = Math.min(2, words.length);
    if (phraseHit || hit >= need) strong.push({ p, score: hit + (phraseHit ? 2 : 0) });
    else if (hit >= 1) weak.push(p);
  }
  strong.sort((a, b) => b.score - a.score);
  return { strong: strong.map((s) => s.p), weak };
}

export interface ProductQuery {
  category?: string;
  onSale?: boolean;
  sort?: 'price_asc' | 'price_desc';
  query?: string;
  inStockOnly?: boolean;
  limit?: number;
}

export function searchProducts(q: ProductQuery): DbProduct[] {
  let list = allProducts();
  if (q.category) list = list.filter((p) => p.category === q.category);
  if (q.onSale) list = list.filter((p) => p.originalPrice && p.originalPrice > p.price);
  if (q.inStockOnly) list = list.filter((p) => p.stock > 0);
  if (q.query) {
    const { strong, weak } = matchProducts(q.query);
    const ids = new Set([...strong, ...weak].map((p) => p.id));
    if (ids.size) list = list.filter((p) => ids.has(p.id));
  }
  if (q.sort === 'price_asc') list = [...list].sort((a, b) => a.price - b.price);
  if (q.sort === 'price_desc') list = [...list].sort((a, b) => b.price - a.price);
  return q.limit ? list.slice(0, q.limit) : list;
}

export function getProduct(id: string): DbProduct | null {
  return productById(id);
}

export function describeProductForModel(p: DbProduct) {
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    price_usd: p.price,
    original_price_usd: p.originalPrice,
    discount_percent: discountPercent(p.price, p.originalPrice),
    sizes: p.sizes,
    fit: p.fit,
    gsm: p.gsm,
    colorway: p.colorway,
    stock_left: p.stock,
    in_stock: p.stock > 0,
    description: p.description,
    details: p.details,
    url: `/product/${p.id}`,
  };
}

// ---------- FAQ / store policies ----------

export interface FaqHit {
  id: string;
  topic: string;
  question: string;
  answer_en: string;
  answer_bn: string;
  score: number;
}

export function searchFaq(text: string, top = 3): FaqHit[] {
  const norm = normalize(text);
  const hits: FaqHit[] = [];
  for (const f of allFaqs()) {
    let score = 0;
    for (const kw of f.keywords.split(',')) {
      const k = kw.trim();
      if (k && has(norm, k)) score += k.includes(' ') ? 2 : 1;
    }
    if (score > 0) hits.push({ id: f.id, topic: f.topic, question: f.question, answer_en: f.answer_en, answer_bn: f.answer_bn, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, top);
}

// ---------- Orders ----------

export function getOrderStatus(orderNumber: string, contact: string): OrderView | 'not_found' | 'verify_failed' {
  return lookupOrder(orderNumber, contact);
}

export const ORDER_NUMBER_RE = /\bznj[\s-]?(\d{6})\b/i;
export const EMAIL_RE = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]{2,}/;

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function usd(n: number): string {
  return `$${n.toFixed(2)}`;
}
