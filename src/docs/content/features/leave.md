---
slug: leave
group: features
order: 8
icon: calendar-off
title_ar: "إدارة الإجازات"
title_en: "Leave Management"
feature_flag: leave
roles: [admin, manager, user]
---

<!-- LANG:AR -->

# إدارة الإجازات

موديول متكامل لطلب الإجازات واعتمادها: **أنواع إجازات قابلة للتهيئة**، **أرصدة سنوية لكل موظف**،
**طلب ذاتي من الموظف**، **اعتماد من المدير أو الأدمن**، **تقويم إجازات للفريق**، وسجل كامل لكل خطوة.

## رحلة الطلب

1. المهندس يفتح **إجازاتي** (My Leave) ويضغط **طلب إجازة**.
2. يختار نوع الإجازة والتواريخ (مع خيار **نصف يوم** في أول أو آخر يوم إذا كان النوع يسمح)، ويكتب
   السبب، ويرفق مستندًا إذا كان النوع يتطلبه (مثل الإجازة المرضية).
3. النظام يحسب **أيام العمل فقط** — الويكند (حسب إعدادات قواعد العمل) والعطلات الرسمية لا تُحتسب —
   ويعرض الرصيد المتاح وما سيتبقى بعد الاعتماد.
4. عند الإرسال تُحجز الأيام كـ **معلّقة (Pending)** من الرصيد حتى لا يتجاوز مجموع الطلبات المفتوحة
   الرصيد المتاح.
5. مدير المشروع (أو الأدمن) يستلم إشعارًا ويقرر: **اعتماد** (تُخصم الأيام)، **رفض** (يُحرَّر الحجز،
   مع ذكر السبب)، أو **طلب تعديل** (يرجع الطلب للموظف يعدّله ويعيد إرساله).
6. الإجازة المعتمدة لا تُلغى مباشرة — الموظف **يطلب الإلغاء** والمدير يوافق فيُرَدّ الرصيد، أو يرفض
   فتبقى الإجازة قائمة.

## الحالات

`pending` → معلّق، `modification_requested` → مطلوب تعديل، `resubmitted` → أُعيد إرساله،
`approved` → معتمد، `rejected` → مرفوض، `cancelled` → ملغي،
`cancellation_requested` → طلب إلغاء لإجازة معتمدة.

## الإشعارات والتنبيهات

- **عند إرسال طلب** (أو إعادة إرساله، أو طلب إلغاء إجازة معتمدة): يصل إشعار إلى **كل أدمن نشط**
  وإلى **مديري المشاريع التي يعمل عليها الموظف**. صلاحية المراجعة تتبع قيادة المشروع، لا التسلسل
  الإداري.
- **عند القرار** (اعتماد، رفض، طلب تعديل، البتّ في طلب إلغاء، تعديل رصيد): يصل إشعار إلى **صاحب
  الطلب** نفسه.
- كل الإشعارات تظهر في **الجرس** أعلى الصفحة، والضغط على الإشعار يفتح الطلب مباشرة.
- في القائمة الجانبية تظهر **نقطة حمراء** على مجموعة **الإجازات**، و**عدد أحمر** بجوار
  **الاعتمادات** يوضح كم طلبًا ينتظر قرارك أنت. العدد مضبوط على نطاقك: لا يشمل طلباتك الشخصية
  (لا أحد يعتمد لنفسه)، والمدير يرى فريقه فقط. ينخفض العدد فور اتخاذ القرار.

## الأرصدة

لكل موظف رصيد سنوي لكل نوع إجازة: **المخصص + المرحَّل + التسويات − المستخدم − المعلّق = المتاح**.
الأدمن يوزّع الأرصدة سنويًا (فرديًا من **تخصيص لموظف** — قائمة **حسابات المستخدمين** قابلة للبحث وبتاج الدور
مهندس/مدير/محاسب/أدمن، نفس الناس في صفحة المستخدمين — أو **توزيع جماعي**: كل الموظفين النشطين، أو أشخاص محددين من قائمة متعددة
(مهندسون ومديرون ومحاسبون وأدمن) مع بحث، مع إمكانية تعديل المخصص والمرحَّل والتسوية على الصفوف
الجديدة فقط)، وأي تعديل يدوي يتطلب **سببًا** ويُسجَّل في سجل تدقيق ويُخطَر به الموظف.

## تقويم الفريق

تقويم شهري يعرض إجازات الفريق بالألوان حسب النوع مع العطلات الرسمية. **الخصوصية محفوظة**: زملاؤك
يرون فقط أنك في إجازة (النوع والتواريخ) — لا الأسباب ولا المرفقات. المهندس يرى قسمه، والمدير فريقه،
والأدمن الجميع.

## الإجازة والرواتب / التايم شيت

إجازة **مدفوعة معتمدة** (أو `cancellation_requested` لحد ما الإلغاء يعتمد) بتقلّل التزام ساعات الشهر: أيام العمل × 8 ناقص أيام الإجازة. مثال: شهر **170** ساعة − 3 أيام × 8 = **146**. لو سجّلت 146 ساعة على باقي أيام العمل تاخد **الراتب الأساسي كامل**؛ الساعات فوق 146 إضافي. الإجازة غير المدفوعة ما بتقلّلش الالتزام. الشبكة بتعلّم عمود اليوم كإجازة؛ الخلايا تفضل قابلة للتعديل، وأي ساعة تتسجّل في يوم إجازة كامل تُحسب إضافي وما بتملّاش الـ 146.

