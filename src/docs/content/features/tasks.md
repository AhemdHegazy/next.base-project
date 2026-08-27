---
slug: tasks
group: features
order: 3
icon: list-checks
title_ar: "إدارة المهام (Tasks / RACI)"
title_en: "Task Management (RACI)"
feature_flag: tasks
roles: [admin, manager, user]
---

<!-- LANG:AR -->

# إدارة المهام (RACI)

لوحة **كانبان** لتنظيم المهام على المشاريع، مع تحديد المسؤوليات بنموذج **RACI**:
**R**esponsible (المنفّذ)، **A**ccountable (المسؤول)، **C**onsulted (مستشار)، **I**nformed (على علم).

![لوحة المهام](../../screenshots/admin/tasks-board.png)

## الأعمدة والحالات

المهام بتتحرك بين أعمدة: **To Do** → **In Progress** → **Submitted** → **Completed**. كل عمود
بيعرض عدد المهام اللي فيه.

من **Task Statuses** الأدمن يحدّد لكل حالة إيه المطلوب قبل ما المهمة تدخلها: أي أدوار RACI
(Responsible / Accountable / Consulted / Informed) وتاريخ الاستحقاق. لو الحالة محتاجة Responsible
مثلاً، إنشاء المهمة أو نقلها للحالة دي مش هينفع من غير تعيين Responsible.

ومن نفس الصفحة يقدر يشغّل أو يطفّي **عرض شارة المتأخر** لكل حالة. لو الشارة مطفّية
(زي Completed افتراضيًا)، المهام في العمود ده مش هتظهر عليها Overdue / Today حتى لو تاريخ
الاستحقاق عدّى أو هو النهارده — في الكانبان والقائمة وتفاصيل المهمة وجرس التذكير لكل الأدوار.

## سلسلة RACI (تسليم المهمة بالترتيب)

المهمة بتتنقّل بين أدوار RACI بالترتيب ده:

**Responsible → Accountable → Consulted → Informed**

أي دور مفيهوش حد متعيّن **بيتخطّى**. يعني لو المهمة فيها R و A و I بس، السلسلة بتبقى
R → A → I. ولو فيها R و I بس، بتبقى R → I.

- عند **إنشاء المهمة** بيتبعت إشعار **لأول دور موجود في السلسلة بس** — باقي الأدوار
  هيوصلهم إشعار لما المهمة توصلهم فعلاً.
- نقل المهمة لحالة **مكتملة (Completed)** معناه **«أنا خلّصت جزئي»**، مش «المهمة خلصت».
- لو الدور فيه **أكتر من شخص**، لازم **كلهم** يعلّموا إنهم خلّصوا قبل ما المهمة تتسلّم
  للدور اللي بعده. لحد ما ده يحصل، المهمة بتفضل في **To Do** عند اللي لسه ما خلّصش،
  ومكتوب لك «في انتظار (عدد) من الزملاء».
- ساعة التسليم، المهمة بترجع **To Do** عند الدور الجديد، وبتظهر **Completed** لصاحب
  الدور اللي خلّص للتو.
- في آخر السلسلة، بيتبعت إشعار لكل **الأدمن** و**منشئ المهمة**، والمهمة بتتقفل فعليًا.

في تبويب **RACI** هتلاقي مخطط السلسلة: الأدوار المتخطّاة مشطوبة، والدور الحالي مميّز،
وجنب كل شخص علامة ✓ لما يخلّص جزئه.

![سلسلة RACI](../../screenshots/admin/tasks-raci-chain.png)

## مين يقدر يغيّر الحالة

- أصحاب **الدور الحالي** في السلسلة.
- **الأدمن**.
- **مدير المشروع** صاحب المشروع.

أي حد تاني (دور لسه ما جاش دوره، أو دور خلّص خلاص) بيشوف المهمة لكن القائمة عنده
**معطّلة** والكارت مش بيتسحب على لوحة الكانبان.

## كارت المهمة

كل كارت بيوضّح: العنوان والوصف، المشروع والعميل (Chips)، **PM** (مدير المشروع)، الأشخاص المكلّفين،
شارة دورك في المهمة (مثلاً «Assigned to you · Responsible»)، وعدد التعليقات.

## الفلاتر والعروض

- ابحث بالعنوان/الوصف، وفلتر بالحالة، العميل، المشروع، المهندس، وتاريخ الاستحقاق.
- المهام بتترتب بتاريخ الاستحقاق (الأقرب أولاً). في الكانبان تقدر تسحب الكارت عشان تغيّر ترتيبه أو حالته.
- بدّل بين العروض: قائمة / شبكة / كانبان / حسب الشخص.
- اضغط **New Task** لإنشاء مهمة (أدمن/مدير).

