---
slug: tasks
group: features
order: 3
icon: list-checks
title_ar: "إدارة المهام (Tasks / RACI)"
title_en: "Task Management (RACI)"
feature_flag: tasks
roles: [admin, manager, user]
---

<!-- LANG:AR -->

# إدارة المهام (RACI)

لوحة **كانبان** لتنظيم المهام على المشاريع، مع تحديد المسؤوليات بنموذج **RACI**:
**R**esponsible (المنفّذ)، **A**ccountable (المسؤول)، **C**onsulted (مستشار)، **I**nformed (على علم).

![لوحة المهام](../../screenshots/admin/tasks-board.png)

## الأعمدة والحالات

المهام بتتحرك بين أعمدة: **To Do** → **In Progress** → **Submitted** → **Completed**. كل عمود
بيعرض عدد المهام اللي فيه.

## كارت المهمة

كل كارت بيوضّح: العنوان والوصف، المشروع والعميل (Chips)، **PM** (مدير المشروع)، الأشخاص المكلّفين،
شارة دورك في المهمة (مثلاً «Assigned to you · Responsible»)، وعدد التعليقات.

## الفلاتر والعروض

- ابحث بالعنوان/الوصف، وفلتر بالحالة، العميل، المشروع، المهندس، وتاريخ الاستحقاق.
- بدّل بين العروض: قائمة / شبكة / كانبان / حسب الشخص.
- اضغط **New Task** لإنشاء مهمة (أدمن/مدير).

## طرق العرض

بدّل بين العروض من الأزرار فوق يسار اللوحة:

**Kanban (كانبان)** — الافتراضي، أعمدة حسب الحالة (زي الصورة فوق).

**List (قائمة)** — جدول: Title / Project / Client / Status / Due / Assignees / PM، وكل صف بيتوسّع.

![عرض القائمة للمهام](../../screenshots/admin/tasks-list.png)

**By person (حسب الشخص)** — عمود لكل موظف بيعرض مهامه، مفيد لموازنة التحميل بين الفريق.

![عرض المهام حسب الشخص](../../screenshots/admin/tasks-people.png)

## تفاصيل المهمة (تبويبات)

اضغط أي مهمة لفتح **لوحة التفاصيل** على اليمين، وفيها تبويبات:

**Details** — الوصف وتغيير الحالة، مع المشروع والمُبلِّغ (Reporter).

![تفاصيل المهمة](../../screenshots/admin/task-detail-details.png)

**RACI** — المسؤوليات: Responsible / Accountable / Consulted / Informed.

![RACI المهمة](../../screenshots/admin/task-detail-raci.png)

**Hours** — إجمالي الساعات المسجّلة على المهمة وتفاصيلها.

![ساعات المهمة](../../screenshots/admin/task-detail-hours.png)

**Comments** — سلسلة التعليقات مع منشن (@) للأشخاص.

![تعليقات المهمة](../../screenshots/admin/task-detail-comments.png)

**Files** — مرفقات المهمة ورفع ملف.

![مرفقات المهمة](../../screenshots/admin/task-detail-files.png)

## حسب الدور

- **الأدمن**: كل المهام في كل المشاريع.
- **المدير**: مهام المشاريع اللي بيديرها، وبينشئ ويكلّف.
- **المهندس**: **My tasks** — المهام المكلّف بيها فقط، ويحدّث حالتها.

![مهام المهندس](../../screenshots/engineer/tasks-board.png)

<!-- LANG:EN -->

# Task Management (RACI)

A **Kanban** board for organising tasks across projects, with responsibilities assigned via the
**RACI** model: **R**esponsible, **A**ccountable, **C**onsulted, **I**nformed.

![Tasks board](../../screenshots/admin/tasks-board.png)

## Columns & statuses

Tasks move across columns: **To Do** → **In Progress** → **Submitted** → **Completed**. Each column
shows its task count.

## The task card

Each card shows: title & description, project and client chips, **PM** (project manager), assignees,
your RACI badge on that task (e.g. “Assigned to you · Responsible”), and a comment count.

## Filters & views

- Search by title/description; filter by status, client, project, engineer, and due date.
- Switch views: list / grid / Kanban / by person.
- Click **New Task** to create one (admin/manager).

## Views

Switch views from the buttons at the top-left of the board:

**Kanban** — the default, columns by status (as shown above).

**List** — a table: Title / Project / Client / Status / Due / Assignees / PM, with expandable rows.

![Tasks list view](../../screenshots/admin/tasks-list.png)

**By person** — one column per assignee showing their tasks, useful for balancing team load.

![Tasks by-person view](../../screenshots/admin/tasks-people.png)

## Task detail (tabs)

Click any task to open the **detail panel** on the right, which has tabs:

**Details** — description and status change, with project and reporter.

![Task details tab](../../screenshots/admin/task-detail-details.png)

**RACI** — responsibilities: Responsible / Accountable / Consulted / Informed.

![Task RACI tab](../../screenshots/admin/task-detail-raci.png)

**Hours** — total hours logged against the task and their breakdown.

![Task hours tab](../../screenshots/admin/task-detail-hours.png)

**Comments** — the comment thread with @-mentions.

![Task comments tab](../../screenshots/admin/task-detail-comments.png)

**Files** — task attachments and file upload.

![Task files tab](../../screenshots/admin/task-detail-files.png)

## By role

- **Admin**: all tasks across all projects.
- **Manager**: tasks on projects they manage; creates and assigns.
- **Engineer**: **My tasks** — only tasks assigned to them; updates their status.

![Engineer tasks](../../screenshots/engineer/tasks-board.png)
