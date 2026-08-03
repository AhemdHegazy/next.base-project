---
slug: roles-and-access
group: general
order: 3
icon: shield-check
title_ar: "الأدوار والصلاحيات"
title_en: "Roles & Access"
roles: [admin, manager, accountant, user]
---

<!-- LANG:AR -->

# الأدوار والصلاحيات

النظام فيه **أربعة أدوار**. كل مستخدم بياخد دور واحد بيحدد اللي يقدر يشوفه ويعمله.

| الدور | مين | بيشوف إيه |
|-------|-----|-----------|
| **الأدمن** `admin` | المالك / الموارد البشرية | كل حاجة — كل الموديولات وكل السجلات. |
| **المدير** `manager` | قائد المشروع | بياناته + الفريق التابع له + المشاريع اللي بيديرها؛ بيعتمد التايم شيت والإجازات. |
| **المحاسب** `accountant` | الفوترة والرواتب | المشاريع المرتبطة بالفوترة، عرض الرواتب، وتقارير الفوترة. |
| **المهندس** `user` | الموظف | بياناته هو بس — يسجّل ساعاته، يطلب إجازته، ويشوف مهامه ومشاريعه. |

## مصفوفة الوصول (مبسطة)

| الموديول | أدمن | مدير | محاسب | مهندس |
|----------|:---:|:---:|:---:|:---:|
| الموظفون | تحكم كامل | فريقه (عرض) | — | ملفه فقط |
| التايم شيت | الكل + اعتماد + الأجور | الفريق + اعتماد (ساعات بس) | — | ساعاته + إرسال (ساعات بس) |
| المهام | الكل | مشاريعه | — | مهامه |
| المشاريع | تحكم كامل | مشاريعه | مشاريع الفوترة | المخصصة له (عرض) |
| الرواتب | توليد + اعتماد | — | عرض | قسيمته (قريبًا) |
| التقارير | الكل | نطاق فريقه | الفوترة | — |
| الإعدادات | تحكم كامل | — | بعض إعدادات الفوترة | — |

> ملاحظة: القائمة الجانبية والصفحات بتظهر أو تختفي تلقائيًا حسب دورك وحسب الموديولات المفعّلة.
> لو موديول متقفل، صفحاته بتختفي والـ API بيرجّع `503 FEATURE_DISABLED` — من غير ما تتمسح أي بيانات.

> الفلوس: المدير أدمن-المستوى في أغلب الموديولات، لكن **الأجور** استثناء مقصود — مفيش أي مبالغ
> بتظهر للمدير ولا للمهندس في تتبع الوقت. راجع [التايم شيت](../features/timesheets.md).

<!-- LANG:EN -->

# Roles & Access

The system has **four roles**. Each user has exactly one role that defines what they can see and do.

| Role | Who | Sees |
|------|-----|------|
| **Admin** `admin` | Owner / HR | Everything — every module, every record. |
| **Manager** `manager` | Project lead | Own data + direct reports + projects they manage; approves timesheets & leave. |
| **Accountant** `accountant` | Invoicing & payroll | Projects linked to invoicing, payroll view, invoicing reports. |
| **Engineer** `user` | Staff member | Own data only — logs own hours, requests own leave, sees own tasks & projects. |

## Access matrix (simplified)

| Module | Admin | Manager | Accountant | Engineer |
|--------|:---:|:---:|:---:|:---:|
| Employees | Full | Team (view) | — | Own profile |
| Timesheets | All + approve + pay | Team + approve (hours only) | — | Own + submit (hours only) |
| Tasks | All | Own projects | — | Own tasks |
| Projects | Full | Own projects | Invoicing projects | Assigned (view) |
| Payroll | Generate + approve | — | View | Own slip (soon) |
| Reports | All | Team scope | Invoicing | — |
| Settings | Full | — | Some invoicing settings | — |

> Note: the sidebar and pages appear/disappear automatically based on your role and which modules
> are enabled. If a module is turned off, its pages disappear and the API returns
> `503 FEATURE_DISABLED` — without deleting any data.

> On money: a manager is admin‑level across most modules, but **pay is a deliberate exception** —
> no amounts are shown to a manager or an engineer anywhere in Time Tracking. See
> [Timesheets](../features/timesheets.md).
