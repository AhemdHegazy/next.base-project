# 02 — Progression Rules

> Previous: [01-domain-model](01-domain-model.md) | Next: [03-grading-rules](03-grading-rules.md)

---

## 1. Hierarchy Lock Model

Progression is strictly sequential at every level.

```
Journey
 └── Phase 1  (is_external = true — teacher manually clears, OR auto-cleared at journey start)
      └── Phase 2  unlocks when Phase 1 is marked complete by admin/teacher
           └── Station 1  unlocks immediately when Phase 2 opens
                └── Step 1 → Step 2 → Step 3 → Step 4 → Step 5  (sequential)
           └── Station 2  unlocks when ALL Station 1 steps = approved
                └── Step 6 → Step 7 → Step 8 → Step 9
           └── Station 3  unlocks when ALL Station 2 steps = approved
                └── Step 10 → Step 11 → Step 12
      └── Phase 3  unlocks when ALL Phase 2 steps = approved
      └── Phase 4  unlocks when Phase 3 is complete
```

**Rule:** A step is accessible only if its `order - 1` sibling within the same station is `approved`. The first step of a station is accessible as soon as the station is unlocked.

---

## 2. Step Status State Machine

```mermaid
stateDiagram-v2
    direction LR
    [*] --> not_started : previous step approved
    not_started --> in_progress : student opens step
    in_progress --> submitted : student clicks submit
    submitted --> in_progress : teacher requests revision
    submitted --> approved : teacher approves (any tier)
    approved --> [*]
```

### Special cases

**Assessment steps (`assessment` type):**
```
not_started → in_progress (attempt started)
           → approved   (attempt auto-submitted & scored)
```
No `submitted` intermediate state. The existing attempt engine writes the completion; a system event listener then updates `StepSubmission.status → approved` and `grade_awarded → grade_upper`.

**Passport step (`passport` type):**
```
not_started → approved   (triggered automatically after post-assessment approval
                          when Phase 2 score ≥ 75%)
```
No student action required. System creates/updates the `StepSubmission` and generates `PassportRecord`.

---

## 3. Completion Conditions per Step Type

| Step Type | `submitted` trigger | `approved` trigger | Grade written by |
|-----------|--------------------|--------------------|-----------------|
| `attendance` | — (no submission) | Teacher sets `حاضر` / `غائب` | System on dropdown save |
| `reflection` | Student clicks Submit | Teacher sets `عادي` / `مؤثر` | System on dropdown save |
| `guided_reading` | Student clicks Submit (all domain boxes filled) | Teacher sets tier | System |
| `skill_plan` | Student clicks Submit | Teacher sets tier | System |
| `community_forum` | No explicit submit — engagement is ongoing | Teacher sets tier (based on engagement score) | System |
| `knowledge_map` | No explicit submit — engagement is ongoing | Teacher sets tier | System |
| `compass` | Student clicks Submit | Teacher sets tier | System |
| `assessment` | Attempt submitted via existing engine | Automated via event listener | System (grade_upper always) |
| `passport` | — | Automated when score ≥ 75% | System (no grade; just record) |

---

## 4. Phase Completion Calculation

**Phase 2 is complete** when all `StepSubmission` records for Phase 2 steps have `status = approved`.

**Phase 2 score percentage** (used for passport threshold):

```
score_pct = SUM(grade_awarded) / SUM(grade_upper) × 100
```
where the SUM covers all Phase 2 step submissions for the student.

This is evaluated and cached when the البعدي assessment step is approved. It is re-evaluated whenever any Phase 2 step grade changes (e.g. revision).

---

## 5. Phase 1 Clearance

Phase 1 is `is_external = true`. The platform cannot track its completion automatically. Two options (open decision — see [12-open-questions](12-open-questions.md) Q1):

- **Option A:** Admin/teacher manually marks Phase 1 complete per student via a simple action in the teacher dashboard.
- **Option B:** Phase 1 is always considered complete; Phase 2 opens for any enrolled student automatically.

Until this is decided, the model supports Option A (a `phase_clearances` record or a flag on the student's journey enrollment).

---

## 6. Student Step State (UI mapping)

| `StepSubmission` state | Student sees |
|----------------------|-------------|
| No record (locked) | Card grayed out + lock icon |
| `not_started` | Card with "ابدأ" button (green) |
| `in_progress` | Card with "استكمل" button (amber) |
| `submitted` | Card with "قيد المراجعة" badge (blue) |
| `approved` | Card with checkmark + grade (green) |

Station cards show a progress ring: `approved_steps / total_steps`.

---

## 7. Achievement Points

Achievement points = `SUM(grade_awarded)` across all approved steps in the journey. Displayed on the student's journey dashboard header as a running total. Used for:

1. **Progress indicator** — visual progress bar against max (103 for Phase 2).
2. **Passport threshold** — the 75% check against `score_pct` (§4), not raw points.

No separate badge/achievement system beyond the passport and journey badge is specified. See [09-passport-and-badge](09-passport-and-badge.md).

---

## 8. Enrollment

A student enters the journey by being assigned to it (via existing teacher-student assignment system). A `journey_enrollments` record (or relying on the existing `assigns` / `teacher_student` pivot) records the student's journey entry date. The `StepSubmission` records are created lazily (first access) or eagerly (on enrollment).

See [12-open-questions](12-open-questions.md) Q2 for enrollment mechanism decision.
