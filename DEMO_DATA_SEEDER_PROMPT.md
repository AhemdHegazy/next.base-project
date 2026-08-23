# Claude Code Prompt — Full-journey demo/test data seeder

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 backend in `backend/`). **Read `CLAUDE.md` first** and follow its conventions. This task is **backend seeders only** — no API/UI changes. If anything here contradicts `CLAUDE.md` or the real schema, stop and ask.

## Goal

Build a comprehensive, idempotent **demo dataset** that exercises the *entire* project journey end-to-end so I can test reports, exports, tasks + RACI, time tracking, invoicing and payments — including deliberate **edge-case projects** that breach their thresholds. Then run `php artisan migrate:fresh --seed` and verify the scenarios programmatically.

The dataset must cover: users (all roles), employees (with departments, positions, employee types), clients, countries (Egypt, Saudi Arabia, UAE), currencies (SAR, EGP, USD), services, project kinds, project statuses (all of them), projects, tasks + task statuses + RACI assignments, timesheets + entries (going back **4 months**), invoices + invoice items + invoice branding, and project payments.

## Ground truth — reuse what exists, don't duplicate

These seeders already exist and run via `DatabaseSeeder` — **extend/build on them, don't recreate**: `AdminUserSeeder` (admin@regd.local / manager@regd.local / engineer@regd.local, password `password`), `FeatureFlagSeeder` (all 10 flags enabled), `WorkRuleSeeder` (8h/day, weekend [5,6], OT ×1.5, payday 25), `DepartmentSeeder`, `PositionSeeder`, `EmployeeTypeSeeder` (`full_time`/`part_time`/`contract`), `EmployeeSeeder`, `ProjectKindSeeder` (C/T), `ProjectStatusSeeder` (Active=default, On Hold, Completed=terminal, Archived=terminal), `ClientSeeder`, `ServiceSeeder`, `NonBillableCategorySeeder`, `CurrencySeeder` (EGP default, USD, EUR, SAR), `TaskStatusSeeder` (To Do=default, In Progress, Submitted, Completed=terminal).

**Gaps to fill:** there is **no CountrySeeder** (the `countries` table exists: `name_en`, `name_ar`, `code` unique, `is_active`, `sort_order`). There is no rich Project/Task/Timesheet/Invoice/Payment demo data beyond a handful of rows.

Hard schema facts you must respect (verify each against the migration/model before writing — do not trust this list blindly):

- **All UUID PKs** (`HasUuids` or boot()). **Money = integer minor units**: project/employee/payment money in **piasters** (EGP×100); invoice money in the invoice currency's minor units (`*_minor_units`, decimals=2).
- **Enums set via `->value`**: `EmploymentType`, `EmployeeStatus`, `TimesheetStatus` (`draft|submitted|approved|rejected`), `InvoiceStatus` (`draft|sent|paid|cancelled`), `TaskRaciRole` (`responsible|accountable|consulted|informed`). Roles: `admin|manager|user|accountant`.
- **Unique constraints**: `users.email`, `employees.employee_code` + `user_id` + `national_id`, `projects.code`, `(timesheets.employee_id, week_start_date)`, `(timesheet_entries.timesheet_id, project_id, work_date)` for billable, `(invoices.project_id, invoice_number)`, `(task_assignments.task_id, employee_id, raci_role)`.
- **Projects** key columns: `code`, `name`, `client_id`, `service_id`, `project_kind_id` (NOT NULL), `country_id`, `project_manager_id` (→employees), `accountant_id` (→users), `estimated_hours_admin`/`estimated_hours_manager` (decimal 8,2), `contract_price_piasters`, `margin_price_piasters`, `next_payment_date`, `next_payment_value_piasters`, `project_status_id` (FK, NOT the old enum).
- **Timesheets**: one per `(employee_id, week_start_date)`, Sun→Sat weeks, `month`/`year`, `status`, denormalised `total_hours`/`total_overtime`. **Entries**: exactly one of (`project_id`) or (`non_billable_category`) set; incoming `hours` is the day total and the service splits regular vs overtime by work rules (weekend ⇒ all OT; weekday ⇒ first 8h regular). **Do not hand-set totals arbitrarily** — either drive creation through `TimesheetService` so totals/splits are computed, or replicate `splitHours()` exactly and recompute `total_hours`/`total_overtime`. State your choice in a comment.
- **`ProjectMetricsService` counts APPROVED timesheets only** for actual hours/cost. So historical sheets meant to show up in reports/breaches must be `status = approved` (set `submitted_at`/`approved_at`/`approved_by`).
- **`estimated_price` is COMPUTED** (avg assigned-employee `hourly_rate_piasters` × `estimated_hours_admin`) — it is **not** a stored column. **`contract_price_piasters` and `margin_price_piasters` ARE stored.** `ProjectPaymentService::summarize()` sums **collected** payments (`collected = true`) against `contract_price_piasters`.
- If a `TimesheetEntryTaskAllocation` model exists (per-task hour splits), seed allocations too so task "logged hours" is populated; if it does **not** exist, skip silently.

