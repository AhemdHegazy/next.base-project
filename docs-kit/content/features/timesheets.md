---
slug: timesheets
group: features
order: 1
icon: clock
title_ar: "التايم شيت (تتبع الوقت)"
title_en: "Timesheets (Time Tracking)"
feature_flag: time_tracking
roles: [admin, manager, user]
---

<!-- LANG:AR -->

# التايم شيت (تتبع الوقت)

أهم موديول في النظام. المهندس بيسجّل ساعاته الأسبوعية في شبكة سريعة زي الإكسل، بيرسلها للاعتماد،
والمدير/الأدمن بيراجع ويعتمد، وبعدها الساعات المعتمدة بتغذّي الرواتب والتقارير.

## للمهندس: تسجيل الساعات

من القائمة الجانبية افتح **My timesheets**. بتشوف كل أسبوع كـ«كارت» مع إجمالي ساعاته وحالته
(Draft / Submitted / Approved).

![قائمة تايم شيت المهندس](../../screenshots/engineer/timesheets-list.png)

اضغط **Open this week** (أو أي كارت) عشان تفتح شبكة الأسبوع:

![شبكة إدخال الساعات](../../screenshots/engineer/timesheet-grid.png)

1. اضغط **Add project row** لإضافة صف لمشروع، أو **Add non‑billable** لبند غير محسوب على عميل
   (اجتماعات، تدريب…).
2. اكتب الساعات في خانات الأيام (**الأحد → السبت**). عمود **TOTAL** و**Day total** بيتحسبوا تلقائيًا.
3. التنقّل بالكيبورد زي الإكسل: **Tab** يمين، **Enter** تحت، **Shift+Enter** فوق.
4. الحفظ تلقائي بعد ثانيتين من التوقف عن الكتابة (**All changes saved**)، أو اضغط **Save draft**.
5. لما تخلص اضغط **Submit** عشان ترسلها للاعتماد. بعد الإرسال متقدرش تعدّل غير لو المدير رجّعها.

> الموعد الافتراضي للتسليم: **الأحد 9:15 صباحًا**، وكل أسبوع من الأحد للسبت.

## للمدير/الأدمن: المراجعة والاعتماد

افتح **Timesheets** (طابور المراجعة). فوق فيه مؤشرات: **Submitted** (في انتظار المراجعة)،
**Approved** (معتمدة)، **Rejected** (مرجوعة)، و**Total hours**.

![طابور مراجعة التايم شيت](../../screenshots/admin/timesheets-review.png)

- فلاتر: السنة، الشهر، الحالة، المشروع، المهندس، وفترة الأسبوع.
- اضغط أيقونة العين لفتح تايم شيت الأسبوع ثم **Approve** (اعتماد) أو **Reject / Send back** (إرجاع مع سبب).
- المدير بيشوف تايم شيت **فريقه** والمهندسين اللي على مشاريعه؛ الأدمن بيشوف الكل.

## الملخص الشهري والتصدير

من **Time Tracking → Monthly Summary** اختَر السنة والشهر لعرض ملخص الساعات المعتمدة، مع تصدير
**Excel / PDF / Print**. الساعات المعتمدة بس هي اللي بتظهر هنا.

![الملخص الشهري](../../screenshots/admin/monthly-summary.png)

## الأجور مش بتظهر في التايم شيت

تتبع الوقت موديول **ساعات**، مش فلوس. مفيش أي مبالغ بتظهر للمهندس ولا للمدير في أي شاشة من شاشاته —
لا في شبكة الأسبوع ولا في الملخص الشهري. تبويب **Payroll preview** في الملخص الشهري بيظهر
**للأدمن بس**، وتفاصيل الأجر الكاملة مكانها موديول [الرواتب](../features/payroll.md).

<!-- LANG:EN -->

# Timesheets (Time Tracking)

The most‑used module. Engineers log weekly hours in a fast, Excel‑like grid, submit them for
approval; a manager/admin reviews and approves; approved hours then feed payroll and reports.

## For the engineer: logging hours

Open **My timesheets** from the sidebar. Each week is a card showing total hours and status
(Draft / Submitted / Approved).

![My timesheets](../../screenshots/engineer/timesheets-list.png)

Click **Open this week** (or any card) to open the week grid:

![Weekly timesheet grid](../../screenshots/engineer/timesheet-grid.png)

1. Click **Add project row** for a project, or **Add non‑billable** for a category not billed to a
   client (meetings, training…).
2. Type hours into the day cells (**Sunday → Saturday**). The **TOTAL** column and **Day total** row
   compute automatically.
3. Excel‑style keyboard nav: **Tab** moves right, **Enter** down, **Shift+Enter** up.
4. It auto‑saves ~2s after you stop typing (**All changes saved**), or click **Save draft**.
5. When done, click **Submit** to send for approval. After submitting you can't edit unless the
   manager sends it back.

> Default deadline: **Sunday 9:15 AM**; each week runs Sunday → Saturday.

## For the manager/admin: review & approval

Open **Timesheets** (the review queue). The KPIs up top show **Submitted** (awaiting review),
**Approved** (locked), **Rejected** (sent back), and **Total hours**.

![Timesheet review queue](../../screenshots/admin/timesheets-review.png)

- Filters: year, month, status, project, engineer, and week range.
- Click the eye icon to open a week's timesheet, then **Approve** or **Reject / Send back** (with a reason).
- Managers see their **team's** timesheets and engineers on their projects; admins see everyone.

## Monthly summary & export

From **Time Tracking → Monthly Summary**, pick a year and month to see approved‑hours totals, with
**Excel / PDF / Print** export. Only approved timesheets appear here.

![Monthly summary](../../screenshots/admin/monthly-summary.png)

## Pay is not shown in Time Tracking

Time Tracking is an **hours** module, not a money one. No amounts appear for an engineer or a
manager on any of its screens — not on the week grid, not in the monthly summary. The
**Payroll preview** tab in the monthly summary is **admin‑only**, and full pay detail lives in the
[Payroll](../features/payroll.md) module.
