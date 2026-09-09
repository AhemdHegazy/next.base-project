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

الرواتب بتتولّد شهريًا (من أول الشهر لآخره) من **التايم شيت المعتمد**. كل موظف له **التزام ساعات شهري**
(أيام العمل في الشهر × ساعات اليوم، مع خصم الإجازات المدفوعة المعتمدة). العطلات الرسمية بتقلّل
الالتزام **وكمان** أي ساعة تتسجّل في عطلة (على يوم عمل) تتحسب **أوفر تايم** بمضاعف Work Rules.
الساعات بعد الالتزام تتحسب أوفر تايم برضه. قائمة التايم شيت وشبكة الأسبوع بتعرض **نفس** الحساب
الشهري ده، فالأرقام في Time Tracking بتطابق اللي الرواتب بتدفعه.

للموظف **Full-time** اللي لسه تحت الالتزام: ساعة العطلة بترفع الراتب المُنَسَب **وكمان** تاخد العلاوة
— فعليًا `(1 + المضاعف)` من مكافئ الساعة (مثلًا 2.5× لو المضاعف 1.5). للـ **Part-time** مفيش راتب
أساسي يتناسب، فساعة العطلة = `الأجر × المضاعف`. الـ **Freelance** مش بيتأثر — الساعة عادية.

أنواع التوظيف (Full time / Part time / Freelance) تحدد الراتب الأساسي أو الأجر بالساعة. كل المبالغ
بالجنيه المصري.

## فترات الرواتب

افتح **Payroll** لعرض الفترات الشهرية (بداية/نهاية الفترة، يوم الصرف، عدد الموظفين، إجمالي الصرف،
الحالة). اللي عنده صلاحية **Create payroll** بيضغط **Generate Payroll** لتوليد فترة (أو إضافة قسائم
لموظفين ناقصين على فترة موجودة مش مدفوعة). المحاسب بيتولد/يضيف بس للموظفين على مشاريعه.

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

> مضاعف الأوفر تايم وساعات اليوم بتتحدد من **الإعدادات → Work Rules**. يوم الصرف (Payday) للعرض
> والصرف فقط — فترة الحساب دائمًا شهر تقويمي كامل. التغيير بيسري على الفترات الجديدة فقط.
> إضافة أو حذف عطلة رسمية في شهر فات يعيد تصنيف الساعات المعتمدة كأوفر تايم في التقارير وتكلفة
> المشروع؛ **قسائم الرواتب المصروفة تفضل مجمّدة**.

## حسب الدور

- **الأدمن** (بعد المنح، والأدمن الأساسي دائمًا): توليد الفترات، إضافة قسيمة لموظف، الاعتماد، تعليم
  المدفوع، والتصدير. تعليم المدفوع / الحذف / التصدير للأدمن بس حتى لو المحاسب عنده إنشاء.
- **المحاسب** (بعد المنح): عرض الرواتب في نطاق مشاريعه؛ وتوليد/إضافة قسائم لو اتمنحت له صلاحية
  الإنشاء. مفيش تعليم مدفوع ولا تصدير.

الصفحات دي بتظهر بعد ما الأدمن الأساسي يختار الناس من **Settings → Access**.

<!-- LANG:EN -->

# Payroll

Payroll is generated for each **full calendar month** (1st through last day) from **approved
timesheets**. Each employee has a **monthly hour commitment** (working days in that month × standard
hours per day, reduced by approved paid leave). Public holidays **shrink that commitment** and hours
logged on a holiday (that falls on a working day) are **overtime** at the Work Rules multiplier.
Hours beyond the commitment are overtime too. The timesheet list and week grid show the **same**
monthly classification, so what Time Tracking reports and what payroll pays agree.

For a **full-timer** still under commitment, a holiday hour lifts the pro-rated base **and** earns
the premium — effectively `(1 + multiplier)` times the hourly equivalent (e.g. 2.5× when the
multiplier is 1.5). A **part-timer** has no base to pro-rate, so the same hour is `rate ×
multiplier`. **Freelance** is unchanged — the hour stays regular.

Employment types (Full time / Part time / Freelance) control whether
pay is a monthly salary or hourly. All amounts are in EGP.

## Payroll periods

Open **Payroll** to see monthly periods (period start/end, pay day, employee count, total pay,
status). Anyone with **Create payroll** clicks **Generate Payroll** to create a period (or add
missing slips to an existing unpaid period). Accountants only generate/add slips for employees on
their assigned projects.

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

> The OT multiplier and hours‑per‑day come from **Settings → Work Rules**. **Payday** is payment
> metadata only — payroll always runs on a full calendar month. Changes apply to new periods only.
> Adding or removing a public holiday in a past month re-classifies already-approved hours as
> overtime in reports and project costs; **issued payroll slips stay frozen**.

## By role

- **Admin** (after a grant; the primary admin always has it): generate periods, add a slip for one
  employee, approve, mark paid, and export. Mark paid / delete / export stay admin-only even when an
  accountant can generate.
- **Accountant** (after a grant): view payroll in assigned-project scope; generate/add slips if they
  also have create. They cannot mark paid, delete, or export.

These pages appear after the primary admin picks people on **Settings → Access**.
