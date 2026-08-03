# Level bands for assessments and skill domains

**Date:** 2026-08-04
**Status:** Approved, ready for planning

## Problem

The scoring key in the مهارات المستقبل manual defines three levels over a raw
point total: an assessment scores 40–200 (40 Likert items × 1–5) and each skill
domain scores 10–50 (10 items × 1–5). Each level is a band with a name and a
colour:

| | منخفض / Low | متوسط / Medium | مرتفع / High |
|---|---|---|---|
| assessment | 40 – 93 | 94 – 147 | 148 – 200 |
| domain (category) | 10 – 23 | 24 – 37 | 38 – 50 |
| colour | `#cc1e1e` أحمر | `#00c0f0` أزرق | `#299900` أخضر |

Three things are missing or wrong today:

1. **New assessments have no bands.** `AssessmentLevelsSeeder` hand-seeded them
   for assessment 1 only. Of the 3 assessments in the database, 2 have none, and
   nothing creates them on create or duplicate.
2. **There is no way to see or fix that from the admin pages.**
   `/admin/assessments` and `/admin/categories` don't show whether a row has
   bands, and the only place to add them is `/admin/levels`, one row at a time.
3. **The bands that do exist never resolve correctly.**
   `AssessmentScoringService` matches levels on a 0–100 **percentage** while
   every seeded band is stored in **raw points**. A domain score of 100% matches
   the assessment's 94–147 band and is labelled متوسط. Separately,
   `StoreLevelRequest` and `UpdateLevelRequest` cap `min_score`/`max_score` at
   `100`, so the real 148–200 band cannot be saved through the admin UI at all.

## Decisions

Two forks were settled before design:

- **Raw points end-to-end.** `levels.min_score` / `levels.max_score` mean earned
  points, and scoring resolves levels from earned points. The alternative —
  converting the manual's thirds to percentages (20–46 / 47–73 / 74–100) — is
  scale-free and needs no code change, but the admin screens would stop showing
  the numbers from the manual.
- **Points for every level type, including skill.** One meaning for the two
  columns, one code path in the resolver, one label in the UI.

A read-only survey of the database confirmed this is safe and is a repair rather
than a migration:

```
assessment | rows=3  | min=40 | max=200
category   | rows=12 | min=10 | max=50
skill      | rows=0
```

All 15 existing bands are already raw points; there are no skill bands to break.
The switch makes the code agree with data that has been in place since 2025-09.

## Design

### 1. `DefaultLevelBands` — the shared definition

New `App\Domain\Levels\DefaultLevelBands`, mirroring the existing
`App\Domain\Assessments\DefaultAssessmentOptions`: one class holding the three
bands, their ranges per type, and their colours, exposing insert-ready rows.

```php
public static function rowsFor(string $type, int $ownerId): array
```

`$type` is `assessment` or `category`. **Skill is deliberately excluded** — a
skill's point ceiling depends on how many questions carry that skill, so there
is no defensible fixed range to generate. Skill bands stay manual on
`/admin/levels`.

The colours are the ones already on the seeded *assessment* bands. The 12
existing *category* bands use a different palette (`#c705a3` magenta / `#00bdb0`
teal / `#bbdb48` lime) which does not match the أحمر/أزرق/أخضر the spec calls
for.

### 2. Recolouring the existing category bands

All 4 categories already have bands, so a generate-only feature would never fire
on `/admin/categories` — the page would show the old colours with nothing to
click. A one-off data migration updates those 12 rows to the red/blue/green
palette. Their ranges already match the manual and are left alone.
`AssessmentLevelsSeeder` gets the same edit so a fresh seed and a migrated
database agree.

### 3. `GenerateDefaultLevels` — the action

New `App\Domain\Levels\Actions\GenerateDefaultLevels`:

```php
public function execute(string $type, int $ownerId): Collection
```

Bulk-inserts the three rows for that scope. Refuses when the scope already has
bands — generating into an occupied scope would produce overlapping ranges,
which the level form requests already reject. Bulk insert rather than
`Level::create()` in a loop, for the reason `CreateAssessment` gives for
options: these are system defaults, and three activity-log entries per
assessment is noise.

