# Facilitator screens (ميسر)

Every screen below is the signed-in facilitator UI. The role is `teacher` in the router
and the database; the UI always labels it **ميسر**.

All of these render inside [`TeacherLayout`](../../src/components/teacher/TeacherLayout.tsx)
and sit behind [`TeacherRouteGuard`](../../src/components/teacher/TeacherRouteGuard.tsx),
which requires `role === 'teacher'`. Every API call goes through
[`teacherApiService.ts`](../../src/services/teacherApiService.ts); paths below are relative
to the Laravel API root.

The mock account throughout is **محمد عبد الله / ميسر** with five students
(عادل عبد الرحمن، هشام محمد، أسماء، رنيم تجربه، سارة أحمد القحطاني).

> Only two sidebar entries are ever active across this set: **الرحلة** and **المحادثات**.
> See [the coverage note](README.md#coverage) for the facilitator screens that were not
> exported from the PSD.

---

<a id="t01"></a>

## 01 — Journey dashboard (لوحة الرحلة)

![Facilitator journey dashboard showing passport and badge counts, per-domain distribution and a five-student progress table](../screenshots/teacher/01-journey-dashboard.png)

**Route** — `/teacher/journey`

**Who sees it** — `teacher` only. It is the facilitator's cohort view; students assigned to
this facilitator are the only rows returned.

**Purpose** — The facilitator's home base for the journey: how many of their students have
earned each credential, how that splits by skill domain, and where every individual student
stands.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `لوحة الرحلة` | Page title | — |
| `متابعة تقدم الطلاب في رحلة المعرفة بمهارات المستقبل` | Subtitle | — |
| `سلسلة المهام` + red count badge | Button | → [`02`](#t02) — the pending-work queue. Badge is the outstanding item count |
| `حاصلون على جواز المعرفة` · `3` | Stat tile | Count of students holding the passport |
| `حاصلون على المعرفة بمهارات المستقبل` · `3` | Stat tile | Count of students holding the badge |
| `التوزيع حسب المجال` | Bar list | Per-domain split — `المهارات الذهنية` and `المهارات الاجتماعية`, each with a `الجواز:` count |
| `الطالب` / `المدرسة` / `معتمدة` / `قيد المراجعة` / `النقاط` / `التقدم` / `الإجراءات` | Table header | Sortless columns |
| `11 / 11` (green, check icon) | Cell | Approved activities out of total |
| `انتظار` + count (amber pill) | Cell | Submissions waiting on this facilitator |
| `تفاصيل` | Row button | → `/teacher/journey/students/:studentId` |

**States** — Only the populated state was exported. The empty state (a facilitator with no
assigned students) is not in the mockup set.

**Entry & exit** — Entered from the sidebar `الرحلة`. Leads to the task queue
([`02`](#t02)) and to the per-student journey detail.

**Implementation**
- [`src/pages/teacher/journey/TeacherJourneyDashboard.tsx`](../../src/pages/teacher/journey/TeacherJourneyDashboard.tsx)
- `GET /teacher/journey` — `teacherApi.journey.dashboard()`

---

<a id="t02"></a>

## 02 — Task queue, attendance pending (سلسلة المهام)

![Task queue with a single pending item for اللقاء التعريفي awaiting attendance for one student](../screenshots/teacher/02-task-queue-attendance-intro.png)

**Route** — `/teacher/journey/queue`

**Who sees it** — `teacher` only.

**Purpose** — The single worklist of everything waiting on the facilitator: attendance to
record and submissions to review, oldest first.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `لوحة الرحلة` + arrow | Back link | → [`01`](#t01) |
| `سلسلة المهام` + red count badge | Page title | Badge shows outstanding items (`1` here) |
| `اللقاء التعريفي` | Item title | The activity needing action |
| `حضور` | Chip | Item kind — attendance rather than a submission review |
| `بانتظار تسجيل حضور 1 طالب` | Item subtitle | How many students are unrecorded |
| `حتى 5 نقطة` | Meta | Maximum points this activity can award |
| `تسجيل الحضور` | Button | → [`03`](#t03), the roster for this activity |

**States** — Same screen with a different activity at [`04`](#t04) (`مجلس السفراء`), and
the empty state at [`16`](#t16).

**Entry & exit** — Entered from `سلسلة المهام` on the dashboard. Attendance items lead to
the roster; submission items lead to the review screen ([`07`](#t07)).

**Implementation**
- [`src/pages/teacher/journey/ApprovalQueue.tsx`](../../src/pages/teacher/journey/ApprovalQueue.tsx)
- `GET /teacher/journey/queue` — `teacherApi.journey.queue()`

---

<a id="t03"></a>

## 03 — Attendance roster, intro meeting saved (كشف الحضور)

![Attendance roster for اللقاء التعريفي with all five students marked حاضر and a save-confirmation toast](../screenshots/teacher/03-attendance-roster-intro-saved.png)

**Route** — `/teacher/journey/steps/:stepId/attendance`

**Who sees it** — `teacher` only, and only for activities whose type is `attendance` or
`attendance_workshop`.

**Purpose** — Mark each student present or absent for a face-to-face activity. Saving is
what awards the activity's points and unlocks the next one for those students.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `رجوع` + arrow | Back link | → the queue |
| `كشف الحضور` | Page title | Activity name (`اللقاء التعريفي`) sits underneath |
| `5 / 5 حاضر` | Counter pill | Live count of students currently marked present |
| `تحديد الكل حاضر` | Button | Bulk-sets every row to حاضر |
| `تحديد الكل غائب` | Button | Bulk-sets every row to غائب |
| Student row (`عادل عبد الرحمن` …) | Toggle row | Tapping flips حاضر ⇄ غائب; present rows turn green |
| `حفظ كشف الحضور` | Primary button | Persists the whole roster in one request |
| `تم حفظ كشف الحضور` | Toast | Success confirmation, bottom-left |

**States** — This screenshot is the *saved* state (toast visible). The same screen for two
other activities: [`05`](#t05) (`مجلس السفراء`) and [`06`](#t06) (`ورش التأهيل`). The
pre-save state and the partially-marked state were not exported.

**Entry & exit** — Reached from an attendance item in the queue. On save, returns the
facilitator to the queue, which now has one fewer item.

**Implementation**
- [`src/pages/teacher/journey/AttendanceRoster.tsx`](../../src/pages/teacher/journey/AttendanceRoster.tsx)
- `GET /teacher/journey/steps/{stepId}/attendance` — `teacherApi.attendance.get()`
- `POST /teacher/journey/steps/{stepId}/attendance` — `teacherApi.attendance.save()`

---

<a id="t04"></a>

## 04 — Task queue, ambassadors' council attendance (سلسلة المهام)

![Task queue with a pending attendance item for مجلس السفراء](../screenshots/teacher/04-task-queue-attendance-council.png)

**Route** — `/teacher/journey/queue`

**Who sees it** — `teacher` only.

**Purpose** — Identical to [`02`](#t02); this capture shows the queue one activity later in
the journey, now holding the `مجلس السفراء` attendance task.

**UI elements** — Same as [`02`](#t02). The only differences are the activity title
(`مجلس السفراء`) and that the previous task is gone.

**States** — See [`02`](#t02) and [`16`](#t16).

**Entry & exit** — Same as [`02`](#t02); `تسجيل الحضور` leads to [`05`](#t05).

**Implementation** — Same as [`02`](#t02).

---

<a id="t05"></a>

## 05 — Attendance roster, ambassadors' council saved (كشف الحضور)

![Attendance roster for مجلس السفراء with all five students present and the save toast showing](../screenshots/teacher/05-attendance-roster-council-saved.png)

**Route** — `/teacher/journey/steps/:stepId/attendance`

**Who sees it** — `teacher` only.

**Purpose** — Record attendance for `مجلس السفراء`.

**UI elements** — Identical to [`03`](#t03), with `مجلس السفراء` as the activity subtitle.

**States** — Saved state. See [`03`](#t03) and [`06`](#t06) for the same screen against
other activities.

**Entry & exit** — From [`04`](#t04); returns to the queue.

**Implementation** — Same as [`03`](#t03).

---

<a id="t06"></a>

## 06 — Attendance roster, qualification workshops saved (كشف الحضور)

![Attendance roster for ورش التأهيل with all five students present and the save toast showing](../screenshots/teacher/06-attendance-roster-workshop-saved.png)

**Route** — `/teacher/journey/steps/:stepId/attendance`

**Who sees it** — `teacher` only.

**Purpose** — Record attendance for `ورش التأهيل`, the workshop activity in the second
station.

**UI elements** — Identical to [`03`](#t03), with `ورش التأهيل` as the activity subtitle.
The header notification badge has advanced to `10` in this capture.

**States** — Saved state.

**Entry & exit** — From the queue; returns to the queue.

**Implementation** — Same as [`03`](#t03). This activity's type is `attendance_workshop`
rather than `attendance`, but the roster screen is the same
([`activityRegistry.ts`](../../src/components/journey/activityRegistry.ts) maps both to the
same component on the student side).

---

<a id="t07"></a>

## 07 — Submission review, reflection space (مساحات التأمل)

![Submission review for مساحات التأمل showing the rubric, the student's written reflection and the decision panel](../screenshots/teacher/07-submission-review-reflection.png)

**Route** — `/teacher/journey/submissions/:submissionId`

**Who sees it** — `teacher` only, and only for a submission belonging to one of their own
students that is in `pending` state.

**Purpose** — Read what the student wrote, grade it against the two-tier rubric, and either
approve it with points or send it back for revision.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `رجوع` + arrow | Back link | → the queue |
| `الطالب` · `سارة أحمد القحطاني` · `مساحات التأمل` | Header card | Who submitted, and which activity |
| `مؤثر: الأعلى — …` / `عادي: الأقل — …` | Rubric box | The tier descriptors for this activity type |
| `تقديم الطالب` | Section | The submitted content, read-only |
| `القرار` | Section | The decision panel |
| `مستوى الاعتماد` → `مؤثر — 5 نقطة` | Select | Tier choice; the points shown are this activity's own scale |
| `ملاحظة التوجيه (اختياري)` | Textarea | Private note delivered to the student |
| `اعتماد` | Primary button | Approves at the chosen tier and awards the points |
| `طلب مراجعة` | Secondary button | Returns the submission to the student for rework |

**States** — This is the top-of-page state for a short text submission. Longer submissions
need scrolling — see [`08`](#t08)/[`09`](#t09) and [`10`](#t10)/[`11`](#t11). The
post-approval state is [`16`](#t16).

**Entry & exit** — From a review item in the queue. `اعتماد` and `طلب مراجعة` both return
to the queue.

**Implementation**
- [`src/pages/teacher/journey/StepApprovalView.tsx`](../../src/pages/teacher/journey/StepApprovalView.tsx)
- `GET /teacher/journey/submissions/{id}` — `teacherApi.submissions.get()`
- `POST /teacher/journey/submissions/{id}/approve` — `teacherApi.submissions.approve({ tier, note_ar })`
- `POST /teacher/journey/submissions/{id}/revise` — `teacherApi.submissions.revise({ note_ar })`

---

<a id="t08"></a>

## 08 — Submission review, guided reading (القراءة الموجهة)

![Submission review for القراءة الموجهة showing per-domain reflections and questions](../screenshots/teacher/08-submission-review-guided-reading.png)

**Route** — `/teacher/journey/submissions/:submissionId`

**Who sees it** — `teacher` only.

**Purpose** — Review a four-domain reading reflection. Unlike the single-textarea
activities, this submission is structured: one block per skill domain.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `الطالب` · `القراءة الموجهة` | Header card | — |
| `مؤثر: الأعلى — استفسارات شاملة للأربع مجالات` | Rubric box | Tier descriptor specific to this activity |
| `المهارات الذهنية` / `المهارات الرقمية` / … | Domain heading | One block per domain, colour-coded |
| `تأملك في المجال` | Sub-block | The student's reflection for that domain |
| `أسئلتك واستفساراتك حول هذا المجال` | Sub-block | The questions the student raised |

**States** — Top of page. Scrolled to the decision panel at [`09`](#t09).

**Entry & exit** — From the queue; returns there after a decision.

**Implementation** — Same as [`07`](#t07). The student-side counterpart is
[`GuidedReadingStep.tsx`](../../src/components/journey/steps/GuidedReadingStep.tsx).

---

<a id="t09"></a>

## 09 — Submission review, guided reading decision (القرار)

![The same guided-reading review scrolled to the personal and social domain blocks and the decision panel](../screenshots/teacher/09-submission-review-guided-reading-decision.png)

**Route** — `/teacher/journey/submissions/:submissionId`

**Who sees it** — `teacher` only.

**Purpose** — The lower half of [`08`](#t08): the remaining two domains and the decision.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `المهارات الشخصية` / `المهارات الاجتماعية` | Domain blocks | Same structure as [`08`](#t08) |
| `مستوى الاعتماد` → `مؤثر — 10 نقطة` | Select | This activity is worth up to 10 points, not 5 |
| `ملاحظة التوجيه (اختياري)` | Textarea | — |
| `اعتماد` / `طلب مراجعة` | Buttons | — |

**States** — Scrolled state of [`08`](#t08).

**Entry & exit** — Same as [`08`](#t08).

**Implementation** — Same as [`07`](#t07).

---

<a id="t10"></a>

## 10 — Submission review, skill plan (الخطط المهارية)

![Skill-plan review showing the assessment summary with an 81% overall score and per-domain bars](../screenshots/teacher/10-submission-review-skill-plan.png)

**Route** — `/teacher/journey/submissions/:submissionId`

**Who sees it** — `teacher` only.

**Purpose** — Review the student's personal development plan. This submission opens with a
read-only recap of the student's assessment results, because the plan is supposed to be
built from them.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `الطالب` · `الخطط المهارية` | Header card | — |
| `ملخص نتائج التقييم` | Section | Recap of the pre-assessment |
| `النتيجة الإجمالية` · `81%` · `مرتفع` | Score block | Overall result with its band label |
| `نتائج المجالات` | Grid | Four domains with percentage, bar and band (`متوسط` / `مرتفع`) |
| `نتائج المهارات (13)` | Collapsible | Per-skill breakdown, collapsed here |
| `القسم الأول: التأمل في نتائج التقييم` | Section | The first of the plan's four sections |
| `نقاط القوة وأوجه التأثير` / `المجال:…` | Entry chips | Each plan entry is tagged with its kind and domain |

**States** — Top of page; the decision panel is at [`11`](#t11).

**Entry & exit** — From the queue; returns there after a decision.

**Implementation** — Same as [`07`](#t07). Student-side counterpart:
[`SkillPlanStep.tsx`](../../src/components/journey/steps/SkillPlanStep.tsx).

---

<a id="t11"></a>

## 11 — Submission review, skill plan decision (القرار)

![The skill-plan review scrolled to section four and the decision panel](../screenshots/teacher/11-submission-review-skill-plan-decision.png)

**Route** — `/teacher/journey/submissions/:submissionId`

**Who sees it** — `teacher` only.

**Purpose** — The tail of [`10`](#t10): the plan's fourth section and the decision.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `القسم الرابع: التقويم والمتابعة` | Section | — |
| `أنشطة المتابعة` / `التحديات` / `الخطوات المستقبلية` | Entries | Each icon-tagged, some carrying a domain chip |
| `مستوى الاعتماد` → `مؤثر — 10 نقطة` | Select | — |
| `اعتماد` / `طلب مراجعة` | Buttons | — |

**States** — Scrolled state of [`10`](#t10).

> **Export note.** This is the one layer whose canvas-size export was clipped — the PSD
> layer is 1962 px wide against an 1825 px canvas, and the crop cut off the sidebar. The
> committed image is built from `12_Layer-33__full.png` rather than `12_Layer-33.png`.

**Entry & exit** — Same as [`10`](#t10).

**Implementation** — Same as [`07`](#t07).

---

<a id="t12"></a>

## 12 — Submission review, skill application community (مجتمعات التطبيق المهاري)

![Community-forum review showing the student's expectations and the four domain description cards](../screenshots/teacher/12-submission-review-community.png)

**Route** — `/teacher/journey/submissions/:submissionId`

**Who sees it** — `teacher` only.

**Purpose** — Review the group activity `مجتمعات التطبيق المهاري–جماعي–`, a two-part
submission: what the student expects from the community, then their analysis of all four
domains.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `الطالب` · `مجتمعات التطبيق المهاري–جماعي–` | Header card | — |
| `مؤثر: الأعلى — عضو فعال ومشارك` | Rubric box | Participation-based rubric |
| `توقعاتك من المجتمع` | Block | Part A of the submission |
| `المهارات الرقمية` / `الذهنية` / `الاجتماعية` / `الشخصية` | Cards | Part B, one card per domain |
| `الوصف` / `الاستخدامات في الحياة العلمية واليومية` / `تأثيرها على الفرد والمجتمع` | Sub-fields | The three prompts inside each domain card |

**States** — Top of page; decision panel at [`13`](#t13).

**Entry & exit** — From the queue; returns there.

**Implementation** — Same as [`07`](#t07). The rendered submission body comes from
[`CommunityForumContentView.tsx`](../../src/components/journey/steps/CommunityForumContentView.tsx).

---

<a id="t13"></a>

## 13 — Submission review, community decision (القرار)

![The community review scrolled to the decision panel with the tier select focused](../screenshots/teacher/13-submission-review-community-decision.png)

**Route** — `/teacher/journey/submissions/:submissionId`

**Who sees it** — `teacher` only.

**Purpose** — The decision half of [`12`](#t12).

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `المهارات الاجتماعية` / `المهارات الشخصية` | Cards | The remaining two domain cards |
| `مستوى الاعتماد` → `مؤثر — 10 نقطة` | Select | **Shown focused** — purple focus ring |
| `اعتماد` / `طلب مراجعة` | Buttons | — |

**States** — Scrolled state of [`12`](#t12), with the tier select in its focused state. This
is the only capture in the set showing a focus ring.

**Entry & exit** — Same as [`12`](#t12).

**Implementation** — Same as [`07`](#t07).

---

<a id="t14"></a>

## 14 — Submission review, knowledge map (خرائط المعرفة)

![Knowledge-map review showing the chosen skill, its value, principles, behaviours and applied contexts](../screenshots/teacher/14-submission-review-knowledge-map.png)

**Route** — `/teacher/journey/submissions/:submissionId`

**Who sees it** — `teacher` only.

**Purpose** — Review a completed knowledge map: one skill, unpacked into its meaning,
governing principles, mature behaviours and applied contexts.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `خرائط المعرفة` | Section badge | — |
| `اسم المهارة` → `الاتصال والتواصل` | Field | The skill the student chose |
| `القيم المرتبطة بالمهارة` → `التعاطف` | Field | The linked value |
| `مفهومها والهدف منها` | Field | Definition and goal |
| `المبادئ الحاكمة للمهارة` | Field | Governing principles |
| `السلوكيات الناضجة للمهارة` | Field | Mature behaviours |
| `ما الذي سيتحسن بعد تطبيق المهارة؟` | Field | Expected improvement |
| `السياقات التطبيقية للمهارة` → `اجتماعية` | Chips | Applied contexts |
| `توقعات الطالب` | Field | The Part-A expectations |
| `مستوى الاعتماد` → `مؤثر — 15 نقطة` | Select | Highest-value activity in the set |

**States** — Single captured state, already scrolled so both the content and the decision
are visible.

**Entry & exit** — From the queue; returns there.

**Implementation** — Same as [`07`](#t07). Submission body:
[`KnowledgeMapContentView.tsx`](../../src/components/journey/steps/KnowledgeMapContentView.tsx).

---

<a id="t15"></a>

## 15 — Submission review, skill compass (البوصلة المهارية)

![Compass review showing the student's skill orientation chips and their chosen future path](../screenshots/teacher/15-submission-review-compass.png)

**Route** — `/teacher/journey/submissions/:submissionId`

**Who sees it** — `teacher` only.

**Purpose** — Review the compass submission — the student's self-declared skill orientation
and the future path they picked. This is the activity that determines which domain the
passport is issued in.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `التوجه المهاري للطالب` | Section badge | Part B of the submission |
| `أعلى المجالات أداءً وفق نتائج القياس المهاري` | Row | Read-only, derived from the assessment |
| `المهارات التي تميل لها` | Chip row | Student-selected |
| `المهارات التي تطبقها فعليًا` | Chip row | Student-selected |
| `المهارات التي يظهر فيها تأثير` | Chip row | Student-selected |
| `المسار المستقبلي` | Section badge | Part C |
| `المجال الأقوى` → `المهارات الذهنية` | Field | Domain the passport will be issued in |
| `المسار` → `عالم بيانات` | Field | Career path |
| `الدور` → `مستشرف مستقبل` | Field | Role |
| `مستوى الاعتماد` → `مؤثر — 10 نقطة` | Select | — |

**States** — Single captured state.

**Entry & exit** — From the queue. Approving this is what triggers the student's passport
and badge celebration ([student `31`](student.md#s31)).

**Implementation** — Same as [`07`](#t07). Submission body:
[`CompassContentView.tsx`](../../src/components/journey/steps/CompassContentView.tsx).

---

<a id="t16"></a>

## 16 — Task queue, empty (سلسلة المهام — لا توجد تقديمات)

![Empty task queue reading لا توجد تقديمات في انتظار المراجعة with an approval-success toast](../screenshots/teacher/16-task-queue-empty.png)

**Route** — `/teacher/journey/queue`

**Who sees it** — `teacher` only, when nothing is outstanding.

**Purpose** — Confirms the facilitator is caught up. Reached here immediately after
approving the last pending submission.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `سلسلة المهام` | Page title | **No count badge** — the badge disappears at zero |
| Clipboard illustration | Empty-state art | — |
| `لا توجد تقديمات في انتظار المراجعة` | Empty-state copy | — |
| `تم الاعتماد بنجاح` | Toast | Fired by the approval that emptied the queue |

**States** — This is the *empty* state of [`02`](#t02)/[`04`](#t04). The trigger captured
here is the last `اعتماد` on a submission review.

**Entry & exit** — Arrived at after an approval, or from the dashboard when nothing is
pending. `لوحة الرحلة` returns to [`01`](#t01).

**Implementation** — Same as [`02`](#t02).

---

<a id="t17"></a>

## 17 — Chat, no conversation selected (المحادثات)

![Facilitator chat with the student list on the right and an empty message pane prompting to pick a student](../screenshots/teacher/17-chat-no-conversation.png)

**Route** — `/teacher/messages`

**Who sees it** — `teacher` only. Every assigned student automatically has a
one-to-one thread; the facilitator cannot create or delete threads.

**Purpose** — The facilitator's inbox. Pick a student to open the private thread with them.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| `المحادثات` | Page title | — |
| `كتم كل الأصوات` | Toggle | Mutes chat notification sounds |
| `ابحث عن طالب` | Search input | Filters the conversation list |
| Conversation row (`سارة أحمد القحطاني`) | List item | Last message preview, timestamp, unread count badge |
| `رسالة صوتية` + mic icon | Preview | Shown when the last message is a voice note |
| `لم تبدأ المحادثة بعد` | List section header | Groups students with no messages yet |
| `لا توجد رسائل` | Row subtitle | Placeholder for those students |
| `اختر طالبًا لبدء المحادثة` | Empty-pane copy | — |
| `كل طالب لديه محادثة خاصة معك.` | Empty-pane subtitle | — |

**States** — This is the *no selection* state. Selected state at [`18`](#t18).

**Entry & exit** — Sidebar `المحادثات`, or the chat icon in the header. Selecting a row
opens [`18`](#t18).

**Implementation**
- [`src/pages/teacher/MessagesPage.tsx`](../../src/pages/teacher/MessagesPage.tsx)
- [`ConversationList.tsx`](../../src/components/chat/ConversationList.tsx), [`ChatThread.tsx`](../../src/components/chat/ChatThread.tsx)
- `GET /teacher/chat/conversations` — `teacherApi.chat.conversations()`
- `GET /teacher/chat/unread-count` — `teacherApi.chat.unreadCount()`

---

<a id="t18"></a>

## 18 — Chat, conversation open (المحادثات)

![Facilitator chat thread with سارة showing four messages and the composer](../screenshots/teacher/18-chat-conversation.png)

**Route** — `/teacher/messages`

**Who sees it** — `teacher` only.

**Purpose** — Read and reply within one student's thread.

**UI elements**

| Element | Type | Behaviour / destination |
|---|---|---|
| Thread header (`سارة أحمد القحطاني` / `طالب`) | Header | Who the thread is with, and their role |
| `اليوم` | Date divider | — |
| Incoming bubble (white, right) | Message | Student's message with time |
| Outgoing bubble (purple, left) | Message | Facilitator's message with time and double-check read receipt |
| `اكتب رسالة...` | Text input | Message composer |
| Paperclip / image / emoji icons | Buttons | File attachment, image attachment, emoji picker |
| Microphone icon | Button | Record a voice note |

**States** — Active conversation. The empty-pane state is [`17`](#t17).

**Entry & exit** — From [`17`](#t17). The student side of this exact thread is
[student `38`](student.md#s38).

**Implementation**
- [`src/pages/teacher/MessagesPage.tsx`](../../src/pages/teacher/MessagesPage.tsx)
- [`MessageBubble.tsx`](../../src/components/chat/MessageBubble.tsx), [`MessageComposer.tsx`](../../src/components/chat/MessageComposer.tsx), [`VoiceNotePlayer.tsx`](../../src/components/chat/VoiceNotePlayer.tsx)
- `GET /teacher/chat/conversations/{studentId}/messages` — `teacherApi.chat.messages()`
- `POST /teacher/chat/conversations/{studentId}/messages` — `teacherApi.chat.send()` (multipart, for attachments)
- `POST /teacher/chat/conversations/{studentId}/read` — `teacherApi.chat.markRead()`
