# IronDesk Security Specification

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document lives under `/gyms/{ownerId}` and requires `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == ownerId`.
2. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never change after creation; `createdAt` and `updatedAt` must equal `request.time`.
3. **No Shadow Fields**: Every `create` verifies `keys().hasAll(...) && keys().hasOnly(...)`; every `update` uses `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity](incoming(), ownerId)`.
4. **Indian Phone & Date Validation**: Phone fields strictly match `^[0-9]{10}$`; dates match `^\d{4}-\d{2}-\d{2}$`; months match `^\d{4}-\d{2}$`.
5. **Relational Integrity**: Payments require the referenced `memberId` to exist (`existsAfter`), and trainer attendance/PT/salary records require the referenced `trainerId` to exist.
6. **Terminal Lead Conversion**: Once a lead's `status` is `'Converted'`, it cannot be mutated further by normal updates.
7. **Immutable Financial Ledgers**: `payments` and `salaryPayments` prohibit `update` operations (`allow update: if false;`).
8. **Size & Type Hardening**: Every string enforces a `.size()` limit, logo data URLs are capped at 40,000 chars, and all IDs match `^[a-zA-Z0-9_\-]+$`.
9. **Secure List Queries**: Every `allow list` verifies `isOwner(ownerId) && existing().ownerId == request.auth.uid`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Cross-tenant read**: User B attempts `get` on `/gyms/{userA}/members/m1` -> DENIED.
2. **Unverified email write**: User with `email_verified: false` writes `/gyms/{uid}/members/m1` -> DENIED.
3. **Shadow field injection**: Member `create` includes extra `{ isAdmin: true }` -> DENIED.
4. **Owner ID spoofing**: Member `create` sets `ownerId: 'otherUid'` -> DENIED.
5. **Client timestamp forgery**: Member `create` sets `createdAt` to past date instead of `request.time` -> DENIED.
6. **Invalid Indian phone**: Member `create` sets `phone: '98765'` -> DENIED.
7. **Value poisoning on update**: Member `update` sets `totalFee: 'free'` or `totalFee: -500` -> DENIED.
8. **Orphan payment**: Payment `create` references nonexistent `memberId: 'ghost123'` -> DENIED.
9. **Receipt tampering**: Payment `update` attempts to modify `amountPaidNow` -> DENIED.
10. **Converted lead mutation**: Lead `update` attempts to change a lead whose `status == 'Converted'` -> DENIED.
11. **Oversized ID poisoning**: `create` with document ID > 128 chars or containing spaces -> DENIED.
12. **Salary ledger mutation**: `update` on `/gyms/{uid}/salaryPayments/sp1` -> DENIED.
