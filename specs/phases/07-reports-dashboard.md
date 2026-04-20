# Phase 7 — Reports & Dashboard

**Status:** not started
**Depends on:** Phases 1–6
**Goal:** A single landing page per role that surfaces the numbers each role actually cares about, plus an explorable Reports section that exports to Excel and PDF.

---

## Feature gate

**Flag key:** `reports` · **Core:** — (admin can disable)

- **Backend:** wrap every `/api/v1/reports/*` route with `feature:reports` middleware. **Dashboard endpoints (`/api/v1/dashboard/*`) are NOT gated** — every role needs a dashboard, even if it's a minimal one.
- **Frontend:** wrap `/reports` in `<FeatureRoute flag="reports">`. Each report tab also checks the dependent module's flag (e.g. the Payroll Register tab is hidden if `payroll` is off, even when `reports` is on). Sidebar Reports item wrapped in `<Feature flag="reports">`.
- The dashboards must degrade gracefully: KPI cards for a disabled module render as a "Disabled by admin" placeholder, not an error.

---

## Role dashboards

### Admin dashboard (`/admin`)
**Top KPI strip**
- Total active employees
- Hours logged this month (approved)
- Pending timesheet approvals (count, click → list)
- Pending leave approvals (count, click → list)
- Total payroll this month (EGP)

**Charts**
- Bar: Client vs hours (current month) — replicates the existing Excel `Client` tab.
- Bar: Service vs hours (current month).
- Line: Total hours per month, trailing 12 months.
- Donut: Headcount by department.

**Activity feed**
- Recent timesheet submissions, approvals, rejections.
- Recent leave decisions.

### Manager dashboard (`/`)
- Same KPI strip but scoped to direct reports.
- Pending approvals queue (timesheets + leave) at the top.
- Hours-per-engineer chart for the team.

### Engineer dashboard (`/`)
- This week's timesheet card (status + total) with deep link to the grid.
- Today's attendance status with check-in / check-out button.
- Leave balance cards.
- "My projects" list.

---

## Reports section (`/reports`)

A single page with tabs, each tab maps to one Excel-style export:

| Tab | Source | Export |
| --- | ------ | ------ |
| Monthly time summary | Phase 2 `monthlySummary` | Excel matching `25-08 Time Sheets Summary.xlsx` |
| Per-employee yearly | Phase 2 + Phase 1 | Excel + PDF |
| Per-project rollup | Phase 2 + Phase 6 | Excel |
| Per-client rollup   | Phase 2 + Phase 6 | Excel + Recharts bar chart |
| Attendance summary  | Phase 3 | Excel |
| Leave register      | Phase 4 | Excel |
| Payroll register    | Phase 5 | Excel + Bank-transfer file |

Filters across all tabs: month, year, department, manager, employee, project, client.

---

## Tasks

### Task 07-01 — Backend reporting endpoints
- `ReportController` exposing read-only endpoints for each tab. Most reuse services from earlier phases — this controller is mostly orchestration.
- All endpoints support `?format=json|excel|pdf` and stream the file when `format != json`.

### Task 07-02 — Dashboard endpoints
- `DashboardController` with `admin()`, `manager()`, `engineer()` returning the structured payload each dashboard needs in **one** request (not 8 separate calls).
- Caching: 60-second cache key per role + user_id.

### Task 07-03 — Frontend dashboards
- `src/pages/dashboard/AdminDashboard.tsx`
- `src/pages/dashboard/ManagerDashboard.tsx`
- `src/pages/dashboard/EngineerDashboard.tsx`
- Charts in Recharts. Skeleton loaders for each card. Empty states when there's no data.

### Task 07-04 — Frontend reports page
- `src/pages/reports/Reports.tsx` with the tabs above.
- Each tab has its own filter row + table + export buttons.
- Print stylesheet for the active tab.

---

## Phase 7 exit checklist
- [ ] Each role lands on a dashboard tailored to them with no extra clicks.
- [ ] All seven report tabs render real data and export cleanly.
- [ ] The Excel exports open in Excel without errors and match the original spreadsheets the office is replacing.
