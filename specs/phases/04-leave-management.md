# Phase 4 — Leave Management

**Status:** not started
**Depends on:** Phase 1
**Goal:** Engineers request leave; their manager (or admin) approves; balances are tracked and validated.

---

## Feature gate

**Flag key:** `leave` · **Core:** — (admin can disable)

- **Backend:** wrap every leave-request and leave-balance route with `feature:leave` middleware.
- **Frontend:** wrap `/leave`, `/leave/approvals`, and `/admin/leave` in `<FeatureRoute flag="leave">`. Sidebar items wrapped in `<Feature flag="leave">`.
- When disabled, in-flight `pending` requests are preserved but no new requests can be created and no decisions can be made. Re-enabling restores everything as it was.

---

## Data model

### `leave_types`
Seeded, not user-managed for v1.
| Column        | Type     | Notes |
| ------------- | -------- | ----- |
| `id`          | UUID     | |
| `code`        | varchar(32) unique | `annual`, `sick`, `unpaid`, `bereavement`, `marriage`, `maternity`, `paternity`, `hajj` |
| `name_en`     | varchar(64) | |
| `name_ar`     | varchar(64) | |
| `default_days_per_year` | smallint | nullable for unpaid |
| `requires_attachment`   | boolean | true for sick > 1 day |
| `is_paid`     | boolean | |

### `leave_balances`
| Column        | Type     | Notes |
| ------------- | -------- | ----- |
| `id`          | UUID     | |
| `employee_id` | UUID FK  | |
| `leave_type_id` | UUID FK | |
| `year`        | smallint | |
| `entitled_days`  | decimal(5,2) | |
| `used_days`      | decimal(5,2) | |
| `pending_days`   | decimal(5,2) | held for not-yet-approved requests |
| timestamps | | |

**Unique:** `(employee_id, leave_type_id, year)`.

### `leave_requests`
| Column        | Type     | Notes |
| ------------- | -------- | ----- |
| `id`          | UUID     | |
| `employee_id` | UUID FK  | |
| `leave_type_id` | UUID FK | |
| `start_date`  | date     | |
| `end_date`    | date     | |
| `days_count`  | decimal(5,2) | computed (excludes weekends/holidays) |
| `reason`      | text     | |
| `status`      | enum     | `pending`, `approved`, `rejected`, `cancelled` |
| `attachment_path` | varchar(255), nullable | |
| `decided_by`  | UUID, nullable, FK → users.id | |
| `decided_at`  | datetime, nullable | |
| `decision_note` | text, nullable | |
| timestamps | | |

---

## Tasks

### Task 04-01 — Migrations, models, seeders
Standard model files + seeder for the eight leave types above + a balance row per employee for the current year.

### Task 04-02 — LeaveService
- `requestLeave(Employee $employee, array $data): LeaveRequest`
  - Validates: balance has enough remaining days (entitled - used - pending), no overlap with existing pending/approved request, attachment present if required.
  - Holds `pending_days` on the balance.
- `approve(LeaveRequest $request, User $approver)` — moves `pending_days` → `used_days`. Fires `LeaveApproved`.
- `reject(LeaveRequest $request, User $approver, string $note)` — releases pending. Fires `LeaveRejected`.
- `cancel(LeaveRequest $request)` — only by owner while still pending. Releases pending.
- `recalculateBalance(Employee $employee, int $year)` — admin-only repair.

### Task 04-03 — Endpoints + policy
- `LeaveRequestController`: index (filtered by role), store, show, approve, reject, cancel.
- `LeaveBalanceController`: index, show.
- Policy: requesters see / cancel own; managers see / decide direct reports; admin sees / decides all.

### Task 04-04 — Frontend
- **Engineer view** — `/leave`:
  - Balance cards (one per leave type) showing remaining / total.
  - "Request leave" button → form with type, date range picker, reason, file upload.
  - Table of own requests with status badges.
- **Manager view** — `/leave/approvals`:
  - Pending requests for direct reports with one-click Approve / Reject (Reject opens a dialog for the note).
- **Admin view** — `/admin/leave`:
  - Everyone, every leave type, with filters and Excel export.
  - Balance overrides (manual adjustment, admin only).

---

## Phase 4 exit checklist
- [ ] Engineer cannot submit a request that would over-spend their balance.
- [ ] Manager / admin approval moves balance correctly and frees pending on rejection.
- [ ] Conflict detection prevents overlapping requests.
- [ ] All emails / in-app notifications fire.
