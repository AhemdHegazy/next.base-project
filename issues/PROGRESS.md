# Issue batch progress — work/issue-batch-2026-06-24

Source of truth for what's done. Update this file immediately after each issue
is committed — this is what survives a `/compact` and is re-read on resume.

Status values: `pending` → `in_progress` → `done` → `blocked`

| ID | Title | Type | Status | Commit | Notes |
| --- | --- | --- | --- | --- | --- |
| BUG-001 | Can't drag/drop tasks between board columns | Bug | pending | | |
| FEAT-001 | Employee ID front/back upload + preview | Feature | pending | | |
| FEAT-002 | Employee profile "Tasks" tab | Feature | pending | | |
| FEAT-003 | Employee profile "Salary" tab (mini payroll) | Feature | pending | | |
| FEAT-004 | Show assignee name(s) + PM on all task views | Feature | pending | | |
| FEAT-005 | Single "Due Date" field (remove admin/engineer split) | Feature | pending | | |
| FEAT-006 | "By Employee" task view with filters | Feature | pending | | |
| BUG-002 | Manager employees view exposes data/actions beyond scope | Bug | pending | | |
| FEAT-007 | Manager timesheets defaults + Reporting nav cleanup | Feature | pending | | |
| FEAT-008 | Remove "Assigned to me" task filter shortcut | Feature | pending | | |

<!-- Note: Task09's "by employee" view, employee/PM names, and drag-fix asks
     for /manager/tasks are already covered by FEAT-006, FEAT-004, and
     BUG-001 respectively — those issues explicitly include the manager
     route, so no duplicate files were created for them. -->

<!--
Add one row per file in issues/bugs/ and issues/features/ as they're created.
When an issue is finished: set Status=done, fill in the commit hash, and check
all its acceptance-criteria boxes in the issue file itself.
-->
