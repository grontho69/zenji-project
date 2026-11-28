import { NextResponse } from 'next/server';
import { allProducts } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Live stock/price snapshot straight from the database.
export async function GET() {
  const products = allProducts().map((p) => ({ id: p.id, price: p.price, stock: p.stock }));
  return NextResponse.json({ products });
}
