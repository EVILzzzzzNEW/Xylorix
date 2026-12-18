# Xylorix Firestore Security Specification

## 1. Data Invariants
1. **Strict PII Isolation**: `users/{userId}` contains `email` and profile details. Only the authenticated, email-verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) may read or write their own profile. No cross-user reads or collection listing are allowed.
2. **Master Gate**: Every wallet (`users/{userId}/wallets/{walletId}`) and trade (`users/{userId}/trades/{tradeId}`) requires the parent `users/{userId}` document to exist (or be created atomically in the same batch for initial wallet provisioning).
3. **Wallet Integrity & Single Primary Wallet**: Only document ID `primary` may be created under `users/{userId}/wallets/{walletId}`, initialized with exactly `500` Krons (`kronBalance == 500`, `totalDepositedKrons == 500`), non-negative bounded balances (`0 <= balance <= 1,000,000,000`), immutable `ownerId` and `createdAt`, and server-enforced `request.time` timestamps.
4. **Action-Based Wallet Updates**: Wallet updates are partitioned into explicit actions (free deposits are disabled):
   - `Trade`: modifies only `['kronBalance', 'frstBalance', 'avgEntryPrice', 'tradeCount', 'updatedAt']` and strictly increments `tradeCount` by 1.
   - `Spend`: modifies only `['kronBalance', 'updatedAt']` and strictly decreases `kronBalance` by a bounded positive amount (`<= 1,000,000` Krons) for an external purchase.
5. **Immutable Atomic Trade Ledger**: Trades under `users/{userId}/trades/{tradeId}` are append-only (`update` and `delete` always denied), restricted strictly to `asset == 'FRST'`, `quoteCurrency == 'KRON'`, `side in ['buy', 'sell']`, and atomically linked via `getAfter()` to a `+1` increment of `wallets/primary.tradeCount`.
6. **Zero Unverified Writes & Zero Shadow Fields**: Every write requires `request.auth.token.email_verified == true`, exact key allowlists (`hasAll` + `hasOnly`), string length limits, and `isValidId()` regex validation.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Wallet Read**: Unauthenticated client requests `GET /users/alice/wallets/primary` -> `PERMISSION_DENIED`.
2. **Cross-User PII Read**: Authenticated `bob` requests `GET /users/alice` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create `/users/mallory` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Wallet Create**: Authenticated `bob` creates `/users/bob/wallets/primary` with `ownerId: "alice"` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Authenticated `alice` creates `/users/alice` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Client-Spoofed Timestamp**: Authenticated `alice` creates `/users/alice` with `createdAt` set to a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
7. **Negative Balance Poisoning**: Authenticated `alice` updates `/users/alice/wallets/primary` with `kronBalance: -500` -> `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: Authenticated `alice` updates `/users/alice/wallets/primary` attempting to alter `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
9. **Unauthorized Asset Trade**: Authenticated `alice` attempts to log a trade with `asset: "BTC"` instead of `"FRST"` -> `PERMISSION_DENIED`.
10. **Orphaned Non-Atomic Trade Write**: Authenticated `alice` writes `/users/alice/trades/t_001` without atomically incrementing `wallets/primary.tradeCount` in the same batch -> `PERMISSION_DENIED`.
11. **Trade Ledger Tampering (Update/Delete)**: Authenticated `alice` attempts to update or delete an existing trade document -> `PERMISSION_DENIED`.
12. **Path ID Poisoning / Oversized String**: Authenticated `alice` writes a trade with a 200-char ID or 10KB `displayName` -> `PERMISSION_DENIED`.
