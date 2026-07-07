# 12 — Open Questions

> Previous: [11-backend-architecture](11-backend-architecture.md)
>
> These decisions block or shape implementation. Answer them before sprint planning.

---

## Q1 — Phase 1 Clearance Mechanism

**Context:** Phase 1 (التهيئة والانطلاق) is external/offline. Phase 2 cannot start until Phase 1 is "done."

**Options:**
- **A (manual):** Teacher/admin clicks "فتح المرحلة الثانية" per student. A `phase_clearances` table records this.
- **B (auto):** Phase 2 opens automatically for all enrolled students at journey start — Phase 1 is assumed complete (it happened before the student joins the platform).

**Impact:** Option A requires extra UI in the teacher dashboard and a DB table. Option B is simpler but assumes perfect offline coordination.

---

## ~~Q2 — Journey Enrollment Mechanism~~ ✅ ANSWERED

**Answer:** Link the journey step to an existing `Assessment` record. Journey enrollment piggybacks on the existing `Assign` mechanism — when a student is assigned the القياس القبلي assessment, that assignment is the journey entry point. `StepSubmission` records are created lazily on first step access.

---

## Q3 — Inactivity Threshold for Teacher Notifications

**Context:** [07-teacher-experience §8](07-teacher-experience.md#8-engagement-monitoring--notifications) mentions teacher notifications for students who haven't submitted in N days.

**Decision needed:** What is N? (e.g. 3 days, 7 days?)  
Is this a platform-wide constant, or configurable per journey/station?

---

## Q4 — GroupPost Edit Window

**Context:** [08-group-activities §2](08-group-activities.md#2-community-forum-مجتمعات-التطبيق-المهاري) mentions students can edit their post "within a time window."

**Decision needed:** How long is the edit window? (e.g. 30 minutes, 24 hours, until teacher approves the step?)  
Should deletion be allowed, or only edits?

---

## Q5 — Knowledge Map Nomination Flag

**Context:** Teachers can mark a knowledge map as "مرشحة للتميز" (nominated for excellence).

**Decision needed:** Is this stored as:
- **A:** `group_posts.is_pinned = true` (reuse existing column)
- **B:** A separate `group_posts.is_nominated` boolean column

And: does a nominated map have any downstream effect (e.g. extra points, special display in Phase 4 documentation)? The spec mentions "5 خرائط مرشحة في كل إدارة" as a Phase 4 output — is this just a reporting output, or does it unlock something for students?

---

## Q6 — Passport Domain Tie-Breaking

**Context:** [09-passport-and-badge §2](09-passport-and-badge.md#2-domain-selection-automatic) proposes that if two domains score equally in the post-assessment, the first by category `order` wins.

**Decision needed:** Is this acceptable, or should the student choose in a tie scenario?

---

## Q7 — Passport Fields: future_path and role

**Context:** The passport physical design shows fields for **المسار المستقبلي** (future path) and **الدور** (role). These are personalization fields not derivable from existing system data.

**Decision needed:**  
- Does the student enter these when the passport is being generated (a small form shown at that moment)?  
- Or are they collected from the student's profile (add fields to the student profile)?  
- Or are they admin-defined per journey (e.g. all students in this cohort have role "طالب مهاري" fixed)?

---

## ~~Q8-old (field counts)~~ ✅ ANSWERED

**مجالس السفراء:** One free-text textarea only (no sub-prompts).  
**القراءة الموجهة:** Dynamic count — one textarea per assessment category (not fixed at 4). Count = number of categories in the linked pre-assessment.

---

## Q8 — Phases 3 & 4 Step Specification

**Context:** The user confirmed Phases 3 and 4 have student-facing steps, but the spec table only lists up to the passport step. The journey map shows:

- **Phase 3:** تفعيل التحفيز, اصدار جواز المعرفة بالمهارات
- **Phase 4:** مستوى التقدم المهاري, الاحتفاءات الداخلية (5 خرائط مرشحة), التقرير النهائي

**Decision needed:** What are the student-facing steps (if any) in Phases 3 and 4?  
- Is "تفعيل التحفيز" a step the student sees, or a teacher/admin action?  
- Is "مستوى التقدم المهاري" a view-only page showing their Phase 2 results?  
- Does "التقرير النهائي" generate a downloadable report (like the passport but different)?  

Please provide a brief spec for any student-facing or teacher-facing steps in Phases 3 and 4.

---

## Q9 — Assessment-Step Grade Override

**Context:** The assessment step auto-approves with `grade_upper = 10` always. But what if a student starts the attempt and abandons it (partial completion)?

**Decision needed:** Should a partially-complete (timed-out) assessment attempt also trigger step approval with full grade? Or only a fully-submitted attempt?  
(The existing engine likely handles this — need to confirm how `AssessmentAttempt.status` is set on timeout.)

---

## ~~Q10 — Activity Model Strategy~~ ✅ ANSWERED

**Answer:** **Extend** the existing `Activity` model. New journey FK columns (`journey_id`, `phase_id`, `station_id`) and step-type fields (`is_primary`, `grade_upper`, `grade_lower`, `config_json`, `approval_indicator`, criterion fields) are added to the `activities` table via `ALTER TABLE` migration. The model and table are NOT dropped. `StepSubmission.step_id` → `activities.id`. See [11-backend-architecture §2](11-backend-architecture.md#2-models-to-extend-existing-tables-altered).

---

## Q10-NEW — Cohort Scope for Group Activities

**Context:** Community forum and knowledge map boards are shared. "All students in the same cohort" — but cohort is not formally defined.

**Decision needed:** Which students see each other's posts?
- **A:** All students assigned to the same teacher (existing `teacher_student` pivot).
- **B:** All students in the same school.
- **C:** All students enrolled in the journey (platform-wide).

Option A keeps boards private per teacher's class. Option C creates a large shared community. Affects engagement dynamics and privacy.
