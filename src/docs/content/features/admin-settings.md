---
slug: admin-settings
group: features
order: 8
icon: settings
title_ar: "الإعدادات (للأدمن)"
title_en: "Settings (Admin)"
roles: [admin]
---

<!-- LANG:AR -->

# الإعدادات (للأدمن)

## تشغيل/إيقاف الموديولات (Feature Flags)

من **Settings → Modules** يقدر الأدمن يشغّل أو يوقف أي موديول **من غير برمجة أو إعادة نشر**.

![مفاتيح تشغيل الموديولات](../../screenshots/admin/settings-modules.png)

- لما توقف موديول: بيختفي من القائمة الجانبية، وصفحاته بتوجّه لصفحة «معطّل»، والـ API بيرجّع
  `503 FEATURE_DISABLED` — **والبيانات القديمة بتتحفظ**.
- ترجّع تشغّله في أي وقت وكل حاجة بترجع من غير Refresh.
- بعض الموديولات **أساسية (Required)** زي **Employee Management** ومينفعش تتقفل.

## قواعد العمل (Work Rules)

من **Settings → Work Rules** بتتحدّد أرقام بتغذّي حساب الرواتب:

![قواعد العمل](../../screenshots/admin/settings-work-rules.png)

- **Hours per day** — ساعات اليوم القياسية (الافتراضي المصري 8).
- **Working days per month** — أيام الشهر (22 لأسبوع أحد–خميس، 26 لأسبوع ستة أيام).
- **Overtime multiplier** — مضاعف الأوفر تايم (مثلاً 1.5).
- **Weekend** — أيام نهاية الأسبوع (الافتراضي الجمعة + السبت). بتتشال من عدّ أيام العمل،
  لكن الساعات المسجلة فيها **عادية** زي أي يوم لحد ما التزام الشهر يكتمل.
- **ساعات العطلة الرسمية** — أي ساعة تتسجّل في عطلة رسمية تقع على يوم عمل تتحسب **أوفر تايم**
  بمضاعف الأوفر تايم، وبتملأ التزام الشهر كمان (الشغل في العطلة مش معناه إن الساعات هتتطلب بعدين).
  العطلة اللي تقع على يوم ويكند بتتعامل زي أي جمعة.

### فترة الرواتب لكل شهر

تحت قسم **Payroll** في نفس الصفحة فيه **قائمة السنة** و**12 شهر**. اختر أي شهر تشوف:

- **فترة الشهر** وعدد **أيام العمل** فيه (بعد استبعاد نهاية الأسبوع والإجازات الرسمية).
- **قائمة العطلات** في الشهر بالاسم والتاريخ — والعطلة اللي تقع على ويكند متعلّمة.
- **Full-time month hours** و**Part-time month hours** — الالتزام اللي لازم يكتمل قبل أي أوفر تايم.
- **أمثلة حساب الراتب** بأرقام الشهر ده نفسه (Full-time / Part-time / Freelance).

الشهر الحالي متعلّم بوسم **Now**. الالتزام بيختلف من شهر لشهر لأن عدد أيام العمل بيختلف — عشان
كده الأوفر تايم بيتحسب **لكل شهر لوحده**.

> العطلات الرسمية بتسري حتى لو موديول الإجازات مقفول — تقدر تشوفها هنا، والتعديل من
> **Leave → Public holidays** بس لما الموديول يكون شغال.

> التغيير بيسري على تشغيل الرواتب الجديد فقط — **مش بأثر رجعي** على الشهور المعتمدة.

## الصلاحيات (Access)

من **Settings → Access** الأدمن الأساسي (أول حساب أدمن في النظام) بيحدد مين يفتح الرواتب، تقارير
الفوترة، مراجعة التايم شيت، الملخص الشهري، تقرير تتبع الوقت، ودليل الموظفين، وتكلفة المشروع الفعلية
للمحاسبين (التكلفة الفعلية و Actual Price). بعد الترقية مباشرة،
**هو بس** اللي بيشوف الصفحات دي — لازم تختار الناس من هنا قبل ما الباقي يسجّل دخول.

- الأدمن الأساسي عنده كل الصلاحيات ومينفعش يتشال.
- المدير والمحاسب بعد المنح لسه مقيدين بنطاقهم (مشاريع المدير / مشاريع المحاسب).
- مفاتيح الموديولات (Modules) لسه بتخفي الموديول كله عن الكل.

## جداول مرجعية أخرى

الأدمن كمان بيدير: العملات، الحسابات البنكية، وهوية الفاتورة (Invoicing)، بالإضافة للأقسام والمناصب
والخدمات وأنواع المشاريع والدول.

<!-- LANG:EN -->

# Settings (Admin)

## Module on/off (feature flags)

From **Settings → Modules**, an admin can turn any module on or off **without code or a redeploy**.

![Module feature flags](../../screenshots/admin/settings-modules.png)

- When you turn a module off: it disappears from the sidebar, its pages redirect to a “disabled”
  page, and the API returns `503 FEATURE_DISABLED` — **existing data is preserved**.
- Turn it back on any time and everything returns without a refresh.
- Some modules are **Required** (e.g. **Employee Management**) and can't be disabled.

## Work rules

From **Settings → Work Rules**, set the numbers that feed payroll:

![Work rules](../../screenshots/admin/settings-work-rules.png)

- **Hours per day** — standard working day (Egyptian default 8).
- **Working days per month** — 22 for a Sun–Thu week, 26 for a six‑day week.
- **Overtime multiplier** — the OT multiplier (e.g. 1.5).
- **Weekend** — the weekend days (Egyptian default Friday + Saturday). They are excluded
  from the working-day count, but hours logged on them are **regular** like any other day
  until the month's commitment is filled.
- **Public-holiday hours** — every hour logged on a public holiday that falls on a working
  day is **overtime** at the OT multiplier, and it still fills the month's commitment
  (working the holiday never means owing the hours back later). A holiday that lands on a
  weekend day behaves like any Friday.

### Payroll period per month

Under **Payroll** on the same page there is a **year dropdown** and the **twelve months**.
Pick any month to see:

- its **period** and **working days** (weekends and public holidays excluded),
- the **holiday list** for that month, by name and date — weekend-landing holidays are marked,
- **Full-time month hours** and **Part-time month hours** — the commitment that must be
  filled before any hour is overtime,
- **worked salary examples** using that month's own figures (full-time, part-time, and
  freelance / contract).

The current month is tagged **Now**. The commitment changes month to month because the
number of working days does — which is why overtime is counted **per month**.

> Public holidays still apply if the Leave module is off — you can see them here, but
> adding or editing them lives under **Leave → Public holidays** and needs that module on.

> Changes apply to new payroll runs only — **not retroactively** to approved months.

## Access

From **Settings → Access**, the primary admin (the oldest admin account) chooses who may open
payroll, invoicing reporting, timesheet review, monthly summary, time-tracking reporting, the
employee directory, and (for accountants) actual cost and actual price on projects. Right after deploy, **only that
account** sees those pages — grant people here before others sign in.

- The primary admin always has every capability and cannot be removed.
- A granted manager or accountant is still scoped (led projects / assigned projects).
- Module feature flags still hide a whole module for everyone.

## Other reference tables

Admins also manage: currencies, bank accounts, and invoice branding (Invoicing), plus departments,
positions, services, project kinds, and countries.
