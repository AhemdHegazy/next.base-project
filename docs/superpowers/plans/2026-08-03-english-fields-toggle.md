# English Fields Toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add one platform-wide switch in admin settings that hides every English input across the system, and make all English content fields genuinely optional so nothing blocks a save when it's off.

**Architecture:** A boolean `english_fields_enabled` on the `site_settings` singleton is served through the already-public `GET /public/site-config` endpoint, so admin, manager and teacher pages all read it without auth. A React context loads it once at app start and a `useEnglishFields()` hook exposes three values that every bilingual form consumes: a render guard, a label transformer, and a grid class that collapses a two-column pair to one column. Separately, eleven `NOT NULL` English columns become nullable and every `required` rule on an English field is relaxed.

**Tech Stack:** Laravel 11 + Pest (backend), React 18 + TypeScript + Vite + Tailwind + shadcn/ui (frontend), Vitest + react-test-renderer (frontend tests).

**Spec:** `docs/superpowers/specs/2026-08-03-english-fields-toggle-design.md`

---

## Global Constraints

These apply to **every** task. Read them before starting any task.

### Project conventions (from `CLAUDE.md`)

- Toasts are **always** `import { toast } from 'sonner'`. Never `useToast`.
- Form catch blocks call `handleFormError(err, setFieldErrors, 'رسالة عربية')` — one call, nothing else.
- Inline errors: `className={cn(fieldErrors.x && 'border-destructive')}` + `<FieldError msg={fieldErrors.x} />`.
- Dialog open handlers reset `setFieldErrors({})`.
- All user-facing copy is Arabic.

### Environment safety

- Run backend tests **only** via `php artisan test` from `backend/`. `phpunit.xml` pins `DB_DATABASE=baseproject_test`, which is what keeps `RefreshDatabase` off the dev database.
- **Never** run `php artisan migrate:fresh`, `migrate:refresh`, `db:wipe`, or any artisan command with `--env=testing`. There is no `.env.testing`, so `--env=testing` silently falls back to `.env` and points at the **development** database.
- To apply a new migration to dev, use plain `php artisan migrate` (forward-only).

### Known-broken gates — do not report these as your failures

- The backend suite fails ~212 tests on untouched `master`. Acceptance is: your new tests pass, and no test that passed before your change fails after it. Capture a baseline before you start.
- `npx tsc --noEmit` type-checks **zero** files here (root `tsconfig.json` is `files: []` + project references). The real check is `npx tsc -p tsconfig.app.json`, which has pre-existing errors. Capture the baseline error count and confirm your change does not increase it.
- `npm run build` is Vite-only and does not type-check. It is not a type gate.

### The editing recipe

Tasks 5–9 apply this recipe. It is defined once here; each task lists exactly which files and which label strings.

**Hook import and call** — add to the component:

```tsx
import { useEnglishFields } from '@/hooks/useEnglishFields';
// ...inside the component, near the other hooks:
const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
```

**A. Form field pair.** Before:

```tsx
<div className="space-y-2">
  <Label>الاسم (عربي)</Label>
  <Input className={cn(fieldErrors.name_ar && 'border-destructive')} value={form.name_ar} onChange={…} />
  <FieldError msg={fieldErrors.name_ar} />
</div>
<div className="space-y-2">
  <Label>الاسم (إنجليزي)</Label>
  <Input className={cn(fieldErrors.name_en && 'border-destructive')} value={form.name_en} onChange={…} />
  <FieldError msg={fieldErrors.name_en} />
</div>
```

After:

```tsx
<div className={pairGrid}>
  <div className="space-y-2">
    <Label>{arLabel('الاسم')}</Label>
    <Input className={cn(fieldErrors.name_ar && 'border-destructive')} value={form.name_ar} onChange={…} />
    <FieldError msg={fieldErrors.name_ar} />
  </div>
  {enFields && (
    <div className="space-y-2">
      <Label>الاسم (إنجليزي)</Label>
      <Input className={cn(fieldErrors.name_en && 'border-destructive')} value={form.name_en} onChange={…} />
      <FieldError msg={fieldErrors.name_en} />
    </div>
  )}
</div>
```

Keep the existing `onChange` bodies byte-for-byte. Only the wrapper, the Arabic `<Label>` and the English block's guard change.

**B. Column config array.** The array is a module-level constant, so it cannot call the hook. Filter it at the call site instead:

```tsx
// module level — unchanged
const AREAS_COLS: ColumnConfig<AreasCol>[] = [ …unchanged… ];

// inside the component:
const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
const columns = useMemo(
  () => (enFields ? AREAS_COLS : AREAS_COLS.filter(c => !String(c.key).endsWith('_en'))),
  [enFields],
);
const { isVisible, toggleColumn, visibleColumns } = useColumnVisibility(columns, 'admin-areas-cols');
```

Then pass `columns` (not `AREAS_COLS`) to `<ColumnToggle columns={…} …/>`. Add `useMemo` to the React import if it isn't already there.

**C. Table head and cell.** Filtering the column array is **not** sufficient — `useColumnVisibility` restores its visible set from `sessionStorage`, so a session created before the toggle keeps reporting `name_en` as visible. Guard on both:

```tsx
<TableHead className={cn('text-right', !(enFields && isVisible('name_en')) && 'hidden')}>الاسم (إنجليزي)</TableHead>
…
<TableCell className={cn('text-right', !(enFields && isVisible('name_en')) && 'hidden')}>{area.name_en}</TableCell>
```

For a `<TableHead>` with no `isVisible` guard today (e.g. `manager/SchoolsPage`), use `className={cn(!enFields && 'hidden')}`.

**D. View-dialog rows.** Before:

```tsx
{[
  ['الاسم (عربي)', viewItem?.name_ar],
  ['الاسم (إنجليزي)', viewItem?.name_en],
  ['Slug', viewItem?.slug],
].map(([label, value]) => (
```

After:

```tsx
{([
  [arLabel('الاسم'), viewItem?.name_ar],
  ...(enFields ? [['الاسم (إنجليزي)', viewItem?.name_en]] : []),
  ['Slug', viewItem?.slug],
] as [string, unknown][]).map(([label, value]) => (
```

**E. Excel export column definitions are OUT OF SCOPE.** Leave every `exportToExcel(…, [{ key: 'name_en', header: … }], …)` array exactly as it is. Downstream consumers depend on the file shape.

**F. Grid/card previews that render `{item.name_en}` as secondary text** (e.g. `AreasPage.tsx:255`) get a plain guard: `{enFields && <p className="text-sm text-muted-foreground">{area.name_en}</p>}`.

### `arLabel` reference

`arLabel('الاسم')` returns `'الاسم (عربي)'` when English is on, `'الاسم'` when off. Pass the **bare** noun — no parentheses, no suffix. Mapping for the strings in this codebase:

