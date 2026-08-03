# Assessment & Domain Level Bands Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate the manual's three level bands on assessment create/duplicate, let admins view and generate bands from `/admin/assessments` and `/admin/categories`, and switch level resolution from percentage to raw points so the bands already in the database resolve correctly.

**Architecture:** One shared `DefaultLevelBands` value class defines the bands; a `GenerateDefaultLevels` action writes them onto a scope and is called from `CreateAssessment`, `DuplicateAssessment`, and a new `POST /admin/levels/generate` endpoint. `Level::resolve()` is rewritten to match raw points, never crossing `type` or leaving an owner that has its own bands. A shared `LevelBandsSheet` React component surfaces view-and-generate on both admin pages.

**Tech Stack:** Laravel 11 (PHP 8.2) + Pest; React 18 + TypeScript + Vite, Tailwind, shadcn/ui, sonner.

**Spec:** `docs/superpowers/specs/2026-08-04-assessment-level-bands-design.md`

## Global Constraints

- **`min_score` / `max_score` mean RAW POINTS everywhere** — all three level types (`assessment`, `category`, `skill`). Never percentages.
- **Band values are fixed and exact.** assessment: `40–93` / `94–147` / `148–200`. category: `10–23` / `24–37` / `38–50`.
- **Band names/colours are fixed and exact.** `منخفض`/`Low`/`#cc1e1e`, `متوسط`/`Medium`/`#00c0f0`, `مرتفع`/`High`/`#299900`.
- **Never generate bands for `type = 'skill'`** — a skill's point ceiling depends on its question count, so there is no defensible fixed range.
- **`RefreshDatabase` is unusable in this repo.** The migration set has a pre-existing ordering bug (`group_posts` FK-references `categories` before it is created), so `migrate:fresh` fails for the whole suite. It is commented out in `backend/tests/Pest.php`. Every new test builds an isolated in-memory SQLite connection and only the tables under test — copy the `beforeEach`/`afterEach` pattern in `backend/tests/Feature/ReverseScoringTest.php`.
- **Never run `migrate:fresh`, `migrate:refresh`, or any `DROP`.** There is no `.env.testing`, so `--env=testing` falls back to `.env` and hits the **dev database**. Plain `php artisan migrate` (forward-only) is fine and is required by Task 6.
- **Frontend form work follows `CLAUDE.md`:** `sonner` toasts only (never `useToast`), `handleFormError` in catch blocks, `<FieldError>` for inline errors, errors cleared on dialog open.
- **Arabic copy is authoritative.** Do not translate, transliterate, or "fix" the Arabic strings in this plan — paste them verbatim.

## Verification Baselines

Measured on this branch before any of this work. Compare against these, do not expect green:

| Gate | Command | Baseline |
|---|---|---|
| Backend suite | `php artisan test` | **212 failed / 101 passed** on untouched code — do not run it as a gate; run new test files by `--filter` and report those |
| Backend style | `./vendor/bin/pint --test` | fails on untouched files |
| Backend static | `./vendor/bin/phpstan analyse` | fails on untouched files |
| Frontend types | `npx tsc -p tsconfig.app.json --noEmit` | **exactly 52 errors**, and **0** in `LevelsPage.tsx`, `AssessmentsPage.tsx`, `CategoriesPage.tsx` |

`npx tsc --noEmit` (no `-p`) checks **zero files** here — the root tsconfig is `files: []` plus references. It is not a gate. Always pass `-p tsconfig.app.json`.

**Frontend gate for every frontend task:** total stays at 52 **and** the touched files still report 0.

---

## File Structure

**Create (backend)**
- `backend/app/Domain/Levels/DefaultLevelBands.php` — the band definition, single source of truth
- `backend/app/Domain/Levels/LevelBandsAlreadyExist.php` — domain exception for an occupied scope
- `backend/app/Domain/Levels/Actions/GenerateDefaultLevels.php` — writes bands onto a scope
- `backend/app/Http/Requests/Admin/GenerateLevelsRequest.php` — validates the generate endpoint
- `backend/database/migrations/2026_08_04_000004_recolour_category_level_bands.php`
- `backend/tests/Feature/Levels/DefaultLevelBandsTest.php`
- `backend/tests/Feature/Levels/LevelResolutionTest.php`
- `backend/tests/Feature/Levels/GenerateDefaultLevelsTest.php`
- `backend/tests/Feature/Levels/LevelScoringTest.php`

**Modify (backend)**
- `backend/app/Models/Level.php` — points-based `resolve()`, drop `forScore()`
- `backend/app/Models/Assessment.php` — filter `levels()` to `type = 'assessment'`
- `backend/app/Models/Category.php` — add `levels()`
- `backend/app/Domain/Assessments/Actions/CreateAssessment.php` — generate bands
- `backend/app/Domain/Assessments/Actions/DuplicateAssessment.php` — copy or generate bands
- `backend/app/Domain/Assessments/Services/AssessmentScoringService.php` — resolve on points
- `backend/app/Http/Requests/Admin/StoreLevelRequest.php` + `UpdateLevelRequest.php` — `max:100` → `max:5000`
- `backend/app/Http/Controllers/Api/Admin/LevelController.php` — owner filters + `generate()`
- `backend/app/Http/Controllers/Api/Admin/AssessmentController.php` + `CategoryController.php` — counts
- `backend/app/Http/Resources/AssessmentResource.php` + `CategoryResource.php` — `levels_count`
- `backend/database/seeders/AssessmentLevelsSeeder.php` — recolour category rows
- `backend/routes/api.php` — the generate route

**Create (frontend)**
- `src/components/admin/LevelBandsSheet.tsx` — shared view-and-generate sheet

**Modify (frontend)**
- `src/services/adminApiService.ts` — `levels.list(params)` + `levels.generate()`
- `src/pages/admin/LevelsPage.tsx` — points units, `LevelBar` normalisation
- `src/pages/admin/AssessmentsPage.tsx` + `CategoriesPage.tsx` — menu entry + count badge

---

## Task 1: `DefaultLevelBands` — the shared definition

**Files:**
- Create: `backend/app/Domain/Levels/DefaultLevelBands.php`
- Test: `backend/tests/Feature/Levels/DefaultLevelBandsTest.php`

**Interfaces:**
- Consumes: `App\Models\Level::OWNER_COLUMNS` (existing: `['assessment' => 'assessment_id', 'category' => 'category_id', 'skill' => 'skill_id']`)
- Produces:
  - `DefaultLevelBands::types(): array` → `['assessment', 'category']`
  - `DefaultLevelBands::rowsFor(string $type, int $ownerId): array` → 3 insert-ready rows
  - Throws `InvalidArgumentException` for any other type

- [ ] **Step 1: Write the failing test**

Create `backend/tests/Feature/Levels/DefaultLevelBandsTest.php`:

```php
<?php

use App\Domain\Levels\DefaultLevelBands;

/*
 * Pure value class — no database, so no schema scaffolding needed here.
 */

it('exposes only the types it can generate for', function () {
    expect(DefaultLevelBands::types())->toBe(['assessment', 'category']);
});

it('builds the assessment bands from the scoring key', function () {
    $rows = DefaultLevelBands::rowsFor('assessment', 7);

    expect($rows)->toHaveCount(3);

    expect(array_column($rows, 'name_ar'))->toBe(['منخفض', 'متوسط', 'مرتفع']);
    expect(array_column($rows, 'name_en'))->toBe(['Low', 'Medium', 'High']);
    expect(array_column($rows, 'min_score'))->toBe([40, 94, 148]);
    expect(array_column($rows, 'max_score'))->toBe([93, 147, 200]);
    expect(array_column($rows, 'color'))->toBe(['#cc1e1e', '#00c0f0', '#299900']);
    expect(array_column($rows, 'order'))->toBe([1, 2, 3]);
});

it('builds the category bands from the scoring key', function () {
    $rows = DefaultLevelBands::rowsFor('category', 3);

    expect(array_column($rows, 'min_score'))->toBe([10, 24, 38]);
    expect(array_column($rows, 'max_score'))->toBe([23, 37, 50]);
    // Same palette as the assessment bands — أحمر / أزرق / أخضر.
    expect(array_column($rows, 'color'))->toBe(['#cc1e1e', '#00c0f0', '#299900']);
});

it('sets only the owner column matching the type', function () {
    $row = DefaultLevelBands::rowsFor('assessment', 7)[0];

    expect($row['assessment_id'])->toBe(7)
        ->and($row['category_id'])->toBeNull()
        ->and($row['skill_id'])->toBeNull()
        ->and($row['type'])->toBe('assessment');

    $row = DefaultLevelBands::rowsFor('category', 3)[0];

    expect($row['category_id'])->toBe(3)
        ->and($row['assessment_id'])->toBeNull()
        ->and($row['skill_id'])->toBeNull()
        ->and($row['type'])->toBe('category');
});

it('refuses to invent bands for skills', function () {
    DefaultLevelBands::rowsFor('skill', 1);
})->throws(InvalidArgumentException::class);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && php artisan test --filter=DefaultLevelBandsTest`
Expected: FAIL — `Class "App\Domain\Levels\DefaultLevelBands" not found`

- [ ] **Step 3: Write the implementation**

Create `backend/app/Domain/Levels/DefaultLevelBands.php`:

