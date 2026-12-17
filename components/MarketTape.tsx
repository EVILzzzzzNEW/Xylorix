'use client';

import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { FrstTick } from '@/hooks/useFrstMarket';
import {
  formatKrons,
  formatSignedKrons,
  formatSignedPercent,
  formatTimeLabel,
} from '@/lib/kron';

interface MarketTapeProps {
  ticks: FrstTick[];
  maxItems?: number;
}

export function MarketTape({ ticks, maxItems = 24 }: MarketTapeProps) {
  const recentTicks = useMemo(() => {
    return [...ticks].reverse().slice(0, maxItems);
  }, [ticks, maxItems]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
      className="bg-[#10141D] border border-[#1E2534] rounded-xl overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-[#1E2534] flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Live FRST Price Tape
          </h2>
          <p className="text-xs text-[#8D99AE] mt-0.5">
            Every 5-second directional price update in Krons
          </p>
        </div>
        <span className="font-mono tabular-nums text-xs text-[#7D899E]">
          {ticks.length} ticks recorded
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#19202D] bg-[#0D1119] text-[11px] font-medium text-[#7D899E]">
              <th className="py-3 px-6">Direction</th>
              <th className="py-3 px-4 text-right">1 FRST Price</th>
              <th className="py-3 px-4 text-right">5s Change (Krons)</th>
              <th className="py-3 px-4 text-right">5s Change (%)</th>
              <th className="py-3 px-6 text-right">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#181F2C] text-xs">
            {recentTicks.map((tick) => {
              const isUp = tick.direction === 'up';
              return (
                <tr
                  key={tick.id}
                  className="hover:bg-[#141A26] transition-colors duration-300"
                >
                  <td className="py-2.5 px-6 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        isUp ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isUp ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      )}
                      {isUp ? 'Up' : 'Down'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#F8FAFC] whitespace-nowrap">
                    {formatKrons(tick.price)}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                      isUp ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {formatSignedKrons(tick.delta)}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                      isUp ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {formatSignedPercent(tick.deltaPct)}
                  </td>
                  <td className="py-2.5 px-6 text-right font-mono tabular-nums text-[#7D899E] whitespace-nowrap">
                    {formatTimeLabel(tick.timestamp)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </motion.section>
  );
}
