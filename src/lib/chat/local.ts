import 'server-only';
import type { DbProduct } from '@/lib/db';
import {
  EMAIL_RE,
  ORDER_NUMBER_RE,
  detectCategory,
  fmtDate,
  getOrderStatus,
  has,
  hasAny,
  matchProducts,
  normalize,
  searchFaq,
  searchProducts,
  toCard,
  usd,
  type ProductCardData,
} from '@/lib/chat/tools';
import type { OrderView } from '@/lib/orders';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatReply {
  reply: string;
  products?: ProductCardData[];
  suggestions?: string[];
  source: 'database' | 'gemini';
}

type Lang = 'en' | 'bn';
const L = (lang: Lang, en: string, bn: string) => (lang === 'bn' ? bn : en);

// ---------- language detection (English vs Bangla / Banglish) ----------

const BANGLISH = [
  'koto', 'kobe', 'kotodin', 'kemon', 'kivabe', 'kibhabe', 'kothay', 'kothai', 'ache', 'achhe', 'nai', 'ami', 'amar', 'apni',
  'apnar', 'tomra', 'tomader', 'hobe', 'hoyeche', 'hoyese', 'hoise', 'hoyechhe', 'dao', 'dan', 'jonno', 'lagbe', 'jama',
  'dam', 'daam', 'taka', 'ferot', 'bhai', 'vai', 'apu', 'pabo', 'pathabo', 'pathaben', 'korbo', 'korte', 'korechi', 'korsi',
  'chai', 'chaichi', 'jiggesh', 'bolen', 'bolun', 'ekta', 'kinbo', 'kinte', 'diben', 'dite', 'ki', 'kon', 'ta', 'ase', 'asbe',
  'pailam', 'paini', 'hoy', 'na', 'er', 'te', 'kore', 'din',
].filter((w) => !['ki', 'ta', 'na', 'er', 'te', 'kore', 'din', 'dan', 'hoy'].includes(w));

function detectLang(text: string, prior: string[]): Lang {
  const all = [text, ...prior.slice(-2)].join(' ');
  if (/[\u0980-\u09FF]/.test(all)) return 'bn';
  const norm = normalize(text);
  if (BANGLISH.some((w) => has(norm, w))) return 'bn';
  // soft signal: "ki ... ache", "na", "ta" combos
  if (has(norm, 'ki ache') || has(norm, 'ki ki') || has(norm, 'koto din')) return 'bn';
  return 'en';
}

// ---------- intent vocab ----------

const GREETING = ['hi', 'hello', 'hey', 'hii', 'hlw', 'yo', 'salam', 'assalamualaikum', 'assalamu alaikum', 'good morning', 'good evening', 'good afternoon', 'namaskar', 'হ্যালো', 'হাই', 'আসসালামু আলাইকুম', 'সালাম'];
const THANKS = ['thanks', 'thank you', 'thx', 'tnx', 'ty', 'dhonnobad', 'dhonyobad', 'shukriya', 'thanks a lot', 'ধন্যবাদ'];
const PRICE = ['price', 'prices', 'cost', 'how much', 'dam', 'daam', 'dam koto', 'daam koto', 'koto dam', 'koto daam', 'koto taka', 'price koto', 'mullo', 'mulyo', 'rate', 'দাম', 'কত টাকা', 'কত'];
const STOCK = ['stock', 'available', 'availability', 'in stock', 'left', 'remaining', 'ache ki', 'ache kina', 'achhe ki', 'baki', 'sold out', 'out of stock', 'pawa jabe', 'pabo ki', 'আছে কি', 'আছে'];
const SIZE = ['size', 'sizes', 'sizing', 'fit', 'measurement', 'measurements', 'chest', 'সাইজ'];
const DETAIL = ['detail', 'details', 'fabric', 'gsm', 'material', 'description', 'describe', 'tell me about', 'about', 'specs', 'spec', 'colorway', 'color', 'colour', 'rong', 'bishoye', 'কাপড়'];
const LIST = ['all products', 'all items', 'products', 'collection', 'catalog', 'catalogue', 'what do you have', 'what do you sell', 'show me', 'show', 'dekhao', 'dekhan', 'ki ki ache', 'ki ki', 'list', 'sob', 'shob', 'sob product', 'shob product', 'price list', 'menu', 'items'];
const CHEAP = ['cheapest', 'cheap', 'lowest price', 'low price', 'budget', 'affordable', 'shosta', 'sosta', 'kom dam', 'kom daam'];
const PRICEY = ['most expensive', 'expensive', 'premium', 'highest price', 'beshi dam', 'dami'];
const SALE = ['sale', 'on sale', 'discount', 'discounts', 'offer', 'offers', 'deal', 'deals', 'off', 'ছাড়'];
const ORDER_WORD = ['order', 'ordar', 'orders', 'parcel', 'package', 'অর্ডার', 'পার্সেল'];
const STATUS_WORD = ['status', 'confirm', 'confirmed', 'confirmation', 'track', 'tracking', 'where', 'kothay', 'kothai', 'hoyeche', 'hoyese', 'hoise', 'hoyechhe', 'hoyni', 'received', 'paini', 'asheni', 'delay', 'delayed', 'late', 'shipped', 'update', 'dispatch', 'dispatched', 'check', 'details', 'kobe', 'kemon', 'ki obostha', 'obostha', 'কোথায়', 'হয়েছে', 'কবে'];
const HOW_TO_ORDER = ['how to order', 'how do i order', 'how can i order', 'place order', 'place an order', 'order korbo', 'order korte', 'order kivabe', 'order kibhabe', 'kivabe order', 'kinbo', 'kinte chai', 'kivabe kinbo', 'অর্ডার করব'];

