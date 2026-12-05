# Plifify Firestore Security Specification

## 1. Data Invariants
1. A user document (`users/{uid}`) can only be created by the matching `request.auth.uid` with `role == 'user'` and `downloadCount == 0`. Users can never assign or escalate their own `role`.
2. Users can read and update only their own `users/{uid}` document (excluding `role`, `uid`, `createdAt`). Admins (`users/{auth.uid}.role == 'admin'`) can read all user profiles and download logs.
3. Published PLP files (`files/{fileId}`) and categories (`categories/{categoryId}`) are readable only by authenticated users (`isSignedIn()`), and writable only by admins (except signed-in non-owner users may atomically increment `files/{fileId}.downloadCount` by `+1` once per user alongside creating `users/{uid}/downloads/{fileId}`, and an approved designer may delete their own `postType == 'designer'` file).
4. **Device & IP Download Deduplication (`files/{fileId}/downloadLocks/{lockId}`)**: Clients store only SHA-256 hashed lock IDs (`dev_<hex>`, `fp_<hex>`, `ip_<hex>`) containing `{ fileId, lockType, createdAt }` with zero raw IPs or UIDs. Locks are `get`-only (`list: if false`), immutable (`update, delete: if false`), and prevent repeat download counting across multiple accounts on the same device or IP.
5. `users/{uid}/favorites/{fileId}`, `users/{uid}/downloads/{fileId}`, and `users/{uid}/warningAcks/{warningId}` can be written only by `uid == request.auth.uid` and must reference an existing parent document.
6. **PII Isolation**: Designer registration PII (`mobileNumber`, `email`) is stored strictly in `designerApplications/{uid}` where `get` is restricted to `request.auth.uid == uid || isAdmin()` and `list` is restricted solely to `isAdmin()`.
7. **Public Designer Profiles**: `designerProfiles/{uid}` exposes zero PII (`name`, `avatarId`, `socialUrl`, `bio`, `status`, `blueVerified`, `isAdminBadge`, `followerCount`, `postCount`, `profileViewCount`, `totalDownloads`). Users can never set `status == 'approved'`, `blueVerified == true`, or `isAdminBadge == true`.
8. **Designer Post Moderation**: Approved designers (`designerProfiles/{uid}.status == 'approved'`) may submit posts to `designerPosts/{postId}` strictly with `status == 'pending'`. Only admins can approve (publishing to `files/{postId}`) or reject submissions. Unapproved designer posts cannot be listed or read by other users.
9. **Follower & View Analytics Privacy**: `designerProfiles/{uid}/profileViews` and `designerProfiles/{uid}/fileDownloads` can be listed strictly by the designer (`request.auth.uid == uid`) or an admin (`isAdmin()`). Signed-in users can only record their own `viewerUid == request.auth.uid` or `downloaderUid == request.auth.uid`.
10. Every `createdAt`, `updatedAt`, `followedAt`, `viewedAt`, `savedAt`, and `downloadedAt` timestamp must match `request.time`, and `createdAt` is immutable on updates.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Escalation**: Creating or updating `/users/u1` with `{ role: "admin" }` -> Denied.
2. **Designer Mobile Number Scraping**: User `u2` reading or listing `/designerApplications/u1` -> Denied (`request.auth.uid == uid || isAdmin()`).
3. **Self-Approval as Designer**: User `u1` creating `/designerProfiles/u1` or `/designerApplications/u1` with `{ status: "approved" }` -> Denied.
4. **Self-Verification Spoofing**: Designer `u1` updating `/designerProfiles/u1` with `{ blueVerified: true }` or `{ isAdminBadge: true }` -> Denied.
5. **Unapproved Designer Post Bypass**: Unapproved user `u1` creating `/designerPosts/p1` -> Denied (`get(/designerProfiles/u1).data.status == 'approved'`).
6. **Direct Publish Bypass**: Non-admin creating `/files/f1` directly without admin approval -> Denied (`isAdmin()`).
7. **Unapproved Submission Scraping**: User `u2` reading or listing `/designerPosts/p1` belonging to `u1` -> Denied (`authorId == request.auth.uid || isAdmin()`).
8. **Fake Follower Inflation**: User `u2` updating `/designerProfiles/u1` `{ followerCount: 9999 }` without atomic `followers/u2` write -> Denied (`existsAfter` + `+1/-1`).
9. **Viewer Log Spoofing**: User `u2` reading `/designerProfiles/u1/profileViews` list -> Denied (`request.auth.uid == uid || isAdmin()`).
10. **Download Log Forgery**: User `u2` writing `/designerProfiles/u1/fileDownloads/x` with `downloaderUid: "u3"` -> Denied (`downloaderUid == request.auth.uid`).
11. **Non-HTTPS URL Injection**: Creating `/designerApplications/u1` or `/designerPosts/p1` with `socialUrl: "javascript:alert(1)"` -> Denied (`isOptionalHttpsUrl`).
12. **Client Timestamp Backdating & ID Poisoning**: Using `/users/u1/favorites/<1500_char_id>` or `savedAt: 2020-01-01` -> Denied (`isValidId` and `request.time`).
