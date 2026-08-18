# MASTER PROMPT — جواز المعرفة & الشارة redesign (run order + shared context)

> Index for four Claude Code prompts that redesign the **passport (جواز المعرفة المهاري)** and **badge
> (شارة المؤثر المهاري)**. Run each prompt file **in order**, one Claude Code session per file, verifying
> (`php artisan test`, `vendor/bin/pint`, `composer analyze`, `npm run build`, ESLint) before moving on.
> Repo root: `D:\Projects\Devolopment\bis.socitiesskill`.

## What we're building (from the client's request)

1. **Remove** the passport design's «المسار المستقبلي الافتراضي», «الدور الافتراضي» and «العنوان الفرعي»
   fields — the student now picks their **path** and **role** in the **البوصلة (compass)** from the same
   `career_paths` list managed at `/admin/career-paths`, and those flow onto the passport.
2. **Redesign the passport as two uploaded images** — a **cover** and an **inner page** (which already has
   the labels «المجال / اسم الطالب / المدرسة / المدينة / الدور / المسار المستقبلي» printed on it) — and let
   the admin **drag the dynamic values onto the inner image**, position them, **preview**, and **download a
   sample PDF in the same Arabic font** students receive. (School & city come from the student profile.)
3. **Student passport & badge viewer** — the student sees the two images stacked with their data on them
   and downloads them as images + PDF; the badge shows with the student's **name beneath it** and downloads
   as one image.
4. **Facilitator / coordinator / admin** — view + download each qualifying student's passport & badge, and
   see **how many earned the passport** and **how many earned the المؤثر المهاري**, overall **and per
   مجال (category)**.

## Run order

| # | File | What it does | Depends on |
|---|------|--------------|------------|
| P1 | `passport-fields-cleanup-feature-prompt.md` | Drop `default_future_path`/`default_role`/`subtitle_ar`; passport reads path/role from the compass | — (compass Part B ideally already built) |
| P2 | `passport-image-layout-editor-feature-prompt.md` | Two‑image design (`cover`+`inner`) + drag‑and‑drop `field_positions` editor + live preview + real‑font sample PDF | P1 |
| P3 | `passport-student-viewer-feature-prompt.md` | Student passport viewer (images + text, download) + badge‑with‑name download | P2 (reuses `PassportRender`) |
| P4 | `passport-badge-stats-downloads-feature-prompt.md` | Per‑domain passport/badge counts + view/download for teacher/manager/admin | independent (reads existing data) |

P4 can be run any time after P1; P2→P3 are the strict chain.

## Stack / conventions (all four)

- **Backend**: Laravel API (domain‑structured under `app/Domain/*`, `app/Http/Controllers/Api/{Role}`),
  mPDF for the passport PDF (`App\Domain\Passport\Services\PassportPdfService` +
  `resources/views/passport/certificate.blade.php`), Sanctum + `role:` middleware, Pest tests.
- **Frontend**: React + TS + Vite + Tailwind + shadcn/ui, **RTL Arabic**, sonner toasts, forms per
  `CLAUDE.md` (`handleFormError` + `FieldError`, never `useToast`). Services in `src/services/*ApiService.ts`.
- **Roles**: `admin` = الأدمن, `manager` = المنسق (coordinator), `teacher` = الميسر (facilitator),
  `student` = الطالب.

## Key existing facts the prompts rely on (verified)

- `passport_designs` (per `journey_id`+`category_id`): `cover_color, cover_image_path, badge_image_path`
  (+ P2 adds `inner_image_path`, `field_positions`). Model `App\Models\PassportDesign`.
- `passport_records` (per student, unique): `category_id, has_badge, total_score, uuid, pdf_path,
  badge_path, fields_json{student_name,school,city,domain,future_path,role}`.
  `has_badge=true` ⇒ earned the المؤثر المهاري badge; a row ⇒ earned the passport.
- Passport issuance: `App\Jobs\CheckPassportEligibility` (passport when journey finished + points ≥
  `journey.passport_threshold`; badge when ≥ `badge_threshold`; category = compass `chosen_category_id`).
- `career_paths` (per category): `name, type: 'path'|'role', order`. The compass stores `chosen_path` /
  `chosen_role` / `chosen_category_id` on its `StepSubmission.content_json` (see `compass-step-prompt.md`).
- Student profile supplies **المدرسة** (`school.name`) and **المدينة** (`school.area.name` / `user.area.name`).
- Admin design screen: `src/pages/admin/PassportDesignPage.tsx`, route
  `/admin/journeys/:journeyId/passport-design`; service `adminApi.passportDesigns`.
- Stats today: `Api/Admin/JourneyOverviewController` already counts passports/badges overall + per
  area/manager/teacher (P4 adds the per‑**category** breakdown + manager/teacher parity).

## Definition of done (whole initiative)

- [ ] Passport design has no default path/role/subtitle; passport shows the student's compass path & role.
- [ ] Admin designs the passport from two images with drag‑placed fields and downloads a correct‑font
      sample PDF; issued passports render the same way.
- [ ] Students view + download their passport (images + PDF) and badge (image with their name).
- [ ] Facilitator/coordinator/admin view + download student passports & badges and see per‑domain counts
      of passport holders and المؤثر المهاري holders.
- [ ] All backend green (`php artisan test`, `pint`, `analyze`); frontend green (`npm run build`, ESLint);
      RTL Arabic throughout.
