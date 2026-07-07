# 09 — Passport & Badge

> Previous: [08-group-activities](08-group-activities.md) | Next: [10-frontend-architecture](10-frontend-architecture.md)

---

## 1. Issuance Trigger

The passport is issued automatically. No student action or teacher approval is needed.

**Trigger event:** the post-assessment step (`assessment_type = "post"`) transitions to `status = approved`.

**Condition:** Phase 2 overall score percentage ≥ 75%.

```
score_pct = SUM(grade_awarded for all Phase 2 step submissions) / 103 × 100
IF score_pct >= 75.0:
    → create PassportRecord
    → dispatch PassportGenerationJob (queued)
    → update StepSubmission for passport step → approved
    → notify student
```

If score < 75%: passport step remains `not_started`; student is notified with their score and that they did not qualify.

---

## 2. Domain Selection (Automatic)

The passport is issued for **one domain only** — the domain (assessment Category) in which the student scored highest in the post-assessment.

```
highest_domain = AttemptSkillScore
  JOIN skills ON skills.category_id
  WHERE attempt_id = post_attempt.id
  GROUP BY category_id
  ORDER BY AVG(score) DESC
  LIMIT 1
→ PassportRecord.category_id = highest_domain.category_id
```

If two domains are tied, the first by category `order` wins. See [12-open-questions](12-open-questions.md) Q6.

---

## 3. Four Domain Variants

The passport visual changes based on the awarded domain:

| Domain | Arabic label | Passport theme |
|--------|-------------|---------------|
| Social | المجال الاجتماعي | Color scheme A |
| Cognitive | المجال الذهني | Color scheme B |
| Personal | المجال الشخصي | Color scheme C |
| Digital | المجال الرقمي | Color scheme D |

Visual assets (colors, background patterns) for each domain are stored as templates in the application (e.g. Blade/HTML or PDF template files per domain). The passport design matches the provided visual brief (passport-cover design with "جواز المعرفة المهاري", domain label, "مهارات المستقبل" branding).

---

## 4. Passport Fields

The `PassportRecord.fields_json` stores the personalization data:

| Field key | Arabic label | Source |
|-----------|-------------|--------|
| `city` | المدينة | Student's area name (from `areas.name_ar`) |
| `school` | المدرسة | Student's school name (from `schools.name_ar`) |
| `student_name` | اسم الطالب | Student's `users.name` |
| `domain` | المجال | Highest-scoring category name (`categories.name_ar`) |
| `future_path` | المسار المستقبلي | Student-entered or admin-defined; see [12-open-questions](12-open-questions.md) Q7 |
| `role` | الدور | Student-entered or admin-defined; see [12-open-questions](12-open-questions.md) Q7 |

`city`, `school`, `student_name`, and `domain` are sourced automatically from the student's profile and results. `future_path` and `role` may require student input at issuance time — this is an open decision.

---

## 5. Passport Deliverables

### 5.1 PDF Generation
- Generated server-side via a queued Laravel job (`PassportGenerationJob`).
- Recommended library: **Browsershot** (Puppeteer-based, pixel-perfect HTML→PDF) or **DomPDF** (if simpler is sufficient).
- Template: one HTML/Blade file per domain variant.
- Stored in `storage/passports/{student_id}/passport.pdf`.
- `passport_records.pdf_path` set when job completes.
- Student notified when PDF is ready.

### 5.2 Web Page
- **Route:** `/passport/:uuid` (public, unauthenticated shareable link)
- UUID stored on `PassportRecord` (add `uuid` column).
- Renders a styled web page matching the passport design, with student's personalization fields.
- Includes a "تحميل PDF" button.
- No login required — anyone with the link can view.

### 5.3 Digital Badge
- A 512×512px PNG image generated alongside the PDF.
- Design: circular badge with domain icon and "مهارات المستقبل" branding.
- Stored at `storage/passports/{student_id}/badge.png`.
- `passport_records.badge_path` set when job completes.
- Downloadable from the student's passport page.

---

## 6. Student Passport Page

**Route:** `/student/journey/passport`

```
┌─────────────────────────────────────────────────────────────┐
│  🎉 حصلت على جواز المعرفة المهاري                           │
│                                                             │
│  ┌─────────────────────────────┐                            │
│  │  [Passport visual preview]  │                            │
│  │  جواز المعرفة المهاري        │                            │
│  │  المجال الاجتماعي            │                            │
│  │  أحمد محمد                  │                            │
│  │  مهارات المستقبل             │                            │
│  └─────────────────────────────┘                            │
│                                                             │
│  [⬇ تحميل PDF]   [🔗 مشاركة الرابط]                        │
│                                                             │
│  ┌──────────┐                                               │
│  │ [Badge]  │  [⬇ تحميل الشارة]                             │
│  └──────────┘                                               │
│                                                             │
│  نسبة إتمام رحلتك: 82%                                     │
│  الدرجة الكلية: 85/103 نقطة                                 │
└─────────────────────────────────────────────────────────────┘
```

---

## 7. PassportGenerationJob

Queue job responsibilities:
1. Load `PassportRecord` with student, school, area, category relations.
2. Select domain-specific HTML template.
3. Inject `fields_json` values into the template.
4. Render PDF via Browsershot → save to storage.
5. Render badge image (PNG) → save to storage.
6. Update `passport_records.pdf_path`, `badge_path`, `issued_at`.
7. Dispatch notification to student.

Failure handling: retry up to 3 times with exponential backoff. On permanent failure: log error; student sees "جارٍ الإعداد..." and an admin alert is raised.
