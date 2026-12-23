# babafintek.com Security Specification

## 1. Data Invariants
1. **Recommendations (`/recommendations/{recId}`)**:
   - Only verified admins (`isAdmin()`) may create, update, or delete recommendations.
   - Public/member `get` and `list` access is restricted strictly to `FREE` tier or already-closed historical calls (`SUCCESS`/`FAILURE`), unless `isAdmin()`. Active `PREMIUM` calls cannot be scraped directly via Firestore queries.
   - Every numeric price (`entryPrice`, `targetPrice`, `stopLoss`, `currentPrice`) must be positive finite numbers.
   - `status` transitions to terminal states (`SUCCESS`, `FAILURE`) lock subsequent non-admin edits, and `createdAt` is immutable (`request.time` on create, unchanged on update).
2. **User Profiles (`/users/{userId}`)**:
   - PII (`email`) is strictly isolated to `isOwner(userId)` or `isAdmin()`.
   - Self-registration enforces `role == 'USER'`; clients can never elevate their own `role`.
   - `uid` must match both path variable `{userId}` and `request.auth.uid`, and is immutable after creation.
3. **Watchlist (`/users/{userId}/watchlist/{symbol}`)**:
   - Scoped strictly to `isOwner(userId)` via the Master Gate parent ownership check.
   - Symbol document IDs must match `^[A-Z0-9&\-]+$` and be <= 20 characters.
4. **Subscriptions (`/subscriptions/{subscriptionId}`)**:
   - Read-only for the owning user (`resource.data.userId == request.auth.uid`) or `isAdmin()`.
   - Client writes are denied (only `isAdmin()` may create/update verified receipts), preventing client-side subscription spoofing.
5. **Admins (`/admins/{adminId}`)**:
   - Completely closed to client writes; only the matching authenticated UID can read its own marker document.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-assigned Admin Role**: `{ "uid": "u1", "displayName": "A", "email": "a@example.com", "role": "ADMIN", "createdAt": "...", "updatedAt": "..." }` -> DENIED.
2. **Shadow Field Injection on Profile**: `{ "uid": "u1", "displayName": "A", "email": "a@example.com", "role": "USER", "isPremium": true, "createdAt": "...", "updatedAt": "..." }` -> DENIED.
3. **Cross-user Profile Read**: User `u2` attempting `get /users/u1` -> DENIED.
4. **Cross-user Profile List Scraping**: User `u2` attempting unconstrained `list /users` -> DENIED.
5. **Email Spoofing Attack**: Token with `email: "avinashbarai@gmail.com"` and `email_verified: false` writing `/recommendations/r1` -> DENIED.
6. **Unauthorized Recommendation Create**: Standard user creating `/recommendations/r1` -> DENIED.
7. **Active Premium Call Scraping**: Unauthenticated or non-admin user listing `tier == "PREMIUM"` and `status == "ACTIVE"` calls -> DENIED.
8. **Fake Subscription Spoofing**: Standard user creating `/subscriptions/s1` with `status: "ACTIVE"` -> DENIED.
9. **Client Timestamp Forgery**: Creating `/users/u1` with past `createdAt` instead of `request.time` -> DENIED.
10. **ID Poisoning**: Creating `/users/u1/watchlist/AAA...200chars` -> DENIED.
11. **Value Poisoning on Symbol**: Creating watchlist item with `symbol: 12345` or `exchange: "NASDAQ"` -> DENIED.
12. **Admin Registry Tampering**: Standard user writing `/admins/u1` -> DENIED.
