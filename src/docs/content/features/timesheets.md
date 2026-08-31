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

من القائمة الجانبية افتح **My timesheets**. بتشوف **أسابيعك أنت بس** — كل أسبوع كـ«كارت» مع إجمالي ساعاته وحالته
(Draft / Submitted / Approved). مراجعة فريقك على **Timesheets** (طابور المراجعة)، مش هنا.

![قائمة تايم شيت المهندس](../../screenshots/engineer/timesheets-list.png)

اضغط **Open this week** (أو أي كارت) عشان تفتح شبكة الأسبوع:

![شبكة إدخال الساعات](../../screenshots/engineer/timesheet-grid.png)

1. اضغط **Add project row** لإضافة صف لمشروع، أو **Add non‑billable** لبند غير محسوب على عميل
   (اجتماعات، تدريب…).
2. اكتب **إجمالي الساعات** في خانات الأيام (**الأحد → السبت**) بصيغة **ساعات ودقائق** — مثل `6:30` أو `6 30`. عمود **Total** و**Day total** بيتحسبوا تلقائيًا، وعمود **OT** بيعرض الإضافي: أي ساعات فوق **ساعات اليوم** في Work Rules على نفس اليوم (مجموع كل الصفوف)، وكل ساعات **نهاية الأسبوع**. حساب **الرواتب** يفضل شهريًا (التزام الشهر × ساعات اليوم).
3. من **Add hours** أو عند تقسيم الساعات على مهام، استخدم خانتي **س** و**د** (ساعات ودقائق).
4. التنقّل بالكيبورد زي الإكسل: **Tab** يمين، **Enter** تحت، **Shift+Enter** فوق.
5. الحفظ تلقائي بعد ثانيتين من التوقف عن الكتابة (**All changes saved**)، أو اضغط **Save draft**.
6. لما تخلص اضغط **Submit** عشان ترسلها للاعتماد. بعد الإرسال متقدرش تعدّل غير لو المدير رجّعها.

> الموعد الافتراضي للتسليم: **الأحد 9:15 صباحًا**، وكل أسبوع من الأحد للسبت.

## للمدير/الأدمن: المراجعة والاعتماد

افتح **Timesheets** (طابور المراجعة) — يظهر لمن اتمنح **timesheets.view**. فوق فيه ثلاث بطاقات: **Total hours** (إجمالي ساعات العمل + الإضافي)، **Hours by status** (ساعات Draft / Submitted / Approved، شاملة الإضافي داخل كل حالة)، و**Review** (عدد الشيتات Submitted / Approved / Rejected). للمدير البطاقات والجدول بيعرضوا **ساعات مشاريعك بس** — مش إجمالي أسبوع المهندس على مشاريع مديرين تانيين. أعمدة **Hours / OT** في الجدول بتعكس التقسيم اليومي (سقف ساعات اليوم + كل ساعات الويكند)، مش التزام الشهر في الرواتب.

![طابور مراجعة التايم شيت](../../screenshots/admin/timesheets-review.png)

- فلاتر: السنة، الشهر، الحالة، المشروع، المهندس، وفترة الأسبوع. قوائم المشروع والمهندس فيها صندوق بحث. قائمة المشروع للمدير فيها **المشاريع اللي بيقودها بس**. فلتر المشروع بيضيّق الصفوف **وساعات العمود** لمشروع المختار بس. من غير فلتر مشروع، المدير بيشوف ساعات مشاريعه مجمّعة.
- اضغط أيقونة العين لفتح تايم شيت الأسبوع ثم **Approve** (اعتماد) أو **Reject / Send back** (إرجاع مع سبب). المدير في شاشة المراجعة بيشوف **صفوف مشاريعه بس**.
- المدير بيشوف المهندسين المتعيّنين على مشاريع بيقودها، وللأسابيع اللي فيها ساعات على المشاريع دي؛ الأدمن بيشوف الكل.

## إشعارات التايم شيت

كل خطوة في دورة الاعتماد بتبعت إشعار (وبيظهر في جرس الإشعارات مع صوت قصير):

- لما المهندس يعمل **Submit** لأسبوعه → بيوصل إشعار **لمديري المشاريع اللي هو متعيّن عليها**
  وكمان **لكل الأدمن**. الإشعار بيوضّح اسم الموظف، الأسبوع، وإجمالي الساعات، والضغط عليه
  بيفتح الشيت في طابور المراجعة مباشرة.
- لما المدير/الأدمن يعمل **Approve** → بيوصل إشعار **للمهندس** إن أسبوعه اتعتمد ومين اعتمده.
- لما المدير/الأدمن يعمل **Reject / Send back** → بيوصل إشعار **للمهندس** ومعاه **سبب الإرجاع**،
  والضغط عليه بيفتح الأسبوع جاهز للتعديل وإعادة الإرسال.

ملاحظتين:

- لو المدير بيبعت **تايم شيته هو**، مش بيجيله إشعار «راجع الشيت ده» — هو أصلاً ما ينفعش يعتمد
  شيت نفسه.
- المدير اللي **مش قائد** على أي مشروع للموظف ده مش بيتبعتله حاجة، لأن طابور المراجعة عنده
  أصلاً مش هيفتح الشيت.

## الملخص الشهري والتصدير

من **Time Tracking → Monthly Summary** اختَر السنة والشهر لعرض ملخص الساعات المعتمدة، مع تصدير
**Excel / PDF / Print**. الساعات المعتمدة بس هي اللي بتظهر هنا. المدير بيشوف **مشاريعه بس** والمهندسين
المتعيّنين عليها — مش ساعات مشاريع مديرين تانيين.

