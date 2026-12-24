# SaafTrack Security Specification (Phase 0)

## 1. Data Invariants
- Default-deny catch-all at `/databases/{database}/documents/{document=**}`.
- All authenticated writes require `request.auth != null` and `request.auth.token.email_verified == true`.
- New user profiles in `users/{userId}` can ONLY be created by the owner with `role == 'public_user'` and `isActive == true`.
- Role changes (`admin`, `collector`, `facility_operator`, `public_user`) can ONLY be made by an existing verified `admin` or manually via the Firebase Console.
- `admins/{userId}` cannot be created, updated, or deleted from any client SDK.
- All document IDs match `^[a-zA-Z0-9_\-]+$` and are `<= 128` characters.
- All timestamps (`createdAt`, `updatedAt`) are strictly verified against `request.time` on create/update, and `createdAt` is immutable on update.
- Waste reports (`wasteReports`) contain text location metadata and optional numeric GPS coordinates only (no image URLs, no Base64 fields).
- All weight measurements are stored in kilograms and kept strictly separate (`estimatedWeightKg`, `collectedWeightKg`, `receivedWeightKg`, `processedWeightKg`, `recycledWeightKg`, `compostedWeightKg`, `disposedWeightKg`).
- In `processingRecords`, `recycledWeightKg + compostedWeightKg + disposedWeightKg == processedWeightKg` and `processedWeightKg <= inputWeightKg`.
- `activityLogs` is append-only (no client update or delete) and readable only by `admin`.

## 2. Adversarial ("Dirty Dozen") Payloads
1. **Self-admin signup**: Public user creates `users/{uid}` with `role: "admin"` -> **DENY**
2. **Role escalation update**: Public user updates `users/{uid}` with `role: "admin"` -> **DENY**
3. **PII read across users**: User A reads `users/{userB}` -> **DENY**
4. **Shadow field on report create**: Public user creates `wasteReports/{id}` with extra field `isVerified: true` -> **DENY**
5. **Report spoofing**: User A creates `wasteReports/{id}` with `reporterId: userB` -> **DENY**
6. **Public user approving own report**: User A updates `wasteReports/{id}` with `status: "Verified"` -> **DENY**
7. **Unverified email write**: Token with `email_verified: false` writes to `wasteReports/{id}` -> **DENY**
8. **Collector reading unassigned task**: Collector A lists/gets `collectionTasks/{taskB}` where `assignedCollectorId != collectorA` -> **DENY**
9. **Collector altering estimatedWeightKg**: Collector updates `collectionTasks/{id}` touching `estimatedWeightKg` -> **DENY**
10. **Operator forging processing output**: Operator submits `processingRecords/{id}` where `recycledWeightKg + compostedWeightKg + disposedWeightKg > inputWeightKg` -> **DENY**
11. **Mutating audit log**: Even an admin attempts to update or delete `activityLogs/{id}` -> **DENY**
12. **Client timestamp forgery / ID poisoning**: Create payload sets `createdAt` to a client date or uses a 1500-char document ID -> **DENY**