// ---------- helpers ----------

function recentUserText(messages: ChatMessage[], n = 6): string[] {
  return messages.filter((m) => m.role === 'user').slice(-n).map((m) => m.content);
}

function findOrderNumber(texts: string[]): string | null {
  for (let i = texts.length - 1; i >= 0; i--) {
    const m = texts[i].match(ORDER_NUMBER_RE);
    if (m) return `ZNJ-${m[1]}`;
  }
  return null;
}

function findContact(texts: string[]): string | null {
  for (let i = texts.length - 1; i >= 0; i--) {
    const e = texts[i].match(EMAIL_RE);
    if (e) return e[0];
  }
  for (let i = texts.length - 1; i >= 0; i--) {
    const stripped = texts[i].replace(ORDER_NUMBER_RE, ' ');
    const m = stripped.match(/\+?\d[\d\s-]{6,}\d/);
    if (m) return m[0];
  }
  return null;
}

function stockText(lang: Lang, p: DbProduct): string {
  if (p.stock <= 0) return L(lang, 'SOLD OUT (no restocks)', 'SOLD OUT (restock hobe na)');
  if (p.stock <= 5) return L(lang, `only ${p.stock} left – limited drop, no restocks`, `matro ${p.stock}ta baki – limited drop, restock hobe na`);
  return L(lang, `${p.stock} in stock`, `${p.stock}ta stock e ache`);
}

function priceText(lang: Lang, p: DbProduct): string {
  if (p.originalPrice && p.originalPrice > p.price) {
    const pct = Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100);
    return L(lang, `${usd(p.price)} (was ${usd(p.originalPrice)}, ${pct}% off)`, `${usd(p.price)} (age chilo ${usd(p.originalPrice)}, ${pct}% off)`);
  }
  return usd(p.price);
}

const DEFAULT_SUGGESTIONS_EN = ['What is the price of the Demon Blood Tee?', 'How long does delivery take?', 'Track my order', "What's on sale?"];
const DEFAULT_SUGGESTIONS_BN = ['Demon Blood Tee er dam koto?', 'Delivery kotodin e pabo?', 'Amar order kothay?', 'Sale e ki ki ache?'];

function withSuggestions(lang: Lang, r: Omit<ChatReply, 'source' | 'suggestions'>, extra?: string[]): ChatReply {
  return {
    ...r,
    source: 'database',
    suggestions: extra ?? (lang === 'bn' ? DEFAULT_SUGGESTIONS_BN : DEFAULT_SUGGESTIONS_EN),
  };
}

// ---------- order answer ----------

function statusLine(lang: Lang, status: string): string {
  switch (status) {
    case 'confirmed':
      return L(lang, 'CONFIRMED ✅ – your order is confirmed and will be dispatched within 24 hours.', 'CONFIRMED ✅ – apnar order confirm hoyeche, 24 ghontar moddhe dispatch hobe.');
    case 'processing':
      return L(lang, 'PROCESSING 🛠 – we are preparing your parcel.', 'PROCESSING 🛠 – apnar parcel prepare kora hocche.');
    case 'shipped':
      return L(lang, 'SHIPPED 🚚 – your parcel is on its way.', 'SHIPPED 🚚 – apnar parcel pathano hoyeche, raste ache.');
    case 'delivered':
      return L(lang, 'DELIVERED 📦 – your parcel has been delivered.', 'DELIVERED 📦 – apnar parcel delivery hoye geche.');
    case 'cancelled':
      return L(lang, 'CANCELLED ❌ – this order was cancelled.', 'CANCELLED ❌ – ei order ti cancel kora hoyeche.');
    default:
      return status.toUpperCase();
  }
}

