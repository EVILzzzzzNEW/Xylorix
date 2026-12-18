'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Loader2,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import { useFrstMarket } from '@/hooks/useFrstMarket';
import { useFirebase } from './FirebaseProvider';
import { FrstLiveChart } from './FrstLiveChart';
import { TradeTicket } from './TradeTicket';
import { WalletPanel } from './WalletPanel';
import { TradeHistoryTable } from './TradeHistoryTable';
import { MarketTape } from './MarketTape';
import {
  formatFrst,
  formatKrons,
  formatSignedPercent,
  formatTimeLabel,
  KRON_SYMBOL,
} from '@/lib/kron';

type ActiveSection = 'exchange' | 'wallet' | 'history' | 'market';
type RightFeedTab = 'tape' | 'orders';

const NAV_ITEMS: { id: ActiveSection; label: string }[] = [
  { id: 'exchange', label: 'Exchange' },
  { id: 'wallet', label: 'Wallet' },
  { id: 'history', label: 'History' },
  { id: 'market', label: 'Market' },
];

function SignedInExchange() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('exchange');
  const [rightFeedTab, setRightFeedTab] = useState<RightFeedTab>('tape');
  const [avatarFailed, setAvatarFailed] = useState(false);

  const market = useFrstMarket();
  const {
    user,
    trades,
    tradesLoading,
    authError,
    firestoreError,
    logOut,
    clearErrors,
  } = useFirebase();

  const bannerError = useMemo(() => {
    if (authError) return authError;
    if (!firestoreError) return null;
    if (firestoreError.includes('Quota exceeded')) {
      return 'Service temporarily busy. Please try again later.';
    }
    return 'Unable to complete the request. Please try again.';
  }, [authError, firestoreError]);

  const compactTicks = useMemo(
    () => [...market.ticks].reverse().slice(0, 12),
    [market.ticks]
  );

  const compactOrders = useMemo(() => trades.slice(0, 10), [trades]);

  return (
    <motion.div
      key="authenticated-shell"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="min-h-dvh md:h-dvh md:overflow-hidden bg-[#080B11] text-[#EEF2F8] flex flex-col"
    >
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="shrink-0 z-40 bg-[#080B11] border-b border-[#19202D]">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-5 h-12 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveSection('exchange')}
            className="font-display text-lg font-bold tracking-tight text-[#F8FAFC] hover:text-sky-300 transition-colors duration-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Xylorix
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`relative py-1 text-xs sm:text-sm font-medium transition-colors duration-400 whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#F8FAFC]'
                      : 'text-[#8D99AE] hover:text-[#E2E8F0]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="top-nav-underline"
                      transition={{ type: 'spring', stiffness: 165, damping: 28 }}
                      className="absolute left-0 right-0 -bottom-[11px] h-[2px] bg-sky-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action (Account / Sign Out) */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={logOut}
              title="Sign out"
              className="px-3 py-1 rounded-lg bg-[#121722] hover:bg-[#1A2130] border border-[#232B3B] text-xs font-medium text-[#E2E8F0] inline-flex items-center gap-2 transition-colors duration-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user?.photoURL && !avatarFailed ? (
                <Image
                  src={user.photoURL}
                  alt={user.displayName || 'Account avatar'}
                  width={18}
                  height={18}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="rounded-full object-cover"
                />
              ) : (
                <span className="w-[18px] h-[18px] rounded-full bg-sky-500/20 text-sky-300 font-semibold text-[10px] inline-flex items-center justify-center">
                  {(user?.displayName || user?.email || 'X').charAt(0).toUpperCase()}
                </span>
              )}
              <span className="hidden sm:inline max-w-[110px] truncate">
                {user?.displayName || 'Account'}
              </span>
              <LogOut className="w-3.5 h-3.5 text-[#8D99AE]" />
            </button>
          </div>
        </div>
      </header>

      {/* Optional Error Alert Banner */}
      <AnimatePresence>
        {bannerError && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-[1600px] w-full mx-auto px-3 sm:px-4 pt-2 shrink-0"
          >
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3.5 py-2 text-xs text-rose-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="break-words">{bannerError}</span>
              </div>
              <button
                type="button"
                onClick={clearErrors}
                aria-label="Dismiss error"
                className="text-rose-300 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Single-Viewport Workspace */}
      <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <AnimatePresence mode="wait">
          {activeSection === 'exchange' && (
            <motion.div
              key="view-exchange"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 min-h-0 max-w-[1600px] w-full mx-auto p-3 grid grid-cols-1 md:grid-cols-12 gap-3"
            >
              {/* LEFT SIDE: Full-Height Live FRST Chart */}
              <div className="md:col-span-7 xl:col-span-8 flex flex-col min-h-[340px] md:min-h-0">
                <FrstLiveChart
                  ticks={market.ticks}
                  tickCycleKey={market.tickCycleKey}
                  secondsLeft={market.secondsLeft}
                  currentPrice={market.currentPrice}
                  lastDelta={market.lastDelta}
                  lastDeltaPct={market.lastDeltaPct}
                  lastDirection={market.lastDirection}
                  sessionHigh={market.sessionHigh}
                  sessionLow={market.sessionLow}
                />
              </div>

              {/* RIGHT SIDE: Compact Wallet + Trade Ticket + Live Tape / Orders */}
              <div className="md:col-span-5 xl:col-span-4 flex flex-col gap-2.5 min-h-0 overflow-hidden">
                <WalletPanel
                  currentPrice={market.currentPrice}
                  compact
                  actionLabel="Details"
                  onGoToTrade={() => setActiveSection('wallet')}
                />

                <TradeTicket
                  currentPrice={market.currentPrice}
                  lastDirection={market.lastDirection}
                />

                {/* Compact Switchable Activity Feed */}
                <section className="flex-1 min-h-0 bg-[#10141D] border border-[#1E2534] rounded-xl flex flex-col overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-[#1E2534] flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-1 p-0.5 bg-[#090C12] border border-[#1E2534] rounded-md">
                      <button
                        type="button"
                        onClick={() => setRightFeedTab('tape')}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                          rightFeedTab === 'tape'
                            ? 'bg-[#1B2332] text-[#F8FAFC]'
                            : 'text-[#8D99AE] hover:text-[#CBD5E1]'
                        }`}
                      >
                        Live Tape
                      </button>
                      <button
                        type="button"
                        onClick={() => setRightFeedTab('orders')}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                          rightFeedTab === 'orders'
                            ? 'bg-[#1B2332] text-[#F8FAFC]'
                            : 'text-[#8D99AE] hover:text-[#CBD5E1]'
                        }`}
                      >
                        Orders
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setActiveSection(
                          rightFeedTab === 'tape' ? 'market' : 'history'
                        )
                      }
                      className="text-[11px] text-[#7D899E] hover:text-[#CBD5E1] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      View all
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#181F2C]">
                    {rightFeedTab === 'tape' ? (
                      compactTicks.map((tick) => {
                        const isUp = tick.direction === 'up';
                        return (
                          <div
                            key={tick.id}
                            className="px-4 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[#141A26] transition-colors"
                          >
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
                              <span className="font-mono tabular-nums text-[#F8FAFC]">
                                {formatKrons(tick.price)}
                              </span>
                            </span>
                            <span
                              className={`font-mono tabular-nums ${
                                isUp ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {formatSignedPercent(tick.deltaPct)}
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-[#6E7B91]">
                              {formatTimeLabel(tick.timestamp)}
                            </span>
                          </div>
                        );
                      })
                    ) : tradesLoading ? (
                      <div className="px-4 py-6 text-center text-xs text-[#8D99AE]">
                        Loading…
                      </div>
                    ) : compactOrders.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[#7D899E]">
                        No orders yet
                      </div>
                    ) : (
                      compactOrders.map((trade) => {
                        const isBuy = trade.side === 'buy';
                        return (
                          <div
                            key={trade.id}
                            className="px-4 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[#141A26] transition-colors"
                          >
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${
                                isBuy ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {isBuy ? 'Buy' : 'Sell'}{' '}
                              <span className="font-mono tabular-nums text-[#F8FAFC]">
                                {formatFrst(trade.frstAmount, 3)}
                              </span>
                            </span>
                            <span className="font-mono tabular-nums text-[#CBD5E1]">
                              {formatKrons(trade.totalKrons)}
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-[#6E7B91]">
                              {formatTimeLabel(trade.createdAtMs)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              </div>
            </motion.div>
          )}

          {activeSection === 'wallet' && (
            <motion.div
              key="view-wallet"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 min-h-0 overflow-y-auto"
            >
              <div className="max-w-[1440px] w-full mx-auto px-5 sm:px-8 py-6 space-y-6">
                <div className="space-y-1">
                  <h1 className="font-display text-2xl font-semibold text-[#F8FAFC] text-balance">
                    Wallet
                  </h1>
                  <p className="text-sm text-[#8D99AE]">
                    FRST holdings and Kron ({KRON_SYMBOL}) balance.
                  </p>
                </div>
                <WalletPanel
                  currentPrice={market.currentPrice}
                  onGoToTrade={() => setActiveSection('exchange')}
                />
                <TradeHistoryTable
                  maxRows={12}
                  onStartTrading={() => setActiveSection('exchange')}
                />
              </div>
            </motion.div>
          )}

          {activeSection === 'history' && (
            <motion.div
              key="view-history"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 min-h-0 overflow-y-auto"
            >
              <div className="max-w-[1440px] w-full mx-auto px-5 sm:px-8 py-6 space-y-6">
                <div className="space-y-1">
                  <h1 className="font-display text-2xl font-semibold text-[#F8FAFC] text-balance">
                    History
                  </h1>
                  <p className="text-sm text-[#8D99AE]">
                    Executed FRST / KRN spot orders.
                  </p>
                </div>
                <TradeHistoryTable
                  onStartTrading={() => setActiveSection('exchange')}
                />
              </div>
            </motion.div>
          )}

          {activeSection === 'market' && (
            <motion.div
              key="view-market"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 min-h-0 overflow-y-auto"
            >
              <div className="max-w-[1440px] w-full mx-auto px-5 sm:px-8 py-6 space-y-6">
                <div className="space-y-1">
                  <h1 className="font-display text-2xl font-semibold text-[#F8FAFC] text-balance">
                    Market
                  </h1>
                  <p className="text-sm text-[#8D99AE]">
                    Live 5-second FRST price ticks in Krons ({KRON_SYMBOL}).
                  </p>
                </div>
                <MarketTape ticks={market.ticks} maxItems={50} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </motion.div>
  );
}

export function XylorixApp() {
  const { user, authReady, signingIn, authError, signInWithGoogle, clearErrors } =
    useFirebase();

  return (
    <AnimatePresence mode="wait" initial={false}>
      {!authReady ? (
        <motion.div
          key="auth-loading"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-screen bg-[#080B11] text-[#94A3B8] flex items-center justify-center p-6"
        >
          <span className="text-sm font-medium tracking-wide">Loading…</span>
        </motion.div>
      ) : !user ? (
        <motion.main
          key="auth-gate"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-screen bg-[#080B11] text-[#EEF2F8] flex items-center justify-center p-6"
        >
          <div className="w-full max-w-sm bg-[#10141D] border border-[#1E2534] rounded-xl p-8 space-y-6">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC]">
                Xylorix
              </h1>
              <p className="text-sm text-[#8D99AE]">
                Sign in with Google to continue.
              </p>
            </div>

            <AnimatePresence>
              {authError && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span className="break-words">{authError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={clearErrors}
                    aria-label="Dismiss error"
                    className="text-rose-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={signingIn}
              className="w-full py-3 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors duration-300 cursor-pointer"
            >
              {signingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading…</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Sign in with Google</span>
                </>
              )}
            </button>
          </div>
        </motion.main>
      ) : (
        <SignedInExchange />
      )}
    </AnimatePresence>
  );
}
