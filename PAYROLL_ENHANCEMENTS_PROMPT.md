# Claude Code Prompt — Payroll enhancements (fixes, scoped generation, per-employee/project/client, multi-sheet export)

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 in `backend/`, React 18 + TS in `src/`). **Read `CLAUDE.md` first** and follow its conventions (thin controllers, Service/Resource layering, API envelope, money = integer piasters, pagination, i18n AR+EN+RTL, no `any`, loading/empty/error states, mobile 375px, feature-flag gating `feature:payroll`). **Use the `frontend-design` skill** for every UI change (dialog, pickers, tables, scrollbars, hover, detail views). If anything contradicts `CLAUDE.md`, stop and ask.

The Payroll module lives at `/admin/payroll`. Files: frontend `src/pages/admin/payroll/{GeneratePayrollDialog,PayrollPeriodsList,PayrollPeriodDetail,PayrollBreakdownView,SalarySlipDetail}.tsx`, `src/services/payrollGateway.ts`, `src/hooks/usePayroll.ts`, `src/types/payroll.ts`; backend `app/Http/Controllers/Api/V1/Admin/PayrollController.php`, `app/Services/PayrollService.php`, `app/Exports/Payroll*Export.php`, models `SalarySlip` + `SalarySlipLine`, request `GeneratePayrollRequest`.

## A. Bug fixes

1. **Employee name shows the code (and is blank in the preview).** Root cause: `PayrollService::aggregateEntries()` selects `DB::raw('u.name as employee_name')` via a `leftJoin` on `users`, but employees aren't always linked to a user (demo employees have no user), so the name is null → blank in preview and falls back to `employee_code` in the export. **Fix: resolve the name from the `employees` table, not `users`** — use `employees.full_name_en` (and `full_name_ar` for AR; prefer a `display_name` that respects locale, matching the `Employee` model's accessor). Update:
   - `aggregateEntries()` / `previewPeriod()` to select the employee name from `employees` (e.g. `e.full_name_en as employee_name`, plus `e.full_name_ar`), and group accordingly.
   - `PayrollBulkExport` (and any slip/breakdown export) to use the employee's `full_name_en`/`display_name` instead of `user->first_name . user->last_name`.
   - `SalarySlipLine` / slip detail responses so the name is correct everywhere it appears.
   Verify the preview table, the period detail, the per-employee slip, and the Excel all show the real name.
2. **Period Start / Period End should be date pickers.** The dialog uses native `<input type="date">`. Replace both with the existing **`src/components/ui/date-picker-input.tsx`** (shadcn Calendar + Popover) — it's already in the codebase and unused here. Keep the validation `period_end` after `period_start`.
3. **Nice scrollbar.** The preview table uses bare `max-h-64 overflow-y-auto`. Apply the app's styled thin scrollbar (the `scrollbar-thin` utility used elsewhere, e.g. the tasks board) to the preview list and any scrollable payroll table.
4. **Row hover design bug.** `PayrollPeriodsList` rows use `hover:bg-gray-50`, which flashes bright white (not theme-aware). Replace with a theme token (e.g. `hover:bg-muted/50`) so hover looks right in dark and light mode. Apply consistently to other payroll tables.

## B. Scoped payroll generation (choose engineers, projects, clients)

Today generation/preview takes only a date range. Add **optional** scoping filters:
- **Backend:** extend `GeneratePayrollRequest` (and the preview validation) with optional `employee_ids[]`, `project_ids[]`, `client_ids[]` (each `uuid`, `exists` on the right table). Thread them through `previewPeriod()` and `generatePeriod()` into `aggregateEntries()`:
  - `employee_ids` → `whereIn('e.id', …)`
  - `project_ids` → `whereIn('te.project_id', …)`
  - `client_ids` → filter on `p.client_id` (join already present)
  - All optional and composable; when none provided, behavior is unchanged (all approved hours in range). Keep counting **approved** timesheets only (preserve current rule).
- **Frontend:** in `GeneratePayrollDialog`, add multi-select pickers for **Engineers**, **Projects**, **Clients** (use existing list hooks: employees, `useProjectsList`, clients). The live preview must re-fetch when filters change. Pass the selected ids to generate. `frontend-design` for the multi-select UI; responsive at 375px.

## C. Per-employee payroll (view + download)

Each generated period already creates one `SalarySlip` per employee (+ `SalarySlipLine` per project) and has endpoints `GET payroll/periods/{period}/slips`, `.../slips/{slip}`, and `export/individual/{slip}`.
- In **`PayrollPeriodDetail`**, list each employee's slip with their name, regular/OT hours, total pay, status — and a **View** action (opens `SalarySlipDetail`) and a **Download** action (per-employee Excel via the existing individual export). Wire any missing pieces so both work from the period detail row.
- `SalarySlipDetail` should show the per-project breakdown (from `SalarySlipLine`) for that employee and offer the per-employee Excel download.

## D. Per-client and per-project payroll views + Excel

`PayrollService::clientProjectBreakdown()` already aggregates `SalarySlipLine` by project (filterable by client). Build on it:
- **Per-project view:** a table for the period grouped by project (project code/name, client, regular/OT hours, regular/OT/total pay). Add a **Download Excel** for the per-project breakdown.
- **Per-client view:** add a service aggregation grouped by **client** (sum across that client's projects) and a table + **Download Excel**.
- Add the backend endpoints + exports (mirror the existing single-sheet export pattern: `FromArray, WithHeadings, WithTitle, ShouldAutoSize, WithEvents`; piasters → EGP `/100`, hours 2dp). Surface these views from the period detail (e.g. tabs: Employees / Projects / Clients), `frontend-design`.

## E. Multi-sheet bulk export (one workbook)

Upgrade the period's **bulk Excel download** (`export/bulk`) into a **single workbook with multiple sheets** using `Maatwebsite\Excel\Concerns\WithMultipleSheets`:
- **Sheet "Employees"** — the current per-employee rows (Employee Code, Name, Regular Hours, OT Hours, Regular Pay, OT Pay, Total Pay, Status) with the Grand Total row.
- **Sheet "Projects"** — aggregated by project (from `SalarySlipLine`): project code/name, client, hours, pay.
- **Sheet "Clients"** — aggregated by client: client name, hours, pay.
- (Optional **Summary** sheet with period meta + totals.)
Each sheet implements `FromArray, WithHeadings, WithTitle, ShouldAutoSize`. Keep the existing money/hours formatting. The download button stays the same; only the produced file changes. Ensure the employee **name** (fixed in A) is correct in every sheet.

## Tests & Definition of Done

- Backend: tests that the preview/export show the employee's real name (not code/blank) including employees without a linked user; that generation respects `employee_ids`/`project_ids`/`client_ids` scoping (and is unchanged when omitted); that per-project and per-client aggregations sum correctly; that the bulk export is a multi-sheet workbook with Employees/Projects/Clients sheets; that per-employee individual export works. Keep approved-only counting.
- Frontend: date pickers replace native inputs; preview re-fetches on filter change; styled scrollbar; corrected hover in dark + light; period detail shows per-employee View + Download, plus Projects/Clients tabs with their Excel downloads; loading/empty/error states; mobile 375px; no console errors.
- AR + EN labels for all new UI; RTL verified.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline), `bun run lint`, `bun run build`.

## Deliverable

Implement A→E, verify the full payroll flow (scoped generate → preview with names → generate → per-employee/project/client views + downloads → multi-sheet bulk export), and summarize: files changed, the employee-name fix, the new generation filters + endpoints + exports, and tests added. **Ask before** changing the approved-only rule, the piasters money convention, or any deviation from `CLAUDE.md`.