function orderReply(lang: Lang, o: OrderView): string {
  const items = o.items.map((i) => `• ${i.quantity}× ${i.name} (${i.size}) – ${usd(i.unitPrice * i.quantity)}`).join('\n');
  const parts = [
    L(lang, `Order ${o.orderNumber}`, `Order ${o.orderNumber}`),
    `${L(lang, 'Status', 'Status')}: ${statusLine(lang, o.status)}`,
    `${L(lang, 'Placed', 'Order koreche')}: ${fmtDate(o.placedAt)}`,
    items,
    `${L(lang, 'Total', 'Total')}: ${usd(o.total)} (${L(lang, 'items', 'items')} ${usd(o.subtotal)}${o.discount ? ` − ${usd(o.discount)} ${o.promoCode ?? ''}` : ''} + ${L(lang, 'shipping', 'shipping')} ${o.shipping ? usd(o.shipping) : L(lang, 'FREE', 'FREE')}) · ${L(lang, 'Payment', 'Payment')}: ${o.paymentMethod === 'cod' ? L(lang, 'Cash on Delivery', 'Cash on Delivery') : o.paymentMethod}`,
    `${L(lang, 'Deliver to', 'Thikana')}: ${o.city}, ${o.country}`,
  ];
  if (o.status !== 'delivered' && o.status !== 'cancelled') {
    parts.push(`${L(lang, 'Estimated delivery', 'Delivery hobe (estimate)')}: ${fmtDate(o.estDeliveryFrom)} – ${fmtDate(o.estDeliveryTo)}`);
  }
  if (o.trackingNumber) parts.push(`${L(lang, 'Tracking number', 'Tracking number')}: ${o.trackingNumber}`);
  return parts.join('\n');
}

function handleOrder(lang: Lang, orderNumber: string | null, contact: string | null): ChatReply {
  if (!orderNumber) {
    return withSuggestions(
      lang,
      {
        reply: L(
          lang,
          'Happy to check your order! Please send your order number (like ZNJ-123456) and the email you used at checkout.',
          'Order check kore dite pari! Apnar order number (jemon ZNJ-123456) ar checkout e deya email ta pathan.'
        ),
      },
      []
    );
  }
  if (!contact) {
    return withSuggestions(
      lang,
      {
        reply: L(
          lang,
          `Got it – order ${orderNumber}. To protect your privacy, please also send the email (or phone number) you used when ordering.`,
          `Order ${orderNumber} peyechi. Privacy er jonno order e deya email (ba phone number) ta o pathan.`
        ),
      },
      []
    );
  }
  const res = getOrderStatus(orderNumber, contact);
  if (res === 'not_found') {
    return withSuggestions(lang, {
      reply: L(
        lang,
        `I couldn't find an order ${orderNumber}. Please double-check the number (it looks like ZNJ-123456).`,
        `${orderNumber} number er kono order pai ni. Number ta abar check korun (format: ZNJ-123456).`
      ),
    });
  }
  if (res === 'verify_failed') {
    return withSuggestions(lang, {
      reply: L(
        lang,
        `That email/phone doesn't match order ${orderNumber}. Please use the exact email or phone you entered at checkout.`,
        `Ei email/phone ${orderNumber} order er sathe mile ni. Checkout e je email/phone diyechilen thik oita din.`
      ),
    });
  }
  return withSuggestions(lang, { reply: orderReply(lang, res) }, [
    L(lang, 'How long does delivery take?', 'Delivery kotodin lage?'),
    L(lang, 'What is the return policy?', 'Return policy ki?'),
  ]);
}

// ---------- product answers ----------

function productBlock(lang: Lang, p: DbProduct, intents: { price: boolean; stock: boolean; size: boolean; detail: boolean }): string {
  const any = intents.price || intents.stock || intents.size || intents.detail;
  const lines = [`**${p.name}**`];
  if (!any || intents.price) lines.push(`${L(lang, 'Price', 'Dam')}: ${priceText(lang, p)}`);
  if (!any || intents.stock) lines.push(`${L(lang, 'Availability', 'Stock')}: ${stockText(lang, p)}`);
  if (!any || intents.size) {
    lines.push(`${L(lang, 'Sizes', 'Size')}: ${p.sizes.join(', ')} · ${L(lang, 'Fit', 'Fit')}: ${p.fit}`);
  }
  if (!any || intents.detail) {
    lines.push(`${p.gsm} GSM${p.colorway ? ` · ${p.colorway}` : ''}`);
    if (intents.detail) lines.push(p.description);
  }
  return lines.join('\n');
}

