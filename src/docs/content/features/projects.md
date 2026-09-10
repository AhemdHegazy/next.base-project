---
slug: projects
group: features
order: 2
icon: folder-kanban
title_ar: "إدارة المشاريع"
title_en: "Project Management"
feature_flag: projects
roles: [admin, manager, accountant, user]
---

<!-- LANG:AR -->

# إدارة المشاريع

المشاريع هي العمود الفقري اللي بترتبط بيه الساعات والفوترة. كل مشروع ليه **كود**، **عميل**، **خدمة**،
**قطاع** (Concrete / Technical…)، و**حالة**.

![قائمة المشاريع](../../screenshots/admin/projects-list.png)

## عرض وفلترة المشاريع

- ابحث بالكود أو الاسم أو العميل.
- فلاتر: الحالة، القطاع، العميل، الخدمة، ومديرو المشروع (واحد أو أكثر — المشروع يظهر لو أي مدير مختار موجود في قائمة مديري المشروع).
- الحالات: **Active** (نشط)، **On Hold** (متوقف)، **Completed** (مكتمل)، **Archived** (مؤرشف).
- لو ساعات المشروع تخطّت التقدير بيظهر تنبيه أحمر مثل **«Over by 30.0h»**.

## إضافة أو تعديل مشروع (أدمن)

اضغط **Add project**، واملأ السنة والإصدار والقطاع والاسم والعميل والخدمة والتقديرات (ساعات/تكلفة/عقد).
المدير يقدر يشوف تفاصيل المشروع لكن الإنشاء والتعديل للأدمن.

> قائمة **Assigned team** بتعرض الموظفين النشطين اللي عندهم حساب دخول بدور **مهندس (user)**
> أو **مدير (manager)**، وكل صف بيوضّح دوره. الأدمن والمحاسبين مش بيظهروا فيها، وكمان الموظفين
> اللي لسه من غير حساب دخول — لازم تعمل للموظف حساب من صفحة الموظفين الأول عشان يقدر يتخصص
> للمشروع ويسجّل ساعات.
>
> المديرين بيظهروا في القائمة عشان تقدر تخلّي مدير مسؤول عن مهمة في المشروع — تخصيص المهام
> و RACI بيقروا من فريق المشروع، فالمدير لازم يكون في الفريق الأول.
>
> القائمة دي بتبقى على مستوى الشركة كلها للأدمن وللمدير — المدير بيختار فريق مشروعه من أي
> مهندس أو مدير، مش بس اللي تابعينه إداريًا (بعكس صفحة الموظفين اللي بتفضل متقيّدة بنطاقه).
>
> السعر المتوقّع بيتحسب من **متوسّط سعر الساعة لكل أعضاء الفريق المخصّص**. فلو ضيفت مدير للفريق
> السعر المتوقّع بيتغيّر — بيزيد عادةً لأن سعر ساعة المدير أعلى من سعر ساعة المهندس، وبيقلّ لو سعر
> ساعته لسه مش متسجّل. يعني السعر المتوقّع للمشروع ممكن يتغيّر لما تغيّر الفريق، مش بس لما تغيّر
> التقدير.

### المدير لما ينشئ مشروع

المدير يقدر ينشئ مشروع وبيبقى هو **مدير المشروع** تلقائيًا (مش هيقدر يحطّ مدير تاني)، وحقول
السعر والتقديرات الإدارية بتفضل للأدمن بس. المدير يقدر يختار **محاسب واحد أو أكثر** وقت الإنشاء
بس؛ بعد كده تغيير المحاسبين بيبقى للأدمن لوحده، فالحقل مش بيظهر في صفحة التعديل. كل محاسب
متخصص للمشروع بيشوفه في لوحة التحكم ويقدر يتعامل مع فوترته ومدفوعاته.

### كود المشروع

الكود بيتولّد تلقائيًا بالشكل **السنة-القطاعالإصدار-الاسم**:

| السنة | كود القطاع | الإصدار | اسم المشروع | الكود الناتج |
| ---- | --------- | ------ | ---------- | ----------- |
| 2026 | C | 01 | Bis villa | `2026-C01-BIS VILLA` |
| 2026 | INT | 02 | New Administrative Capital | `2026-INT02-NEW ADMINISTRATIVE CAPITAL` |

- **السنة** بتقبل رقمين أو أربعة (`26` أو `2026`) — بتظهر في الكود زي ما كتبتها بالظبط.
- **الإصدار** رقم من 1 لـ 99، بيتكتب دايمًا برقمين وبيلتصق بكود القطاع من غير شرطة (2 → `02`).
- **الاسم** بيتحوّل لحروف كبيرة والمسافات بتفضل زي ما هي — الشرطة بتفصل بين أجزاء الكود بس ومش بتدخل جوّه الاسم (`BIS VILLA` مش `BIS-VILLA`).

