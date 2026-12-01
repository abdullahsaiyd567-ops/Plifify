# Plifify Firestore Security Specification

## 1. Data Invariants
1. A user document (`users/{uid}`) can only be created by the matching `request.auth.uid` with `role == 'user'` and `downloadCount == 0`. Users can never assign or escalate their own `role`.
2. Users can read and update only their own `users/{uid}` document (excluding `role`, `uid`, `createdAt`). Admins (`users/{auth.uid}.role == 'admin'`) can read all user profiles and download logs.
3. Categories (`categories/{categoryId}`) and PLP files (`files/{fileId}`) are readable only by authenticated users (`isSignedIn()`), and writable only by admins, except signed-in users may atomically increment `files/{fileId}.downloadCount` by exactly `+1` with no other fields modified.
4. All URLs (`previewImageUrl`, `downloadUrl`, and non-empty `iconUrl`) must strictly start with `https://`.
5. `users/{uid}/downloads/{fileId}` and `users/{uid}/warningAcks/{warningId}` can be written only by `uid == request.auth.uid` and must reference an existing `files/{fileId}` or `warnings/{warningId}` document.
6. Warnings (`warnings/{warningId}`) can only be read by users when `target == 'all'` or `targetUid == request.auth.uid` (or by admins), and can only be written by admins.
7. Every `createdAt` and `updatedAt` timestamp must match `request.time`, and `createdAt` is immutable on updates.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Escalation on Create**: Creating `/users/u1` with `{ role: "admin", ... }` -> Denied (`incoming().role == 'user'`).
2. **Self-Admin Escalation on Update**: Updating `/users/u1` with `{ role: "admin" }` -> Denied (`incoming().role == existing().role`).
3. **Cross-User Profile Read**: User `u1` reading `/users/u2` -> Denied (`request.auth.uid == uid || isAdmin()`).
4. **Shadow Field Injection on User**: Updating `/users/u1` with `{ isSuper: true }` -> Denied (`hasOnly(...)`).
5. **Download Count Tampering on File**: Non-admin updating `/files/f1` with `{ downloadCount: 9999 }` or `-1` -> Denied (`downloadCount == existing().downloadCount + 1`).
6. **File Metadata Tampering by Non-Admin**: Non-admin updating `/files/f1` with `{ downloadUrl: "https://evil.test/a.plp", downloadCount: existing + 1 }` -> Denied (`affectedKeys().hasOnly(['downloadCount'])`).
7. **Orphaned File Creation by Admin**: Creating `/files/f1` with non-existent `categoryId: "missing"` -> Denied (`exists(/categories/...)`).
8. **Non-HTTPS URL Injection**: Creating `/files/f1` with `downloadUrl: "javascript:alert(1)"` or `"http://..."` -> Denied (`isHttpsUrl`).
9. **Targeted Warning Scraping**: User `u1` reading `/warnings/w_for_u2` where `target: "user", targetUid: "u2"` -> Denied (`target == 'all' || targetUid == request.auth.uid`).
10. **Forged Warning Creation**: Non-admin creating `/warnings/w1` -> Denied (`isAdmin()`).
11. **Oversized Document ID Poisoning**: Accessing `/files/<1500_char_id>` -> Denied (`isValidId`).
12. **Client Timestamp Backdating**: Creating `/users/u1` with `createdAt: 2020-01-01` -> Denied (`createdAt == request.time`).
