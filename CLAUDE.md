# CLAUDE.md — Rigid ERP

This file is the **first thing you should read** when starting any task in this repo. It tells you what we're building, the conventions to follow, and where to look next.

---

## What this project is

**Rigid ERP** is the in-house ERP for **Rigid Engineering Consultants** — a structural / steel design consultancy that currently runs on Excel (weekly timesheets, monthly payroll, ad-hoc project tracking). We are replacing those spreadsheets with a single web system covering:

1. Employee management
2. Time tracking (the most-used module)
3. Attendance
4. Leave management
5. Payroll
6. Project management (light)
7. Reports & dashboards

> The full plan, broken into dependency-ordered phases and tasks, lives in [`specs/`](specs/README.md). Background research, the customer's existing Excel files, and the original Arabic SRS live in [`project-specs/`](project-specs/).

---

## Tech stack

| Layer        | Choice                                          |
| ------------ | ----------------------------------------------- |
| Backend API  | **Laravel 12** (PHP 8.2+) — code lives in `backend/` |
| Auth         | **JWT** via `tymon/jwt-auth` (already wired)    |
| Database     | **MySQL 8.0+**                                  |
| Frontend     | **React 18 + TypeScript + Vite** — code lives in `src/` |
| UI kit       | **Tailwind CSS + shadcn/ui**                    |
| Data fetch   | **TanStack Query**                              |
| Forms        | **react-hook-form + zod**                       |
| Tables       | **TanStack Table**                              |
| Charts       | **Recharts**                                    |
| i18n         | **react-i18next** (AR + EN, RTL aware)          |
| Excel export | **maatwebsite/laravel-excel**                   |
| PDF export   | **barryvdh/laravel-dompdf**                     |

The repo is a **monorepo**: backend and frontend are independent deployables but share the API contract. The frontend talks to the backend over HTTP only — never direct DB access.

---

## Folder layout

```
bis.rigderp/
├── backend/                         # Laravel 12 API
│   ├── app/
│   │   ├── Enums/                   # PHP enums (TimesheetStatus, EmployeeStatus, ...)
│   │   ├── Events/                  # TimesheetSubmitted, PayrollApproved, ...
│   │   ├── Exceptions/
│   │   ├── Http/
│   │   │   ├── Controllers/Api/V1/  # Versioned controllers — every controller goes here
│   │   │   ├── Requests/<Module>/   # FormRequests grouped by module
│   │   │   └── Resources/           # API Resources for response shaping
│   │   ├── Models/                  # Eloquent models
│   │   ├── Policies/                # Authorization policies (one per model)
│   │   ├── Services/                # All business logic lives here
│   │   └── Traits/                  # ApiResponse trait, etc.
│   ├── database/migrations/
│   ├── database/seeders/
│   ├── routes/api.php               # All API routes, grouped by module
│   └── tests/Feature/               # One test class per controller
│
├── src/                             # React frontend
│   ├── components/
│   │   ├── ui/                      # shadcn primitives — do not edit
│   │   ├── layout/                  # AppLayout, Sidebar, Header
│   │   ├── employees/, timesheets/  # Module-scoped components
│   │   └── common/                  # Shared widgets (DataTable, EmptyState, ...)
│   ├── pages/
│   │   ├── admin/, manager/         # Role-scoped landing routes
│   │   └── <module>/                # One folder per ERP module
│   ├── services/                    # API gateways (one file per module)
│   ├── hooks/                       # TanStack Query hooks (one file per module)
│   ├── store/                       # Zustand stores (auth, ui)
│   ├── types/                       # TypeScript interfaces (one file per module)
│   ├── i18n/                        # ar.json, en.json
│   └── utils/                       # formatters, validators, constants
│
├── specs/                           # Engineering plan — phase + task breakdown
├── project-specs/                   # Background research, Excel samples, original Arabic SRS
└── CLAUDE.md                        # ← you are here
```

> Legacy files at the repo root (`ARCHITECTURE.md`, `BUILD_FIXES.md`, etc.) are from the previous project that lived in this directory. **Leave them alone** unless a task explicitly says otherwise — they will be cleaned up in a separate pass.

---

## Roles

The system has **exactly three** roles. The legacy six-role list in the original Arabic SRS is collapsed to these for v1.

