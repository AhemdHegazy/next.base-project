---
slug: reports
group: features
order: 5
icon: bar-chart-3
title_ar: "التقارير ولوحات التحكم"
title_en: "Reports & Dashboards"
feature_flag: reports
roles: [admin, manager, accountant]
---

<!-- LANG:AR -->

# التقارير ولوحات التحكم

## لوحات التحكم لكل دور

كل دور بيفتح على لوحة تحكم فيها الأرقام اللي تهمّه: الأدمن (إحصائيات عامة + رسوم)، المدير (مشاريعه،
الاعتمادات المعلّقة، ساعات الفريق)، والمحاسب (قيمة العقود، المحصّل، المتبقي، حالة الفواتير).

## تقرير تتبع الوقت — `/…/reports/time-tracking`

اختَر نطاق تاريخ وفلاتر (موظفين، عملاء، مشاريع، قطاعات، خدمات). التقرير بيعرض **ساعات
التايم شيت المعتمدة فقط** — المسودات والمُرسلة والمرفوضة مش بتتحسب. قوائم الفلاتر بتعرض الكتالوج
كامل — مهندسين ومديرين وكل العملاء/المشاريع/الخدمات — وفيها بحث جوّه القائمة. اختيار عميل بيضيّق
قائمة المشاريع على مشاريع العميل ده بس، والاختيارات بتظهر كوسوم (tags) مع زر X للحذف. بيعرض مؤشرات:
**Total hours**،
**Overtime hours**، **Billable %**، **Active projects** (projects that have approved sheets)، **Active employees** (employees that have approved sheets)؛ ورسوم: **Hours by
Client / Project / Sector / Service**.

![تقرير تتبع الوقت](../../screenshots/admin/report-time-tracking.png)

## تقرير الفوترة — `/…/reports/invoicing`

فلاتر العملاء والمشاريع بتعرض الكتالوج كامل — حتى العملاء/المشاريع اللي مفيش عليها فواتير أو
دفعات — والقوائم بتسكرول. اختيار عميل / دولة / خدمة / قطاع بيضيّق باقي القوائم على السجلات
المرتبطة، والاختيارات بتظهر كوسوم (tags) بلون مختلف لكل نوع مع زر X للحذف. **Projects value** = مجموع قيمة العقد لكل مشروع مطابق للفلاتر (نطاق التاريخ مش بيغيّر الرقم ده). الضغط على أي مؤشر بيفتح الصفوف اللي بتكوّن الرقم ده. **Total collected** = الأكبر بين الدفعات المحصّلة والفواتير المدفوعة (من غير جمع الاتنين مع بعض). **Total remaining** = العقد ناقص التحصيل مدى الحياة. الفاتورة المدفوعة بتتحسب متحصّلة حتى لو مفيش صف دفعة. باقي المؤشرات: **WIP projects/clients**، **Total collected**، **Total remaining**،
**Drafts**، و**Total invoicing** — بالعملة المختارة (EGP). وفيه تنبيهات **Projects exceeding margin
cost** و**exceeding contract cost**.

![تقرير الفوترة](../../screenshots/admin/report-invoicing.png)

## حسب الدور

- **الأدمن**: كل التقارير على مستوى الشركة.
- **المدير**: تقرير تتبع الوقت في نطاق فريقه ومشاريعه.
- **المحاسب**: تقارير الفوترة من **`/accountant/reports/invoicing`** (نفس الشاشة للأدمن على `/admin/reports/invoicing`).

<!-- LANG:EN -->

# Reports & Dashboards

## Per‑role dashboards

Each role lands on a dashboard with the numbers it cares about: admin (org‑wide stats + charts),
manager (their projects, pending approvals, team hours), and accountant (contract value, collected,
remaining, invoice status).

## Time‑tracking report — `/…/reports/time-tracking`

Pick a date range and filters (employees, clients, projects, sectors, services). The report
**counts approved timesheet hours only** — draft, submitted, and rejected hours are excluded.
Each filter lists the full catalog — engineers and managers, and every client / project / service —
with an in-list search. Picking a client narrows the project list to that client’s projects.
Selections appear as color-coded tags with an X to remove. It shows KPIs:
**Total hours**, **Overtime hours**, **Billable %**, **Active projects** (projects that have
approved sheets), **Active employees** (employees that have approved sheets); and
charts: **Hours by Client / Project / Sector / Service**.

![Time-tracking report](../../screenshots/admin/report-time-tracking.png)

## Invoicing report — `/…/reports/invoicing`

The client and project filters list the full catalog — including records with no invoices or
payments — and the lists scroll. Picking a client, country, service, or sector narrows the other
dropdowns to related records. Selections appear as color-coded tags with an X to remove. **Projects value** is the sum of each matching project’s contract value (the date range does not change it). Clicking a KPI opens only the rows that make up that figure. **Total collected** is the greater of collected payments and invoices marked Paid (never both added together). **Total remaining** is contract minus that lifetime collected figure — a Paid invoice counts even when no payment row exists. Other KPIs: **WIP projects/clients**, **Total collected**, **Total
remaining**, **Drafts**, and **Total invoicing** — in the chosen currency (EGP). It also flags
**Projects exceeding margin cost** and **exceeding contract cost**.

![Invoicing report](../../screenshots/admin/report-invoicing.png)

## By role

- **Admin**: all reports, company‑wide.
- **Manager**: time‑tracking report scoped to their team and projects.
- **Accountant**: invoicing reports at **`/accountant/reports/invoicing`** (admins use `/admin/reports/invoicing`).