```php
<?php

namespace App\Domain\Levels;

use App\Models\Level;
use InvalidArgumentException;

/**
 * The three level bands from the مهارات المستقبل scoring key.
 *
 * min_score/max_score are RAW POINTS, not percentages: a 40-item Likert
 * assessment scores 40–200 (40 items × weights 1–5) and each 10-item domain
 * scores 10–50. AssessmentScoringService resolves levels from earned points to
 * match, and Level::resolve() reads the same two columns the same way.
 *
 * Skills are absent on purpose — a skill's ceiling depends on how many
 * questions carry it, so there is no fixed range to generate. Skill bands stay
 * manual on /admin/levels.
 *
 * Shared by GenerateDefaultLevels and AssessmentLevelsSeeder so a generated set
 * and a freshly seeded one cannot drift apart. Mirrors DefaultAssessmentOptions,
 * which plays the same role for the answer scale.
 */
final class DefaultLevelBands
{
    /** Lowest band first; `order` follows this array. */
    private const BANDS = [
        ['name_ar' => 'منخفض', 'name_en' => 'Low',    'color' => '#cc1e1e'],
        ['name_ar' => 'متوسط', 'name_en' => 'Medium', 'color' => '#00c0f0'],
        ['name_ar' => 'مرتفع', 'name_en' => 'High',   'color' => '#299900'],
    ];

    /** type => [[min, max], ...], index-aligned with BANDS. */
    private const RANGES = [
        'assessment' => [[40, 93], [94, 147], [148, 200]],
        'category'   => [[10, 23], [24, 37], [38, 50]],
    ];

    /** The level types this class can generate for — skill is excluded. */
    public static function types(): array
    {
        return array_keys(self::RANGES);
    }

    /**
     * Insert-ready rows for one scope, in ascending band order.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function rowsFor(string $type, int $ownerId): array
    {
        if (! isset(self::RANGES[$type])) {
            throw new InvalidArgumentException("No default level bands are defined for type [{$type}].");
        }

        $now         = now();
        $ownerColumn = Level::OWNER_COLUMNS[$type];
        $rows        = [];

        foreach (self::BANDS as $index => $band) {
            [$min, $max] = self::RANGES[$type][$index];

            // The owner column is assigned after the three nulls so the one
            // matching $type overwrites its own null; the other two stay null.
            $rows[] = $band + [
                'description_ar' => null,
                'description_en' => null,
                'min_score'      => $min,
                'max_score'      => $max,
                'order'          => $index + 1,
                'type'           => $type,
                'assessment_id'  => null,
                'category_id'    => null,
                'skill_id'       => null,
                $ownerColumn     => $ownerId,
                'created_at'     => $now,
                'updated_at'     => $now,
            ];
        }

        return $rows;
    }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && php artisan test --filter=DefaultLevelBandsTest`
Expected: PASS — 5 passed

- [ ] **Step 5: Commit**

```bash
git add backend/app/Domain/Levels/DefaultLevelBands.php backend/tests/Feature/Levels/DefaultLevelBandsTest.php
git commit -m "feat(levels): add the shared default band definition"
```

---

## Task 2: Raise the validation caps to points

**Files:**
- Modify: `backend/app/Http/Requests/Admin/StoreLevelRequest.php:24-25`
- Modify: `backend/app/Http/Requests/Admin/UpdateLevelRequest.php:24-25`

**Interfaces:**
- Consumes: nothing from earlier tasks
- Produces: `min_score`/`max_score` accept up to `5000`, so the real `148–200` band is savable through the admin UI

Both requests cap at `max:100`, which is why the seeded `148–200` band cannot be edited on `/admin/levels` today — it 422s on open-and-save. `5000` is 1000 questions × 5 points, comfortably inside the columns' `unsignedSmallInteger` range (65535).

- [ ] **Step 1: Write the failing test**

Append to `backend/tests/Feature/Levels/DefaultLevelBandsTest.php`:

```php
it('allows a raw-point band above 100', function () {
    $rules = (new App\Http\Requests\Admin\StoreLevelRequest())->rules();

    // Points, not percent — the 148–200 band must pass validation.
    expect($rules['min_score'])->toContain('max:5000')
        ->and($rules['max_score'])->toContain('max:5000');
});

it('allows a raw-point band above 100 when updating', function () {
    $rules = (new App\Http\Requests\Admin\UpdateLevelRequest())->rules();

    expect($rules['min_score'])->toContain('max:5000')
        ->and($rules['max_score'])->toContain('max:5000');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && php artisan test --filter=DefaultLevelBandsTest`
Expected: FAIL — the two new tests fail, string contains `max:100` not `max:5000`

- [ ] **Step 3: Write the implementation**

In `backend/app/Http/Requests/Admin/StoreLevelRequest.php`, replace lines 24-25:

```php
            // Raw points, not percent: a 40-item assessment tops out at 200 and
            // the ceiling scales with question count. 5000 is 1000 items × 5.
            'min_score'     => 'required|integer|min:0|max:5000',
            'max_score'     => 'required|integer|min:0|max:5000|gte:min_score',
```

In `backend/app/Http/Requests/Admin/UpdateLevelRequest.php`, replace lines 24-25:

```php
            // Raw points, not percent — see StoreLevelRequest.
            'min_score'     => 'sometimes|integer|min:0|max:5000',
            'max_score'     => 'sometimes|integer|min:0|max:5000|gte:min_score',
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && php artisan test --filter=DefaultLevelBandsTest`
Expected: PASS — 7 passed

- [ ] **Step 5: Commit**

```bash
git add backend/app/Http/Requests/Admin/StoreLevelRequest.php backend/app/Http/Requests/Admin/UpdateLevelRequest.php backend/tests/Feature/Levels/DefaultLevelBandsTest.php
git commit -m "fix(levels): accept raw-point bands above 100 in validation"
```

---

## Task 3: Points-based, scope-strict `Level::resolve()`

**Files:**
- Modify: `backend/app/Models/Level.php:62-128`
- Test: `backend/tests/Feature/Levels/LevelResolutionTest.php`

**Interfaces:**
- Consumes: nothing from earlier tasks
- Produces:
  - `Level::forAssessment(?int $assessmentId, int $points): ?Level`
  - `Level::forCategory(?int $categoryId, int $points): ?Level`
  - `Level::forSkill(?int $skillId, int $points): ?Level`
  - `Level::forScore()` is **removed** — it has no callers and scope-blind point matching is wrong
  - All three take **raw points**, previously a percentage

- [ ] **Step 1: Write the failing test**

Create `backend/tests/Feature/Levels/LevelResolutionTest.php`:

```php
<?php

use App\Models\Level;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Level band resolution on RAW POINTS.
 *
 * Runs on an isolated in-memory SQLite connection instead of RefreshDatabase:
 * the full migration set has a pre-existing ordering bug (group_posts
 * FK-references `categories` before it is created), which breaks migrate:fresh
 * for the whole suite. Only the `levels` table is needed here.
 */
beforeEach(function () {
    config(['activitylog.enabled' => false]);
    config(['database.connections.sqlite_levels' => [
        'driver'                  => 'sqlite',
        'database'                => ':memory:',
        'prefix'                  => '',
        'foreign_key_constraints' => false,
    ]]);
    config(['database.default' => 'sqlite_levels']);
    DB::purge('sqlite_levels');
    DB::setDefaultConnection('sqlite_levels');

    Schema::create('levels', function (Blueprint $t) {
        $t->id();
        $t->string('name_ar')->nullable();
        $t->string('name_en')->nullable();
        $t->text('description_ar')->nullable();
        $t->text('description_en')->nullable();
        $t->integer('min_score')->default(0);
        $t->integer('max_score')->default(100);
        $t->string('color')->nullable();
        $t->integer('order')->default(0);
        $t->unsignedBigInteger('assessment_id')->nullable();
        $t->unsignedBigInteger('category_id')->nullable();
        $t->unsignedBigInteger('skill_id')->nullable();
        $t->string('type')->default('assessment');
        $t->timestamps();
    });
});

afterEach(function () {
    Schema::dropIfExists('levels');
});

/** The three assessment bands on assessment 1, plus the three domain bands on domain 1. */
function seedBands(): void
{
    foreach ([[40, 93, 'منخفض'], [94, 147, 'متوسط'], [148, 200, 'مرتفع']] as $i => [$min, $max, $name]) {
        Level::create([
            'name_ar' => $name, 'name_en' => 'A'.$i, 'min_score' => $min, 'max_score' => $max,
            'order' => $i + 1, 'type' => 'assessment', 'assessment_id' => 1,
        ]);
    }

    foreach ([[10, 23, 'منخفض'], [24, 37, 'متوسط'], [38, 50, 'مرتفع']] as $i => [$min, $max, $name]) {
        Level::create([
            'name_ar' => $name, 'name_en' => 'C'.$i, 'min_score' => $min, 'max_score' => $max,
            'order' => $i + 1, 'type' => 'category', 'category_id' => 1,
        ]);
    }
}

it('resolves an assessment score to the covering band', function () {
    seedBands();

    expect(Level::forAssessment(1, 40)->name_ar)->toBe('منخفض');
    expect(Level::forAssessment(1, 93)->name_ar)->toBe('منخفض');
    expect(Level::forAssessment(1, 94)->name_ar)->toBe('متوسط');
    expect(Level::forAssessment(1, 132)->name_ar)->toBe('متوسط');
    expect(Level::forAssessment(1, 148)->name_ar)->toBe('مرتفع');
    expect(Level::forAssessment(1, 200)->name_ar)->toBe('مرتفع');
});

it('resolves a domain score to the covering band', function () {
    seedBands();

    expect(Level::forCategory(1, 10)->name_ar)->toBe('منخفض');
    expect(Level::forCategory(1, 30)->name_ar)->toBe('متوسط');
    // The bug this replaces: full marks used to resolve to متوسط via the
    // assessment's 94–147 band, because 100 was a percentage.
    expect(Level::forCategory(1, 50)->name_ar)->toBe('مرتفع');
});

it('never leaves a scope that has bands of its own', function () {
    seedBands();

    // 0 points (every question skipped) is below every assessment band. It must
    // clamp to the assessment's lowest band, NOT borrow the domain's 10–23.
    $level = Level::forAssessment(1, 0);
    expect($level->name_ar)->toBe('منخفض')
        ->and($level->type)->toBe('assessment');

    // Above the ceiling clamps to the highest band of the same scope.
    $level = Level::forCategory(1, 500);
    expect($level->name_ar)->toBe('مرتفع')
        ->and($level->type)->toBe('category');
});

it('falls back to unowned bands of the same type', function () {
    Level::create([
        'name_ar' => 'عام', 'name_en' => 'Shared', 'min_score' => 0, 'max_score' => 999,
        'order' => 1, 'type' => 'assessment', 'assessment_id' => null,
    ]);

    // Assessment 42 has no bands of its own, so the unowned set applies.
    expect(Level::forAssessment(42, 55)->name_ar)->toBe('عام');
});

it('returns null rather than borrowing another type\'s bands', function () {
    seedBands();

    // Skills have no bands. The old resolver's last tier would have matched the
    // domain's 38–50 band here; resolution must never cross type.
    expect(Level::forSkill(1, 45))->toBeNull();
    expect(Level::forSkill(null, 45))->toBeNull();
});

it('no longer exposes the scope-blind lookup', function () {
    expect(method_exists(Level::class, 'forScore'))->toBeFalse();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && php artisan test --filter=LevelResolutionTest`
