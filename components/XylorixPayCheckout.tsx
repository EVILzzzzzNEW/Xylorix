'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  LogIn,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import { formatKrons, KRON_SYMBOL, kronUnit, roundTo } from '@/lib/kron';

function parseSafeReturnUrl(raw: string | null): URL | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function XylorixPayCheckout() {
  const searchParams = useSearchParams();
  const {
    user,
    authReady,
    signingIn,
    authError,
    wallet,
    walletLoading,
    signInWithGoogle,
    spendKrons,
  } = useFirebase();

  const appName = (searchParams.get('app') || 'Connected App').trim().slice(0, 80);
  const itemName = (searchParams.get('item') || 'Item').trim().slice(0, 120);
  const orderId = (searchParams.get('orderId') || '').trim().slice(0, 128);
  const rawAmount = Number.parseFloat(searchParams.get('amount') || '0');
  const amountKrons = Number.isFinite(rawAmount) && rawAmount > 0 ? roundTo(rawAmount, 2) : 0;
  const safeReturnUrl = useMemo(
    () => parseSafeReturnUrl(searchParams.get('returnUrl')),
    [searchParams]
  );

  const [paying, setPaying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    purchaseId: string;
    orderId: string;
    newKronBalance: number;
  } | null>(null);

  const availableKrons = wallet?.kronBalance ?? 0;
  const remainingAfter = roundTo(availableKrons - amountKrons, 2);
  const insufficient = amountKrons > 0 && remainingAfter < -0.0001;

  const notifyExternalApp = (payload: Record<string, unknown>) => {
    const targetOrigin = safeReturnUrl ? safeReturnUrl.origin : '*';
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(payload, targetOrigin);
      }
    } catch {
      // Ignore cross-origin opener restrictions
    }
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, targetOrigin);
      }
    } catch {
      // Ignore cross-origin parent restrictions
    }
  };

  const buildReturnHref = (status: 'paid' | 'cancelled', purchaseId?: string, resolvedOrderId?: string) => {
    if (!safeReturnUrl) return null;
    const url = new URL(safeReturnUrl.toString());
    url.searchParams.set('xylorix_status', status);
    if (resolvedOrderId) url.searchParams.set('orderId', resolvedOrderId);
    if (purchaseId) url.searchParams.set('purchaseId', purchaseId);
    if (amountKrons > 0) url.searchParams.set('amount', String(amountKrons));
    return url.toString();
  };

  const handleConfirmPayment = async () => {
    if (amountKrons <= 0 || insufficient || paying) return;
    setErrorMsg(null);
    setPaying(true);

    try {
      const result = await spendKrons({
        appName,
        itemName,
        orderId: orderId || undefined,
        amountKrons,
      });

      setReceipt({
        purchaseId: result.purchase.id,
        orderId: result.purchase.orderId,
        newKronBalance: result.newKronBalance,
      });

      notifyExternalApp({
        type: 'XYLORIX_PAY_RESULT',
        status: 'paid',
        purchaseId: result.purchase.id,
        orderId: result.purchase.orderId,
        appName: result.purchase.appName,
        itemName: result.purchase.itemName,
        amountKrons: result.purchase.amountKrons,
        newKronBalance: result.newKronBalance,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to complete payment.'
      );
    } finally {
      setPaying(false);
    }
  };

  const handleCancel = () => {
    notifyExternalApp({
      type: 'XYLORIX_PAY_RESULT',
      status: 'cancelled',
      orderId,
      appName,
      itemName,
      amountKrons,
    });
    const backHref = buildReturnHref('cancelled', undefined, orderId);
    if (backHref) {
      window.location.assign(backHref);
    } else if (window.opener && !window.opener.closed) {
      window.close();
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#080B11] text-[#94A3B8] flex items-center justify-center p-6">
        <span className="text-sm font-medium tracking-wide">Loading…</span>
      </div>
    );
  }

  if (!user) {
    return (
      <main className="min-h-dvh bg-[#080B11] text-[#EEF2F8] flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-sm bg-[#10141D] border border-[#1E2534] rounded-xl p-8 space-y-6"
        >
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC]">
              Xylorix Pay
            </h1>
            <p className="text-sm text-[#8D99AE]">
              Sign in with Google to authorize this payment.
            </p>
          </div>

          {authError && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={signingIn}
            className="w-full py-3 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
        </motion.div>
      </main>
    );
  }

  const returnPaidHref = receipt
    ? buildReturnHref('paid', receipt.purchaseId, receipt.orderId)
    : null;

  return (
    <main className="min-h-dvh bg-[#080B11] text-[#EEF2F8] flex items-center justify-center p-4 sm:p-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md bg-[#10141D] border border-[#1E2534] rounded-xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#1E2534] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-sky-400" />
            <span className="font-display text-base font-bold text-[#F8FAFC]">
              Xylorix Pay
            </span>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#8D99AE] hover:text-[#F8FAFC] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Exchange</span>
          </Link>
        </div>

        <AnimatePresence mode="wait">
          {receipt ? (
            <motion.div
              key="paid-receipt"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="p-6 space-y-5"
            >
              <div className="flex items-center gap-3 text-emerald-400">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <div>
                  <h1 className="font-display text-lg font-semibold text-[#F8FAFC]">
                    Payment Complete
                  </h1>
                  <p className="text-xs text-[#8D99AE]">
                    Deducted from your Xylorix wallet in real time.
                  </p>
                </div>
              </div>

              <div className="border-y border-[#19202D] py-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#8D99AE]">App</span>
                  <span className="text-[#F8FAFC] font-medium">{appName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8D99AE]">Item</span>
                  <span className="text-[#F8FAFC] font-medium">{itemName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8D99AE]">Paid</span>
                  <span className="font-mono tabular-nums font-semibold text-rose-400">
                    -{formatKrons(amountKrons, true)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8D99AE]">New Balance</span>
                  <span className="font-mono tabular-nums font-semibold text-[#F8FAFC]">
                    {formatKrons(receipt.newKronBalance, true)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                {returnPaidHref ? (
                  <a
                    href={returnPaidHref}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Return to {appName}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => window.close()}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Done
                  </button>
                )}
                <Link
                  href="/"
                  className="py-2.5 px-4 rounded-lg bg-[#161C28] hover:bg-[#1E2738] border border-[#252E40] text-xs font-medium text-[#E2E8F0] text-center transition-colors"
                >
                  Open Wallet
                </Link>
              </div>
            </motion.div>
          ) : amountKrons <= 0 ? (
            <div key="invalid-amount" className="p-6 space-y-4">
              <h1 className="font-display text-lg font-semibold text-[#F8FAFC]">
                Invalid payment request
              </h1>
              <p className="text-xs text-[#8D99AE] leading-relaxed">
                Pass <span className="font-mono text-[#CBD5E1]">?app=...&amp;item=...&amp;amount=100</span>{' '}
                in the URL to request a Kron ({KRON_SYMBOL}) payment from Xylorix.
              </p>
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors"
              >
                Back to Xylorix
              </Link>
            </div>
          ) : (
            <div key="confirm-pay" className="p-6 space-y-5">
              <div className="space-y-1">
                <div className="text-xs text-[#8D99AE]">{appName}</div>
                <h1 className="font-display text-xl font-semibold text-[#F8FAFC]">
                  {itemName}
                </h1>
                <div className="font-mono tabular-nums text-3xl font-semibold text-[#F8FAFC] pt-1">
                  {formatKrons(amountKrons)}{' '}
                  <span className="text-sm font-sans font-normal text-[#8D99AE]">
                    {kronUnit(amountKrons)}
                  </span>
                </div>
              </div>

              <div className="border-y border-[#19202D] py-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[#8D99AE]">
                    <Wallet className="w-3.5 h-3.5 text-[#64748B]" />
                    Your Xylorix Balance
                  </span>
                  <span className="font-mono tabular-nums font-medium text-[#F8FAFC]">
                    {walletLoading ? 'Loading…' : formatKrons(availableKrons, true)}
                  </span>
                </div>
                {!walletLoading && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#8D99AE]">After Payment</span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        insufficient ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {insufficient
                        ? 'Insufficient Krons'
                        : formatKrons(remainingAfter, true)}
                    </span>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={paying || walletLoading || insufficient}
                  onClick={handleConfirmPayment}
                  className="w-full py-3 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {paying ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Loading…</span>
                    </>
                  ) : insufficient ? (
                    <span>Insufficient Krons</span>
                  ) : (
                    <span>
                      Pay {formatKrons(amountKrons, true)}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleCancel}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#161C28] hover:bg-[#1E2738] border border-[#252E40] text-xs font-medium text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </AnimatePresence>
      </motion.div>
    </main>
  );
}