## حسب الدور

- **الأدمن**: كل الطلبات + إدارة الأنواع والأرصدة والعطلات الرسمية + تصدير Excel. لا يعتمد طلباته
  بنفسه أبدًا.
- **المدير**: طلبات فريقه (أعضاء المشاريع التي يقودها) — اعتماد/رفض/طلب تعديل — بجانب
  إجازاته الشخصية من **إجازاتي**.
- **المهندس**: يطلب ويتابع إجازاته ويشوف رصيده وتقويم قسمه.

> لو الأدمن قفل الموديول من **الإعدادات → Modules** تختفي كل صفحات الإجازات ويُحفظ كل شيء كما هو
> لحين إعادة التفعيل.
>
> إضافة أو حذف عطلة رسمية بيحرّك التزام الرواتب وأوفر تايم التايم شيت. التواريخ المتحركة المُبذورة
> (الأعياد الهجرية وشم النسيم) **تقديرات** تتأكد كل سنة من الجريدة الرسمية.

<!-- LANG:EN -->

# Leave Management

A complete request-and-approval workflow: **configurable leave types**, **per-employee yearly
balances**, **self-service requests**, **manager / admin approval**, a **team leave calendar**, and a
full audit history for every step.

## The request journey

1. An engineer opens **My Leave** and clicks **Request leave**.
2. They pick the leave type and dates (with **half-day** options on the first/last day when the type
   allows it), write a reason, and attach a document when the type requires one (e.g. sick leave).
3. The system counts **working days only** — weekends (from the Work Rules settings) and public
   holidays are excluded — and shows the available balance plus what would remain after approval.
4. Submitting **reserves the days as pending** on the balance, so parallel open requests can never
   jointly overspend it.
5. The project manager (or an admin) is notified and decides: **Approve** (days are deducted),
   **Reject** (the hold is released; a reason is required), or **Request changes** (the request goes
   back to the employee to edit and resubmit).
6. Approved leave is never silently deleted — the employee **requests cancellation**; a reviewer
   approves it (the balance is restored) or rejects it (the leave stands).

## Statuses

`pending`, `modification_requested`, `resubmitted`, `approved`, `rejected`, `cancelled`, and
`cancellation_requested` (an approved leave awaiting a cancellation decision).

## Notifications and alerts

- **When a request is submitted** (or resubmitted, or a cancellation is requested for approved
  leave): every **active admin** is notified, along with the **managers who lead the projects the
  employee is staffed on**. Review authority follows project leadership, not the org chart.
- **When a decision is made** (approve, reject, request changes, decide a cancellation, adjust a
  balance): the **requesting employee** is notified.
- All of these appear in the **bell** in the header, and clicking one opens the request itself.
- In the sidebar, the **Leave** group carries a **red dot** and **Approvals** carries a **red
  count** of requests waiting on your decision. The number is scoped to you: it never includes your
  own requests (nobody reviews their own), and a manager sees only their team. It drops as soon as
  you decide.

## Balances

One row per employee, leave type, and year:
**allocated + carried-forward + adjustments − used − pending = available**.
Admins allocate yearly (individually via **Allocate for employee** — the list is searchable
user accounts tagged engineer / manager / accountant / admin, the same people as **Users** — or via
**bulk allocation**: every active employee, or specific people from a searchable multi-select of
engineers, managers, accountants, and admins, with optional
allocated / carried-forward / adjustment overrides on **new** rows only), and every manual edit
requires a **reason**, lands in an audit log, and notifies the employee.

## Team calendar

A month view of the team's leave, color-coded by type, with public holidays marked. **Privacy is
preserved**: colleagues only see that you're away (type + dates) — never reasons or attachments.
Engineers see their department, managers their team, admins everyone.

## Leave, payroll, and timesheets

**Approved paid leave** (and `cancellation_requested` until a cancellation is approved) shrinks the month's hour commitment: working days × 8h minus the leave days. Example: a **170h** month − 3 days × 8h = **146h**. Log 146h on the remaining working days and **base salary is paid in full**; hours above 146 are overtime. Unpaid leave does not shrink the commitment. The timesheet grid labels those columns as leave; cells stay editable, and hours logged on a full leave day are overtime and do not fill the 146.

## By role

- **Admin**: every request + managing leave types, balances, and public holidays + Excel export.
  Never approves their own requests.
- **Manager**: their team's requests (members of the projects they lead) — approve / reject / request
  changes — plus their own personal leave under **My leave**.
- **Engineer**: requests and tracks their own leave, sees their balances and the department calendar.

> If an admin turns the module off in **Settings → Modules**, every leave page disappears and all
> data is preserved until it's re-enabled.
>
> Adding or removing a public holiday moves payroll commitments and timesheet overtime. Seeded
> movable dates (Eid holidays, Sham El-Nessim, Mawlid, Islamic New Year) are **estimates** to
> confirm against the Official Gazette each year.