| Existing Arabic label | Replace with |
|---|---|
| `الاسم (عربي)` | `{arLabel('الاسم')}` |
| `العنوان (عربي)` | `{arLabel('العنوان')}` |
| `الوصف (عربي)` | `{arLabel('الوصف')}` |
| `النص (عربي)` | `{arLabel('النص')}` |
| `السؤال (عربي)` | `{arLabel('السؤال')}` |
| `الإجابة (عربي)` | `{arLabel('الإجابة')}` |
| `المحتوى (عربي)` | `{arLabel('المحتوى')}` |
| `التسمية (عربي)` | `{arLabel('التسمية')}` |
| `اسم الشريك (عربي)` | `{arLabel('اسم الشريك')}` |
| `نص السؤال (عربي)` | `{arLabel('نص السؤال')}` |
| `التعليمات للطالب (عربي)` | `{arLabel('التعليمات للطالب')}` |

Some Arabic labels have no `(عربي)` suffix today (e.g. `العنوان بالعربية`). Leave those alone — only the parenthesised pairs change.

---

## File Structure

**Backend — created**
- `backend/database/migrations/2026_08_04_000001_add_english_fields_enabled_to_site_settings_table.php` — the flag column.
- `backend/database/migrations/2026_08_04_000002_make_remaining_english_fields_nullable.php` — eleven columns to nullable.
- `backend/tests/Feature/Admin/EnglishFieldsToggleTest.php` — flag round-trip + public exposure.
- `backend/tests/Feature/Admin/EnglishFieldsOptionalTest.php` — every relaxed endpoint accepts an absent English key.

**Backend — modified**
- `app/Models/SiteSetting.php`, `app/Http/Requests/Admin/UpdateSiteSettingsRequest.php`, `app/Http/Resources/SiteSettingResource.php`, `app/Domain/SiteConfig/Services/SiteConfigService.php` — the flag.
- 7 `Store*Request` + 7 `Update*Request` classes, 6 controllers — the relaxed rules.

**Frontend — created**
- `src/contexts/UiConfigContext.tsx` — loads and holds the flag. One responsibility: fetching and caching platform UI config.
- `src/hooks/useEnglishFields.ts` — the consumption API. Kept separate from the context so pages import a small, purpose-named hook rather than reaching into a config object.
- `src/hooks/useEnglishFields.test.tsx` — unit test for the label/grid derivation.
- `src/components/admin/site-settings/GeneralTab.tsx` — the switch UI, matching the other tabs' shape.

**Frontend — modified**
- `src/App.tsx` — mount the provider.
- `src/pages/admin/SiteSettingsPage.tsx` + `src/components/admin/site-settings/useSiteSettings.ts` — new tab and field.
- 15 admin pages, 2 manager pages, 4 site-settings tabs — apply the recipe.

---

### Task 1: Backend — the `english_fields_enabled` flag

**Files:**
- Create: `backend/database/migrations/2026_08_04_000001_add_english_fields_enabled_to_site_settings_table.php`
- Modify: `backend/app/Models/SiteSetting.php`
- Modify: `backend/app/Http/Requests/Admin/UpdateSiteSettingsRequest.php`
- Modify: `backend/app/Http/Resources/SiteSettingResource.php`
- Modify: `backend/app/Domain/SiteConfig/Services/SiteConfigService.php`
- Test: `backend/tests/Feature/Admin/EnglishFieldsToggleTest.php`

**Interfaces:**
- Consumes: nothing.
- Produces: `site_settings.english_fields_enabled` (boolean, default `true`); the key `english_fields_enabled` in both the `GET /api/v1/admin/site-settings` resource and the `GET /api/v1/public/site-config` payload. Task 3 reads the public one; Task 4 writes through the admin one.

- [ ] **Step 1: Capture the backend test baseline**

```bash
cd backend && php artisan test 2>&1 | tail -5 > /tmp/backend-baseline.txt && cat /tmp/backend-baseline.txt
```

Expected: a summary line such as `Tests: 212 failed, 101 passed`. Record the exact numbers — this is what "no regression" is measured against. Do not treat the failures as yours.

- [ ] **Step 2: Write the failing test**

Create `backend/tests/Feature/Admin/EnglishFieldsToggleTest.php`:

```php
<?php

use App\Domain\SiteConfig\Services\SiteConfigService;
use App\Models\SiteSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
});

test('english fields are enabled by default', function () {
    expect(SiteSetting::current()->english_fields_enabled)->toBeTrue();
});

test('an admin can turn the english fields off', function () {
    $this->actingAs($this->admin, 'sanctum')
        ->putJson('/api/v1/admin/site-settings', ['english_fields_enabled' => false])
        ->assertOk()
        ->assertJsonPath('data.english_fields_enabled', false);

    expect(SiteSetting::current()->fresh()->english_fields_enabled)->toBeFalse();
});

test('the public site config exposes the flag so every role can read it', function () {
    SiteSetting::current()->update(['english_fields_enabled' => false]);
    SiteConfigService::flush();

    $this->getJson('/api/v1/public/site-config')
        ->assertOk()
        ->assertJsonPath('data.english_fields_enabled', false);
});

test('saving the flag flushes the public cache so other admins are not stale', function () {
    $this->getJson('/api/v1/public/site-config')->assertJsonPath('data.english_fields_enabled', true);

    $this->actingAs($this->admin, 'sanctum')
        ->putJson('/api/v1/admin/site-settings', ['english_fields_enabled' => false])
        ->assertOk();

    $this->getJson('/api/v1/public/site-config')->assertJsonPath('data.english_fields_enabled', false);
});
```

- [ ] **Step 3: Run the test to verify it fails**

```bash
cd backend && php artisan test tests/Feature/Admin/EnglishFieldsToggleTest.php
```

Expected: FAIL. The first test errors on an undefined property / unknown column `english_fields_enabled`.

- [ ] **Step 4: Write the migration**

Create `backend/database/migrations/2026_08_04_000001_add_english_fields_enabled_to_site_settings_table.php`:

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * One platform-wide switch for the English inputs. Defaults to true so applying
 * this migration changes nothing until an admin flips it in the settings screen.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('site_settings', function (Blueprint $table) {
            $table->boolean('english_fields_enabled')->default(true)->after('id');
        });
    }

    public function down(): void
    {
        Schema::table('site_settings', function (Blueprint $table) {
            $table->dropColumn('english_fields_enabled');
        });
    }
};
```

- [ ] **Step 5: Add the field to the model**

In `backend/app/Models/SiteSetting.php`, add `'english_fields_enabled',` as the **first** entry of `$fillable` (before `'contact_email'`), and add to `$casts`:

```php
    protected $casts = [
        'english_fields_enabled'   => 'boolean',
        'contact_email_visible'    => 'boolean',
        // …the rest unchanged…
    ];
```

- [ ] **Step 6: Allow it through validation**

In `backend/app/Http/Requests/Admin/UpdateSiteSettingsRequest.php`, add to the `rules()` array:

```php
            'english_fields_enabled' => 'sometimes|boolean',
