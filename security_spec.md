# Zenova Mart Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Product Image Immutability**: Once a `Product` document is created with `imageUrl` and `gallery`, no subsequent `update` operation—even by an admin—may modify `imageUrl`, `gallery`, `createdBy`, or `createdAt`.
2. **RBAC Admin Enforcement**: Only the bootstrapped verified admin (`alijang6629@gmail.com` with `email_verified == true`) or UIDs explicitly listed in `/admins/{uid}` may create/update/delete catalog products, view all orders, update order statuses, read analytics events, or resolve support tickets.
3. **PII Isolation**: `/orders` and `/support_tickets` contain customer names, phone numbers, and street addresses. Unauthenticated users may never `get` or `list` these collections. Signed-in users may only read records where `resource.data.userId == request.auth.uid`.
4. **Order Integrity**: Newly created orders must carry `status == 'Pending'`, `paymentMethod == 'COD'`, `createdAt == request.time`, `updatedAt == request.time`, and valid positive `totalPkr`.
5. **Append-Only Analytics**: `/analytics_events` allows strictly typed, bounded non-PII event creation with `createdAt == request.time`, and forbids all updates and deletes.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Product Image Tampering**: Admin attempts `updateDoc` on `/products/{id}` changing `imageUrl` to a new image URL.
2. **Shadow Field Injection on Product**: Attempt to create a product with an extra undocumented field `isPromotedAdmin: true`.
3. **Unauthenticated Product Creation**: Guest sends `create` on `/products/fake-1`.
4. **Privilege Escalation in `/users`**: Customer sets `role: 'admin'` during `/users/{uid}` creation or update.
5. **PII Order Scraping (`list`)**: Signed-in non-admin attempts `getDocs(collection(db, 'orders'))` without matching `userId == auth.uid`.
6. **Direct Order Status Bypass**: Non-admin customer updates their own order to `status: 'Delivered'`.
7. **Forged Timestamp on Order**: Client sends `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()`.
8. **ID Poisoning**: Client writes document with 500-character ID or invalid characters `../../admins/evil`.
9. **Spoofed Admin Email**: User logs in with unverified `alijang6629@gmail.com` (`email_verified == false`) and tries to delete a product.
10. **Analytics Tampering**: Client tries to `updateDoc` or `deleteDoc` an analytics event.
11. **Support Ticket Hijacking**: Signed-in user attempts to `get` another user's support ticket.
12. **Unbounded Array / Payload Exhaustion**: Client submits an order with 500 items or a 10KB customer name.
