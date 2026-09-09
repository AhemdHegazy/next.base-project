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
5. المدير المباشر (أو الأدمن) يستلم إشعارًا ويقرر: **اعتماد** (تُخصم الأيام)، **رفض** (يُحرَّر الحجز،
   مع ذكر السبب)، أو **طلب تعديل** (يرجع الطلب للموظف يعدّله ويعيد إرساله).
6. الإجازة المعتمدة لا تُلغى مباشرة — الموظف **يطلب الإلغاء** والمدير يوافق فيُرَدّ الرصيد، أو يرفض
   فتبقى الإجازة قائمة.

## الحالات

`pending` → معلّق، `modification_requested` → مطلوب تعديل، `resubmitted` → أُعيد إرساله،
`approved` → معتمد، `rejected` → مرفوض، `cancelled` → ملغي،
`cancellation_requested` → طلب إلغاء لإجازة معتمدة.

## الأرصدة

لكل موظف رصيد سنوي لكل نوع إجازة: **المخصص + المرحَّل + التسويات − المستخدم − المعلّق = المتاح**.
الأدمن يوزّع الأرصدة سنويًا (فرديًا أو **توزيع جماعي** حسب القيمة الافتراضية للنوع)، وأي تعديل يدوي
يتطلب **سببًا** ويُسجَّل في سجل تدقيق ويُخطَر به الموظف.

## تقويم الفريق

تقويم شهري يعرض إجازات الفريق بالألوان حسب النوع مع العطلات الرسمية. **الخصوصية محفوظة**: زملاؤك
يرون فقط أنك في إجازة (النوع والتواريخ) — لا الأسباب ولا المرفقات. المهندس يرى قسمه، والمدير فريقه،
والأدمن الجميع.

## حسب الدور

- **الأدمن**: كل الطلبات + إدارة الأنواع والأرصدة والعطلات الرسمية + تصدير Excel. لا يعتمد طلباته
  بنفسه أبدًا.
- **المدير**: طلبات فريقه (المرؤوسون المباشرون + أعضاء مشاريعه) — اعتماد/رفض/طلب تعديل — بجانب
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
5. The direct manager (or an admin) is notified and decides: **Approve** (days are deducted),
   **Reject** (the hold is released; a reason is required), or **Request changes** (the request goes
   back to the employee to edit and resubmit).
6. Approved leave is never silently deleted — the employee **requests cancellation**; a reviewer
   approves it (the balance is restored) or rejects it (the leave stands).

## Statuses

`pending`, `modification_requested`, `resubmitted`, `approved`, `rejected`, `cancelled`, and
`cancellation_requested` (an approved leave awaiting a cancellation decision).

## Balances

One row per employee, leave type, and year:
**allocated + carried-forward + adjustments − used − pending = available**.
Admins allocate yearly (individually or via **bulk allocation** from each type's default), and every
manual edit requires a **reason**, lands in an audit log, and notifies the employee.

## Team calendar

A month view of the team's leave, color-coded by type, with public holidays marked. **Privacy is
preserved**: colleagues only see that you're away (type + dates) — never reasons or attachments.
Engineers see their department, managers their team, admins everyone.

## By role

- **Admin**: every request + managing leave types, balances, and public holidays + Excel export.
  Never approves their own requests.
- **Manager**: their team's requests (direct reports + project members) — approve / reject / request
  changes — plus their own personal leave under **My leave**.
- **Engineer**: requests and tracks their own leave, sees their balances and the department calendar.

> If an admin turns the module off in **Settings → Modules**, every leave page disappears and all
> data is preserved until it's re-enabled.
>
> Adding or removing a public holiday moves payroll commitments and timesheet overtime. Seeded
> movable dates (Eid holidays, Sham El-Nessim, Mawlid, Islamic New Year) are **estimates** to
> confirm against the Official Gazette each year.
