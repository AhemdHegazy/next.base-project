# Meeting Analysis & Source Material Signals

> **Purpose:** document every signal extracted from source materials — PPTX, CSV, and meeting recordings. These are the raw inputs from which Phase 0 requirements were derived.

---

## 1. Source files inventory

| File | Type | Duration / Size | Status |
| --- | --- | --- | --- |
| `المعرفة المهارية - نسخة للمنصة.pptx` | Presentation (8 slides, Arabic) | — | Fully parsed |
| `الوصف الفني الانشطة (نماذج التحليل المهاري).csv` | Activity spec spreadsheet | 50 rows | Partially recoverable (Arabic encoding lost) |
| `07-04-2026.mp4` | Meeting recording | ~1h | Not yet transcribed |
| `28-04-2026.mp4` | Meeting recording | ~1h 21m | Not yet transcribed |
| `04-05-2026.mp4` | Meeting recording | ~1h | Not yet transcribed |

To transcribe locally: run `python docs/tools/transcribe.py --model small --language ar --input-dir . --output-dir docs/transcripts`

---

## 2. PPTX breakdown — program structure

### Journey shape

The Skill Influencer Journey is **35 hours** of blended learning, organized across **3 stations**:

| Station | Arabic name | Duration | Theme |
| --- | --- | --- | --- |
| 1 | الاكتشاف والحافزية | ~4 hrs | Discovery & Motivation |
| 2 | الفهم والاكتساب | ~14 hrs | Understanding & Acquisition |
| 3 | الانعكاس والتأثير | ~17 hrs | Reflection & Impact |

The journey map visual is at `docs/images/journy image.png` — this is the canonical reference for the station flow and must be used in the landing page.

### Activities across 3 stations

**Station 1 — Discovery & Motivation (~4 hrs)**

| # | Activity | Type | Modality | Duration |
| --- | --- | --- | --- | --- |
| 1 | Introductory Meeting (لقاء تعريفي) | Live session | In-person / virtual | 1.5 hrs |
| 2 | Ambassadors Council (مجلس سفراء) | Live session | Virtual | 1 hr |
| 3 | Pre-skill Assessment (قياس مهاري قبلي) | Assessment | Self-paced | 30 min |
| 4 | Reflection Space (مساحة تأمل) | Reflection | Group | 1 hr |

**Station 2 — Understanding & Acquisition (~14 hrs)**

| # | Activity | Type | Modality | Duration |
| --- | --- | --- | --- | --- |
| 5 | Guided Reading (قراءة موجهة) | Content | Self-paced | 4 hrs |
| 6 | Interactive Workshops (ورش تأهيلية) | Workshop | Live / in-person | 8 hrs (4×2h) |
| 7 | Skill Plan (خطة مهارية) | Plan | Self-paced | 1 hr |
| 8 | Mid-assessment (قياس وسيط) | Assessment | Self-paced | 1 hr |

**Station 3 — Reflection & Impact (~17 hrs)**

| # | Activity | Type | Modality | Duration |
| --- | --- | --- | --- | --- |
| 9 | Application Community (مجتمع تطبيق) | Community | Live | 4 hrs |
| 10 | Knowledge Product / Podcast (منتج معرفي) | Podcast | Self-paced | 6 hrs |
| 11 | Post-skill Assessment (قياس مهاري بعدي) | Assessment | Self-paced | 30 min |
| 12 | Mentoring & Facilitation (إرشاد وتيسير) | Mentoring | Ongoing | variable |

---

## 3. CSV breakdown — grading rubric

File: `الوصف الفني الانشطة (نماذج التحليل المهاري).csv`

The CSV structure is intact but Arabic text was corrupted upstream (all Arabic replaced with `?`). The recoverable structure and grading data:

### Activity columns (per row)
- Activity name | Type | Goal | Methodology | Tools | Modality | Success criterion | Notes

### Per-activity timing (Section E of CSV)
Total recorded duration for a single session set: **155 minutes**

| # | Duration |
| --- | --- |
| 1 | 15 min |
| 2 | 20 min |
| 3 | 40 min |
| 4 | 30 min |
| 5 | 15 min |
| 6 | 15 min |
| 7 | 10 min |
| 8 | 10 min |

### Knowledge-products quality rubric (Section G — fully recoverable)

This is the grading scale used by teachers when scoring student activities:

| Score | Label (AR) | Label (EN) | Description |
| --- | --- | --- | --- |
| **10** | ممتاز | Excellent | Perfect quality — meets all criteria at the highest level |
| **9** | جيد جداً | Above Average | Exceeds expectations — meets all criteria with distinction |
| **8** | جيد | Good | Meets minimum acceptance criteria |

> **Important:** This 8/9/10 rubric applies to **all gradable activities** in the system, not just podcasts. Each activity has an editable `min_score` and `max_score` (defaulting to 8 and 10). Admin can adjust the range and the rubric description per activity.

---

## 4. Roles surfaced from source materials

| Source role (AR) | Platform role | Notes |
| --- | --- | --- |
| منسق الإدارة التعليمية | **Manager** | Manages departments, schools, coordinates teachers/students in their area |
| الميسر / الميسير | **Teacher** | Runs sessions, grades students |
| الطالب الموهوب | **Student** | Journey participant |
| مدير النظام | **Admin** | Full system control |

---

## 5. Platform requirements derived from source materials

1. **Geographic scoping**: every teacher and student belongs to area → department → school.
2. **Student-teacher ratio**: max 100 students per teacher.
3. **Journey is sequential**: stations unlock in order; assessments gate progression.
4. **Grading is activity-level**: each activity has its own score; admin controls min/max per activity.
5. **Bilingual UI**: Arabic RTL default, English LTR toggle.
6. **Reports are role-scoped**: admin sees all; manager sees their area; teacher sees their students.
7. **Auth**: email + password; reset via email link. No OTP or SSO in v1.
8. **Landing page**: public-facing marketing page in both languages using `public/branding/` assets.

---

## 6. Open questions (resolve before Phase 3 build)

| # | Question | Default assumed in docs |
| --- | --- | --- |
| 1 | Does "area" mean the 13 official KSA regions, or a custom list? | 13 official regions, seeded at migration |
| 2 | Can a student be reassigned from one teacher to another? | Yes, by admin only |
| 3 | Can a manager belong to multiple departments? | No — one manager per department in v1 |
| 4 | Is grading per-activity or per-station? | Per-activity |
| 5 | Should students see other students' grades? | No — private |
| 6 | What triggers a "journey complete" state for a student? | All activities graded ≥ min_score |
| 7 | Is there a notification system? | Email only in v1, behind config flag |

<!-- TRANSCRIPT-INSERT: meeting-derived-open-questions -->
