'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import { auth, googleProvider } from '@/lib/firebase';
import {
  depositKronsToWallet,
  ensureUserAndWallet,
  executeFrstTrade,
  ExecuteTradeInput,
  PurchaseRecord,
  SpendKronsInput,
  spendKronsForPurchase,
  subscribePurchases,
  subscribeTrades,
  subscribeWallet,
  TradeRecord,
  WalletData,
} from '@/lib/exchangeService';
import { ErrorBoundary } from './ErrorBoundary';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  wallet: WalletData | null;
  walletLoading: boolean;
  trades: TradeRecord[];
  tradesLoading: boolean;
  purchases: PurchaseRecord[];
  purchasesLoading: boolean;
  firestoreError: string | null;
  signInWithGoogle: () => Promise<void>;
  logOut: () => Promise<void>;
  executeTrade: (input: ExecuteTradeInput) => Promise<TradeRecord>;
  depositKrons: (amount: number) => Promise<void>;
  spendKrons: (
    input: SpendKronsInput
  ) => Promise<{ purchase: PurchaseRecord; newKronBalance: number }>;
  clearErrors: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function FirebaseProviderInner({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [walletLoadedUid, setWalletLoadedUid] = useState<string | null>(null);
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [tradesLoadedUid, setTradesLoadedUid] = useState<string | null>(null);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [purchasesLoadedUid, setPurchasesLoadedUid] = useState<string | null>(
    null
  );
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setWallet(null);
        setTrades([]);
        setPurchases([]);
        setWalletLoadedUid(null);
        setTradesLoadedUid(null);
        setPurchasesLoadedUid(null);
        setFirestoreError(null);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;
  const walletLoading = Boolean(authReady && uid && walletLoadedUid !== uid);
  const tradesLoading = Boolean(authReady && uid && tradesLoadedUid !== uid);
  const purchasesLoading = Boolean(
    authReady && uid && purchasesLoadedUid !== uid
  );

  useEffect(() => {
    if (!authReady || !uid || !user) return;

    let cancelled = false;
    let unsubWallet: (() => void) | null = null;
    let unsubTrades: (() => void) | null = null;
    let unsubPurchases: (() => void) | null = null;

    ensureUserAndWallet(user)
      .then(() => {
        if (cancelled) return;

        unsubWallet = subscribeWallet(
          uid,
          (data) => {
            if (cancelled) return;
            setWallet(data);
            setWalletLoadedUid(uid);
            setFirestoreError(null);
          },
          (err) => {
            if (cancelled) return;
            setFirestoreError(err.message);
            setWalletLoadedUid(uid);
          }
        );

        unsubTrades = subscribeTrades(
          uid,
          (items) => {
            if (cancelled) return;
            setTrades(items);
            setTradesLoadedUid(uid);
          },
          (err) => {
            if (cancelled) return;
            setFirestoreError(err.message);
            setTradesLoadedUid(uid);
          }
        );

        unsubPurchases = subscribePurchases(
          uid,
          (items) => {
            if (cancelled) return;
            setPurchases(items);
            setPurchasesLoadedUid(uid);
          },
          (err) => {
            if (cancelled) return;
            setFirestoreError(err.message);
            setPurchasesLoadedUid(uid);
          }
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setFirestoreError(err instanceof Error ? err.message : String(err));
        setWalletLoadedUid(uid);
        setTradesLoadedUid(uid);
        setPurchasesLoadedUid(uid);
      });

    return () => {
      cancelled = true;
      if (unsubWallet) unsubWallet();
      if (unsubTrades) unsubTrades();
      if (unsubPurchases) unsubPurchases();
    };
  }, [authReady, uid, user]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: string }).code)
          : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Browser blocked the Google sign-in popup. Please allow popups and try again.'
        );
      } else {
        setAuthError(
          error instanceof Error ? error.message : 'Unable to sign in with Google.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const logOut = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const executeTrade = useCallback(
    async (input: ExecuteTradeInput): Promise<TradeRecord> => {
      if (!uid || !wallet) {
        throw new Error('Sign in with Google to execute FRST trades.');
      }
      return executeFrstTrade(uid, wallet, input);
    },
    [uid, wallet]
  );

  const depositKrons = useCallback(
    async (amount: number): Promise<void> => {
      if (!uid || !wallet) {
        throw new Error('Sign in with Google to deposit Krons.');
      }
      await depositKronsToWallet(uid, wallet, amount);
    },
    [uid, wallet]
  );

  const spendKrons = useCallback(
    async (
      input: SpendKronsInput
    ): Promise<{ purchase: PurchaseRecord; newKronBalance: number }> => {
      if (!uid || !wallet) {
        throw new Error('Sign in with Google to pay with Krons.');
      }
      return spendKronsForPurchase(uid, wallet, input);
    },
    [uid, wallet]
  );

  const clearErrors = useCallback(() => {
    setAuthError(null);
    setFirestoreError(null);
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        authError,
        wallet,
        walletLoading,
        trades,
        tradesLoading,
        purchases,
        purchasesLoading,
        firestoreError,
        signInWithGoogle,
        logOut,
        executeTrade,
        depositKrons,
        spendKrons,
        clearErrors,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <FirebaseProviderInner>{children}</FirebaseProviderInner>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
