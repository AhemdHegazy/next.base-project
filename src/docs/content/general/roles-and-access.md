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
| **المدير** `manager` | قائد المشروع | بياناته + المهندسين على المشاريع اللي بيقودها؛ بيعتمد التايم شيت والإجازات في نطاق ده. |
| **المحاسب** `accountant` | الفوترة والرواتب | المشاريع المرتبطة بالفوترة، عرض الرواتب، وتقارير الفوترة. |
| **المهندس** `user` | الموظف | بياناته هو بس — يسجّل ساعاته، يطلب إجازته، ويشوف مهامه ومشاريعه. |

## مصفوفة الوصول (مبسطة)

| الموديول | أدمن | مدير | محاسب | مهندس |
|----------|:---:|:---:|:---:|:---:|
| الموظفون | تحكم كامل | المهندسين في نطاقه (عرض) | — | ملفه فقط |
| التايم شيت | الكل + اعتماد + الأجور | مشاريعه المقودة + اعتماد (ساعات بس) | — | ساعاته + إرسال (ساعات بس) |
| المهام | الكل | مشاريعه المقودة | — | مهامه |
| المشاريع | تحكم كامل | مشاريعه المقودة | مشاريع الفوترة | المخصصة له (عرض) |
| الرواتب | توليد + اعتماد | — | عرض | قسيمته (قريبًا) |
| التقارير | الكل | نطاق مشاريعه المقودة | الفوترة | — |
| الإعدادات | تحكم كامل | — | بعض إعدادات الفوترة | — |

> ملاحظة: القائمة الجانبية والصفحات بتظهر أو تختفي تلقائيًا حسب دورك، **منح Access** (Settings → Access)،
> والموديولات المفعّلة. الأدمن الأساسي بس يقدر يغيّر المنح. لو موديول متقفل، صفحاته بتختفي والـ API بيرجّع
> `503 FEATURE_DISABLED` — من غير ما تتمسح أي بيانات.

> نطاق المدير بيتبع **قيادة المشروع مش الهيكل التنظيمي**: بياناته هو + المهندسين على المشاريع
> اللي هو مديرها (`ManagerScopeService`) — مش موظفيه اللي تابعينله في الموارد البشرية. وبرة النطاق
> ده، كل صفحات `/admin` مقفولة عليه بما فيها الرواتب.
>
> الفلوس: **الأجور** استثناء مقصود جوه نطاقه — مفيش أي مبالغ بتظهر للمدير ولا للمهندس في تتبع
> الوقت. راجع [التايم شيت](../features/timesheets.md).

## منح الوصول (Access)

الدور بيحدد **الأهلية**. الأدمن الأساسي من **Settings → Access** بيختار مين من الأدمن / المحاسبين /
المديرين يفتح كل صلاحية (رواتب، تقارير فوترة، مراجعة تايم شيت، ملخص شهري، تقرير تتبع الوقت،
الموظفين، حقول الأجر، وتكلفة المشروع الفعلية للمحاسب). من غير صف منح، الصفحة بتختفي حتى لو الدور كان يفتحها زمان.

<!-- LANG:EN -->

# Roles & Access

The system has **four roles**. Each user has exactly one role that defines what they can see and do.

| Role | Who | Sees |
|------|-----|------|
| **Admin** `admin` | Owner / HR | Everything — every module, every record. |
| **Manager** `manager` | Project lead | Own data + engineers on the projects they lead; approves timesheets & leave within that reach. |
| **Accountant** `accountant` | Invoicing & payroll | Projects linked to invoicing, payroll view, invoicing reports. |
| **Engineer** `user` | Staff member | Own data only — logs own hours, requests own leave, sees own tasks & projects. |

## Access matrix (simplified)

| Module | Admin | Manager | Accountant | Engineer |
|--------|:---:|:---:|:---:|:---:|
| Employees | Full | Engineers in reach (view) | — | Own profile |
| Timesheets | All + approve + pay | Led projects + approve (hours only) | — | Own + submit (hours only) |
| Tasks | All | Led projects | — | Own tasks |
| Projects | Full | Led projects | Invoicing projects | Assigned (view) |
| Payroll | Generate + approve | — | View | Own slip (soon) |
| Reports | All | Led-projects scope | Invoicing | — |
| Settings | Full | — | Some invoicing settings | — |

> Note: the sidebar and pages appear/disappear automatically based on your role, **Access grants**
> (Settings → Access), and which modules are enabled. Only the primary admin can change grants. If a
> module is turned off, its pages disappear and the API returns `503 FEATURE_DISABLED` — without
> deleting any data.

> A manager's reach follows **project leadership, not the org chart**: their own data plus
> engineers on the projects they lead (`ManagerScopeService`) — not the employees who report to
> them in HR. Outside that reach, every `/admin` page is off-limits, payroll included.
>
> On money: pay is a deliberate exception even inside that reach — no amounts are shown to a
> manager or an engineer anywhere in Time Tracking. See [Timesheets](../features/timesheets.md).

## Access grants

Role is the **eligibility floor**. The primary admin picks people on **Settings → Access** for each
capability (payroll, invoicing reporting, timesheet review, monthly summary, time-tracking
reporting, employees, salary fields, and actual cost on projects for accountants). Without a grant row, the page is hidden even if that role
used to see it.
