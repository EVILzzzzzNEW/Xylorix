'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { roundTo, TICK_INTERVAL_MS } from '@/lib/kron';

export interface FrstTick {
  id: number;
  timestamp: number;
  price: number;
  prevPrice: number;
  delta: number;
  deltaPct: number;
  direction: 'up' | 'down';
}

const MAX_HISTORY_TICKS = 120;
const INITIAL_TICKS_COUNT = 28;
const BASE_ANCHOR_PRICE = 142.5;
const MIN_PRICE = 18.0;
const MAX_PRICE = 950.0;

function computeNextPrice(current: number): number {
  // Mean-reverting random walk with lively but realistic 5-second volatility
  const reversion = (BASE_ANCHOR_PRICE - current) * 0.018;
  const polarity = Math.random() < 0.5 ? -1 : 1;
  const magnitudePct = 0.0035 + Math.random() * 0.0265; // 0.35% to 3.0% move
  let rawNext = current * (1 + polarity * magnitudePct) + reversion;
  rawNext = Math.max(MIN_PRICE, Math.min(MAX_PRICE, rawNext));
  let rounded = roundTo(rawNext, 2);

  // Guarantee non-zero directional move so every 5s tick clearly registers green or red
  if (rounded === current) {
    rounded = roundTo(current + (polarity > 0 ? 0.15 : -0.15), 2);
  }
  return Math.max(MIN_PRICE, rounded);
}

const SSR_SAFE_BASE_TS = 1765900800000;

function createInitialHistory(anchorNow: number = SSR_SAFE_BASE_TS): FrstTick[] {
  const ticks: FrstTick[] = [];
  // Deterministic-feeling rich starter wave so initial render shows crisp green & red moves immediately
  const starterSeedOffsets = [
    -1.8, 2.4, 1.9, -2.6, -1.2, 3.1, 1.5, -0.9, -2.3, 1.7,
    2.8, -1.5, 2.1, -3.2, -1.4, 2.6, 3.0, -1.8, 1.2, -2.1,
    1.9, 2.5, -1.6, -2.4, 2.9, 1.4, -1.1, 2.2,
  ];

  let price = 136.4;
  for (let i = 0; i < INITIAL_TICKS_COUNT; i++) {
    const prevPrice = price;
    const offset = starterSeedOffsets[i] ?? 1.2;
    const nextPrice = roundTo(Math.max(MIN_PRICE, prevPrice + offset), 2);
    const delta = roundTo(nextPrice - prevPrice, 2);
    const deltaPct = prevPrice > 0 ? roundTo((delta / prevPrice) * 100, 2) : 0;
    const ts = anchorNow - (INITIAL_TICKS_COUNT - 1 - i) * TICK_INTERVAL_MS;

    ticks.push({
      id: i + 1,
      timestamp: ts,
      price: nextPrice,
      prevPrice,
      delta,
      deltaPct,
      direction: delta >= 0 ? 'up' : 'down',
    });
    price = nextPrice;
  }

  return ticks;
}

export function useFrstMarket() {
  const [ticks, setTicks] = useState<FrstTick[]>(() => createInitialHistory());
  const [tickCycleKey, setTickCycleKey] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(5);
  const nextTickAtRef = useRef<number>(SSR_SAFE_BASE_TS + TICK_INTERVAL_MS);

  useEffect(() => {
    const mountNow = Date.now();
    nextTickAtRef.current = mountNow + TICK_INTERVAL_MS;

    const initAlignTimer = window.setTimeout(() => {
      setTicks(createInitialHistory(mountNow));
    }, 0);

    const priceInterval = window.setInterval(() => {
      nextTickAtRef.current = Date.now() + TICK_INTERVAL_MS;
      setSecondsLeft(5);
      setTickCycleKey((k) => k + 1);

      setTicks((prev) => {
        const last = prev[prev.length - 1];
        const nextPrice = computeNextPrice(last.price);
        const delta = roundTo(nextPrice - last.price, 2);
        const deltaPct =
          last.price > 0 ? roundTo((delta / last.price) * 100, 2) : 0;

        const nextTick: FrstTick = {
          id: last.id + 1,
          timestamp: Date.now(),
          price: nextPrice,
          prevPrice: last.price,
          delta,
          deltaPct,
          direction: delta >= 0 ? 'up' : 'down',
        };

        const updated = [...prev, nextTick];
        return updated.length > MAX_HISTORY_TICKS
          ? updated.slice(updated.length - MAX_HISTORY_TICKS)
          : updated;
      });
    }, TICK_INTERVAL_MS);

    const countdownInterval = window.setInterval(() => {
      const remainingMs = Math.max(0, nextTickAtRef.current - Date.now());
      const remainingSec = Math.max(1, Math.min(5, Math.ceil(remainingMs / 1000)));
      setSecondsLeft(remainingSec);
    }, 250);

    return () => {
      window.clearTimeout(initAlignTimer);
      window.clearInterval(priceInterval);
      window.clearInterval(countdownInterval);
    };
  }, []);

  const stats = useMemo(() => {
    const latest = ticks[ticks.length - 1];
    const first = ticks[0];
    let high = latest.price;
    let low = latest.price;
    for (const t of ticks) {
      if (t.price > high) high = t.price;
      if (t.price < low) low = t.price;
    }
    const sessionDelta = roundTo(latest.price - first.price, 2);
    const sessionDeltaPct =
      first.price > 0 ? roundTo((sessionDelta / first.price) * 100, 2) : 0;

    return {
      currentPrice: latest.price,
      lastDelta: latest.delta,
      lastDeltaPct: latest.deltaPct,
      lastDirection: latest.direction,
      sessionHigh: high,
      sessionLow: low,
      sessionOpen: first.price,
      sessionDelta,
      sessionDeltaPct,
      latestTick: latest,
    };
  }, [ticks]);

  return {
    ticks,
    tickCycleKey,
    secondsLeft,
    ...stats,
  };
}
