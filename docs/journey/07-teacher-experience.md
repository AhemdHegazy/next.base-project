# 07 — Teacher (Facilitator) Experience

> Previous: [06-student-experience](06-student-experience.md) | Next: [08-group-activities](08-group-activities.md)

> **Screens:** the ASCII mockups below are the original design intent. For screenshots of
> what actually shipped, see [`../screens/teacher.md`](../screens/teacher.md) — 18 annotated
> facilitator screens with routes, UI elements and the components that render them.
> Quick links: [journey dashboard](../screens/teacher.md#t01) ·
> [task queue](../screens/teacher.md#t02) ·
> [attendance roster](../screens/teacher.md#t03) ·
> [submission review](../screens/teacher.md#t07) ·
> [empty queue](../screens/teacher.md#t16) ·
> [chat](../screens/teacher.md#t17)

---

## 1. Teacher's Journey Role

The `teacher` role is the ميسر (facilitator) throughout the journey. Every student's step submission is reviewed and approved by their assigned teacher (from the existing `teacher_student` pivot). Teachers cannot see or approve submissions belonging to students not assigned to them.

---

## 2. Journey Dashboard (Teacher)

**Route:** `/teacher/journey`

Summary view of all assigned students' journey progress:

```
┌─────────────────────────────────────────────────────────────┐
│  رحلة طلابي — المؤثر المهاري                               │
│                                                             │
│  بانتظار المراجعة: 8 تقديمات        الأسبوع الحالي: 3     │
│                                                             │
│  ┌────────────────────────────────────────────────────┐    │
│  │ اسم الطالب   │ آخر نشاط   │ النقاط │ الحالة       │    │
│  ├────────────────────────────────────────────────────┤    │
│  │ أحمد محمد    │ منذ يومين  │ 32/103 │ ⏳ 2 بانتظار │    │
│  │ سارة علي     │ اليوم      │ 67/103 │ ✅ محدّث     │    │
│  │ خالد سالم    │ منذ أسبوع  │ 0/103  │ ⚠️ غير نشط  │    │
│  └────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

Filters: by station, by status (pending / approved / inactive), by student name.

---

## 3. Pending Approvals Queue

**Route:** `/teacher/journey/approvals`

Sorted by submission date (oldest first). Each row:
- Student name
- Step title
- Submitted at
- "راجع" button → step approval view

Teacher can filter by step type or station.

---

## 4. Step Approval View

**Route:** `/teacher/journey/students/:student_id/steps/:step_id`

Layout:

```
┌──────────────────────────────────────────────────────────────┐
│ [Back to queue]                                              │
│                                                              │
│ الطالب: أحمد محمد          الخطوة: مساحات التأمل            │
│ المحطة: الاكتشاف والحافزية  الدرجة: ؟ / 5                   │
│                                                              │
│ ━━━━━━━━━━━━━━━━ تقديم الطالب ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ │
│                                                              │
│ [Student's content rendered here — read-only]               │
│                                                              │
│ ━━━━━━━━━━━━━━━━ قرار الميسر ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ │
│                                                              │
│ صندوق التوجيه (خاص بالطالب):                                │
│ ┌────────────────────────────────────────────────────────┐  │
│ │ [textarea — teacher writes guidance note]              │  │
│ └────────────────────────────────────────────────────────┘  │
│                                                              │
│ الاعتماد:  [عادي ▾]   [حفظ]   [طلب مراجعة]                 │
└──────────────────────────────────────────────────────────────┘
```

### Approval dropdown options

| Step kind | Options |
|-----------|---------|
| Primary — attendance | `حاضر` / `غائب` |
| Tiered | `عادي` / `مؤثر` |

The displayed grade previews dynamically as the dropdown changes:
- Selecting `مؤثر` → shows "ستُمنح 5 نقطة"
- Selecting `عادي` → shows "ستُمنح 3 نقطة"

### "طلب مراجعة" button
Sets `status → in_progress`. Student receives a notification. Teacher note is saved. Grade is not written.

### Save / Approve
Sets `status → approved`, writes `grade_awarded`, `approved_by`, `approved_at`. Sends student notification.

---

## 5. Attendance Marking (Primary Steps)

For `attendance` steps (اللقاء التعريفي, ورش التأهيل), the teacher sees a class roster view rather than per-submission approval:

```
اللقاء التعريفي — تسجيل الحضور
──────────────────────────────────────────────
اسم الطالب          │ الحضور
─────────────────────┼──────────────────────
أحمد محمد           │ ○ حاضر  ○ غائب
سارة علي            │ ● حاضر  ○ غائب
خالد سالم           │ ○ حاضر  ● غائب
─────────────────────┴──────────────────────
                                    [حفظ الكل]
```

"حفظ الكل" bulk-saves all attendance in one request.

---

## 6. Group Activity Oversight

For `community_forum` and `knowledge_map` steps, the teacher sees:

### Per-domain engagement summary
```
مجتمعات التطبيق — المجال الاجتماعي
─────────────────────────────────────────────────────────
اسم الطالب    │ نشر │ تفاعل │ تعليق │ الحالة
──────────────┼─────┼───────┼───────┼──────────────────
أحمد محمد    │  ✅  │  3    │  2    │ فعّال → 10 نقطة
سارة علي     │  ✅  │  0    │  0    │ غير فعّال → 8 نقطة
خالد سالم    │  ❌  │  0    │  0    │ لم ينشر
```

- Teacher sees all posts/comments in context.
- Teacher can comment, react, and @mention students.
- "إشعار غير النشطين" button → sends a nudge notification to all students with no posts in that domain.

### Teacher guidance box (per domain)
Separate from individual `teacher_note_ar`; a shared group message broadcast to all students viewing that domain board. Posted by teacher, pinned at the top of the board.

### Setting the grade
For community/map steps, teacher sets per-student approval dropdown in the class roster view (not the individual step view):

```
الاعتماد الجماعي — مجتمعات التطبيق
─────────────────────────────────────────────
اسم الطالب    │ الاعتماد    │ الدرجة
──────────────┼─────────────┼──────────
أحمد محمد    │ [مؤثر ▾]    │ 10 نقطة
سارة علي     │ [عادي ▾]    │  8 نقطة
خالد سالم    │ [عادي ▾]    │  8 نقطة
──────────────┴─────────────┴──────────
                              [حفظ الكل]
```

---

## 7. Student Progress Detail

**Route:** `/teacher/journey/students/:student_id`

Full step-by-step view of one student's journey:
- Each step: status + grade_awarded + submission date.
- Teacher note history.
- Total points.
- Phase completion percentage.

---

## 8. Engagement Monitoring & Notifications

The teacher receives in-app notifications for:
- Any student submitting a step (with link to review).
- Students who have not submitted in N days (configurable threshold — see [12-open-questions](12-open-questions.md) Q3).

Teacher can send manual nudge notifications to individual students or all inactive students at once.

---

## 9. Phase 1 Clearance

If Phase 1 clearance is manual (see [02-progression-rules §5](02-progression-rules.md#5-phase-1-clearance)), the teacher has a "فتح المرحلة الثانية" action in the student's progress view. This marks Phase 1 as complete and unlocks Station 1 for that student.