Exposed as `POST /admin/levels/generate` via a new `GenerateLevelsRequest`
(`type` in `assessment|category`, `owner_id` existing in the matching table) and
a `LevelController@generate` method. The occupied-scope case returns 422 with
`المستويات موجودة بالفعل`.

### 4. Bands on create and duplicate

**Create** — `CreateAssessment::execute` calls `GenerateDefaultLevels` inside
its existing transaction, right after the default options insert. Its docblock
already explains why a new assessment ships with the standard answer scale; the
same reasoning extends to bands.

**Duplicate** — `DuplicateAssessment::execute` copies the source's own
assessment bands, so an admin's edits survive the copy. This matches how that
action already treats options and recommendations, and is why it does not simply
call `CreateAssessment`. When the source has no bands, it generates the defaults
instead, so a duplicate is never left without them.

One trap: `Assessment::levels()` is an unfiltered `hasMany`, and the seeder
writes `assessment_id = 1` onto **category** rows as well. Copying through that
relation would clone 12 category bands onto the new assessment and trip the
overlap guard. The relation is filtered to `type = 'assessment'`, matching what
`Assessment::recommendations()` and `Assessment::options()` on the same model
already do for the same reason. Category bands are keyed by `category_id` and
are global — `Level::forCategory()` ignores `assessment_id` — so they must not
be copied.

### 5. Scoring resolves on points

In `AssessmentScoringService::score`, the three lookups take earned points
instead of the percentage:

- per-domain: `Level::forCategory($category->id, $earnedPoints)`
- per-skill: `Level::forSkill((int) $skillId, $earnedPoints)`
- overall: the sum of earned points across the domains that actually scored,
  passed to `Level::forAssessment()`

`total_score_percentage` and `passed` keep their current percentage maths.
`assessments.pass_score` is a percentage field, the student history page renders
`total_score_percentage` directly, and the results page charts read
`score_percentage` — none of that changes.

`Level::resolve()` gains a scope-strict rule. Today it ranks every band covering
the score and falls back across scopes, which was tolerable when all bands
shared a 0–100 axis. With points, the axes differ per scope and the fallback
leaks in two directions: an assessment score of 0 (every question skipped) would
match a category's 10–23 band, and a skill — which has no bands at all — would
match whichever assessment or category band happens to cover its raw points. The
new rule never crosses `type`:

1. If the owner has bands of its own, resolve **within them only** — the
   covering band, or the lowest when the score is below all of them, or the
   highest when above.
2. Otherwise, fall back to bands of the **same type** with no owner, under the
   same covering-or-clamp rule.
3. Otherwise `null`. A skill with no bands yields no level, which is what
   `attempt_skill_scores.level_id` being nullable already expects.

This drops the resolver's current last tier — "anything else covering the score",
which the docblock justifies as keeping pre-scoping results intact for legacy
rows that were all `assessment_id = 1`. The database survey shows every row now
carries a proper `type` and owner, so that tier no longer protects anything and
under points it is the mechanism by which both leaks above happen.

`Level::forScore()` is removed. It has no callers, and scope-blind matching on
points is now actively wrong rather than merely imprecise.

The `max:100` caps on `min_score` and `max_score` become `max:5000` in both
`StoreLevelRequest` and `UpdateLevelRequest` — 1000 questions at 5 points each,
comfortably inside the columns' `unsignedSmallInteger` range.

### 6. `/admin/levels` reads points

`LevelsPage.tsx` is the only place in the frontend that renders level bounds.
Form labels become `الحد الأدنى (نقطة)` / `الحد الأعلى (نقطة)`, the `max={100}`
attributes come off the inputs, and the `%` suffix is dropped from the table
cell, the grid card and the details sheet.

`LevelBar` needs real work: it sets each band's width to `max - min + 1`
expressed as a **percent**, which assumes a 0–100 axis. Against the real data
that is 54 + 54 + 53 = 161%, so the bar already overflows today. It is
normalised against the displayed set's own min…max instead, and its end labels
show those bounds rather than a hardcoded `0%` / `100%`.

