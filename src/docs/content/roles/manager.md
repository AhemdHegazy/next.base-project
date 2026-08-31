---
slug: manager
group: roles
order: 2
icon: user-cog
title_ar: "دليل المدير"
title_en: "Manager Guide"
roles: [manager]
---

<!-- LANG:AR -->

# دليل المدير

المدير (قائد المشروع) بيشوف بياناته + المهندسين على المشاريع اللي بيقودها بس — نطاقه بيتبع
قيادة المشروع (`project_manager`)، مش موظفينه اللي تابعينله في الموارد البشرية. بتدخل من
**`/auth`** وبتفتح على لوحة تحكم فيها: عدد مشاريعك، مهامك، **الاعتمادات المعلّقة**، وساعات
المهندسين على مشاريعك المعتمدة.

![لوحة تحكم المدير](../../screenshots/manager/dashboard.png)

## مهامك اليومية

- **اعتماد التايم شيت**: راجِع ساعات المهندسين على مشاريعك (لو اتمنح مراجعة التايم شيت)، واعتمد أو ارجِع مع سبب. متقدرش تعتمد
  تايم شيت نفسك. شبكة **My timesheets** بتفضل متاحة. → [التايم شيت](../features/timesheets.md)

![مراجعة تايم شيت الفريق](../../screenshots/manager/timesheets-review.png)

- **المهام**: أنشئ وكلّف مهام على مشاريعك وتابِع تقدّمها بالـ RACI. → [إدارة المهام](../features/tasks.md)
- **المشاريع**: تابِع المشاريع اللي بتقودها والساعات مقابل التقدير. → [إدارة المشاريع](../features/projects.md)
- **التقارير**: تقرير تتبع الوقت في نطاق مشاريعك المقودة — لو اتمنح. → [التقارير](../features/reports.md)
- **تايم شيت نفسك**: من **My timesheets** بتسجّل ساعاتك زي أي مهندس.
- **الإجازات**: راجِع طلبات إجازة المهندسين في نطاقك من **Approvals** — اعتماد، رفض، أو طلب
  تعديل. ومتقدرش تراجع طلب إجازتك انت. → [إدارة الإجازات](../features/leave.md)

## انتبه

- بطاقة **Pending approvals** بتوريك التايم شيت المستنّي مراجعتك — راجعه أول بأول عشان الرواتب متتأخرش.
- تنبيه **Projects Exceed Estimated Hours** بيظهر لو مشروع عدّى تقدير ساعاته.
- الصفحات اللي تحت `/admin` (الرواتب، إعدادات الموديولات، إدارة المستخدمين، ...) مش متاحة لك —
  ده مقصود، مش عيب. لو محتاج حاجة من دول اتكلم مع الأدمن.

<!-- LANG:EN -->

# Manager Guide

The manager (project lead) sees their own data + the engineers on the projects they lead, and
nothing outside that reach — it follows project leadership (`project_manager`), not who reports to
them in HR. You sign in at **`/auth`** and land on a dashboard showing: projects you lead, your
tasks, **pending approvals**, and approved hours for engineers on your projects.

![Manager dashboard](../../screenshots/manager/dashboard.png)

## Your day‑to‑day

- **Approve timesheets**: review the hours of engineers on your projects (if granted timesheet
  review); approve or send back with a reason. You can never approve your own timesheet. **My
  timesheets** stays available. → [Timesheets](../features/timesheets.md)

![Team timesheet review](../../screenshots/manager/timesheets-review.png)

- **Tasks**: create and assign tasks on your projects and track progress via RACI. → [Task Management](../features/tasks.md)
- **Projects**: track the projects you lead and hours vs. estimate. → [Project Management](../features/projects.md)
- **Reports**: time‑tracking report scoped to the projects you lead — if granted. → [Reports](../features/reports.md)
- **Your own timesheet**: log your own hours from **My timesheets**, like any engineer.
- **Leave**: review leave requests from engineers in your reach under **Approvals** — approve,
  reject, or request changes. You can never review your own request. → [Leave Management](../features/leave.md)

## Watch for

- The **Pending approvals** card shows timesheets awaiting your review — clear it promptly so payroll
  isn't delayed.
- The **Projects Exceed Estimated Hours** alert appears when a project passes its hour estimate.
- Pages under `/admin` (payroll, module settings, user management, ...) aren't available to you —
  that's by design, not a bug. Ask an admin if you need something from there.