![الملخص الشهري](../../screenshots/admin/monthly-summary.png)

## الأجور مش بتظهر في التايم شيت

تتبع الوقت موديول **ساعات**، مش فلوس. مفيش أي مبالغ بتظهر للمهندس ولا للمدير في أي شاشة من شاشاته —
لا في شبكة الأسبوع ولا في الملخص الشهري. تبويب **Payroll preview** في الملخص الشهري بيظهر لمن عنده
**payroll.view** أو **employees.view_salary** (المديرين مش بيتمنحوا مفاتيح رواتب، فمش هيشوفوا أرقام
EGP). تفاصيل الأجر الكاملة مكانها موديول [الرواتب](../features/payroll.md).

مراجعة الفريق والملخص الشهري وتقرير تتبع الوقت بتظهر بعد المنح من **Settings → Access**. شبكة **My timesheets**
بتفضل متاحة لأي حد له سجل موظف وموديول التايم شيت شغال.

<!-- LANG:EN -->

# Timesheets (Time Tracking)

The most‑used module. Engineers log weekly hours in a fast, Excel‑like grid, submit them for
approval; a manager/admin reviews and approves; approved hours then feed payroll and reports.

## For the engineer: logging hours

Open **My timesheets** from the sidebar. You see **only your own weeks** — each week is a card showing total hours and status
(Draft / Submitted / Approved). Team review lives on **Timesheets** (the review queue), not here.

![My timesheets](../../screenshots/engineer/timesheets-list.png)

Click **Open this week** (or any card) to open the week grid:

![Weekly timesheet grid](../../screenshots/engineer/timesheet-grid.png)

1. Click **Add project row** for a project, or **Add non‑billable** for a category not billed to a
   client (meetings, training…).
2. Type **total hours** into the day cells (**Sunday → Saturday**) as **hours and minutes** — e.g. `6:30` or `6 30`. The **Total** column and **Day total** row compute automatically. The **OT** column is hours above **Hours per day** (Work Rules) across every row that day, plus **all weekend hours**. **Payroll** still uses the monthly hour commitment, not this daily split.
3. From **Add hours** or when splitting time across tasks, use the **h** and **m** fields (whole hours and minutes).
4. Excel‑style keyboard nav: **Tab** moves right, **Enter** down, **Shift+Enter** up.
5. It auto‑saves ~2s after you stop typing (**All changes saved**), or click **Save draft**.
6. When done, click **Submit** to send for approval. After submitting you can't edit unless the
   manager sends it back.

> Default deadline: **Sunday 9:15 AM**; each week runs Sunday → Saturday.

## For the manager/admin: review & approval

Open **Timesheets** (the review queue) — it shows for people granted **timesheets.view**. Three KPI cards sit above the filters: **Total hours** (working
+ overtime), **Hours by status** (draft / submitted / approved hours, including overtime in each
bucket), and **Review** (sheet counts). For a manager those cards and the table count **hours on
projects they lead**, not the engineer's full week on other PMs' work. When a project filter is
active, hours narrow to that project. **Hours / OT** on the list and week grid use the **daily**
split (hours-per-day cap + all weekend hours). **Payroll** still classifies overtime by the
**monthly** hour commitment.

![Timesheet review queue](../../screenshots/admin/timesheets-review.png)

- Filters: year, month, status, project, engineer, and week range. The project and engineer lists have a search box. A manager's project list is **only projects they lead**. A project filter narrows the rows **and** the Hours / OT columns to that project only. Without a project filter, a manager still sees hours on their led projects only (not stored week totals).
- Click the eye icon to open a week's timesheet, then **Approve** or **Reject / Send back** (with a reason). On the review grid a manager sees **only rows for projects they lead**.
- Managers see engineers staffed on projects they lead, and only weeks that have hours on those projects; admins see everyone.

## Timesheet notifications

Every step of the approval cycle sends a notification (it lands in the bell, with a short chime):

- When an engineer hits **Submit** → the **project managers of the projects they are staffed on**
  are notified, along with **every admin**. The notification shows who filed it, the week and the
  total hours; clicking it opens the sheet straight in the review queue.
- When a manager/admin **approves** → the **engineer** is told their week was approved, and by whom.
- When a manager/admin **rejects / sends back** → the **engineer** is told, **with the reason**, and
  clicking it opens the week ready to edit and resubmit.

Two things worth knowing:

- A manager submitting **their own** week is not asked to review it — they can never approve their
  own sheet anyway.
- A manager who does **not** lead any of that employee's projects is not notified, because their
  own review queue could not open the sheet.

## Monthly summary & export

From **Time Tracking → Monthly Summary**, pick a year and month to see approved‑hours totals, with
**Excel / PDF / Print** export. Only approved timesheets appear here. A manager sees **only projects
they lead** and engineers staffed on those projects — not hours logged on other PMs' work.

![Monthly summary](../../screenshots/admin/monthly-summary.png)

## Pay is not shown in Time Tracking

Time Tracking is an **hours** module, not a money one. No amounts appear for an engineer or a
manager on any of its screens — not on the week grid, not in the monthly summary. The
**Payroll preview** tab in the monthly summary shows for people with **payroll.view** or
**employees.view_salary** (managers never receive payroll keys, so they still never see EGP here).
Full pay detail lives in the [Payroll](../features/payroll.md) module.

Team review, monthly summary, and time-tracking reporting appear after a grant on **Settings →
Access**. **My timesheets** stays available to anyone with an employee record while the module flag
is on.