| Role      | Purpose | Sees |
| --------- | ------- | ---- |
| `admin`   | Owner / HR. Full access to every module and every record. | Everything. |
| `manager` | Project lead. Sees own data + engineers on projects they lead. | Own data + led-project reach (see below). |
| `user`    | Engineer. Logs own time, requests own leave, sees own profile + assigned projects. | Own data only. |

**`hasRole()` is literal.** `User::hasRole('admin')` returns `false` for a
manager — there is no admin-equivalence grant. Route groups that should admit
managers say so explicitly (`role:admin,manager`); everything under a plain
`role:admin` group, every admin-only policy branch, and every admin-only
query-scoping branch is off-limits to managers.

**A manager's reach follows led projects, not the org chart.**
`ManagerScopeService::scopedEmployeeIds()` is the single definition: it returns
the manager's own employee id plus every engineer in the `project_employee`
pivot for projects where that manager is the PM (the `project_manager` pivot).
HR direct reports (`employees.manager_id`) are deliberately **not** part of the
reach — authority follows project leadership, not who reports to whom on the
org chart. Every module that scopes a manager (timesheets, tasks, leave review,
reporting) must resolve reach through this service, not its own query.

Within that reach, managers keep:
- Timesheets: their own, plus engineers on projects they lead; they review and
  approve within reach, and can never approve their own sheet.
- Monthly Summary, hours only — the Payroll preview tab stays admin-only.
- Projects and Tasks they lead; employees in reach can be viewed, updated, and
  toggled (status).
- Leave: reviewer decisions and the pending-review inbox, scoped to reach,
  never self-review.
- Time Tracking Reporting and the "projects exceed estimated hours" dashboard
  card.

Managers do **not** get: anything behind a `role:admin` route group (the whole
`/admin` prefix, payroll, admin project/task-status management, admin leave
balances, leave report export, invoice branding, feature flags, admin user
management), invoicing reports (admin + accountant only), employee salary
fields, or employee create / delete / createAccount.

Two things to keep in mind when writing new code:

- Guards that key off **ownership or record state** are not role checks and must
  keep applying to every role: no self-approval of timesheets or leave, only
  editable timesheets can change, only drafts can be deleted, a paid payroll
  period is frozen. Put such rules outside the role branch so they still bind.
- `User::hasExactRole()` is now identical to `hasRole()` — there's no remaining
  admin-equivalence for it to strip away. It's kept as a separate method purely
  to document intent at call sites where behaviour should key off the *literal*
  stored role rather than a privilege level (e.g. managers still auto-become the
  PM on projects they create, so `manager_ids` is required only for literal
  admins) — use it there instead of `hasRole()` so the intent stays legible.
- **Pay is never shown in Time Tracking.** No EGP figure reaches a manager or an
  engineer anywhere in the timesheet module — not the grid header, not the
  Monthly Summary's Payroll preview tab. `TimesheetPolicy::viewSalary` /
  `viewAnySalary` are `hasExactRole('admin')`, and the matching TanStack Query
  hooks stay disabled for everyone else. Money belongs to Payroll.

Note for backend work: the API lets a manager `update` / `toggleStatus` an
in-reach employee, but the frontend has no route to reach that action yet (no
`/manager/employees/:id/edit`). Don't write end-user docs implying a manager
can do this from the UI until that route ships.

---

## Module feature flags

Every module from Phase 1 onward is gated by a **feature flag** that an admin can toggle from `/admin/settings/modules`. When a flag is off the module's sidebar entry, routes, scheduled jobs, and API endpoints all disappear; existing data is preserved.

- **Backend:** wrap the module's route group in `feature:<key>` middleware. The middleware (defined in `app/Http/Middleware/EnsureFeatureEnabled.php`) returns `503 FEATURE_DISABLED` if the flag is off. Cached for 60 s via `FeatureFlagService`.
- **Frontend:** wrap the module's routes in `<FeatureRoute flag="<key>">` and the sidebar items in `<Feature flag="<key>">`. Use `useFeature(key)` for inline checks. The flag list is fetched once at app boot.
- **Cross-module behaviour:** if Phase A reads data owned by Phase B, A should still work for *previously-stored* B data when B is disabled. See the per-phase "Feature gate" sections in `specs/phases/*.md` for the exact rules.
- **Core flags** (`is_core = true`) cannot be disabled — currently only `employees`.

