# Security Specification — Arcade 2030

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every player profile (`/users/{userId}`) and save document (`/users/{userId}/ecoBlower/{saveId}`, `/users/{userId}/bloques/{saveId}`) can only be read (`get`), created, updated, or deleted (saves only) by the authenticated owner whose `request.auth.uid == userId`.
2. **No Directory Scraping (`list` disabled)**: Collection-level `list` queries on `/users`, `ecoBlower`, and `bloques` are forbidden (`allow list: if false;`) to prevent player enumeration.
3. **Save Slot Canonicalization**: Only the canonical document ID `'current'` is permitted for `ecoBlower` and `bloques` saves, preventing unbounded subcollection spam.
4. **Parent-Existence Integrity**: Subcollection save documents (`ecoBlower`, `bloques`) cannot be created unless the parent `/users/{userId}` document exists.
5. **Immutable Identity & Temporal Integrity**: `uid`, `ownerId`, and `createdAt` are immutable once written; `createdAt` (on create) and `updatedAt` (on create and update) must equal `request.time`.
6. **Strict Schema & Bounds Enforcement**: No shadow/ghost fields allowed (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update). All strings, lists, and numeric ranges are strictly bounded.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Profile Read**: User B attempts `get(/users/userA)` -> `PERMISSION_DENIED`.
2. **User Directory Enumeration**: Authenticated user attempts `list(/users)` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User A tries to create `/users/userA` with `uid: "userB"` or `/users/userA/bloques/current` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Profile**: User A creates `/users/userA` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection on Save Update**: User A updates `/users/userA/bloques/current` with extra field `hacked: true` -> `PERMISSION_DENIED`.
6. **Timestamp Forgery**: User A creates or updates a save document with client timestamp `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
7. **Immutable `createdAt` Mutation**: User A updates `/users/userA/ecoBlower/current` attempting to alter `createdAt` -> `PERMISSION_DENIED`.
8. **Immutable `ownerId` Mutation**: User A updates `/users/userA/bloques/current` attempting to reassign `ownerId` -> `PERMISSION_DENIED`.
9. **Path Variable / ID Poisoning**: Request targeting `/users/userA;drop=true` or `/users/userA/bloques/arbitrary_1kb_slot_id` -> `PERMISSION_DENIED`.
10. **Array Exhaustion ("Denial of Wallet")**: User A submits `EcoBlowerSave` with `regionFields.r0` containing 200 items (> 125 limit) or `BloquesSave` with `fieldCells` length 500 (!= 200) -> `PERMISSION_DENIED`.
11. **Value Type Poisoning**: User A updates `BloquesSave.bestScore` with a string `"999999"` or negative integer `-50` -> `PERMISSION_DENIED`.
12. **Orphaned Save Creation**: User A attempts to create `/users/userA/ecoBlower/current` before `/users/userA` exists -> `PERMISSION_DENIED`.
