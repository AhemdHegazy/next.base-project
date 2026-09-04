# Phase 5 — Payroll

**Status:** not started
**Depends on:** Phase 1, Phase 2 (overtime comes from approved timesheets)
**Goal:** Generate monthly salary slips that match the existing `AUGUST - AHMED ESSAM.xls`-style files. Money is always integer piasters.

---

## Feature gate

**Flag key:** `payroll` · **Core:** — (admin can disable)

- **Backend:** wrap every salary-slip route with `feature:payroll` middleware.
- **Frontend:** wrap `/admin/payroll`, `/admin/payroll/:id`, and `/payroll` (engineer view) in `<FeatureRoute flag="payroll">`. Sidebar items wrapped in `<Feature flag="payroll">`.
- Payroll **reads** approved timesheets but the read should not require the `time_tracking` flag to be on — see the Phase 2 note. Payroll only requires its own `payroll` flag.

---

## Salary formula (from CLAUDE.md)

```
month_commitment = working_days(month) × standard_hours_per_day
                   − approved_paid_leave_days × standard_hours_per_day
overtime_hours   = max(0, approved_hours_in_month − month_commitment)

gross   = basic_salary + sum(allowances) + overtime_amount
overtime_amount = overtime_hours × (basic_salary / month_commitment) × overtime_multiplier
deductions = social_insurance + tax + advances + custom
net_salary = gross - sum(deductions)
```

`working_days(month)` counts the calendar month's days excluding the configured
weekend and public holidays — so the commitment (and the divisor) changes every
month. It is **not** a fixed 22 × 8. Overtime is evaluated per calendar month:
filling August's commitment never makes September's hours overtime.

`MonthlyCompensationService` is the single implementation of this; Time Tracking
displays the same classification rather than a separate daily rule.

- Basic salary lives on `employees.basic_salary` (piasters).
- Overtime hours come from `timesheets` where `status = approved` for the target month/year.
- Allowances and deductions are stored as JSON arrays so HR can add custom rows per slip.

---

## Data model

### `salary_slips`
| Column          | Type     | Notes |
| --------------- | -------- | ----- |
| `id`            | UUID     | |
| `employee_id`   | UUID FK  | |
| `month`         | tinyint  | 1–12 |
| `year`          | smallint | |
| `basic_salary`  | bigint   | snapshotted at generation time (piasters) |
| `overtime_hours`| decimal(6,2) | |
| `overtime_amount` | bigint | piasters |
| `allowances`    | json     | `[{name, amount_piasters}]` |
| `deductions`    | json     | `[{name, amount_piasters}]` |
| `total_allowances` | bigint | derived, indexed-friendly |
| `total_deductions` | bigint | derived |
| `gross_salary`  | bigint   | |
| `net_salary`    | bigint   | |
| `status`        | enum     | `draft`, `approved`, `paid` |
| `generated_by`  | UUID FK → users.id | |
| `approved_by`   | UUID, nullable, FK → users.id | |
| `paid_at`       | datetime, nullable | |
| `notes`         | text, nullable | |
| timestamps | | |

**Unique:** `(employee_id, month, year)`.

---

## Tasks

### Task 05-01 — Migration + model
Standard. Money fields all `bigint`. Casts: `allowances`, `deductions` as `array`.

### Task 05-02 — PayrollService
- `generateMonthlyPayroll(int $year, int $month, ?Collection $employees = null): Collection`
  - For each active employee, snapshot salary + sum approved overtime → create draft slip.
  - Idempotent: if a slip already exists for that employee/month/year, skip (or update if still draft).
- `addAllowance(SalarySlip $slip, string $name, int $amountPiasters)`.
- `addDeduction(...)`.
- `recalculate(SalarySlip $slip)` — recomputes gross/net.
- `approve(SalarySlip $slip, User $approver)` — locks. Fires `PayrollApproved`.
- `markPaid(SalarySlip $slip)` — sets `paid_at`.
- `exportSlipPdf(SalarySlip $slip)` — DomPDF → matches the layout of the existing per-employee Excel files.
- `exportMonthlyExcel(int $year, int $month)` — bulk export for HR.
- `exportBankTransferFile(int $year, int $month)` — Egyptian bulk-transfer file format (CSV with account columns) for the bank.

### Task 05-03 — Controllers + endpoints
- `SalarySlipController`: index (filterable by year/month/employee/status), show, store, update, destroy (only draft), approve, markPaid, export endpoints.
- Policy:
  - Engineers can only `view` their own slips.
  - Manager has no payroll access by default (admin override only).
  - Admin has full access.

### Task 05-04 — Frontend
- **Admin view** — `/admin/payroll`:
  - Month/year picker.
  - Stats: Total payroll, Total overtime, Headcount, Approved count.
  - Table per employee with: Basic, OT hours, OT amount, Allowances, Deductions, Net, Status, Actions.
  - "Generate slips for this month" big primary button (idempotent).
  - "Export to Excel" + "Export bank file" + "Approve all drafts".
- **Slip detail** — `/admin/payroll/:id`:
  - Full breakdown matching the printed slip.
  - Editable allowance / deduction rows when status is `draft`.
  - Approve / Mark paid / Print PDF buttons.
- **Engineer view** — `/payroll`:
  - List of own slips (read-only).
  - Each row links to a printable PDF.

---

## Phase 5 exit checklist
- [ ] Generating payroll for a month that already has drafts is idempotent.
- [ ] Approved timesheets are the only source of overtime (cross-checked in tests).
- [ ] PDF slip matches the original Excel layout closely enough that HR signs off.
- [ ] Bank transfer file passes the bank's format check.
