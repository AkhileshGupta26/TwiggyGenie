import type { PriceBreakdown } from '../types.js';
import { config } from '../config.js';

/**
 * Deterministic order pricing calculation in INR.
 * Keeps subtotal/taxes/delivery transparent across cart, preview_order, and place_order.
 */
export function calculatePricing(subtotal: number, distanceKm: number | null): PriceBreakdown {
  if (subtotal <= 0) {
    return { subtotal: 0, delivery_fee: 0, taxes: 0, total: 0, currency: 'INR' };
  }
  const dist = distanceKm ?? 2;
  // Base ₹25 up to 2 km, ₹8 per additional km, capped at ₹79
  const delivery_fee = Math.min(79, Math.round(25 + Math.max(0, dist - 2) * 8));
  // 5% GST on food subtotal (standard Indian restaurant GST)
  const taxes = Math.round(subtotal * 0.05);
  const total = subtotal + delivery_fee + taxes;
  return { subtotal, delivery_fee, taxes, total, currency: 'INR' };
}

export function isHighValueOrder(total: number): boolean {
  return total > config.highValueThresholdInr;
}
