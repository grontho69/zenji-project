'use client';

import { useEffect } from 'react';
import { useStockStore } from '@/store/useStockStore';

/** Keeps stock numbers on the site in sync with the database. */
export function StockSync() {
  const refresh = useStockStore((s) => s.refresh);
  useEffect(() => {
    refresh();
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refresh]);
  return null;
}

export default StockSync;
