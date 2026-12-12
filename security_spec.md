# Fondation Nocturne — Security Specification (Phase 0)

## 1. Data Invariants
1. **Ultramarine Sanctum Exclusivity (`room-collective`)**: Only the verified user `sinvesintra@gmail.com` (`request.auth.token.email_verified == true && request.auth.token.email == 'sinvesintra@gmail.com'`) may create, edit, rename, redecorate, or install/modify/remove artworks inside `room-collective` (*Gallery I — Ultramarine Sanctum*) or any room marked `isExclusiveSanctum: true`.
2. **Strict Artist Room Ownership**: Every registered artist creates and owns their own gallery room(s) with `ownerUid == request.auth.uid`. An artist cannot modify, rename, redecorate, or delete a gallery room owned by another artist.
3. **Artwork-to-Room Master Gate**: An artwork document cannot be created or reassigned into a `roomId` unless that `/rooms/{roomId}` document exists (`exists()`) AND its `ownerUid == request.auth.uid` (or `isSinvesintra()`, provided `room-collective` remains strictly `isSinvesintra()`-only).
4. **PII Isolation**: Email addresses are stored exclusively inside `/users/{userId}` and are readable only by `request.auth.uid == userId` or `isSinvesintra()`. Public `/rooms`, `/artworks`, and `/guestbook` documents never store email addresses.
5. **Immutable Identity & Server Time Integrity**: `ownerUid`, `id`, `isExclusiveSanctum`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Hijack Ultramarine Sanctum Room**: Authenticated non-`sinvesintra` user attempts `UPDATE /rooms/room-collective` to change `roomTitle` or `ownerUid`. -> Denied (`roomId == 'room-collective'` & `isExclusiveSanctum == true` require `isSinvesintra()`).
2. **Install Artwork into sinvesintra's Sanctum**: Authenticated non-`sinvesintra` user sends `CREATE /artworks/art-rogue` with `roomId: "room-collective"`, `ownerUid: <callerUid>`. -> Denied (Master Gate `get(/rooms/room-collective)` requires `isSinvesintra()`).
3. **Create Fake Exclusive Sanctum**: Non-`sinvesintra` user attempts `CREATE /rooms/room-spoof` with `isExclusiveSanctum: true` or `roomTitle: "Ultramarine Sanctum"`. -> Denied.
4. **Modify Another Artist's Room**: Authenticated Artist B attempts `UPDATE /rooms/room-artist-a` changing `aesthetic.wallColor`. -> Denied (`existing().ownerUid == request.auth.uid` fails).
5. **Privilege Escalation on Registration**: Artist B sends `CREATE /users/{uid}` with `isFounder: true`. -> Denied (`incoming().isFounder == false || isSinvesintra()`).
6. **OwnerUid Spoofing on Room Create**: Artist B sends `CREATE /rooms/room-b` with `ownerUid: "someone-else"`. -> Denied (`incoming().ownerUid == request.auth.uid`).
7. **Shadow Ghost Field Injection**: Authenticated user sends `CREATE /rooms/room-b` with all valid fields plus `"verified": true`. -> Denied (`keys().hasOnly(...)`).
8. **Type / Value Poisoning**: Authenticated user sends `UPDATE /artworks/art-1` with `spotlightIntensity: 99` or a 2MB `title`. -> Denied (`isValidArtwork(...)` bounds check).
9. **Unverified Email Token Spoof**: Caller presents token with `email: "sinvesintra@gmail.com"` and `email_verified: false`. -> Denied (`request.auth.token.email_verified == true` required).
10. **PII Read Leak**: Artist B attempts `GET /users/{sinvesintraUid}` to read email. -> Denied (`isOwner(userId) || isSinvesintra()`).
11. **Timestamp Forgery**: Caller sends `CREATE /artworks/art-1` with backdated `createdAt`. -> Denied (`incoming().createdAt == request.time`).
12. **Orphaned Artwork Write**: Caller sends `CREATE /artworks/art-orphan` referencing non-existent `roomId: "room-missing"`. -> Denied (`exists(/rooms/room-missing)` fails).
