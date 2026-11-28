import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Whole-dollar amounts show without decimals ("$120"); everything else keeps
// cents ("$33.99") – the old version rounded $33.99 up to "$34".
export function formatPrice(price: number): string {
  const hasCents = Math.round(price * 100) % 100 !== 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(price);
}
