# Screens

Visual reference for the signed-in platform UI — one entry per screen, with the screenshot,
its route, what it does, and the code that renders it.

Two roles are covered:

| Role | Router role | UI label | Screens | Page |
|---|---|---|---|---|
| Facilitator | `teacher` | ميسر | 18 | [teacher.md](teacher.md) |
| Student | `student` | طالب | 40 | [student.md](student.md) |

These are **in-app screens only**. Landing, guest and marketing pages are not covered here;
neither are the admin (`/admin/*`) or manager (`/manager/*`) roles.

---

## How these were produced

Every screen came out of the Photoshop mockup file `psd/Untitled-1.psd`. Each PSD layer is a
complete screen, so the export is one PNG per layer at the canvas size of **1825 × 1311**,
RTL Arabic throughout.

- **Raw exports** stay in [`psd/psd_layers/`](../../psd/psd_layers/) — that folder is the
  source of truth and is never edited. [`_index.csv`](../../psd/psd_layers/_index.csv) maps
  each file back to its original PSD layer name, stacking order and bounding box.
- **Committed images** live in [`../screenshots/teacher/`](../screenshots/teacher/) and
  [`../screenshots/student/`](../screenshots/student/), renamed to `<nn>-<screen>[-<state>].png`
  where `<nn>` is **real user-flow order**, not PSD stacking order. The PSD order interleaves
  states and is not a reliable guide to the flow.
- On import each file was **flattened onto white** (the exports carry transparent edges) and
  re-encoded losslessly. Total committed: **23.2 MB across 58 files**, down from 26.0 MB.
