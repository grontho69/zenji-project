import 'server-only';
import {
  describeProductForModel,
  getOrderStatus,
  getProduct,
  searchFaq,
  searchProducts,
  toCard,
  type ProductCardData,
} from '@/lib/chat/tools';
import type { ChatMessage, ChatReply } from '@/lib/chat/local';

// Optional LLM layer. Active only when GEMINI_API_KEY is set. The model is
// NOT allowed to answer from memory: it must call these tools, which read the
// store database. Any failure throws so the caller can fall back to the
// built-in database engine.

const SYSTEM = `You are the customer-support assistant for ZENJI, an anime streetwear store.
Rules:
- Answer ONLY using data returned by your tools (products, prices, stock, order status, store policies). Never invent prices, stock, delivery dates, or policies. If the tools don't contain the answer, say you don't know and suggest contacting the ZENJI team.
- Prices are in USD. Use the tools every time the customer asks about a product, price, stock, delivery, shipping, returns, payment, or an order.
- For order status you need BOTH the order number (format ZNJ-123456) and the email or phone used at checkout. Ask for whatever is missing. Never reveal order details without both matching.
- Reply in the customer's language: English, Bangla, or Banglish (Bangla written in English letters) – mirror what they write.
- Be concise, friendly and use short lines. No markdown headings.`;

const TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'search_products',
        description: 'Find products. Returns price, sizes, stock left, fit, details. Use for any product/price/stock/size question, or to list items.',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: { type: 'STRING', description: 'Product name or keywords, e.g. "demon blood"' },
            category: { type: 'STRING', description: 'One of: tees, hoodies, pants, sweaters' },
            on_sale: { type: 'BOOLEAN', description: 'Only discounted products' },
            sort: { type: 'STRING', description: 'price_asc or price_desc' },
          },
        },
      },
      {
        name: 'get_store_info',
        description: 'Search store policies & FAQs: delivery times, shipping cost, free shipping, returns, exchanges, payment, sizing, promo codes, authenticity, how to order, cancellation.',
        parameters: {
          type: 'OBJECT',
          properties: { question: { type: 'STRING', description: "The customer's question in plain words" } },
          required: ['question'],
        },
      },
      {
        name: 'get_order_status',
        description: 'Look up an order. Requires the order number AND the email or phone used at checkout.',
        parameters: {
          type: 'OBJECT',
          properties: {
            order_number: { type: 'STRING', description: 'e.g. ZNJ-123456' },
            email_or_phone: { type: 'STRING' },
          },
          required: ['order_number', 'email_or_phone'],
        },
      },
    ],
  },
];

function runTool(name: string, args: any, cards: Map<string, ProductCardData>): unknown {
  if (name === 'search_products') {
    const list = searchProducts({
      query: args?.query,
      category: args?.category,
      onSale: !!args?.on_sale,
      sort: args?.sort === 'price_asc' || args?.sort === 'price_desc' ? args.sort : undefined,
    });
    list.slice(0, 6).forEach((p) => cards.set(p.id, toCard(p)));
    return { count: list.length, products: list.map(describeProductForModel) };
  }
  if (name === 'get_store_info') {
    const hits = searchFaq(String(args?.question ?? ''), 3);
    return hits.length ? { answers: hits.map((h) => ({ topic: h.topic, question: h.question, answer: h.answer_en })) } : { answers: [], note: 'No matching policy found.' };
  }
  if (name === 'get_order_status') {
    const res = getOrderStatus(String(args?.order_number ?? ''), String(args?.email_or_phone ?? ''));
    if (res === 'not_found') return { error: 'No order with that number.' };
    if (res === 'verify_failed') return { error: 'The email/phone does not match this order.' };
    return {
      order_number: res.orderNumber,
      status: res.status,
      placed_at: res.placedAt,
      items: res.items,
      subtotal_usd: res.subtotal,
      discount_usd: res.discount,
      shipping_usd: res.shipping,
      total_usd: res.total,
      payment_method: res.paymentMethod === 'cod' ? 'Cash on Delivery' : res.paymentMethod,
      deliver_to: `${res.city}, ${res.country}`,
      estimated_delivery_from: res.estDeliveryFrom,
      estimated_delivery_to: res.estDeliveryTo,
      tracking_number: res.trackingNumber,
      timeline: res.timeline,
    };
  }
  if (name === 'get_product') return getProduct(String(args?.id ?? ''));
  return { error: 'unknown tool' };
}

export async function answerWithGemini(messages: ChatMessage[]): Promise<ChatReply> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('no key');
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const contents: any[] = messages.slice(-12).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));
  const cards = new Map<string, ProductCardData>();

  for (let round = 0; round < 5; round++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    let data: any;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents,
          tools: TOOLS,
          generationConfig: { temperature: 0.3, maxOutputTokens: 700 },
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`gemini http ${res.status}`);
      data = await res.json();
    } finally {
      clearTimeout(timer);
    }

    const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
    const calls = parts.filter((p) => p.functionCall);
    if (calls.length === 0) {
      const text = parts.map((p) => p.text ?? '').join('').trim();
      if (!text) throw new Error('empty gemini reply');
      return { reply: text, products: Array.from(cards.values()).slice(0, 4), source: 'gemini' };
    }

    contents.push({ role: 'model', parts });
    contents.push({
      role: 'user',
      parts: calls.map((c) => ({
        functionResponse: { name: c.functionCall.name, response: { result: runTool(c.functionCall.name, c.functionCall.args, cards) } },
      })),
    });
  }
  throw new Error('gemini tool loop exceeded');
}
