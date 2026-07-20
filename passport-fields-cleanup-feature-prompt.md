# Claude Code Prompt — P1 · Passport design cleanup + source المسار/الدور from the compass

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). **Run this first** — it removes three now‑obsolete
> fields from the passport design and makes the passport read the student's **المسار المستقبلي (path)**
> and **الدور (role)** from their compass choice instead of from static design defaults. P2 then builds
> the new two‑image designer on top of the cleaned‑up screen.
>
> Backend first (migration → model → controller → eligibility job → blade), then the small frontend
> edits, then verify. Match existing conventions exactly (see `CLAUDE.md`).

---

## Goal

The `passport_designs` table currently carries three per‑category text fields that no longer belong
there, because the student now **chooses** their future path and role in the **البوصلة المهارية
(compass)** step from the same `career_paths` list the admin manages at `/admin/career-paths`:

- `default_future_path` — «المسار المستقبلي الافتراضي»
- `default_role` — «الدور الافتراضي» (was hard‑defaulted to `مؤثر مهاري`)
- `subtitle_ar` — «العنوان الفرعي (اختياري)»

**Remove all three** from the design (DB, model, controller, admin page, types). In their place, when a
passport is issued, populate the passport record's `fields_json.future_path` and `fields_json.role`
from the student's **compass submission** (`chosen_path` / `chosen_role`), falling back gracefully.

## Data that already exists (verified)

- **`passport_designs`** (`backend/database/migrations/2026_07_08_000003_create_passport_designs_table.php`):
  columns `journey_id, category_id, cover_color, cover_image_path, badge_image_path,
  default_future_path, default_role, subtitle_ar`. Model `App\Models\PassportDesign` lists those in
  `$fillable`. Controller `Api/Admin/PassportDesignController` validates/fills/echoes them in
  `index()` and `upsert()`.
- **`passport_records.fields_json`** already has the keys
  `{ student_name, school, city, domain, future_path, role }` (see the migration comment and
  `App\Models\PassportRecord`). The passport blade `resources/views/passport/certificate.blade.php`
  already renders `$fields['future_path']` and `$fields['role']` (role falls back to `مؤثر مهاري`).
- **Compass choices** live on the compass `StepSubmission.content_json` as
  `chosen_path = {id, name}` and `chosen_role = {id, name}` (see `compass-step-prompt.md` — Part B;
  `chosen_category_id` is already consumed by the eligibility job). `career_paths` rows are
  `{ category_id, name, type: 'path'|'role', order }`.
- **`CheckPassportEligibility`** (`backend/app/Jobs/CheckPassportEligibility.php`) builds `$fieldsJson`
  with `'future_path' => ''` and `'role' => 'مؤثر مهاري'` hard‑coded, right after it reads
  `chosen_category_id` from the compass submission.
- Admin page `src/pages/admin/PassportDesignPage.tsx`; types `src/types/passport.ts`
  (`PassportDesignRecord`).

## Scope decisions (don't re‑ask)

- **Drop the three columns** with a real migration (down() re‑adds them nullable). Do **not** leave them
  in place "just in case."
- **Passport role/path come from the compass, always** — never from the design. If the student has no
  compass submission (or the compass step doesn't exist / didn't capture a path/role), fall back to
  `future_path = ''` and `role = 'مؤثر مهاري'` (unchanged behaviour, so nothing breaks).
- **`has_badge` is unchanged** — the «بادج المؤثر المهاري» is still earned by crossing
  `badge_threshold`. The role text on the passport is now the student's *chosen* role; the badge is a
  separate thing. Keep them independent.
- No new routes, resources, or endpoints. Arabic + RTL throughout; sonner + `CLAUDE.md` form rules.

> **Dependency note:** this reads `chosen_path` / `chosen_role` from the compass. If the compass Part B
> (path/role dropdowns) from `compass-step-prompt.md` is not built yet, this prompt still applies safely
> — the fallback keeps the old values until the compass starts writing those keys. If you want the
> path/role to actually appear, run the compass prompt too.

## BACKEND

### 1) Migration — drop the three columns

