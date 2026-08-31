---
slug: accountant
group: roles
order: 3
icon: calculator
title_ar: "دليل المحاسب"
title_en: "Accountant Guide"
roles: [accountant]
---

<!-- LANG:AR -->

# دليل المحاسب

المحاسب مسؤول عن **الفوترة والرواتب**. بتدخل من **`/auth`** وبتفتح على لوحة تحكم مالية: قيمة العقود،
المحصّل، المتبقي، نسبة السداد، وحالة الفواتير.

![لوحة تحكم المحاسب](../../screenshots/accountant/dashboard.png)

## مهامك اليومية

- **المشاريع**: راجِع المشاريع المخصصة لك من **My projects** (المشروع ممكن يكون عليه أكثر من محاسب)، بما فيها تبويب **Files** للملفات الظاهرة لك بالاسم. على الملفات اللي رفعتها تقدر تدي وصول لناس وتشيله عنهم (مش نفسك). ملفات غيرك بتنزّلها من غير ما تشوف مين كمان شايفها. → [إدارة المشاريع](../features/projects.md)

![مشاريع المحاسب](../../screenshots/accountant/projects.png)

- **الرواتب**: اعرض فترات الرواتب الشهرية للمطابقة مع الصرف. → [الرواتب](../features/payroll.md)

![رواتب المحاسب](../../screenshots/accountant/payroll.png)

- **تقارير الفوترة**: من **Invoicing Reporting** (`/accountant/reports/invoicing`) تابِع قيمة المشاريع، المحصّل، والمتبقي، والمشاريع
  اللي تخطّت التكلفة. → [التقارير](../features/reports.md)

## ملاحظات

- كل المبالغ بالجنيه المصري (EGP)؛ تقدر تبدّل العملة في تقرير الفوترة.
- بطاقات **Invoices · Draft / Sent / Paid** بتوريك حالة الفواتير بسرعة.

<!-- LANG:EN -->

# Accountant Guide

The accountant handles **invoicing and payroll**. You sign in at **`/auth`** and land on a financial
dashboard: contract value, collected, remaining, % paid, and invoice status.

![Accountant dashboard](../../screenshots/accountant/dashboard.png)

## Your day‑to‑day

- **Projects**: review projects assigned to you from **My projects** (a project can have more than one accountant), including the **Files** tab for files named as visible to you. On files you uploaded you can grant or revoke others' access (not your own). Files others uploaded do not show who else can see them. → [Project Management](../features/projects.md)

![Accountant projects](../../screenshots/accountant/projects.png)

- **Payroll**: view monthly payroll periods to reconcile against disbursement. → [Payroll](../features/payroll.md)

![Accountant payroll](../../screenshots/accountant/payroll.png)

- **Invoicing reports**: from **Invoicing Reporting** (`/accountant/reports/invoicing`), track projects value, collected, remaining, and
  projects that exceeded cost. → [Reports](../features/reports.md)

## Notes

- All amounts are in EGP; you can switch currency in the invoicing report.
- The **Invoices · Draft / Sent / Paid** cards give you a quick invoice‑status read.
