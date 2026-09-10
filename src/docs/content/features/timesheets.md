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
2. اكتب **إجمالي الساعات** في خانات الأيام (**الأحد → السبت**) بصيغة **ساعات ودقائق** — مثل `6:30` أو `6 30`. عمود **Total** (للصف) بيتحسب من اللي اتكتب. فوق الشبكة ثلاث كروت: **Week total** (كل الساعات المسجّلة، أوضح كارت)، **Day hours** (العادية)، و**Overtime**. تحت الشبكة ثلاث صفوف بنفس الألوان: **Day hours** أزرق، **Overtime** كهرماني، **Day total** أخضر — ومجموع الأسبوع في عمود Total. أيقونة المعلومات جنب الاسم بتوضّح الصف. **الجمعة والسبت والعطل الرسمية والإجازة المعتمدة المدفوعة كلها إضافي في الشبكة**، وعمود اليوم مكتوب عليه Weekend أو اسم العطلة أو اسم الإجازة (بلون سماوي يفرّقه عن العطلة)، وفيه سطر تحت الجدول بيسمّي الأيام دي. أسبوع 5 أيام عمل = 40 / 20 ساعة عادي كحد أقصى، ناقص أي يوم إجازة مدفوعة (يوم إجازة كامل = سقف 32 ساعة). أسبوع قصير زي **1–5 سبتمبر** (3 أيام عمل) = 24 / 12. الإضافي في الشبكة **عرض بس** — مش بيمشي على تقارير المراجعة ولا الرواتب.
3. من **Add hours** أو عند تقسيم الساعات على مهام، استخدم خانتي **س** و**د** (ساعات ودقائق).
4. التنقّل بالكيبورد زي الإكسل: **Tab** يمين، **Enter** تحت، **Shift+Enter** فوق.
5. الحفظ تلقائي بعد ثانيتين من التوقف عن الكتابة (**All changes saved**)، أو اضغط **Save draft**.
6. لما تخلص اضغط **Submit**، وبعدين اختار **لحد إمتى** بتسلّم:
   - **Through today** — لحد النهاردة (الاختيار الافتراضي والأسبوع لسه شغّال).
   - **All of it** — الشيت كله.
   - **A specific date** — تاريخ تختاره بنفسك.

   الأيام لحد التاريخ اللي اخترته بتتقفل للمراجعة، **وأي يوم بعده يفضل مفتوح تسجّل فيه عادي**
   وتسلّمه لوحده بعدين.
7. ألوان الأيام في الشبكة بتوضّح حالة كل يوم:
   - **أخضر** = معتمد، وداخل الرواتب — مش هيتغيّر.
   - **أصفر (شريط أعلى العمود)** = متسلّم ومستني مديرك.
   - **كهرماني (عمود العطلة)** = عطلة رسمية (ساعات اليوم ده كلها OT في الشبكة؛ الاسم ظاهر في رأس العمود وتحت الجدول).
   - **سماوي (عمود الإجازة)** = إجازة معتمدة (مدفوعة أو غير مدفوعة). اليوم ده لسه تقدر تسجّل فيه؛ الساعات المسجّلة إضافي وما بتملّاش التزام الشهر. الإجازة المدفوعة بتقلّل الالتزام (مثال: شهر 170 ساعة − 3 أيام × 8 = **146**؛ لو سجّلت 146 على باقي أيام العمل تاخد الراتب الأساسي كامل، وأي ساعة فوق 146 إضافي).
   - **عمود Weekend** = الجمعة أو السبت من Work Rules.
   - **عادي (من غير لون)** = مفتوح لك تكتب فيه.

> الموعد الافتراضي للتسليم: **الأحد 9:15 صباحًا**، وكل أسبوع من الأحد للسبت —
> مقسوم عند نهاية كل شهر.

> **الأسبوع اللي بيقع بين شهرين بيبقى شيتين:** أسبوع **30 أغسطس – 5 سبتمبر** بتلاقيه
> متقسّم لوحده: شيت **30–31 أغسطس** (يومين) وشيت **1–5 سبتمبر** (5 أيام)، كل واحد بحالته
> وزرار **Submit** بتاعه. يعني تقدر تقفل أغسطس وتسلّمه والرواتب تمشي في ميعادها،
> وشيت سبتمبر يفضل مفتوح تكمّله عادي. الساعات بتتحسب دايمًا على **الشهر اللي اشتغلتها فيه فعلًا**.

