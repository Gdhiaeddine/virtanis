# Phase 16.5 — User Acceptance Testing (UAT) Scenarios

> **Rule:** A test is successful **only when the expected business/system outcome is verified** (state persisted, email/audit emitted, or access denied), not merely when the page loads.

## 1. Customer (`customer`)
- **Registration & Login:** Register with valid details → verification email queued → verify token → sign in → session cookie issued & `/dashboard` loads customer-owned data only.
- **Order & Payment:** Select hosting/domain → checkout in DZD → complete Chargily CIB/Edahabia or upload BaridiMob receipt → order status transitions to `Paid` or `PendingVerification`.
- **Service Management & Support:** Create mailbox / DNS record / support ticket / cancellation request → state persisted in portal snapshot and activity log; attempting `/api/admin` returns `401`/`403`.
- **Automated Verification:** `backend/src/common/uat-scenarios.spec.ts` (`UAT-1 Customer`).

## 2. Administrator (`super_admin` / `admin`)
- **System & Staff Control:** Configure providers, toggle maintenance mode (`settings.save`), manage staff roles/MFA, and verify tamper-evident audit log entry is appended.
- **Full Operational Override:** Can perform billing, technical, and support actions with MFA step-up enforcement on sensitive mutations.
- **Automated Verification:** `backend/src/common/uat-scenarios.spec.ts` (`UAT-2 Administrator`).

## 3. Billing Staff (`billing`)
- **Allowed Outcomes:** Approve/reject manual BaridiMob/Bank Transfer payments (`payment.approve` / `payment.reject`), generate DZD invoices (`invoice.create`), process refunds. Approval marks verification `Approved`, updates invoice `Paid`, and queues provisioning.
- **Denied Boundaries:** Attempting `settings.save`, `staff.create`, or infrastructure mutations is rejected with `403 Forbidden`.
- **Automated Verification:** `backend/src/common/uat-scenarios.spec.ts` (`UAT-3 Billing staff`).

## 4. Technical Support (`tech_support`)
- **Allowed Outcomes:** Inspect hosting services, retry failed provisioning jobs (`job.retry`), test provider connections, reply to technical tickets (`ticket.reply`).
- **Denied Boundaries:** Attempting `payment.approve`, `invoice.create`, or `refund.create` is rejected with `403 Forbidden`.
- **Automated Verification:** `backend/src/common/uat-scenarios.spec.ts` (`UAT-4 Technical support`).

## 5. Support Agent (`support_agent`)
- **Allowed Outcomes:** Reply to customer tickets (`ticket.reply`), update ticket status (`ticket.setStatus`), publish Knowledge Base articles (`kb.create`).
- **Denied Boundaries:** Attempting billing actions (`payment.approve`), infrastructure/provisioning retries (`job.retry`), or staff/settings changes is rejected with `403 Forbidden`.
- **Automated Verification:** `backend/src/common/uat-scenarios.spec.ts` (`UAT-5 Support agent`).