The full infrastructure ships in **Phase 0 Task 00-04**. Every subsequent phase doc starts with a "Feature gate" section that lists the module's flag key.

---

## Documentation (`/docs`)

The app ships an in-app, **bilingual (Arabic default / English), role-aware, theme-aware (light + dark)** end-user documentation area at `/docs`, built from Markdown. It documents every module for every role. It reuses the app's `ThemeContext` and is styled with semantic Tailwind tokens (no hard-coded colors) so it follows light/dark automatically.

- **Content lives in `src/docs/content/`** — one Markdown file per page, grouped `general/`, `features/`, `roles/`. Each file carries YAML front-matter (`slug, group, order, icon, title_ar, title_en, feature_flag?, roles[]`) and **both languages in one file**, split by `<!-- LANG:AR -->` and `<!-- LANG:EN -->`. Screenshots live in `public/docs-assets/screenshots/`.
- **Nav, per-role scoping, and search are generated from front-matter** — there is no page registry to maintain. Adding a page = adding one `.md` file (+ screenshots), nothing else.
- The four roles are **admin, manager, accountant, user (engineer)** — note this supersedes the older "three roles" line above; the docs cover all four.

### Docs are part of Definition of done

When you add or change a feature, the task is **not done** until:

- The matching `src/docs/content/features/<feature>.md` page is added/updated in **both** AR and EN blocks, covering any new screens.
- New screenshots are added under `public/docs-assets/screenshots/<role>/…` (and listed in the screenshot manifest).
- The page's `roles[]` and `feature_flag` front-matter are correct, so it shows for the right roles and hides when the module flag is off.
- A brand-new module also gets linked from the relevant `roles/*.md` guide(s). Keep Arabic primary and mirror it in English.

> The full authoring rules, front-matter schema, and the original content + screenshot kit live in `docs-kit/` (see `docs-kit/README.md` and `docs-kit/BUILD_DOCS_PROMPT.md`).

---

## API conventions

- **Versioning:** every endpoint lives under `/api/v1/`. Never add an unversioned route.
- **Auth:** all endpoints except `auth.*` and `health` require the `auth:api` middleware (JWT).
- **Authorization:** enforce with `role:admin`, `role:admin,manager`, or `Policy` calls inside the controller. **Never** check `$user->role === 'admin'` inline in a controller.
- **Validation:** every write endpoint takes a dedicated `FormRequest` under `app/Http/Requests/<Module>/`. No inline `$request->validate()`.
- **Response envelope:** every JSON response uses this shape, via the `ApiResponse` trait on the base controller:
  ```json
  {
    "success": true,
    "data": { ... },
    "error": null,
    "meta": { "page": 1, "per_page": 25, "total": 100 }
  }
  ```
  Errors:
  ```json
  {
    "success": false,
    "data": null,
    "error": { "code": "VALIDATION_FAILED", "message": "...", "details": { "field": ["..."] } }
  }
  ```
- **Idempotency:** write endpoints accept an `Idempotency-Key` header. Service methods that mutate must be safe to retry.
- **Pagination:** default `per_page=25`, max `100`. Always return `meta.page / per_page / total`.
- **Money:** stored and exchanged as **integer piasters** — never float, never decimal columns. The frontend formats EGP for display.

---

## Coding standards

### Laravel
- Controllers are **thin** — they receive a `FormRequest`, call a `Service`, return a `Resource`. No business logic in controllers.
- One **Service** class per module, lives under `app/Services/`. Services own DB transactions and dispatch events.
- One **Policy** per model, registered in `AuthServiceProvider`. Use `$this->authorize()` in controllers.
- One **Resource** per model. Never return naked Eloquent / `toArray()` from a controller.
- Enums under `app/Enums/` — typed PHP enums backed by strings, used in casts and validation rules.
- Migrations: one table per file, descriptive names, indexes for every FK and every column we'll filter on.
- **List endpoints must paginate.** Every `index` action that returns more than a handful of rows MUST return `$this->paginated($query->paginate($perPage))` via the `ApiResponse` trait — never `->get()->toArray()` or a bare Resource collection for listings. `$perPage` comes from the `per_page` query param with a default of 25 and a hard cap of 100. The `paginated()` helper emits the `{ data, meta: { page, per_page, total, last_page } }` envelope the frontend expects. Exceptions are the same as the frontend rule: aggregation reports and short fixed-config lists.
- Tests: every controller has a `Tests/Feature/<Module>/<Controller>Test.php` covering happy path + auth denial + validation failure for every endpoint.

