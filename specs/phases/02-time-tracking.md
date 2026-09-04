# Phase 2 — Time Tracking

**Status:** not started
**Depends on:** Phase 1 (employees), Phase 6 stub (project rows must exist — see "minimum project model" below)
**Goal:** Replace the per-engineer Excel timesheets (`AUGUST - ABDLAAH MAHDY.xls` style) with a fast, Excel-like grid the engineers actually want to use, plus the manager approval flow and the monthly summary export the office relies on.

> ⭐ This is the most-used screen in the whole system. Treat the grid input page as a flagship feature, not a CRUD form.

---

## Feature gate

**Flag key:** `time_tracking` · **Core:** — (admin can disable)

Gated by the feature-flag system from Task 00-04:

- **Backend:** wrap every timesheet + entry route group with `feature:time_tracking` middleware in `routes/api.php`.
- **Frontend:** wrap `/timesheets` and `/timesheets/:id/edit` and `/timesheets/summary` in `<FeatureRoute flag="time_tracking">`. Wrap the sidebar items in `<Feature flag="time_tracking">`.
- When the flag is **off**, engineers see no timesheet menu items and a direct visit to `/timesheets` redirects to `/disabled-module`. Approved timesheet data is preserved (drafts in flight are unaffected) — disabling only hides the UI and blocks new writes.
- The Phase 5 Payroll module reads from approved timesheets. If `time_tracking` is disabled, payroll generation should still work for *previously approved* timesheets — it should not require the flag to be on.

---

## Minimum project model (Phase 2 only)

We do not need full Phase 6 yet. Phase 2 only depends on a minimal `projects` row:

| Column           | Type         | Notes |
| ---------------- | ------------ | ----- |
| `id`             | UUID PK      | |
| `code`           | varchar(32) unique | e.g. `25-BLD4` |
| `name`           | varchar(255) | |
| `client_name`    | varchar(255) | free text in this phase, FK in Phase 6 |
| `service_name`   | varchar(64)  | enum-style (Concrete, Steel, Technical, etc.) |
| `project_kind`   | char(1)      | `C` or `T` (Concrete / Technical) — drives the C#/T# label in the grid |
| `status`         | enum         | `active`, `archived` |
| `created_at` / `updated_at` / `deleted_at` | timestamps | |

This shipping-light schema lets Phase 2 ship a working timesheet grid without blocking on Phase 6.

A `project_employee` pivot tracks who is assigned to a project: `(project_id, employee_id, role: lead|member, assigned_at)`.

---

## Time tracking data model

### `timesheets`
| Column            | Type    | Notes |
| ----------------- | ------- | ----- |
| `id`              | UUID    | |
| `employee_id`     | UUID FK | |
| `week_start_date` | date    | always a Sunday |
| `week_end_date`   | date    | always a Saturday |
| `month`           | tinyint | derived, indexed for the monthly summary |
| `year`            | smallint | indexed |
| `status`          | enum    | `draft`, `submitted`, `approved`, `rejected` |
| `total_hours`     | decimal(6,2) | recomputed on save |
| `total_overtime`  | decimal(6,2) | |
| `submitted_at`    | datetime, nullable | |
| `approved_by`     | UUID, nullable, FK → users.id | |
| `approved_at`     | datetime, nullable | |
| `rejection_reason`| text, nullable | |
| timestamps | | |

**Unique:** `(employee_id, week_start_date)`.
**Indexes:** `(employee_id, year, month)`, `(status)`.

### `timesheet_entries`
| Column           | Type | Notes |
| ---------------- | ---- | ----- |
| `id`             | UUID | |
| `timesheet_id`   | UUID FK | |
| `project_id`     | UUID FK, nullable | nullable so non-billable rows can exist without a project |
| `work_date`      | date | must be inside the parent week |
| `hours`          | decimal(4,2) | 0–24 |
| `overtime_hours` | decimal(4,2) | 0–24 |
| `is_billable`    | boolean | default true |
| `non_billable_category` | enum, nullable | `general_office`, `engineering`, `marketing`, `vacation`, `illness`, `holidays`, `time_in_lieu`, `seminars`, `standard_details`, `other` |
| `notes`          | text, nullable | |
| timestamps | | |

