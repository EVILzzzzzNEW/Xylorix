'use client';

import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDownRight, ArrowUpRight, Search } from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import {
  formatFrst,
  formatKrons,
  formatShortDateTime,
  kronUnit,
} from '@/lib/kron';

interface TradeHistoryTableProps {
  maxRows?: number;
  onStartTrading?: () => void;
}

type SideFilter = 'all' | 'buy' | 'sell';

export function TradeHistoryTable({
  maxRows,
  onStartTrading,
}: TradeHistoryTableProps) {
  const { trades, tradesLoading } = useFirebase();
  const [filter, setFilter] = useState<SideFilter>('all');
  const [search, setSearch] = useState('');

  const filteredTrades = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = trades.filter((t) => {
      if (filter !== 'all' && t.side !== filter) return false;
      if (!q) return true;
      return (
        t.side.includes(q) ||
        t.pricePerFrst.toFixed(2).includes(q) ||
        t.frstAmount.toString().includes(q) ||
        t.totalKrons.toFixed(2).includes(q)
      );
    });
    if (maxRows) {
      list = list.slice(0, maxRows);
    }
    return list;
  }, [trades, filter, search, maxRows]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
      className="bg-[#10141D] border border-[#1E2534] rounded-xl overflow-hidden"
    >
      {/* Header + Controls */}
      <div className="px-6 py-4 border-b border-[#1E2534] flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Order History
          </h2>
          <p className="text-xs text-[#8D99AE] mt-0.5">
            Executed FRST / KRN spot orders
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter price or size"
              aria-label="Filter order history"
              className="w-44 bg-[#090C12] border border-[#232B3B] focus:border-sky-400/70 focus:outline-none rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#EEF2F8] placeholder:text-[#55637A]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#090C12] border border-[#1E2534] rounded-lg">
            {(['all', 'buy', 'sell'] as const).map((tab) => {
              const active = filter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors duration-300 capitalize cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#1B2332] text-[#F8FAFC]'
                      : 'text-[#8D99AE] hover:text-[#CBD5E1]'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'buy' ? 'Buys' : 'Sells'}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Table Content */}
      {tradesLoading ? (
        <div className="px-6 py-10 text-center text-xs text-[#8D99AE]">
          Loading…
        </div>
      ) : filteredTrades.length === 0 ? (
        <div className="px-6 py-12 text-center space-y-3">
          <p className="text-sm font-medium text-[#CBD5E1]">
            {trades.length === 0
              ? 'No FRST trades recorded yet'
              : 'No orders match your current filter'}
          </p>
          <p className="text-xs text-[#7D899E]">
            {trades.length === 0
              ? 'Buy or sell FRST on the exchange and your orders will appear here.'
              : 'Try clearing your filter to view all trades.'}
          </p>
          {trades.length === 0 && onStartTrading && (
            <button
              type="button"
              onClick={onStartTrading}
              className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
            >
              Place First FRST Order
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#19202D] bg-[#0D1119] text-[11px] font-medium text-[#7D899E]">
                <th className="py-3 px-6">Side</th>
                <th className="py-3 px-4">Pair</th>
                <th className="py-3 px-4 text-right">Amount (FRST)</th>
                <th className="py-3 px-4 text-right">Execution Price</th>
                <th className="py-3 px-4 text-right">Total (Krons)</th>
                <th className="py-3 px-6 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#181F2C] text-xs">
              {filteredTrades.map((trade) => {
                const isBuy = trade.side === 'buy';
                return (
                  <tr
                    key={trade.id}
                    className="hover:bg-[#141A26] transition-colors duration-300"
                  >
                    <td className="py-3 px-6 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          isBuy ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isBuy ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        {isBuy ? 'Buy' : 'Sell'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#CBD5E1] whitespace-nowrap">
                      FRST / KRN
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F8FAFC] whitespace-nowrap">
                      {formatFrst(trade.frstAmount)} FRST
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#CBD5E1] whitespace-nowrap">
                      {formatKrons(trade.pricePerFrst)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F8FAFC] whitespace-nowrap">
                      {formatKrons(trade.totalKrons)}{' '}
                      <span className="text-[#7D899E] font-sans">
                        {kronUnit(trade.totalKrons)}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums text-[#7D899E] whitespace-nowrap">
                      {formatShortDateTime(trade.createdAtMs)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </motion.section>
  );
}