الكود بيتحدّث مع كل تغيير في الحقول دي، لكن تقدر تعدّله بإيدك في أي وقت — أول ما تكتب فيه بيقف
التوليد التلقائي. الكود لازم يكون فريد.

### قاعدة عدم التكرار: العميل + القطاع + الإصدار + السنة

مينفعش يبقى عندك مشروعين شغّالين بنفس **العميل** و**القطاع** و**الإصدار** و**السنة** مع بعض. لو
حاولت، بتظهر رسالة:

> A project with this sector, version and year already exists for the selected client.

المهم إن الأربع حقول لازم يتكرروا كلهم مع بعض. يعني نفس العميل يقدر عادي ياخد نفس القطاع ونفس
الإصدار في **سنة مختلفة** — ده مشروع جديد مش تكرار:

| العميل | القطاع | الإصدار | السنة | النتيجة |
| ----- | ----- | ------ | ---- | ------ |
| Bis | C | 05 | 2026 | المشروع الأصلي |
| Bis | C | 05 | 2027 | ✅ مقبول — السنة مختلفة |
| Bis | C | 06 | 2026 | ✅ مقبول — الإصدار مختلف |
| Bis | C | 05 | 2026 | ❌ مرفوض — الأربعة زي بعض |

- المشاريع اللي من غير عميل بتتعامل كأنها مجموعة واحدة، وكذلك المشاريع اللي من غير سنة.
- المشاريع المحذوفة مش بتحجز التركيبة — تقدر تستخدمها تاني.
- القاعدة دي غير قاعدة الكود الفريد: ممكن التركيبة تعدّي والكود يترفض لو متكرر، والعكس.

> المشاريع اللي اتعملت قبل إضافة حقل الإصدار بيبقى الإصدار فيها فاضي، ولازم تختار قيمة أول مرة تعدّل
> المشروع. أكواد المشاريع القديمة بتفضل زي ما هي ومش بتتولّد من تاني.

## تبويبات صفحة تفاصيل المشروع

لما تفتح مشروع، فوق بتلاقي ملخص مالي وكروت (قيمة العقد، المدفوع، المتبقي، الساعات المُرسلة + المعتمدة مقابل التقدير)،
وتحتها **ستة تبويبات**:

**Overview (نظرة عامة)** — بيانات المشروع الأساسية (العميل، الخدمة، القطاع، الحالة، الدفعة القادمة)
والفريق (مدير المشروع وأعضاء الفريق المخصصين).

![نظرة عامة على المشروع](../../screenshots/admin/project-overview.png)

**Files (الملفات)** — رفع وإدارة ملفات المشروع (PDF/صور/أوفيس/ZIP حتى 25 ميجا). الأدمن يختار من نموذج المشروع **مين يقدر يرفع ملفات** بالاسم (مديرين ومحاسبين معيّنين). وقت الرفع تختار **أشخاص معيّنين** من مديري المشروع ومحاسبيه، ومش تقدر تشيل نفسك من القائمة. **أي أدمن** بيشوف كل الملفات ويقدر يضيف أو يشيل وصول أي حد. اللي رفع الملف يقدر يضيف أو يشيل وصول الآخرين على ملفاته فقط. لو الملف ظاهر لك لأن اسمك عليه وأنت مش اللي رفعته، بتنزّله من غير ما تشوف مين كمان عنده وصول. المحاسب يشوف تبويب الملفات على مشاريعه ويقدر يرفع (لو متاح له) أو يطلب حذف.

![ملفات المشروع](../../screenshots/admin/project-files.png)

**Payments (المدفوعات)** — تقدّم السداد، الدفعة القادمة، وسجل الدفعات. الدفعات تُنشأ تلقائيًا كمسودة عند إنشاء فاتورة.

![مدفوعات المشروع](../../screenshots/admin/project-payments.png)

**Hours (الساعات)** — الساعات المقدّرة مقابل المسجّلة (مُرسلة + معتمدة)، فلترة بالتاريخ، والساعات لكل عضو فريق مع الحالة (Submitted / Approved) وإجمالي كل حالة.

![ساعات المشروع](../../screenshots/admin/project-hours.png)

**Tasks (المهام)** — مهام هذا المشروع فقط + إنشاء مهمة.

![مهام المشروع](../../screenshots/admin/project-tasks.png)

