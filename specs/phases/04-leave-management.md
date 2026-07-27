# Phase 4 — Leave Management

**Status:** ✅ shipped (2026-07-22) — extended scope
**Depends on:** Phase 1
**Goal:** Employees request leave; their manager (or admin) approves; balances are tracked, reserved, and validated; everything is configurable by an admin.

> **Scope note:** the shipped module supersedes the original v1 sketch below-the-line decisions:
> leave types are **admin-configurable** (not seeded-only), the workflow gained
> `modification_requested` / `resubmitted` / `cancellation_requested` states, half-days, per-year
> balance splitting, an immutable audit trail, a public-holiday calendar, and a team leave calendar.
> This document describes what was actually built.

---

## Feature gate

**Flag key:** `leave` · **Core:** — (admin can disable)

- **Backend:** every leave route group sits behind `feature:leave`; the Excel export additionally behind `feature:reports`.
- **Frontend:** `/leave/*`, `/admin/leave/*`, `/manager/leave/*` wrapped in `<FeatureRoute flag="leave">`; sidebar entries flag-gated.
- When disabled, in-flight requests are preserved; no new requests or decisions are possible. Re-enabling restores everything.

---

## Data model (implemented)

### `leave_types` — admin-configurable catalog
UUID pk · `code` (unique, stable identifier — never branch on row UUIDs) · `name_en` / `name_ar` ·
`description` · behaviour switches: `is_paid`, `requires_attachment`, `allow_half_day`,
`allow_negative_balance`, `deduct_from_balance` · `default_days_per_year` decimal(5,2) nullable ·
`color` · `is_active` · `sort_order` · `created_by`/`updated_by` · timestamps · soft deletes.
Seeded defaults (idempotent, `firstOrCreate` by code): `annual` (21d), `sick` (7d, attachment
required), `emergency` (7d, negative allowed), `unpaid` (no deduction).
Referenced types can only be **deactivated**, never hard-deleted (`restrictOnDelete` + guard).

### `public_holidays`
UUID pk · `name` / `name_ar` · `date` (unique) · `notes`. Excluded from leave duration alongside the
configurable `work_rules.weekend_days`. Admin CRUD; readable by everyone.

### `employee_leave_balances`
UUID pk · employee + type + `year` (**unique triple**) · decimal(5,2) columns:
`allocated_days`, `carried_forward_days`, `adjustment_days` (signed), `used_days`, `pending_days`.
**Available is always derived**: allocated + carried + adjustment − used − pending.
Mutated ONLY by `LeaveBalanceService` on `lockForUpdate()` rows.

### `leave_requests`
UUID pk · `request_number` (`LR-{year}-{seq}`, unique) · employee + type FKs · `start_date`/`end_date` ·
`start_half_day`/`end_half_day` · `total_days` decimal(5,2) · **`days_by_year` JSON** (per-calendar-year
split, persisted so reserve/commit/release always replay exactly what was held) · `reason` ·
attachment columns (private disk) · `status` enum (7 states) · decision trail
(`reviewed_by/at`, `rejection_reason`, `modification_message`, `employee_response`,
`cancellation_reason`, `cancelled_at/by`) · idempotency markers `balance_deducted_at` /
`balance_restored_at` · soft deletes. Indexed for the list, overlap, and calendar query patterns.

### `leave_request_actions` (immutable history)
Append-only, written in the same transaction as each state change: actor, action
(`submitted/updated/approved/rejected/modification_requested/resubmitted/cancelled/
cancellation_requested/cancellation_rejected/balance_deducted/balance_restored`), previous/new
status, comment, metadata JSON. No update/delete path.

### `leave_balance_adjustments` (manual-edit audit)
Append-only: actor, `old_values`/`new_values` JSON of the changed fields, mandatory `reason`.

---

## State machine

