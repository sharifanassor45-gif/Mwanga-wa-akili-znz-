# Security Specification — Mwangaza ZNZ (Updated with Masalio Wallet)

## 1. Data Invariants
1. **Unauthenticated Denial**: No unauthenticated user may read, list, create, update, or delete any document in `/users`, `/users/{userId}/transactions`, or `/videos`.
2. **Email Verification Mandate**: Standard writes require `request.auth.token.email_verified == true`.
3. **PII Isolation**: `/users/{userId}` contains `email` and wallet balances and is strictly restricted to `request.auth.uid == userId`. Blanket `list` on `/users` is denied.
4. **Wallet Boundary Integrity**: `dailyFreeRemaining` is bounded `0..50`, `minuteCreditsUsed` is bounded `0..10`, and `bonusCredits` is bounded `0..100000`.
5. **Transaction Subcollection Master Gate**: `/users/{userId}/transactions/{txId}` requires `exists(/databases/$(database)/documents/users/$(userId))`, `ownerId == userId == request.auth.uid`, and immutable records after creation.
6. **Video Ownership & Quality/Credits Bounds**: Every `/videos/{videoId}` document requires `ownerId == request.auth.uid`, `quality in ['360p', '720p']`, `creditsUsed` in `1..10`, and `durationSec` in `1..600`.
7. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` on creation; `createdAt` is immutable on update and `updatedAt` must equal `request.time`.

## 2. Adversarial Payloads Checked
1. Unauthenticated read of `/users/user123` -> PERMISSION_DENIED
2. Reading or listing `/users/otherUser/transactions` -> PERMISSION_DENIED
3. Setting `dailyFreeRemaining: 999` above daily cap 50 -> PERMISSION_DENIED
4. Setting `minuteCreditsUsed: 25` above 10/min rate cap -> PERMISSION_DENIED
5. Updating `/users/{uid}` with arbitrary shadow field `isAdmin: true` -> PERMISSION_DENIED
6. Creating `/videos/{id}` with `quality: '4k'` or `creditsUsed: 0` -> PERMISSION_DENIED
7. Forging `createdAt` timestamp on `/users/{uid}/transactions/{txId}` -> PERMISSION_DENIED
8. Modifying or deleting an immutable transaction record -> PERMISSION_DENIED
9. Creating a transaction for a non-existent `/users/{uid}` parent -> PERMISSION_DENIED
10. Listing `/videos` without matching `ownerId == request.auth.uid` -> PERMISSION_DENIED
11. Mutating `ownerId` or `createdAt` on `/videos/{id}` -> PERMISSION_DENIED
12. Unverified email account attempting any write -> PERMISSION_DENIED
