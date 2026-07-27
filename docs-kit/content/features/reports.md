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

اختَر نطاق تاريخ وفلاتر (موظفين، عملاء، مشاريع، قطاعات، خدمات). بيعرض مؤشرات: **Total hours**،
**Overtime hours**، **Billable %**، **Active projects**، **Active employees**؛ ورسوم: **Hours by
Client / Project / Sector / Service**.

![تقرير تتبع الوقت](../../screenshots/admin/report-time-tracking.png)

## تقرير الفوترة — `/…/reports/invoicing`

مؤشرات مالية: **Projects value**، **WIP projects/clients**، **Total collected**، **Total remaining**،
**Drafts**، و**Total invoicing** — بالعملة المختارة (EGP). وفيه تنبيهات **Projects exceeding margin
cost** و**exceeding contract cost**.

![تقرير الفوترة](../../screenshots/admin/report-invoicing.png)

## حسب الدور

- **الأدمن**: كل التقارير على مستوى الشركة.
- **المدير**: تقرير تتبع الوقت في نطاق فريقه ومشاريعه.
- **المحاسب**: تقارير الفوترة (Invoicing Reporting).

<!-- LANG:EN -->

# Reports & Dashboards

## Per‑role dashboards

Each role lands on a dashboard with the numbers it cares about: admin (org‑wide stats + charts),
manager (their projects, pending approvals, team hours), and accountant (contract value, collected,
remaining, invoice status).

## Time‑tracking report — `/…/reports/time-tracking`

Pick a date range and filters (employees, clients, projects, sectors, services). It shows KPIs:
**Total hours**, **Overtime hours**, **Billable %**, **Active projects**, **Active employees**; and
charts: **Hours by Client / Project / Sector / Service**.

![Time-tracking report](../../screenshots/admin/report-time-tracking.png)

## Invoicing report — `/…/reports/invoicing`

Financial KPIs: **Projects value**, **WIP projects/clients**, **Total collected**, **Total
remaining**, **Drafts**, and **Total invoicing** — in the chosen currency (EGP). It also flags
**Projects exceeding margin cost** and **exceeding contract cost**.

![Invoicing report](../../screenshots/admin/report-invoicing.png)

## By role

- **Admin**: all reports, company‑wide.
- **Manager**: time‑tracking report scoped to their team and projects.
- **Accountant**: invoicing reports (Invoicing Reporting).