```
pending ──approve──► approved ──request-cancellation──► cancellation_requested
   │  ▲                                                    │approve → cancelled (+balance restored)
   │  │edit (stays pending)                                │reject  → approved
   ├──reject──► rejected (reservation released)
   ├──request-modification──► modification_requested ──resubmit──► resubmitted ─(review like pending)
   └──owner cancel──► cancelled (reservation released)     [also cancellable from mod_requested/resubmitted]
```

**Balance strategy — pending reservation:** submit holds `pending_days` per year; approve moves
pending → used (with a re-validation against the balance at approval time); reject/cancel releases;
approved-leave cancellation restores used only after reviewer sign-off. All movements run in
transactions with the request row AND balance rows locked; the `balance_deducted_at` /
`balance_restored_at` markers make deduction/restore idempotent under concurrent reviewers.

---

## Authorization

- Roles middleware (`role:admin,manager`) keeps engineers off review routes.
- `LeaveRequestPolicy`: owners manage their own; managers review only their `ManagerScopeService`
  reach (direct reports + managed-project members, resolved live — a mid-flight manager change just
  works); **no self-approval ever, even admins**. `allowed_actions` in the API payload mirrors the
  policy so the UI never renders a lie.
- `LeaveTypePolicy` / `PublicHolidayPolicy`: everyone reads, admin mutates.
  `EmployeeLeaveBalancePolicy`: own/manager-scope reads; admin manages + reads audit.
- Attachments (possibly medical) live on the **private `local` disk** and are served only via
  15-minute signed URLs minted inside the resource for users who passed the view policy.
- Calendar payloads are privacy-trimmed: never reasons/attachments/messages. Engineers see own
  requests + department colleagues' **approved** leave only.

## API surface (all under `/api/v1`, `auth:api` + `feature:leave`)

Employee: `GET/POST leave-requests`, `GET leave-requests/{id}`, `PUT` (pending edit),
`POST .../resubmit|cancel|request-cancellation|attachment`, `DELETE .../attachment`,
`GET leave-requests/preview-duration`, `GET my-leave-balances`, `GET my-leave-summary`,
`GET leave-calendar`, `GET leave-types`, `GET public-holidays`.
Reviewer (`role:admin,manager` + policy): `GET leave-requests/pending-review`,
`POST .../approve|reject|request-modification|approve-cancellation|reject-cancellation`.
Admin: leave-type + public-holiday CRUD, `GET/PUT admin/leave-balances`,
`POST admin/employees/{id}/leave-balances`, `POST admin/leave-balances/bulk-allocate`,
`GET admin/leave-balances/{id}/adjustments`, `GET admin/leave-requests/export/excel`
(+`feature:reports`). Signed: `GET leave-requests/{id}/attachment/download`.

## Frontend

Employee (`/leave`, engineer shell; admins/managers get the management shell automatically):
dashboard (balance cards + upcoming + recent), request form (live server-side duration preview +
balance warnings), requests list, request detail (timeline + every policy-gated action), calendar.
Management: `/admin|/manager/leave` (all/team requests + admin Excel export), `.../leave/approvals`
(inbox with balance snapshots), `.../leave/calendar`. Admin-only: `.../leave/types`,
`.../leave/balances` (adjust + audit history + bulk allocate), `.../leave/holidays`.

## Notifications (database channel, queued)

submitted/resubmitted/cancellation-requested → direct manager's user (fallback: all admins);
approved/rejected/modification-requested/cancellation-decided/balance-adjusted → the employee.
The bell routes each kind to the request detail (role-aware path).

---

## Phase 4 exit checklist
- [x] Engineer cannot submit a request that over-spends their balance (including jointly with other pending requests).
- [x] Manager / admin approval moves balance correctly and frees pending on rejection; duplicate decisions can't double-deduct.
- [x] Conflict detection prevents overlapping requests (cancelled/rejected don't block).
- [x] Weekends (configurable) + public holidays excluded; half-days produce decimal totals; cross-year requests split per year.
- [x] Approved-leave cancellation restores the balance only after reviewer approval.
- [x] In-app notifications fire for every workflow event.
- [x] 63 feature tests green (`php artisan test tests/Feature/Leave`).
