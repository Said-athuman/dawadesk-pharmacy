import type { CurrencyCode, ExchangeRates, Medicine } from '../types/pharmacy';

export const CURRENCY_META: Record<
  CurrencyCode,
  { label: string; symbol: string; decimals: number }
> = {
  TZS: { label: 'Tanzanian Shilling', symbol: 'TZS', decimals: 0 },
  KES: { label: 'Kenyan Shilling', symbol: 'KES', decimals: 0 },
  USD: { label: 'US Dollar', symbol: 'USD', decimals: 2 },
};

export function fromTZS(
  amountTZS: number,
  target: CurrencyCode,
  rates: ExchangeRates
): number {
  if (!Number.isFinite(amountTZS)) return 0;
  if (target === 'TZS') return amountTZS;
  const rate = rates[target];
  if (!rate || rate <= 0) return amountTZS;
  return amountTZS / rate;
}

export function toTZS(
  amount: number,
  source: CurrencyCode,
  rates: ExchangeRates
): number {
  if (!Number.isFinite(amount)) return 0;
  if (source === 'TZS') return Math.round(amount);
  const rate = rates[source];
  if (!rate || rate <= 0) return Math.round(amount);
  return Math.round(amount * rate);
}

export function formatMoney(
  amountTZS: number,
  currency: CurrencyCode,
  rates: ExchangeRates,
  options?: { compact?: boolean }
): string {
  const converted = fromTZS(amountTZS, currency, rates);
  const decimals = options?.compact && Math.abs(converted) >= 10000 ? 0 : CURRENCY_META[currency].decimals;

  if (options?.compact && Math.abs(converted) >= 1_000_000) {
    const millions = converted / 1_000_000;
    const prefix = currency === 'USD' ? '$' : `${currency} `;
    return `${prefix}${millions.toFixed(millions >= 10 ? 1 : 2)}M`;
  }

  if (currency === 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(converted);
  }

  const formattedNumber = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.round(converted));

  return `${currency} ${formattedNumber}`;
}

export function formatPlainInputAmount(
  amountTZS: number,
  currency: CurrencyCode,
  rates: ExchangeRates
): string {
  const converted = fromTZS(amountTZS, currency, rates);
  if (currency === 'USD') {
    return converted.toFixed(2);
  }
  return String(Math.round(converted));
}

export function daysUntilExpiry(expiryDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(`${expiryDate}T00:00:00`);
  if (Number.isNaN(exp.getTime())) return 9999;
  const diffMs = exp.getTime() - today.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export type ExpiryState = 'expired' | 'expiring-soon' | 'healthy';

export function getExpiryState(expiryDate: string): ExpiryState {
  const days = daysUntilExpiry(expiryDate);
  if (days < 0) return 'expired';
  if (days <= 90) return 'expiring-soon';
  return 'healthy';
}

export type StockState = 'out-of-stock' | 'low-stock' | 'in-stock';

export function getStockState(medicine: Pick<Medicine, 'stock' | 'reorderLevel'>): StockState {
  if (medicine.stock <= 0) return 'out-of-stock';
  if (medicine.stock <= medicine.reorderLevel) return 'low-stock';
  return 'in-stock';
}

export function formatDateShort(dateStr: string): string {
  const date = dateStr.includes('T') ? new Date(dateStr) : new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoStr: string): string {
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${stamp}${rand}`;
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
