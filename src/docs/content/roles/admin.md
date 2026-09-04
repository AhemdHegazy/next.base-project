---
slug: admin
group: roles
order: 1
icon: shield
title_ar: "دليل الأدمن"
title_en: "Admin Guide"
roles: [admin]
---

<!-- LANG:AR -->

# دليل الأدمن

الأدمن (المالك / الموارد البشرية) عنده وصول كامل لكل الموديولات وكل السجلات. بتدخل من
**`/admin/login`** وبتفتح على لوحة تحكم فيها إحصائيات عامة ورسوم.

![لوحة تحكم الأدمن](../../screenshots/admin/dashboard.png)

## مهامك اليومية

- **الموظفون**: إضافة/تعديل الموظفين والأقسام والمناصب. → [إدارة الموظفين](../features/employees.md)
- **المشاريع والعملاء**: إنشاء وإدارة المشاريع والعملاء والخدمات. → [إدارة المشاريع](../features/projects.md)
- **التايم شيت**: مراجعة واعتماد ساعات كل الموظفين + الملخص الشهري. → [التايم شيت](../features/timesheets.md)
- **المهام**: متابعة كل المهام عبر المشاريع. → [إدارة المهام](../features/tasks.md)
- **الإجازات**: مراجعة واعتماد الطلبات، وإدارة أنواع الإجازات والأرصدة والأجازات الرسمية.
  → [إدارة الإجازات](../features/leave.md)
- **الرواتب**: توليد الفترات الشهرية، الاعتماد، وتعليم المدفوع. → [الرواتب](../features/payroll.md)
- **التقارير**: تقارير تتبع الوقت والفوترة على مستوى الشركة. → [التقارير](../features/reports.md)
- **الإعدادات**: تشغيل/إيقاف الموديولات وقواعد العمل، ومن **Settings → Access** (للأدمن الأساسي)
  تحديد مين يفتح الرواتب والمراجعة والتقارير. → [الإعدادات](../features/admin-settings.md)

## نصائح

- استخدم **Settings → Modules** لإخفاء أي موديول لسه مش جاهز للاستخدام — من غير ما تفقد بيانات.
- بعد الترقية، افتح **Settings → Access** ومنح الناس قبل ما يسجّلوا — غير كده الأدمن الأساسي بس
  هيشوف الرواتب ومراجعة التايم شيت والتقارير ودليل الموظفين.
- **Work Rules** بتتحكم في حساب الأوفر تايم؛ ظبّطها قبل أول تشغيل رواتب.

<!-- LANG:EN -->

# Admin Guide

The admin (owner / HR) has full access to every module and record. You sign in at
**`/admin/login`** and land on a dashboard with org‑wide stats and charts.

![Admin dashboard](../../screenshots/admin/dashboard.png)

## Your day‑to‑day

- **Employees**: add/edit employees, departments, positions. → [Employee Management](../features/employees.md)
- **Projects & clients**: create and manage projects, clients, services. → [Project Management](../features/projects.md)
- **Timesheets**: review and approve everyone's hours + the monthly summary. → [Timesheets](../features/timesheets.md)
- **Tasks**: track all tasks across projects. → [Task Management](../features/tasks.md)
- **Leave**: review and approve requests, and manage leave types, balances, and public holidays.
  → [Leave Management](../features/leave.md)
- **Payroll**: generate monthly periods, approve, mark paid. → [Payroll](../features/payroll.md)
- **Reports**: company‑wide time‑tracking and invoicing reports. → [Reports](../features/reports.md)
- **Settings**: module on/off and work rules, and **Settings → Access** (primary admin only) to
  choose who can open payroll, review, and reports. → [Settings](../features/admin-settings.md)

## Tips

- Use **Settings → Modules** to hide any module that isn't ready for use — without losing data.
- After deploy, open **Settings → Access** and grant people before they sign in — otherwise only the
  primary admin sees payroll, timesheet review, reports, and the employee directory.
- **Work Rules** drive overtime maths; set them before your first payroll run.