Expected: FAIL — at minimum `never leaves a scope that has bands of its own`, `returns null rather than borrowing another type's bands`, and `no longer exposes the scope-blind lookup`

- [ ] **Step 3: Write the implementation**

In `backend/app/Models/Level.php`, add the Collection import next to the existing relation imports:

```php
use Illuminate\Database\Eloquent\Collection;
```

Then replace **lines 62 through 129 inclusive** — from the `forScore` docblock's opening `/**` down to and including the file's final `}` that closes the class — with the block below. The block ends with the class's closing brace, so do not leave the old one behind:

```php
    public static function forAssessment(?int $assessmentId, int $points): ?static
    {
        return static::resolve('assessment', $assessmentId, $points);
    }

    public static function forCategory(?int $categoryId, int $points): ?static
    {
        return static::resolve('category', $categoryId, $points);
    }

    public static function forSkill(?int $skillId, int $points): ?static
    {
        return static::resolve('skill', $skillId, $points);
    }

    /**
     * The band covering $points within ($type, $ownerId).
     *
     * $points is RAW EARNED POINTS, not a percentage — see DefaultLevelBands.
     * Resolution never crosses `type`, and never leaves an owner that has bands
     * of its own:
     *
     *   1. the owner's own bands
     *   2. failing that, bands of the same type with no owner
     *   3. failing that, null
     *
     * The previous implementation ranked every band covering the score across
     * all scopes, which was tolerable while every band shared a 0–100 axis.
     * On points the axes differ per scope and that leaks: an assessment scoring
     * 0 would match a domain's 10–23 band, and a skill — which has no bands at
     * all — would match whichever assessment or domain band covered its points.
     * Its last tier ("anything else covering the score") existed to protect
     * pre-scoping rows that were all assessment_id = 1; every row now carries a
     * proper type and owner, so it guarded nothing and has been dropped.
     */
    private static function resolve(string $type, ?int $ownerId, int $points): ?static
    {
        $ownerColumn = static::OWNER_COLUMNS[$type];

        if ($ownerId !== null) {
            $own = static::where('type', $type)
                ->where($ownerColumn, $ownerId)
                ->orderBy('min_score')
                ->get();

            if ($own->isNotEmpty()) {
                return static::pick($own, $points);
            }
        }

        $shared = static::where('type', $type)
            ->whereNull($ownerColumn)
            ->orderBy('min_score')
            ->get();

        return $shared->isEmpty() ? null : static::pick($shared, $points);
    }

    /**
     * The band covering $points, or the nearest one when nothing covers it.
     *
     * A score can fall outside every band legitimately: an abandoned attempt
     * earns 0, which is below the 40 floor, and adding questions after the
     * bands were generated raises the ceiling past 200. Both must still land on
     * a band of their own scope, so out-of-range scores clamp — below the floor
     * takes the lowest band, anything else takes the highest band starting at
     * or below the score (which also lands sensibly inside a gap between two
     * hand-edited bands).
     *
     * @param  Collection<int, static>  $bands  ordered by min_score
     */
    private static function pick(Collection $bands, int $points): static
    {
        foreach ($bands as $band) {
            if ($points >= $band->min_score && $points <= $band->max_score) {
                return $band;
            }
        }

        return $bands->last(fn (self $band) => $band->min_score <= $points) ?? $bands->first();
    }
}
```

Note this replacement also removes the closing brace of the old file body — the block above ends the class.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && php artisan test --filter=LevelResolutionTest`
Expected: PASS — 6 passed

- [ ] **Step 5: Verify nothing else called the removed method**

Run: `cd backend && grep -rn "forScore" app/ database/ routes/`
Expected: no output

- [ ] **Step 6: Commit**

```bash
git add backend/app/Models/Level.php backend/tests/Feature/Levels/LevelResolutionTest.php
git commit -m "fix(levels): resolve bands on raw points without crossing scope"
```

---

## Task 4: Score attempts against point bands

**Files:**
- Modify: `backend/app/Domain/Assessments/Services/AssessmentScoringService.php:34-109`
- Test: `backend/tests/Feature/Levels/LevelScoringTest.php`

**Interfaces:**
- Consumes: `Level::forAssessment/forCategory/forSkill(?int, int $points)` from Task 3
- Produces: `AssessmentScoringService::score(AssessmentAttempt): AssessmentAttempt` — unchanged signature; `level_id` on the attempt and on each category/skill score row now derives from earned points, while `total_score_percentage` and `passed` keep their existing percentage maths

- [ ] **Step 1: Write the failing test**

Create `backend/tests/Feature/Levels/LevelScoringTest.php`:

```php
<?php

use App\Domain\Assessments\Services\AssessmentScoringService;
use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\Level;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Scoring resolves levels from RAW EARNED POINTS.
 *
 * Isolated in-memory SQLite rather than RefreshDatabase — the migration set has
 * a pre-existing ordering bug that breaks migrate:fresh for the whole suite.
 * See ReverseScoringTest for the same pattern.
 */
beforeEach(function () {
    config(['activitylog.enabled' => false]);
    config(['database.connections.sqlite_scoring' => [
        'driver'                  => 'sqlite',
        'database'                => ':memory:',
        'prefix'                  => '',
        'foreign_key_constraints' => false,
    ]]);
    config(['database.default' => 'sqlite_scoring']);
    DB::purge('sqlite_scoring');
    DB::setDefaultConnection('sqlite_scoring');

    Schema::create('assessments', function (Blueprint $t) {
        $t->id();
        $t->string('title_ar')->nullable();
        $t->integer('pass_score')->default(60);
        $t->timestamps();
    });
    Schema::create('categories', function (Blueprint $t) {
        $t->id();
        $t->string('name_ar')->nullable();
        $t->integer('weight')->default(1);
        $t->integer('order')->default(0);
        $t->timestamps();
    });
    Schema::create('assessment_category', function (Blueprint $t) {
        $t->unsignedBigInteger('assessment_id');
        $t->unsignedBigInteger('category_id');
        $t->primary(['assessment_id', 'category_id']);
    });
    Schema::create('questions', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('assessment_id');
        $t->unsignedBigInteger('category_id');
        $t->unsignedBigInteger('skill_id')->nullable();
        $t->unsignedBigInteger('level_id')->nullable();
        $t->text('text_ar')->nullable();
        $t->string('type')->default('single_choice');
        $t->boolean('is_reverse')->default(false);
        $t->integer('points')->default(1);
        $t->integer('order')->default(0);
        $t->boolean('is_active')->default(true);
        $t->timestamps();
    });
    Schema::create('options', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('assessment_id')->nullable();
        $t->unsignedBigInteger('category_id')->nullable();
        $t->unsignedBigInteger('question_id')->nullable();
        $t->string('text_ar')->nullable();
        $t->integer('weight')->default(0);
        $t->string('type')->nullable();
        $t->integer('order')->default(0);
        $t->timestamps();
    });
    Schema::create('assessment_attempts', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('student_id')->nullable();
        $t->unsignedBigInteger('assessment_id');
        $t->unsignedBigInteger('level_id')->nullable();
        $t->integer('total_score_percentage')->nullable();
        $t->boolean('passed')->nullable();
        $t->string('status')->default('in_progress');
        $t->timestamp('started_at')->nullable();
        $t->timestamp('completed_at')->nullable();
        $t->timestamps();
    });
    Schema::create('student_answers', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('attempt_id');
        $t->unsignedBigInteger('question_id');
        $t->unsignedBigInteger('option_id')->nullable();
        $t->boolean('is_correct')->default(false);
        $t->integer('points_earned')->default(0);
        $t->timestamps();
    });
    Schema::create('attempt_category_scores', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('attempt_id');
        $t->unsignedBigInteger('category_id');
        $t->unsignedBigInteger('level_id')->nullable();
        $t->integer('total_points')->default(0);
        $t->integer('earned_points')->default(0);
        $t->integer('score_percentage')->default(0);
        $t->timestamps();
    });
    Schema::create('attempt_skill_scores', function (Blueprint $t) {
        $t->id();
        $t->unsignedBigInteger('attempt_id');
        $t->unsignedBigInteger('skill_id');
        $t->unsignedBigInteger('level_id')->nullable();
        $t->integer('total_points')->default(0);
        $t->integer('earned_points')->default(0);
        $t->integer('score_percentage')->default(0);
        $t->timestamps();
    });
    Schema::create('levels', function (Blueprint $t) {
        $t->id();
        $t->string('name_ar')->nullable();
        $t->string('name_en')->nullable();
        $t->text('description_ar')->nullable();
        $t->text('description_en')->nullable();
        $t->integer('min_score')->default(0);
        $t->integer('max_score')->default(100);
        $t->string('color')->nullable();
        $t->integer('order')->default(0);
        $t->unsignedBigInteger('assessment_id')->nullable();
        $t->unsignedBigInteger('category_id')->nullable();
        $t->unsignedBigInteger('skill_id')->nullable();
        $t->string('type')->default('assessment');
        $t->timestamps();
    });
});

afterEach(function () {
    foreach ([
        'levels', 'attempt_skill_scores', 'attempt_category_scores', 'student_answers',
        'assessment_attempts', 'options', 'questions', 'assessment_category',
        'categories', 'assessments',
    ] as $table) {
        Schema::dropIfExists($table);
    }
});