## Reference data to seed first (dependency order)

Seed in FK-safe order: users → feature flags → work rules → countries/departments/positions/employee_types → currencies → bank accounts → invoice branding → project kinds/statuses/clients/services/non-billable categories → employees → projects → tasks/assignments → timesheets/entries(+allocations) → invoices/items → payments.

- **Countries (new seeder):** Egypt (`EG`, "مصر"), Saudi Arabia (`SA`, "السعودية"), UAE (`AE`, "الإمارات"), all active.
- **Currencies:** ensure SAR, EGP (default), USD exist and are active (reuse `CurrencySeeder`).
- **Bank accounts:** at least one per currency (EGP, SAR, USD) so invoices can reference `bank_account_id`.
- **Invoice branding:** the singleton row with `signature_html`, `footer_html` (logo paths may be null).
- **Employees:** ~12–18 across departments, with realistic `hourly_rate_piasters` (e.g. 5,000–30,000 piasters/hr) — the rates drive computed cost/estimated price. Link the three seeded users to employee records; set a manager hierarchy (`manager_id`) and assign engineers to projects via the `project_employee` pivot. Make at least one `manager` the `project_manager_id` of several projects.

## Projects — cover every status + the three breach scenarios

Create **one project per project status** (Active, On Hold, Completed, Archived) at minimum, plus these clearly-named, deliberately-engineered edge cases (name/code them so they're obvious in the UI, e.g. prefix "DEMO — Over Hours", etc.) and **document the intended breach in a code comment**:

1. **Over estimated HOURS:** approved timesheet hours across all assigned employees **exceed `estimated_hours_admin`** (and manager estimate). Set a low estimate (e.g. 40h) and log >40h of approved time.
2. **Payments exceed CONTRACT price:** sum of `collected` payments **>** `contract_price_piasters` (so `ProjectPaymentService` shows percent_paid capped at 100, remaining 0, and over-collection is detectable). 
3. **Payments / cost exceed ESTIMATED price:** engineer the assigned employees' `hourly_rate_piasters` × `estimated_hours_admin` to a known computed estimated price, then either (a) log approved cost above it, and/or (b) record collected payments above it. Since estimated price isn't stored, add a comment showing the arithmetic (avg_rate × est_hours) and the target. If the requested "payment vs estimated price" has no built-in metric, note that and make the data clearly cross the computed value anyway.

Also create a couple of **healthy** projects (well under all thresholds) and one near-threshold (~80–95%) so "near" alerts can be tested too. Spread projects across the three countries and currencies, varied clients/services/kinds, and set `next_payment_date`/`next_payment_value_piasters` on some.

## Tasks + RACI

For several projects, create multiple tasks spanning **all task statuses** (To Do / In Progress / Submitted / Completed). For each task add `TaskAssignment` rows covering **all four RACI roles** across different employees (respect the unique `(task_id, employee_id, raci_role)` constraint), set `reporter_user_id` to a mix of admin/manager/engineer creators (so the creator-based permission model can be tested), and vary `admin_due_date`/`engineer_due_date` (include some overdue). Add a few task comments. If task time-allocation exists, allocate timesheet hours to tasks so task "logged hours" is non-zero.

## Timesheets — 4 months of history

For each engineer (and managers who log time), generate **weekly timesheets for roughly the last 4 months** (Sun→Sat), with billable entries on assigned projects plus some non-billable categories. Vary daily hours (include weekend/overtime days to exercise the OT split and the 24h/day cap). Make the **majority `approved`** (with `approved_by`/`approved_at`) so reports/exports and the over-hours breach populate; leave a few recent weeks `draft`/`submitted`/`rejected` to test those states. Ensure the over-estimated-hours project accumulates enough approved hours to breach.

## Invoices + items + payments

For several projects (across EGP, SAR, USD), create invoices with 1–3 `invoice_items` each (set `lump_sum_minor_units` + `billing_percent`; compute `amount_minor_units = round(lump_sum × percent / 100)`, then `subtotal/vat/total_minor_units` consistently with the model — drive through `InvoiceService` if it exposes a create method, otherwise compute exactly as the service does). Cover all `InvoiceStatus` values (draft/sent/paid/cancelled) and reference a matching-currency `bank_account_id` and the branding snapshots. Create **`ProjectPayment`** rows: some `collected = true`, some drafts (`collected = false`), some linked to invoices (`invoice_id`) and some standalone, with `paid_on` dates spread over the 4 months. Engineer the collected sums to satisfy the contract/estimated breach scenarios above.

## Implementation rules

- Put demo data in **new dedicated seeders** (e.g. `CountrySeeder`, `DemoProjectsSeeder`, `DemoTasksSeeder`, `DemoTimesheetsSeeder`, `DemoInvoicesAndPaymentsSeeder`) and register them in `DatabaseSeeder` in dependency order **after** the existing reference seeders. Keep the existing seeders intact.
- **Idempotent**: use `firstOrCreate` / guards keyed on unique columns so `migrate:fresh --seed` and re-runs don't violate constraints. Use factories where they exist (`Employee`, `Project`, `Client`, `Task`, etc.) but set the specific fields the scenarios require.
- Money always integer minor units; enums always via `->value`; respect every unique constraint; set all NOT NULL FKs to real rows.
- Wrap each seeder's bulk work in a DB transaction. Keep seeders readable and commented, especially the breach arithmetic.

## Run + verify (required)

1. Run `php artisan migrate:fresh --seed` and ensure it completes with **no errors**. Fix any column/enum/constraint failures.
2. Add a small verification step (a `php artisan tinker --execute=...` snippet or a dedicated `tests/Feature/DemoSeedDataTest.php`) that asserts:
   - all three countries + SAR/EGP/USD currencies exist;
   - at least one project per project status exists;
   - the "over hours" project's approved hours > its `estimated_hours_admin` (via `ProjectMetricsService`);
   - the "over contract" project's collected payments > `contract_price_piasters` (via `ProjectPaymentService::summarize()`);
   - the "over estimated price" project's computed cost/payments exceed avg_rate × estimated_hours_admin;
   - tasks exist in every status with all four RACI roles assigned, and reporters span admin/manager/engineer;
   - timesheets exist spanning ~4 months with a mix of statuses, majority approved.
   Run it (`composer test` for the test, or paste tinker output) and show the results.
3. Run `composer lint:fix` and `composer analyze` (no new PHPStan errors above baseline).

## Deliverable

Implement the seeders, wire them into `DatabaseSeeder`, run `migrate:fresh --seed`, and run the verification. Then summarize: the new seeder files, the exact demo projects and which threshold each one breaches (with the arithmetic), counts of records created per entity, and the verification output. **Ask before** altering existing seeders' data, changing any schema/migration, or if any requested scenario can't be represented by the current schema.
