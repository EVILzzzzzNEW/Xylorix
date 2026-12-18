import { roundTo, TICK_INTERVAL_MS } from './kron';

export interface GlobalFrstTick {
  id: number;
  timestamp: number;
  price: number;
  prevPrice: number;
  delta: number;
  deltaPct: number;
  direction: 'up' | 'down';
}

const BLOCK_SIZE = 720; // 720 ticks * 5s = 1 hour continuous block
const MIN_PRICE = 18.0;
const MAX_PRICE = 950.0;
const BASE_ANCHOR = 135.0;

// Seeded 32-bit PRNG (SplitMix32) — identical output across all JS engines globally
function splitmix32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x9e3779b9) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 16), 0x21f0aaad) >>> 0;
    t = Math.imul(t ^ (t >>> 15), 0x735a2d97) >>> 0;
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}

function hashInt(n: number): number {
  let x = (n ^ 0x5f3759df) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/**
 * Deterministic macro anchor price at the start of any 1-hour block.
 * Smoothly blends neighboring hashed anchors so multi-hour trends feel organic.
 */
function blockAnchorPrice(blockIndex: number): number {
  const hPrev = hashInt(blockIndex - 1);
  const hCurr = hashInt(blockIndex);
  const hNext = hashInt(blockIndex + 1);
  const blended = hPrev * 0.25 + hCurr * 0.5 + hNext * 0.25;
  // Macro range roughly ₭75 to ₭215 centered near ₭135
  return roundTo(BASE_ANCHOR + (blended - 0.5) * 140, 2);
}

const blockCache = new Map<number, number[]>();

/**
 * Generates all 720 five-second prices inside an hour block via a deterministic
 * Brownian Bridge between blockAnchorPrice(blockIndex) and blockAnchorPrice(blockIndex + 1).
 * Guaranteed 100% continuous across hour boundaries and identical for every user worldwide.
 */
function getBlockPrices(blockIndex: number): number[] {
  const cached = blockCache.get(blockIndex);
  if (cached) return cached;

  const startPrice = blockAnchorPrice(blockIndex);
  const endPrice = blockAnchorPrice(blockIndex + 1);

  const rng = splitmix32(Math.imul(blockIndex, 2654435761) ^ 0x85ebca6b);

  // Raw cumulative random walk of length BLOCK_SIZE + 1
  const walk = new Array<number>(BLOCK_SIZE + 1);
  walk[0] = 0;
  let momentum = 0;
  for (let i = 1; i <= BLOCK_SIZE; i++) {
    // Centered noise in [-1, 1] with occasional sharper crypto spikes
    const u1 = rng();
    const u2 = rng();
    const spike = rng() < 0.08 ? 2.1 : 1.0;
    const innovation = (u1 - u2) * 3.8 * spike;
    momentum = momentum * 0.28 + innovation;
    walk[i] = walk[i - 1] + momentum;
  }

  const walkEnd = walk[BLOCK_SIZE];
  const prices = new Array<number>(BLOCK_SIZE);

  for (let i = 0; i < BLOCK_SIZE; i++) {
    const frac = i / BLOCK_SIZE;
    const bridgeOffset = walk[i] - frac * walkEnd;
    // Scale bridge excursion to stay exciting without runaway bounds
    const raw = startPrice + (endPrice - startPrice) * frac + bridgeOffset * 0.65;
    let clamped = roundTo(Math.max(MIN_PRICE, Math.min(MAX_PRICE, raw)), 2);

    if (i > 0 && clamped === prices[i - 1]) {
      const nudge = hashInt(blockIndex * BLOCK_SIZE + i) >= 0.5 ? 0.18 : -0.18;
      clamped = roundTo(
        Math.max(MIN_PRICE, Math.min(MAX_PRICE, clamped + nudge)),
        2
      );
    }
    prices[i] = clamped;
  }

  // Keep cache bounded to 4 hour blocks (~24 KB)
  if (blockCache.size >= 4) {
    const oldestKey = blockCache.keys().next().value;
    if (oldestKey !== undefined) {
      blockCache.delete(oldestKey);
    }
  }
  blockCache.set(blockIndex, prices);
  return prices;
}

export function getGlobalPriceAtEpoch(epoch: number): number {
  const safeEpoch = Math.max(1, Math.floor(epoch));
  const blockIndex = Math.floor(safeEpoch / BLOCK_SIZE);
  const offset = safeEpoch - blockIndex * BLOCK_SIZE;
  const prices = getBlockPrices(blockIndex);
  return prices[offset];
}

export function getGlobalTickAtEpoch(epoch: number): GlobalFrstTick {
  const safeEpoch = Math.max(2, Math.floor(epoch));
  let price = getGlobalPriceAtEpoch(safeEpoch);
  const prevPrice = getGlobalPriceAtEpoch(safeEpoch - 1);

  if (price === prevPrice) {
    const nudge = hashInt(safeEpoch) >= 0.5 ? 0.16 : -0.16;
    price = roundTo(Math.max(MIN_PRICE, Math.min(MAX_PRICE, price + nudge)), 2);
  }

  const delta = roundTo(price - prevPrice, 2);
  const deltaPct = prevPrice > 0 ? roundTo((delta / prevPrice) * 100, 2) : 0;

  return {
    id: safeEpoch,
    timestamp: safeEpoch * TICK_INTERVAL_MS,
    price,
    prevPrice,
    delta,
    deltaPct,
    direction: delta >= 0 ? 'up' : 'down',
  };
}

export function getEpochFromTime(timeMs: number): number {
  return Math.floor(timeMs / TICK_INTERVAL_MS);
}

export function getGlobalHistory(
  latestEpoch: number,
  count: number
): GlobalFrstTick[] {
  const ticks: GlobalFrstTick[] = [];
  const startEpoch = Math.max(2, latestEpoch - count + 1);
  for (let e = startEpoch; e <= latestEpoch; e++) {
    ticks.push(getGlobalTickAtEpoch(e));
  }
  return ticks;
}