**Unique:** `(timesheet_id, project_id, work_date, non_billable_category)` (composite, project_id and category are mutually exclusive in the unique tuple — enforce in service).

---

## Tasks

### Task 02-01 — Migrations + models + enums
- Create `projects` migration (minimum model above).
- Create `project_employee` pivot.
- Create `timesheets` migration with the unique + indexes.
- Create `timesheet_entries` migration.
- Models: `Project`, `Timesheet`, `TimesheetEntry` with relationships, casts, scopes (`forWeek`, `forMonth`, `submitted`, `approved`, `pendingApproval`).
- Enums under `app/Enums/`: `TimesheetStatus`, `NonBillableCategory`, `ProjectKind`, `ServiceName`.
- Factories + seeder: 5 projects, assign to seeded employees, create one draft timesheet for the current week.

---

### Task 02-02 — TimesheetService (the business logic core)
**File:** `app/Services/TimesheetService.php`

**Methods**
- `createOrGetForWeek(Employee $employee, Carbon $weekStart): Timesheet` — idempotent.
- `bulkSaveEntries(Timesheet $timesheet, array $rows): Timesheet`
  - Single transaction.
  - Validates: cannot edit if status is `submitted` or `approved`; each row's `work_date` is inside the week; no day across all rows exceeds 24 hours; project must be active and assigned to employee (or non-billable category set instead).
  - Upserts entries by `(project_id|category, work_date)`.
  - Stores each row's logged total on `hours`; `overtime_hours` is always 0.
    Regular vs overtime is not a property of a stored row — it depends on how
    much of the employee's calendar-month commitment is already filled — so it
    is classified at read time by
    `MonthlyCompensationService::classifyTimesheetHours()`.
  - Recomputes `total_hours` (the week's logged total) and saves the parent.
- `submit(Timesheet $timesheet): Timesheet` — requires at least one entry; sets `status=submitted`, `submitted_at=now`; fires `TimesheetSubmitted` event.
- `approve(Timesheet $timesheet, User $approver): Timesheet` — sets `status=approved`, `approved_by`, `approved_at`; fires `TimesheetApproved`.
- `reject(Timesheet $timesheet, User $approver, string $reason): Timesheet` — fires `TimesheetRejected`.
- `monthlySummary(int $year, int $month): Collection` — returns the data shape used by the Excel "Time Sheet Summary" tab: one row per `(project, employee)` with hours.
- `exportMonthly(int $year, int $month): BinaryFileResponse` — uses `Maatwebsite\Excel` and the layout from `project-specs/25-08 Time Sheets Summary.xlsx`.

**Events** (under `app/Events/`)
- `TimesheetSubmitted` → notify the employee's manager (and any admin).
- `TimesheetApproved` → notify employee.
- `TimesheetRejected` → notify employee with reason.

Listeners create rows in a future `notifications` table — for Phase 2 just log to `storage/logs/timesheets.log` with a TODO.

---

### Task 02-03 — Controllers + routes + tests
- `TimesheetController`:
  - `index` — admin/manager: filter `?employee_id&status&year&month&week_start`. user: forced to own employee_id.
  - `store` — create/get for the supplied week.
  - `show` — eager load entries grouped by project.
  - `update` — only for status changes via the workflow methods.
  - `destroy` — only if `status=draft` and owned.
  - `submit`, `approve`, `reject` — workflow endpoints.
  - `summary` — monthly summary.
  - `export` — Excel download.
- `TimesheetEntryController`:
  - `bulkSave` (POST `/timesheets/{id}/entries/bulk`) — the grid uses this exclusively.
  - Single-entry create/update/delete are nice-to-haves but not required for the grid to work.
- `TimesheetPolicy`:
  - `view`: admin, employee themselves, or the employee's manager.
  - `update`: admin or owner (only when `status in [draft, rejected]`).
  - `submit`: owner only.
  - `approve / reject`: admin or the employee's manager. Cannot approve own.
- Routes under `auth:api`:
  ```php
  Route::apiResource('timesheets', TimesheetController::class);
  Route::post('timesheets/{timesheet}/entries/bulk', [TimesheetEntryController::class, 'bulkSave']);
  Route::post('timesheets/{timesheet}/submit', [TimesheetController::class, 'submit']);
  Route::post('timesheets/{timesheet}/approve', [TimesheetController::class, 'approve']);
  Route::post('timesheets/{timesheet}/reject',  [TimesheetController::class, 'reject']);
  Route::get('timesheets/summary/{year}/{month}', [TimesheetController::class, 'summary']);
  Route::get('timesheets/export/{year}/{month}',  [TimesheetController::class, 'export']);
  ```
- Feature tests for every workflow transition + role denial matrix.

---

### Task 02-04 — Frontend: list pages (role-aware)
**Engineer view** — `/timesheets` for `user`:
- A list of weeks (current month + previous 5), each card shows: week range, status badge, total hours.
- "Open this week" button → `/timesheets/:id/edit`.
- Locked once `approved`.

**Manager / Admin view** — `/timesheets` for `manager` + `admin`:
- Stat cards: Total submitted, Pending approval, Approved this month, Rejected this month.
- Filter row: month/year picker, employee picker (only direct reports for managers), status filter.
- Table: Employee, Week, Hours, OT, Status, Submitted at, Actions (View, Approve, Reject).
- Bulk approve: select multiple submitted rows → primary "Approve all".
- "Export monthly summary" button → calls the export endpoint.

---

### Task 02-05 — Frontend: the grid entry page (the most important page)
**File:** `src/pages/timesheets/TimesheetGrid.tsx` at `/timesheets/:id/edit`.

**Layout matches the Excel:**
- Header: employee name, week range (Sun → Sat), status, "Save draft" + "Submit" + "Print" buttons, total hours / total OT live counters.
- Grid:
  - Rows are projects (and a few non-billable rows at the bottom).
  - Columns: Project name | Code | C/T | Sun | Mon | Tue | Wed | Thu | Fri | Sat | Total | OT.
  - Day cells are 0–24 numeric inputs. Tab moves right, Enter moves down, Shift+Enter moves up.
  - Last row of the project block is the auto-summed total.
- Below the grid: non-billable categories block (General Office, Engineering, Marketing, Vacation, Illness, Holidays, Time in Lieu, Standard Details, Seminars, Other). Each is a row with the same Sun→Sat layout.
- "Add project row" dropdown lets the engineer pick another assigned project.
- Auto-save draft every 30 s + on blur. Visual indicator (`Saved 2 s ago`).
- Cell validation: turn red if the column total > 24 hours.
- Submit: confirmation dialog → call `/submit` → toast → grid becomes read-only.
- Read-only state: when `approved`, grey out everything; when `rejected`, show a banner with the reason and re-enable inputs.

**Performance**
- Entries are saved via the `bulkSave` endpoint — one network call per save.
- Use `react-window` (or `@tanstack/react-virtual`) only if there are >40 rows.

**Done when** an engineer can populate, save draft, and submit a week without ever leaving the keyboard, and a manager can then approve it from the list page.

---

### Task 02-06 — Frontend: monthly summary report
**File:** `src/pages/timesheets/MonthlySummary.tsx` at `/timesheets/summary`.

**Tabs (mirroring the Excel)**
1. **Time Sheet Summary** — pivot table: Year, Month, Client, Service, Project Name, Project Code, Total Hours, Weeks, Engineers, OT, then one column per employee with their hours on that project.
2. **Summary** — condensed view grouped by client + service.
3. **Project** — one row per project with totals from all employees.
4. **Client** — bar chart (Recharts) of client vs hours + a table sorted descending.

- Month/Year picker in the header.
- Export to Excel button → calls the backend export endpoint and downloads the file.
- Print-friendly CSS (`@media print`).

---

## Phase 2 exit checklist

- [ ] An engineer can fill, save, and submit a weekly timesheet from the grid in under 2 minutes.
- [ ] A manager can approve / reject from the list page in one click each.
- [ ] The monthly summary page renders the four tabs with real data.
- [ ] `GET /api/v1/timesheets/export/{year}/{month}` produces an Excel file that opens in Excel without errors and matches the columns from `project-specs/25-08 Time Sheets Summary.xlsx`.
- [ ] All workflow tests pass, all policy denials tested.