function listBlock(lang: Lang, products: DbProduct[]): string {
  return products.map((p) => `• ${p.name} – ${priceText(lang, p)}${p.stock <= 0 ? ' (SOLD OUT)' : ''}`).join('\n');
}

// ---------- main entry ----------

export function answerLocally(messages: ChatMessage[]): ChatReply {
  const userMsgs = messages.filter((m) => m.role === 'user');
  const last = userMsgs[userMsgs.length - 1]?.content ?? '';
  const prior = userMsgs.slice(0, -1).map((m) => m.content);
  const lang = detectLang(last, prior);
  const norm = normalize(last);
  const recent = recentUserText(messages);

  // 1) Orders -----------------------------------------------------------
  const numberNow = last.match(ORDER_NUMBER_RE);
  const contactNow = EMAIL_RE.test(last);
  const orderWordNow = hasAny(norm, ORDER_WORD);
  const howTo = hasAny(norm, HOW_TO_ORDER);
  const statusIntent = orderWordNow && hasAny(norm, STATUS_WORD) && !howTo;
  const knownNumber = findOrderNumber(recent);
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant')?.content ?? '';
  const askedForOrderInfo = /order number|email \(or phone|email ta|order e deya/i.test(lastAssistant);

  if (numberNow || statusIntent || ((contactNow || /\d{7,}/.test(last)) && (knownNumber || askedForOrderInfo))) {
    return handleOrder(lang, findOrderNumber(recent), findContact(recent));
  }

  // 2) Greeting / thanks -----------------------------------------------
  const wordCount = norm.trim().split(' ').length;
  if (wordCount <= 4 && hasAny(norm, GREETING)) {
    return withSuggestions(lang, {
      reply: L(
        lang,
        "Hi! I'm the ZENJI assistant. I can help with product prices & stock, delivery times, returns, and tracking your order. What would you like to know?",
        'Hi! Ami ZENJI assistant. Product er dam, stock, delivery time, return ar order tracking niye help korte pari. Ki jante chan?'
      ),
    });
  }
  if (wordCount <= 5 && hasAny(norm, THANKS)) {
    return withSuggestions(lang, {
      reply: L(lang, "You're welcome! Anything else I can help with?", 'Dhonnobad! Ar kichu jante chaile bolun.'),
    });
  }

  // 3) Products & store info -------------------------------------------
  const intents = {
    price: hasAny(norm, PRICE),
    stock: hasAny(norm, STOCK),
    size: hasAny(norm, SIZE),
    detail: hasAny(norm, DETAIL),
  };
  const explicit = intents.price || intents.stock || intents.size || intents.detail;
  const faq = searchFaq(last, 1)[0];
  const { strong, weak } = matchProducts(last);
  const category = detectCategory(norm);
  const wantsCheap = hasAny(norm, CHEAP);
  const wantsPricey = hasAny(norm, PRICEY);
  const wantsSale = hasAny(norm, SALE);
  const wantsList = hasAny(norm, LIST);

  // A category with a single product (e.g. "cargo", "hoodie") is effectively that product
  if (category && strong.length === 0) {
    const inCat = searchProducts({ category });
    if (inCat.length === 1) strong.push(inCat[0]);
  }

  const productFound = strong.length > 0;
  const categoryFound = !!category && !productFound;
  const faqWins =
    !!faq &&
    (faq.score >= 3 ||
      (faq.score >= 2 && (!explicit || (!productFound && !categoryFound)) && faq.topic !== 'ordering' && !wantsList));
  const sizeQuestionOnly = intents.size && !intents.price && !intents.stock;

  // 3a) specific product(s)
  if (productFound && !(faqWins && !explicit)) {
    const picks = strong.slice(0, 3);
    const body = picks.map((p) => productBlock(lang, p, intents)).join('\n\n');
    const tail = intents.size
      ? '\n\n' + L(lang, 'Each product page has a full Fit & Size Guide.', 'Product page e full Fit & Size Guide ache.')
      : '';
    return withSuggestions(lang, { reply: body + tail, products: picks.map(toCard) }, [
      L(lang, 'How long does delivery take?', 'Delivery kotodin lage?'),
      L(lang, 'Is there free shipping?', 'Free shipping ache?'),
    ]);
  }

  // 3b) store-policy FAQ (shipping, returns, payment, ...)
  if (faqWins && faq) {
    return withSuggestions(lang, { reply: lang === 'bn' ? faq.answer_bn : faq.answer_en });
  }

  // 3c) rankings / sale
  if (wantsSale && !explicit) {
    const sale = searchProducts({ onSale: true });
    if (sale.length) {
      return withSuggestions(lang, {
        reply: L(lang, 'These pieces are on sale right now:\n', 'Ekhon ei gulo sale e ache:\n') + listBlock(lang, sale) + '\n\n' + L(lang, 'Tip: code ZENJI10 gives an extra 10% off your bag.', 'Tip: ZENJI10 code ditle bag e extra 10% discount.'),
        products: sale.map(toCard),
      });
    }
  }
  if (wantsCheap || wantsPricey) {
    const sorted = searchProducts({ category: category ?? undefined, sort: wantsCheap ? 'price_asc' : 'price_desc', limit: 3 });
    return withSuggestions(lang, {
      reply: (wantsCheap ? L(lang, 'Our most affordable pieces:\n', 'Shobcheye shosta gulo:\n') : L(lang, 'Our top-end pieces:\n', 'Shobcheye premium gulo:\n')) + listBlock(lang, sorted),
      products: sorted.map(toCard),
    });
  }

  // 3d) category browsing (tees, hoodies, ...)
  if (categoryFound && category && !sizeQuestionOnly) {
    const list = searchProducts({ category });
    if (list.length) {
      return withSuggestions(lang, {
        reply: L(lang, `Here's what we have in ${category}:\n`, `${category} e ei gulo ache:\n`) + listBlock(lang, list),
        products: list.map(toCard),
      });
    }
  }

  // 3d-2) things we don't sell
  if (hasAny(norm, ['accessories', 'accessory', 'cap', 'caps', 'hat', 'socks', 'belt', 'bag', 'bags', 'shoes', 'sneakers', 'jewelry'])) {
    return withSuggestions(lang, {
      reply: L(
        lang,
        'We currently sell graphic tees, hoodies, cargo pants and knitwear – no accessories in Drop 001 yet. Want to see a category?',
        'Ekhon amra graphic tee, hoodie, cargo pant ar knitwear bikri kori – Drop 001 e accessories nai. Kono category dekhte chan?'
      ),
    }, [L(lang, 'Show me the tees', 'Tee gulo dekhao'), L(lang, 'Show me the hoodies', 'Hoodie gulo dekhao')]);
  }

  // 3e) weak product hint (only one word matched)
  if (weak.length > 0 && weak.length <= 3 && (explicit || wantsList)) {
    return withSuggestions(lang, {
      reply: L(lang, 'Did you mean one of these?\n', 'Apni ki ei gulor kono ekta bujhachen?\n') + listBlock(lang, weak),
      products: weak.map(toCard),
    });
  }

  // 3e-2) size question with no specific product -> general size guide
  if (sizeQuestionOnly && faq?.topic === 'sizing') {
    return withSuggestions(lang, { reply: lang === 'bn' ? faq.answer_bn : faq.answer_en });
  }

  // 3f) generic price / list question
  if (explicit || wantsList) {
    const all = searchProducts({});
    const head = intents.stock
      ? L(lang, 'Current availability & prices:\n', 'Ekhoner stock ar dam:\n')
      : L(lang, 'Here is our current lineup:\n', 'Ekhoner shob product:\n');
    const lines = all
      .map((p) => `• ${p.name} – ${priceText(lang, p)}${intents.stock ? ` · ${stockText(lang, p)}` : ''}`)
      .join('\n');
    return withSuggestions(lang, {
      reply: head + lines + '\n\n' + L(lang, 'Tell me a product name for sizes & details.', 'Size ar details jante product er nam bolun.'),
      products: all.slice(0, 4).map(toCard),
    });
  }

  // 3g) any FAQ hit at all
  if (faq) {
    return withSuggestions(lang, { reply: lang === 'bn' ? faq.answer_bn : faq.answer_en });
  }

  // 4) fallback ---------------------------------------------------------
  return withSuggestions(lang, {
    reply: L(
      lang,
      "I'm not sure I understood that. I can answer questions about product prices, sizes & stock, delivery times and shipping cost, returns, payment, and track an order (send your order number + email). Try one of the suggestions below!",
      'Ami thik bujhte parini. Ami product er dam, size, stock, delivery time, shipping charge, return, payment ar order tracking (order number + email diye) niye uttor dite pari. Niche theke ekta try korun!'
    ),
  });
}