## للمدير/الأدمن: المراجعة والاعتماد

افتح **Timesheets** (طابور المراجعة) — يظهر لمن اتمنح **timesheets.view**. فوق فيه ثلاث بطاقات: **Total hours** (ساعات العمل + الإضافي على **التزام الشهر**: أيام العمل بدون الويكند والعطل × ساعات اليوم، ناقص الإجازة المدفوعة المعتمدة — نفس قاعدة الرواتب)، **Hours by status**، و**Review**. أعمدة **Hours / OT** في الجدول تحت البطاقات **أسبوعية**: سقف الأسبوع = أيام العمل في الشيت × ساعات اليوم، ناقص أيام الإجازة المدفوعة. مثال أسبوع 40 ساعة ولو المهندس اشتغل 48 → Hours 40 و OT 8؛ يوم إجازة واحد يخلي السقف 32؛ ولو اشتغل 30 حتى لو يوم فيه 10 ساعات → Hours 30 و OT 0. البطاقات والجدول مش لازم يجمعوا لنفس الرقم. للمدير البطاقات والجدول بيعرضوا **ساعات مشاريعك بس**.

![طابور مراجعة التايم شيت](../../screenshots/admin/timesheets-review.png)

- فلاتر: السنة، الشهر، الحالة، المشروع، المهندس، وفترة الأسبوع. قوائم المشروع والمهندس فيها صندوق بحث. قائمة المشروع للمدير فيها **المشاريع اللي بيقودها بس**. فلتر المهندس شغّال لوحده: تقدر تختار مهندس من غير ما تختار مشروع، والقائمة ساعتها فيها كل الموظفين اللي مسموح لك تشوفهم (المدير بيشوف مهندسي مشاريعه بس). أول ما تختار مشروع، القائمة بتضيق على فريق المشروع ده، ولو المهندس المختار مش من فريقه بيتشال الاختيار. فلتر المشروع بيضيّق الصفوف **وساعات العمود** لمشروع المختار بس. من غير فلتر مشروع، المدير بيشوف ساعات مشاريعه مجمّعة.
- اضغط أيقونة العين لفتح تايم شيت الأسبوع ثم **Approve** (اعتماد) أو **Reject / Send back** (إرجاع مع سبب). المدير في شاشة المراجعة بيشوف **صفوف مشاريعه بس**.
- **الاعتماد والإرجاع بيشتغلوا على المدى المتسلّم، مش على الأسبوع كله.** لو المهندس سلّم لحد
  الأربعاء، الاعتماد بيقفل لحد الأربعاء بس، وباقي الأسبوع يفضل مع المهندس يكمّله ويسلّمه لوحده.
  نافذة الاعتماد بتوضّح المدى وعدد ساعاته بالظبط. والإرجاع بيفتح **المدى اللي تحت المراجعة بس** —
  أي حاجة معتمدة قبل كده بتفضل معتمدة.
- **Reopen** — لو المدى اتقفل بالغلط (تاريخ متسلّم غلط مثلًا)، افتح الأسبوع واضغط **Reopen**،
  اختار التاريخ اللي عايز تفتح منه واكتب السبب. الساعات مش بتتمسح، بترجع قابلة للتعديل بس،
  والمهندس بيوصله إشعار. مش مسموح تعمل Reopen لأسبوعك أنت.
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
2. Type **total hours** into the day cells (**Sunday → Saturday**) as **hours and minutes** — e.g. `6:30` or `6 30`. The row **Total** follows what you typed. Above the grid, three cards: **Week total** (everything logged, the strongest card), **Day hours** (regular), and **Overtime**. Under the grid, three matching footer rows — **Day hours** in blue, **Overtime** in amber, **Day total** in green — with the week sum in the Total column. An info icon next to each label explains the row. **Friday, Saturday, public holidays, and approved paid leave are all overtime on the grid.** Those columns are labeled Weekend, the holiday name, or the leave type (sky tint, distinct from holidays), and a line under the grid lists them. A 5-working-day week caps regular at 40h / 20h, minus any paid leave day (one full leave day → 32h cap). A short week like **1–5 Sep** (3 working days) caps at 24h / 12h. Grid overtime is **display only** — it does not feed the review-list reports or payroll.
3. From **Add hours** or when splitting time across tasks, use the **h** and **m** fields (whole hours and minutes).
4. Excel‑style keyboard nav: **Tab** moves right, **Enter** down, **Shift+Enter** up.
5. It auto‑saves ~2s after you stop typing (**All changes saved**), or click **Save draft**.
6. When done, click **Submit**, then pick **how far** you're submitting:
   - **Through today** — the default while the week is still running.
   - **All of it** — the whole sheet.
   - **A specific date** — pick your own cut-off.

   Days up to your cut-off lock while your manager reviews them. **Everything after it stays
   yours** — keep logging hours and submit them separately later.
