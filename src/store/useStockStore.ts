import { create } from 'zustand';
import { useMemo } from 'react';
import type { Product } from '@/data/products';

// Live stock levels from the database (/api/stock), so product cards, the
// cart limits and the chat assistant all agree.
interface StockStore {
  stock: Record<string, number>;
  refresh: () => Promise<void>;
}

export const useStockStore = create<StockStore>()((set) => ({
  stock: {},
  refresh: async () => {
    try {
      const res = await fetch('/api/stock', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { products: { id: string; stock: number }[] };
      set({ stock: Object.fromEntries(data.products.map((p) => [p.id, p.stock])) });
    } catch {
      /* offline: keep static catalog values */
    }
  },
}));

/** Returns the product with live stock applied (or unchanged until loaded). */
export function useLiveProduct<T extends Product | null | undefined>(product: T): T {
  const live = useStockStore((s) => (product ? s.stock[product.id] : undefined));
  return useMemo(
    () => (product && live !== undefined ? ({ ...product, stockCount: live, inStock: live > 0 } as T) : product),
    [product, live]
  );
}
