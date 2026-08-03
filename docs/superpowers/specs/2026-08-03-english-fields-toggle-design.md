# English Fields Toggle — Design

**Date:** 2026-08-03
**Status:** Approved, ready for planning

## Problem

The platform is Arabic-first, but every content form in the admin panel ships a
paired English input beside its Arabic one. Most deployments never fill them in,
so admins pay a permanent cost — half of every form is dead space, and seven
fields are still *required*, blocking a save for copy that will never exist.

Two things are needed:

1. A single platform-wide switch that hides the English inputs.
2. English content fields must be genuinely optional everywhere, so nothing can
   block a save when the switch is off.

## Decisions

| Question | Decision |
|---|---|
| Where the flag is stored | `english_fields_enabled` column on the `site_settings` singleton — one setting for the whole platform, not a per-browser preference |
| What hiding covers | Form inputs, table columns (and their column-visibility entries), and read-only view-dialog rows |
| Excel/CSV exports | **Out of scope** — export column sets stay unchanged, so downstream consumers keep the file shape they expect |
| Arabic label suffix | `(عربي)` is dropped **only when English is off**. English on → `العنوان (عربي)` beside `العنوان (إنجليزي)`; English off → `العنوان`, full width |
| Public landing page | Untouched. Its AR/EN switcher and `LangContext` keep working; English text already falls back to Arabic where `*_en` is empty |
| Default value | `true`, so deploying the migration changes nothing until an admin flips the switch |

## Architecture

### Backend — the flag

- **Migration** `add_english_fields_enabled_to_site_settings_table`:
  `boolean('english_fields_enabled')->default(true)`.
- `App\Models\SiteSetting` — add to `$fillable` and to `$casts` as `'boolean'`.
- `UpdateSiteSettingsRequest` — `'english_fields_enabled' => 'sometimes|boolean'`.
- `SiteSettingResource` — expose the field.
- `SiteConfigService::publicConfig()` — add the flag to the payload.

Reading it through `GET /public/site-config` is what makes the flag reachable by
**every** role. The admin `GET /admin/site-settings` endpoint is admin-only, but
manager pages carry English inputs too, and the public endpoint needs no auth.
`UpdateSiteSettings` already calls `SiteConfigService::flush()`, so toggling the
switch invalidates the 5-minute cache immediately — no other admin sees a stale
value.

### Frontend — distributing the flag

New `src/contexts/UiConfigContext.tsx`, mounted inside `<AuthProvider>` in
`src/App.tsx`. It fetches `/public/site-config` once on mount and exposes
`{ englishEnabled, setEnglishEnabled }`.

Initial state is seeded from `localStorage` and written through on every
successful load. Without that seed, every form renders its English inputs for one
frame before the fetch resolves and then reflows to single-column — a visible
flash on each page load. When nothing is cached, the seed is `true`, matching the
column default.

`setEnglishEnabled` exists so the settings tab can update the whole panel in place
after a save, without a page reload.

### Frontend — the consumption API

One hook, so 21 files change mechanically instead of each inventing its own
conditional:

```ts
// src/hooks/useEnglishFields.ts
const { enabled, arLabel, pairGrid } = useEnglishFields();
```

- `enabled: boolean` — render guard for English inputs, columns and view rows.
- `arLabel(base: string)` — `'العنوان (عربي)'` when enabled, `'العنوان'` when not.
- `pairGrid: string` — `'grid grid-cols-2 gap-4'` when enabled,
  `'grid grid-cols-1 gap-4'` when not. Dropping to one column is what gives the
  Arabic input its full width.

Applied to a field pair:

```tsx
<div className={pairGrid}>
  <div className="space-y-1">
    <Label>{arLabel('العنوان')}</Label>
    <Input … />
  </div>
  {enabled && (
    <div className="space-y-1">
      <Label>العنوان (إنجليزي)</Label>
      <Input … />
    </div>
  )}
</div>
```

**Tables.** Filter the `ColumnConfig[]` before passing it to
`useColumnVisibility`, *and* guard the cells with `enabled && isVisible('name_en')`.
The filter alone is insufficient: `useColumnVisibility` restores its visible set
from `sessionStorage`, so a session that predates the toggle would keep reporting
an English column as visible.

**View dialogs.** Filter the `[label, value]` rows array before rendering.

**Payload normalisation.** Forms that currently send a bare `''` for an English
field should send `null`, so an Arabic-only record stores `NULL` rather than an
empty string. Several pages already do this (`title_en: form.title_en || null`);
the rest should match.

### Backend — making English optional

Migration `make_remaining_english_fields_nullable`, following the pattern already
established by `2026_07_30_000001_make_english_content_fields_nullable`
(which covered assessments, skills and recommendations):

