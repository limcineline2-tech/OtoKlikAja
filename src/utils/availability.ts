import { BookedSlot } from '../types';

/**
 * Checks whether an ISO date (YYYY-MM-DD) falls inside [startDate, endDate] inclusive.
 */
export function dateInRange(isoDate: string, startDate: string, endDate: string): boolean {
  return isoDate >= startDate && isoDate <= endDate;
}

/**
 * Returns remaining stock for an item on a specific ISO date (YYYY-MM-DD).
 */
export function getRemainingStockForDate(
  vehicleId: string,
  totalStock: number,
  isoDate: string,
  slots: BookedSlot[]
): number {
  const safeStock = Math.max(0, totalStock);
  let used = 0;
  for (const s of slots) {
    if (s.vehicleId !== vehicleId) continue;
    if (s.status !== 'active') continue;
    if (dateInRange(isoDate, s.startDate, s.endDate)) {
      used += s.type === 'blocked' ? Math.max(s.quantity, safeStock) : Math.max(1, s.quantity);
    }
  }
  return Math.max(0, safeStock - used);
}

/**
 * Lists every ISO date between startDate and endDate inclusive (capped at 365 days).
 */
export function enumerateDates(startDate: string, endDate: string): string[] {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }
  const dates: string[] = [];
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 365) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return dates;
}

/**
 * Validates whether a requested date range and quantity can be booked without overlapping stock exhaustion.
 */
export function checkDateRangeAvailability(
  vehicleId: string,
  totalStock: number,
  startDate: string,
  endDate: string,
  quantity: number,
  slots: BookedSlot[]
): { available: boolean; conflictDates: string[]; minRemaining: number } {
  const dates = enumerateDates(startDate, endDate);
  if (dates.length === 0) {
    return { available: false, conflictDates: [], minRemaining: 0 };
  }
  const conflictDates: string[] = [];
  let minRemaining = Math.max(0, totalStock);
  for (const dt of dates) {
    const rem = getRemainingStockForDate(vehicleId, totalStock, dt, slots);
    if (rem < minRemaining) minRemaining = rem;
    if (rem < quantity) {
      conflictDates.push(dt);
    }
  }
  return {
    available: conflictDates.length === 0,
    conflictDates,
    minRemaining,
  };
}

/**
 * Calculates platform commission and net partner payout for a rental booking.
 */
export function calculateCommission(
  basePrice: number,
  deliveryFee: number,
  platformFeeRate: number
): { platformFee: number; partnerPayout: number } {
  const safeRate = Math.max(0, Math.min(50, platformFeeRate));
  const platformFee = Math.round(basePrice * (safeRate / 100));
  const partnerPayout = Math.max(0, basePrice - platformFee + deliveryFee);
  return { platformFee, partnerPayout };
}