```

- [ ] **Step 7: Expose it on the admin resource**

In `backend/app/Http/Resources/SiteSettingResource.php`, add as the second entry of the returned array, right after `'id'`:

```php
            'english_fields_enabled'   => $this->english_fields_enabled,
```

- [ ] **Step 8: Expose it on the public payload**

In `backend/app/Domain/SiteConfig/Services/SiteConfigService.php`, inside the `Cache::remember` closure in `publicConfig()`, add the key to the returned array:

```php
            return [
                'english_fields_enabled' => $settings->english_fields_enabled,
                'stats'                  => $this->stats(),
                'partners'               => $this->partners(),
                'contact'                => $this->contact($settings),
                'social'                 => $this->social($settings),
            ];
```

- [ ] **Step 9: Run the test to verify it passes**

```bash
cd backend && php artisan test tests/Feature/Admin/EnglishFieldsToggleTest.php
```

Expected: PASS, 4 tests.

- [ ] **Step 10: Apply the migration to the dev database**

```bash
cd backend && php artisan migrate
```

Expected: `2026_08_04_000001_add_english_fields_enabled_to_site_settings_table … DONE`. Forward-only — do not use `migrate:fresh`.

- [ ] **Step 11: Confirm the existing site-config tests still pass**

```bash
cd backend && php artisan test tests/Feature/Admin/SiteConfigTest.php
```

Expected: same result as before your change. The new key is additive, so `assertJsonStructure` assertions are unaffected.

- [ ] **Step 12: Commit**

```bash
git add backend/database/migrations/2026_08_04_000001_add_english_fields_enabled_to_site_settings_table.php \
        backend/app/Models/SiteSetting.php \
        backend/app/Http/Requests/Admin/UpdateSiteSettingsRequest.php \
        backend/app/Http/Resources/SiteSettingResource.php \
        backend/app/Domain/SiteConfig/Services/SiteConfigService.php \
        backend/tests/Feature/Admin/EnglishFieldsToggleTest.php
git commit -m "feat(settings): add a platform-wide english_fields_enabled flag"
```

---

### Task 2: Backend — make every English content field optional

**Files:**
- Create: `backend/database/migrations/2026_08_04_000002_make_remaining_english_fields_nullable.php`
- Modify: `backend/app/Http/Requests/Admin/StoreAreaRequest.php:18`, `StoreCategoryRequest.php:15`, `StoreDepartmentRequest.php:19`, `StoreDistrictRequest.php:19`, `StoreLevelRequest.php:21`, `StoreQuestionRequest.php:16`, `StoreSchoolRequest.php:20`
- Modify: `backend/app/Http/Requests/Admin/UpdateAreaRequest.php:18`, `UpdateCategoryRequest.php:15`, `UpdateDepartmentRequest.php:19`, `UpdateDistrictRequest.php:19`, `UpdateLevelRequest.php:21`, `UpdateQuestionRequest.php:16`, `UpdateSchoolRequest.php:20`
- Modify: `backend/app/Http/Controllers/Api/Admin/JourneyController.php:27,70`, `JourneyPhaseController.php:26,40`, `JourneyStationController.php:26,39`, `JourneyStepController.php:34,70`, `JourneyPhaseActivityController.php:45,74`, `ActivityController.php:32`
- Test: `backend/tests/Feature/Admin/EnglishFieldsOptionalTest.php`

**Interfaces:**
- Consumes: nothing from Task 1 (independent; can be done in parallel).
- Produces: every English content column accepts `NULL`; no endpoint rejects a payload for a missing English key.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/Feature/Admin/EnglishFieldsOptionalTest.php`:

```php
<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\Journey;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->actingAs(User::factory()->admin()->create(), 'sanctum');
});

test('an area saves with no english name', function () {
    $this->postJson('/api/v1/admin/areas', ['name_ar' => 'منطقة الرياض'])
        ->assertCreated();

    expect(Area::where('name_ar', 'منطقة الرياض')->first()->name_en)->toBeNull();
});

test('a department saves with no english name', function () {
    $area = Area::factory()->create();

    $this->postJson('/api/v1/admin/departments', [
        'name_ar' => 'إدارة شمال الرياض',
        'area_id' => $area->id,
    ])->assertCreated();

    expect(Department::where('name_ar', 'إدارة شمال الرياض')->first()->name_en)->toBeNull();
});

test('a district saves with no english name', function () {
    $area = Area::factory()->create();

    $this->postJson('/api/v1/admin/districts', [
        'name_ar' => 'حي النرجس',
        'area_id' => $area->id,
    ])->assertCreated();
});

test('a school saves with no english name', function () {
    $area       = Area::factory()->create();
    $department = Department::factory()->create(['area_id' => $area->id]);

    $this->postJson('/api/v1/admin/schools', [
        'name_ar'       => 'مدرسة المستقبل',
        'area_id'       => $area->id,
        'department_id' => $department->id,
    ])->assertCreated();
});

test('a level saves with no english name', function () {
    $this->postJson('/api/v1/admin/levels', [
        'name_ar' => 'مستوى متقدم',
        'min_score' => 80,
        'max_score' => 100,
    ])->assertCreated();
});

test('a category saves with no english name', function () {
    $this->postJson('/api/v1/admin/categories', ['name_ar' => 'التفكير الناقد'])
        ->assertCreated();
});

test('a journey saves with no english title', function () {
    $this->postJson('/api/v1/admin/journeys', ['title_ar' => 'رحلة المهارات'])
        ->assertCreated();

    expect(Journey::where('title_ar', 'رحلة المهارات')->first()->title_en)->toBeNull();
});
```