## طرق العرض

بدّل بين العروض من الأزرار فوق يسار اللوحة:

**Kanban (كانبان)** — الافتراضي، أعمدة حسب الحالة (زي الصورة فوق).

**List (قائمة)** — جدول: Title / Project / Client / Status / Due / Assignees / PM، وكل صف بيتوسّع.

![عرض القائمة للمهام](../../screenshots/admin/tasks-list.png)

**By person (حسب الشخص)** — عمود لكل موظف بيعرض مهامه، مفيد لموازنة التحميل بين الفريق.

![عرض المهام حسب الشخص](../../screenshots/admin/tasks-people.png)

## تفاصيل المهمة (تبويبات)

اضغط أي مهمة لفتح **لوحة التفاصيل** على اليمين، وفيها تبويبات:

**Details** — الوصف وتغيير الحالة، مع المشروع والمُبلِّغ (Reporter).

![تفاصيل المهمة](../../screenshots/admin/task-detail-details.png)

**RACI** — المسؤوليات: Responsible / Accountable / Consulted / Informed، وفوقها
مخطط السلسلة اللي بيوضّح المهمة واقفة عند مين دلوقتي ومين خلّص جزئه.

![RACI المهمة](../../screenshots/admin/task-detail-raci.png)

**Hours** — إجمالي الساعات المسجّلة على المهمة وتفاصيلها.

![ساعات المهمة](../../screenshots/admin/task-detail-hours.png)

**Comments** — سلسلة التعليقات مع منشن (@) للأشخاص.

![تعليقات المهمة](../../screenshots/admin/task-detail-comments.png)

**Files** — مرفقات المهمة ورفع ملف.

![مرفقات المهمة](../../screenshots/admin/task-detail-files.png)

## التعليقات والإشارات (Mentions)

- أي **تعليق** على المهمة بيوصل إشعار لكل المعيّنين في RACI + منشئ المهمة (ما عدا كاتب التعليق).
- لو عملت **منشن** لحد بـ `@`، الشخص ده بيوصله إشعار **«ذكرك في…»** بدل إشعار التعليق
  العادي — إشعار واحد بس، مش اتنين.
- الضغط على إشعار تعليق أو منشن بيفتح المهمة على تبويب **Comments** مباشرة، وبيوقف على
  التعليق نفسه.

## الإشعارات

- **جرس الإشعارات** موجود دلوقتي في الهيدر **لكل الأدوار**، بما فيهم المهندس والمحاسب.
- بيتحدّث كل **15 ثانية** وبيشغّل **صوت قصير** مع أي إشعار جديد.
- تقدر **تكتم الصوت** من قائمة الجرس، والإعداد بيتحفظ على المتصفح بتاعك.
- الصوت بيشتغل بعد أول ضغطة في الصفحة (سياسة المتصفحات)، ومع الصوت بيظهر تنبيه مكتوب
  كمان — فلو الصوت مكتوم أو متعطّل مش هتفوتك حاجة.
- الإشعارات بتفضل شغّالة حتى لو موديول المهام متقفل.

![جرس الإشعارات](../../screenshots/engineer/notification-bell.png)

## حسب الدور

- **الأدمن**: كل المهام في كل المشاريع.
- **المدير**: مهام المشاريع اللي بيديرها، وبينشئ ويكلّف. عند إنشاء مهمة، اختيار العميل
  بيعرض **كل مشاريع العميل** مش بس المشاريع اللي بيديرها.
- **المهندس**: **My tasks** — المهام المكلّف بيها فقط. هيوصلك إشعار لما يجي دورك،
  وبعد ما تخلّص جزئك المهمة بتظهر لك **Completed** حتى لو لسه شغّالة عند حد تاني.

![مهام المهندس](../../screenshots/engineer/tasks-board.png)

<!-- LANG:EN -->

# Task Management (RACI)

A **Kanban** board for organising tasks across projects, with responsibilities assigned via the
**RACI** model: **R**esponsible, **A**ccountable, **C**onsulted, **I**nformed.

![Tasks board](../../screenshots/admin/tasks-board.png)

## Columns & statuses

Tasks move across columns: **To Do** → **In Progress** → **Submitted** → **Completed**. Each column
shows its task count.

From **Task Statuses**, an admin sets what each status requires before a task can use it: any RACI
roles (Responsible / Accountable / Consulted / Informed) and a due date. If a status needs a
Responsible, you cannot create a task in that status — or move one into it — until a Responsible is
assigned.