/**
 * One assessment, 4 domains × 10 questions (the real shape: 40 items, 200 pts).
 * Every question in domain $d is answered with $pointsPerDomain[$d] points.
 *
 * @param  array<int, int>  $pointsPerAnswer  domain id => points earned per question (0–5)
 */
function seedAttempt(array $pointsPerAnswer): AssessmentAttempt
{
    DB::table('assessments')->insert(['id' => 1, 'title_ar' => 'القبلي', 'pass_score' => 60]);

    foreach ([1, 2, 3, 4] as $categoryId) {
        DB::table('categories')->insert([
            'id' => $categoryId, 'name_ar' => 'مجال '.$categoryId, 'weight' => 1, 'order' => $categoryId,
        ]);
        DB::table('assessment_category')->insert(['assessment_id' => 1, 'category_id' => $categoryId]);
    }

    // Assessment bands (40–200) and domain bands (10–50) on every domain.
    foreach ([[40, 93, 'منخفض'], [94, 147, 'متوسط'], [148, 200, 'مرتفع']] as $i => [$min, $max, $name]) {
        Level::create([
            'name_ar' => $name, 'min_score' => $min, 'max_score' => $max,
            'order' => $i + 1, 'type' => 'assessment', 'assessment_id' => 1,
        ]);
    }
    foreach ([1, 2, 3, 4] as $categoryId) {
        foreach ([[10, 23, 'منخفض'], [24, 37, 'متوسط'], [38, 50, 'مرتفع']] as $i => [$min, $max, $name]) {
            Level::create([
                'name_ar' => $name, 'min_score' => $min, 'max_score' => $max,
                'order' => $i + 1, 'type' => 'category', 'category_id' => $categoryId,
            ]);
        }
    }

    $attempt = AssessmentAttempt::create([
        'student_id' => 1, 'assessment_id' => 1, 'status' => 'in_progress', 'started_at' => now(),
    ]);

    $questionId = 0;
    foreach ([1, 2, 3, 4] as $categoryId) {
        for ($n = 0; $n < 10; $n++) {
            $questionId++;
            DB::table('questions')->insert([
                'id' => $questionId, 'assessment_id' => 1, 'category_id' => $categoryId,
                'text_ar' => 'q'.$questionId, 'type' => 'single_choice', 'points' => 1,
                'order' => $n, 'is_active' => true,
            ]);
            DB::table('student_answers')->insert([
                'attempt_id' => $attempt->id, 'question_id' => $questionId,
                'points_earned' => $pointsPerAnswer[$categoryId], 'is_correct' => false,
            ]);
        }
    }

    return $attempt;
}

it('labels a domain at full marks مرتفع, not متوسط', function () {
    // 5 points × 10 questions = 50 raw points in every domain — the top band.
    $attempt = seedAttempt([1 => 5, 2 => 5, 3 => 5, 4 => 5]);

    (new AssessmentScoringService())->score($attempt);

    $score = AttemptCategoryScore::where('attempt_id', $attempt->id)->where('category_id', 1)->first();

    expect((int) $score->earned_points)->toBe(50);
    expect($score->level->name_ar)->toBe('مرتفع');
});

it('labels an assessment at 130 points متوسط', function () {
    // Per-question points by domain: 4, 4, 3, 2 over 10 questions each
    // → 40 + 40 + 30 + 20 = 130 raw points, inside the 94–147 band.
    $attempt = seedAttempt([1 => 4, 2 => 4, 3 => 3, 4 => 2]);

    (new AssessmentScoringService())->score($attempt);

    $attempt->refresh();

    expect($attempt->level->name_ar)->toBe('متوسط');
});

it('keeps the percentage and pass flag on the percentage scale', function () {
    $attempt = seedAttempt([1 => 5, 2 => 5, 3 => 5, 4 => 5]);

    (new AssessmentScoringService())->score($attempt);

    $attempt->refresh();

    // Full marks is still 100% and still a pass — the switch is level-only.
    expect((int) $attempt->total_score_percentage)->toBe(100)
        ->and((bool) $attempt->passed)->toBeTrue();
});