**Before writing these, open each endpoint's FormRequest and confirm the other
required keys.** The payloads above list only what this plan's author read from
the rules; if an endpoint requires an extra field (`min_score`, `slug`, a
foreign key), add it to the payload — a 422 for an *unrelated* missing field is
a broken test, not a finding. Adjust the test, not the production rule.

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd backend && php artisan test tests/Feature/Admin/EnglishFieldsOptionalTest.php
```

Expected: FAIL. Each test returns 422 with `"name_en":["The name en field is required."]` (or `title_en` for the journey test).

- [ ] **Step 3: Write the migration**

Create `backend/database/migrations/2026_08_04_000002_make_remaining_english_fields_nullable.php`:

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Finishes what 2026_07_30_000001 started. That migration relaxed assessments,
 * skills and recommendations; these eleven columns were still NOT NULL, so the
 * English fields could not be made optional platform-wide.
 *
 * The validation rules are relaxed in the same commit. Relaxed rules without the
 * column change would only move the failure from a clean 422 to a
 * "column cannot be null" 500.
 */
return new class extends Migration
{
    /** @var array<string, array{column: string, type: string, length: int|null}> */
    private const COLUMNS = [
        'areas'            => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'departments'      => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'schools'          => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'districts'        => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'levels'           => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'categories'       => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'questions'        => ['column' => 'text_en',  'type' => 'text',   'length' => null],
        'journeys'         => ['column' => 'title_en', 'type' => 'string', 'length' => 200],
        'journey_phases'   => ['column' => 'title_en', 'type' => 'string', 'length' => 200],
        'journey_stations' => ['column' => 'title_en', 'type' => 'string', 'length' => 200],
        'activities'       => ['column' => 'title_en', 'type' => 'string', 'length' => 255],
    ];

    public function up(): void
    {
        foreach (self::COLUMNS as $table => $spec) {
            Schema::table($table, function (Blueprint $blueprint) use ($spec) {
                $spec['type'] === 'text'
                    ? $blueprint->text($spec['column'])->nullable()->change()
                    : $blueprint->string($spec['column'], $spec['length'])->nullable()->change();
            });
        }
    }

    public function down(): void
    {
        foreach (self::COLUMNS as $table => $spec) {
            // Backfill first, or rows saved Arabic-only would block the rollback.
            DB::table($table)->whereNull($spec['column'])->update([$spec['column'] => '']);

            Schema::table($table, function (Blueprint $blueprint) use ($spec) {
                $spec['type'] === 'text'
                    ? $blueprint->text($spec['column'])->nullable(false)->change()
                    : $blueprint->string($spec['column'], $spec['length'])->nullable(false)->change();
            });
        }
    }
};
```

**Before running it**, verify each column's real type and length against its
`CREATE TABLE` migration (listed in the spec). `->change()` rewrites the column
definition, so a wrong length here silently truncates data. Confirm with:

```bash
cd backend && php artisan tinker --execute="foreach (['areas'=>'name_en','departments'=>'name_en','schools'=>'name_en','districts'=>'name_en','levels'=>'name_en','categories'=>'name_en','questions'=>'text_en','journeys'=>'title_en','journey_phases'=>'title_en','journey_stations'=>'title_en','activities'=>'title_en'] as \$t=>\$c) { echo \$t.'.'.\$c.' => '.DB::selectOne('SHOW COLUMNS FROM '.\$t.' LIKE ?', [\$c])->Type.PHP_EOL; }"
```

Expected: `varchar(255)`, `varchar(200)`, `text`, etc. Reconcile any mismatch with the `COLUMNS` map before proceeding.

- [ ] **Step 4: Relax the seven Store FormRequests**

In each file, change the English rule from `required` to `nullable`, keeping everything else identical:

```php
// StoreAreaRequest.php:18
'name_en' => 'nullable|string|max:255',
// StoreCategoryRequest.php:15
'name_en'       => 'nullable|string|max:255',
// StoreDepartmentRequest.php:19
'name_en' => 'nullable|string|max:255',
// StoreDistrictRequest.php:19
'name_en' => 'nullable|string|max:255',
// StoreLevelRequest.php:21
'name_en'       => 'nullable|string|max:100',
// StoreQuestionRequest.php:16
'text_en'           => 'nullable|string',
// StoreSchoolRequest.php:20
'name_en'       => 'nullable|string|max:255',
```

- [ ] **Step 5: Relax the seven Update FormRequests**

Change `sometimes` to `sometimes|nullable` so an explicit `null` is accepted, not just omission:

```php
// UpdateAreaRequest.php:18
'name_en' => 'sometimes|nullable|string|max:255',
// UpdateCategoryRequest.php:15
'name_en'       => 'sometimes|nullable|string|max:255',
// UpdateDepartmentRequest.php:19
'name_en' => 'sometimes|nullable|string|max:255',
// UpdateDistrictRequest.php:19
'name_en' => 'sometimes|nullable|string|max:255',
// UpdateLevelRequest.php:21
'name_en'       => 'sometimes|nullable|string|max:100',
// UpdateQuestionRequest.php:16
'text_en'           => 'sometimes|nullable|string',
// UpdateSchoolRequest.php:20
'name_en'       => 'sometimes|nullable|string|max:255',
```

- [ ] **Step 6: Relax the six controllers that validate inline**

The journey stack does not use FormRequests — the rules sit in the method bodies:

```php
// JourneyController.php:27  (store)
'title_en'            => 'nullable|string|max:200',
// JourneyController.php:70  (update)
'title_en'            => 'sometimes|nullable|string|max:200',

// JourneyPhaseController.php:26 / :40
'title_en'       => 'nullable|string|max:200',
'title_en'       => 'sometimes|nullable|string|max:200',

// JourneyStationController.php:26 / :39
'title_en'       => 'nullable|string|max:200',
'title_en'       => 'sometimes|nullable|string|max:200',

// JourneyStepController.php:34 / :70
'title_en'           => 'nullable|string|max:200',
'title_en'           => 'sometimes|nullable|string|max:200',

// JourneyPhaseActivityController.php:45 / :74
'title_en'           => 'nullable|string|max:200',
'title_en'           => 'sometimes|nullable|string|max:200',

// ActivityController.php:32 — already optional-ish, but a NOT NULL column made
// an omitted key a 500; nullable makes the intent explicit.
'title_en'   => 'sometimes|nullable|string|max:255',
```

- [ ] **Step 7: Sweep for code that assumes a non-null English value**

```bash
cd backend && grep -rn "name_en\|title_en\|text_en" app/ --include="*.php" | grep -v "Requests/\|Controllers/Api/Admin/Journey\|=> '" 
```

For each hit, confirm it tolerates `null`. The known-safe pattern already in this
codebase is `$area->name_en ?: $area->name_ar`. Anything that calls a string
function directly on the value — `Str::slug($x->name_en)`, `strtolower(...)`,
string interpolation into a filename — needs the same `?:` fallback. Fix in
place; list what you changed in the commit body.

- [ ] **Step 8: Run the test to verify it passes**

```bash
cd backend && php artisan test tests/Feature/Admin/EnglishFieldsOptionalTest.php
```

Expected: PASS, 7 tests.

- [ ] **Step 9: Apply the migration and check for regressions**

```bash
cd backend && php artisan migrate && php artisan test 2>&1 | tail -5
```

Expected: migration `DONE`; the summary line shows **no more** failures than the baseline from Task 1 Step 1. If the failure count rose, find which tests newly broke (they will be ones asserting a 422 for a missing English field) and decide per test whether the assertion is now obsolete — update those tests, don't restore the rule.

- [ ] **Step 10: Commit**

```bash
git add backend/database/migrations/2026_08_04_000002_make_remaining_english_fields_nullable.php \
        backend/app/Http/Requests/Admin/ backend/app/Http/Controllers/Api/Admin/ \
        backend/tests/Feature/Admin/EnglishFieldsOptionalTest.php
git commit -m "feat(api): make every english content field optional"
```

---

### Task 3: Frontend — the config context and the `useEnglishFields` hook

