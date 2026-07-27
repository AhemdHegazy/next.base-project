---
slug: employees
group: features
order: 6
icon: users
title_ar: "إدارة الموظفين"
title_en: "Employee Management"
feature_flag: employees
roles: [admin, manager, user]
---

<!-- LANG:AR -->

# إدارة الموظفين

الدليل المركزي لكل الموظفين — وكل موديول تاني (تايم شيت، رواتب، مهام) بيربط بياناته بموظف من هنا.
ده موديول **أساسي (Core)** مينفعش يتقفل.

![قائمة الموظفين](../../screenshots/admin/employees-list.png)

## القائمة والفلاتر

- ابحث بالاسم أو الكود.
- فلاتر: القسم، الحالة، نوع التوظيف، الدور.
- الجدول بيعرض: الكود، الاسم، القسم، المنصب، تاريخ التعيين، والحالة (Active…).
- **Export** لتصدير القائمة، و**Add employee** لإضافة موظف (أدمن).

## ملف الموظف

اضغط على موظف لفتح ملفه: بيانات التوظيف (القسم، المنصب، تاريخ الالتحاق، النوع، الأساسي)، وبيانات
التواصل، و«Reports to». المهندس بيشوف نفس الملف لنفسه من **My profile** مع تبويبات (My information،
Security، Timesheets…).

![ملف المهندس](../../screenshots/engineer/profile.png)

## تبويبات ملف الموظف

ملف الموظف مقسّم **تبويبات**:

**Information (المعلومات)** — بيانات التوظيف (القسم، المنصب، تاريخ التعيين، النوع، الراتب الأساسي)
والتواصل (الهاتف، الرقم القومي، «Reports to»، وحالة حساب الدخول).

![معلومات الموظف](../../screenshots/admin/employee-information.png)

**Projects (المشاريع)** — المشاريع المخصصة للموظف (كود/اسم/عميل/خدمة/نوع/حالة).

![مشاريع الموظف](../../screenshots/admin/employee-projects.png)

**Tasks (المهام)** — المهام المكلّف بيها الموظف.

![مهام الموظف](../../screenshots/admin/employee-tasks.png)

**Timesheets (التايم شيت)** — التايم شيت الأسبوعي للموظف (اضغط صف لفتح الشبكة الكاملة).

![تايم شيت الموظف](../../screenshots/admin/employee-timesheets.png)

**Salary (الراتب)** — معاينة راتب **للقراءة فقط** لشهر أو فترة مخصصة (مش بتنشئ قسيمة راتب فعلية).

![راتب الموظف](../../screenshots/admin/employee-salary.png)

> تبويبات **Leave** و**Documents** بتفضل باهتة (معطّلة) لحد ما موديولها يتفعّل.

## الجداول المرجعية (أدمن)

من الإعدادات: **Departments** (الأقسام)، **Positions** (المناصب)، **Employment types** (أنواع
التوظيف) — دي بتغذّي قوائم اختيار ملف الموظف.

## حسب الدور

- **الأدمن**: تحكم كامل في الموظفين والجداول المرجعية.
- **المدير**: يشوف موظفي فريقه.
- **المهندس**: يشوف/يعدّل ملفه الشخصي فقط.

<!-- LANG:EN -->

# Employee Management

The central directory of everyone — every other module (timesheets, payroll, tasks) links its data
to an employee here. This is a **Core** module and can't be disabled.

![Employees list](../../screenshots/admin/employees-list.png)

## List & filters

- Search by name or code.
- Filters: department, status, employment type, role.
- The table shows: code, name, department, position, hire date, and status (Active…).
- **Export** exports the list; **Add employee** adds a new one (admin).

## Employee profile

Click an employee to open their profile: employment (department, position, join date, type, basic
salary), contact details, and “Reports to”. Engineers see the same profile for themselves under
**My profile** with tabs (My information, Security, Timesheets…).

![Engineer profile](../../screenshots/engineer/profile.png)

## Employee profile tabs

The employee profile is split into **tabs**:

**Information** — employment (department, position, hire date, type, basic salary) and contact (phone,
national ID, “Reports to”, and login-account status).

![Employee information](../../screenshots/admin/employee-information.png)

**Projects** — projects assigned to the employee (code/name/client/service/kind/status).

![Employee projects](../../screenshots/admin/employee-projects.png)

**Tasks** — tasks assigned to the employee.

![Employee tasks](../../screenshots/admin/employee-tasks.png)

**Timesheets** — the employee's weekly timesheets (click a row to open the full grid).

![Employee timesheets](../../screenshots/admin/employee-timesheets.png)

**Salary** — a **read-only** salary preview for a month or custom range (does not create a payroll slip).

![Employee salary](../../screenshots/admin/employee-salary.png)

> The **Leave** and **Documents** tabs stay dimmed (disabled) until those modules ship.

## Reference tables (admin)

From settings: **Departments**, **Positions**, and **Employment types** — these feed the dropdowns on
the employee profile.

## By role

- **Admin**: full control of employees and reference tables.
- **Manager**: sees their team members.
- **Engineer**: views/edits only their own profile.
