# 03 — Grading Rules

> Previous: [02-progression-rules](02-progression-rules.md) | Next: [04-step-types](04-step-types.md)

---

## 1. Two Grade Modes

### Mode A — Full Grade (نشاط رئيسي)

- Step has `is_primary = true`, `grade_lower = NULL`.
- Student earns exactly `grade_upper` on completion, or 0 on absence/non-completion.
- Teacher dropdown: `حاضر` → `grade_upper`; `غائب` → 0.
- For assessment steps: automated, always `grade_upper` when attempt submitted.
- No intermediate tier.

### Mode B — Tiered Grade (non-primary)

- Step has `is_primary = false`, both `grade_upper` and `grade_lower` set.
- Teacher chooses tier from a two-option dropdown.
- `عادي` → `grade_lower` awarded.
- `مؤثر` → `grade_upper` awarded.
- The teacher cannot enter an arbitrary number — the dropdown drives the grade.

---

## 2. Approval Dropdown Options

| Step kind | Dropdown label | Options | Grade result |
|-----------|---------------|---------|-------------|
| Primary — attendance | اعتماد الحضور | `حاضر` / `غائب` | `grade_upper` / 0 |
| Primary — assessment | (none — automated) | — | `grade_upper` always |
| Tiered | اعتماد الميسر | `عادي` / `مؤثر` | `grade_lower` / `grade_upper` |

The label "اعتماد الميسر" appears on all tiered steps in the spec table and is the canonical term for this approval mechanism.

---

## 3. Grade Reference Table (from spec — authoritative)

| # | النشاط | Primary? | الأعلى | الأقل | عادي criterion | مؤثر criterion |
|---|--------|---------|--------|-------|---------------|---------------|
| 1 | اللقاء التعريفي | ✅ | 5 | — | — | حضور إجباري للطلاب لاستحقاق الدرجة |
| 2 | مجالس السفراء | ❌ | 5 | 3 | إجابة محدودة | ظهور الدافعية والحماس والرغبة في معايشة رحلة المبادرة |
| 3 | القياس المهاري القبلي | ✅ | 10 | — | — | كاملة عند الإتمام |
| 4 | مساحات التأمل | ❌ | 5 | 3 | إجابة محدودة | يظهر لديه عمق التوجه وفهم الاحتياج ونقاط القوة |
| 5 | القراءة الموجهة | ❌ | 10 | 6 | إجابة محدودة | استفسارات شاملة للمجالات الأربع |
| 6 | ورش التأهيل | ✅ | 10 | — | — | كاملة عند الحضور |
| 7 | الخطط المهارية | ❌ | 10 | 5 | إجابة محدودة | خطة تركز على بناء تدخلات لنقاط القوة وتحسينات للنقاط الأقل |
| 8 | مجتمعات التطبيق | ❌ | 10 | 8 | عضو غير فعال | عضو فعال ومشارك |
| 9 | خرائط المعرفة | ❌ | 15 | 8 | مشارك في ≤ 6 مهارات | مشارك في > 6 مهارات |
| 10 | البوصلة المهارية | ❌ | 10 | 7 | إجابة محدودة | بناء عدة تدخلات واقعية قابلة للتطبيق |
| 11 | القياس المهاري البعدي | ✅ | 10 | — | — | كاملة عند الإتمام |
| 12 | جواز المعرفة + شارة | — | — | — | Passport issued when Phase 2 score ≥ 75% |

**Phase 2 maximum: 103 points.**

---

## 4. Grade Award Timing

1. Teacher opens the student's submission in the teacher dashboard.
2. Teacher writes optional guidance note in the `teacher_note_ar` box.
3. Teacher selects dropdown value (`عادي` / `مؤثر` / `حاضر` / `غائب`).
4. On save: system writes `grade_awarded`, sets `status = approved`, stamps `approved_by` and `approved_at`.
5. Student's achievement total updates immediately.

For **assessment steps**: step 3 is skipped — the `AssessmentAttempt.submitted` event triggers the grade write automatically.

---

## 5. Zero-Grade Handling

- A student marked `غائب` on a primary step → `grade_awarded = 0`.
- The step status becomes `approved` (with 0 grade) so the next step unlocks.
- The zero is included in the Phase 2 score denominator, reducing the overall percentage.
- This can affect passport eligibility (≥ 75% threshold).

---

## 6. Revision Flow

```
submitted → in_progress  (teacher clicks "طلب مراجعة")
in_progress → submitted  (student re-submits revised content)
submitted → approved     (teacher sets final tier)
```

- Grade is written only when `approved`.
- The `teacher_note_ar` guidance box is writable at any stage (teacher can add notes before or after approval).

---

## 7. Passport Grade Threshold

```
score_pct = SUM(grade_awarded for all Phase 2 steps) / 103 × 100
passport issued when score_pct >= 75.0
```

The passport itself carries no numeric grade. See [09-passport-and-badge](09-passport-and-badge.md).
