# 04 — Step Types

> Previous: [03-grading-rules](03-grading-rules.md) | Next: [05-admin-experience](05-admin-experience.md)
>
> For grade values see [03-grading-rules §3](03-grading-rules.md#3-grade-reference-table-from-spec--authoritative).  
> For group activity mechanics see [08-group-activities](08-group-activities.md).

---

## Type 1 — `attendance` · اللقاء التعريفي / ورش التأهيل

Both steps use the same type; `is_primary = true`.

### Admin view
- Title (AR + EN), station, order.
- No additional config fields. Grade upper = 5 (اللقاء) / 10 (ورش); grade lower = null.

### Student view
- **اللقاء التعريفي:** Read-only card showing the session description. No submission button. The card shows "في انتظار اعتماد الميسر".
- **ورش التأهيل:** Displays admin-uploaded session materials (links or embedded PDFs). Student marks "شاهدت المحتوى" as an acknowledgement. The grade still comes from teacher's attendance mark.

### Teacher approval
Dropdown: `حاضر` → grade_upper / `غائب` → 0. No guidance box for primary steps (optional, but not required by spec).

### Spec source
Row 1: "قائمة منسدلة في حساب الميسر تظهر نقطة عند الطالب". Row 6: same mechanism.

---

## Type 2 — `reflection` · مجالس السفراء / مساحات التأمل

`is_primary = false`. Subtype distinguished by `config_json.subtype`.

### Admin view
- Title, station, order.
- `config_json.subtype`: `"ambassador"` or `"space"`.
- `config_json.prompt_ar` / `prompt_en`: the student prompt text (optional; default prompts used if blank).
- Grade upper: 5 (ambassador) / 5 (space). Grade lower: 3 / 3.

### Student view — مجالس السفراء (ambassador)
1. **صندوق التوقعات:** Single free-text textarea. Prompt: "اكتب توقعاتك من المبادرة".
2. Read-only **صندوق توجيه الميسر** — teacher's note appears here after approval.

### Student view — مساحات التأمل (space)
1. **صندوق التأمل:** Single free-text textarea. Prompt: "اكتب طموحك وتوجهك المهاري بعد مراجعة نتائج القياس".
2. Read-only **صندوق توجيه الميسر**.

### Teacher approval
Dropdown: `عادي` / `مؤثر`. Guidance note textarea (writes to `teacher_note_ar`).  
Criteria:
- مجالس: عادي = إجابة محدودة; مؤثر = ظهور الدافعية والحماس
- مساحات: عادي = إجابة محدودة; مؤثر = عمق التوجه وفهم الاحتياج

### content_json
```json
{ "text": "student free-text response" }
```

---

## Type 3 — `guided_reading` · القراءة الموجهة

`is_primary = false`. Grade upper: 10, lower: 6.

### Admin view
- Title, station, order.
- `config_json.prompts`: one entry per assessment domain (Category). Each entry: `{ category_id, prompt_ar, prompt_en }`.
- The number of text boxes equals the number of categories in the linked pre-assessment (dynamic, not fixed at 4).
- Admin writes the reading description/context per domain.

### Student view
- For each domain: a labelled textarea (domain name as label) with the admin's prompt.
- Prompts like "اكتب أسئلتك واستفساراتك حول مهارات [اسم المجال]".
- Submit button appears when all domain boxes are non-empty.

### Teacher approval
Dropdown: `عادي` / `مؤثر`. Guidance note.  
Criteria: عادي = إجابة محدودة; مؤثر = استفسارات شاملة للمجالات الأربع.

### content_json
```json
{
  "responses": [
    { "category_id": 1, "text": "..." },
    { "category_id": 2, "text": "..." }
  ]
}
```

---

## Type 4 — `skill_plan` · الخطط المهارية

`is_primary = false`. Grade upper: 10, lower: 5.

### Admin view
- Title, station, order.
- `config_json.prompt_ar` / `prompt_en`: optional context / instructions.

### Student view
- Single large textarea. Prompt: "ارسم خطتك المهارية: حدد تدخلاتك للتقدم ومجالات احتياجك المهاري".
- Submit button.

### Teacher approval
Dropdown: `عادي` / `مؤثر`. Guidance note.  
Criteria: عادي = إجابة محدودة; مؤثر = خطة تركز على تدخلات لنقاط القوة وتحسينات للنقاط الأقل.

### content_json
```json
{ "text": "student free-text plan" }
```

---

## Type 5 — `community_forum` · مجتمعات التطبيق المهاري

`is_primary = false`. Grade upper: 10, lower: 8. Group step.  
Full mechanics: [08-group-activities](08-group-activities.md).

### Admin view
- Title, station, order.
- No per-domain config needed; domains are the pre-assessment categories.
- `config_json.fields = ["description", "uses_in_life", "impact_on_society"]`.

### Student view
- 4 domain boards (one per assessment category), each showing all students' posts for that domain.
- Student submits one post per domain with 3 fields:
  1. **الوصف:** What is this skill domain? How does it manifest?
  2. **الاستخدامات في الحياة:** How is it used in daily life?
  3. **التأثير على الفرد والمجتمع:** Impact on individual and society.
- After posting, student can react (👍 / 💡 / ✨), comment, and reply on others' posts.
- No explicit "Submit" for the step — engagement is tracked continuously.

### Teacher approval
Dropdown: `عادي` / `مؤثر`.  
Criteria: عادي = عضو غير فعال (posted but no engagement); مؤثر = عضو فعال ومشارك.  
Teacher also sees a per-student engagement summary: posts submitted + reactions given + comments written.  
4 teacher guidance boxes (one per domain), written as group message visible to all students in that domain board.

### content_json on StepSubmission
```json
null   // engagement tracked in group_posts + group_reactions + group_comments
```

---

## Type 6 — `knowledge_map` · خرائط المعرفة

`is_primary = false`. Grade upper: 15, lower: 8. Group step.  
Full mechanics: [08-group-activities](08-group-activities.md).

### Admin view
- Title, station, order.
- No per-domain config; domains from pre-assessment categories.
- `config_json.fields` = 7 fixed field keys (see §, domain model).

### Student view
- 4 domain knowledge map boards (one per category), shared with the student's cohort.
- Student submits one map per domain with 7 fields (written at domain level, not per individual skill):
  1. **اسم المجال / المهارة** (domain name — pre-filled, read-only)
  2. **المفهوم والهدف**
  3. **القيم المرتبطة**
  4. **المبادئ الحاكمة**
  5. **كيفية الاستخدام**
  6. **السلوكيات الناضجة**
  7. **سياقات التطبيق**
- After posting, student can react and comment on others' maps.

### Teacher approval
Dropdown: `عادي` / `مؤثر`.  
Criteria: عادي = مشارك في ≤ 6 مهارات (teacher judges breadth of content); مؤثر = مشارك في > 6 مهارات.  
Teacher guidance box: one shared note visible to all students in the domain board.

---

## Type 7 — `compass` · البوصلة المهارية

`is_primary = false`. Grade upper: 10, lower: 7.

### Admin view
- Title, station, order.
- `config_json.top_skills_count`: number of top skills to surface (e.g. 3). Default = 3.

### Student view
The form auto-populates the student's top N skills from their القياس القبلي result (`AttemptSkillScore` ranked by score descending). For each skill, the student writes an action plan:

| Field | Type | Notes |
|-------|------|-------|
| skill_name_ar | read-only | From assessment skill |
| current_level_label | read-only | From AttemptSkillScore / Level |
| action_plan | textarea | Student writes interventions |

Submit button. All rows must have action_plan text.

### Teacher approval
Dropdown: `عادي` / `مؤثر`. Guidance note per student.  
Criteria: عادي = إجابة محدودة; مؤثر = تدخلات واقعية قابلة للتطبيق.

### content_json
```json
{
  "skills": [
    {
      "skill_id": 12,
      "skill_name_ar": "التواصل الفعال",
      "current_level_label": "متوسط",
      "action_plan": "..."
    }
  ]
}
```

---

## Type 8 — `assessment` · القياس المهاري القبلي / البعدي

`is_primary = true`. Grade upper: 10 (both). No lower grade.

### Admin view
- Title, station, order.
- `config_json.assessment_id`: select from existing Assessment records.
- `config_json.assessment_type`: `"pre"` or `"post"`.
- Grade upper fixed at 10; lower = null.

### Student view
- Card shows assessment title + estimated duration.
- "ابدأ الاختبار" button → launches existing `AssessmentAttempt` flow (existing student assessment UI).
- On attempt completion: step auto-approves, grade_awarded = 10, card shows checkmark.
- For البعدي: after approval, passport eligibility check fires automatically.

### Teacher approval
None required — system auto-approves. Teacher can view results in the dashboard but cannot override the grade.

### System hook
```
Event: AssessmentAttempt.submitted
→ Find StepSubmission where content_json.attempt_id = attempt.id
→ Set status = approved, grade_awarded = step.grade_upper, approved_at = now()
→ If step.config_json.assessment_type = "post": trigger passport eligibility check
```

---

## Type 9 — `passport` · تصميم جواز المعرفة المهاري + الشارة

No grade, no student input. Fully system-generated. See [09-passport-and-badge](09-passport-and-badge.md).

### Admin view
- Title, station, order. No config needed.

### Student view
- While pending: "جاري التحضير..." card.
- After issuance: passport preview, download PDF button, badge image, share link.

### Teacher view
- Read-only — teacher sees whether passport was issued.
- No approval action needed.
