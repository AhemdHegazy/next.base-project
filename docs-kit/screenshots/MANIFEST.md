# Screenshot Manifest — دليل التقاط الصور

Each PNG in this folder is currently a **labeled placeholder**. Replace it with a real
screenshot of the matching screen, keeping the **same file name and path** — the docs
pages reference these paths, so nothing else needs to change.

> ملاحظة: كل صورة هنا حاليًا **صورة توضيحية (placeholder)**. استبدلها بلقطة شاشة حقيقية
> لنفس الصفحة مع الحفاظ على **نفس اسم الملف والمسار**، والدوكيومنتيشن هيشتغل تلقائيًا.

## How to capture / طريقة الالتقاط

1. Run the app locally (`bun run dev` + backend on `:8000`) → open `http://localhost:8080`.
2. Log in with the matching role below.
3. Go to the URL, wait for data to load, and capture the **content area** at ~1280×800 (light or dark theme is fine — the app defaults to dark).
4. Save over the placeholder using the exact path in the first column.

### Test logins / حسابات الدخول

| Role | Entry point | Email | Password |
|------|-------------|-------|----------|
| Admin | `/admin/login` | `admin@regd.local` | `password` |
| Manager | `/auth` | `manager@regd.local` | `password` |
| Accountant | `/auth` | `accountant@regd.local` | `password` |
| Engineer | `/auth` | `engineer@regd.local` | `password` |

---

## Shots / اللقطات

| File | Role | URL | What to show | Caption (AR) | Caption (EN) |
|------|------|-----|--------------|--------------|--------------|
| `shared/admin-login.png` | — | `/admin/login` | Admin login card | شاشة دخول الأدمن | Admin sign-in |
| `shared/staff-login.png` | — | `/auth` | "Welcome back" staff login | شاشة دخول الموظفين (مدير/محاسب/مهندس) | Staff sign-in (manager/accountant/engineer) |
| `admin/dashboard.png` | Admin | `/admin` | KPI cards + signups & projects charts | لوحة تحكم الأدمن | Admin dashboard |
| `admin/employees-list.png` | Admin | `/admin/employees` | Employees table + filters + Export/Add | قائمة الموظفين | Employees list |
| `admin/projects-list.png` | Admin | `/admin/projects` | Projects table with status/over-hours badges | قائمة المشاريع | Projects list |
| `admin/clients-list.png` | Admin | `/admin/clients` | Clients table + pagination | قائمة العملاء | Clients list |
| `admin/timesheets-review.png` | Admin | `/admin/timesheets` | Submitted/Approved/Rejected KPIs + filters + rows | مراجعة التايم شيت | Timesheet review queue |
| `admin/monthly-summary.png` | Admin | `/admin/timesheets/summary` | Year/Month + Excel/PDF/Print | الملخص الشهري | Monthly summary |
| `admin/tasks-board.png` | Admin | `/admin/tasks` | Kanban columns + New Task + view toggles | لوحة المهام (كانبان) | Tasks board (Kanban) |
| `admin/tasks-raci-chain.png` | Admin | `/admin/tasks` → task → **RACI** tab | The RACI chain stepper: R → A → C → I, skipped roles struck through, active stage highlighted, ✓ per holder | مخطط سلسلة RACI | RACI chain stepper |
| `engineer/notification-bell.png` | Engineer | `/tasks` → click the bell | Open notification dropdown with unread items and the mute toggle | جرس الإشعارات | Notification bell |
| `admin/payroll-periods.png` | Admin | `/admin/payroll` | Periods table + Generate Payroll | فترات الرواتب | Payroll periods |
| `admin/payroll-period-detail.png` | Admin | `/admin/payroll/:id` | Employees/Projects/Clients/Charts tabs + slips | تفاصيل فترة الراتب | Payroll period detail |
| `admin/salary-slip.png` | Admin | `/admin/payroll/:id/slips/:slipId` | Rate/OT/Total cards + project breakdown | قسيمة الراتب | Salary slip |
| `admin/report-time-tracking.png` | Admin | `/admin/reports/time-tracking` | Hours KPIs + hours-by-client/project charts | تقرير تتبع الوقت | Time-tracking report |
| `admin/report-invoicing.png` | Admin | `/admin/reports/invoicing` | Projects value / collected / remaining + alerts | تقرير الفوترة | Invoicing report |
| `admin/settings-modules.png` | Admin | `/admin/settings/modules` | Module on/off switches | مفاتيح تشغيل الموديولات | Module feature flags |
| `admin/settings-work-rules.png` | Admin | `/admin/settings/work-rules` | Hours/day, days/month, OT multiplier | قواعد العمل | Work rules |
| `manager/profile.png` | Manager | `/manager` | Manager profile + sidebar | ملف المدير الشخصي | Manager profile |
| `manager/dashboard.png` | Manager | `/manager/dashboard` | Projects/Tasks/Pending approvals KPIs | لوحة تحكم المدير | Manager dashboard |
| `manager/timesheets-review.png` | Manager | `/manager/timesheets` | Team review queue | مراجعة تايم شيت الفريق | Team timesheet review |
| `manager/tasks-board.png` | Manager | `/manager/tasks` | Kanban with RACI badges | لوحة مهام المدير | Manager tasks board |
| `manager/projects.png` | Manager | `/manager/projects` | Projects the manager owns | مشاريع المدير | Manager projects |
| `manager/report-time-tracking.png` | Manager | `/manager/reports/time-tracking` | Time report scoped to team | تقرير وقت الفريق | Team time report |
| `accountant/dashboard.png` | Accountant | `/accountant` | Contract value / paid / remaining + invoice charts | لوحة تحكم المحاسب | Accountant dashboard |
| `accountant/payroll.png` | Accountant | `/accountant/payroll` | Read view of salary periods | الرواتب (عرض) | Payroll (view) |
| `accountant/projects.png` | Accountant | `/accountant/projects` | Projects linked to invoicing | مشاريع المحاسب | Accountant projects |
| `accountant/invoicing-reporting.png` | Accountant | `/accountant` → Invoicing Reporting | Invoicing KPIs from the accountant shell | تقرير الفوترة (المحاسب) | Invoicing reporting |
| `engineer/profile.png` | Engineer | `/me` | Profile tabs (info/security/timesheets…) | ملف المهندس الشخصي | Engineer profile |
| `engineer/timesheets-list.png` | Engineer | `/timesheets` | Week cards, Draft/Submitted/Approved tabs | تايم شيت المهندس | My timesheets |
| `engineer/timesheet-grid.png` | Engineer | `/timesheets/:id/edit` | The weekly grid (Sun–Sat, add rows) | شبكة إدخال الساعات | Weekly timesheet grid |
| `engineer/tasks-board.png` | Engineer | `/tasks` | Kanban of tasks assigned to the engineer | مهام المهندس | My tasks |