From the same page they can turn **View overdue badge when overdue** on or off per status. When it
is off (Completed starts this way), tasks in that column never show Overdue / Today — even if the
due date is today or already past — on the board, list, task detail, and reminder bell, for every
role.

## The RACI chain (sequential hand-off)

A task moves through its RACI roles in this order:

**Responsible → Accountable → Consulted → Informed**

Any role with nobody assigned is **skipped**. A task with only R, A and I runs
R → A → I; one with only R and I runs R → I.

- On **creation**, only the **first populated role** is notified. Everyone further
  down hears about the task when it actually reaches them.
- Moving a task to a **Completed** status means **"my part is done"**, not "the task
  is done".
- If a role is held by **more than one person**, **all of them** must mark their part
  complete before the task hands off. Until then it stays in **To Do** for whoever
  hasn't finished, and the person who has sees "waiting on N other assignees".
- On hand-off the task returns to **To Do** for the new role, and shows as
  **Completed** for the role that just finished.
- At the end of the chain every **admin** and the task's **creator** are notified,
  and the task really closes.

The **RACI** tab shows the chain: skipped roles are struck through, the live stage
is highlighted, and each person gets their own ✓ once they've signed off.

![RACI chain](../../screenshots/admin/tasks-raci-chain.png)

## Who can change the status

- The holders of the **current stage** in the chain.
- **Admins**.
- The **project manager** for that project.

Anyone else — a role whose turn hasn't come, or one that has already signed off —
still sees the task, but the status dropdown is **disabled** and the card cannot be
dragged on the kanban board.

## The task card

Each card shows: title & description, project and client chips, **PM** (project manager), assignees,
your RACI badge on that task (e.g. “Assigned to you · Responsible”), and a comment count.

## Filters & views

- Search by title/description; filter by status, client, project, engineer, and due date.
- Tasks are listed soonest due date first. On the Kanban board you can still drag a card to change its rank or status.
- Switch views: list / grid / Kanban / by person.
- Click **New Task** to create one (admin/manager).

## Views

Switch views from the buttons at the top-left of the board:

**Kanban** — the default, columns by status (as shown above).

**List** — a table: Title / Project / Client / Status / Due / Assignees / PM, with expandable rows.

![Tasks list view](../../screenshots/admin/tasks-list.png)

**By person** — one column per assignee showing their tasks, useful for balancing team load.

![Tasks by-person view](../../screenshots/admin/tasks-people.png)

## Task detail (tabs)

Click any task to open the **detail panel** on the right, which has tabs:

**Details** — description and status change, with project and reporter.

![Task details tab](../../screenshots/admin/task-detail-details.png)

**RACI** — responsibilities: Responsible / Accountable / Consulted / Informed,
above a chain diagram showing who the task is with now and who has signed off.

![Task RACI tab](../../screenshots/admin/task-detail-raci.png)

**Hours** — total hours logged against the task and their breakdown.

![Task hours tab](../../screenshots/admin/task-detail-hours.png)

**Comments** — the comment thread with @-mentions.

![Task comments tab](../../screenshots/admin/task-detail-comments.png)

**Files** — task attachments and file upload.

![Task files tab](../../screenshots/admin/task-detail-files.png)

## Comments & mentions

- Any **comment** on a task notifies every RACI assignee plus the task's creator,
  minus the person who wrote it.
- If you **@mention** someone, they get a **"mentioned you"** notification *instead
  of* the ordinary comment one — one bell, never two.
- Clicking a comment or mention notification opens the task straight on its
  **Comments** tab, scrolled to that comment.

## Notifications

- The **notification bell** is now in the header for **every role**, including
  engineers and accountants.
- It refreshes every **15 seconds** and plays a **short chime** for new items.
- You can **mute the chime** from the bell menu; the setting is saved per browser.
- Audio starts only after your first click on the page (a browser rule), and a
  written toast appears alongside the chime — so nothing is missed when it is muted
  or blocked.
- Notifications keep working even when the Tasks module is switched off.

![Notification bell](../../screenshots/engineer/notification-bell.png)

## By role

- **Admin**: all tasks across all projects.
- **Manager**: tasks on projects they manage; creates and assigns. When creating a
  task, picking a client lists **all of that client's projects**, not only the ones
  you lead.
- **Engineer**: **My tasks** — only tasks assigned to them. You are notified when
  it is your turn, and once your part is done the task reads as **Completed** for
  you even while it is still open for someone else.

![Engineer tasks](../../screenshots/engineer/tasks-board.png)
