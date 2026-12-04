# SwarmCord Firestore Security Specification

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the authenticated owner whose `request.auth.uid == userId`, and `uid` in the document must equal `request.auth.uid`.
2. `UserProfile` documents cannot be listed (`allow list: if false`) to prevent cross-account email PII discovery.
3. A `SavedServer` document at `/users/{userId}/servers/{serverId}` cannot exist without a parent `UserProfile` at `/users/{userId}` (`exists` or atomic `existsAfter`).
4. `SavedServer.ownerUid` must strictly match `request.auth.uid`, and `SavedServer.id` must match `{serverId}`.
5. `createdAt` and `updatedAt` are server-enforced via `request.time`; `uid`, `email`, `ownerUid`, `infoHash`, and `createdAt` are immutable after creation.
6. All strings, arrays, and document IDs are strictly size-bounded and regex-checked to prevent resource exhaustion and shadow fields.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: Any read or write to `/users/uid1` with `request.auth == null`.
2. **Cross-user PII read**: Authenticated `uid2` attempts `get` on `/users/uid1`.
3. **Collection scraping**: Authenticated `uid1` attempts `list` on `/users`.
4. **Identity spoofing on create**: `uid1` writes `/users/uid1` with `uid: "uid2"`.
5. **Shadow/ghost field injection**: `uid1` writes `/users/uid1` adding `isAdmin: true`.
6. **Oversized avatar DoS**: `uid1` writes `/users/uid1` with `avatarUrl` exceeding 200,000 characters.
7. **Immutable field mutation**: `uid1` updates `/users/uid1` changing `email` or `createdAt`.
8. **Client timestamp forgery**: `uid1` creates `/users/uid1` with a backdated `createdAt` not equal to `request.time`.
9. **ID poisoning**: `uid1` writes `/users/uid1/servers/invalid$id!` failing `^[a-zA-Z0-9_\-]+$`.
10. **Orphaned server write**: `uid1` writes `/users/uid1/servers/srv_123` when `/users/uid1` does not exist and is not in the same batch.
11. **Invalid magnet URI**: `uid1` writes `/users/uid1/servers/srv_123` with `magnetUri: "https://evil.test"`.
12. **Cross-user server query**: `uid2` attempts `list` on `/users/uid1/servers`.
