# Wid-way Security Rules Specification

## Data Invariants
1. Every document lives inside `/users/{userId}/...` and is strictly isolated to `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`).
2. PII (`email`, `alertEmail`) exists only inside `/users/{userId}/private/profile` and is never readable by any other authenticated user or unauthenticated caller.
3. No plaintext API keys are ever stored in Firestore; `/users/{userId}/apiKeys/{keyId}` holds only `prefix`, `label`, and `revoked`.
4. All IDs match `^[a-zA-Z0-9_\-]+$` with `<= 128` characters.
5. `ownerId` / `uid` and `createdAt` are immutable after creation.
6. Every `create` verifies required keys and forbids shadow fields via `hasAll` + `hasOnly`. Every `update` validates the full incoming entity via `isValid[Entity]()` and restricts mutable fields with `affectedKeys().hasOnly(...)`.
7. Timestamps (`createdAt`, `updatedAt`) are enforced against `request.time`.

## Dirty Dozen Adversarial Payloads
1. Cross-user read of `/users/victimUid/private/profile` as `attackerUid` → `PERMISSION_DENIED`.
2. Unverified email user writing `/users/self/private/profile` (`email_verified: false`) → `PERMISSION_DENIED`.
3. Shadow field injection (`{ ..., isAdmin: true }`) on `UserProfile` create → `PERMISSION_DENIED`.
4. Identity spoofing (`ownerId: "victimUid"`) on `ConnectedProject` create → `PERMISSION_DENIED`.
5. Oversized ID (`/users/self/projects/` + 200 chars) → `PERMISSION_DENIED`.
6. Special-char ID (`/users/self/projects/foo$bar`) → `PERMISSION_DENIED`.
7. Client timestamp tampering (`createdAt: 2020-01-01`) on `NotificationItem` create → `PERMISSION_DENIED`.
8. Un-revoked key value poisoning (`revoked: "yes"`) on `ApiKeyRecord` update → `PERMISSION_DENIED`.
9. Updating immutable `ownerId` on `ConnectedProject` → `PERMISSION_DENIED`.
10. Blanket list of another user's `/users/victimUid/notifications` → `PERMISSION_DENIED`.
11. Un-revoking a revoked API key (`revoked: true -> false`) → `PERMISSION_DENIED`.
12. Storing raw oversized `message` (>600 chars) on `NotificationItem` → `PERMISSION_DENIED`.
