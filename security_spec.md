# Security Specification — PNC Alerte Référentiel National RDC

## 1. Data Invariants
1. **Identity & Email Verification**: All write operations require `request.auth != null && request.auth.token.email_verified == true`. Every created record binds `createdByUid == request.auth.uid` (or `uid == request.auth.uid`).
2. **Self-Assigned Role Prevention**: On `/operators/{uid}` create, non-admin callers can only initialize `role == 'operateur_communal'`. Role elevation requires an existing admin.
3. **DRC Spatial Bounding Box**: All `facilities` and `geo_alerts` coordinates must stay within DRC national bounds (`longitude >= 12.0 && longitude <= 31.5 && latitude >= -13.5 && latitude <= 5.5`).
4. **OSM Official Recognition Guard**: Any `Facility` with `originType == 'communautaire_osm'` and `verificationStatus == 'a_verifier'` MUST have `isOfficialPnc == false`.
5. **Immutable Audit Logs**: `/facility_validation_logs/{logId}` and `/import_batches/{batchId}` cannot be updated or deleted once created; `createdAt` and `createdByUid` are immutable across all collections.
6. **Zero Blanket List Reads**: Every `allow list` rule evaluates `resource.data` against the caller (`createdByUid == request.auth.uid` or bootstrapped admin email) without `get()`/`exists()` lookups.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/facilities/fac-1`.
2. Unverified email (`email_verified: false`) attempting `create` on `/facilities/fac-1`.
3. Spoofed `createdByUid` (`createdByUid: 'other-uid'`) during `create` on `/facilities/fac-1`.
4. Self-privilege escalation on `/operators/{uid}` create with `role: 'superviseur_national'`.
5. Shadow field injection (`isAdmin: true`) during `create` or `update` on `/facilities/fac-1`.
6. Client-forged `createdAt` timestamp (`createdAt != request.time`) on create.
7. Mutating immutable `createdByUid` or `createdAt` during `update` on `/facilities/fac-1`.
8. OSM `communautaire_osm` facility created with `isOfficialPnc: true` and `verificationStatus: 'a_verifier'`.
9. Coordinates outside DRC bounds (`latitude: 0, longitude: 0` or `latitude: 48.85, longitude: 2.35`).
10. Oversized ID poisoning (`facilityId` > 128 chars or containing `/` / `$`).
11. Non-admin operator attempting to delete `/facility_validation_logs/{logId}` or modify an audit log.
12. Non-owner attempting to read `/operators/{otherUid}` PII profile.
