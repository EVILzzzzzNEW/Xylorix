'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  Wallet,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import {
  formatFrst,
  formatKrons,
  KRON_SYMBOL,
  kronUnit,
  roundTo,
} from '@/lib/kron';

interface TradeTicketProps {
  currentPrice: number;
  lastDirection: 'up' | 'down';
}

const PERCENT_PRESETS = [25, 50, 75, 100] as const;

export function TradeTicket({ currentPrice, lastDirection }: TradeTicketProps) {
  const { user, wallet, walletLoading, executeTrade } = useFirebase();

  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [amountInput, setAmountInput] = useState<string>('1');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const parsedAmount = useMemo(() => {
    const num = Number.parseFloat(amountInput);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }, [amountInput]);

  const estimatedTotalKrons = useMemo(
    () => roundTo(parsedAmount * currentPrice, 2),
    [parsedAmount, currentPrice]
  );

  const availableKrons = wallet?.kronBalance ?? 0;
  const availableFrst = wallet?.frstBalance ?? 0;

  const maxBuyFrst = useMemo(() => {
    if (currentPrice <= 0 || availableKrons <= 0) return 0;
    return Math.floor((availableKrons / currentPrice) * 10000) / 10000;
  }, [availableKrons, currentPrice]);

  const insufficientFunds = useMemo(() => {
    if (!wallet || parsedAmount <= 0) return false;
    if (side === 'buy') {
      return estimatedTotalKrons > availableKrons + 0.0001;
    }
    return parsedAmount > availableFrst + 0.000001;
  }, [
    wallet,
    parsedAmount,
    side,
    estimatedTotalKrons,
    availableKrons,
    availableFrst,
  ]);

  const handlePercentClick = (pct: number) => {
    setFeedback(null);
    if (side === 'buy') {
      const next = Math.floor(maxBuyFrst * (pct / 100) * 10000) / 10000;
      setAmountInput(next > 0 ? String(next) : '0');
    } else {
      const next = Math.floor(availableFrst * (pct / 100) * 10000) / 10000;
      setAmountInput(next > 0 ? String(next) : '0');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!user || !wallet) return;

    if (parsedAmount <= 0) {
      setFeedback({
        type: 'error',
        message: 'Enter a FRST quantity greater than zero.',
      });
      return;
    }
    if (insufficientFunds) {
      setFeedback({
        type: 'error',
        message:
          side === 'buy'
            ? 'Not enough Krons in your wallet for this order.'
            : 'Not enough FRST in your wallet for this sale.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const trade = await executeTrade({
        side,
        frstAmount: parsedAmount,
        pricePerFrst: currentPrice,
      });
      setFeedback({
        type: 'success',
        message: `${
          trade.side === 'buy' ? 'Bought' : 'Sold'
        } ${formatFrst(trade.frstAmount)} FRST for ${formatKrons(
          trade.totalKrons,
          true
        )}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to execute FRST trade.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.aside
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="bg-[#10141D] border border-[#1E2534] rounded-xl flex flex-col overflow-hidden shrink-0"
    >
      {/* Ticket Header */}
      <div className="px-3.5 py-2 border-b border-[#1E2534] flex items-center justify-between gap-2">
        <h2 className="font-display text-xs font-semibold text-[#F8FAFC]">
          Trade FRST
        </h2>
        <div className="flex items-center gap-1.5 text-[11px]">
          <span className="text-[#7D899E]">1 FRST =</span>
          <span
            className={`font-mono tabular-nums font-semibold transition-colors duration-700 ${
              lastDirection === 'up' ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatKrons(currentPrice)}
          </span>
        </div>
      </div>

      {/* Buy / Sell Segmented Tabs */}
      <div className="px-3.5 pt-2.5">
        <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#090C12] border border-[#1E2534] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setSide('buy');
              setFeedback(null);
            }}
            className={`relative py-1.5 text-xs font-semibold rounded-md transition-colors duration-500 cursor-pointer whitespace-nowrap ${
              side === 'buy'
                ? 'text-emerald-300'
                : 'text-[#8D99AE] hover:text-[#E2E8F0]'
            }`}
          >
            {side === 'buy' && (
              <motion.span
                layoutId="trade-side-pill"
                transition={{ type: 'spring', stiffness: 170, damping: 28 }}
                className="absolute inset-0 bg-emerald-500/15 border border-emerald-500/35 rounded-md"
              />
            )}
            <span className="relative z-10 inline-flex items-center justify-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5" />
              Buy FRST
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSide('sell');
              setFeedback(null);
            }}
            className={`relative py-1.5 text-xs font-semibold rounded-md transition-colors duration-500 cursor-pointer whitespace-nowrap ${
              side === 'sell'
                ? 'text-rose-300'
                : 'text-[#8D99AE] hover:text-[#E2E8F0]'
            }`}
          >
            {side === 'sell' && (
              <motion.span
                layoutId="trade-side-pill"
                transition={{ type: 'spring', stiffness: 170, damping: 28 }}
                className="absolute inset-0 bg-rose-500/15 border border-rose-500/35 rounded-md"
              />
            )}
            <span className="relative z-10 inline-flex items-center justify-center gap-1">
              <ArrowDownRight className="w-3.5 h-3.5" />
              Sell FRST
            </span>
          </button>
        </div>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="px-3.5 py-2.5 space-y-2.5">
        {/* Available Balance Summary */}
        <div className="flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1 text-[#8D99AE]">
            <Wallet className="w-3 h-3 text-[#64748B]" />
            {side === 'buy' ? 'Available' : 'Available FRST'}
          </span>
          <span className="font-mono tabular-nums font-medium text-[#E2E8F0]">
            {walletLoading
              ? 'Loading…'
              : side === 'buy'
              ? formatKrons(availableKrons, true)
              : `${formatFrst(availableFrst)} FRST`}
          </span>
        </div>

        {/* FRST Amount Input */}
        <div className="space-y-1.5">
          <div className="relative">
            <input
              id="frst-amount-input"
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                setFeedback(null);
              }}
              aria-label="Amount in FRST"
              placeholder="0.00"
              className="w-full bg-[#090C12] border border-[#232B3B] focus:border-sky-400/70 focus:outline-none rounded-lg px-3 py-2 pr-14 font-mono tabular-nums text-sm text-[#F8FAFC] placeholder:text-[#475569] transition-colors duration-300"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] font-semibold text-[#8D99AE]">
              FRST
            </span>
          </div>

          {/* Quick Allocation Presets */}
          <div className="grid grid-cols-4 gap-1.5">
            {PERCENT_PRESETS.map((pct) => (
              <button
                key={pct}
                type="button"
                disabled={!wallet}
                onClick={() => handlePercentClick(pct)}
                className="py-1 text-[11px] font-mono tabular-nums font-medium rounded-md bg-[#141A26] border border-[#232B3B] text-[#9BA6BA] hover:text-[#F8FAFC] hover:border-[#334155] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-300 cursor-pointer"
              >
                {pct === 100 ? 'Max' : `${pct}%`}
              </button>
            ))}
          </div>
        </div>

        {/* Order Summary Breakdown */}
        <div className="flex items-center justify-between pt-2 border-t border-[#19202D] text-xs">
          <span className="text-[#8D99AE]">
            {side === 'buy' ? 'Total' : 'Proceeds'}{' '}
            <span className="text-[11px] text-emerald-400/90">
              · {KRON_SYMBOL}0 fee
            </span>
          </span>
          <span className="font-mono tabular-nums font-semibold text-[#F8FAFC]">
            {formatKrons(estimatedTotalKrons)}{' '}
            <span className="text-[11px] font-sans font-normal text-[#8D99AE]">
              {kronUnit(estimatedTotalKrons)}
            </span>
          </span>
        </div>

        {/* Feedback Banner */}
        <AnimatePresence mode="wait">
          {feedback && (
            <motion.div
              key={feedback.message}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] leading-snug border flex items-start gap-1.5 ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {feedback.type === 'success' && (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Primary Action Button */}
        <button
          type="submit"
          disabled={
            submitting || walletLoading || parsedAmount <= 0 || insufficientFunds
          }
          className={`w-full py-2 px-4 rounded-lg font-semibold text-xs inline-flex items-center justify-center gap-2 transition-all duration-400 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            side === 'buy'
              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              : 'bg-rose-500 hover:bg-rose-400 text-white'
          }`}
        >
          {submitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Loading…</span>
            </>
          ) : insufficientFunds ? (
            <span>
              {side === 'buy' ? 'Insufficient Krons' : 'Insufficient FRST'}
            </span>
          ) : (
            <span>
              {side === 'buy' ? 'Buy' : 'Sell'} {formatFrst(parsedAmount)} FRST
            </span>
          )}
        </button>
      </form>
    </motion.aside>
  );
}