7. The day colours in the grid tell you where each day stands:
   - **Green** = approved and feeding payroll — settled.
   - **Amber bar** (column header) = submitted, waiting on your manager.
   - **Amber wash** (holiday column) = a public holiday (every hour that day is OT on the grid; the name shows in the column header and under the grid).
   - **Sky wash** (leave column) = approved leave (paid or unpaid). Cells stay editable; hours logged that day are overtime and do not fill the month. Paid leave also shrinks the monthly commitment (example: a 170h month − 3 days × 8h = **146h**; log 146h on the remaining working days and base salary is paid in full; hours above 146 are overtime).
   - **Weekend column** = Friday or Saturday from Work Rules.
   - **Plain** = open for you to edit.

> Default deadline: **Sunday 9:15 AM**; each week runs Sunday → Saturday, split at every
> month end.

> **A week that crosses a month is two sheets.** The week **30 Aug – 5 Sep** arrives already
> split: a **30–31 Aug** sheet (2 days) and a **1–5 Sep** sheet (5 days), each with its own status
> and its own **Submit**. So August can be submitted, approved and paid on time while the
> September sheet stays open for you to finish. A sheet never spans two months, and hours always
> count toward the month they were **actually worked in**.

## For the manager/admin: review & approval

Open **Timesheets** (the review queue) — it shows for people granted **timesheets.view**. Three KPI cards sit above the filters: **Total hours** splits **working vs overtime against the monthly commitment** (working days excluding weekends and public holidays × hours per day, less approved paid leave — the same rule **Payroll** pays on), **Hours by status**, and **Review**. The **Hours / OT** columns in the table below are **weekly**: the week's cap is working days in that sheet × hours per day, minus approved paid leave days. Example: 48h in a 40h week → 40 Hours + 8 OT; one leave day in that week → 32h cap; 30h in a 40h week even with a 10h day → 30 Hours + 0 OT. The cards and the table are not supposed to add up to the same OT. For a manager those cards and the table count **hours on projects they lead**.

![Timesheet review queue](../../screenshots/admin/timesheets-review.png)

- Filters: year, month, status, project, engineer, and week range. The project and engineer lists have a search box. A manager's project list is **only projects they lead**. The engineer filter stands on its own: pick an engineer without picking a project and the list offers every employee you're allowed to see (a manager only sees engineers on their led projects). Picking a project then narrows that list to the project's roster, and drops the selected engineer if they aren't on it. A project filter narrows the rows **and** the Hours / OT columns to that project only. Without a project filter, a manager still sees hours on their led projects only (not stored week totals).
- Click the eye icon to open a week's timesheet, then **Approve** or **Reject / Send back** (with a reason). On the review grid a manager sees **only rows for projects they lead**.
- **Approve and send-back act on the submitted range, not the whole week.** If the engineer
  submitted through Wednesday, approving locks only through Wednesday — the rest of the week stays
  with them to finish and submit separately. The approve dialog names the exact range and its
  hours. Sending back reopens **only the range under review**; anything already approved stays
  approved.
- **Reopen** — if a range was locked by mistake (a mis-picked cut-off, say), open the week and
  click **Reopen**, choose the date to reopen from, and give a reason. No hours are deleted, they
  just become editable again, and the engineer is notified. You can't reopen your own week.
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
