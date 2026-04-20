# Phase 3 — Attendance

**Status:** not started
**Depends on:** Phase 1
**Goal:** Daily check-in / check-out with WFO / WFH logging and flexible-hours support. Replaces the manual sign-in book.

---

## Feature gate

**Flag key:** `attendance` · **Core:** — (admin can disable)

- **Backend:** wrap every attendance route with `feature:attendance` middleware.
- **Frontend:** wrap `/attendance`, `/attendance/team`, and `/admin/attendance` in `<FeatureRoute flag="attendance">`. Sidebar items wrapped in `<Feature flag="attendance">`.
- When disabled, the daily midnight "mark absent" job in Task 03-01 should **not** run — gate the scheduled task with `FeatureFlagService::isEnabled('attendance')` at the top of `handle()`.

---

## Data model

### `attendance_records`
| Column           | Type      | Notes |
| ---------------- | --------- | ----- |
| `id`             | UUID      | |
| `employee_id`    | UUID FK   | |
| `work_date`      | date      | |
| `check_in_at`    | datetime, nullable  | |
| `check_out_at`   | datetime, nullable  | |
| `work_mode`      | enum      | `wfo`, `wfh`, `client_site` |
| `status`         | enum      | `present`, `late`, `half_day`, `absent`, `on_leave`, `holiday` |
| `total_minutes`  | integer   | derived on check-out |
| `notes`          | text, nullable | |
| timestamps | | |

**Unique:** `(employee_id, work_date)`.
**Indexes:** `(work_date)`, `(employee_id, work_date)`.

### `work_schedules` (for flexible-hours support)
| Column           | Type      | Notes |
| ---------------- | --------- | ----- |
| `id`             | UUID      | |
| `employee_id`    | UUID FK   | |
| `effective_from` | date      | |
| `effective_to`   | date, nullable | |
| `daily_minutes`  | integer   | e.g. 480 = 8 h |
| `core_start`     | time, nullable | flexible-hours window start |
| `core_end`       | time, nullable | flexible-hours window end |
| `working_days`   | json      | array of day names: `["sun","mon","tue","wed","thu"]` |
| timestamps | | |

The schedule lets us decide when someone is "late" without hard-coding 9:00 AM.

---

## Tasks

### Task 03-01 — Migrations + models + service
- Migrations + models for both tables.
- `AttendanceService`:
  - `checkIn(Employee $employee, array $data): AttendanceRecord` — creates today's record if missing, sets `check_in_at`, computes `status` (present vs late) using the schedule.
  - `checkOut(AttendanceRecord $record, Carbon $at): AttendanceRecord` — sets `check_out_at`, computes `total_minutes`, downgrades to `half_day` if below threshold.
  - `markAbsent(Employee $employee, Carbon $date)` — used by a daily scheduled job at midnight.
  - `currentSchedule(Employee $employee, Carbon $date): ?WorkSchedule`.

### Task 03-02 — Controllers + endpoints
- `AttendanceController`:
  - `index` — `?employee_id&from&to&status&work_mode`. Engineers forced to own ID.
  - `checkIn` — POST `/attendance/check-in` (no body params except optional `work_mode` and `notes`).
  - `checkOut` — POST `/attendance/check-out`.
  - `today` — GET `/attendance/today` returns the engineer's own record (or 404).
  - Admin-only `store / update / destroy` for manual corrections.
- `AttendancePolicy` mirrors timesheet policy (own / manager / admin).

### Task 03-03 — Frontend
- **Engineer view** — `/attendance`:
  - Big "Check in" / "Check out" button at the top with current time.
  - Work mode selector before check-in (WFO / WFH / Client site).
  - Today's record card: check-in, check-out, total time, status.
  - Calendar view (month) showing colour-coded cells (present, late, absent, leave, holiday).
- **Manager view** — `/attendance/team`:
  - Day picker, table of direct reports with their statuses.
  - Filter by status / work mode.
- **Admin view** — `/admin/attendance`:
  - Same as manager but for the whole company, with Excel export.

---

## Phase 3 exit checklist
- [ ] Engineer can check in / out with one click.
- [ ] Manager and admin see correct rollups.
- [ ] Daily midnight job marks no-shows as `absent`.
- [ ] Exports work.