### 7. Viewing and generating from the two pages

A new `src/components/admin/LevelBandsSheet.tsx`, used by both pages — they need
identical behaviour, so this is one component rather than two copies.

```
المستويات — المهارات الذهنية

  ███  منخفض    10 – 23
  ███  متوسط    24 – 37
  ███  مرتفع    38 – 50

  تعديل في صفحة المستويات →
```

Props: `open`, `onClose`, `type`, `ownerId`, `ownerName`, `onGenerated`. It
loads the scope's bands, sorts by `min_score`, and renders each as a colour
swatch, Arabic name and range. With no bands it shows a single **«إنشاء
المستويات الافتراضية»** button that posts to the generate endpoint, toasts, and
reloads. Editing stays on `/admin/levels`, which is already full CRUD; the sheet
is view-and-generate only.

It is opened from a **المستويات** entry in the three-dots menu on both
`AssessmentsPage` and `CategoriesPage`. Both tables also gain a `levels_count`
badge column, so a row missing its bands is visible without opening every menu
in turn — the same pattern as the existing `categories_count` badge.

Supporting changes:

- `LevelController@index` gains `assessment_id` / `category_id` / `skill_id`
  query filters. It currently returns every level with no way to scope the
  request, which the sheet needs.
- `AssessmentController@index`, `@store`, `@duplicate`, `@show` and `@update`
  add a `levels` count constrained to `type = 'assessment'`;
  `AssessmentResource` exposes `levels_count`.
- `CategoryController@index` adds a `levels` count; `CategoryResource` exposes
  `levels_count`. `Category` has no `levels()` relation today, so one is added.
- `adminApi.levels` gains `generate(payload)` and accepts filter params on
  `list()`.

All form work follows the project's error-handling standard in `CLAUDE.md`:
`sonner` toasts, `handleFormError`, `FieldError`, errors cleared on dialog open.

## Testing

`AssessmentScoringService` is the risky change, so it is tested directly:

- a domain at full marks resolves to مرتفع, not متوسط (the current bug)
- an assessment at 132 points resolves to متوسط
- a score outside every band clamps within its own scope instead of borrowing
  another scope's band
- `total_score_percentage` and `passed` are unchanged by the switch

Plus: `CreateAssessment` leaves three bands behind; `DuplicateAssessment` copies
edited bands rather than regenerating defaults, and generates when the source has
none; the generate endpoint 422s on an occupied scope; a 148–200 band saves
through `StoreLevelRequest`.

**Verification is reported against this repo's real baseline, not a claimed
green.** The backend suite fails 212 / passes 101 on untouched `master`, and
`pint` and `phpstan` fail on code this work does not touch — so the new test
files are run in isolation and those results reported specifically. On the
frontend, `npx tsc --noEmit` checks zero files (the root tsconfig is
`files: []` plus references); the real command is `tsc -p tsconfig.app.json`,
which has a drifting pre-existing error count, so the count is measured before
and after and the two compared rather than quoted as an absolute.

## Scope

**In:** the band definition, the generate action and endpoint, bands on create
and duplicate, the category recolour migration, the points switch in scoring and
validation, the scope-strict resolver, the `/admin/levels` unit change, the
shared sheet and the two menu entries with their count badges.

**Out:** generated bands for skills (no defensible fixed range); editing bands
from the sheet (`/admin/levels` already does this); recommendations attached to
levels; any change to how `pass_score`, `total_score_percentage` or the results
charts work.

## Known limitation

The generated ranges are fixed at 40–200 and 10–50 because create and duplicate
run before any questions exist, so there is nothing to derive a ceiling from.
An assessment that ends up with fewer than 40 questions cannot reach 148 points
and so can never score مرتفع until an admin adjusts its bands on
`/admin/levels`. This is inherent to seeding defaults at creation time and is
accepted; the bands are fully editable afterwards.
