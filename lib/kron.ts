/**
 * Custom Kron currency utilities for Xylorix.
 * Symbol: ₭ (U+20AD) — singular "Kron", plural "Krons".
 */

export const KRON_SYMBOL = '₭';
export const CRYPTO_TICKER = 'FRST';
export const CRYPTO_NAME = 'Frost';
export const STARTER_KRONS = 10000;
export const MAX_DEPOSIT_KRONS = 100000;
export const TICK_INTERVAL_MS = 5000;

export function kronUnit(amount: number): 'Kron' | 'Krons' {
  return Math.abs(Number(amount.toFixed(2))) === 1 ? 'Kron' : 'Krons';
}

export function formatKrons(amount: number, showUnit = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);

  if (showUnit) {
    return `${KRON_SYMBOL}${formatted} ${kronUnit(safe)}`;
  }
  return `${KRON_SYMBOL}${formatted}`;
}

export function formatSignedKrons(delta: number): string {
  const safe = Number.isFinite(delta) ? delta : 0;
  const sign = safe > 0 ? '+' : safe < 0 ? '-' : '';
  const absFormatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  return `${sign}${KRON_SYMBOL}${absFormatted}`;
}

export function formatFrst(amount: number, decimals = 4): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: safe === 0 ? 2 : Math.min(2, decimals),
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatSignedPercent(pct: number): string {
  const safe = Number.isFinite(pct) ? pct : 0;
  const sign = safe > 0 ? '+' : safe < 0 ? '-' : '';
  return `${sign}${Math.abs(safe).toFixed(2)}%`;
}

export function formatTimeLabel(tsMs: number): string {
  return new Date(tsMs).toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatShortDateTime(tsMs: number): string {
  return new Date(tsMs).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}