**Files:**
- Create: `src/contexts/UiConfigContext.tsx`
- Create: `src/hooks/useEnglishFields.ts`
- Test: `src/hooks/useEnglishFields.test.tsx`
- Modify: `src/App.tsx:135`

**Interfaces:**
- Consumes: `english_fields_enabled` from `GET /public/site-config` (Task 1).
- Produces:
  - `<UiConfigProvider>` — wraps the app.
  - `useUiConfig(): { englishEnabled: boolean; setEnglishEnabled: (v: boolean) => void }` — used by Task 4's settings tab.
  - `useEnglishFields(): { enabled: boolean; arLabel: (base: string) => string; pairGrid: string }` — used by Tasks 5–9.

- [ ] **Step 1: Capture the TypeScript baseline**

```bash
npx tsc -p tsconfig.app.json 2>&1 | tail -3
```

Expected: a line like `Found N errors`. Record `N`. These are pre-existing — do not fix them, just don't add to them. (`npx tsc --noEmit` checks zero files here and proves nothing.)

- [ ] **Step 2: Write the failing test**

Create `src/hooks/useEnglishFields.test.tsx`:

```tsx
import { act, create } from 'react-test-renderer';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { UiConfigContext } from '@/contexts/UiConfigContext';
import { useEnglishFields } from './useEnglishFields';

/** Renders the hook under a fixed context value and returns what it produced. */
function readHook(englishEnabled: boolean) {
  let captured: ReturnType<typeof useEnglishFields> | undefined;

  function Probe() {
    captured = useEnglishFields();
    return null;
  }

  act(() => {
    create(
      createElement(
        UiConfigContext.Provider,
        { value: { englishEnabled, setEnglishEnabled: () => {} } },
        createElement(Probe),
      ),
    );
  });

  return captured!;
}

describe('useEnglishFields', () => {
  it('keeps the (عربي) qualifier and a two-column grid when English is on', () => {
    const { enabled, arLabel, pairGrid } = readHook(true);

    expect(enabled).toBe(true);
    expect(arLabel('العنوان')).toBe('العنوان (عربي)');
    expect(pairGrid).toContain('grid-cols-2');
  });

  it('drops the qualifier and collapses to one column when English is off', () => {
    const { enabled, arLabel, pairGrid } = readHook(false);

    expect(enabled).toBe(false);
    expect(arLabel('العنوان')).toBe('العنوان');
    expect(pairGrid).toContain('grid-cols-1');
    expect(pairGrid).not.toContain('grid-cols-2');
  });

  it('falls back to showing English when no provider is mounted', () => {
    let captured: ReturnType<typeof useEnglishFields> | undefined;

    function Probe() {
      captured = useEnglishFields();
      return null;
    }

    act(() => { create(createElement(Probe)); });

    expect(captured!.enabled).toBe(true);
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

```bash
npx vitest run src/hooks/useEnglishFields.test.tsx
```

Expected: FAIL — cannot resolve `@/contexts/UiConfigContext`.

- [ ] **Step 4: Write the context**

Create `src/contexts/UiConfigContext.tsx`:

```tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { laravelGet } from '@/integrations/laravel/client';

interface UiConfigValue {
  /** Whether the English content inputs are shown across the platform. */
  englishEnabled: boolean;
  /** Lets the settings screen update every open page without a reload. */
  setEnglishEnabled: (value: boolean) => void;
}

const STORAGE_KEY = 'ui.english_fields_enabled';

/**
 * Defaulting to `true` rather than throwing keeps a component rendered outside
 * the provider (a test, a Storybook-style harness) working as it does today.
 */
export const UiConfigContext = createContext<UiConfigValue>({
  englishEnabled: true,
  setEnglishEnabled: () => {},
});

