'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getEpochFromTime,
  getGlobalHistory,
  getGlobalTickAtEpoch,
  GlobalFrstTick,
} from '@/lib/globalMarket';
import { roundTo, TICK_INTERVAL_MS } from '@/lib/kron';

export type FrstTick = GlobalFrstTick;

const MAX_HISTORY_TICKS = 120;
const INITIAL_HISTORY_COUNT = 45;
const SSR_SAFE_EPOCH = Math.floor(1765900800000 / TICK_INTERVAL_MS);

export function useFrstMarket() {
  const [ticks, setTicks] = useState<FrstTick[]>(() =>
    getGlobalHistory(SSR_SAFE_EPOCH, INITIAL_HISTORY_COUNT)
  );
  const [tickCycleKey, setTickCycleKey] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(5);
  const clockOffsetRef = useRef<number>(0);

  useEffect(() => {
    let active = true;
    let tickTimeoutId: number | null = null;

    const getSyncedNow = () => Date.now() + clockOffsetRef.current;

    const syncToCurrentGlobalEpoch = () => {
      if (!active) return;
      const syncedNow = getSyncedNow();
      const currentEpoch = getEpochFromTime(syncedNow);

      setTicks((prev) => {
        const lastEpoch = prev[prev.length - 1]?.id ?? 0;
        // If jumping far (initial mount or tab woke from sleep), reload full global history
        if (currentEpoch <= lastEpoch || currentEpoch - lastEpoch > 10) {
          return getGlobalHistory(currentEpoch, INITIAL_HISTORY_COUNT);
        }
        const appended: FrstTick[] = [];
        for (let e = lastEpoch + 1; e <= currentEpoch; e++) {
          appended.push(getGlobalTickAtEpoch(e));
        }
        const merged = [...prev, ...appended];
        return merged.length > MAX_HISTORY_TICKS
          ? merged.slice(merged.length - MAX_HISTORY_TICKS)
          : merged;
      });

      setTickCycleKey(currentEpoch);
      const msIntoSlot = syncedNow % TICK_INTERVAL_MS;
      const msUntilNext = TICK_INTERVAL_MS - msIntoSlot;
      setSecondsLeft(Math.max(1, Math.min(5, Math.ceil(msUntilNext / 1000))));

      tickTimeoutId = window.setTimeout(
        syncToCurrentGlobalEpoch,
        msUntilNext + 15
      );
    };

    // Align immediately after mount (asynchronous to keep SSR hydration deterministic)
    const initTimer = window.setTimeout(() => {
      syncToCurrentGlobalEpoch();

      // Sync client clock offset once against server UTC time so every device ticks together
      fetch('/api/market/time', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data || typeof data.serverTime !== 'number') return;
          clockOffsetRef.current = data.serverTime - Date.now();
          if (tickTimeoutId !== null) {
            window.clearTimeout(tickTimeoutId);
          }
          syncToCurrentGlobalEpoch();
        })
        .catch(() => {
          // Fall back cleanly to local UTC clock
        });
    }, 0);

    const countdownInterval = window.setInterval(() => {
      const syncedNow = getSyncedNow();
      const remainingMs = TICK_INTERVAL_MS - (syncedNow % TICK_INTERVAL_MS);
      const remainingSec = Math.max(
        1,
        Math.min(5, Math.ceil(remainingMs / 1000))
      );
      setSecondsLeft(remainingSec);
    }, 200);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (tickTimeoutId !== null) {
          window.clearTimeout(tickTimeoutId);
        }
        syncToCurrentGlobalEpoch();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      active = false;
      window.clearTimeout(initTimer);
      if (tickTimeoutId !== null) {
        window.clearTimeout(tickTimeoutId);
      }
      window.clearInterval(countdownInterval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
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
