# 01 — Domain Model

> Previous: [00-overview](00-overview.md) | Next: [02-progression-rules](02-progression-rules.md)

---

## 1. Entity List

| Entity | Table | Purpose |
|--------|-------|---------|
| Journey | `journeys` | **NEW** — top-level programme container |
| Phase | `journey_phases` | **NEW** — ordered stage within a Journey |
| Station | `journey_stations` | **NEW** — ordered group of steps within a Phase |
| Step / Activity | `activities` | **EXTENDED** — existing model; new journey FK + step-type columns added |
| StepSubmission | `step_submissions` | **NEW** — one student's response + grade record per step |
| GroupPost | `group_posts` | **NEW** — shared domain post for community/map steps |
| GroupReaction | `group_reactions` | **NEW** — emoji/type reaction on a GroupPost |
| GroupComment | `group_comments` | **NEW** — comment or reply on a GroupPost |
| PassportRecord | `passport_records` | **NEW** — issued passport + badge per student |
| Assessment | `assessments` | **Existing unchanged** — linked by assessment step config |
| AssessmentAttempt | `assessment_attempts` | **Existing unchanged** — completion auto-approves step |
| Category | `categories` | **Existing unchanged** — represents the 4 skill domains |
| Skill | `skills` | **Existing unchanged** — child of Category |
| User | `users` | **Existing unchanged** — student, teacher, admin, manager |
| StudentGrade | `student_grades` | **Existing unchanged** — retained alongside StepSubmission |

---

## 2. Entity Details

### Journey
| Column | Type | Notes |
|--------|------|-------|
| id | bigint PK | |
| title_ar | varchar(200) | |
| title_en | varchar(200) | |
| description_ar | text nullable | |
| description_en | text nullable | |
| is_active | boolean default true | Only one active journey intended |
| created_at / updated_at | timestamps | |

### Phase
| Column | Type | Notes |
|--------|------|-------|
| id | bigint PK | |
| journey_id | bigint FK → journeys | |
| title_ar | varchar(200) | |
| title_en | varchar(200) | |
| order | tinyint unsigned | Drag-and-drop order |
| duration_hours | decimal(5,1) nullable | Display label only |
| is_external | boolean default false | Phase 1 = true; platform does not track its steps |

### Station
| Column | Type | Notes |
|--------|------|-------|
| id | bigint PK | |
| phase_id | bigint FK → journey_phases | |
| title_ar | varchar(200) | |
| title_en | varchar(200) | |
| order | tinyint unsigned | |
| duration_hours | decimal(5,1) nullable | |

### Step (= Activity — extended existing model)