function readCached(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

/**
 * Holds platform-wide UI config. The flag is read from `/public/site-config`
 * because that endpoint needs no auth — manager and teacher screens carry
 * bilingual inputs too, and the admin settings endpoint is admin-only.
 *
 * State is seeded from localStorage so forms don't render their English inputs
 * for one frame and then reflow to a single column once the fetch resolves.
 */
export function UiConfigProvider({ children }: { children: ReactNode }) {
  const [englishEnabled, setEnglishEnabledState] = useState<boolean>(readCached);

  const setEnglishEnabled = (value: boolean) => {
    setEnglishEnabledState(value);
    try { localStorage.setItem(STORAGE_KEY, String(value)); } catch { /* ignore */ }
  };

  useEffect(() => {
    laravelGet<{ english_fields_enabled?: boolean }>('/public/site-config')
      .then(config => {
        if (typeof config?.english_fields_enabled === 'boolean') {
          setEnglishEnabled(config.english_fields_enabled);
        }
      })
      // A failed load leaves the cached value in place; a settings flag is not
      // worth a toast on every page that can't reach the API.
      .catch(err => console.error(err));
  }, []);

  return (
    <UiConfigContext.Provider value={{ englishEnabled, setEnglishEnabled }}>
      {children}
    </UiConfigContext.Provider>
  );
}

export function useUiConfig() {
  return useContext(UiConfigContext);
}
```

- [ ] **Step 5: Write the hook**

Create `src/hooks/useEnglishFields.ts`:

```ts
import { useUiConfig } from '@/contexts/UiConfigContext';

/**
 * Everything a bilingual form needs to respond to the English-fields switch.
 *
 * When English is off there is only one language on screen, so the "(عربي)"
 * qualifier is noise — `arLabel` drops it — and the pair's grid collapses to a
 * single column, which is what gives the Arabic input its full width.
 */
export function useEnglishFields() {
  const { englishEnabled } = useUiConfig();

  return {
    enabled: englishEnabled,
    arLabel: (base: string) => (englishEnabled ? `${base} (عربي)` : base),
    pairGrid: englishEnabled ? 'grid grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4',
  };
}
```

- [ ] **Step 6: Run the test to verify it passes**

```bash
npx vitest run src/hooks/useEnglishFields.test.tsx
```

Expected: PASS, 3 tests.

- [ ] **Step 7: Mount the provider**

In `src/App.tsx`, add the import beside the other context import:

```tsx
import { UiConfigProvider } from "@/contexts/UiConfigContext";
```

Then wrap the tree inside `<AuthProvider>` — it must sit above every route so
admin, manager, teacher and student pages all read the same value:

```tsx
        <AuthProvider>
          <UiConfigProvider>
          <OnboardingProvider>
```

and close it after `</OnboardingProvider>`:

```tsx
          </OnboardingProvider>
          </UiConfigProvider>
        </AuthProvider>
```

- [ ] **Step 8: Verify no new type errors**

```bash
npx tsc -p tsconfig.app.json 2>&1 | tail -3
```

Expected: the same `Found N errors` count recorded in Step 1.

- [ ] **Step 9: Commit**

```bash
git add src/contexts/UiConfigContext.tsx src/hooks/useEnglishFields.ts src/hooks/useEnglishFields.test.tsx src/App.tsx
git commit -m "feat(ui): load the english-fields flag and expose useEnglishFields"
```

---

### Task 4: Frontend — the settings switch

**Files:**
- Create: `src/components/admin/site-settings/GeneralTab.tsx`
- Modify: `src/components/admin/site-settings/useSiteSettings.ts` — the `SiteSettings` interface (6-25) and `save` (61-77)
- Modify: `src/pages/admin/SiteSettingsPage.tsx`

**Interfaces:**
- Consumes: `useUiConfig()` from Task 3; `english_fields_enabled` on the admin settings resource from Task 1.
- Produces: a working toggle. Tasks 5–9 are verified against it.

- [ ] **Step 1: Add the field to the settings type**

In `src/components/admin/site-settings/useSiteSettings.ts`, add to the `SiteSettings` interface as the second member, right after `id`:

```ts
  english_fields_enabled: boolean;
```

- [ ] **Step 2: Make `save` report success**

Still in `useSiteSettings.ts`. `save` swallows its error (by design — `handleFormError`
already toasts), so a caller currently cannot tell a failed save from a good one.
The General tab must not push a value into the global context that the server
rejected. Have `save` return a boolean:

```ts
  const save = useCallback(
    async (fields: Partial<SiteSettings>, successMsg: string): Promise<boolean> => {
      setSaving(true);
      setFieldErrors({});
      try {
        const r = await adminApi.siteSettings.update(fields as Record<string, unknown>);
        setSettings((r.data as { data?: SiteSettings }).data ?? (r.data as SiteSettings));
        toast.success(successMsg);
        return true;
      } catch (err) {
        console.error(err);
        handleFormError(err, setFieldErrors, 'فشل حفظ الإعدادات');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [],
  );
```

The four existing tabs ignore the return value, so this is backwards-compatible.

- [ ] **Step 3: Write the tab**

Create `src/components/admin/site-settings/GeneralTab.tsx`:

```tsx
import { Languages, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { useUiConfig } from '@/contexts/UiConfigContext';
import { useSiteSettings } from './useSiteSettings';

/**
 * Platform-wide display options. Saving the English switch also updates the
 * UiConfig context, so every open admin screen re-renders without a reload.
 */
export function GeneralTab() {
  const { settings, loading, saving, patch, save } = useSiteSettings();
  const { setEnglishEnabled } = useUiConfig();

  if (loading || !settings) {
    return <Skeleton className="h-40 w-full rounded-xl" />;
  }

  // Only push into the global context once the server has accepted the value —
  // otherwise a rejected save would still hide the English inputs everywhere.
  const submit = async () => {
    const ok = await save(
      { english_fields_enabled: settings.english_fields_enabled },
      'تم تحديث الإعدادات العامة',
    );
    if (ok) setEnglishEnabled(settings.english_fields_enabled);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        إعدادات تسري على المنصة بالكامل ويراها جميع المستخدمين.
      </p>

      <Card>
        <CardContent className="space-y-3 pt-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Languages className="h-4 w-4" />
              </span>
              <span className="font-medium">الحقول الإنجليزية</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground pt-2">
                {settings.english_fields_enabled ? 'ظاهرة' : 'مخفية'}
              </span>
              <Switch
                checked={settings.english_fields_enabled}
                onCheckedChange={v => patch({ english_fields_enabled: v })}
              />
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            عند الإطفاء تُخفى جميع حقول الإدخال الإنجليزية وأعمدتها في كل شاشات
            المنصة، وتأخذ الحقول العربية العرض الكامل. البيانات الإنجليزية
            المحفوظة لا تُحذف، وتعود للظهور عند التشغيل مرة أخرى.
          </p>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={submit} disabled={saving}>
          {saving ? <Loader2 className="ml-1 h-4 w-4 animate-spin" /> : <Save className="ml-1 h-4 w-4" />}
          حفظ الإعدادات العامة
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Register the tab**

In `src/pages/admin/SiteSettingsPage.tsx`:

Add the import beside the others:

```tsx
import { GeneralTab } from '@/components/admin/site-settings/GeneralTab';
```

Add `Settings2` to the `lucide-react` import, then change the tab constants:

```tsx
const TABS = ['general', 'stats', 'partners', 'contact', 'social', 'faqs'] as const;
type TabKey = (typeof TABS)[number];

const DEFAULT_TAB: TabKey = 'general';
```

Add the trigger as the first child of `<TabsList>`:

```tsx
          <TabsTrigger value="general" className="gap-2">
            <Settings2 className="h-4 w-4" />
            عام
          </TabsTrigger>
```

Add the content as the first `<TabsContent>`:

```tsx
        <TabsContent value="general"><GeneralTab /></TabsContent>
```

- [ ] **Step 5: Verify no new type errors**

```bash
npx tsc -p tsconfig.app.json 2>&1 | tail -3
```

Expected: the same count recorded in Task 3 Step 1.

- [ ] **Step 6: Verify by hand**

Start the app (`npm run dev`, with the Laravel API running), sign in as admin, open `/admin/site-settings`.

Expected:
1. The **عام** tab is selected by default and shows the switch, on.
2. Turning it off and pressing حفظ shows `تم تحديث الإعدادات العامة`.
3. Reloading the page keeps it off.
4. `/admin/site-settings?tab=faqs` still opens the FAQs tab.
5. `/admin/faqs` still redirects to the FAQs tab.

- [ ] **Step 7: Commit**

```bash
git add src/components/admin/site-settings/GeneralTab.tsx \
        src/components/admin/site-settings/useSiteSettings.ts \
        src/pages/admin/SiteSettingsPage.tsx
git commit -m "feat(admin): add the general settings tab with the english-fields switch"
```

---

### Task 5: Apply the recipe — admin location pages

**Files:**
- Modify: `src/pages/admin/AreasPage.tsx` — lines 60, 196, 255, 273, 293, 361 (leave 156, the export column)
- Modify: `src/pages/admin/DistrictsPage.tsx` — lines 64, 252, 335, 417 (leave 192)
- Modify: `src/pages/admin/DepartmentsPage.tsx` — lines 74, 296, 395, 497 (leave 237)
- Modify: `src/pages/admin/SchoolsPage.tsx` — lines 264, 508 (leave 226)

**Interfaces:**
- Consumes: `useEnglishFields()` from Task 3.
- Produces: nothing other tasks depend on.

Follow **the editing recipe** in Global Constraints — sections A (form pair), B (column config), C (table head/cell), D (view dialog), E (leave exports), F (card preview). The corresponding Arabic label in all four files is `الاسم (عربي)` → `{arLabel('الاسم')}`.

- [ ] **Step 1: Apply the recipe to `AreasPage.tsx`**

This file has every variant, so do it first and use it as the reference for the other three.

Note two file-specific details:
- The `name_en` input at line 197-206 also derives `form.slug`. When English is hidden the slug can no longer be typed, so it stays whatever it was — that is correct and needs no change. Keep the `onChange` body exactly as written.
- `FormBody` is a function called as `{FormBody()}`, not a component. The hook must be called in `AdminAreasPage`, not inside `FormBody`.

- [ ] **Step 2: Verify AreasPage by hand**

With the switch **off**: `/admin/areas` shows no `الاسم (إنجليزي)` column, the column-toggle dropdown has no entry for it, «إضافة» opens a dialog with one full-width field labelled `الاسم`, the card view shows no English subtitle, and the details dialog has no English row. Creating an area succeeds.

With the switch **on**: everything is exactly as it was before this task.

- [ ] **Step 3: Apply the recipe to the other three files**

`DistrictsPage.tsx`, `DepartmentsPage.tsx`, `SchoolsPage.tsx`. `SchoolsPage` has no `name_en` entry in its column config and no English `<TableHead>` — only the form field (264) and the view row (508) change there.

- [ ] **Step 4: Verify no new type errors**

```bash
npx tsc -p tsconfig.app.json 2>&1 | tail -3
```

Expected: the baseline count from Task 3 Step 1.

- [ ] **Step 5: Commit**

```bash
git add src/pages/admin/AreasPage.tsx src/pages/admin/DistrictsPage.tsx \
        src/pages/admin/DepartmentsPage.tsx src/pages/admin/SchoolsPage.tsx
git commit -m "feat(admin): honour the english-fields switch on the location pages"
```

---

### Task 6: Apply the recipe — manager pages

**Files:**
- Modify: `src/pages/manager/DepartmentsPage.tsx:51` — view-dialog row
- Modify: `src/pages/manager/SchoolsPage.tsx:74` — table head; `:138` — view-dialog row

**Interfaces:**
- Consumes: `useEnglishFields()` from Task 3.
- Produces: nothing.

- [ ] **Step 1: Apply the recipe**

Recipe sections C and D. `manager/SchoolsPage.tsx:74` is a bare `<TableHead>الاسم (إنجليزي)</TableHead>` with no `isVisible` guard — use `className={cn(!enFields && 'hidden')}` and apply the same class to the matching `<TableCell>` in the body. Add `cn` to the imports if the file doesn't already import it.

- [ ] **Step 2: Verify by hand**

Sign in as a manager with the switch off. `/manager/schools` shows no English column; the details dialog on both pages has no English row. This is the check that proves the flag reaches a non-admin role through the public endpoint.

- [ ] **Step 3: Verify no new type errors**

```bash
npx tsc -p tsconfig.app.json 2>&1 | tail -3
```

Expected: the baseline count.

- [ ] **Step 4: Commit**

```bash
git add src/pages/manager/DepartmentsPage.tsx src/pages/manager/SchoolsPage.tsx
git commit -m "feat(manager): honour the english-fields switch"
```

---

### Task 7: Apply the recipe — assessments, skills and levels

**Files:**
- Modify: `src/pages/admin/AssessmentsPage.tsx` — lines 388-408 (title/description pairs), 611 (duplicate dialog), 700 (option text) — leave 342, the export column
- Modify: `src/pages/admin/AssessmentCategoriesPage.tsx:418` — option text
- Modify: `src/pages/admin/CategoriesPage.tsx:183, 189`
- Modify: `src/pages/admin/CategoryQuestionsPage.tsx:358`
- Modify: `src/pages/admin/LevelsPage.tsx:450, 453, 485, 488, 751` — leave 367, the export column
- Modify: `src/pages/admin/RecommendationsPage.tsx:242, 253`
- Modify: `src/pages/admin/SkillsPage.tsx:237, 248` — leave 178, the export column

**Interfaces:**
- Consumes: `useEnglishFields()` from Task 3.
- Produces: nothing.

- [ ] **Step 1: Apply the recipe**

Recipe sections A, D and F. `AssessmentsPage.tsx:388` and `:410` are already
`<div className="grid grid-cols-2 gap-4">` wrappers around an Arabic/English
pair — replace the literal class with `{pairGrid}` and guard the English child.
This is the dialog in the original screenshot.

`LevelsPage.tsx:751` renders `<p className="text-xs text-muted-foreground pt-2">الاسم الإنجليزي</p>` as a card caption above `name_en` — guard the whole block with `{enFields && …}`, including the value it labels.

`LevelsPage.tsx` holds **two** forms (levels and recommendations) with separate
field-error states. Call the hook once in the page component; both form bodies
use the same `enFields` / `arLabel` / `pairGrid`.

- [ ] **Step 2: Verify by hand**

With the switch off, open «إضافة اختبار» on `/admin/assessments`. Expected: a single full-width field labelled `العنوان`, no `العنوان (إنجليزي)`, no `الوصف (إنجليزي)` textarea, and the assessment saves. Repeat for `/admin/levels`, `/admin/skills`, `/admin/categories`.

- [ ] **Step 3: Verify no new type errors**

```bash
npx tsc -p tsconfig.app.json 2>&1 | tail -3
```

Expected: the baseline count.

- [ ] **Step 4: Commit**

```bash
git add src/pages/admin/AssessmentsPage.tsx src/pages/admin/AssessmentCategoriesPage.tsx \
        src/pages/admin/CategoriesPage.tsx src/pages/admin/CategoryQuestionsPage.tsx \
        src/pages/admin/LevelsPage.tsx src/pages/admin/RecommendationsPage.tsx \
        src/pages/admin/SkillsPage.tsx
git commit -m "feat(admin): honour the english-fields switch on the content pages"
```

---

### Task 8: Apply the recipe — the journey stack

**Files:**
- Modify: `src/pages/admin/JourneysPage.tsx:255, 272`
- Modify: `src/pages/admin/JourneyEditorPage.tsx:413, 465`
- Modify: `src/pages/admin/StepListPage.tsx:198, 212, 668`
- Modify: `src/pages/admin/WorkshopsPage.tsx:357`

**Interfaces:**
- Consumes: `useEnglishFields()` from Task 3; the relaxed journey rules from Task 2.
- Produces: nothing.

**This task depends on Task 2.** Hiding these inputs before the backend rules are relaxed makes every journey, phase, station and step impossible to create — the API would still reject the payload with a 422 for the missing `title_en`.

- [ ] **Step 1: Drop the required markers**

`JourneysPage.tsx:255`, `JourneyEditorPage.tsx:413` and `:465`, and `StepListPage.tsx:668` label the field `العنوان بالإنجليزية *`. The asterisk means required, which Task 2 made false. Remove the ` *` from all four.

- [ ] **Step 2: Apply the recipe**

Recipe section A. These labels use the `بالإنجليزية` form rather than
`(إنجليزي)`, and their Arabic counterparts read `العنوان بالعربية` with no
parenthesised suffix — so per the `arLabel` reference, **leave the Arabic labels
unchanged here** and only guard the English blocks and switch the wrapper to
`{pairGrid}`.

`StepListPage.tsx:198` and `:212` are `التعليمات للطالب (إنجليزي)` inside two
different step-type editors; both are stored in `config_json`, so hiding them
needs no backend change. Their Arabic counterparts do carry `(عربي)` — use
`{arLabel('التعليمات للطالب')}` for those.

- [ ] **Step 3: Verify by hand**

With the switch off: `/admin/journeys` → «إضافة» creates a journey with only an Arabic title. Then open the journey editor and add a phase, a station and a step — each saves. This is the path that would 422 if Task 2 were incomplete.

- [ ] **Step 4: Verify no new type errors**

```bash
npx tsc -p tsconfig.app.json 2>&1 | tail -3
```

Expected: the baseline count.

- [ ] **Step 5: Commit**

```bash
git add src/pages/admin/JourneysPage.tsx src/pages/admin/JourneyEditorPage.tsx \
        src/pages/admin/StepListPage.tsx src/pages/admin/WorkshopsPage.tsx
git commit -m "feat(admin): honour the english-fields switch across the journey stack"
```

---

### Task 9: Apply the recipe — the site-settings tabs

**Files:**
- Modify: `src/components/admin/site-settings/ContactTab.tsx:77-99`
- Modify: `src/components/admin/site-settings/StatsTab.tsx:140, 150`
- Modify: `src/components/admin/site-settings/PartnersTab.tsx:269, 279`
- Modify: `src/components/admin/site-settings/FaqsTab.tsx:63, 212, 221, 231, 241, 304, 305` — leave 176-179, the export columns

**Interfaces:**
- Consumes: `useEnglishFields()` from Task 3.
- Produces: nothing.

- [ ] **Step 1: Apply the recipe**

Recipe sections A, B, C, D.

`ContactTab.tsx:77` wraps the pair in `<div className="grid gap-3 sm:grid-cols-2">` and labels them bare `عربي` / `إنجليزي` (not `الموقع (عربي)`). Replace the wrapper class with `{pairGrid}`, guard the English block, and when English is off drop the `عربي` label entirely — a lone unlabelled input under the «الموقع» heading reads better than one labelled "Arabic":

```tsx
<div className={pairGrid}>
  <div className="space-y-1">
    {enFields && <Label className="text-xs">عربي</Label>}
    <Input … />
    <FieldError msg={fieldErrors.contact_location_ar} />
  </div>
  {enFields && (
    <div className="space-y-1">
      <Label className="text-xs">إنجليزي</Label>
      <Input dir="ltr" … />
      <FieldError msg={fieldErrors.contact_location_en} />
    </div>
  )}
</div>
```

`StatsTab.tsx` (`التسمية (عربي)` / `التسمية (إنجليزي)`) and `PartnersTab.tsx` (`اسم الشريك (عربي)` / `اسم الشريك (إنجليزي)`) follow recipe section A directly.

`FaqsTab.tsx` has the full set: a column config entry at 63, four form labels at 212/221/231/241, and table heads at 304/305. Note the English labels at 231 and 241 already carry an `(اختياري)` marker — keep it; it stays accurate.

- [ ] **Step 2: Verify by hand**

With the switch off, walk every tab of `/admin/site-settings`. Expected: no English inputs anywhere, and saving each tab still works. The **عام** tab itself is unaffected — it has no bilingual fields.

- [ ] **Step 3: Verify no new type errors**

```bash
npx tsc -p tsconfig.app.json 2>&1 | tail -3
```

Expected: the baseline count.

- [ ] **Step 4: Commit**

```bash
git add src/components/admin/site-settings/
git commit -m "feat(admin): honour the english-fields switch in the site settings tabs"
```

---

### Task 10: Normalise empty English payloads and verify end to end

**Files:**
- Modify: every page touched in Tasks 5–9 that submits a bare `''` for an English field.

**Interfaces:**
- Consumes: everything above.
- Produces: the finished feature.

- [ ] **Step 1: Find the pages that send an empty string**

```bash
grep -rn "_en" src/pages/admin src/pages/manager src/components/admin --include="*.tsx" | grep -i "create(\|update(\|payload\|body\|form as"
```

Pages already doing it right send `title_en: form.title_en || null` (see `AssessmentsPage.tsx:177`). Pages doing it wrong pass the whole form straight through, e.g. `AreasPage.tsx:116`:

```tsx
await adminApi.areas.create(form as unknown as Record<string, unknown>);
```

- [ ] **Step 2: Normalise each one**

For every submit that passes the form object directly, build the payload explicitly so an untouched English field stores `NULL` rather than `''`. For `AreasPage.tsx` `submitCreate` and `submitUpdate`:

```tsx
const payload = { ...form, name_en: form.name_en || null };
await adminApi.areas.create(payload as unknown as Record<string, unknown>);
```

Apply the same shape wherever the grep in Step 1 found a direct pass-through of a form containing an `_en` key.

- [ ] **Step 3: Confirm the empty case round-trips**

With the switch off, create one record on `/admin/areas`, then check the stored value:

```bash
cd backend && php artisan tinker --execute="echo json_encode(App\Models\Area::latest('id')->first()->only(['name_ar','name_en']), JSON_UNESCAPED_UNICODE).PHP_EOL;"
```

Expected: `{"name_ar":"…","name_en":null}` — `null`, not `""`.

- [ ] **Step 4: Run the full frontend test suite**

```bash
npm test
```

Expected: PASS, including the three `useEnglishFields` tests from Task 3.

- [ ] **Step 5: Confirm the type-error count is unchanged**

```bash
npx tsc -p tsconfig.app.json 2>&1 | tail -3
```

Expected: exactly the count recorded in Task 3 Step 1.

- [ ] **Step 6: Confirm the backend has not regressed**

```bash
cd backend && php artisan test 2>&1 | tail -5
```

Expected: no more failures than the Task 1 Step 1 baseline, plus the 11 new tests passing.

- [ ] **Step 7: Final manual pass**

Turn the switch **on** again in `/admin/site-settings` → عام. Walk the same screens. Expected: every English input, column and view row is back exactly as it was before this feature, and the Arabic labels read `الاسم (عربي)` / `العنوان (عربي)` again.

Then turn it **off** and confirm the original screenshot's case: `/admin/assessments` → «إضافة اختبار» shows one full-width `العنوان` field and no English input.

- [ ] **Step 8: Commit**

```bash
git add -u src/
git commit -m "fix(admin): store NULL rather than an empty string for absent english values"
```

---

## Notes for the reviewer

- **Excel exports were deliberately left alone.** Every `exportToExcel` column array still emits its English column. That was an explicit scope decision, not an oversight.
- **The public landing page was deliberately left alone.** Its AR/EN switcher and `LangContext` are untouched; English text there already falls back to Arabic when `*_en` is empty.
- **Task 8 must not land before Task 2.** Hiding the journey English inputs while the API still requires `title_en` would break journey creation entirely.
