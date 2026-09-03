# Claude Code Prompt — Filters for the Payroll period detail page

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 in `backend/`, React 18 + TS in `src/`). **Read `CLAUDE.md` first** and follow its conventions (thin controllers/Service layering, API envelope, money = integer piasters, pagination, i18n AR+EN+RTL, no `any`, loading/empty/error states, mobile 375px, `feature:payroll`). **Use the `frontend-design` skill** for the filter bar UI. If anything contradicts `CLAUDE.md`, stop and ask.

## Goal

Add a complete, useful filter set to the **payroll period detail** page (`/admin/payroll/{period}`, `src/pages/admin/payroll/PayrollPeriodDetail.tsx`) across its tabs (Employees / Projects / Clients / Charts). Filters must drive the on-screen tables **and** carry through to the per-tab Excel exports and the bulk workbook export (filtered data exports what's shown).

## Ground truth (reuse)

- Slips list: `GET /api/v1/admin/payroll/periods/{period}/slips` → `PayrollService` / `SalarySlip` (fields: employee, `regular_hours`, `overtime_hours`, `regular_pay_piasters`, `overtime_pay_piasters`, `total_pay_piasters`, `status` = `pending|paid`). Employee name now resolves from `employees.full_name_en`/`display_name`.
- Projects/Clients tabs: `PayrollService::clientProjectBreakdown()` (groups `SalarySlipLine` by project, filterable by `projectId`/`clientId`) + the per-client aggregation.
- Exports: per-tab + multi-sheet bulk export already exist. Money piasters → EGP `/100`; hours 2dp.

## Filters to add

**Employees tab:**
- **Search** — employee name or code.
- **Status** — All / Pending / Paid.
- **Project** — only employees with hours on the selected project (filter via `SalarySlipLine`).
- **Client** — only employees with hours for the selected client.
- **Has overtime** — toggle (overtime_hours > 0).
- **Hours range** — min/max total hours (regular + overtime).
- **Pay range** — min/max total pay (EGP; convert to piasters server-side).
- **Sort** — by name, total hours, total pay, status (asc/desc).

**Projects tab:** filter by **Project** and **Client**; sort by hours / total pay.
**Clients tab:** filter by **Client**; sort by hours / total pay.

All filters optional and composable; default = unfiltered. Changing any filter resets pagination to page 1. Provide a **Clear filters** action and show an active-filter count.

## Backend

- Extend the slips endpoint (and `PayrollService` slip query) to accept: `search`, `status`, `project_id`, `client_id`, `has_overtime`, `min_hours`/`max_hours`, `min_pay_piasters`/`max_pay_piasters`, `sort`, `direction`, plus pagination. Validate in a FormRequest (uuids `exists`, ranges numeric, status enum, `min <= max`). Keep results scoped to the given period.
- Ensure the breakdown endpoints accept `project_id` / `client_id` and a sort. Don't break the approved-only / piasters conventions.
- Keep list endpoints paginated per `CLAUDE.md` (`ApiResponse::paginated()`); the breakdown aggregations are the documented "aggregation report" exception.
- **Exports honor filters:** the per-tab and bulk exports must accept the same filter params and export exactly the filtered rows (pass the active filters from the UI to the export request).

## Frontend

- Build a responsive filter bar above the tab tables (`frontend-design`), populated from existing hooks (employees search/`useProjectsList`/clients list). Project/Client selects reuse existing list hooks; "Has overtime" is a toggle; hours/pay use numeric range inputs.
- Extend the payroll types (`src/types/payroll.ts`) and gateway/hooks (`payrollGateway.ts`, `usePayroll.ts`) with the new params; no `any`. The slips query key must include the filters so results refetch on change.
- Keep the existing totals/Grand Total row reflecting the **filtered** set. Loading/empty ("No slips match these filters") / error states. Mobile 375px. AR + EN labels; RTL correct.
- The "Download Excel" / "Export Workbook" actions send the current filters so the file matches the view.

## Definition of done

- Every filter narrows the Employees/Projects/Clients tables correctly and composes with the others; pagination resets on change; Clear filters works; totals reflect the filtered set.
- Per-tab and bulk exports produce filtered output matching the screen.
- Backend tests: each filter param filters correctly within the period; invalid ranges/enums rejected; exports respect filters.
- Frontend: filter bar works on desktop + 375px; no console errors; no `any`.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline), `bun run lint`, `bun run build`.

## Deliverable

Implement the filters end-to-end (backend params + FormRequest, frontend filter bar + types/hooks, filtered exports), verify across tabs, and summarize files changed, the filter params added, and tests added. **Ask before** changing the approved-only rule, the piasters convention, or any deviation from `CLAUDE.md`.