> Table: `activities`. The existing `Activity` model is extended in-place; no table rename. See [11-backend-architecture §2](11-backend-architecture.md#2-models-to-extend-existing-tables-altered) for the full column mapping.

| Column | Type | Status | Notes |
|--------|------|--------|-------|
| id | bigint PK | existing | |
| journey_id | bigint FK → journeys | **new** | |
| phase_id | bigint FK → journey_phases | **new** | |
| station_id | bigint FK → journey_stations | **new** | Replaces `station` string for new steps |
| title_ar | varchar(200) | existing | |
| title_en | varchar(200) | existing | |
| type | enum (extended) | existing+new values | See §3 |
| order | tinyint unsigned | existing | Persisted by drag-and-drop within station |
| is_primary | boolean default false | **new** | نشاط رئيسي |
| grade_upper | tinyint unsigned nullable | **new** | الأعلى |
| grade_lower | tinyint unsigned nullable | **new** | الأقل; NULL for primary steps |
| config_json | json nullable | **new** | Type-specific admin config; see §4 |
| approval_indicator | enum | **new** | `facilitator_dropdown` / `automated` |
| criterion_lower_ar | text nullable | **new** | عادي tier description |
| criterion_upper_ar | text nullable | **new** | مؤثر tier description |
| is_active | boolean | existing | |
| station (string) | varchar | existing (keep) | Legacy; nullable on new rows |
| min_score / max_score | int | existing (keep) | Legacy rubric use; not used for journey grading |
| rubric_json | json | existing (keep) | Legacy use |
| created_at / updated_at | timestamps | existing | |

### StepSubmission
| Column | Type | Notes |
|--------|------|-------|
| id | bigint PK | |
| step_id | bigint FK → journey_steps | |
| student_id | bigint FK → users | |
| status | enum | `not_started` / `in_progress` / `submitted` / `approved` |
| content_json | json nullable | Student's work; schema per step type (§5) |
| grade_awarded | tinyint unsigned nullable | Written when status → approved |
| approved_by | bigint FK nullable → users | Teacher who approved |
| approved_at | timestamp nullable | |
| teacher_note_ar | text nullable | Guidance box; visible only to student + teacher |
| created_at / updated_at | timestamps | |

Unique: `(step_id, student_id)` — one submission per student per step.

### GroupPost
| Column | Type | Notes |
|--------|------|-------|
| id | bigint PK | |
| step_id | bigint FK → journey_steps | |
| category_id | bigint FK → categories | Which domain this post represents |
| author_id | bigint FK nullable → users | NULL = system-seeded/teacher-seeded post |
| content_json | json | Schema per step type (§6) |
| is_pinned | boolean default false | Teacher can pin for visibility |
| created_at / updated_at | timestamps | |

### GroupReaction
| Column | Type | Notes |
|--------|------|-------|
| id | bigint PK | |
| post_id | bigint FK → group_posts | |
| user_id | bigint FK → users | |
| type | enum(`like`,`helpful`,`inspired`) | |
| created_at | timestamp | |

Unique: `(post_id, user_id, type)`

### GroupComment
| Column | Type | Notes |
|--------|------|-------|
| id | bigint PK | |
| post_id | bigint FK → group_posts | |
| parent_id | bigint FK nullable → group_comments | For replies (one level deep) |
| author_id | bigint FK → users | |
| body | text | |
| created_at / updated_at | timestamps | |

### PassportRecord
| Column | Type | Notes |
|--------|------|-------|
| id | bigint PK | |
| student_id | bigint FK → users | Unique — one passport per student |
| step_submission_id | bigint FK → step_submissions | The passport step's submission |
| category_id | bigint FK → categories | Highest-scoring domain from post-assessment |
| score_percentage | decimal(5,2) | Phase 2 overall score at issuance |
| issued_at | timestamp | |
| pdf_path | varchar(500) nullable | Storage path to generated PDF |
| badge_path | varchar(500) nullable | Storage path to generated badge image |
| fields_json | json | `{ city, school, student_name, domain, future_path, role }` |

Unique: `student_id`

---

## 3. Step Type Enum

| value | Arabic | is_primary allowed? |
|-------|--------|-------------------|
| `attendance` | اللقاء التعريفي / ورش التأهيل | ✅ (both are primary) |
| `reflection` | مجالس السفراء / مساحات التأمل | ❌ |
| `guided_reading` | القراءة الموجهة | ❌ |
| `skill_plan` | الخطط المهارية | ❌ |
| `community_forum` | مجتمعات التطبيق المهاري | ❌ |
| `knowledge_map` | خرائط المعرفة | ❌ |
| `compass` | البوصلة المهارية | ❌ |
| `assessment` | القياس القبلي / البعدي | ✅ |
| `passport` | تصميم جواز المعرفة + الشارة | ❌ |

`reflection` covers both مجالس السفراء and مساحات التأمل; `config_json.subtype` = `"ambassador"` or `"space"` to distinguish UI prompts.

---

## 4. config_json Schema per Step Type

```
attendance:        {} (no config needed — just attendance dropdown)

reflection:        {
                     subtype: "ambassador" | "space",
                     prompt_ar: "...",   // student prompt
                     prompt_en: "..."
                   }

guided_reading:    {
                     prompts: [           // one per domain/category
                       { category_id: N, prompt_ar: "...", prompt_en: "..." }
                     ]
                   }

skill_plan:        { prompt_ar: "...", prompt_en: "..." }

community_forum:   {
                     fields: [            // 3 fixed fields per post
                       "description",
                       "uses_in_life",
                       "impact_on_society"
                     ]
                   }

knowledge_map:     {
                     fields: [            // 7 fields per domain map
                       "skill_name",
                       "concept_objective",
                       "associated_values",
                       "governing_principles",
                       "how_to_use",
                       "mature_behaviors",
                       "application_contexts"
                     ]
                   }

compass:           { top_skills_count: 3 }   // number of top skills to surface

assessment:        { assessment_id: N, assessment_type: "pre" | "post" }

passport:          {}   // fully automated; no admin config
```

---

## 5. content_json Schema per StepSubmission Type

```
attendance:        null   // no student content; teacher-only dropdown

reflection:        { text: "..." }    // student free-text response

guided_reading:    {
                     responses: [
                       { category_id: N, text: "..." }
                     ]
                   }

skill_plan:        { text: "..." }    // student free-text textarea

community_forum:   null   // student content lives in GroupPost records

knowledge_map:     null   // student content lives in GroupPost records

compass:           {
                     skills: [
                       {
                         skill_id: N,
                         skill_name_ar: "...",
                         current_level_label: "...",
                         action_plan: "..."
                       }
                     ]
                   }

assessment:        { attempt_id: N }   // pointer to AssessmentAttempt

passport:          null   // system-generated; no student input
```

---

## 6. GroupPost content_json Schemas

```
community_forum:   {
                     description:     "...",
                     uses_in_life:    "...",
                     impact_on_society: "..."
                   }

knowledge_map:     {
                     skill_name:             "...",
                     concept_objective:      "...",
                     associated_values:      "...",
                     governing_principles:   "...",
                     how_to_use:             "...",
                     mature_behaviors:       "...",
                     application_contexts:   "..."
                   }
```

---

## 7. Mermaid ERD

```mermaid
erDiagram
    Journey ||--o{ Phase : contains
    Phase ||--o{ Station : contains
    Station ||--o{ Step : contains

    Step ||--o{ StepSubmission : "one per student"
    Step ||--o{ GroupPost : "group steps only"

    GroupPost ||--o{ GroupReaction : receives
    GroupPost ||--o{ GroupComment : receives
    GroupComment ||--o{ GroupComment : "replies to (parent_id)"

    StepSubmission ||--o| PassportRecord : "triggers on passport step"
    Assessment }|--o{ Step : "linked via config_json.assessment_id"
    AssessmentAttempt ||--o| StepSubmission : "completion updates"

    Category ||--o{ GroupPost : "domain partitions"
    Category ||--o{ Skill : contains

    User ||--o{ StepSubmission : "submits (student)"
    User ||--o{ StepSubmission : "approves (teacher)"
    User ||--o{ GroupPost : "authors"
    User ||--o{ GroupComment : "authors"
    User ||--o{ GroupReaction : "gives"
    User ||--o| PassportRecord : "earns (student)"
```
