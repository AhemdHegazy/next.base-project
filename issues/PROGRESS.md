# Issue batch progress — work/issue-batch-2026-06-24

Source of truth for what's done. Update this file immediately after each issue
is committed — this is what survives a `/compact` and is re-read on resume.

Status values: `pending` → `in_progress` → `done` → `blocked`

| ID | Title | Type | Status | Commit | Notes |
| --- | --- | --- | --- | --- | --- |
| BUG-001 | Can't drag/drop tasks between board columns | Bug | done | 87105bc | FE: preserve dnd draggableProps.style; BE: TaskPolicy denies Informed-only status change + tests |
| FEAT-001 | Employee ID front/back upload + preview | Feature | done | 8eccb76 | BE: id_front/back_path migration+model+resource, UploadIdImageRequest, id-image upload/delete routes, +5 tests; FE: gateway/hooks, 2 form uploaders, Info-tab previews |
| FEAT-002 | Employee profile "Tasks" tab | Feature | done | dacb3da | FE: EmployeeTasksTab reuses assignee_employee_id filter + TaskDetail; +1 BE filter test |
| FEAT-003 | Employee profile "Salary" tab (mini payroll) | Feature | done | ac4a996 | BE: shared computeEmployeeSalary + admin-only salary-preview endpoint + tests; FE: SalaryTab (month/range). i18n N/A (no infra) |
| FEAT-004 | Show assignee name(s) + PM on all task views | Feature | done | 3d567f8 | FE display-only: assigneeNames helper; TaskCard names + PM; TasksTable names cell + PM column |
| FEAT-005 | Single "Due Date" field (remove admin/engineer split) | Feature | done | 3552100 | 2 migrations (add+backfill, drop legacy); updated model/requests/resource/service/reminders/notifications/seeder + all FE surfaces + tests |
| FEAT-006 | "By Employee" task view with filters | Feature | done | 0a6bd23 | FE-only: TasksByEmployee view + switcher entry; all filters/scoping already in backend |
| BUG-002 | Manager employees view exposes data/actions beyond scope | Bug | done | 52ee188 | BE: EmployeeService/Policy scope managers via ManagerScopeService + tests; FE: admin-gate actions + Salary tab |
| FEAT-007 | Manager timesheets defaults + Reporting nav cleanup | Feature | done | 3e0dd38 | timesheets default all/all; ManagerLayout reporting→single leaf; removed /manager/reports/invoicing route; BE invoicing route admin-only + manager-403 test |
| FEAT-008 | Remove "Assigned to me" task filter shortcut | Feature | done | b7d9d2b | removed manager toggle + assignedToMe/toggle handler/myEmployeeId/isManager/UserCheck; updated doc comment |
| BUG-003 | Accountant dashboard card grid + scrollbar styling | Bug | done | 44ee4a6 | Dashboard grid xl:cols-6→4; themed scrollbar-thin on ui/table wrapper (flagged: ui/ edit) |
| FEAT-009 | Accountant projects list + finance-only detail view | Feature | done | c8a98a9 | FE: AccountantProjectsList + finance-only detail (ProjectMetricsCard hideHours); deleted dead ProjectDetail; BE test added (+seeded flags) |
| FEAT-010 | Accountant-scoped Payroll view | Feature | done | 6292130 | BE: AccountantScopeService + scoped payroll reads, per-row slip 403, route split, +8 tests; FE: usePayrollArea reuse, read-only gates, /accountant/payroll routes+nav |
| BUG-004 | Invoicing Reporting KPI grid layout (7-in-a-row) | Bug | done | bb9c906 | InvoicingReport KPI grid xl:cols-7→4 |
| FEAT-011 | Accountant access to Invoicing Reporting (scoped) | Feature | done | 0bc4138 | BE: invoicing route admin,accountant + project/client scoping + fixed empty-set WIP leak; FE: route guard + accountant nav; +2 tests |
| BUG-005 | Accountant can read a rostered manager's full salary slip | Bug | pending | | `PayrollController::showSlip` gates on any matching line but returns the whole slip; rostering managers (project-roster-managers feature) widens this from engineer-only to manager pay exposure |
| BUG-006 | `docs:sync` would delete the shipped Leave module docs | Bug | pending | | `leave.md` exists only in `src/docs/content`, not `docs-kit/content`; `scripts/sync-docs.mjs` does `rm -rf` + copy-from-kit, so a sync silently deletes it |