**Invoices (الفواتير)** — فواتير المشروع، فلاتر (المعالجة الضريبية/الحالة/التاريخ)، وإنشاء فاتورة.
إنشاء فاتورة يسجّل تلقائيًا **دفعة مسودة** مربوطة بها. تعليم الفاتورة **Paid** بيعلّم الدفعة **collected**، وتعليم الدفعة collected بيعلّم الفاتورة Paid.
الأدمن يقدر يحذف أي فاتورة (مسودة أو مُرسلة أو مدفوعة أو ملغاة) من أيقونة سلة المهملات بعد التأكيد.
الدفعات المرتبطة تفضل على المشروع لكن بتتنفصل عن الفاتورة المحذوفة.
لما الأدمن أو المحاسب يبعت الفاتورة بالإيميل، المرسل الظاهر للعميل هو **حساب اللي ضغط إرسال** (الاسم والإيميل)، وممكن العميل يردّ عليه على نفس العنوان.

![فواتير المشروع](../../screenshots/admin/project-invoices.png)

## العملاء

المشاريع بتتربط بعملاء من صفحة **Clients** (الاسم، النوع: Owner/Contractor/Developer، الحالة).

![قائمة العملاء](../../screenshots/admin/clients-list.png)

## حسب الدور

- **الأدمن**: تحكم كامل في المشاريع والعملاء والخدمات، ويحدّد مين يقدر يرفع ملفات على كل مشروع. أي أدمن يقدر يغيّر مين يشوف كل ملف.
- **المدير**: يشوف ويتابع المشاريع اللي بيديرها، ويرفع ملفات لو الأدمن فعّل له الرفع. على الملفات اللي رفعها يقدر يضيف أو يشيل وصول الآخرين (مش نفسه). على ملفات غيره ينزّل من غير قائمة الوصول.
- **المحاسب**: يشوف المشاريع المرتبطة بالفوترة فقط (صفحة **My projects**)، بما فيها تبويب الملفات للملفات الظاهرة له بالاسم. نفس قواعد الوصول: يتحكم في ملفات اللي رفعها فقط، ومش يشوف قائمة الوصول على ملفات غيره. **التكلفة الفعلية** و**Actual Price** (وقوائم/تنبيهات تجاوز التكلفة) صلاحية منفصلة **projects.view_actual_cost** من Settings → Access — من غيرها العقد والتحصيل والسعر المتوقع يفضلوا ظاهرين.
- **المهندس**: يشوف المشاريع المخصصة له (عرض). ملفات المشروع المقيّدة مش بتظهر للمهندس.

<!-- LANG:EN -->

# Project Management

Projects are the backbone that hours and invoicing attach to. Each project has a **code**,
**client**, **service**, **sector** (Concrete / Technical…), and a **status**.

![Projects list](../../screenshots/admin/projects-list.png)

## Viewing & filtering projects

- Search by code, name, or client.
- Filters: status, sector, client, service, and project managers (one or many — a project matches if any selected manager is on its Project Managers list).
- Statuses: **Active**, **On Hold**, **Completed**, **Archived**.
- If a project's hours exceed its estimate, a red badge such as **“Over by 30.0h”** appears.

## Adding or editing a project (admin)

Click **Add project** and fill in year, version, sector, name, client, service, and estimates
(hours / cost / contract). Managers can view project detail, but creating and editing is admin‑only.

> The **Assigned team** picker lists active employees who have a login account with the
> **engineer (user)** or **manager** role, and tags each row with its role. Admins and
> accountants never appear there, and neither do employees without a login — create the
> account from the Employees page first so they can be put on the roster and log hours.
>
> Managers appear in the list so a manager can be made responsible for a task on the
> project: task assignment and RACI both draw from the project team, so a manager has to be
> on the team first.
>
> That list is company-wide for admins and managers alike: a manager staffs their project
> from any engineer or manager in the firm, not only their own direct reports (the Employees
> page stays scoped).
>
> Expected price is computed from the **average hourly rate of everyone on the assigned team**.
> Adding a manager therefore changes it — usually upward, since managers bill at a higher rate than
> engineers, but downward if that manager's hourly rate has not been set yet. So a project's expected
> price can move when you change the team, not only when you change the estimate.

### When a manager creates a project

A manager can create a project and automatically becomes its **project manager** — they can't assign
someone else — while the contract prices and the admin hours estimate stay admin-only. A manager may
choose **one or more accountants** at create time; reassigning them afterwards is admin-only, so the
field is not shown on the edit screen. Every assigned accountant sees the project on their dashboard
and can handle its invoicing and payments.

### The project code

The code is generated automatically as **Year-SectorVersion-Name**:

| Year | Sector code | Version | Project name | Generated code |
| ---- | ----------- | ------- | ------------ | -------------- |
| 2026 | C | 01 | Bis villa | `2026-C01-BIS VILLA` |
| 2026 | INT | 02 | New Administrative Capital | `2026-INT02-NEW ADMINISTRATIVE CAPITAL` |

