# AquaPulse Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **User Identity Isolation**: A user profile at `/users/{userId}` can only be read, created, or updated by the authenticated owner (`request.auth.uid == userId`) with verified email, and `uid` must match `request.auth.uid`.
2. **PII Split Isolation**: User email and phone reside exclusively in `/users/{userId}/private/{docId}` and are strictly inaccessible to any other user (`allow list: if false`).
3. **Company Ownership & Creation Integrity**: A bottling plant at `/companies/{companyId}` must belong to `request.auth.uid` (`ownerId == request.auth.uid`), have a valid 15-character Indian GSTIN, and atomically pair with `/plantCodes/{plantCode}` on creation.
4. **Master Gate on Subcollections**: Every `subBrands`, `batches`, and `invoices` document under `/companies/{companyId}/...` requires the parent company to exist and be owned by `request.auth.uid` (`isCompanyOwner(companyId)`).
5. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on creation and remain immutable on updates; `updatedAt` must equal `request.time` on both create and update; `ownerId` and `companyId` are immutable after creation.
6. **Terminal State Locking**: Once a `GstInvoice` reaches `status == 'paid'` or `status == 'cancelled'`, non-admin updates are strictly blocked.
7. **Zero-Blanket List Queries**: Every `allow list` rule enforces `resource.data.ownerId == request.auth.uid` (or `resource.data.uid == request.auth.uid`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Company Create**: Payload includes extra `isVerifiedPlant: true` field -> rejected by `hasOnly(...)`.
2. **Owner Spoofing on Company Create**: Payload sets `ownerId: "attacker_uid"` instead of `request.auth.uid` -> rejected by `ownerId == request.auth.uid`.
3. **Client Timestamp Forgery**: Payload sets `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()` -> rejected by `createdAt == request.time`.
4. **ID Poisoning**: Document ID contains spaces or 500-char garbage (`"bad id !!"`) -> rejected by `isValidId()`.
5. **Unverified Email Access**: Token has `email_verified: false` -> rejected by `isSignedIn()`.
6. **Cross-Tenant Subcollection Read**: User B attempts `get` on `/companies/{companyA}/invoices/{invId}` -> rejected by `isCompanyOwner(companyA)`.
7. **Blanket List Scraping**: User B queries `/companies` without `where('ownerId', '==', uid)` -> rejected by `allow list`.
8. **Malformed GSTIN Injection**: Company or Invoice payload sends `gstin: "INVALID"` -> rejected by regex `^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$`.
9. **Terminal Invoice Tampering**: Updating `totalAmount` or `status` on an invoice already marked `paid` -> rejected by terminal lock.
10. **Immutable Owner Mutation**: Update on `ProductionBatch` attempts to change `ownerId` or `companyId` -> rejected by immutability guard.
11. **Value Poisoning on Update**: Update on `SubBrand` changes `ratePerCase` to negative `-100` or string `"free"` -> rejected by `isValidSubBrand(incoming())`.
12. **PII Cross-User Read**: User B requests `/users/{userA}/private/contact` -> rejected by `isOwner(userA)`.
