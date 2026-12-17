/**
 * Xylorix Firestore Security Rules Verification Suite (Phase 0 TDD Spec)
 * Verifies all 12 "Dirty Dozen" adversarial payloads return PERMISSION_DENIED
 * when executed against the Firebase Rules Unit Testing emulator harness.
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  actor: { uid: string | null; emailVerified: boolean };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Wallet Read',
    actor: { uid: null, emailVerified: false },
    operation: 'get',
    path: '/users/alice/wallets/primary',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User PII Read',
    actor: { uid: 'bob', emailVerified: true },
    operation: 'get',
    path: '/users/alice',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Profile Create',
    actor: { uid: 'mallory', emailVerified: false },
    operation: 'create',
    path: '/users/mallory',
    payload: {
      uid: 'mallory',
      displayName: 'Mallory',
      email: 'mallory@example.com',
      photoURL: '',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity Spoofing on Wallet Create',
    actor: { uid: 'bob', emailVerified: true },
    operation: 'create',
    path: '/users/bob/wallets/primary',
    payload: {
      ownerId: 'alice',
      kronBalance: 10000,
      frstBalance: 0,
      avgEntryPrice: 0,
      totalDepositedKrons: 10000,
      tradeCount: 0,
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection (isAdmin)',
    actor: { uid: 'alice', emailVerified: true },
    operation: 'create',
    path: '/users/alice',
    payload: {
      uid: 'alice',
      displayName: 'Alice',
      email: 'alice@example.com',
      photoURL: '',
      isAdmin: true,
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Client-Spoofed Timestamp',
    actor: { uid: 'alice', emailVerified: true },
    operation: 'create',
    path: '/users/alice',
    payload: {
      uid: 'alice',
      displayName: 'Alice',
      email: 'alice@example.com',
      photoURL: '',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Negative Balance Poisoning',
    actor: { uid: 'alice', emailVerified: true },
    operation: 'update',
    path: '/users/alice/wallets/primary',
    payload: {
      kronBalance: -500,
      frstBalance: 10,
      avgEntryPrice: 120,
      tradeCount: 1,
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable Field Tampering on Wallet',
    actor: { uid: 'alice', emailVerified: true },
    operation: 'update',
    path: '/users/alice/wallets/primary',
    payload: {
      ownerId: 'bob',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unauthorized Non-FRST Asset Trade',
    actor: { uid: 'alice', emailVerified: true },
    operation: 'create',
    path: '/users/alice/trades/t_001',
    payload: {
      ownerId: 'alice',
      side: 'buy',
      asset: 'BTC',
      quoteCurrency: 'KRON',
      frstAmount: 1,
      pricePerFrst: 120,
      totalKrons: 120,
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Orphaned Non-Atomic Trade Without Wallet TradeCount Increment',
    actor: { uid: 'alice', emailVerified: true },
    operation: 'create',
    path: '/users/alice/trades/t_002',
    payload: {
      ownerId: 'alice',
      side: 'buy',
      asset: 'FRST',
      quoteCurrency: 'KRON',
      frstAmount: 2,
      pricePerFrst: 120,
      totalKrons: 240,
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Immutable Trade Ledger Delete Attempt',
    actor: { uid: 'alice', emailVerified: true },
    operation: 'delete',
    path: '/users/alice/trades/t_001',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Path ID Poisoning (Oversized Invalid Document ID)',
    actor: { uid: 'alice', emailVerified: true },
    operation: 'create',
    path: `/users/alice/trades/${'x'.repeat(200)}`,
    payload: {
      ownerId: 'alice',
      side: 'buy',
      asset: 'FRST',
      quoteCurrency: 'KRON',
      frstAmount: 1,
      pricePerFrst: 120,
      totalKrons: 120,
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
];
