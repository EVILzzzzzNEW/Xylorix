'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import {
  formatFrst,
  formatKrons,
  formatShortDateTime,
  formatSignedKrons,
  formatSignedPercent,
  KRON_SYMBOL,
  kronUnit,
  MAX_DEPOSIT_KRONS,
} from '@/lib/kron';

interface WalletPanelProps {
  currentPrice: number;
  compact?: boolean;
  onGoToTrade?: () => void;
  actionLabel?: string;
}

const DEPOSIT_PRESETS = [1000, 5000, 25000] as const;

export function WalletPanel({
  currentPrice,
  compact = false,
  onGoToTrade,
  actionLabel = 'Trade FRST',
}: WalletPanelProps) {
  const { user, wallet, walletLoading, purchases, purchasesLoading, depositKrons } =
    useFirebase();

  const [customDeposit, setCustomDeposit] = useState<string>('2500');
  const [depositing, setDepositing] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [depositMsg, setDepositMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const metrics = useMemo(() => {
    const frstBalance = wallet?.frstBalance ?? 0;
    const kronBalance = wallet?.kronBalance ?? 0;
    const avgEntryPrice = wallet?.avgEntryPrice ?? 0;
    const totalDepositedKrons = wallet?.totalDepositedKrons ?? 0;

    const frstValueKrons = frstBalance * currentPrice;
    const totalEquityKrons = kronBalance + frstValueKrons;
    const totalPnlKrons = totalEquityKrons - totalDepositedKrons;
    const totalPnlPct =
      totalDepositedKrons > 0 ? (totalPnlKrons / totalDepositedKrons) * 100 : 0;

    const positionPnlKrons =
      frstBalance > 0 && avgEntryPrice > 0
        ? (currentPrice - avgEntryPrice) * frstBalance
        : 0;
    const positionPnlPct =
      frstBalance > 0 && avgEntryPrice > 0
        ? ((currentPrice - avgEntryPrice) / avgEntryPrice) * 100
        : 0;

    return {
      frstBalance,
      kronBalance,
      avgEntryPrice,
      totalDepositedKrons,
      frstValueKrons,
      totalEquityKrons,
      totalPnlKrons,
      totalPnlPct,
      positionPnlKrons,
      positionPnlPct,
    };
  }, [wallet, currentPrice]);

  const handleDeposit = async (amount: number) => {
    setDepositMsg(null);
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_DEPOSIT_KRONS) {
      setDepositMsg({
        type: 'error',
        text: `Enter a deposit between ${KRON_SYMBOL}1 and ${KRON_SYMBOL}${MAX_DEPOSIT_KRONS.toLocaleString()}.`,
      });
      return;
    }

    setDepositing(true);
    try {
      await depositKrons(amount);
      setDepositMsg({
        type: 'success',
        text: `Added ${formatKrons(amount, true)} to your wallet.`,
      });
    } catch (err) {
      setDepositMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to deposit Krons.',
      });
    } finally {
      setDepositing(false);
    }
  };

  if (compact) {
    return (
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="bg-[#10141D] border border-[#1E2534] rounded-xl overflow-hidden shrink-0"
      >
        <div className="px-3.5 py-2 border-b border-[#1E2534] flex items-center justify-between gap-2">
          <span className="font-display text-xs font-semibold text-[#F8FAFC]">
            Wallet
          </span>
          {onGoToTrade && (
            <button
              type="button"
              onClick={onGoToTrade}
              className="text-[11px] font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              {actionLabel}
            </button>
          )}
        </div>

        {walletLoading ? (
          <div className="px-3.5 py-3 text-xs text-[#8D99AE]">Loading…</div>
        ) : (
          <div className="grid grid-cols-3 divide-x divide-[#1E2534]">
            <div className="px-3 py-2 min-w-0">
              <div className="text-[10px] text-[#7D899E]">FRST</div>
              <div className="font-mono tabular-nums text-xs font-semibold text-[#F8FAFC] truncate">
                {formatFrst(metrics.frstBalance, 3)}
              </div>
              <div className="font-mono tabular-nums text-[10px] text-[#7D899E] truncate">
                {formatKrons(metrics.frstValueKrons)}
              </div>
            </div>

            <div className="px-3 py-2 min-w-0">
              <div className="text-[10px] text-[#7D899E]">Krons</div>
              <div className="font-mono tabular-nums text-xs font-semibold text-[#F8FAFC] truncate">
                {formatKrons(metrics.kronBalance)}
              </div>
              <div className="text-[10px] text-[#7D899E] truncate">
                Available
              </div>
            </div>

            <div className="px-3 py-2 min-w-0">
              <div className="text-[10px] text-[#7D899E]">Portfolio</div>
              <div className="font-mono tabular-nums text-xs font-semibold text-[#F8FAFC] truncate">
                {formatKrons(metrics.totalEquityKrons)}
              </div>
              <div
                className={`font-mono tabular-nums text-[10px] truncate ${
                  metrics.totalPnlKrons >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {formatSignedPercent(metrics.totalPnlPct)}
              </div>
            </div>
          </div>
        )}
      </motion.section>
    );
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
      className="bg-[#10141D] border border-[#1E2534] rounded-xl overflow-hidden"
    >
      {/* Wallet Header */}
      <div className="px-6 py-5 border-b border-[#1E2534] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
            Your Wallet
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#8D99AE]">
            <span>{user?.displayName || user?.email}</span>
            <span aria-hidden="true">·</span>
            <span>{wallet?.tradeCount ?? 0} executed trades</span>
          </div>
        </div>

        {onGoToTrade && (
          <button
            type="button"
            onClick={onGoToTrade}
            className="px-4 py-2 rounded-lg bg-[#182030] hover:bg-[#222D42] border border-[#28344B] text-xs font-medium text-[#E2E8F0] transition-colors duration-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {actionLabel}
          </button>
        )}
      </div>

      {/* 4-Column Flat KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#1E2534]">
        <div className="p-6 space-y-1.5">
          <div className="text-xs text-[#8D99AE]">FRST Balance</div>
          {walletLoading ? (
            <div className="text-sm text-[#8D99AE]">Loading…</div>
          ) : (
            <div className="font-mono tabular-nums text-2xl font-semibold text-[#F8FAFC]">
              {formatFrst(metrics.frstBalance)}{' '}
              <span className="text-sm font-medium text-sky-400">FRST</span>
            </div>
          )}
          <div className="font-mono tabular-nums text-xs text-[#7D899E]">
            Worth {formatKrons(metrics.frstValueKrons, true)}
          </div>
        </div>

        <div className="p-6 space-y-1.5">
          <div className="text-xs text-[#8D99AE]">Kron Balance</div>
          {walletLoading ? (
            <div className="text-sm text-[#8D99AE]">Loading…</div>
          ) : (
            <div className="font-mono tabular-nums text-2xl font-semibold text-[#F8FAFC]">
              {formatKrons(metrics.kronBalance)}
            </div>
          )}
          <div className="text-xs text-[#7D899E]">
            Available {kronUnit(metrics.kronBalance)} for spot orders
          </div>
        </div>

        <div className="p-6 space-y-1.5">
          <div className="text-xs text-[#8D99AE]">Total Portfolio Value</div>
          {walletLoading ? (
            <div className="text-sm text-[#8D99AE]">Loading…</div>
          ) : (
            <div className="font-mono tabular-nums text-2xl font-semibold text-[#F8FAFC]">
              {formatKrons(metrics.totalEquityKrons)}
            </div>
          )}
          <div
            className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs ${
              metrics.totalPnlKrons >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {metrics.totalPnlKrons >= 0 ? (
              <ArrowUpRight className="w-3.5 h-3.5" />
            ) : (
              <ArrowDownRight className="w-3.5 h-3.5" />
            )}
            <span>{formatSignedKrons(metrics.totalPnlKrons)}</span>
            <span>({formatSignedPercent(metrics.totalPnlPct)})</span>
          </div>
        </div>

        <div className="p-6 space-y-1.5">
          <div className="text-xs text-[#8D99AE]">Avg. FRST Entry</div>
          {walletLoading ? (
            <div className="text-sm text-[#8D99AE]">Loading…</div>
          ) : (
            <div className="font-mono tabular-nums text-2xl font-semibold text-[#F8FAFC]">
              {metrics.avgEntryPrice > 0
                ? formatKrons(metrics.avgEntryPrice)
                : `${KRON_SYMBOL}0.00`}
            </div>
          )}
          <div className="font-mono tabular-nums text-xs">
            {metrics.frstBalance > 0 && metrics.avgEntryPrice > 0 ? (
              <span
                className={
                  metrics.positionPnlKrons >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }
              >
                Open P&amp;L {formatSignedKrons(metrics.positionPnlKrons)} (
                {formatSignedPercent(metrics.positionPnlPct)})
              </span>
            ) : (
              <span className="text-[#7D899E]">No open FRST position</span>
            )}
          </div>
        </div>
      </div>

      {/* Kron Deposit Section */}
      <div className="px-6 py-5 border-t border-[#1E2534] bg-[#0D1119] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
              Add Krons ({KRON_SYMBOL}) to Wallet
            </h3>
            <p className="text-xs text-[#8D99AE]">
              Add Krons to your Xylorix wallet to buy more FRST.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {DEPOSIT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={depositing || walletLoading}
                onClick={() => handleDeposit(preset)}
                className="px-3.5 py-2 rounded-lg bg-[#141A26] hover:bg-[#1C2434] border border-[#252E40] font-mono tabular-nums text-xs font-medium text-[#E2E8F0] transition-colors duration-300 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                +{formatKrons(preset)}
              </button>
            ))}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleDeposit(Number.parseFloat(customDeposit));
              }}
              className="flex items-center gap-2"
            >
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#7D899E]">
                  {KRON_SYMBOL}
                </span>
                <input
                  type="number"
                  min="1"
                  max={MAX_DEPOSIT_KRONS}
                  step="any"
                  value={customDeposit}
                  onChange={(e) => setCustomDeposit(e.target.value)}
                  aria-label="Custom Kron deposit amount"
                  className="w-32 bg-[#090C12] border border-[#252E40] focus:border-sky-400/70 focus:outline-none rounded-lg pl-7 pr-3 py-2 font-mono tabular-nums text-xs text-[#F8FAFC]"
                />
              </div>
              <button
                type="submit"
                disabled={depositing || walletLoading}
                className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors duration-300 whitespace-nowrap cursor-pointer"
              >
                {depositing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Loading…</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Deposit</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {depositMsg && (
            <motion.div
              key={depositMsg.text}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className={`rounded-lg px-3.5 py-2.5 text-xs border inline-flex items-center gap-2 ${
                depositMsg.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {depositMsg.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{depositMsg.text}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Connected Apps & External Kron Payments */}
      <div className="px-6 py-5 border-t border-[#1E2534] bg-[#10141D] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
              Xylorix Pay · External App Purchases
            </h3>
            <p className="text-xs text-[#8D99AE]">
              Connect another web app to spend Krons ({KRON_SYMBOL}) directly from
              this wallet in real time via <span className="font-mono text-[#CBD5E1]">/pay</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const origin =
                  typeof window !== 'undefined' ? window.location.origin : '';
                const sample = `${origin}/pay?app=MyShop&item=Item&amount=100&orderId=ord_001`;
                navigator.clipboard?.writeText(sample).then(() => {
                  setCopiedUrl(true);
                  window.setTimeout(() => setCopiedUrl(false), 2000);
                });
              }}
              className="px-3.5 py-2 rounded-lg bg-[#141A26] hover:bg-[#1C2434] border border-[#252E40] text-xs font-medium text-[#E2E8F0] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied Pay URL</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#8D99AE]" />
                  <span>Copy Pay URL</span>
                </>
              )}
            </button>

            <Link
              href="/pay?app=Demo+Store&item=Sample+Item&amount=50&orderId=demo_001"
              className="px-3.5 py-2 rounded-lg bg-[#182030] hover:bg-[#222D42] border border-[#28344B] text-xs font-medium text-sky-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <span>Test Checkout ({KRON_SYMBOL}50)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Recent External Purchases */}
        <div className="border-t border-[#19202D] pt-3">
          {purchasesLoading ? (
            <div className="text-xs text-[#8D99AE] py-2">Loading…</div>
          ) : purchases.length === 0 ? (
            <div className="text-xs text-[#7D899E] py-1">
              No external app purchases yet. Payments made through Xylorix Pay appear
              here immediately.
            </div>
          ) : (
            <div className="divide-y divide-[#181F2C]">
              {purchases.slice(0, 8).map((p) => (
                <div
                  key={p.id}
                  className="py-2.5 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-[#F8FAFC]">{p.itemName}</span>
                    <span className="text-[#6E7B91] mx-1.5">·</span>
                    <span className="text-[#8D99AE]">{p.appName}</span>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="font-mono tabular-nums font-medium text-rose-400">
                      -{formatKrons(p.amountKrons)}
                    </span>
                    <span className="font-mono tabular-nums text-[#6E7B91] hidden sm:inline">
                      {formatShortDateTime(p.createdAtMs)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}