it('clamps an all-zero attempt to its own lowest band', function () {
    $attempt = seedAttempt([1 => 0, 2 => 0, 3 => 0, 4 => 0]);

    (new AssessmentScoringService())->score($attempt);

    $attempt->refresh();

    // 0 points is below the 40 floor. It must clamp to the assessment's own
    // منخفض, not borrow a domain band.
    expect($attempt->level->name_ar)->toBe('منخفض')
        ->and($attempt->level->type)->toBe('assessment');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && php artisan test --filter=LevelScoringTest`
Expected: FAIL — `labels a domain at full marks مرتفع` fails with `متوسط` (100% matches the assessment's 94–147 band)

- [ ] **Step 3: Write the implementation**

In `backend/app/Domain/Assessments/Services/AssessmentScoringService.php`, make four edits.

**(a)** Replace line 35 (`$scoredCategories = collect();`) with:

```php
        $scoredCategories = collect();
        // Raw points across the domains that scored — the axis the assessment
        // bands are defined on (40–200 for a 40-item Likert).
        $overallEarnedPoints = 0;
```

**(b)** Replace lines 50-51 with:

```php
            $pct   = $this->percentage($earnedPoints, $totalPoints);
            // Bands are raw points, not percent — see DefaultLevelBands.
            $level = Level::forCategory($category->id, $earnedPoints);
```

**(c)** Replace line 62 (`$scoredCategories->push($category);`) with:

```php
            $scoredCategories->push($category);
            $overallEarnedPoints += $earnedPoints;
```

**(d)** Replace lines 74-75 with:

```php
            $pct        = $this->percentage($earnedPoints, $totalPoints);
            $skillLevel = Level::forSkill((int) $skillId, $earnedPoints);
```

**(e)** Replace line 100 with:

```php
        $overallLevel = Level::forAssessment($attempt->assessment_id, $overallEarnedPoints);
```

Leave `$overallPct` (line 99), `total_score_percentage` and `passed` untouched — `assessments.pass_score` is a percentage field and the student history page renders `total_score_percentage` directly.

Also update the class docblock for `percentage()` at line 123 — it is still correct, no change needed.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && php artisan test --filter=LevelScoringTest`
Expected: PASS — 4 passed

- [ ] **Step 5: Confirm the older scoring test still passes**

Run: `cd backend && php artisan test --filter=ReverseScoringTest`
Expected: PASS — 2 passed (this task does not touch `SaveAnswer`)

- [ ] **Step 6: Commit**

```bash
git add backend/app/Domain/Assessments/Services/AssessmentScoringService.php backend/tests/Feature/Levels/LevelScoringTest.php
git commit -m "fix(scoring): resolve attempt levels from earned points"
```

---

## Task 5: `GenerateDefaultLevels` action

**Files:**
- Create: `backend/app/Domain/Levels/LevelBandsAlreadyExist.php`
- Create: `backend/app/Domain/Levels/Actions/GenerateDefaultLevels.php`
- Test: `backend/tests/Feature/Levels/GenerateDefaultLevelsTest.php`

**Interfaces:**
- Consumes: `DefaultLevelBands::rowsFor()` (Task 1)
- Produces:
  - `GenerateDefaultLevels::execute(string $type, int $ownerId): Collection` — the created bands, ordered by `min_score`; throws `LevelBandsAlreadyExist` when the scope is occupied
  - `GenerateDefaultLevels::existsFor(string $type, int $ownerId): bool`
  - `LevelBandsAlreadyExist extends RuntimeException`

- [ ] **Step 1: Write the failing test**

Create `backend/tests/Feature/Levels/GenerateDefaultLevelsTest.php`:

```php
<?php

use App\Domain\Levels\Actions\GenerateDefaultLevels;
use App\Domain\Levels\LevelBandsAlreadyExist;
use App\Models\Level;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Isolated in-memory SQLite rather than RefreshDatabase — see LevelResolutionTest.
 */
beforeEach(function () {
    config(['activitylog.enabled' => false]);
    config(['database.connections.sqlite_generate' => [
        'driver'                  => 'sqlite',
        'database'                => ':memory:',
        'prefix'                  => '',
        'foreign_key_constraints' => false,
    ]]);
    config(['database.default' => 'sqlite_generate']);
    DB::purge('sqlite_generate');
    DB::setDefaultConnection('sqlite_generate');

    Schema::create('levels', function (Blueprint $t) {
        $t->id();
        $t->string('name_ar')->nullable();
        $t->string('name_en')->nullable();
        $t->text('description_ar')->nullable();
        $t->text('description_en')->nullable();
        $t->integer('min_score')->default(0);
        $t->integer('max_score')->default(100);
        $t->string('color')->nullable();
        $t->integer('order')->default(0);
        $t->unsignedBigInteger('assessment_id')->nullable();
        $t->unsignedBigInteger('category_id')->nullable();
        $t->unsignedBigInteger('skill_id')->nullable();
        $t->string('type')->default('assessment');
        $t->timestamps();
    });

    // Needed by the Assessment::levels() relation test added in Task 6.
    Schema::create('assessments', function (Blueprint $t) {
        $t->id();
        $t->string('title_ar')->nullable();
        $t->string('title_en')->nullable();
        $t->string('slug')->nullable();
        $t->timestamps();
    });
});

afterEach(function () {
    Schema::dropIfExists('assessments');
    Schema::dropIfExists('levels');
});

it('writes the three assessment bands', function () {
    $bands = (new GenerateDefaultLevels())->execute('assessment', 9);

    expect($bands)->toHaveCount(3);
    expect($bands->pluck('name_ar')->all())->toBe(['منخفض', 'متوسط', 'مرتفع']);
    expect($bands->pluck('min_score')->all())->toBe([40, 94, 148]);
    expect($bands->pluck('max_score')->all())->toBe([93, 147, 200]);
    expect($bands->pluck('assessment_id')->unique()->all())->toBe([9]);
    expect(Level::where('type', 'assessment')->count())->toBe(3);
});

it('writes the three domain bands', function () {
    $bands = (new GenerateDefaultLevels())->execute('category', 4);

    expect($bands->pluck('min_score')->all())->toBe([10, 24, 38]);
    expect($bands->pluck('category_id')->unique()->all())->toBe([4]);
    expect($bands->pluck('color')->all())->toBe(['#cc1e1e', '#00c0f0', '#299900']);
});

it('refuses a scope that already has bands', function () {
    $action = new GenerateDefaultLevels();
    $action->execute('assessment', 9);

    expect($action->existsFor('assessment', 9))->toBeTrue();

    $action->execute('assessment', 9);
})->throws(LevelBandsAlreadyExist::class);

it('treats each owner as its own scope', function () {
    $action = new GenerateDefaultLevels();
    $action->execute('assessment', 1);
    $action->execute('assessment', 2);

    expect(Level::where('type', 'assessment')->count())->toBe(6);
    expect($action->existsFor('assessment', 3))->toBeFalse();
});

it('does not confuse an assessment scope with a domain scope', function () {
    $action = new GenerateDefaultLevels();
    $action->execute('assessment', 1);

    // Same owner id, different type — must still be generatable.
    expect($action->existsFor('category', 1))->toBeFalse();

    $action->execute('category', 1);

    expect(Level::count())->toBe(6);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && php artisan test --filter=GenerateDefaultLevelsTest`
Expected: FAIL — `Class "App\Domain\Levels\Actions\GenerateDefaultLevels" not found`

- [ ] **Step 3: Write the exception**

Create `backend/app/Domain/Levels/LevelBandsAlreadyExist.php`:

```php
<?php

namespace App\Domain\Levels;

use RuntimeException;

/**
 * Thrown when default bands are generated onto a scope that already has some.
 *
 * Generating into an occupied scope would write ranges overlapping the existing
 * ones, which StoreLevelRequest/UpdateLevelRequest reject — leaving rows the
 * admin can see but can no longer edit.
 */
class LevelBandsAlreadyExist extends RuntimeException
{
    public function __construct(string $type, int $ownerId)
    {
        parent::__construct("Level bands already exist for {$type} #{$ownerId}.");
    }
}
```

- [ ] **Step 4: Write the action**

Create `backend/app/Domain/Levels/Actions/GenerateDefaultLevels.php`:

```php
<?php

namespace App\Domain\Levels\Actions;

use App\Domain\Levels\DefaultLevelBands;
use App\Domain\Levels\LevelBandsAlreadyExist;
use App\Models\Level;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

/**
 * Seed the standard three bands onto one scope.
 *
 * Called on assessment create and duplicate, and from POST /admin/levels/generate
 * for the two admin pages. Skills are not generatable — see DefaultLevelBands.
 */
class GenerateDefaultLevels
{
    /**
     * @return Collection<int, Level>  the created bands, ordered by min_score
     *
     * @throws LevelBandsAlreadyExist
     */
    public function execute(string $type, int $ownerId): Collection
    {
        if ($this->existsFor($type, $ownerId)) {
            throw new LevelBandsAlreadyExist($type, $ownerId);
        }

        // Bulk insert rather than Level::create() in a loop: these are system
        // defaults, and three activity-log entries per scope is just noise.
        // Same reasoning CreateAssessment gives for the default answer options.
        Level::insert(DefaultLevelBands::rowsFor($type, $ownerId));

        return $this->scope($type, $ownerId)->orderBy('min_score')->get();
    }

    public function existsFor(string $type, int $ownerId): bool
    {
        return $this->scope($type, $ownerId)->exists();
    }

    /** @return Builder<Level> */
    private function scope(string $type, int $ownerId): Builder
    {
        return Level::query()
            ->where('type', $type)
            ->where(Level::OWNER_COLUMNS[$type], $ownerId);
    }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && php artisan test --filter=GenerateDefaultLevelsTest`
Expected: PASS — 5 passed

- [ ] **Step 6: Commit**

```bash
git add backend/app/Domain/Levels/ backend/tests/Feature/Levels/GenerateDefaultLevelsTest.php
git commit -m "feat(levels): add the generate-default-bands action"
```

---

## Task 6: Bands on assessment create and duplicate

**Files:**
- Modify: `backend/app/Models/Assessment.php:98-101`
- Modify: `backend/app/Domain/Assessments/Actions/CreateAssessment.php`
- Modify: `backend/app/Domain/Assessments/Actions/DuplicateAssessment.php`
- Test: append to `backend/tests/Feature/Levels/GenerateDefaultLevelsTest.php`

**Interfaces:**
- Consumes: `GenerateDefaultLevels::execute()` / `existsFor()` (Task 5)
- Produces: `Assessment::levels()` filtered to `type = 'assessment'`; a new assessment and a duplicated one both always end up with bands

**Why the filter matters:** `AssessmentLevelsSeeder` writes `assessment_id = 1` onto **category** rows too. An unfiltered `levels()` would let `DuplicateAssessment` clone 12 domain bands onto the copy and trip the overlap guard. `Assessment::recommendations()` and `Assessment::options()` already filter for exactly this reason.

- [ ] **Step 1: Write the failing test**

Append to `backend/tests/Feature/Levels/GenerateDefaultLevelsTest.php`:

```php
it('scopes the assessment levels relation to assessment bands', function () {
    $assessment = App\Models\Assessment::create([
        'title_ar' => 'القبلي', 'title_en' => 'Pre', 'slug' => 'pre',
    ]);

    // A domain band carrying an assessment_id, exactly as the seeder writes it.
    Level::create([
        'name_ar' => 'منخفض', 'min_score' => 10, 'max_score' => 23,
        'order' => 1, 'type' => 'category', 'assessment_id' => $assessment->id, 'category_id' => 1,
    ]);
    Level::create([
        'name_ar' => 'منخفض', 'min_score' => 40, 'max_score' => 93,
        'order' => 1, 'type' => 'assessment', 'assessment_id' => $assessment->id,
    ]);

    $levels = $assessment->levels()->get();

    // The domain band must NOT come through, or duplicating clones it onto the copy.
    expect($levels)->toHaveCount(1);
    expect($levels->first()->type)->toBe('assessment');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && php artisan test --filter=GenerateDefaultLevelsTest`
Expected: FAIL — `expect($levels)->toHaveCount(1)` gets 2

- [ ] **Step 3: Filter the relation**

In `backend/app/Models/Assessment.php`, replace the `levels()` method (lines 98-101):

```php
    /**
     * Assessment-level score bands only.
     *
     * Domain-scoped rows also carry an assessment_id (AssessmentLevelsSeeder
     * writes one), so without this filter they would masquerade as
     * assessment-level and DuplicateAssessment would clone them onto the copy.
     * Use Category::levels() for those. Mirrors recommendations() and options()
     * above, which filter for the same reason.
     */
    public function levels(): HasMany
    {
        return $this->hasMany(Level::class)->where('type', 'assessment')->orderBy('order');
    }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && php artisan test --filter=GenerateDefaultLevelsTest`
Expected: PASS — 6 passed

- [ ] **Step 5: Generate bands on create**

In `backend/app/Domain/Assessments/Actions/CreateAssessment.php`, replace the whole file:

```php
<?php

namespace App\Domain\Assessments\Actions;

use App\Domain\Assessments\DefaultAssessmentOptions;
use App\Domain\Levels\Actions\GenerateDefaultLevels;
use App\Models\Assessment;
use App\Models\Option;
use Illuminate\Support\Facades\DB;

class CreateAssessment
{
    public function __construct(private readonly GenerateDefaultLevels $generateLevels)
    {
    }

    /**
     * A new assessment starts with the standard five-point answer scale and the
     * standard three score bands already in place — questions fall back to their
     * assessment's options, and an attempt with no bands gets no level on its
     * result, so without both the assessment is unusable until an admin types
     * them all by hand.
     *
     * DuplicateAssessment deliberately does not go through here: it copies the
     * source's own options and bands instead, which would otherwise be doubled
     * up or would discard the source's edits.
     */
    public function execute(array $data): Assessment
    {
        return DB::transaction(function () use ($data) {
            $assessment = Assessment::create($data);

            // Bulk insert rather than Option::create() in a loop: these are system
            // defaults, and ten activity-log entries per assessment is just noise.
            Option::insert(DefaultAssessmentOptions::rowsFor($assessment->id));

            $this->generateLevels->execute('assessment', $assessment->id);

            return $assessment;
        });
    }
}
```

- [ ] **Step 6: Copy or generate bands on duplicate**

In `backend/app/Domain/Assessments/Actions/DuplicateAssessment.php`:

**(a)** Add the import after the existing `use App\Models\...` lines:

```php
use App\Domain\Levels\Actions\GenerateDefaultLevels;
```

**(b)** Add a constructor immediately after the class opening brace (before `execute`):

```php
    public function __construct(private readonly GenerateDefaultLevels $generateLevels)
    {
    }

```

**(c)** In the docblock at the top of the class, replace the line

```
 * options, and every recommendation (assessment- and domain-level). Does NOT
```

with

```
 * options, every recommendation (assessment- and domain-level), and the
 * assessment's own score bands. Does NOT
```

**(d)** Add `'levels'` to the eager-load list so the copy loop does not N+1 — replace the `$source->load([...])` block:

```php
            $source->load([
                'categories',
                'questions.options',
                'options',
                'recommendations',
                'levels',
            ]);
```

**(e)** Insert a new step 7 immediately before `return $copy;`:

```php
            // 7. Score bands. Copied rather than regenerated so an admin's edits
            //    survive the duplicate, matching how options and recommendations
            //    are handled above. The relation is filtered to type='assessment',
            //    so the domain bands — which are keyed by category_id and shared
            //    across every assessment — are correctly left alone.
            foreach ($source->levels as $level) {
                $newLevel = $level->replicate();
                $newLevel->assessment_id = $copy->id;
                $newLevel->save();
            }

            // A source with no bands of its own would otherwise leave the copy
            // without any either.
            if ($source->levels->isEmpty()) {
                $this->generateLevels->execute('assessment', $copy->id);
            }

```

- [ ] **Step 7: Verify the actions resolve from the container**

Run: `cd backend && php artisan test --filter=GenerateDefaultLevelsTest`
Expected: PASS — 6 passed (unchanged; this step guards against a syntax or import error)

Run: `cd backend && php -l app/Domain/Assessments/Actions/CreateAssessment.php && php -l app/Domain/Assessments/Actions/DuplicateAssessment.php`
Expected: `No syntax errors detected` twice

- [ ] **Step 8: Commit**

```bash
git add backend/app/Models/Assessment.php backend/app/Domain/Assessments/Actions/CreateAssessment.php backend/app/Domain/Assessments/Actions/DuplicateAssessment.php backend/tests/Feature/Levels/GenerateDefaultLevelsTest.php
git commit -m "feat(assessments): give new and duplicated assessments score bands"
```

---

## Task 7: Recolour the seeded domain bands

**Files:**
- Create: `backend/database/migrations/2026_08_04_000004_recolour_category_level_bands.php`
- Modify: `backend/database/seeders/AssessmentLevelsSeeder.php`

**Interfaces:**
- Consumes: nothing
- Produces: the 12 existing `type = 'category'` rows carry `#cc1e1e` / `#00c0f0` / `#299900`

**Why:** All 4 domains already have bands, so the generate button never fires on `/admin/categories` — without this the page would show the old magenta/teal/lime palette with nothing to click. Ranges already match the scoring key and are left alone.

**Migration numbering:** `migrate:status` shows everything Ran and nothing pending; the highest existing is `2026_08_04_000003`, so this is `000004`.

- [ ] **Step 1: Write the migration**

Create `backend/database/migrations/2026_08_04_000004_recolour_category_level_bands.php`:

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Recolour the seeded domain bands to the أحمر/أزرق/أخضر palette from the
 * scoring key.
 *
 * Their ranges (10–23 / 24–37 / 38–50) already match and are left alone — only
 * the colours were off. This cannot be left to GenerateDefaultLevels because
 * every domain already has bands, so the generate path never fires for them.
 *
 * Matched on name_ar rather than id so a database whose level ids drifted from
 * AssessmentLevelsSeeder is still corrected.
 */
return new class extends Migration
{
    private const PALETTE = [
        'منخفض' => '#cc1e1e',
        'متوسط' => '#00c0f0',
        'مرتفع' => '#299900',
    ];

    /** The palette these rows carried before, so a rollback is not lossy. */
    private const PREVIOUS = [
        'منخفض' => '#c705a3',
        'متوسط' => '#00bdb0',
        'مرتفع' => '#bbdb48',
    ];

    public function up(): void
    {
        $this->apply(self::PALETTE);
    }

    public function down(): void
    {
        $this->apply(self::PREVIOUS);
    }

    /** @param array<string, string> $palette */
    private function apply(array $palette): void
    {
        foreach ($palette as $name => $color) {
            DB::table('levels')
                ->where('type', 'category')
                ->where('name_ar', $name)
                ->update(['color' => $color]);
        }
    }
};
```

- [ ] **Step 2: Run the migration**

Run: `cd backend && php artisan migrate`
Expected: `2026_08_04_000004_recolour_category_level_bands ... DONE`

**Do NOT run `migrate:fresh` or `migrate:refresh`** — there is no `.env.testing`, so those would hit the dev database, and the migration set has a known ordering bug that makes a full rebuild fail anyway.

- [ ] **Step 3: Verify the data changed**

Run:

```bash
cd backend && php artisan tinker --execute="foreach (DB::table('levels')->where('type','category')->select('name_ar','color')->distinct()->get() as \$r) { echo \$r->name_ar.' => '.\$r->color.PHP_EOL; }"
```

Expected: exactly three lines — `منخفض => #cc1e1e`, `متوسط => #00c0f0`, `مرتفع => #299900`

- [ ] **Step 4: Update the seeder to match**

In `backend/database/seeders/AssessmentLevelsSeeder.php`, change the `color` value on all 12 rows where `'type' => 'category'`:

- every row with `'name_ar' => 'مرتفع'` and `'type' => 'category'`: `'#bbdb48'` → `'#299900'`
- every row with `'name_ar' => 'متوسط'` and `'type' => 'category'`: `'#00bdb0'` → `'#00c0f0'`
- every row with `'name_ar' => 'منخفض'` and `'type' => 'category'`: `'#c705a3'` → `'#cc1e1e'`

The three `'type' => 'assessment'` rows already carry the correct palette — leave them.

Then add this note above the `// ── Category-level (type = 'category') — category 1 ──` comment:

```php
            // Colours match DefaultLevelBands (أحمر / أزرق / أخضر) so a seeded
            // database and a generated scope cannot drift apart. Migration
            // 2026_08_04_000004 applies the same palette to deployed data.
```

- [ ] **Step 5: Verify no old colours remain in the seeder**

Run: `cd backend && grep -c "bbdb48\|00bdb0\|c705a3" database/seeders/AssessmentLevelsSeeder.php`
Expected: `0`

- [ ] **Step 6: Commit**

```bash
git add backend/database/migrations/2026_08_04_000004_recolour_category_level_bands.php backend/database/seeders/AssessmentLevelsSeeder.php
git commit -m "fix(levels): recolour the seeded domain bands to the scoring-key palette"
```

---

## Task 8: Generate endpoint, owner filters and counts

**Files:**
- Create: `backend/app/Http/Requests/Admin/GenerateLevelsRequest.php`
- Modify: `backend/app/Http/Controllers/Api/Admin/LevelController.php`
- Modify: `backend/app/Models/Category.php`
- Modify: `backend/app/Http/Controllers/Api/Admin/AssessmentController.php`
- Modify: `backend/app/Http/Controllers/Api/Admin/CategoryController.php`
- Modify: `backend/app/Http/Resources/AssessmentResource.php`
- Modify: `backend/app/Http/Resources/CategoryResource.php`
- Modify: `backend/routes/api.php:223-224`

**Interfaces:**
- Consumes: `GenerateDefaultLevels` + `LevelBandsAlreadyExist` (Task 5), `DefaultLevelBands::types()` (Task 1)
- Produces:
  - `POST /admin/levels/generate` — body `{ type: 'assessment'|'category', owner_id: number }` → `201 { success: true, data: LevelResource[] }`, or `422 { success: false, message: 'المستويات موجودة بالفعل' }`
  - `GET /admin/levels?type=&assessment_id=&category_id=&skill_id=` — filtered
  - `levels_count` on `AssessmentResource` and `CategoryResource`

- [ ] **Step 1: Add the `levels()` relation to Category**

In `backend/app/Models/Category.php`, add after the existing `allOptions()` method:

```php
    /**
     * Score bands for this domain.
     *
     * Domains are global, so their bands are too — Level::forCategory() matches
     * on category_id alone and ignores any assessment_id the row carries.
     */
    public function levels(): HasMany
    {
        return $this->hasMany(Level::class)->where('type', 'category')->orderBy('order');
    }
```

- [ ] **Step 2: Write the generate request**

Create `backend/app/Http/Requests/Admin/GenerateLevelsRequest.php`:

```php
<?php

namespace App\Http\Requests\Admin;

use App\Domain\Levels\DefaultLevelBands;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class GenerateLevelsRequest extends FormRequest
{
    /** type => the table its owner_id must exist in. */
    private const OWNER_TABLES = [
        'assessment' => 'assessments',
        'category'   => 'categories',
    ];

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            // Skills are absent by design — see DefaultLevelBands.
            'type'     => ['required', Rule::in(DefaultLevelBands::types())],
            'owner_id' => ['required', 'integer', 'min:1'],
        ];
    }

    /**
     * The owner table depends on the submitted type, so `exists` cannot be
     * expressed as a static rule.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            $table = self::OWNER_TABLES[$this->input('type')] ?? null;

            if ($table === null) {
                return; // an invalid type is already reported by rules()
            }

            if (! DB::table($table)->where('id', $this->input('owner_id'))->exists()) {
                $v->errors()->add('owner_id', 'The selected owner does not exist.');
            }
        });
    }
}
```

- [ ] **Step 3: Add filters and the generate action to the controller**

In `backend/app/Http/Controllers/Api/Admin/LevelController.php`, add these imports:

```php
use App\Domain\Levels\Actions\GenerateDefaultLevels;
use App\Domain\Levels\LevelBandsAlreadyExist;
use App\Http\Requests\Admin\GenerateLevelsRequest;
```

Replace the `index` method:

```php
    public function index(Request $request): JsonResponse
    {
        $levels = Level::with('assessment:id,title_ar', 'category:id,name_ar', 'skill:id,name_ar')
            ->when(
                in_array($request->query('type'), Level::TYPES, true),
                fn ($q) => $q->where('type', $request->query('type')),
            )
            // Owner filters — the bands sheet asks for one scope at a time.
            ->when($request->filled('assessment_id'), fn ($q) => $q->where('assessment_id', (int) $request->query('assessment_id')))
            ->when($request->filled('category_id'), fn ($q) => $q->where('category_id', (int) $request->query('category_id')))
            ->when($request->filled('skill_id'), fn ($q) => $q->where('skill_id', (int) $request->query('skill_id')))
            ->orderBy('min_score')
            ->get();

        return $this->successResponse(LevelResource::collection($levels));
    }
```

Add this method after `store`:

```php
    /**
     * Seed the standard bands onto one scope — the "لا توجد مستويات" path on
     * /admin/assessments and /admin/categories.
     */
    public function generate(GenerateLevelsRequest $request, GenerateDefaultLevels $action): JsonResponse
    {
        try {
            $levels = $action->execute($request->input('type'), (int) $request->input('owner_id'));
        } catch (LevelBandsAlreadyExist) {
            return response()->json(['success' => false, 'message' => 'المستويات موجودة بالفعل'], 422);
        }

        return response()->json(['success' => true, 'data' => LevelResource::collection($levels)], 201);
    }
```

- [ ] **Step 4: Register the route**

In `backend/routes/api.php`, replace line 224:

```php
    Route::post('levels/reorder', [LevelController::class, 'reorder']);
    Route::post('levels/generate', [LevelController::class, 'generate']);
```

- [ ] **Step 5: Add the counts**

In `backend/app/Http/Controllers/Api/Admin/AssessmentController.php`, replace every `['categories', 'assigns']` with `['categories', 'assigns', 'levels']` — there are five occurrences (lines 27, 46, 53, 59, 66). `Assessment::levels()` is already filtered to `type = 'assessment'`, so the count is too.

In `backend/app/Http/Resources/AssessmentResource.php`, add after the `assigns_count` line:

```php
            'levels_count'     => $this->when(isset($this->levels_count), $this->levels_count),
```

In `backend/app/Http/Controllers/Api/Admin/CategoryController.php`, replace the `withCount` in `index`:

```php
            ->withCount(['allQuestions as questions_count', 'careerPaths as career_paths_count', 'levels'])
```

In `backend/app/Http/Resources/CategoryResource.php`, add after the `career_paths_count` line:

```php
            'levels_count'       => $this->when(isset($this->levels_count), $this->levels_count),
```

- [ ] **Step 6: Verify the routes and syntax**

Run: `cd backend && php artisan route:list --path=admin/levels`
Expected: five rows, including `POST admin/levels/generate` and `POST admin/levels/reorder`

Run: `cd backend && php artisan test --filter="LevelResolutionTest|GenerateDefaultLevelsTest|DefaultLevelBandsTest|LevelScoringTest"`
Expected: PASS — 22 passed

- [ ] **Step 7: Commit**

```bash
git add backend/app/Http/Requests/Admin/GenerateLevelsRequest.php backend/app/Http/Controllers/Api/Admin/LevelController.php backend/app/Http/Controllers/Api/Admin/AssessmentController.php backend/app/Http/Controllers/Api/Admin/CategoryController.php backend/app/Http/Resources/AssessmentResource.php backend/app/Http/Resources/CategoryResource.php backend/app/Models/Category.php backend/routes/api.php
git commit -m "feat(levels): add the generate endpoint, owner filters and band counts"
```

---

## Task 9: `/admin/levels` reads points

**Files:**
- Modify: `src/services/adminApiService.ts:362-371`
- Modify: `src/pages/admin/LevelsPage.tsx`

**Interfaces:**
- Consumes: `POST /admin/levels/generate` and the `GET /admin/levels` filters (Task 8)
- Produces:
  - `adminApi.levels.list(p?: Params)` — now accepts filter params
  - `adminApi.levels.generate({ type, owner_id })`

- [ ] **Step 1: Extend the API service**

In `src/services/adminApiService.ts`, replace the `levels` block:

```ts
  // Levels
  levels: {
    list: async (p?: Params) =>
      wrap(await laravelGet('/admin/levels', toQueryParams(p))),
    create: async (d: Record<string, unknown>) =>
      wrap(await laravelPost('/admin/levels', d)),
    update: async (id: number, d: Record<string, unknown>) =>
      wrap(await laravelPut(`/admin/levels/${id}`, d)),
    remove: async (id: number) =>
      wrap(await laravelDelete(`/admin/levels/${id}`)),
    generate: async (d: { type: 'assessment' | 'category'; owner_id: number }) =>
      wrap(await laravelPost('/admin/levels/generate', d)),
  },
```

`LevelsPage` calls `adminApi.levels.list()` with no argument, which still type-checks against the optional param.

- [ ] **Step 2: Relabel the form inputs as points**

In `src/pages/admin/LevelsPage.tsx`, replace lines 458-459:

```tsx
        <div className="space-y-2"><Label>الحد الأدنى (نقطة)</Label><Input type="number" min={0} value={form.min_score} onChange={(e) => { setForm({ ...form, min_score: e.target.value }); clearFieldError('min_score'); }} className={cn(fieldErrors.min_score && 'border-destructive')} /><FieldError msg={fieldErrors.min_score} /></div>
        <div className="space-y-2"><Label>الحد الأعلى (نقطة)</Label><Input type="number" min={0} value={form.max_score} onChange={(e) => { setForm({ ...form, max_score: e.target.value }); clearFieldError('max_score'); }} className={cn(fieldErrors.max_score && 'border-destructive')} /><FieldError msg={fieldErrors.max_score} /></div>
```

The `max={100}` attributes are gone — that cap is what stops the real `148–200` band being saved.

- [ ] **Step 3: Drop the percent signs from the three read-only renders**

Line 621 (table cell) becomes:

```tsx
                          <span className="font-mono text-sm" dir="ltr">{item.min_score} – {item.max_score}</span>
```

Line 670 (grid card) becomes:

```tsx
                      <span className="font-mono text-xs font-semibold" dir="ltr">{item.min_score} – {item.max_score}</span>
```

Line 761 (details sheet) becomes:

```tsx
                    <p className="font-mono font-medium" dir="ltr">{viewingLevel.min_score} – {viewingLevel.max_score}</p>
```

Also change the sheet's label on line 760 from `نطاق الدرجة` to `نطاق الدرجة (نقطة)`, and the table header on line 588 the same way.

- [ ] **Step 4: Normalise the level bar**

Replace the `LevelBar` block (lines 510-544) with:

```tsx
  // Bands from different scopes cover different point ranges, so the bar shows
  // one scope at a time: whichever the type filter selects, assessments by
  // default. Widths are normalised against the displayed set's own span —
  // min_score/max_score are raw points, not percentages, so using them as
  // widths directly overflowed (the three assessment bands sum to 161).
  const barType: LevelType = (filterType as LevelType) || 'assessment';
  const LevelBar = () => {
    const byName = new Map<string, Level>();
    for (const l of items) {
      if ((l.type ?? 'assessment') !== barType) continue;
      if (!byName.has(l.name_ar)) byName.set(l.name_ar, l);
    }
    const sorted = [...byName.values()].sort((a, b) => a.min_score - b.min_score);
    if (sorted.length === 0) return null;
    const floor = sorted[0].min_score;
    const ceiling = Math.max(...sorted.map((l) => l.max_score));
    const span = Math.max(1, ceiling - floor + 1);
    return (
      <div className="rounded-xl border p-4 bg-card">
        <p className="text-sm font-medium text-right mb-3 text-muted-foreground">
          شريط مستويات {typeLabel(barType)} ({sorted.map((l) => l.name_ar).join(' – ')})
        </p>
        <div className="relative h-8 w-full rounded-full overflow-hidden bg-muted flex">
          {sorted.map((l) => {
            const share = ((l.max_score - l.min_score + 1) / span) * 100;
            return (
              <div
                key={l.name_ar}
                className="h-full flex items-center justify-center text-xs font-bold text-white overflow-hidden"
                style={{ width: `${share}%`, background: l.color ?? '#94a3b8' }}
                title={`${l.name_ar}: ${l.min_score} – ${l.max_score} نقطة`}
              >
                {share >= 10 ? l.name_ar : ''}
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-xs text-muted-foreground pt-2 mt-1" dir="ltr">
          <span>{floor}</span>
          <span>{ceiling}</span>
        </div>
      </div>
    );
  };
```

This also fixes the `pt-2mt-1` typo in the original class list.

- [ ] **Step 5: Type-check**

Run: `cd "d:/Projects/Devolopment/bis.socitiesskill" && npx tsc -p tsconfig.app.json --noEmit 2>&1 | grep -c "error TS"`
Expected: `52` (the baseline — unchanged)

Run: `npx tsc -p tsconfig.app.json --noEmit 2>&1 | grep -E "LevelsPage|adminApiService"`
Expected: no output

- [ ] **Step 6: Commit**

```bash
git add src/services/adminApiService.ts src/pages/admin/LevelsPage.tsx
git commit -m "fix(admin): show level bands in points and normalise the level bar"
```

---

## Task 10: The shared `LevelBandsSheet`

**Files:**
- Create: `src/components/admin/LevelBandsSheet.tsx`

**Interfaces:**
- Consumes: `adminApi.levels.list(params)` and `adminApi.levels.generate()` (Task 9)
- Produces: `<LevelBandsSheet owner={{ id, name } | null} type="assessment" | "category" onClose={() => void} onGenerated?={() => void} />` and the exported type `LevelBandType`

- [ ] **Step 1: Write the component**

Create `src/components/admin/LevelBandsSheet.tsx`:

```tsx
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import { adminApi } from '@/services/adminApiService';
import { toast } from 'sonner';

export type LevelBandType = 'assessment' | 'category';

interface LevelBand {
  id: number;
  name_ar: string;
  name_en?: string;
  min_score: number;
  max_score: number;
  color?: string | null;
  order: number;
}

interface Props {
  /** The scope to show. `null` keeps the sheet closed. */
  owner: { id: number; name: string } | null;
  type: LevelBandType;
  onClose: () => void;
  /** Fired after bands are generated, so the caller can refresh its counts. */
  onGenerated?: () => void;
}

/** type => the query param naming its owner. */
const OWNER_PARAM: Record<LevelBandType, 'assessment_id' | 'category_id'> = {
  assessment: 'assessment_id',
  category: 'category_id',
};

/** The ranges GenerateDefaultLevels will write, shown before the user commits. */
const PREVIEW: Record<LevelBandType, string> = {
  assessment: 'منخفض 40–93، متوسط 94–147، مرتفع 148–200',
  category: 'منخفض 10–23، متوسط 24–37، مرتفع 38–50',
};

/**
 * Read-only view of one scope's score bands, with a one-click generate for a
 * scope that has none.
 *
 * Editing lives on /admin/levels, which is already full CRUD — duplicating it
 * here would mean two places to keep in step. Shared by AssessmentsPage and
 * CategoriesPage, which need identical behaviour.
 */
export function LevelBandsSheet({ owner, type, onClose, onGenerated }: Props) {
  const [bands, setBands] = useState<LevelBand[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async (ownerId: number) => {
    setLoading(true);
    try {
      const res = await adminApi.levels.list({ type, [OWNER_PARAM[type]]: ownerId });
      const payload = res.data as unknown as LevelBand[] | { data: LevelBand[] };
      const list = Array.isArray(payload) ? payload : payload?.data ?? [];
      setBands([...list].sort((a, b) => a.min_score - b.min_score));
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المستويات');
      setBands([]);
    } finally { setLoading(false); }
  }, [type]);

  useEffect(() => {
    if (owner) load(owner.id);
    else setBands([]);
  }, [owner, load]);

  const generate = async () => {
    if (!owner) return;
    setGenerating(true);
    try {
      await adminApi.levels.generate({ type, owner_id: owner.id });
      toast.success('تم إنشاء المستويات');
      await load(owner.id);
      onGenerated?.();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'فشل إنشاء المستويات');
    } finally { setGenerating(false); }
  };

  return (
    <Sheet open={!!owner} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="left" className="w-full sm:max-w-md overflow-y-auto" style={{ direction: 'rtl' }}>
        <SheetHeader className="text-right">
          <SheetTitle>المستويات — {owner?.name}</SheetTitle>
        </SheetHeader>

        {loading ? (
          <div className="mt-6 space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-14 rounded-lg border bg-muted animate-pulse" />
            ))}
          </div>
        ) : bands.length === 0 ? (
          <div className="mt-10 flex flex-col items-center gap-4 text-center">
            <p className="text-sm text-muted-foreground">لا توجد مستويات لهذا النطاق</p>
            <Button onClick={generate} disabled={generating}>
              {generating ? (
                <><Loader2 className="h-4 w-4 ml-2 animate-spin" /> جارٍ الإنشاء...</>
              ) : (
                <><PlusCircle className="h-4 w-4 ml-2" /> إنشاء المستويات الافتراضية</>
              )}
            </Button>
            <p className="text-xs text-muted-foreground">{PREVIEW[type]}</p>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {bands.map((band) => (
              <div key={band.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <span className="font-mono text-sm text-muted-foreground" dir="ltr">
                  {band.min_score} – {band.max_score}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">{band.name_ar}</span>
                  <span
                    className="h-5 w-5 rounded-full border flex-shrink-0"
                    style={{ background: band.color ?? '#94a3b8' }}
                  />
                </div>
              </div>
            ))}
            <Button asChild variant="ghost" size="sm" className="w-full mt-2">
              <Link to="/admin/levels">
                <ArrowLeft className="h-4 w-4 ml-1" /> تعديل في صفحة المستويات
              </Link>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `cd "d:/Projects/Devolopment/bis.socitiesskill" && npx tsc -p tsconfig.app.json --noEmit 2>&1 | grep -c "error TS"`
Expected: `52`

Run: `npx tsc -p tsconfig.app.json --noEmit 2>&1 | grep "LevelBandsSheet"`
Expected: no output

- [ ] **Step 3: Commit**

```bash
git add src/components/admin/LevelBandsSheet.tsx
git commit -m "feat(admin): add the shared level bands sheet"
```

---

## Task 11: Wire the sheet into both admin pages

**Files:**
- Modify: `src/pages/admin/AssessmentsPage.tsx`
- Modify: `src/pages/admin/CategoriesPage.tsx`

**Interfaces:**
- Consumes: `<LevelBandsSheet>` (Task 10), `levels_count` on both resources (Task 8)
- Produces: the user-facing feature — a **المستويات** menu entry and a count badge on both pages

### AssessmentsPage

- [ ] **Step 1: Add the imports**

Add `Gauge` to the existing `lucide-react` import list (line 7-9), and after the `useEnglishFields` import (line 46):

```tsx
import { LevelBandsSheet } from '@/components/admin/LevelBandsSheet';
```

- [ ] **Step 2: Extend the interface and the column config**

In `interface Assessment`, add after `assigns_count`:

```tsx
  levels_count?: number;
```

Replace the `AssessmentsCol` type (line 68) and add a column entry after `categories`:

```tsx
type AssessmentsCol = 'title' | 'status' | 'duration' | 'pass_score' | 'categories' | 'levels' | 'assignments' | 'created_at' | 'actions';
```

```tsx
  { key: 'levels',      label: 'المستويات',    fixed: false, defaultVisible: true },
```

- [ ] **Step 3: Add the state**

After the options sheet state block (after line 135):

```tsx
  // Level bands sheet
  const [levelsFor, setLevelsFor] = useState<Assessment | null>(null);
```

- [ ] **Step 4: Add the menu entry**

In `ActionMenu`, after the `إدارة الخيارات` item (line 367-369):

```tsx
        <DropdownMenuItem onClick={() => setLevelsFor(item)}>
          <Gauge className="ml-2 h-4 w-4" /> المستويات
        </DropdownMenuItem>
```

- [ ] **Step 5: Add the table column**

After the `categories` `<TableHead>` (line 484):

```tsx
                  <TableHead className={cn('text-right', !isVisible('levels') && 'hidden')}>المستويات</TableHead>
```

After the `categories` `<TableCell>` (lines 510-514):

```tsx
                      <TableCell className={cn('text-right', !isVisible('levels') && 'hidden')}>
                        {/* destructive when 0 — a band-less assessment gives its
                            students no level on their result. */}
                        <Badge variant={item.levels_count ? 'outline' : 'destructive'}>
                          <span dir="ltr">{item.levels_count ?? 0}</span>
                        </Badge>
                      </TableCell>
```

Change both `AdminShimmer cols={8}` (line 492) and `colSpan={8}` (line 495) to `9`.

- [ ] **Step 6: Add the badge to the grid card**

In the grid card's footer row, after the `categories_count` badge (lines 559-561):

```tsx
                      <Badge variant={item.levels_count ? 'outline' : 'destructive'} className="text-xs">
                        <span dir="ltr">{item.levels_count ?? 0} مستوى</span>
                      </Badge>
```

- [ ] **Step 7: Render the sheet**

Immediately before the closing `</div>` of the page (before line 734):

```tsx
        <LevelBandsSheet
          owner={levelsFor ? { id: levelsFor.id, name: levelsFor.title_ar } : null}
          type="assessment"
          onClose={() => setLevelsFor(null)}
          onGenerated={load}
        />
```

### CategoriesPage

- [ ] **Step 8: Add the imports**

Add `Gauge` to the `lucide-react` import (line 2), and after the `useEnglishFields` import (line 30):

```tsx
import { LevelBandsSheet } from '@/components/admin/LevelBandsSheet';
```

- [ ] **Step 9: Extend the interface and add state**

In `interface SkillDomain`, after `career_paths_count`:

```tsx
  levels_count?: number;
```

After the `fieldErrors` state (line 80):

```tsx
  const [levelsFor, setLevelsFor] = useState<SkillDomain | null>(null);
```

- [ ] **Step 10: Add the menu entry**

In `ActionMenu`, after the `تعديل` item (line 167):

```tsx
        <DropdownMenuItem onClick={() => setLevelsFor(item)}><Gauge className="ml-2 h-4 w-4" /> المستويات</DropdownMenuItem>
```

- [ ] **Step 11: Add the table column**

After the `الأسئلة` `<TableHead>` (line 242):

```tsx
                <TableHead className="text-right">المستويات</TableHead>
```

After the `questions_count` `<TableCell>` (line 271):

```tsx
                    <TableCell className="text-right">
                      <Badge variant={item.levels_count ? 'outline' : 'destructive'}>
                        <span dir="ltr">{item.levels_count ?? 0}</span>
                      </Badge>
                    </TableCell>
```

Change `AdminShimmer cols={7}` (line 249) and `colSpan={7}` (line 252) to `8`.

- [ ] **Step 12: Render the sheet**

Immediately before the closing `</div>` of the page content, after the last `</AlertDialog>`:

```tsx
        <LevelBandsSheet
          owner={levelsFor ? { id: levelsFor.id, name: levelsFor.name_ar } : null}
          type="category"
          onClose={() => setLevelsFor(null)}
          onGenerated={load}
        />
```

- [ ] **Step 13: Type-check**

Run: `cd "d:/Projects/Devolopment/bis.socitiesskill" && npx tsc -p tsconfig.app.json --noEmit 2>&1 | grep -c "error TS"`
Expected: `52`

Run: `npx tsc -p tsconfig.app.json --noEmit 2>&1 | grep -E "AssessmentsPage|CategoriesPage|LevelBandsSheet"`
Expected: no output

- [ ] **Step 14: Verify in the running app**

Start the app (`npm run dev` plus the Laravel API) and check, on `http://localhost:8080/admin/assessments`:

1. The **المستويات** column shows `3` for the seeded assessment and a red `0` for the other two.
2. Three-dots → **المستويات** on a `0` row opens the sheet with the empty state and the preview text `منخفض 40–93، متوسط 94–147، مرتفع 148–200`.
3. **«إنشاء المستويات الافتراضية»** writes the three bands, the sheet re-renders with them, and the column badge turns to `3`.
4. Creating a new assessment gives it `3` immediately; duplicating one carries the source's bands across.

Then on `http://localhost:8080/admin/categories`:

5. All four domains show `3`, and the sheet lists `10 – 23` / `24 – 37` / `38 – 50` in red / blue / green.

- [ ] **Step 15: Commit**

```bash
git add src/pages/admin/AssessmentsPage.tsx src/pages/admin/CategoriesPage.tsx
git commit -m "feat(admin): view and generate level bands from assessments and domains"
```

---

## Final Verification

- [ ] **Run every new backend test together**

Run: `cd backend && php artisan test --filter="DefaultLevelBandsTest|LevelResolutionTest|GenerateDefaultLevelsTest|LevelScoringTest"`
Expected: PASS — 22 passed

- [ ] **Confirm the pre-existing scoring test is untouched**

Run: `cd backend && php artisan test --filter=ReverseScoringTest`
Expected: PASS — 2 passed

- [ ] **Confirm the frontend baseline held**

Run: `npx tsc -p tsconfig.app.json --noEmit 2>&1 | grep -c "error TS"`
Expected: `52`

- [ ] **Report honestly**

State the new tests' results specifically. Do **not** claim the full backend suite, `pint`, or `phpstan` are green — they fail on untouched code at the baselines recorded above. If any of those numbers moved, say so and say why.
