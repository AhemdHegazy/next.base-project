# 05 — Admin Experience

> Previous: [04-step-types](04-step-types.md) | Next: [06-student-experience](06-student-experience.md)

---

## 1. Journey Builder Overview

The admin builds the journey through a dedicated section of the admin panel. The hierarchy is: **Journey → Phase → Station → Step**. Each level is managed through nested list views with inline drag-and-drop reordering.

---

## 2. Journey Management

**Route:** `/admin/journeys`

### List view
- Table of journeys with columns: title, status (active/inactive), phases count, created date.
- "New Journey" button → creation form.
- One journey can be set as active (others are inactive/draft).

### Create/Edit form
Fields:
- `title_ar` (required)
- `title_en` (required)
- `description_ar` / `description_en` (optional)
- `is_active` toggle

---

## 3. Phase Management

**Route:** `/admin/journeys/:id/phases`

### List view
- Drag-and-drop sortable list of phases.
- Each row: drag handle, phase title, duration label, step count, external badge, actions (edit/delete).
- "Add Phase" button → inline form or slide-over.

### Create/Edit form
Fields:
- `title_ar` / `title_en`
- `duration_hours` (display only)
- `is_external` toggle (Phase 1 = true; no steps authored for external phases)

### Reorder
- Drag-and-drop updates `order` field.
- PUT `/admin/journeys/:id/phases/reorder` with `{ ids: [3,1,2] }` array.

---

## 4. Station Management

**Route:** `/admin/journeys/:id/phases/:phase_id/stations`

### List view
- Nested under phase. Drag-and-drop sortable.
- Each row: drag handle, title, duration, step count, actions.

### Create/Edit form
- `title_ar` / `title_en`
- `duration_hours`

---

## 5. Step Management

**Route:** `/admin/journeys/:id/phases/:phase_id/stations/:station_id/steps`

### List view
- Drag-and-drop sortable list of steps within the station.
- Each row:
  - Drag handle
  - Step number (auto, from order)
  - Title (AR)
  - Type badge (color-coded)
  - Primary badge (نشاط رئيسي) if applicable
  - Grade: الأعلى / الأقل display
  - Actions: Edit / Delete

### Drag-and-drop reorder persistence
- Library: `@dnd-kit/sortable` (already used elsewhere in admin UI) or `react-beautiful-dnd`.
- On drop: optimistic UI update → `PUT /admin/stations/:id/steps/reorder` with `{ ids: [...] }`.
- All subsequent step unlock logic uses the persisted `order` column.

### Create/Edit step — common fields
| Field | UI | Notes |
|-------|----|-------|
| title_ar | Input | Required |
| title_en | Input | Required |
| type | Select | Enum; changing type resets config_json |
| is_primary | Toggle | When on: grade_lower hidden, approval_indicator locked to type's default |
| grade_upper | Number input | |
| grade_lower | Number input | Hidden when is_primary = true |
| approval_indicator | Read-only label | Derived from type |
| criterion_lower_ar | Textarea | Hidden when is_primary = true |
| criterion_upper_ar | Textarea | |
| is_active | Toggle | |

### Type-specific config fields (appear below common fields)

**`attendance`:** No extra fields.

**`reflection`:**
- Subtype select: `مجالس السفراء` / `مساحات التأمل`
- Prompt AR textarea
- Prompt EN textarea

**`guided_reading`:**
- Domain prompts table: one row per assessment Category linked to the pre-assessment step.
- Each row: domain name (read-only), Prompt AR input, Prompt EN input.
- Admin must first configure the `assessment` step (القياس القبلي) so categories are known.

**`skill_plan`:**
- Prompt AR textarea
- Prompt EN textarea

**`community_forum`:**
- No per-domain config (uses assessment categories).
- Preview note: "ستُنشأ 4 لوحات مجتمعية تلقائياً بناءً على مجالات الاختبار."

**`knowledge_map`:**
- No per-domain config.
- Preview note: "ستُنشأ 4 خرائط معرفية تلقائياً بناءً على مجالات الاختبار."

**`compass`:**
- top_skills_count: Number input (default 3).

**`assessment`:**
- Assessment select (searchable dropdown of existing `Assessment` records).
- Assessment type radio: `القياس القبلي` / `القياس البعدي`.

**`passport`:**
- No config. "يُصدر تلقائياً عند اكتمال المرحلة الثانية بنسبة ≥ 75%."

---

## 6. Step Indicator & Criterion Display

After a step is saved, the admin sees a read-only summary card:

```
┌─────────────────────────────────────────────────────┐
│ مؤشر الاستحقاق: اعتماد الميسر                      │
│ معيار الأقل (عادي): إجابة محدودة                    │
│ معيار الأعلى (مؤثر): استفسارات شاملة للمجالات الأربع │
└─────────────────────────────────────────────────────┘
```

This is a confirmation that the grading logic is configured correctly.

---

## 7. Journey Preview

**Route:** `/admin/journeys/:id/preview`

Admin can view the journey as a read-only student-perspective timeline:
- Phase cards → Station cards → Step cards in order.
- Grades shown per step.
- Total grade displayed: "المجموع: 103 نقطة".
- No actual step completion — preview only.

---

## 8. Seeding the First Journey

The initial journey (Phase 2 with 3 stations, 11 steps + passport) can be seeded via a Laravel `JourneySeeder` using the exact values from the spec table. The seeder is run once in production; admin can adjust via the UI afterward.