### React + TypeScript
- **No `any`.** Generate types from the API contract or hand-write them in `src/types/`.
- Functional components only. Hooks for state. **Zustand** only for cross-page client state (auth, UI prefs); use TanStack Query for everything server-side.
- One **gateway file** per module under `src/services/` — wraps the axios client with typed methods. Components never call axios directly.
- One **hooks file** per module under `src/hooks/` — wraps TanStack Query with mutation invalidation logic.
- Forms: `react-hook-form` + `zod` resolver. Schemas live next to the form file (`employeeFormSchema.ts`).
- Tables: TanStack Table with shadcn `Table` primitives.
- **Pagination is mandatory for every data list.** Any page that renders server-side data as rows or cards MUST paginate via the shared [`DataTablePagination`](src/components/common/DataTablePagination.tsx) component. Rules:
  - Never render an unbounded list. Never hard-code `per_page` without exposing a page-size selector.
  - The frontend gateway MUST call `laravelGetPaginated<T>()` (not `laravelGet`) so the top-level `{ data, meta }` envelope survives — `laravelGet` drops `meta`.
  - Show the "Showing X of Y" count as soon as there is any data — do NOT gate it on `totalPages > 1`.
  - Changing any filter must reset `page` to `1` (the component handles this for per-page changes; filter resets are the page's responsibility).
  - Loading/refetch states must set `disabled` on the component so users can't queue stale page clicks.
  - Only allowed exceptions: **aggregation reports** (monthly summary totals, dashboard KPIs) and **short fixed-config lists** whose row count is bounded by code (e.g. the ~7 feature-flag rows at `/admin/settings/modules`). Both exceptions must carry a code comment explaining *why* pagination is skipped.
- Every page has explicit **loading**, **empty**, and **error** states. No infinite spinners.
- Every mutation shows a toast (success or error).
- Mobile breakpoints are **mandatory**, not optional. Test at 375 px.
- i18n: every user-facing string goes through `t('namespace.key')`. Never hard-code Arabic or English in JSX.

### UX bar
- Visual design follows `BRAND_IDENTITY.md` and the Tailwind theme tokens — primary blue `#1e3a5f`, accent `#2563eb`.
- Action buttons have a clear primary / secondary hierarchy. One primary per screen.
- Destructive actions go through shadcn `AlertDialog` confirmation.
- Keyboard navigation works on every grid (Tab, Enter, Shift+Enter).
- The **time-tracking grid** must feel as fast as Excel — that's the bar.

---

## Definition of done

A task is done when:
- ✅ Migration runs forward and backward cleanly.
- ✅ Any list endpoint paginates via `ApiResponse::paginated()`; any list UI uses `DataTablePagination` (see Coding standards → pagination rules).
- ✅ FormRequest covers every input.
- ✅ Policy enforces the role matrix in `specs/README.md`.
- ✅ Resource shapes the JSON response.
- ✅ Service owns the logic, controller stays under ~50 lines.
- ✅ Feature test covers happy path + role denial + validation failure.
- ✅ Frontend page has loading + empty + error states.
- ✅ Mobile breakpoint works.
- ✅ AR + EN labels exist and RTL flips correctly.
- ✅ No console errors, no PHPStan errors above the baseline.

---

## Useful commands

### Backend
```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret
php artisan migrate:fresh --seed
php artisan serve                  # http://localhost:8000
composer test                      # phpunit
composer lint:fix                  # pint
composer analyze                   # phpstan
```

### Frontend
```bash
bun install                        # or: npm install
bun run dev                        # http://localhost:5173
bun run build
bun run lint
```

### Combined dev (from `backend/`)
```bash
composer dev
```

---

## When you start a new task

1. Open [`specs/README.md`](specs/README.md) and find the lowest unstarted task.
2. Read the parent phase doc end-to-end before writing any code.
3. Cross-check role requirements against the role table above.
4. Build backend → test → frontend → test → cross-browser smoke check.
5. Update the phase doc's status when the task ships.

If a request from the user contradicts something in this file or in `specs/`, **ask before improvising**. The plan is more important than any single ticket.