Create `backend/database/migrations/2026_07_18_000001_drop_defaults_from_passport_designs_table.php`:

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('passport_designs', function (Blueprint $table) {
            $table->dropColumn(['default_future_path', 'default_role', 'subtitle_ar']);
        });
    }

    public function down(): void
    {
        Schema::table('passport_designs', function (Blueprint $table) {
            $table->string('default_future_path', 255)->nullable();
            $table->string('default_role', 255)->nullable();
            $table->string('subtitle_ar', 255)->nullable();
        });
    }
};
```

### 2) Model — `backend/app/Models/PassportDesign.php`

Remove `'default_future_path', 'default_role', 'subtitle_ar'` from `$fillable`. Leave the image
accessors untouched.

### 3) Controller — `backend/app/Http/Controllers/Api/Admin/PassportDesignController.php`

- In `upsert()`: delete the three keys from the `$request->validate([...])` rules and from the
  `$design->fill([...])` array.
- In both `index()` and `upsert()`: delete `default_future_path`, `default_role`, `subtitle_ar` from
  the returned `design` payload array. Keep `cover_color`, `cover_image_url`, `badge_image_url`, `id`.

### 4) Eligibility job — `backend/app/Jobs/CheckPassportEligibility.php`

Right after the block that resolves `$chosenCategoryId` from the compass submission, also read the
chosen path/role from the **same** `$compassSub`, then use them when building `$fieldsJson`:

```php
// Path/role the student chose in the compass (Part B). Fall back to the old
// defaults so a journey without a compass path/role still issues cleanly.
$chosenPathName = data_get($compassSub?->content_json, 'chosen_path.name') ?: '';
$chosenRoleName = data_get($compassSub?->content_json, 'chosen_role.name') ?: 'مؤثر مهاري';
```

Then in `$fieldsJson`:

```php
'future_path'  => $chosenPathName,
'role'         => $chosenRoleName,
```

> `$compassSub` is already fetched a few lines above for `chosen_category_id`. If that lookup is inside
> an `if ($compassStep) { … }` block, hoist `$chosenPathName`/`$chosenRoleName` so they're defined (with
> the fallbacks) even when there's no compass step — don't let an undefined variable slip through.

### 5) Blade — `backend/resources/views/passport/certificate.blade.php`

No structural change needed (it already prints `$fields['future_path']` and `$fields['role']`). Only
**if** you find any reference to a design `subtitle_ar` / `default_role` / `default_future_path` in this
blade or in `PassportPdfService`, remove it. (There shouldn't be — the blade reads `$fields`.)

## FRONTEND

### 6) Types — `src/types/passport.ts`

Remove `default_future_path`, `default_role`, `subtitle_ar` from `PassportDesignRecord`.

### 7) Admin page — `src/pages/admin/PassportDesignPage.tsx`

Remove every trace of the three fields:

- `DesignForm` interface: drop `default_future_path`, `default_role`, `subtitle_ar`.
- `emptyForm()`: drop them.
- `load()`: drop them from the per‑category `next[...]` mapping.
- `save()`: drop the three `fd.append(...)` lines.
- JSX: delete the three `<Input>` blocks («المسار المستقبلي الافتراضي», «الدور الافتراضي»,
  «العنوان الفرعي (اختياري)») and their `<FieldError>`s inside the «بادج المؤثر المهاري» card.
- The «معاينة الجواز» live preview and `generateSamplePdf()` currently reference `form.subtitle_ar`,
  `form.default_role`, `form.default_future_path`. Remove those references (the sample text lines and
  the preview subtitle line). Keep the rest of the preview working with `cover_color` / images /
  category name.

> Leave the cover color + cover image + badge image controls exactly as they are — P2 reworks this
> screen next and will reuse them.

## Tests (Pest)

Extend/adjust `backend/tests/Feature/` passport coverage:

- **Migration/model**: after migrating, `Schema::hasColumn('passport_designs', 'default_role')` is
  `false` (likewise the other two).
- **Eligibility → fields_json**: seed an active journey (with `passport_threshold`), a `compass` step
  whose submission `content_json` has `chosen_category_id`, `chosen_path = {id,name:'مطور تطبيقات'}`,
  `chosen_role = {id,name:'مبتكر رقمي'}`, and a student who has finished the journey above the
  threshold. Dispatch `CheckPassportEligibility` and assert the created `PassportRecord.fields_json`
  has `future_path === 'مطور تطبيقات'` and `role === 'مبتكر رقمي'`.
- **Fallback**: same but with **no** compass path/role → `future_path === ''` and
  `role === 'مؤثر مهاري'`.

Frontend: `npm run build` clean; ESLint clean on changed files.

## Definition of done

- [ ] `php artisan migrate` drops the three columns; `php artisan test` green; `vendor/bin/pint` +
      `composer analyze` clean.
- [ ] Issued passports show the student's compass‑chosen path & role in the PDF (fallback otherwise).
- [ ] `npm run build` green; the passport‑design screen no longer shows the three removed inputs and
      still saves cover color / cover image / badge image.

## Constraints

1. Real migration that actually drops the columns (reversible in `down()`).
2. Path/role on the passport come from the compass submission, never from the design; graceful fallback
   to `''` / `مؤثر مهاري`.
3. Remove the three fields from **every** consumer (migration, model, controller `index`+`upsert`,
   types, admin page form/preview/sample). No dangling references.
4. Don't touch badge‑earning logic (`has_badge` / `badge_threshold`).
5. RTL Arabic + sonner + `CLAUDE.md` form‑error rules preserved.