## Detail & tab screens / شاشات التفاصيل والتبويبات

Detail pages have **inner tabs** — capture each tab separately (switch the tab, then screenshot the content area). All captured while signed in as **admin**.

### Project detail — `/admin/projects/:id` (open any project, e.g. DEMO-NR1)

| File | Tab | What to show |
|------|-----|--------------|
| `admin/project-overview.png` | Overview | Client/service/sector/contract/status + Team + finance summary cards |
| `admin/project-files.png` | Files | Upload file + Project Files list |
| `admin/project-payments.png` | Payments | Payment progress, Next payment, Payment History, Add Payment |
| `admin/project-hours.png` | Hours | Estimated vs logged hours, filter by date, Hours by Engineer |
| `admin/project-tasks.png` | Tasks | Tasks scoped to this project + New Task |
| `admin/project-invoices.png` | Invoices | Invoices list, filters, New Invoice |

### Employee detail — `/admin/employees/:id` (open any employee, e.g. Omar Khaled)

| File | Tab | What to show |
|------|-----|--------------|
| `admin/employee-information.png` | Information | Employment + Contact (dept, position, salary, national ID, reports-to) |
| `admin/employee-projects.png` | Projects | Assigned projects table |
| `admin/employee-tasks.png` | Tasks | Tasks assigned to the employee |
| `admin/employee-timesheets.png` | Timesheets | Weekly timesheets list (click a row → grid) |
| `admin/employee-salary.png` | Salary | Read-only salary preview (month / custom range) |

> Note: the **Leave** and **Documents** tabs are disabled (greyed) until those modules ship — no screenshot needed yet.

### Tasks board views — `/admin/tasks`

| File | View | What to show |
|------|------|--------------|
| `admin/tasks-board.png` | Kanban | Columns To Do / In Progress / Submitted / Completed (default) |
| `admin/tasks-list.png` | List | Table: Title/Project/Client/Status/Due/Assignees/PM |
| `admin/tasks-people.png` | By person | One column per assignee with their task cards |

### Task detail drawer — `/admin/tasks` → click a task

| File | Tab | What to show |
|------|-----|--------------|
| `admin/task-detail-details.png` | Details | Description + status dropdown, project, reporter |
| `admin/task-detail-raci.png` | RACI | Responsible / Accountable / Consulted / Informed chips |
| `admin/task-detail-hours.png` | Hours | Total logged + per-entry list |
| `admin/task-detail-comments.png` | Comments | Comment thread + “@ mention” composer |
| `admin/task-detail-files.png` | Files | Attachments + Upload file |

### Payroll period tabs — `/admin/payroll/:id`

| File | Tab | What to show |
|------|-----|--------------|
| `admin/payroll-period-detail.png` | Employees | Salary Slips table + filters (default tab) |
| `admin/payroll-projects.png` | Projects | Cost by Project table + Download Excel |
| `admin/payroll-clients.png` | Clients | Cost by Client table |
| `admin/payroll-charts.png` | Charts | Hours by Employee (bar) + Salary Share (pie) |

## Auto-capture (recommended) / التقاط تلقائي

A ready Playwright script — **`capture.mjs`** (next to this file) — logs in per role, clicks through
every tab, and saves all 51 images. `THEME` chooses the output folder, so run it **once per theme**:

```bash
npm i -D playwright && npx playwright install chromium
# Works in PowerShell, CMD, and bash (theme is a plain argument):
node docs-kit/screenshots/capture.mjs dark    # -> screenshots/dark/
node docs-kit/screenshots/capture.mjs light   # -> screenshots/light/
# custom port: node docs-kit/screenshots/capture.mjs dark http://localhost:5173
# watch it:    node docs-kit/screenshots/capture.mjs dark --headed
```

Each path in the tables above exists under both **`light/`** and **`dark/`** (e.g.
`dark/admin/dashboard.png` and `light/admin/dashboard.png`); the base copy is a fallback. The docs
show the light or dark image based on the active theme — see `../THEME_IMAGES_PROMPT.md`.

It prints a summary; anything under **Failed** (a couple of interactive shots may differ by build)
you can grab by hand from the table above.

> بالعربي: شغّل `capture.mjs` على جهازك اللي واصل للتطبيق، وهو هيعمل login بكل دور، يدوس على كل تبويب،
> ويحفظ الـ 51 صورة في أماكنها. أي صورة تفشل، التقطها يدويًا من الجدول فوق.
