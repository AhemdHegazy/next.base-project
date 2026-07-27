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

الحضور والإجازات (والقسايم) بيظهروا كتبويبات في **ملفك الشخصي** (My profile) بمجرد تفعيل الموديول
وإطلاق الميزة؛ لو التبويب باهت (Coming soon) فالموديول لسه بيتجهّز.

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

Attendance and Leave (and payslips) show up as tabs on your **My profile** page once the module is
enabled and shipped; a dimmed tab (“Coming soon”) means that module is still being finished.

![Profile tabs](../../screenshots/engineer/profile.png)

## By role

- **Admin**: views and manages everyone's attendance and leave.
- **Manager**: approves the team's leave and tracks their attendance.
- **Engineer**: logs attendance, requests leave, and sees their balance.

> Note: if an admin turns the module off in **Settings → Modules**, the tab and pages disappear and
> existing data is preserved.