- The `*__full.png` variants in the raw folder are full-bleed re-exports of layers that
  overflowed the canvas. All are unused except one — see
  [teacher `11`](teacher.md#t11), whose canvas-size export clipped the sidebar.

The full old-layer → new-filename mapping is in [`mapping.md`](mapping.md).

---

<a id="coverage"></a>

## Coverage and caveats

The mockup set is not exhaustive. Read these before treating it as a complete spec.

**Not exported at all**

- No login screen for either role, and no registration or invite-join screen.
- Facilitator: `الرئيسية` (`/teacher`), `الطلاب` (`/teacher/students`),
  `معاينة الرحلة` (`/teacher/roadmap`), `المادة الإثرائية` (`/teacher/workshops`),
  `التقارير` (`/teacher/reports`), `الإشعارات` (`/teacher/notifications`) and
  `الملف الشخصي` (`/teacher/profile`) all exist in the router but have no mockup.
- Student: `/grades`, `/my-teacher`, `/assessments`, `/my-assessments`,
  `/assessment/:attemptId/results` and the public passport at `/passport/:uuid`.

**Partially covered**

- Error and loading states are absent everywhere. No 422 validation state, no spinner, no
  failure toast appears in any capture.
- Empty states appear only twice, both facilitator-side ([`16`](teacher.md#t16) and
  [`17`](teacher.md#t17)).
- Dark mode is never shown, though the theme toggle is present in every header.
- Every capture is desktop at 1825 px. There is no mobile or tablet layout in the set; for
  responsive behaviour see [`../responsive/`](../responsive/).

**One screen is not an app route** — [student `34`](student.md#s34) is the browser's PDF
viewer showing the generated passport file, not a React page. It is documented because it is
the artifact the student actually keeps.

---

## Facilitator screens (ميسر)

| # | Screen | Route | Screenshot |
|---|---|---|---|
| [01](teacher.md#t01) | Journey dashboard — لوحة الرحلة | `/teacher/journey` | [png](../screenshots/teacher/01-journey-dashboard.png) |
| [02](teacher.md#t02) | Task queue, attendance pending — سلسلة المهام | `/teacher/journey/queue` | [png](../screenshots/teacher/02-task-queue-attendance-intro.png) |
| [03](teacher.md#t03) | Attendance roster, intro meeting — كشف الحضور | `/teacher/journey/steps/:stepId/attendance` | [png](../screenshots/teacher/03-attendance-roster-intro-saved.png) |
| [04](teacher.md#t04) | Task queue, council attendance — سلسلة المهام | `/teacher/journey/queue` | [png](../screenshots/teacher/04-task-queue-attendance-council.png) |
| [05](teacher.md#t05) | Attendance roster, council — كشف الحضور | `/teacher/journey/steps/:stepId/attendance` | [png](../screenshots/teacher/05-attendance-roster-council-saved.png) |
| [06](teacher.md#t06) | Attendance roster, workshops — كشف الحضور | `/teacher/journey/steps/:stepId/attendance` | [png](../screenshots/teacher/06-attendance-roster-workshop-saved.png) |
| [07](teacher.md#t07) | Review: reflection space — مساحات التأمل | `/teacher/journey/submissions/:submissionId` | [png](../screenshots/teacher/07-submission-review-reflection.png) |
| [08](teacher.md#t08) | Review: guided reading — القراءة الموجهة | `/teacher/journey/submissions/:submissionId` | [png](../screenshots/teacher/08-submission-review-guided-reading.png) |
| [09](teacher.md#t09) | Review: guided reading decision — القرار | `/teacher/journey/submissions/:submissionId` | [png](../screenshots/teacher/09-submission-review-guided-reading-decision.png) |
| [10](teacher.md#t10) | Review: skill plan — الخطط المهارية | `/teacher/journey/submissions/:submissionId` | [png](../screenshots/teacher/10-submission-review-skill-plan.png) |
| [11](teacher.md#t11) | Review: skill plan decision — القرار | `/teacher/journey/submissions/:submissionId` | [png](../screenshots/teacher/11-submission-review-skill-plan-decision.png) |
| [12](teacher.md#t12) | Review: community — مجتمعات التطبيق المهاري | `/teacher/journey/submissions/:submissionId` | [png](../screenshots/teacher/12-submission-review-community.png) |
| [13](teacher.md#t13) | Review: community decision — القرار | `/teacher/journey/submissions/:submissionId` | [png](../screenshots/teacher/13-submission-review-community-decision.png) |
| [14](teacher.md#t14) | Review: knowledge map — خرائط المعرفة | `/teacher/journey/submissions/:submissionId` | [png](../screenshots/teacher/14-submission-review-knowledge-map.png) |
| [15](teacher.md#t15) | Review: skill compass — البوصلة المهارية | `/teacher/journey/submissions/:submissionId` | [png](../screenshots/teacher/15-submission-review-compass.png) |
| [16](teacher.md#t16) | Task queue, empty — سلسلة المهام | `/teacher/journey/queue` | [png](../screenshots/teacher/16-task-queue-empty.png) |
| [17](teacher.md#t17) | Chat, no conversation — المحادثات | `/teacher/messages` | [png](../screenshots/teacher/17-chat-no-conversation.png) |
| [18](teacher.md#t18) | Chat, conversation open — المحادثات | `/teacher/messages` | [png](../screenshots/teacher/18-chat-conversation.png) |

---

## Student screens (طالب)

Screens 05–30 are all the same route, `/journey/steps/:stepId`, rendered by different
activity components. See [the activity table](student.md#how-activity-screens-work) for the
`type` → component mapping.

| # | Screen | Route | Screenshot |
|---|---|---|---|
| [01](student.md#s01) | Dashboard — الرئيسية | `/dashboard` | [png](../screenshots/student/01-dashboard.png) |
| [02](student.md#s02) | Journey, map view — الخريطة | `/journey` | [png](../screenshots/student/02-journey-map.png) |
| [03](student.md#s03) | Journey, path view — المسار | `/journey` | [png](../screenshots/student/03-journey-path.png) |
| [04](student.md#s04) | Journey, list view — قائمة | `/journey` | [png](../screenshots/student/04-journey-list.png) |
| [05](student.md#s05) | Intro meeting, not started — اللقاء التعريفي | `/journey/steps/:stepId` | [png](../screenshots/student/05-activity-intro-meeting-locked.png) |
| [06](student.md#s06) | Intro meeting, approved — اللقاء التعريفي | `/journey/steps/:stepId` | [png](../screenshots/student/06-activity-intro-meeting-approved.png) |
| [07](student.md#s07) | Council, not started — مجلس السفراء | `/journey/steps/:stepId` | [png](../screenshots/student/07-activity-ambassadors-council-locked.png) |
| [08](student.md#s08) | Council, approved — مجلس السفراء | `/journey/steps/:stepId` | [png](../screenshots/student/08-activity-ambassadors-council-approved.png) |
| [09](student.md#s09) | Pre-assessment, start — القياس المهاري القبلي | `/journey/steps/:stepId` | [png](../screenshots/student/09-activity-pre-assessment-start.png) |
| [10](student.md#s10) | Assessment, answering — تقييم | `/assessment/:attemptId/take` | [png](../screenshots/student/10-assessment-questions.png) |
| [11](student.md#s11) | Assessment, submit dialog — جاهز للتسليم؟ | `/assessment/:attemptId/take` | [png](../screenshots/student/11-assessment-submit-dialog.png) |
| [12](student.md#s12) | Reflection space, draft — مساحات التأمل | `/journey/steps/:stepId` | [png](../screenshots/student/12-activity-reflection-draft.png) |
| [13](student.md#s13) | Reflection space, submitted — مساحات التأمل | `/journey/steps/:stepId` | [png](../screenshots/student/13-activity-reflection-submitted.png) |
| [14](student.md#s14) | Reflection space, approved — مساحات التأمل | `/journey/steps/:stepId` | [png](../screenshots/student/14-activity-reflection-approved.png) |
| [15](student.md#s15) | Guided reading, draft — القراءة الموجهة | `/journey/steps/:stepId` | [png](../screenshots/student/15-activity-guided-reading-draft.png) |
| [16](student.md#s16) | Guided reading, submitted — القراءة الموجهة | `/journey/steps/:stepId` | [png](../screenshots/student/16-activity-guided-reading-submitted.png) |
| [17](student.md#s17) | Workshops, not started — ورش التأهيل | `/journey/steps/:stepId` | [png](../screenshots/student/17-activity-workshops-locked.png) |
| [18](student.md#s18) | Workshops, approved — ورش التأهيل | `/journey/steps/:stepId` | [png](../screenshots/student/18-activity-workshops-approved.png) |
| [19](student.md#s19) | Skill plan, assessment summary — الخطط المهارية | `/journey/steps/:stepId` | [png](../screenshots/student/19-activity-skill-plan-assessment-summary.png) |
| [20](student.md#s20) | Skill plan, sections 1–3 — الخطط المهارية | `/journey/steps/:stepId` | [png](../screenshots/student/20-activity-skill-plan-sections.png) |
| [21](student.md#s21) | Skill plan, action plan — الخطط المهارية | `/journey/steps/:stepId` | [png](../screenshots/student/21-activity-skill-plan-action-plan.png) |
| [22](student.md#s22) | Community, step 1 — توقعاتك من المجتمع | `/journey/steps/:stepId` | [png](../screenshots/student/22-activity-community-step1-expectations.png) |
| [23](student.md#s23) | Community, step 2 — تحليل المجالات الأربعة | `/journey/steps/:stepId` | [png](../screenshots/student/23-activity-community-step2-domains.png) |
| [24](student.md#s24) | Knowledge map, step 1 — اكتب توقعاتك | `/journey/steps/:stepId` | [png](../screenshots/student/24-activity-knowledge-map-step1-expectations.png) |
| [25](student.md#s25) | Knowledge map, step 2 — خريطة المعرفة | `/journey/steps/:stepId` | [png](../screenshots/student/25-activity-knowledge-map-step2-map.png) |
| [26](student.md#s26) | Compass, step 1 — البوصلة المهارية | `/journey/steps/:stepId` | [png](../screenshots/student/26-activity-compass-step1-intro.png) |
| [27](student.md#s27) | Compass, step 2 — التوجه المهاري | `/journey/steps/:stepId` | [png](../screenshots/student/27-activity-compass-step2-orientation.png) |
| [28](student.md#s28) | Compass, step 3 — المسار المستقبلي | `/journey/steps/:stepId` | [png](../screenshots/student/28-activity-compass-step3-future-path.png) |
| [29](student.md#s29) | Compass, submitted — البوصلة المهارية | `/journey/steps/:stepId` | [png](../screenshots/student/29-activity-compass-submitted.png) |
| [30](student.md#s30) | Post-assessment, start — القياس المهاري البعدي | `/journey/steps/:stepId` | [png](../screenshots/student/30-activity-post-assessment-start.png) |
| [31](student.md#s31) | Credential celebration — الاحتفاء | `/journey` | [png](../screenshots/student/31-journey-celebration-dialog.png) |
| [32](student.md#s32) | Achievements — الاحتفاءات | `/achievements` | [png](../screenshots/student/32-achievements.png) |
| [33](student.md#s33) | Passport — جوازي | `/passport` | [png](../screenshots/student/33-passport.png) |
| [34](student.md#s34) | Passport PDF — جواز المعرفة | *not an app route* | [png](../screenshots/student/34-passport-pdf.png) |
| [35](student.md#s35) | Enrichment library — المادة الإثرائية | `/workshops` | [png](../screenshots/student/35-workshops.png) |
| [36](student.md#s36) | User guide — دليل الاستخدام | `/docs` | [png](../screenshots/student/36-docs.png) |
| [37](student.md#s37) | Notifications — الإشعارات | `/notifications` | [png](../screenshots/student/37-notifications.png) |
| [38](student.md#s38) | Chat — المحادثات | `/messages` | [png](../screenshots/student/38-chat.png) |
| [39](student.md#s39) | Profile, personal details — الملف الشخصي | `/profile` | [png](../screenshots/student/39-profile-personal.png) |
| [40](student.md#s40) | Profile, password — كلمة المرور | `/profile` | [png](../screenshots/student/40-profile-password.png) |

---

## Related documents

- [`../journey/06-student-experience.md`](../journey/06-student-experience.md) — the student journey in prose, with ASCII mockups
- [`../journey/07-teacher-experience.md`](../journey/07-teacher-experience.md) — the facilitator journey in prose
- [`../journey/04-step-types.md`](../journey/04-step-types.md) — what each activity type is and how it is graded
- [`../journey/09-passport-and-badge.md`](../journey/09-passport-and-badge.md) — credential thresholds and issuing rules
