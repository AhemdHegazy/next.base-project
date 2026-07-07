# 00 — Journey Overview

> Reading order: **start here** → [01-domain-model](01-domain-model.md)

---

## 1. Purpose

Implement the **رحلة المؤثر المهاري** (Skill Influencer Journey) as an interactive module inside the existing Laravel + React platform. Students progress through a structured sequence of phases, stations, and steps, earning grades at each step and unlocking the next. A student who completes Phase 2 with ≥ 75% overall score earns a **جواز المعرفة المهاري** (Skills Knowledge Passport) and a digital badge.

---

## 2. Scope Boundaries

| Item | In scope | Notes |
|------|----------|-------|
| Phase 1 — التهيئة والانطلاق | ❌ | External / offline; platform receives no data |
| Phase 2 — التأهيل والتأثير (3 stations, 35 h) | ✅ | All 11 steps fully implemented |
| Phase 3 — التقييم والتحفيز | ✅ | Passport issuance, incentive triggers |
| Phase 4 — التوثيق والاغلاق | ✅ | Progress report display, closure |
| منتجات المعرفة (podcasts / قمرة المعرفة) | ❌ | External activity; no platform form |
| Existing assessment engine | ✅ | Reused as-is; not rebuilt |
| Existing `Activity` model | ✅ | Extended in-place — new journey FK columns added |
| Existing `StudentGrade` model | ✅ | Retained; `StepSubmission` is new parallel record |

---

## 3. Glossary

| العربية | English | Notes |
|---------|---------|-------|
| رحلة | Journey | Top-level programme container |
| مرحلة | Phase | Ordered stage within a Journey |
| محطة | Station | Ordered group of steps within a Phase |
| نشاط / خطوة | Step | Single activity unit (replaces old Activity) |
| نشاط رئيسي | Primary Step | Full grade on completion; no rubric tier |
| ميسر | Facilitator / Teacher | The `teacher` role; approves submissions |
| اعتماد الميسر | Facilitator Approval | Dropdown the teacher sets per submission |
| درجة | Grade / Points | Numeric score awarded at approval |
| الأعلى | Upper Grade | Points at مؤثر tier |
| الأقل | Lower Grade | Points at عادي tier |
| مؤشر الاستحقاق | Eligibility Indicator | Mechanism triggering the grade (dropdown / automated) |
| معيار الاستحقاق | Eligibility Criterion | Rule deciding upper vs lower tier |
| مجال | Domain | One of the 4 skill domains; sourced from assessment Categories |
| مهارة | Skill | Child entity of a Domain in the assessment |
| قياس قبلي | Pre-Assessment | القياس المهاري القبلي step |
| قياس بعدي | Post-Assessment | القياس المهاري البعدي step |
| جواز المعرفة المهاري | Skills Knowledge Passport | PDF + web certificate issued at ≥75% |
| شارة | Badge | Digital badge issued with passport |
| تقديم | Submission | A student's response record for a step |
| صندوق توجيه | Guidance Box | Teacher's private note to the student |
| عادي | Standard | Lower-grade tier (adequate participation) |
| مؤثر | Influencer | Upper-grade tier (deep, impactful participation) |
| اكتشاف وحافزية | Discovery & Motivation | Station 1 label |
| فهم واكتساب | Understanding & Acquisition | Station 2 label |
| انعكاس وتأثير | Reflection & Impact | Station 3 label |

---

## 4. Journey Structure at a Glance

```mermaid
flowchart TD
    P1["Phase 1 — التهيئة والانطلاق\n(External / offline)"]
    P2["Phase 2 — التأهيل والتأثير\n35 hours"]
    P3["Phase 3 — التقييم والتحفيز"]
    P4["Phase 4 — التوثيق والاغلاق"]

    P1 -->|admin clears| P2
    P2 --> S1 & S2 & S3
    S1["Station 1 — الاكتشاف والحافزية\n4 hours\n5 steps"] -->|all approved| S2
    S2["Station 2 — الفهم والاكتساب\n14 hours\n4 steps"] -->|all approved| S3
    S3["Station 3 — الانعكاس والتأثير\n17 hours\n3 steps"] -->|all approved| P3
    P3 -->|passport issued| P4
```

### Phase 2 step list

| Station | # | النشاط | Primary? | الأعلى | الأقل |
|---------|---|--------|---------|--------|-------|
| S1 | 1 | اللقاء التعريفي | ✓ | 5 | — |
| S1 | 2 | مجالس السفراء | — | 5 | 3 |
| S1 | 3 | القياس المهاري القبلي | ✓ | 10 | — |
| S1 | 4 | مساحات التأمل | — | 5 | 3 |
| S1 | 5 | القراءة الموجهة | — | 10 | 6 |
| S2 | 6 | ورش التأهيل التفاعلية | ✓ | 10 | — |
| S2 | 7 | الخطط المهارية | — | 10 | 5 |
| S2 | 8 | مجتمعات التطبيق المهاري | — | 10 | 8 |
| S2 | 9 | خرائط المعرفة | — | 15 | 8 |
| S3 | 10 | البوصلة المهارية | — | 10 | 7 |
| S3 | 11 | القياس المهاري البعدي | ✓ | 10 | — |
| S3 | 12 | تصميم جواز المعرفة + الشارة | — | — | — |

**Phase 2 maximum: 103 points.**

---

## 5. Key Design Decisions

1. **Activity model extended** — the existing `activities` table gains new journey FK columns (`journey_id`, `phase_id`, `station_id`) and step-type fields via `ALTER TABLE`. No table is dropped. `StepSubmission` (`step_submissions`) is a new table pointing to `activities.id` as the step.
2. **Assessment engine reused** — القياس steps link to an existing `Assessment` record via `config_json`; attempt completion auto-approves the step.
3. **4 Domains = linked assessment categories** — مجالات are the `Category` records belonging to the pre-assessment, not separately seeded. Dynamic based on which assessment is attached.
4. **منتجات المعرفة excluded** — offline activity; no form or grade tracked in the platform.
5. **Sequential progression** — step N+1 is locked until step N reaches `approved` status.
6. **Teacher = ميسر** — the `teacher` role performs all approvals; the student's assigned teacher (from existing `teacher_student` pivot) is the approver.
