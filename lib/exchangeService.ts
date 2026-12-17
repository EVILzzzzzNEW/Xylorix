'use client';

import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { MAX_DEPOSIT_KRONS, roundTo, STARTER_KRONS } from './kron';

export interface WalletData {
  ownerId: string;
  kronBalance: number;
  frstBalance: number;
  avgEntryPrice: number;
  totalDepositedKrons: number;
  tradeCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TradeRecord {
  id: string;
  ownerId: string;
  side: 'buy' | 'sell';
  asset: 'FRST';
  quoteCurrency: 'KRON';
  frstAmount: number;
  pricePerFrst: number;
  totalKrons: number;
  createdAtMs: number;
}

export interface ExecuteTradeInput {
  side: 'buy' | 'sell';
  frstAmount: number;
  pricePerFrst: number;
}

export interface PurchaseRecord {
  id: string;
  ownerId: string;
  appName: string;
  itemName: string;
  orderId: string;
  amountKrons: number;
  createdAtMs: number;
}

export interface SpendKronsInput {
  appName: string;
  itemName: string;
  orderId?: string;
  amountKrons: number;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeText(value: string | null | undefined, maxLen: number, fallback: string): string {
  const cleaned = (value ?? '').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function generateSortableTradeId(): string {
  const revTs = (9999999999999 - Date.now()).toString().padStart(13, '0');
  const suffix = Math.random().toString(36).slice(2, 8);
  const id = `t_${revTs}_${suffix}`;
  return VALID_ID_REGEX.test(id) ? id.slice(0, 128) : `t_${revTs}_000001`;
}

/**
 * Ensures the signed-in user's profile and primary wallet exist in Firestore.
 * Creates both in one atomic batch on first login.
 */
export async function ensureUserAndWallet(user: User): Promise<void> {
  const uid = user.uid;
  if (!VALID_ID_REGEX.test(uid)) {
    throw new Error('Invalid user identifier format.');
  }

  const userPath = `users/${uid}`;
  const walletPath = `users/${uid}/wallets/primary`;
  const userRef = doc(db, 'users', uid);
  const walletRef = doc(db, 'users', uid, 'wallets', 'primary');

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const displayName = sanitizeText(user.displayName, 120, 'Xylorix Trader');
  const email = sanitizeText(user.email, 254, 'trader@xylorix.app');
  const photoURL = (user.photoURL ?? '').trim().slice(0, 500);

  if (!userSnap.exists()) {
    const batch = writeBatch(db);
    batch.set(userRef, {
      uid,
      displayName,
      email,
      photoURL,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(walletRef, {
      ownerId: uid,
      kronBalance: STARTER_KRONS,
      frstBalance: 0,
      avgEntryPrice: 0,
      totalDepositedKrons: STARTER_KRONS,
      tradeCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, walletPath);
    }
    return;
  }

  // Sync profile only if display details changed
  const existingData = userSnap.data();
  if (
    existingData.displayName !== displayName ||
    existingData.email !== email ||
    existingData.photoURL !== photoURL
  ) {
    try {
      await updateDoc(userRef, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  // Ensure primary wallet exists
  let walletSnap;
  try {
    walletSnap = await getDoc(walletRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, walletPath);
  }

  if (!walletSnap.exists()) {
    const batch = writeBatch(db);
    batch.set(walletRef, {
      ownerId: uid,
      kronBalance: STARTER_KRONS,
      frstBalance: 0,
      avgEntryPrice: 0,
      totalDepositedKrons: STARTER_KRONS,
      tradeCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, walletPath);
    }
  }
}

export function subscribeWallet(
  uid: string,
  onData: (wallet: WalletData | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const walletPath = `users/${uid}/wallets/primary`;
  const walletRef = doc(db, 'users', uid, 'wallets', 'primary');

  return onSnapshot(
    walletRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        ownerId: String(d.ownerId),
        kronBalance: Number(d.kronBalance ?? 0),
        frstBalance: Number(d.frstBalance ?? 0),
        avgEntryPrice: Number(d.avgEntryPrice ?? 0),
        totalDepositedKrons: Number(d.totalDepositedKrons ?? 0),
        tradeCount: Number(d.tradeCount ?? 0),
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, walletPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeTrades(
  uid: string,
  onData: (trades: TradeRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const tradesPath = `users/${uid}/trades`;
  const q = query(
    collection(db, 'users', uid, 'trades'),
    where('ownerId', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: TradeRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId),
          side: d.side === 'sell' ? 'sell' : 'buy',
          asset: 'FRST',
          quoteCurrency: 'KRON',
          frstAmount: Number(d.frstAmount ?? 0),
          pricePerFrst: Number(d.pricePerFrst ?? 0),
          totalKrons: Number(d.totalKrons ?? 0),
          createdAtMs: timestampToMs(d.createdAt),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, tradesPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function executeFrstTrade(
  uid: string,
  wallet: WalletData,
  input: ExecuteTradeInput
): Promise<TradeRecord> {
  const frstAmount = roundTo(input.frstAmount, 6);
  const pricePerFrst = roundTo(input.pricePerFrst, 2);

  if (!Number.isFinite(frstAmount) || frstAmount <= 0 || frstAmount > 100000000) {
    throw new Error('Enter a valid FRST amount greater than zero.');
  }
  if (!Number.isFinite(pricePerFrst) || pricePerFrst <= 0 || pricePerFrst > 100000000) {
    throw new Error('Invalid FRST market price.');
  }

  const totalKrons = roundTo(frstAmount * pricePerFrst, 2);
  if (totalKrons <= 0 || totalKrons > 1000000000) {
    throw new Error('Order total must be at least ₭0.01.');
  }

  let nextKronBalance = wallet.kronBalance;
  let nextFrstBalance = wallet.frstBalance;
  let nextAvgEntry = wallet.avgEntryPrice;

  if (input.side === 'buy') {
    if (totalKrons > wallet.kronBalance + 0.0001) {
      throw new Error('Insufficient Kron balance for this purchase.');
    }
    nextKronBalance = Math.max(0, roundTo(wallet.kronBalance - totalKrons, 2));
    nextFrstBalance = roundTo(wallet.frstBalance + frstAmount, 6);
    const prevCostBasis = wallet.frstBalance * wallet.avgEntryPrice;
    const newCostBasis = prevCostBasis + totalKrons;
    nextAvgEntry =
      nextFrstBalance > 0 ? roundTo(newCostBasis / nextFrstBalance, 2) : 0;
  } else {
    if (frstAmount > wallet.frstBalance + 0.000001) {
      throw new Error('Insufficient FRST balance for this sale.');
    }
    nextKronBalance = roundTo(wallet.kronBalance + totalKrons, 2);
    nextFrstBalance = Math.max(0, roundTo(wallet.frstBalance - frstAmount, 6));
    if (nextFrstBalance <= 0.000001) {
      nextFrstBalance = 0;
      nextAvgEntry = 0;
    }
  }

  if (nextKronBalance > 1000000000 || nextFrstBalance > 1000000000) {
    throw new Error('Order exceeds maximum wallet capacity.');
  }

  const tradeId = generateSortableTradeId();
  const walletRef = doc(db, 'users', uid, 'wallets', 'primary');
  const tradeRef = doc(db, 'users', uid, 'trades', tradeId);

  const batch = writeBatch(db);
  batch.update(walletRef, {
    kronBalance: nextKronBalance,
    frstBalance: nextFrstBalance,
    avgEntryPrice: nextAvgEntry,
    tradeCount: Math.trunc(wallet.tradeCount) + 1,
    updatedAt: serverTimestamp(),
  });
  batch.set(tradeRef, {
    ownerId: uid,
    side: input.side,
    asset: 'FRST',
    quoteCurrency: 'KRON',
    frstAmount,
    pricePerFrst,
    totalKrons,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/trades/${tradeId}`);
  }

  return {
    id: tradeId,
    ownerId: uid,
    side: input.side,
    asset: 'FRST',
    quoteCurrency: 'KRON',
    frstAmount,
    pricePerFrst,
    totalKrons,
    createdAtMs: Date.now(),
  };
}

export async function depositKronsToWallet(
  uid: string,
  wallet: WalletData,
  amount: number
): Promise<void> {
  const safeAmount = roundTo(amount, 2);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0 || safeAmount > MAX_DEPOSIT_KRONS) {
    throw new Error(`Deposit amount must be between ₭1.00 and ₭${MAX_DEPOSIT_KRONS.toLocaleString()}.00.`);
  }

  const nextKronBalance = roundTo(wallet.kronBalance + safeAmount, 2);
  const nextTotalDeposited = roundTo(wallet.totalDepositedKrons + safeAmount, 2);
  if (nextKronBalance > 1000000000 || nextTotalDeposited > 1000000000) {
    throw new Error('Deposit exceeds maximum wallet balance.');
  }

  const walletPath = `users/${uid}/wallets/primary`;
  const walletRef = doc(db, 'users', uid, 'wallets', 'primary');

  try {
    await updateDoc(walletRef, {
      kronBalance: nextKronBalance,
      totalDepositedKrons: nextTotalDeposited,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, walletPath);
  }
}

function generateSortablePurchaseId(): string {
  const revTs = (9999999999999 - Date.now()).toString().padStart(13, '0');
  const suffix = Math.random().toString(36).slice(2, 8);
  const id = `p_${revTs}_${suffix}`;
  return VALID_ID_REGEX.test(id) ? id.slice(0, 128) : `p_${revTs}_000001`;
}

function sanitizeOrderId(raw?: string): string {
  const cleaned = (raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (cleaned.length > 0 && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function subscribePurchases(
  uid: string,
  onData: (purchases: PurchaseRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const purchasesPath = `users/${uid}/purchases`;
  const q = query(
    collection(db, 'users', uid, 'purchases'),
    where('ownerId', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PurchaseRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId),
          appName: String(d.appName ?? 'External App'),
          itemName: String(d.itemName ?? 'Item'),
          orderId: String(d.orderId ?? docSnap.id),
          amountKrons: Number(d.amountKrons ?? 0),
          createdAtMs: timestampToMs(d.createdAt),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, purchasesPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function spendKronsForPurchase(
  uid: string,
  wallet: WalletData,
  input: SpendKronsInput
): Promise<{ purchase: PurchaseRecord; newKronBalance: number }> {
  const amountKrons = roundTo(input.amountKrons, 2);
  if (!Number.isFinite(amountKrons) || amountKrons <= 0 || amountKrons > 1000000) {
    throw new Error('Payment amount must be between ₭0.01 and ₭1,000,000.00.');
  }
  if (amountKrons > wallet.kronBalance + 0.0001) {
    throw new Error('Insufficient Kron balance in your Xylorix wallet.');
  }

  const appName = sanitizeText(input.appName, 80, 'External App');
  const itemName = sanitizeText(input.itemName, 120, 'Item');
  const orderId = sanitizeOrderId(input.orderId);
  const purchaseId = generateSortablePurchaseId();
  const nextKronBalance = Math.max(0, roundTo(wallet.kronBalance - amountKrons, 2));

  const walletRef = doc(db, 'users', uid, 'wallets', 'primary');
  const purchaseRef = doc(db, 'users', uid, 'purchases', purchaseId);

  const batch = writeBatch(db);
  batch.update(walletRef, {
    kronBalance: nextKronBalance,
    updatedAt: serverTimestamp(),
  });
  batch.set(purchaseRef, {
    ownerId: uid,
    appName,
    itemName,
    orderId,
    amountKrons,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${uid}/purchases/${purchaseId}`
    );
  }

  return {
    purchase: {
      id: purchaseId,
      ownerId: uid,
      appName,
      itemName,
      orderId,
      amountKrons,
      createdAtMs: Date.now(),
    },
    newKronBalance: nextKronBalance,
  };
}

