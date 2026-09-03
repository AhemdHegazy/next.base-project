---
slug: overview
group: general
order: 1
icon: book-open
title_ar: "نظرة عامة على النظام"
title_en: "System Overview"
roles: [admin, manager, accountant, user]
---

<!-- LANG:AR -->

# نظرة عامة على نظام Rigid ERP

**Rigid ERP** هو النظام الداخلي لشركة **Rigid Engineering Consultants** (استشارات التصميم الإنشائي
والمعدني). النظام بيحل محل ملفات الإكسل اللي كانت الشركة بتدير بيها التايم شيت الأسبوعي، الرواتب الشهرية،
والمشاريع — كل ده بقى في منظومة ويب واحدة.

## الموديولات الأساسية

| الموديول | بيعمل إيه |
|----------|-----------|
| **إدارة الموظفين** | دليل الموظفين، الأقسام، المناصب، وأنواع التوظيف. |
| **تتبع الوقت (التايم شيت)** | إدخال ساعات أسبوعي بشبكة سريعة زي الإكسل + مراجعة واعتماد المدير + ملخص شهري. |
| **المهام (Tasks / RACI)** | لوحة كانبان للمهام مع تحديد المسؤوليات (Responsible / Accountable / Consulted / Informed). |
| **المشاريع** | المشاريع والعملاء والخدمات، وربط ساعات العمل بالمشروع الصحيح. |
| **الرواتب** | توليد قسايم رواتب شهرية (أساسي + أوفر تايم) من التايم شيت المعتمد. |
| **التقارير** | تقارير تتبع الوقت والفوترة + لوحات تحكم لكل دور. |
| **الإعدادات** | تشغيل/إيقاف الموديولات (Feature Flags) وقواعد العمل (ساعات اليوم، أيام الشهر، مضاعف الأوفر تايم). |

![لوحة تحكم الأدمن](../../screenshots/admin/dashboard.png)

## مين بيستخدم النظام؟

النظام فيه **أربعة أدوار**: **الأدمن** (المالك/الموارد البشرية)، **المدير** (قائد المشروع)،
**المحاسب** (الفوترة والرواتب)، و**المهندس** (الموظف). كل دور بيشوف ما يخصه فقط — التفاصيل في صفحة
«الأدوار والصلاحيات».

## العملة والوقت

- كل المبالغ بالجنيه المصري (**EGP**) وبتتخزن كأعداد صحيحة (قروش) عشان الدقة.
- أسبوع العمل من **الأحد للسبت**، وموعد تسليم التايم شيت الافتراضي **الأحد 9:15 صباحًا**.

<!-- LANG:EN -->

# Rigid ERP — System Overview

**Rigid ERP** is the in‑house system for **Rigid Engineering Consultants** (a structural / steel
design consultancy). It replaces the Excel files the office used for weekly timesheets, monthly
payroll, and project tracking with a single web system.

## Core modules

| Module | What it does |
|--------|--------------|
| **Employee Management** | Employee directory, departments, positions, employment types. |
| **Time Tracking (Timesheets)** | Fast, Excel‑like weekly hour entry + manager review/approval + monthly summary. |
| **Tasks (RACI)** | Kanban task board with Responsible / Accountable / Consulted / Informed roles. |
| **Projects** | Projects, clients, services, and attributing logged hours to the right project. |
| **Payroll** | Monthly salary slips (basic + overtime) generated from approved timesheets. |
| **Reports** | Time‑tracking and invoicing reports + per‑role dashboards. |
| **Settings** | Turn modules on/off (feature flags) and set work rules (hours/day, days/month, OT multiplier). |

![Admin dashboard](../../screenshots/admin/dashboard.png)

## Who uses it?

The system has **four roles**: **Admin** (owner / HR), **Manager** (project lead), **Accountant**
(invoicing & payroll), and **Engineer** (staff). Each role sees only what concerns them — see
“Roles & Access”.

## Money & time

- All amounts are in Egyptian Pounds (**EGP**), stored as integers (piasters) for precision.
- The work week runs **Sunday → Saturday**; the default timesheet deadline is **Sunday 9:15 AM**.
