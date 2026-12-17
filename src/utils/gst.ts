import type { SupplyType } from '../types/aquapulse';

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const PACKAGED_WATER_HSN = '22011010';
export const PACKAGED_WATER_GST_RATE = 0.18;

export function calculateGstBreakup(
  cases: number,
  ratePerCase: number,
  supplyType: SupplyType
) {
  const safeCases = Math.max(0, Number.isFinite(cases) ? cases : 0);
  const safeRate = Math.max(0, Number.isFinite(ratePerCase) ? ratePerCase : 0);
  const taxableValue = Math.round(safeCases * safeRate * 100) / 100;
  const totalTax = Math.round(taxableValue * PACKAGED_WATER_GST_RATE * 100) / 100;

  if (supplyType === 'intra_state') {
    const cgstAmount = Math.round((totalTax / 2) * 100) / 100;
    const sgstAmount = Math.round((totalTax - cgstAmount) * 100) / 100;
    return {
      taxableValue,
      cgstAmount,
      sgstAmount,
      igstAmount: 0,
      totalAmount: Math.round((taxableValue + cgstAmount + sgstAmount) * 100) / 100,
    };
  }

  return {
    taxableValue,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: totalTax,
    totalAmount: Math.round((taxableValue + totalTax) * 100) / 100,
  };
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatNumber(val: number): string {
  return new Intl.NumberFormat('en-IN').format(val);
}

export function sanitizeId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${random}`;
}
