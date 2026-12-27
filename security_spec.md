# Security Specification — OtoKlikAja Firestore Rules

## 1. Data Invariants
1. **Public Catalog Without PII**: `/vehicles/{vehicleId}` may be read by anyone so visitors can browse available cars, but only verified admins (`isAdmin()`) may create, update, or delete vehicles.
2. **PII Isolation**: `/users/{userId}` holds personal contact fields (`email`, `phone`, `city`). Access is restricted strictly to `isOwner(userId)` or `isAdmin()`. Users cannot self-assign `role: "admin"`.
3. **Booking Ownership**: `/bookings/{bookingId}` may only be read, listed, or created by the owning `customerId` (`request.auth.uid`) or `isAdmin()`. Customers may only cancel their own active/confirmed bookings; status progression (`en_route`, `active`, `completed`) and driver assignment are admin-only.
4. **Master Gate & Atomic Tracking Creation**: `/driver_locations/{bookingId}` is readable only by the booking's `customerId` or `isAdmin()`. Creating a tracking record requires the matching booking to exist (`existsAfter(...)` for atomic checkout batch) and `customerId` to match. Subsequent live GPS coordinate updates are admin-only.
5. **WhatsApp Log Integrity**: `/whatsapp_logs/{logId}` is readable only by the owning `customerId` or `isAdmin()`, preventing cross-customer phone number leaks.
6. **Admin-Only Financial Ledger**: `/expenses/{expenseId}` and `/admins/{adminId}` are strictly admin-only.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field on Vehicle**: Non-admin attempts `create` on `/vehicles/evil-1` with `{ ..., isPromoted: true }`.
2. **Admin Role Self-Elevation**: Verified user creates `/users/{uid}` with `{ role: "admin" }`.
3. **Email Spoofing**: Unverified account (`email_verified: false`) with email `limcineline2@gmail.com` attempts `create` on `/vehicles/spoof-1`.
4. **Cross-User Booking Read**: Customer A calls `get` on `/bookings/{bookingOfB}`.
5. **Blanket Booking List**: Customer A calls `list` on `/bookings` without filtering `customerId == uid`.
6. **Identity Spoofing on Booking**: Customer A creates `/bookings/b1` with `customerId: "uid-of-b"`.
7. **Terminal State Overwrite**: Customer attempts to update a `completed` booking back to `cancelled`.
8. **Shadow Update on Booking**: Customer sends `update` adding `{ paymentStatus: "refunded", isFree: true }`.
9. **Resource Poisoning ID**: Creating `/bookings/` with a 200-char ID or invalid characters (`../bad`).
10. **String Overflow**: Creating `/whatsapp_logs/w1` with a `messageBody` exceeding 1,200 chars.
11. **Tampered Live GPS**: Non-admin customer attempts `update` on `/driver_locations/{bookingId}` to spoof coordinates.
12. **Unauthorized Expense Write**: Non-admin customer attempts `create` or `list` on `/expenses`.
