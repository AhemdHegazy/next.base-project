---
slug: attendance-leave
group: features
order: 7
icon: calendar-check
title_ar: "الحضور والإجازات"
title_en: "Attendance & Leave"
feature_flag: attendance
roles: [admin, manager, user]
---

<!-- LANG:AR -->

# الحضور والإجازات

موديولان مرتبطان بالموظف، كل واحد ليه مفتاح تشغيل مستقل في الإعدادات (`attendance` و`leave`).

## الحضور (Attendance)

تسجيل **الحضور والانصراف** اليومي مع تحديد **العمل من المكتب (WFO)** أو **من المنزل (WFH)** ودعم
ساعات العمل المرنة — بديل دفتر التوقيع اليدوي.

## الإجازات (Leave)

المهندس **يطلب إجازة**، والمدير (أو الأدمن) **يعتمد**، مع **تتبّع الأرصدة** والتحقق منها.

## مكانها في الواجهة

**الإجازات اتطلقت بالفعل** ومكانها القائمة الجانبية: المهندس من **My leave**، والمدير والأدمن من
مجموعة **Leave** (الطلبات، الاعتمادات، التقويم). الشرح الكامل في
[إدارة الإجازات](../features/leave.md).

**الحضور** (والقسايم) لسه بيظهروا كتبويبات في **ملفك الشخصي** (My profile)؛ التبويب الباهت
(Coming soon) معناه إن الموديول لسه بيتجهّز.

![تبويبات الملف الشخصي](../../screenshots/engineer/profile.png)

## حسب الدور

- **الأدمن**: يشوف ويدير حضور وإجازات الكل.
- **المدير**: يعتمد إجازات فريقه ويتابع حضورهم.
- **المهندس**: يسجّل حضوره ويطلب إجازاته ويشوف رصيده.

> ملاحظة: لو الأدمن قفل الموديول من **الإعدادات → Modules**، التبويب والصفحات بتختفي والبيانات القديمة
> بتتحفظ.

<!-- LANG:EN -->

# Attendance & Leave

Two employee‑linked modules, each with its own feature flag in settings (`attendance` and `leave`).

## Attendance

Daily **check‑in / check‑out** with **work‑from‑office (WFO)** or **work‑from‑home (WFH)** logging and
flexible‑hours support — the replacement for the manual sign‑in book.

## Leave

An engineer **requests leave**, a manager (or admin) **approves**, with **balance tracking** and
validation.

## Where it appears

**Leave has shipped** and lives in the sidebar: engineers under **My leave**, managers and admins
under the **Leave** group (requests, approvals, calendar). Full detail is in
[Leave Management](../features/leave.md).

**Attendance** (and payslips) still show up as tabs on your **My profile** page; a dimmed tab
(“Coming soon”) means that module is still being finished.

![Profile tabs](../../screenshots/engineer/profile.png)

## By role

- **Admin**: views and manages everyone's attendance and leave.
- **Manager**: approves the team's leave and tracks their attendance.
- **Engineer**: logs attendance, requests leave, and sees their balance.

> Note: if an admin turns the module off in **Settings → Modules**, the tab and pages disappear and
> existing data is preserved.
