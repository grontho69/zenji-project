import { NextResponse } from 'next/server';
import { createOrder, OrderError, type OrderInput } from '@/lib/orders';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!rateLimit(`order:${clientIp(req)}`, 10, 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });
  }
  let body: OrderInput;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  try {
    return NextResponse.json({ ok: true, order: createOrder(body) }, { status: 201 });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error('[orders] failed', e);
    return NextResponse.json({ error: 'Something went wrong placing your order.' }, { status: 500 });
  }
}
