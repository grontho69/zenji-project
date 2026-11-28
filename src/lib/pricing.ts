// Shared pricing / shipping rules. Used by BOTH the cart UI and the server
// (order API + chat agent) so the numbers can never disagree.

export const FREE_SHIPPING_THRESHOLD = 120; // USD, measured before promo discount
export const FLAT_SHIPPING = 15; // USD

export const PROMO_CODES: Record<string, number> = {
  ZENJI10: 0.1,
};

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface Totals {
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  freeShipping: boolean;
}

export function computeTotals(subtotal: number, promoRate = 0): Totals {
  const sub = round2(subtotal);
  const discount = round2(sub * promoRate);
  const freeShipping = sub >= FREE_SHIPPING_THRESHOLD;
  const shipping = freeShipping || sub === 0 ? 0 : FLAT_SHIPPING;
  return {
    subtotal: sub,
    discount,
    shipping,
    freeShipping,
    total: round2(sub - discount + shipping),
  };
}

// ---------- Regions & delivery windows ----------

export type Region = 'us-eu' | 'asia-intl';

export const COUNTRIES = [
  'Bangladesh',
  'India',
  'Japan',
  'Singapore',
  'Malaysia',
  'United Arab Emirates',
  'Australia',
  'United States',
  'Canada',
  'United Kingdom',
  'Germany',
  'France',
  'Italy',
  'Spain',
  'Netherlands',
  'Other',
] as const;

const US_EU = new Set([
  'united states',
  'canada',
  'united kingdom',
  'germany',
  'france',
  'italy',
  'spain',
  'netherlands',
]);

export function regionFor(country: string): Region {
  return US_EU.has(country.trim().toLowerCase()) ? 'us-eu' : 'asia-intl';
}

// Business days after dispatch (orders dispatch within 24 hours)
export const DELIVERY_WINDOWS: Record<Region, { min: number; max: number; label: string }> = {
  'us-eu': { min: 2, max: 4, label: 'US & EU: 2–4 business days via DHL Express' },
  'asia-intl': { min: 3, max: 5, label: 'Asia & International: 3–5 business days with tracking' },
};

export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from.getTime());
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) added++;
  }
  return d;
}

export function estimateDelivery(country: string, placedAt = new Date()) {
  const win = DELIVERY_WINDOWS[regionFor(country)];
  // dispatch within 24h, then transit business days
  const dispatch = new Date(placedAt.getTime() + 24 * 60 * 60 * 1000);
  return {
    min: addBusinessDays(dispatch, win.min),
    max: addBusinessDays(dispatch, win.max),
    window: win,
  };
}

export function discountPercent(price: number, originalPrice?: number | null): number {
  if (!originalPrice || originalPrice <= price) return 0;
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}