| Table | Column |
|---|---|
| `areas` | `name_en` |
| `departments` | `name_en` |
| `schools` | `name_en` |
| `districts` | `name_en` |
| `levels` | `name_en` |
| `categories` | `name_en` |
| `questions` | `text_en` |
| `journeys` | `title_en` |
| `journey_phases` | `title_en` |
| `journey_stations` | `title_en` |
| `activities` | `title_en` |

`down()` backfills `''` before restoring `NOT NULL`, or rows saved Arabic-only
would block the rollback.

Validation changes, shipped in the same commit as the migration — relaxed rules
without the column change would turn a clean 422 into a
"column cannot be null" 500. Two different styles are in play:

**FormRequest classes** — `required` → `nullable` in `StoreAreaRequest`,
`StoreCategoryRequest`, `StoreDepartmentRequest`, `StoreDistrictRequest`,
`StoreLevelRequest`, `StoreQuestionRequest`, `StoreSchoolRequest`; and
`sometimes` → `sometimes|nullable` in the seven matching `Update*Request`
classes.

**Controllers validating inline** — the journey stack does not use FormRequests.
`JourneyController`, `JourneyPhaseController`, `JourneyStationController`,
`JourneyStepController` and `JourneyPhaseActivityController` each carry
`'title_en' => 'required|…'` on store and `'sometimes|required|…'` on update,
inline in the method body. Both become `nullable`. `ActivityController` already
uses `sometimes|string`, which still breaks against a `NOT NULL` column when the
key is omitted on create — it becomes `sometimes|nullable|string`.

The four affected journey forms also label the field
`العنوان بالإنجليزية *` — the required asterisk goes with the rule.

Plus a sweep for code that dereferences these columns assuming non-null (slug
generation, resources, exports, PDF filenames). The existing slug migration
already guards with `$area->name_en ?: $area->name_ar`; anything that does not
needs the same treatment.

`instructions_en` on the step forms lives inside `activities.config_json`, not a
column of its own, so it needs no schema change.

### Admin UI

A new **`عام`** tab, placed first in `SiteSettingsPage` and made the default tab,
holding one switch — *«إظهار الحقول الإنجليزية»* — with a line of helper text
explaining that turning it off hides English inputs across the platform. It saves
through the existing `adminApi.siteSettings.update` and then calls
`setEnglishEnabled` so the panel re-renders immediately.

`?tab=stats` and the `/admin/faqs → ?tab=faqs` redirect keep working unchanged.

## Scope

**Admin pages (15)** — `AreasPage`, `AssessmentCategoriesPage`, `AssessmentsPage`,
`CategoriesPage`, `CategoryQuestionsPage`, `DepartmentsPage`, `DistrictsPage`,
`JourneyEditorPage`, `JourneysPage`, `LevelsPage`, `RecommendationsPage`,
`SchoolsPage`, `SkillsPage`, `StepListPage`, `WorkshopsPage`.

**Manager pages (2)** — `DepartmentsPage`, `SchoolsPage`.

**Site-settings tabs (4)** — `ContactTab`, `StatsTab`, `PartnersTab`, `FaqsTab`.

**New files** — `src/contexts/UiConfigContext.tsx`,
`src/hooks/useEnglishFields.ts`,
`src/components/admin/site-settings/GeneralTab.tsx`, two backend migrations.

**Not in scope** — pages that only *read* `*_en` for display without offering an
input (`ActivitiesPage`, `CareerPathsPage`, `JourneyMapPage`,
`PassportDesignPage`, `SkillPlansPage`, `UsersPage`,
`RelatedValueSkillsPanel`, `ActivityVisualLayoutEditor`); the public landing page
and `LangContext`; Excel/CSV export column definitions.

## Testing

**Backend.** Feature tests covering: the flag round-trips through
`PUT /admin/site-settings`; it appears in `GET /public/site-config`; and every
relaxed endpoint — the seven `Store*Request` ones plus the five journey
controllers — accepts a payload with the English key absent and persists `NULL`.

`phpunit.xml` pins `DB_DATABASE=baseproject_test`, so `php artisan test` and its
`RefreshDatabase` traits are safe: they never touch the dev database named in
`.env`. That safety comes from the phpunit config only — invoking artisan
directly with `--env=testing` would fall back to `.env`, because there is no
`.env.testing`.

The suite fails roughly 212 tests on untouched `master`, so the acceptance bar is
that the **new** tests pass and no previously-passing test regresses — not a green
suite. Results are to be reported that way, explicitly.

**Frontend.** `npx tsc --noEmit` checks zero files in this repo (the root
`tsconfig.json` is `files: []` plus project references). The real gate is
`tsc -p tsconfig.app.json`, which has pre-existing errors. Capture the baseline
error count before making changes and confirm the count does not increase.

**Manual.** With the toggle off, open «إضافة اختبار» on the Assessments page: one
full-width field labelled `العنوان`, no English field, no English column in the
list behind it, and the record saves. Toggle back on: the pair returns and the
label reads `العنوان (عربي)`. Repeat on one manager page to confirm the flag
reaches a non-admin role.
