---
slug: payroll
group: features
order: 4
icon: wallet
title_ar: "الرواتب (Payroll)"
title_en: "Payroll"
feature_flag: payroll
roles: [admin, accountant]
---

<!-- LANG:AR -->

# الرواتب (Payroll)

الرواتب بتتولّد شهريًا من **التايم شيت المعتمد**: أساسي + أوفر تايم حسب التزام الشهر (أيام العمل × ساعات اليوم). قائمة التايم شيت بتعرض أوفر تايم يومي منفصل. كل المبالغ بالجنيه المصري.

## فترات الرواتب

افتح **Payroll** لعرض الفترات الشهرية (بداية/نهاية الفترة، يوم الصرف، عدد الموظفين، إجمالي الصرف،
الحالة). الأدمن بيضغط **Generate Payroll** لتوليد فترة جديدة.

![فترات الرواتب](../../screenshots/admin/payroll-periods.png)

## تفاصيل الفترة

اضغط على الفترة لفتح تفاصيلها. فيه تبويبات **Employees / Projects / Clients / Charts**، وفلاتر
(الحالة، المشروع، العميل، نطاق الساعات، نطاق الصرف، «Has overtime only»).

![تفاصيل فترة الراتب](../../screenshots/admin/payroll-period-detail.png)

- جدول **Salary Slips** بيعرض لكل موظف: الساعات العادية، ساعات الأوفر تايم، الأجر العادي، أجر الأوفر
  تايم، الإجمالي، والحالة (Pending / Paid).
- **Mark Paid** لتعليم قسيمة كمدفوعة، أو **Mark All Paid** للكل.
- **Export Workbook** / **Export Excel** لتصدير كامل الفترة.

بالإضافة لتبويب **Employees** (فوق)، صفحة الفترة فيها تبويبات تانية:

**Projects** — التكلفة لكل مشروع (ساعات عادية/إضافية وأجور) مع **Download Excel**.

![الرواتب حسب المشروع](../../screenshots/admin/payroll-projects.png)

**Clients** — نفس التوزيع لكن لكل عميل.

![الرواتب حسب العميل](../../screenshots/admin/payroll-clients.png)

**Charts** — رسوم: **Hours by Employee** (عادي/إضافي) و**Salary Share** (توزيع الرواتب على الموظفين).

![رسوم الرواتب](../../screenshots/admin/payroll-charts.png)

## قسيمة الراتب

اضغط أيقونة العين لفتح قسيمة موظف: بطاقات **Hourly Rate** و**OT Multiplier** و**Total Hours**
و**Total Pay**، مع **Project Breakdown** (توزيع الساعات والأجر على المشاريع) ورسم **Cost by Project**.

![قسيمة الراتب](../../screenshots/admin/salary-slip.png)

> مضاعف الأوفر تايم وساعات اليوم بتتحدد من **الإعدادات → Work Rules**، والتغيير بيسري على الفترات
> الجديدة فقط (مش بأثر رجعي على شهور معتمدة).

## حسب الدور

- **الأدمن**: توليد الفترات، اعتماد، تعليم مدفوع، وتصدير.
- **المحاسب**: عرض الرواتب (للمطابقة مع الفوترة والصرف).

<!-- LANG:EN -->

# Payroll

Payroll is generated for each **full calendar month** (1st through last day) from **approved
timesheets**. Each employee has a **monthly hour commitment** (working days in that month × standard
hours per day, reduced by approved paid leave). Hours beyond that commitment are **overtime** at the
multiplier from **Work Rules**. The timesheet list and week grid show a separate **daily** OT split
for tracking; pay still uses this monthly commitment. Employment types (Full time / Part time /
Freelance) control whether pay is a monthly salary or hourly. All amounts are in EGP.

## Payroll periods

Open **Payroll** to see monthly periods (period start/end, pay day, employee count, total pay,
status). Admins click **Generate Payroll** to create a new period.

![Payroll periods](../../screenshots/admin/payroll-periods.png)

## Period detail

Click a period to open it. There are **Employees / Projects / Clients / Charts** tabs, plus filters
(status, project, client, hours range, pay range, “Has overtime only”).

![Payroll period detail](../../screenshots/admin/payroll-period-detail.png)

- The **Salary Slips** table shows, per employee: regular hours, OT hours, regular pay, OT pay, total
  pay, and status (Pending / Paid).
- **Mark Paid** on a slip, or **Mark All Paid** for the whole period.
- **Export Workbook** / **Export Excel** exports the period.

Besides the **Employees** tab (above), the period page has more tabs:

**Projects** — cost per project (regular/OT hours and pay) with **Download Excel**.

![Payroll by project](../../screenshots/admin/payroll-projects.png)

**Clients** — the same breakdown per client.

![Payroll by client](../../screenshots/admin/payroll-clients.png)

**Charts** — **Hours by Employee** (regular/overtime) and **Salary Share** (pay split across employees).

![Payroll charts](../../screenshots/admin/payroll-charts.png)

## Salary slip

Click the eye icon to open an employee's slip: **Hourly Rate**, **OT Multiplier**, **Total Hours**,
and **Total Pay** cards, a **Project Breakdown** (hours & pay split by project), and a **Cost by
Project** chart.

![Salary slip](../../screenshots/admin/salary-slip.png)

> The OT multiplier and hours‑per‑day come from **Settings → Work Rules**, and changes apply to new
> periods only (not retroactively to approved months).

## By role

- **Admin**: generate periods, approve, mark paid, and export.
- **Accountant**: view payroll (to reconcile against invoicing and disbursement).
