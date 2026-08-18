# Student screens (طالب)

Every screen below is the signed-in student UI. The role is `student` in the router and the
database; the UI labels it **طالب**, and upgrades that label to **المعرفة بمهارات المستقبل**
once the badge is earned.

All of these render inside [`StudentLayout`](../../src/components/student/StudentLayout.tsx)
and sit behind [`StudentRouteGuard`](../../src/components/student/StudentRouteGuard.tsx),
which requires `role === 'student'`. Student routes carry **no `/student` prefix** — the
dashboard is `/dashboard`, not `/student/dashboard`. Data access goes through
[`studentApiService.ts`](../../src/services/studentApiService.ts).

The mock account throughout is **سارة أحمد القحطاني**, facilitator **محمد عبد الله**,
school **مدرسة الرياض النموذجية**.

## How activity screens work

Screens [`05`](#s05)–[`30`](#s30) are all the same route — `/journey/steps/:stepId` — rendered by
[`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx). Which component appears
depends on the activity's `type`. That resolution happens in two places, mid-migration:

| `activity.type` | Component | Resolved via |
|---|---|---|
| `attendance`, `attendance_workshop` | [`AttendanceStep`](../../src/components/journey/steps/AttendanceStep.tsx) | [`activityRegistry`](../../src/components/journey/activityRegistry.ts) → [`ActivityRenderer`](../../src/components/journey/ActivityRenderer.tsx) |
| `reflection_space` | [`ReflectionSpaceStep`](../../src/components/journey/steps/ReflectionSpaceStep.tsx) | registry |
| `knowledge_map` | [`KnowledgeMapStep`](../../src/components/journey/steps/KnowledgeMapStep.tsx) | registry |
| `guided_reading` | [`GuidedReadingStep`](../../src/components/journey/steps/GuidedReadingStep.tsx) | `StepComponent` switch in `StepViewPage` |
| `skill_plan` | [`SkillPlanStep`](../../src/components/journey/steps/SkillPlanStep.tsx) | switch |
| `community_forum` | [`CommunityForumStep`](../../src/components/journey/steps/CommunityForumStep.tsx) | switch |
| `compass` | [`CompassStep`](../../src/components/journey/steps/CompassStep.tsx) | switch |
| `assessment_pre`, `assessment_post` | [`AssessmentStep`](../../src/components/journey/steps/AssessmentStep.tsx) | switch |

Three shared endpoints back all of them:

- `GET /student/journey/steps/{stepId}` — `studentApi.journey.step()`
- `POST /student/journey/steps/{stepId}/save` — save a draft (`mode: 'draft'`)
- `POST /student/journey/steps/{stepId}/submit` — send for facilitator review

**Status vocabulary**, shown as a pill at the top-right of every activity screen:

| Pill | Meaning |
|---|---|
| `لم تبدأ` | Not started — the illustration is rendered in greyscale |
| `جارٍ` | In progress, draft saved |
| `قيد المراجعة` | Submitted, waiting on the facilitator |
| `معتمدة` | Approved — the illustration turns full-colour and the score appears |

---

<a id="s01"></a>

## 01 — Dashboard (الرئيسية)

![Student dashboard with a welcome banner, four stat tiles, a progress chart and recent approved activities](../screenshots/student/01-dashboard.png)

**Route** — `/dashboard`

**Who sees it** — `student` only. It is the post-login landing page for the role.

**Purpose** — A one-glance summary: how far along the journey the student is, how many
points they hold, who their facilitator is, and what was approved most recently.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `مرحباً بعودتك، سارة أحمد القحطاني!` | Welcome banner | — |
| `تابع رحلتك التعليمية وشاهد تقدمك.` | Subtitle | — |
| `لم تحصل على الجواز بعد` | Status card | Shown while below the passport threshold |
| `واصل رحلتك لتحصل على جواز المعرفة` | Card subtitle | — |
| `أنشطة الرحلة` · `11` | Stat tile | Total activities in the journey |
| `المكتملة` · `6` | Stat tile | Approved so far |
| `درجتي من 100` · `45` | Stat tile | Points earned |
| `ميسّري` · `محمد عبد الله` | Stat tile | Assigned facilitator |
| `تقدّمي عبر الأيام` | Line chart | Points over time |
| `آخر الأنشطة المعتمدة` | Section | Most recently approved activities with `10 / 10 نقطة` and `أداء رائع!` |
| `عرض الكل` | Link | → [`32`](#s32) الاحتفاءات |

**States** — Pre-credential state (`لم تحصل على الجواز بعد`). The post-credential dashboard
was not exported; its equivalent is visible on [`32`](#s32).

**Entry & exit** — Landing page after login; sidebar `الرئيسية`. Leads to the journey and
to الاحتفاءات.

**Implementation**
- [`src/pages/student/Dashboard.tsx`](../../src/pages/student/Dashboard.tsx)
- [`ProgressTimelineChart.tsx`](../../src/components/student/ProgressTimelineChart.tsx)
- `GET /student/dashboard` — `studentApi.dashboard()`

---

<a id="s02"></a>

## 02 — Journey, map view (الرحلة — الخريطة)

![Illustrated journey map showing three stations on a treasure-map background with a legend below](../screenshots/student/02-journey-map.png)

**Route** — `/journey`

**Who sees it** — `student` only.

**Purpose** — The default view of the journey. Stations are plotted on an illustrated map so
progress reads as a voyage rather than a checklist.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `رحلة المؤثر المهاري` | Journey title | — |
| `🔥 باقي 30 نقطة على جواز المعرفة!` | Chip | Distance to the next credential |
| `التقدم الإجمالي` · `45 / 100 نقطة` | Progress bar | Two notches mark the passport and badge thresholds |
| `6 نشاط معتمد من 11` · `45%` | Counters | — |
| `الخريطة` / `المسار` / `قائمة` | View toggle | Switches to [`03`](#s03) / [`04`](#s04). Choice persists in `localStorage` |
| `الأكتشاف والحافزية` + green check | Map anchor | Completed station |
| `الفهم والاكتساب` + flag, `أنت هنا` | Map anchor | Current station |
| `الأنعكاس والتأثير` + padlock | Map anchor | Locked station |
| `دليل الرموز` | Legend | `مكتملة` / `محطتك الحالية` / `قيد مراجعة الميسّر` / `مقفلة` / `غير متاحة` / `أنت` / `السفينة` |

**States** — Mid-journey. The celebration overlay on this same screen is [`31`](#s31).

**Entry & exit** — Sidebar `الرحلة`. Clicking an unlocked station opens its activities.

**Implementation**
- [`src/pages/student/JourneyPage.tsx`](../../src/pages/student/JourneyPage.tsx) (`view === 'map'`)
- [`JourneyWorldMap.tsx`](../../src/components/journey/JourneyWorldMap.tsx), [`JourneyMapLegend.tsx`](../../src/components/journey/map/JourneyMapLegend.tsx), [`JourneyMapAnchor.tsx`](../../src/components/journey/map/JourneyMapAnchor.tsx), [`JourneyPointsBar.tsx`](../../src/components/journey/JourneyPointsBar.tsx)
- `GET /student/journey` — `studentApi.journey.get()`

---

<a id="s03"></a>

## 03 — Journey, path view (الرحلة — المسار)

![Node-graph view of the journey showing stations and activities connected by coloured edges](../screenshots/student/03-journey-path.png)

**Route** — `/journey`

**Who sees it** — `student` only.

**Purpose** — The same journey as a flow diagram: every activity as a node, in order, with
its station grouping and lock state visible at once.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `البداية` | Start node | — |
| `2` (ringed) | Phase node | `المرحلة 2 — المرحلة الثانيه (التأهيل والتأثير) — 35 ساعة` |
| `المحطة الأولى — الأكتشاف والحافزية — 4 ساعات` | Station card | Amber = complete |
| `المحطة الثانية — الفهم والاكتساب — 14 ساعة` | Station card | Teal = current |
| `المحطة الثالثة — الأنعكاس والتأثير — 17 ساعة` | Station card | Dashed edges = locked |
| Amber / green circle with check | Activity node | Completed activity; label and duration below |
| Grey circle with padlock | Activity node | Locked activity |
| Solid vs dashed edge | Connector | Unlocked vs locked path |

**States** — Mid-journey.

**Entry & exit** — Via the view toggle. Clicking an unlocked node opens that activity.

**Implementation**
- [`src/pages/student/JourneyPage.tsx`](../../src/pages/student/JourneyPage.tsx) (`view === 'roadmap'`)
- [`JourneyFlow.tsx`](../../src/components/journey/JourneyFlow.tsx)
- `GET /student/journey`

---

<a id="s04"></a>

## 04 — Journey, list view (الرحلة — قائمة)

![List view of the journey with stations expanded to show each activity, its status pill and score](../screenshots/student/04-journey-list.png)

**Route** — `/journey`

**Who sees it** — `student` only.

**Purpose** — The dense, scannable view. Best for checking exact scores and which single
activity is current.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `المرحلة الثانيه (التأهيل والتأثير)` · `النشاط الحالي` · `6 / 11 نشاط` | Phase header | Collapsible; total hours below |
| `الأكتشاف والحافزية` · `مكتملة` · `4 / 4` | Station header | Collapsible |
| `الفهم والاكتساب` · `النشاط الحالي` · `2 / 3` | Station header | The station in progress |
| `الأنعكاس والتأثير` · padlock · `0 / 4` | Station header | Locked, cannot expand |
| `اللقاء التعريفي` · `نشاط رئيسي درجتك: 5` · `معتمدة` | Activity row | → its activity screen |
| `القياس المهاري القبلي` + `عرض النتائج` | Activity row | Extra button → assessment results |
| `الخطط المهارية` · `النشاط الحالي` · `لم تبدأ` | Activity row | Highlighted as the current activity |

**States** — Mid-journey.

**Entry & exit** — Via the view toggle. Rows open the activity screens
([`05`](#s05)–[`30`](#s30)).

**Implementation**
- [`src/pages/student/JourneyPage.tsx`](../../src/pages/student/JourneyPage.tsx) (`view === 'list'`, rendered inline)
- `GET /student/journey`

---

<a id="s05"></a>

## 05 — Intro meeting, not started (اللقاء التعريفي — لم تبدأ)

![Intro meeting activity in greyscale with attendance not yet recorded and the next activity locked](../screenshots/student/05-activity-intro-meeting-locked.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only, once the activity is unlocked.

**Purpose** — The first activity of the journey. The student cannot do anything here
themselves; the facilitator records their attendance and that awards the points.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `اللقاء التعريفي` | Page title | — |
| `رجوع` + arrow | Back link | → [`04`](#s04) |
| `لم تبدأ` | Status pill | Top-right |
| Illustration (**greyscale**) | Activity art | Desaturated because the activity is not yet approved |
| `لم يتم تسجيل الحضور` | Status strip | Both inside the artwork and as a strip below it |
| `النشاط التالي — مقفل` · `مجلس السفراء` | Nav card | Padlocked; not clickable |

**States** — `لم تبدأ`. Approved state at [`06`](#s06). The facilitator's side of this is
[teacher `03`](teacher.md#t03).

**Entry & exit** — From the journey. Exits to the next activity once approved.

**Implementation**
- [`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx) → [`ActivityRenderer`](../../src/components/journey/ActivityRenderer.tsx) → [`AttendanceStep.tsx`](../../src/components/journey/steps/AttendanceStep.tsx) (`type: attendance`)
- `GET /student/journey/steps/{stepId}`

---

<a id="s06"></a>

## 06 — Intro meeting, approved (اللقاء التعريفي — معتمدة)

![The same intro meeting screen in full colour with attendance recorded and a 5/5 score](../screenshots/student/06-activity-intro-meeting-approved.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Confirms attendance was recorded and shows the points awarded.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `معتمدة` | Status pill | Green |
| Illustration (**full colour**) | Activity art | Colour returns on approval — the core visual reward |
| `تم تسجيل الحضور` | Status strip | Green, replaces `لم يتم تسجيل الحضور` |
| `تم اعتماد النشاط` · `درجتك: 5 / 5` | Result card | Score awarded by the facilitator |

**States** — `معتمدة`. Not-started state at [`05`](#s05).

**Entry & exit** — Same as [`05`](#s05); the next activity is now unlocked.

**Implementation** — Same as [`05`](#s05).

---

<a id="s07"></a>

## 07 — Ambassadors' council, not started (مجلس السفراء — لم تبدأ)

![Ambassadors' council activity in greyscale, attendance not recorded](../screenshots/student/07-activity-ambassadors-council-locked.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Second attendance-based activity of the first station.

**UI elements** — Same structure as [`05`](#s05), with the `مجلس السفراء` artwork.
Additionally shows `النشاط السابق` · `اللقاء التعريفي` alongside the locked
`النشاط التالي` · `القياس المهاري القبلي`.

**States** — `لم تبدأ`. Approved at [`08`](#s08).

**Entry & exit** — From the journey or the previous activity's nav card.

**Implementation** — Same as [`05`](#s05). Facilitator side: [teacher `05`](teacher.md#t05).

---

<a id="s08"></a>

## 08 — Ambassadors' council, approved (مجلس السفراء — معتمدة)

![Ambassadors' council in full colour with attendance recorded and 5/5 awarded](../screenshots/student/08-activity-ambassadors-council-approved.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Attendance confirmed, points awarded.

**UI elements** — Same as [`06`](#s06): full-colour artwork, `تم تسجيل الحضور`,
`تم اعتماد النشاط` · `درجتك: 5 / 5`.

**States** — `معتمدة`.

**Entry & exit** — Unlocks `القياس المهاري القبلي` ([`09`](#s09)).

**Implementation** — Same as [`05`](#s05).

---

<a id="s09"></a>

## 09 — Pre-assessment, start (القياس المهاري القبلي — لم تبدأ)

![Pre-assessment landing screen with an illustration and a start-assessment button](../screenshots/student/09-activity-pre-assessment-start.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — The gateway into the skills self-assessment. Everything downstream — the
guided reading, the skill plan, the compass, the passport domain — is computed from this.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `القياس المهاري القبلي` | Page title | — |
| `لم تبدأ` | Status pill | — |
| Illustration | Activity art | Shows a sample Likert question |
| `ابدأ التقييم` | Primary button | Starts an attempt → [`10`](#s10) |
| `النشاط السابق` · `مجلس السفراء` | Nav card | → [`08`](#s08) |
| `النشاط التالي — مقفل` · `مساحات التأمل` | Nav card | Locked |

**States** — `لم تبدأ`. The post-assessment twin is [`30`](#s30).

**Entry & exit** — `ابدأ التقييم` creates an attempt and routes to the take page.

**Implementation**
- [`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx) → [`AssessmentStep.tsx`](../../src/components/journey/steps/AssessmentStep.tsx) (`type: assessment_pre`)
- `POST /student/assessments/{assessmentId}/start` — `studentApi.assessments.start()`

---

<a id="s10"></a>

## 10 — Assessment, answering (تقييم — الأسئلة)

![Assessment question list with five-point Likert options, several already answered](../screenshots/student/10-assessment-questions.png)

**Route** — `/assessment/:attemptId/take`

**Who sees it** — `student` only, and only for their own in-progress attempt.

**Purpose** — Answer the assessment. Answers save as you go, so the attempt survives a
reload.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| Numbered question rows | Question | Green check appears once answered |
| `دائما` / `غالبًا` / `أحيانا` / `نادراً` / `إطلاقًا` | Radio pills | Five-point Likert; the selected pill turns teal |
| `القسم السابق` | Button | Previous section |
| `القسم التالي` | Button | Next section |
| `تسليم القياس` | Button | Opens the confirmation dialog → [`11`](#s11) |

**States** — Mid-answering. The confirmation dialog is [`11`](#s11).

> The sidebar keeps **الرحلة** highlighted on this route: `StudentLayout` treats any path
> starting `/assessment` as journey context.

**Entry & exit** — From [`09`](#s09) or [`30`](#s30). Exits via `تسليم القياس`.

**Implementation**
- [`src/pages/student/AssessmentTakePage.tsx`](../../src/pages/student/AssessmentTakePage.tsx)
- `GET /student/attempts/{attemptId}/take` — `studentApi.attempts.take()`
- `POST /student/attempts/{attemptId}/answer` — `studentApi.attempts.answer()`

---

<a id="s11"></a>

## 11 — Assessment, submit confirmation (جاهز للتسليم؟)

![Submit-confirmation dialog showing 100% completion, 4/4 sections and 40/40 answers](../screenshots/student/11-assessment-submit-dialog.png)

**Route** — `/assessment/:attemptId/take`

**Who sees it** — `student` only.

**Purpose** — A last checkpoint before an irreversible submit. Submission is final —
answers cannot be edited afterwards.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `جاهز للتسليم؟` | Dialog title | — |
| `أكملت جميع الأسئلة. بعد التسليم ستظهر نتائجك ولا يمكن تعديل الإجابات.` | Dialog copy | States the irreversibility |
| `100%` · `الإكمال` | Stat | — |
| `4/4` · `الأقسام` | Stat | — |
| `40/40` · `الإجابات` | Stat | — |
| `تقدم الإجابات` · `100%` | Progress bar | — |
| `جميع الأسئلة مُجابة — أحسنت!` | Confirmation strip | — |
| `تسليم نهائي` | Primary button | Submits the attempt |
| `مراجعة الإجابات` | Secondary button | Dismisses the dialog and returns to the questions |

**States** — Modal over [`10`](#s10). The incomplete variant of this dialog was not
exported.

**Entry & exit** — Opened by `تسليم القياس`. `تسليم نهائي` scores the attempt and returns
to the journey.

**Implementation**
- [`src/pages/student/AssessmentTakePage.tsx`](../../src/pages/student/AssessmentTakePage.tsx)
- `POST /student/attempts/{attemptId}/submit` — `studentApi.attempts.submit()`

---

<a id="s12"></a>

## 12 — Reflection space, draft (مساحات التأمل — لم تبدأ)

![Reflection space activity with an illustrated journal and the student's draft text, showing save-draft and submit buttons](../screenshots/student/12-activity-reflection-draft.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — A free-text reflection on the assessment results and what the student intends
to do next. The first activity where the student produces something for review.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `مساحات التأمل` | Page title | — |
| `لم تبدأ` | Status pill | — |
| `نتائج القياس` | Button | Opens the assessment results the reflection is about |
| `تأمل نتائج القياس الخاصة بك وأكتب ما تنوي إنجازه في المرحلة القادمة` | Prompt | Inside the artwork |
| Text area on the journal illustration | Input | The reflection itself; autosaves as a draft |
| `حفظ مسودة` | Secondary button | Saves without submitting |
| `إرسال للمراجعة` | Primary button | Submits to the facilitator |

**States** — Draft. Submitted at [`13`](#s13), approved at [`14`](#s14).

**Entry & exit** — From the journey. Submitting moves it to `قيد المراجعة`.

**Implementation**
- [`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx) → [`ActivityRenderer`](../../src/components/journey/ActivityRenderer.tsx) → [`ReflectionSpaceStep.tsx`](../../src/components/journey/steps/ReflectionSpaceStep.tsx) (`type: reflection_space`)
- [`ReflectionAutosaveStatus.tsx`](../../src/components/journey/steps/ReflectionAutosaveStatus.tsx)
- `POST /student/journey/steps/{stepId}/save` and `/submit`

---

<a id="s13"></a>

## 13 — Reflection space, submitted (مساحات التأمل — قيد المراجعة)

![The reflection screen after submission, showing the pending-review pill and a success toast](../screenshots/student/13-activity-reflection-submitted.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Confirms the reflection is with the facilitator and locks further editing.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `قيد المراجعة` | Status pill | Amber, with a clock icon |
| Text area | Now read-only | Content preserved but not editable |
| `تم الإرسال — في انتظار اعتماد الميسر` | Status strip | Amber, replaces the buttons |
| `تم الإرسال للمراجعة` | Toast | Fired by the submit |

**States** — `قيد المراجعة`. Triggered by `إرسال للمراجعة` on [`12`](#s12). Becomes
[`14`](#s14) when the facilitator approves it on [teacher `07`](teacher.md#t07).

**Entry & exit** — From [`12`](#s12).

**Implementation** — Same as [`12`](#s12).

---

<a id="s14"></a>

## 14 — Reflection space, approved (مساحات التأمل — معتمدة)

![The reflection screen approved, with a 5/5 score and the next activity unlocked](../screenshots/student/14-activity-reflection-approved.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Shows the awarded score and opens the next activity.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `معتمدة` | Status pill | Green |
| `تم اعتماد النشاط` · `درجتك: 5 / 5` | Result card | — |
| `النشاط السابق` · `القياس المهاري القبلي` | Nav card | → [`09`](#s09) |
| `النشاط التالي` · `القراءة الموجهة` | Nav card | **Unlocked** (teal) → [`15`](#s15) |

**States** — `معتمدة`.

**Entry & exit** — Leads to `القراءة الموجهة`.

**Implementation** — Same as [`12`](#s12).

---

<a id="s15"></a>

## 15 — Guided reading, draft (القراءة الموجهة — لم تبدأ)

![Guided reading with four domain cards, each carrying a score, a reflection box and a questions box](../screenshots/student/15-activity-guided-reading-draft.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Work through the assessment results one domain at a time: what the score means
to the student, and what they still want to ask.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `اكتب في كل مجال: تأملك في المجال ثم أسئلتك واستفساراتك حوله. يمكنك الحفظ كمسودة والعودة لاحقاً قبل الإرسال للميسر.` | Instruction bar | — |
| `4 / 4 مجالات مقروءة` | Counter | Domains completed |
| `المهارات الذهنية` · `86%` | Domain card | One card per domain, each with its own score chip |
| Green check on the card header | Indicator | That domain is complete |
| `بعد مراجعة نتائجك في مجال «…»، اكتب ما فهمته وكيف يرتبط بواقعك.` | Prompt | — |
| `تأملك في المجال` | Textarea | Scrollable; the focused one shows a teal ring |
| `أسئلتك واستفساراتك حول هذا المجال` | Textarea | — |

**States** — Draft with all four domains filled. Submitted at [`16`](#s16).

**Entry & exit** — From [`14`](#s14).

**Implementation**
- [`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx) → [`GuidedReadingStep.tsx`](../../src/components/journey/steps/GuidedReadingStep.tsx) (`type: guided_reading`)
- `POST /student/journey/steps/{stepId}/save` and `/submit`

---

<a id="s16"></a>

## 16 — Guided reading, submitted (القراءة الموجهة — قيد المراجعة)

![Guided reading scrolled down, submitted and awaiting facilitator approval, with the next activity locked](../screenshots/student/16-activity-guided-reading-submitted.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — The lower two domain cards and the submitted state.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `المهارات الشخصية` · `88%` / `المهارات الاجتماعية` · `74%` | Domain cards | The remaining two |
| `تم الإرسال — في انتظار اعتماد الميسر` | Status strip | Amber |
| `النشاط السابق` · `مساحات التأمل` | Nav card | → [`14`](#s14) |
| `النشاط التالي — مقفل` · `ورش التأهيل` | Nav card | Locked until this is approved |

**States** — `قيد المراجعة`, scrolled. Facilitator side:
[teacher `08`](teacher.md#t08)/[`09`](teacher.md#t09).

**Entry & exit** — From [`15`](#s15).

**Implementation** — Same as [`15`](#s15).

---

<a id="s17"></a>

## 17 — Qualification workshops, not started (ورش التأهيل — لم تبدأ)

![Workshop activity in greyscale with attendance not recorded and a workshop-materials section below](../screenshots/student/17-activity-workshops-locked.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — An attendance activity that also carries its own reading list — the materials
are available before and after the session.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `ورش التأهيل` | Page title | — |
| `لم تبدأ` | Status pill | — |
| Illustration (**greyscale**) | Activity art | — |
| `لم يتم تسجيل الحضور` | Status strip | — |
| `مواد ورشة الرحلة` | Section | — |
| `ملفات وروابط من المادة الإثرائية (حضور ورشة الرحلة) — متاحة قبل وبعد تسجيل الحضور` | Section subtitle | States the availability rule explicitly |
| Resource cards | List | Pulled from the same library as [`35`](#s35) |

**States** — `لم تبدأ`. Approved at [`18`](#s18).

**Entry & exit** — From the journey.

**Implementation**
- [`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx) → [`ActivityRenderer`](../../src/components/journey/ActivityRenderer.tsx) → [`AttendanceStep.tsx`](../../src/components/journey/steps/AttendanceStep.tsx) (`type: attendance_workshop`)
- [`JourneyWorkshopMaterials.tsx`](../../src/components/journey/steps/JourneyWorkshopMaterials.tsx)
- `GET /student/journey/steps/{stepId}`

---

<a id="s18"></a>

## 18 — Qualification workshops, approved (ورش التأهيل — معتمدة)

![Workshop activity in full colour with attendance recorded](../screenshots/student/18-activity-workshops-approved.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Attendance confirmed; materials remain available.

**UI elements** — Same as [`17`](#s17), with `معتمدة`, full-colour artwork and
`تم تسجيل الحضور`.

**States** — `معتمدة`. Facilitator side: [teacher `06`](teacher.md#t06).

**Entry & exit** — Unlocks `الخطط المهارية` ([`19`](#s19)).

**Implementation** — Same as [`17`](#s17).

---

<a id="s19"></a>

## 19 — Skill plan, assessment summary (الخطط المهارية — ملخص نتائج التقييم)

![Skill plan opening with the full assessment summary, four domain bars and all thirteen skill scores expanded](../screenshots/student/19-activity-skill-plan-assessment-summary.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — The most substantial activity in the journey. It opens with the complete
assessment recap, because the student is about to build a four-section plan from it.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `ملخص نتائج التقييم` | Section | Read-only recap |
| `النتيجة الإجمالية` · `81%` · `مرتفع` | Score block | — |
| `نتائج المجالات` | Grid | `المهارات الرقمية 74% متوسط`, `الاجتماعية 74% متوسط`, `الذهنية 86% مرتفع`, `الشخصية 88% مرتفع` |
| `نتائج المهارات (13)` | Collapsible | **Expanded here** — all thirteen skills from `إدارة الذات 100%` down to `التعايش واحترام الآخر 60%` |
| `القسم الأول: التأمل في نتائج التقييم` | Section | — |
| `+ نقاط القوة وأوجه التأثير` | Button | Adds a strengths entry |
| `+ مجالات التطوير` | Button | Adds a development-area entry |

**States** — `لم تبدأ`, top of page. Editing state at [`20`](#s20).

**Entry & exit** — From [`18`](#s18).

**Implementation**
- [`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx) → [`SkillPlanStep.tsx`](../../src/components/journey/steps/SkillPlanStep.tsx) (`type: skill_plan`)
- `GET /student/journey/steps/{stepId}` (carries `assessment_summary`, `plan`, `plan_options`)

---

<a id="s20"></a>

## 20 — Skill plan, sections one to three (الخطط المهارية)

![Skill plan with five reflection entries, one goal and the action-plan section, each row with edit and delete controls](../screenshots/student/20-activity-skill-plan-sections.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — The editing surface. Each section is a list the student adds to, with entries
tagged by kind and domain.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `القسم الأول: التأمل في نتائج التقييم` | Section | Five entries here |
| `نقاط القوة وأوجه التأثير` + `المجال: المهارات الشخصية` | Entry chips | Kind and domain tags |
| `مجالات التطوير` | Entry chips | The other entry kind |
| Pencil icon | Row button | Edit that entry |
| Red bin icon | Row button | Delete that entry |
| `القسم الثاني: الأهداف الذكية والتطويرية` · `+ إضافة هدف` | Section | One goal entry present |
| `القسم الثالث: خطة العمل` · `+ إضافة خطة عمل` | Section | — |
| Work card (`1`, `المهارات الرقمية`, `التعلم والتفاعل الرقمي`) | Card | `الهدف` and `النشاط` fields |

**States** — Editable draft.

**Entry & exit** — Scroll continuation of [`19`](#s19); continues into [`21`](#s21).

**Implementation**
- [`SkillPlanStep.tsx`](../../src/components/journey/steps/SkillPlanStep.tsx)
- Sections — `POST` / `PUT` / `DELETE /student/journey/steps/{stepId}/plan/sections[/{sectionId}]`
- Work items — `POST` / `PUT` / `DELETE /student/journey/steps/{stepId}/plan/works[/{workId}]`

---

<a id="s21"></a>

## 21 — Skill plan, action plan and follow-up (الخطط المهارية)

![Skill plan scrolled to the full action-plan card and the fourth section on evaluation and follow-up](../screenshots/student/21-activity-skill-plan-action-plan.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — The tail of the plan: the fully expanded work item and the follow-up section.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `القسم الثالث: خطة العمل` | Section | — |
| `الهدف` / `النشاط` / `الفترة` / `الدعم` / `المؤشر` | Work-card fields | The five columns of a work item |
| `القسم الرابع: التقويم والمتابعة` | Section | — |
| `أنشطة المتابعة` / `التحديات` / `الخطوات المستقبلية` | Entries | Each icon- and domain-tagged |
| `النشاط السابق` · `ورش التأهيل` | Nav card | → [`18`](#s18) |
| `النشاط التالي — مقفل` · `مجتمعات التطبيق المهاري–جماعي–` | Nav card | Locked |

**States** — Filled, read-only presentation (no per-row controls visible at this scroll
position). Facilitator side: [teacher `10`](teacher.md#t10)/[`11`](teacher.md#t11).

**Entry & exit** — Continuation of [`20`](#s20).

**Implementation** — Same as [`20`](#s20).

---

<a id="s22"></a>

## 22 — Skill application community, step 1 (مجتمعات التطبيق المهاري — توقعاتك)

![Two-step wizard on step one, asking the student to write their expectations of the community](../screenshots/student/22-activity-community-step1-expectations.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — First half of the group activity: what the student expects to get out of the
skill-application community.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `مجتمعات التطبيق المهاري–جماعي–` | Page title | — |
| `لم تبدأ` | Status pill | — |
| `1` · `(أ) اكتب توقعاتك من المجتمع` | Wizard step | Current step, teal |
| `2` · `(ب) تحليل المجالات الأربعة` | Wizard step | Upcoming step, grey |
| `اكتب توقعاتك من المجتمع` | Prompt | On the illustration |
| Clipboard text area | Input | The student's expectations |
| `السابق` / `التالي` | Buttons | Move between wizard steps |
| `حفظ كمسودة` / `إرسال للمراجعة` | Buttons | `إرسال للمراجعة` is disabled until both steps are done |

**States** — Step 1 of 2, `لم تبدأ`. Step 2 at [`23`](#s23).

**Entry & exit** — From [`21`](#s21).

**Implementation**
- [`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx) → [`CommunityForumStep.tsx`](../../src/components/journey/steps/CommunityForumStep.tsx) (`type: community_forum`)
- `POST /student/journey/steps/{stepId}/save` and `/submit`

---

<a id="s23"></a>

## 23 — Skill application community, step 2 (تحليل المجالات الأربعة)

![Wizard step two with four domain cards, each holding description, uses and impact fields](../screenshots/student/23-activity-community-step2-domains.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Second half: analyse all four skill domains along three fixed prompts.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `قيد المراجعة` | Status pill | This capture is post-submission |
| `2` · `(ب) تحليل المجالات الأربعة` | Wizard step | Current, both steps now teal |
| `حلل المجالات الأربعة من حيث:` | Prompt | — |
| `المهارات الاجتماعية` / `الذهنية` / `الرقمية` / `الشخصية` | Domain cards | — |
| `الوصف` / `الاستخدامات في الحياة العلمية واليومية` / `تأثيرها على الفرد والمجتمع` | Fields | Three scrollable inputs per card |
| `السابق` / `التالي` | Buttons | — |

**States** — Step 2 of 2, `قيد المراجعة`. Facilitator side:
[teacher `12`](teacher.md#t12)/[`13`](teacher.md#t13).

**Entry & exit** — From [`22`](#s22).

**Implementation** — Same as [`22`](#s22).

---

<a id="s24"></a>

## 24 — Knowledge maps, step 1 (خرائط المعرفة — اكتب توقعاتك)

![Knowledge map wizard step one asking for the student's expectations, with a world-map illustration](../screenshots/student/24-activity-knowledge-map-step1-expectations.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — First half of the knowledge-map activity: expectations, before building the
map itself.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `خرائط المعرفة –جماعي–` | Page title | — |
| `لم تبدأ` | Status pill | — |
| `1` · `اكتب توقعاتك` / `2` · `خريطة المعرفة` | Wizard steps | — |
| Scrollable text area | Input | Expectations |
| `السابق` / `التالي` | Buttons | — |
| `حفظ كمسودة` / `إرسال للمراجعة` | Buttons | — |
| `النشاط السابق` · `مجتمعات التطبيق المهاري–جماعي–` | Nav card | → [`23`](#s23) |
| `النشاط التالي — مقفل` · `البوصلة المهارية (فردي)` | Nav card | Locked |

**States** — Step 1 of 2, `لم تبدأ`. Step 2 at [`25`](#s25).

**Implementation**
- [`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx) → [`ActivityRenderer`](../../src/components/journey/ActivityRenderer.tsx) → [`KnowledgeMapStep.tsx`](../../src/components/journey/steps/KnowledgeMapStep.tsx) (`type: knowledge_map`)
- `POST /student/journey/steps/{stepId}/save` and `/submit`

---

<a id="s25"></a>

## 25 — Knowledge maps, step 2 (خريطة المعرفة)

![Knowledge map builder — a central node with six branches for skill name, meaning, values, principles, behaviours and contexts](../screenshots/student/25-activity-knowledge-map-step2-map.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Build the map: pick one skill and unpack it across six branches.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `جارٍ` | Status pill | Draft saved, not yet submitted |
| `خرائط المعرفة` | Centre node | — |
| `اسم المهارة` → `الاتصال والتواصل` | Select | Choosing this scopes the values dropdown to the same domain |
| `مفهومها والهدف منها` | Textarea | — |
| `القيم المرتبطة بالمهارة` → `التعاطف` | Select | Values are filtered by the chosen skill's domain |
| `المبادئ الحاكمة للمهارة` — `كيف استخدم المهارة؟` | Textarea | — |
| `السلوكيات الناضجة للمهارة` — `سؤال: كيف تظهر المهارة في افعالي؟` | Textarea | — |
| `السياقات التطبيقية للمهارة` — `اختر من السياقات التالية: (اجتماعية ، تعليمية ، مهنية ، ذاتية)` | Select | `اجتماعية` chosen |
| `ما الذي سيتحسن بعد تطبيق المهارة؟` | Textarea | — |
| `حفظ كمسودة` / `إرسال للمراجعة` | Buttons | — |

**States** — Step 2 of 2, `جارٍ` — the only capture in the set showing this status.
Facilitator side: [teacher `14`](teacher.md#t14).

**Entry & exit** — From [`24`](#s24).

**Implementation** — Same as [`24`](#s24), plus
[`KnowledgeMapContentView.tsx`](../../src/components/journey/steps/KnowledgeMapContentView.tsx)
for the read-only rendering.

---

<a id="s26"></a>

## 26 — Skill compass, step 1 (البوصلة المهارية — مقدمة)

![Compass activity intro with a compass illustration and a prompt about predicting the student's career path](../screenshots/student/26-activity-compass-step1-intro.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Opening panel of the three-step compass — the activity that decides which
domain the student's passport is issued in.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `البوصلة المهارية (فردي)` | Page title | — |
| `لم تبدأ` | Status pill | — |
| `1` · `البوصلة المهارية` / `2` · `التوجه المهاري` / `3` · `المسار المستقبلي` | Wizard steps | Three-step flow |
| `اصنع قرارك` | Badge | — |
| `تمكين الطالب الموهوب من فهم تصوراته المهارية…` | Body copy | — |
| `هل يمكنك توقع مسارك المهني ودورك المستقبلي بناءا على تميزك المهاري؟` | Prompt | — |
| `السابق` / `التالي` | Buttons | `التالي` → [`27`](#s27) |
| `النشاط التالي — مقفل` · `القياس المهاري البعدي` | Nav card | Locked |

**States** — Step 1 of 3, `لم تبدأ`.

**Implementation**
- [`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx) → [`CompassStep.tsx`](../../src/components/journey/steps/CompassStep.tsx) (`type: compass`)
- [`SkillCompassRose.tsx`](../../src/components/journey/steps/SkillCompassRose.tsx)

---

<a id="s27"></a>

## 27 — Skill compass, step 2 (التوجه المهاري)

![Compass step two with the student's top domains and three rows of selectable skill chips](../screenshots/student/27-activity-compass-step2-orientation.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Self-declare skill orientation, against the measured assessment results shown
alongside.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `التوجه المهاري للطالب` | Section badge | — |
| `أعلى المجالات أداءً وفق نتائج القياس المهاري` | Read-only row | `المهارات الشخصية 44 مرتفع ★`, `الذهنية 43 مرتفع`, `الرقمية 37 متوسط`, `الاجتماعية 37 متوسط` |
| `المهارات التي تميل لها` | Chip picker | Selected chips turn brown |
| `المهارات التي تطبقها فعليًا` | Chip picker | — |
| `المهارات التي يظهر فيها تأثير` | Chip picker | — |
| `حفظ كمسودة` / `التالي` | Buttons | `التالي` → [`28`](#s28) |

**States** — Step 2 of 3, `لم تبدأ`.

**Implementation** — Same as [`26`](#s26).

---

<a id="s28"></a>

## 28 — Skill compass, step 3 (المسار المستقبلي)

![Compass step three asking the student to choose one domain, with four cards describing each](../screenshots/student/28-activity-compass-step3-future-path.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — The decisive choice. Whichever domain is selected here is the one printed on
the passport.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `المسار المستقبلي` | Section badge | — |
| `اختر مجالاً واحداً — هذا هو المجال الذي ستحصل فيه على جواز المعرفة المهاري.` | Instruction | States the consequence explicitly |
| `المهارات الشخصية` `44` `مرتفع` | Choice card | Icon, description, score and band |
| `المهارات الذهنية` `43` `مرتفع` | Choice card | — |
| `المهارات الرقمية` `37` `متوسط` | Choice card | — |
| `المهارات الاجتماعية` `37` `متوسط` | Choice card | — |
| `حفظ كمسودة` / `إرسال للمراجعة` | Buttons | Submit is enabled here |

**States** — Step 3 of 3, `لم تبدأ`. Submitted at [`29`](#s29).

**Implementation** — Same as [`26`](#s26).

---

<a id="s29"></a>

## 29 — Skill compass, submitted (البوصلة المهارية — قيد المراجعة)

![The compass submission summary showing the selected skills and the chosen future path, awaiting approval](../screenshots/student/29-activity-compass-submitted.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only.

**Purpose** — Read-only summary of what was submitted, while it waits with the facilitator.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `قيد المراجعة` | Status pill | — |
| `التوجه المهاري للطالب` | Summary block | The three chip rows, collapsed to selections only |
| `المسار المستقبلي` | Summary block | `المجال الأقوى: المهارات الذهنية`, `المسار: عالم بيانات`, `الدور: مستشرف مستقبل` |
| `تم الإرسال — في انتظار اعتماد الميسر` | Status strip | — |
| `النشاط التالي — مقفل` · `القياس المهاري البعدي` | Nav card | — |

**States** — `قيد المراجعة`. Facilitator side: [teacher `15`](teacher.md#t15). Approval here
is what fires the celebration at [`31`](#s31).

**Implementation** — Same as [`26`](#s26), plus
[`CompassContentView.tsx`](../../src/components/journey/steps/CompassContentView.tsx).

---

<a id="s30"></a>

## 30 — Post-assessment, start (القياس المهاري البعدي — لم تبدأ)

![Post-assessment landing screen with a success-themed illustration and a start button](../screenshots/student/30-activity-post-assessment-start.png)

**Route** — `/journey/steps/:stepId`

**Who sees it** — `student` only, at the end of the journey.

**Purpose** — The closing measurement, taken against the same instrument as
[`09`](#s09) so the two can be compared.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `القياس المهاري البعدي` | Page title | — |
| `لم تبدأ` | Status pill | — |
| Illustration | Activity art | `القياس المهاري البعدي ناجح` with a green tick |
| `ابدأ التقييم` | Primary button | → [`10`](#s10) |
| `النشاط السابق` · `البوصلة المهارية (فردي)` | Nav card | → [`29`](#s29) |

**States** — `لم تبدأ`. There is no `النشاط التالي` card — this is the last activity.

**Implementation**
- [`StepViewPage.tsx`](../../src/pages/student/StepViewPage.tsx) → [`AssessmentStep.tsx`](../../src/components/journey/steps/AssessmentStep.tsx) (`type: assessment_post`)
- `POST /student/assessments/{assessmentId}/start`

---

<a id="s31"></a>

## 31 — Journey with credential celebration (الاحتفاء بجواز المعرفة والشارة)

![Celebration dialog over the journey map showing the earned badge and passport with download buttons](../screenshots/student/31-journey-celebration-dialog.png)

**Route** — `/journey`

**Who sees it** — `student`, once, when the server-side gate says a celebration is owed. The
gate is server-held, so it fires exactly once across devices.

**Purpose** — The payoff moment. Announces both credentials and offers immediate downloads.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `🏆 المعرفة بمهارات المستقبل!` | Dialog title | — |
| `المهارات الذهنية` | Subtitle | The domain chosen at [`28`](#s28) |
| `أتممت رحلة هذا المجال بـ 100 نقطة — حصلت على جواز المعرفة وشارة المؤثر.` | Body | — |
| `شارة المؤثر` | Panel | The badge artwork |
| `جواز المعرفة` | Panel | The passport cover |
| `تحميل الشارة` | Primary button | Downloads the badge image |
| `تحميل الجواز` | Secondary button | Downloads the passport PDF → [`34`](#s34) |
| `حسناً` | Dismiss button | Acknowledges the celebration |
| `👏 اعتُمدت 4 أنشطة! أحسنت` | Toast | Batch-approval notice |
| Header identity | Layout change | Badge and passport thumbnails appear; role label becomes `المعرفة بمهارات المستقبل` |

**States** — Modal over [`02`](#s02) at `100 / 100 نقطة`. Behind it, the map now reads
`حصلت على جواز المعرفة وشارة المؤثر!`.

**Entry & exit** — Fired by [`CelebrationHost`](../../src/components/student/CelebrationHost.tsx)
on whichever student page mounts first after the facilitator approves the compass
([teacher `15`](teacher.md#t15)). `حسناً` dismisses it permanently.

**Implementation**
- [`CelebrationHost.tsx`](../../src/components/student/CelebrationHost.tsx)
- [`PassportCelebrationDialog.tsx`](../../src/components/student/PassportCelebrationDialog.tsx), [`BadgeCelebrationDialog.tsx`](../../src/components/student/BadgeCelebrationDialog.tsx)
- [`AchievementContext.tsx`](../../src/contexts/AchievementContext.tsx)
- `GET /student/journey/passport` — `studentApi.passport.get()`
- `POST /student/journey/passport/celebrate` — acknowledges the celebration server-side

---

<a id="s32"></a>

## 32 — Achievements (الاحتفاءات)

![Achievements page with the passport and badge, a full progress bar and the list of completed activities](../screenshots/student/32-achievements.png)

**Route** — `/achievements`

**Who sees it** — `student` only. Always reachable; contents depend on what has been earned.

**Purpose** — The permanent home for earned credentials, replacing the one-time celebration.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `جواز المعرفة وشارة المعرفة بمهارات المستقبل` | Card title | — |
| Badge and passport artwork | Images | — |
| `عرض الجواز` | Primary button | → [`33`](#s33) `/passport` |
| `تحميل الجواز` | Button | Downloads the PDF → [`34`](#s34) |
| `تحميل الشارة` | Button | Downloads the badge image |
| `مجالك: المهارات الذهنية — 100 نقطة` | Caption | — |
| `تقدّمي` · `100 / 100 نقطة` · `100%` | Progress bar | Threshold notches now both passed |
| `🏆 حصلت على جواز المعرفة وشارة المؤثر!` | Status line | — |
| `أنشطتي المكتملة` | Section | Per-activity `10 / 10 نقطة` and `أداء رائع!` |

**States** — Post-credential. The pre-credential state of this page was not exported; the
`لم تحصل على الجواز بعد` card on [`01`](#s01) is its equivalent.

**Entry & exit** — Sidebar `الاحتفاءات`, the header artifact thumbnails, or `عرض الكل` on
the dashboard.

**Implementation**
- [`src/pages/student/AchievementsPage.tsx`](../../src/pages/student/AchievementsPage.tsx)
- [`AchievementContext.tsx`](../../src/contexts/AchievementContext.tsx)
- `GET /student/dashboard` — `studentApi.dashboard()`

---

<a id="s33"></a>

## 33 — Passport (جوازي)

![Passport page showing the green passport cover and the inside spread with the student's details](../screenshots/student/33-passport.png)

**Route** — `/passport`

**Who sees it** — `student`, once a passport has been issued.

**Purpose** — View the issued passport in the app, and download it as a PDF.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `جوازي` | Page title | — |
| `جواز المعرفة المهاري` | Subtitle | — |
| `تحميل PDF` | Primary button | → [`34`](#s34) |
| Passport cover | Image | `جواز المعرفة المهاري` · `المجال الذهني` · `Skills Knowledge Passport` |
| Inside spread | Image | `المدينة`, `المدرسة`, `اسم الطالب`, `المجال`, `المسار المستقبلي`, `الدور` |

**States** — Issued. No sidebar item is active on this route — it is reached from
الاحتفاءات, not from the nav.

**Entry & exit** — From `عرض الجواز` on [`32`](#s32). There is also a public, unauthenticated
variant at `/passport/:uuid` ([`PassportPublicPage`](../../src/pages/public/PassportPublicPage.tsx))
for sharing, which was not exported.

**Implementation**
- [`src/pages/student/PassportPage.tsx`](../../src/pages/student/PassportPage.tsx)
- `GET /student/journey/passport` — `studentApi.passport.get()`

---

<a id="s34"></a>

## 34 — Passport PDF (جواز المعرفة — ملف PDF)

![The generated passport PDF open in the browser's PDF viewer, showing both pages](../screenshots/student/34-passport-pdf.png)

**Route** — ⚠️ **Not an application route.** This is the browser's built-in PDF viewer
displaying the generated file, titled `جواز المعرفة - سارة أحمد القحطاني`.

**Who sees it** — Anyone the student shares the downloaded file with. The download itself
requires an authenticated `student` session.

**Purpose** — The portable artifact. This is what the student keeps and shows outside the
platform.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `جواز المعرفة - سارة أحمد القحطاني` | Document title | Browser chrome, not app UI |
| `2 / 2` | Page counter | Two-page document |
| Page 1 | Cover | Passport cover artwork |
| Page 2 | Inside spread | `المدينة: منطقة الرياض`, `المدرسة: مدرسة الرياض النموذجية`, `اسم الطالب: سارة أحمد القحطاني`, `المجال: المهارات الذهنية`, `المسار المستقبلي: عالم بيانات`, `الدور: مستشرف مستقبل` |
| `هذا الجواز يوثق مشاركة حاملها في برنامج "مهارات المستقبل"` | Footer text | With its English translation |

**States** — Single state.

**Entry & exit** — `تحميل PDF` on [`33`](#s33), `تحميل الجواز` on [`32`](#s32) or
[`31`](#s31).

**Implementation** — The PDF is rendered server-side, not by any React component:
- [`backend/app/Domain/Passport/Services/PassportPdfService.php`](../../backend/app/Domain/Passport/Services/PassportPdfService.php)
- The client only follows the `pdf_url` returned by `GET /student/journey/passport`.

---

<a id="s35"></a>

## 35 — Enrichment library (المادة الإثرائية والمرفقات المساندة)

![Resource library with domain and type filter rows above a grid of ten resource cards](../screenshots/student/35-workshops.png)

**Route** — `/workshops`

**Who sees it** — `student` only. The facilitator has an equivalent at `/teacher/workshops`,
which was not exported.

**Purpose** — Supporting material that sits outside the journey's required activities.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `المادة الإثرائية والمرفقات المساندة` | Page title | — |
| `محتوى إضافي يدعم رحلتك المهارية` | Subtitle | — |
| `الكل (10)` / `عام (10)` / `المهارات الذهنية (0)` / `الرقمية (0)` / `الشخصية (0)` / `الاجتماعية (0)` | Domain filter | Counts per domain |
| `الكل (10)` / `بودكاست (3)` / `صور (1)` / `فيديو يوتيوب (1)` / `دراسة (1)` / `ملف PDF (1)` / `مقال (1)` / `حضور ورشة الرحلة (2)` | Type filter | Counts per media type |
| Resource card | Card | Type chip, title, bilingual subtitle, description |
| `عرض` | Card link | Opens the resource via a signed URL |

**States** — All filters at default (`الكل`). Empty and filtered states were not exported.

**Entry & exit** — Sidebar `المادة الإثرائية`. The `حضور ورشة الرحلة` items are the same
records surfaced inside [`17`](#s17).

**Implementation**
- [`src/pages/student/WorkshopsPage.tsx`](../../src/pages/student/WorkshopsPage.tsx)
- `GET /student/supporting-resources` — `studentApi.supportingResources.list()`
- `GET /student/supporting-resources/{id}/file-url` — `studentApi.supportingResources.fileUrl()`

---

<a id="s36"></a>

## 36 — User guide (دليل الاستخدام)

![Documentation centre with a search box, tag chips, a table of contents and an article about joining via the facilitator link](../screenshots/student/36-docs.png)

**Route** — `/docs`

**Who sees it** — Everyone. The route is deliberately unguarded: guests read the public
documents, and signed-in readers get their own role's set inside their own layout. This
capture is the student's view, inside `StudentLayout`.

**Purpose** — In-product help, scoped per role.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `دليل الاستخدام` | Page title | — |
| `ابحث في الدليل...` | Search input | Full-text search over the docs |
| Tag chips (`الرحلة`, `الأنشطة`, `التقييم`, `جواز المعرفة`, `الأوسمة`, `الحضور`, `البوصلة`, `خريطة المعرفة`, `المادة الإثرائية`, `الإشعارات`, `المحادثات`, `الحساب`, `المستخدمون`) | Filters | Narrow the list |
| `دليل الطالب` | TOC heading | The role-scoped document set |
| TOC entries (`التسجيل عبر رابط الميسّر`, `لوحتي الرئيسية`, `خريطة الرحلة والمحطات`, …) | Links | Open that article |
| `التسجيل عبر رابط الميسّر` | Article | Title, summary, `الحساب` tag, body, and an inline screenshot with a caption |

**States** — One article open. Search results and the empty state were not exported.

**Entry & exit** — Sidebar `دليل الاستخدام`, or the `?` icon in the header.

**Implementation**
- [`src/pages/DocsPage.tsx`](../../src/pages/DocsPage.tsx)
- [`src/components/docs/`](../../src/components/docs/)
- [`docsApiService.ts`](../../src/services/docsApiService.ts) — the doc list and detail are fetched per signed-in role

---

<a id="s37"></a>

## 37 — Notifications (الإشعارات)

![Notification list with twelve unread items covering badge award, passport issue and activity approvals](../screenshots/student/37-notifications.png)

**Route** — `/notifications`

**Who sees it** — `student` only.

**Purpose** — The running log of everything the system and the facilitator have done to the
student's journey.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `الإشعارات` | Page title | — |
| `الإشعارات` + red `12` | Counter | Unread count |
| `تحديد الكل كمقروء` | Button | Marks everything read |
| Green dot | Row indicator | Marks a row unread |
| `حصولك على شارة المعرفة بمهارات المستقبل` | Notification | Badge award |
| `إصدار جواز المعرفة المهاري` | Notification | Passport issue |
| `اعتماد نشاطك` | Notification | One per approved activity, naming it and the points |
| `اعتماد حضورك` | Notification | Attendance recorded |
| `منذ 1 دقيقة` … `منذ 30 دقيقة` | Timestamps | Relative |

**States** — All unread. The read and empty states were not exported.

**Entry & exit** — The bell in the header, or `الإشعارات` in the user menu ([`39`](#s39)).
No sidebar item is active on this route.

**Implementation**
- [`src/pages/student/NotificationsPage.tsx`](../../src/pages/student/NotificationsPage.tsx)
- [`NotificationBell.tsx`](../../src/components/shared/NotificationBell.tsx)
- `GET /student/notifications` — `studentApi.notifications.list()`
- `GET /student/notifications/unread-count`, `POST /student/notifications/{id}/read`, `POST /student/notifications/read-all`

---

<a id="s38"></a>

## 38 — Chat (المحادثات)

![Student chat thread with the facilitator showing four messages and the composer](../screenshots/student/38-chat.png)

**Route** — `/messages`

**Who sees it** — `student` only.

**Purpose** — The student's private line to their facilitator.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `المحادثات` | Page title | — |
| `كتم كل الأصوات` | Toggle | Mutes chat sounds |
| Thread header (`محمد عبد الله` / `ميسرك`) | Header | **No conversation list** — the student has exactly one thread |
| `اليوم` | Date divider | — |
| Outgoing bubble (teal, right) | Message | Student's own, with time and read receipt |
| Incoming bubble (white, left) | Message | Facilitator's |
| `اكتب رسالة...` | Text input | Composer |
| Paperclip / image / emoji / microphone | Buttons | Attachments, emoji, voice note |

**States** — Active conversation. This is the student side of
[teacher `18`](teacher.md#t18) — the same four messages, mirrored.

**Entry & exit** — Sidebar `المحادثات` or the chat icon in the header.

**Implementation**
- [`src/pages/student/MessagesPage.tsx`](../../src/pages/student/MessagesPage.tsx)
- [`ChatThread.tsx`](../../src/components/chat/ChatThread.tsx), [`MessageBubble.tsx`](../../src/components/chat/MessageBubble.tsx), [`MessageComposer.tsx`](../../src/components/chat/MessageComposer.tsx)
- `GET /student/chat/conversation` — `studentApi.chat.conversation()`
- `GET /student/chat/messages`, `POST /student/chat/messages`, `POST /student/chat/read`

---

<a id="s39"></a>

## 39 — Profile, personal details (الملف الشخصي — البيانات الشخصية)

![Profile page on the personal-details tab with the user menu dropdown open](../screenshots/student/39-profile-personal.png)

**Route** — `/profile`

**Who sees it** — `student` only.

**Purpose** — Maintain the student's own record: contact details and the geographic/school
hierarchy they belong to.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `الملف الشخصي` | Page title | — |
| `البيانات الشخصية` / `كلمة المرور` | Tabs | → [`40`](#s40) |
| `الاسم الكامل` | Text input | — |
| `البريد الإلكتروني` | Text input | **Disabled** — `لا يمكن تغيير البريد الإلكتروني` |
| `رقم الجوال (اختياري)` | Phone input | `+966 SA` prefix, `5X XXX XXXX` mask |
| `المنطقة` → `منطقة الرياض` | Select | Cascades into the district list |
| `الحي / المركز` → `اختر الحي` | Select | Depends on the region |
| `إدارة التعليم` → `إدارة تعليم الرياض` | Select | Depends on the region |
| `المدرسة` → `مدرسة الرياض النموذجية` | Combobox | Searchable; allows adding a missing school |
| `حفظ التغييرات` | Primary button | — |
| **User menu dropdown** | Overlay | `الملف الشخصي` / `الإشعارات` / `تسجيل الخروج` — shown open in this capture |

**States** — Personal-details tab with the header user menu open. Field-level validation
errors were not exported; per
[CLAUDE.md](../../CLAUDE.md) they render as a red border plus `FieldError` text under the
input, with a `يوجد أخطاء في البيانات` toast.

**Entry & exit** — `الملف الشخصي` in the user menu. No sidebar item is active.

**Implementation**
- [`src/pages/student/ProfilePage.tsx`](../../src/pages/student/ProfilePage.tsx)
- [`UserMenu.tsx`](../../src/components/shared/UserMenu.tsx)
- `GET /student/profile`, `PUT /student/profile` — `studentApi.getProfile()` / `studentApi.updateProfile()`
- `GET /public/areas`, `/public/districts`, `/public/departments`, `/public/schools`; `POST /public/schools`

---

<a id="s40"></a>

## 40 — Profile, password (الملف الشخصي — كلمة المرور)

![Profile page on the password tab with current, new and confirm password fields](../screenshots/student/40-profile-password.png)

**Route** — `/profile`

**Who sees it** — `student` only.

**Purpose** — Change the account password.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `كلمة المرور` | Tab | Active |
| `كلمة المرور الحالية` | Password input | — |
| `كلمة المرور الجديدة` | Password input | — |
| `تأكيد كلمة المرور` | Password input | — |
| `تحديث كلمة المرور` | Primary button | — |

**States** — Filled, pre-submit.

> Per [CLAUDE.md](../../CLAUDE.md), the two forms on this page keep **separate** field-error
> state (`infoFieldErrors` / `pwFieldErrors`) so an error on one tab never marks up the
> other.

**Entry & exit** — The `كلمة المرور` tab on [`39`](#s39).

**Implementation**
- [`src/pages/student/ProfilePage.tsx`](../../src/pages/student/ProfilePage.tsx)
- `PUT /student/profile` — same endpoint as the details form, carrying `current_password`, `password` and `password_confirmation`
