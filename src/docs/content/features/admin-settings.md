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

> التغيير بيسري على تشغيل الرواتب الجديد فقط — **مش بأثر رجعي** على الشهور المعتمدة.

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

> Changes apply to new payroll runs only — **not retroactively** to approved months.

## Other reference tables

Admins also manage: currencies, bank accounts, and invoice branding (Invoicing), plus departments,
positions, services, project kinds, and countries.
