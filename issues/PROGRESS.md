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
| FEAT-008 | Remove "Assigned to me" task filter shortcut | Feature | done | _pending_ | removed manager toggle + assignedToMe/toggle handler/myEmployeeId/isManager/UserCheck; updated doc comment |
| BUG-003 | Accountant dashboard card grid + scrollbar styling | Bug | done | 44ee4a6 | Dashboard grid xl:cols-6→4; themed scrollbar-thin on ui/table wrapper (flagged: ui/ edit) |
| FEAT-009 | Accountant projects list + finance-only detail view | Feature | done | c8a98a9 | FE: AccountantProjectsList + finance-only detail (ProjectMetricsCard hideHours); deleted dead ProjectDetail; BE test added (+seeded flags) |
| FEAT-010 | Accountant-scoped Payroll view | Feature | done | 6292130 | BE: AccountantScopeService + scoped payroll reads, per-row slip 403, route split, +8 tests; FE: usePayrollArea reuse, read-only gates, /accountant/payroll routes+nav |
| BUG-004 | Invoicing Reporting KPI grid layout (7-in-a-row) | Bug | done | bb9c906 | InvoicingReport KPI grid xl:cols-7→4 |
| FEAT-011 | Accountant access to Invoicing Reporting (scoped) | Feature | done | 0bc4138 | BE: invoicing route admin,accountant + project/client scoping + fixed empty-set WIP leak; FE: route guard + accountant nav; +2 tests |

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

<!--
Add one row per file in issues/bugs/ and issues/features/ as they're created.
When an issue is finished: set Status=done, fill in the commit hash, and check
all its acceptance-criteria boxes in the issue file itself.
-->
