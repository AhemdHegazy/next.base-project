# Rigid ERP — Specs

This folder is the **single source of truth** for what we are building, in what order, and to what quality bar. Every feature in the system traces back to a phase + task ID defined here.

> 📚 Background research, the original proposal, and the customer's existing Excel files live in [`../project-specs/`](../project-specs/). This `specs/` folder is the engineering plan derived from them.

---

## Project at a glance

**Rigid ERP** is the in-house ERP for **Rigid Engineering Consultants** — a structural / steel design consultancy currently managing everything (timesheets, payroll, projects, attendance) in Excel. The goal is to replace those spreadsheets with a single web system that:

- tracks engineering projects, clients, and the engineers assigned to them,
- captures weekly timesheets that match the existing Excel format exactly,
- calculates payroll (basic + overtime) from approved timesheets,
- manages attendance, leave requests, and approvals,
- exposes dashboards and exports the office actually uses (Excel + PDF).

### Tech stack

| Layer        | Choice |
| ------------ | ------ |
| Backend API  | Laravel 12 (PHP 8.2+) |
| Auth         | JWT (`tymon/jwt-auth`) — already wired up |
| Database     | MySQL 8.0+ |
| Frontend     | React 18 + TypeScript + Vite |
| UI kit       | Tailwind CSS + shadcn/ui (already installed) |
| Data fetch   | TanStack Query |
| Forms        | react-hook-form + zod |
| Tables       | TanStack Table |
| Charts       | Recharts |
| Excel export | maatwebsite/laravel-excel |
| PDF export   | barryvdh/laravel-dompdf |

### Roles

The system has **exactly three roles** (the legacy six-role list in the original SRS is collapsed to these):

| Role      | Who          | Scope |
| --------- | ------------ | ----- |
| `admin`   | Owner / HR   | Full access to every module, every record |
| `manager` | Project lead | **Admin-equivalent** — same backend access as `admin` on every module and record |
| `user`    | Engineer     | Logs own time, requests own leave, sees only own data + assigned projects |

> **Managers are admin-equivalent.** `User::hasRole('admin')` returns true for a
> manager, so every policy, `role:admin` route group, and query-scoping branch
> admits them. Managers were originally scoped to "direct reports + managed
> projects"; that narrowing is gone. What is *not* bypassed: rules that key off
> ownership or record state rather than role — nobody approves their own
> timesheet or leave request, only editable timesheets can change, only drafts
> can be deleted, and a paid payroll period stays frozen. Those bind managers
> exactly as they bind admins. Use `User::hasExactRole('admin')` where the
> literal stored role matters instead of the privilege level.

The existing `users.role` enum currently has only `admin` and `user`. **Phase 0 — Task 00-01** adds `manager` and ships the migration + seeder + middleware updates.

---

## Module feature flags

Every module from Phase 1 onward is **gated by a backend feature flag** that an admin can flip on or off from a settings page — no developer involvement, no redeploy. When a flag is off:

- Its sidebar entry disappears.
- Its routes 404 (frontend) and return 503 `FEATURE_DISABLED` (backend).
- Its scheduled jobs (e.g. nightly attendance "mark absent") stop running.
- Existing data is **preserved** — disabling only hides the UI and blocks new writes.

Flipping the flag back on restores everything within one navigation, no refresh required.

The infrastructure (table, model, service, middleware, endpoints, frontend hooks, admin settings page) is built **once** in Phase 0 — Task 00-04. Every subsequent module spec then has a "Feature gate" section near the top that lists its flag key and any cross-module behaviour (e.g. payroll keeps working on previously-approved timesheets even when `time_tracking` is off).

| Phase | Flag key        | Core? |
| ----- | --------------- | :---: |
| 1     | `employees`     | ✅ |
| 2     | `time_tracking` | — |
| 3     | `attendance`    | — |
| 4     | `leave`         | — |
| 5     | `payroll`       | — |
| 6     | `projects`      | — |
| 7     | `reports`       | — |

`is_core` flags cannot be disabled (the admin settings UI shows them as a disabled switch with a tooltip explaining why). Currently only `employees` is core because every other module references the `employees` table.

---

## Phase order

Phases are sequenced by **dependency**, not by user excitement. Each phase delivers a vertically-sliced module: migrations → model → service → controller → routes → frontend pages → tests.

| #   | Phase                                       | Depends on | File |
| --- | ------------------------------------------- | ---------- | ---- |
| 0   | Foundation (roles, layout, shared infra)    | —          | [phases/00-foundation.md](phases/00-foundation.md) |
| 1   | Employee Management                         | 0          | [phases/01-employee-management.md](phases/01-employee-management.md) |
| 2   | Time Tracking (timesheets + entries)        | 1          | [phases/02-time-tracking.md](phases/02-time-tracking.md) |
| 3   | Attendance (check-in/out, WFO/WFH)          | 1          | [phases/03-attendance.md](phases/03-attendance.md) |
| 4   | Leave Management                            | 1          | [phases/04-leave-management.md](phases/04-leave-management.md) |
| 5   | Payroll (salary + overtime + slips)         | 1, 2       | [phases/05-payroll.md](phases/05-payroll.md) |
| 6   | Project Management (light)                  | 1          | [phases/06-project-management.md](phases/06-project-management.md) |
| 7   | Reports & Dashboard                         | 1–6        | [phases/07-reports-dashboard.md](phases/07-reports-dashboard.md) |

> **The user has chosen to build in the order 1 → 2 → 3 → 4 → 5 → 6 → 7.** Time Tracking (Phase 2) is the highest-priority module after Employee Management because it is the spreadsheet that hurts the most today.

Project Management gets a "light" treatment in Phase 6 — full project tracking, Gantt charts, and Kanban are deferred to a future iteration. We only need enough project structure for timesheets and payroll to attribute hours correctly.

---

## Quality bar

Every task is **done** only when all of the following are true:

### Backend
- [ ] Migration runs cleanly forward and backward (`migrate:fresh`).
- [ ] FormRequest covers every input — no controller-level validation.
- [ ] Policy / Gate enforces role-based access — no controller-level role checks.
- [ ] API Resource shapes the response — no naked Eloquent in JSON.
- [ ] Service class owns business logic — controllers stay thin.
- [ ] Money is stored as integer piasters, never float.
- [ ] At least one feature test per endpoint (happy path + auth/role denial).
- [ ] Response envelope matches `{ success, data, error, meta }` (see `CLAUDE.md`).

### Frontend
- [ ] Page is type-safe — no `any`, generated types from API contract.
- [ ] Data fetch goes through TanStack Query with proper invalidation.
- [ ] Forms use react-hook-form + zod, error messages are surfaced inline.
- [ ] Loading + empty + error states are designed, not afterthoughts.
- [ ] Mobile breakpoint works (sidebar collapses, table → cards).
- [ ] Arabic / English labels supported via i18n keys (RTL flips correctly).
- [ ] No console errors, no React strict-mode warnings.

### UX
- [ ] Visual design matches `BRAND_IDENTITY.md` and Tailwind theme tokens.
- [ ] Action buttons have clear primary / secondary hierarchy.
- [ ] Destructive actions require confirmation.
- [ ] Toast feedback on every mutation.
- [ ] Keyboard navigation works on every grid + form.

---

## How to use this folder

1. Pick the lowest-numbered phase that is not yet `done`.
2. Open the phase doc and read every task in order.
3. For each task, write code that satisfies **every** checkbox in the quality bar.
4. When the phase is complete, mark it `done` in the phase doc header and move to the next.

Do not pick tasks out of order without updating the dependency graph in this README first.