- **Year** accepts two or four digits (`26` or `2026`) and appears in the code exactly as typed.
- **Version** is a number from 1 to 99, always written as two digits and joined to the sector code
  with no hyphen (2 → `02`).
- **Name** is uppercased with its spaces preserved — the hyphen only separates the code's segments,
  so it never appears inside the name (`BIS VILLA`, not `BIS-VILLA`). Multiple spaces collapse to one
  and leading/trailing spaces are trimmed.

The code refreshes as you change any of those fields, but you can always override it by hand —
typing in the code field stops the auto‑generation. Codes must be unique.

### Duplicate rule: client + sector + version + year

Two live projects may not share the same **client**, **sector**, **version** and **year** all at
once. Trying to save one shows:

> A project with this sector, version and year already exists for the selected client.

All four have to match for it to count as a duplicate. The same client can happily re-run the same
sector and version in a **different year** — that is a new project, not a duplicate:

| Client | Sector | Version | Year | Result |
| ------ | ------ | ------- | ---- | ------ |
| Bis | C | 05 | 2026 | The original project |
| Bis | C | 05 | 2027 | ✅ Accepted — different year |
| Bis | C | 06 | 2026 | ✅ Accepted — different version |
| Bis | C | 05 | 2026 | ❌ Rejected — all four match |

- Projects with no client are treated as one bucket, and so are projects with no year.
- Deleted projects do not reserve a combination — it becomes free again.
- This is separate from the unique-code rule: a combination can pass while the code is rejected as a
  duplicate, and the other way round.

> Projects created before the version field existed have a blank version, and you must pick one the
> first time you edit them. Their existing codes are left untouched and are never regenerated.

## Project detail tabs

When you open a project, the top shows a finance summary and cards (contract value, paid, remaining,
submitted + approved hours vs. estimate), and below them are **six tabs**:

**Overview** — core project data (client, service, sector, status, next payment) and the Team
(project manager and assigned team).

![Project overview](../../screenshots/admin/project-overview.png)

**Files** — upload and manage project files (PDF/images/Office/ZIP up to 25 MB). On the project form, admin picks **who can add files** by name (assigned managers and accountants). When uploading, pick **specific people** from this project's managers and accountants; you cannot remove yourself from that list. **Any admin** always sees every file and can add or remove anyone's access. The uploader can add or remove others on files they uploaded, and cannot drop themselves. If a file is visible to you only because you were named, you can download it but you do not see who else has access. Accountants get a Files tab on assigned projects and can upload (when granted) or request deletion.

![Project files](../../screenshots/admin/project-files.png)

**Payments** — payment progress, next payment, and payment history. Payments are created automatically as drafts when you issue an invoice.

![Project payments](../../screenshots/admin/project-payments.png)

**Hours** — estimated vs. logged hours (submitted + approved), filter by date, and hours per team member with status plus submitted / approved / grand totals.

![Project hours](../../screenshots/admin/project-hours.png)

**Tasks** — tasks scoped to this project + create a task.

![Project tasks](../../screenshots/admin/project-tasks.png)

**Invoices** — the project's invoices, filters (tax treatment/status/date), and create an invoice.
Creating an invoice always records a linked **draft payment**. Marking the invoice **Paid** marks that payment collected, and marking the payment collected marks the invoice Paid.
Admins can delete any invoice (draft, sent, paid, or cancelled) via the trash icon after confirmation.
Linked payments stay on the project but are unlinked from the deleted invoice.
When an admin or accountant emails an invoice, the client sees the **logged-in sender** (name and email) as From / Reply-To.

![Project invoices](../../screenshots/admin/project-invoices.png)

## Clients

Projects link to clients from the **Clients** page (name, type: Owner/Contractor/Developer, status).

![Clients list](../../screenshots/admin/clients-list.png)

## By role

- **Admin**: full control of projects, clients, and services, including who may upload files on each project. Any admin can change who sees each file.
- **Manager**: views and tracks the projects they manage, and can upload files when the admin granted them upload access. On files they uploaded they can add or remove others (not themselves). On files they did not upload they can download but do not see the access list.
- **Accountant**: sees only projects linked to invoicing (the **My projects** page), including a Files tab for files named as visible to them. Same access rules: they control viewers only on files they uploaded, and never see the access list on someone else's file. **Actual cost** and **Actual Price** (and cost-vs-estimate lists/alerts) are a separate **projects.view_actual_cost** grant on Settings → Access — without it they still see contract, collected, and expected price.
- **Engineer**: sees projects assigned to them (view). Restricted project files are not shown to engineers.