<!-- Note: Task09's "by employee" view, employee/PM names, and drag-fix asks
     for /manager/tasks are already covered by FEAT-006, FEAT-004, and
     BUG-001 respectively — those issues explicitly include the manager
     route, so no duplicate files were created for them. -->

<!-- Note: FEAT-011 depends on FEAT-007 having already split the invoicing
     report route to admin-only — process FEAT-007 before FEAT-011. See
     FEAT-011's "Dependency note" section for the exact end state. -->

<!-- Note: CLAUDE.md says the system has "exactly three roles" (admin,
     manager, user) — that statement is stale. A fourth role, `accountant`,
     already exists end-to-end in this codebase (migrations, policies,
     dashboard, project/payroll/reporting scoping). BUG-003/FEAT-009/
     FEAT-010/BUG-004/FEAT-011 all build on that existing role. See
     MASTER_PROMPT.md's note on this. -->

<!-- Note: smaller deferred follow-ups noted during the final review of the
     "assign managers onto a project roster" feature (014d61a..247fa09),
     not fixed there to keep that change's scope tight. None are filed as
     their own BUG/FEAT files — listed here so they aren't lost:
     - `src/pages/admin/leave/LeaveBalancesAdmin.tsx:864-878` fires three
       separate `useEmployeeOptions` calls (user/manager/admin) and merges
       them by hand, with a comment claiming the hook "requires a role" —
       a limitation this feature's `roles[]` support removed. Collapsing to
       a single `useEmployeeOptions(['user','manager','admin'])` call turns
       three requests into one and deletes ~10 lines of merge logic.
     - The docs screenshots under `public/docs-assets/screenshots/admin/`
       still show the old "Assigned engineers" picker label, directly
       under text in `projects.md` that now says "Assigned team" — a
       re-shoot is needed to match.
     - `RosterOption.role` in `src/pages/admin/projects/ProjectForm.tsx` is
       typed `role?: EmployeeRole | null` even though both places that
       construct a `RosterOption` always set it; `role: EmployeeRole | null`
       (drop the `?`) would be more precise. Left as-is per that review's
       explicit scope boundary.
     - A pre-existing eslint warning at `ProjectForm.tsx:416` (a
       `console.error` guard inside the roster-sync failure handler) predates
       this feature and was left untouched per that review's explicit scope
       boundary. (Line number shifts as unrelated comments above it grow —
       it was 404 originally, then 412, now 416; same single warning each
       time, not a new one.)
     - Rosters above 100 members still truncate on save: `/projects/{id}/
       members` (`ProjectController::members()`) clamps `per_page` to 100
       server-side regardless of what the client requests, so
       `ProjectForm.tsx`'s `useProjectMembers(id, { per_page: 200 })` only
       ever gets the first 100 back. A project with more than 100 team
       members would still silently lose members 101+ on the next
       full-replace `PUT /members` save. Raising the endpoint's cap needs
       its own explicit CLAUDE.md exemption (the 100-row hard cap is a
       deliberate list-endpoint rule) — not done as part of this fix.
     - The `manager | delete: ✅` row now documented in `ProjectPolicy`'s
       docblock (managers can delete any project via admin-equivalence)
       rests on code inspection only — there is no test in
       `backend/tests/Feature/Project/` asserting a manager can delete a
       project they don't manage. Worth adding alongside whatever picks up
       BUG-005, so the documented behaviour has a regression guard. -->

<!--
Add one row per file in issues/bugs/ and issues/features/ as they're created.
When an issue is finished: set Status=done, fill in the commit hash, and check
all its acceptance-criteria boxes in the issue file itself.
-->
