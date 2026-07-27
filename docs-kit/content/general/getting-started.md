---
slug: getting-started
group: general
order: 2
icon: log-in
title_ar: "البداية وتسجيل الدخول"
title_en: "Getting Started & Signing In"
roles: [admin, manager, accountant, user]
---

<!-- LANG:AR -->

# البداية وتسجيل الدخول

للنظام **مدخلان** لتسجيل الدخول:

## 1) دخول الموظفين — `/auth`

المدير، المحاسب، والمهندس بيدخلوا من صفحة **«Welcome back»** على `/auth`.

![دخول الموظفين](../../screenshots/shared/staff-login.png)

- اكتب البريد الإلكتروني وكلمة المرور واضغط **Sign in**.
- نسيت كلمة المرور؟ اضغط **Forgot password?**.
- النظام بيوجّهك تلقائيًا للوحة الدور بتاعك بعد الدخول.

## 2) دخول الأدمن — `/admin/login`

الأدمن ليه مدخل منفصل ومحمي على `/admin/login`.

![دخول الأدمن](../../screenshots/shared/admin-login.png)

## بعد الدخول: التنقّل

- **القائمة الجانبية** على الشمال بتتغير حسب دورك وبتعرض بس الموديولات المفعّلة.
- **شريط المسار (Breadcrumb)** فوق بيوضّح مكانك.
- زر **الثيم** (☾) بيبدّل بين الوضع الفاتح والداكن.
- **زر تبديل اللغة** داخل صفحات `/docs` بيبدّل بين العربي والإنجليزي (الافتراضي عربي).

## البحث داخل الدوكيومنتيشن

فيه **بحث عام** أعلى صفحات `/docs` بيدوّر في كل الصفحات (عربي/إنجليزي)، وبحث **مخصص للدور**
داخل دوكيومنتيشن دورك. اكتب أي كلمة (مثلاً «تايم شيت» أو «payroll») والنتائج بتظهر فورًا.

<!-- LANG:EN -->

# Getting Started & Signing In

The system has **two sign‑in entry points**:

## 1) Staff sign‑in — `/auth`

Managers, accountants, and engineers sign in from the **“Welcome back”** page at `/auth`.

![Staff sign-in](../../screenshots/shared/staff-login.png)

- Enter your email and password, then click **Sign in**.
- Forgot your password? Click **Forgot password?**.
- After signing in you're routed automatically to your role's landing page.

## 2) Admin sign‑in — `/admin/login`

Admins have a separate, protected entry point at `/admin/login`.

![Admin sign-in](../../screenshots/shared/admin-login.png)

## After signing in: navigating

- The **sidebar** on the left changes with your role and lists only the **enabled** modules.
- The **breadcrumb** at the top shows where you are.
- The **theme** button (☾) toggles light / dark mode.
- The **language toggle** inside `/docs` switches Arabic ↔ English (Arabic by default).

## Searching the docs

There's a **global search** at the top of `/docs` that spans every page (Arabic + English), plus a
**role‑scoped search** inside your role's docs. Type any term (e.g. “timesheet” or “رواتب”) and
results appear instantly.
