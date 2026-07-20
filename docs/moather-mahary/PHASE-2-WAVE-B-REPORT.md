# Phase 2 - Wave B (T12): reflection activity types

**Scope:** migrate `reflection`, `reflection_ambassador`, and `reflection_space`
onto the unified `ActivityRenderer` contract. T13 was not started.

## 1. Live Git State

| | |
|---|---|
| Branch created | `feature/journey-registry-wave-b-reflections` |
| Commit | `13a378f1ec060ccda87692c74a021e0db04683b3` |
| Captured | `2026-07-20 19:02:57 +03:00` |
| Working tree | Dirty. Carries T00-T09, T11, and this T12 work. No reset, clean, stash, commit, push, migration, or destructive database command was run. |

## 2. Types Migrated

| Type | Component path | Contract |
|---|---|---|
| `reflection` | registry adapter -> `ReflectionStep` or `ReflectionSpaceStep` when `config.subtype === 'space'` | `{ text: string, _type?: string }` |
| `reflection_ambassador` | `ReflectionStep` | `{ text: string, _type?: string }` |
| `reflection_space` | `ReflectionSpaceStep` | `{ text: string, _type?: string }` |

Stored `content_json` remains the existing backend shape:

```json
{ "text": "...", "_type": "reflection" }
```

with `_type` matching the activity type. Empty registry values are `{ "text": "" }`;
the server still adds `_type` when a draft or submit is persisted.

## 3. Old vs New Component Contract

Old components received `step`, `submission`, `readOnly`, and `onRefresh`, then
called `studentApi.steps.save/submit` directly.

New components receive:

```ts
ActivityComponentProps<ReflectionValue>
```

and persist only through:

```ts
onSave(value, { mode: 'draft' })
onSave(value, { mode: 'submit' })
```

`ActivityRenderer` owns the endpoint calls, lock gate, submitted banner,
celebration, and approved grade card.

## 4. Behavior Preserved

- `reflection` and `reflection_ambassador` still use the textarea reflection UI.
- `reflection_space` still uses `MarkdownField` for editing and `MarkdownContent`
  for read-only Markdown rendering.
- `reflection` rows with `config_json.subtype === 'space'` still render the
  reflection-space Markdown UI.
- Existing submitted and approved submissions are read-only through
  `ActivityRenderer`.
- Existing teacher notes still render through `StepViewPage`'s shared note block.
- No schema migration or stored-content transformation was added.

## 5. ActivityConfig

`ActivityConfig::normalize()` now has explicit branches:

- `reflection`: `subtype`, `prompt_ar`, `prompt_en`
- `reflection_ambassador`: `subtype`, `prompt_ar`, `prompt_en`
- `reflection_space`: `subtype`, `prompt_ar`, `prompt_en`

For reflection-space activities, `StepController@show` also merges
`pre_category_scores` and `pre_skill_scores` into `activity.config` while keeping
the old top-level response keys for legacy compatibility.

## 6. Validation

`StepContentRequest::rules()` now covers the three Wave B types.

Draft save:

```php
'text' => 'nullable|string|max:50000'
```

Final submit:

```php
'text' => 'required|string|min:10'
```

The controller no longer owns the reflection validation arms; it only normalizes
the already-validated payload and preserves the existing `_type` marker.

## 7. Autosave

Both editable reflection components use the hardened T09 hook.

- Initial loaded value is not saved.
- Edits autosave as drafts with the default debounce.
- Inline states show idle, dirty, saving, saved, and error.
- Failed autosave exposes retry.
- Final submit validates the latest form, cancels pending autosave, submits the
  latest object, and immediately locks the local form while refresh catches up.
- `ReflectionStep` gaining draft autosave is deliberate; backend save accepts the
  same `{ text }` payload and keeps `_type`.
- `ReflectionSpaceStep` keeps its manual "save draft" button as a useful fallback,
  but it now calls `autosave.saveNow()` instead of a second persistence path.

## 8. Legacy Cases Removed

Removed from `StepViewPage`:

- `reflection_space`
- `reflection`
- `reflection_ambassador`

All other legacy cases remain untouched.

## 9. Browser Verification

Headless Chrome against the running Vite app at `http://localhost:8080`, with
only API responses intercepted. No database rows were created or modified.

Verified:

| Scenario | Result |
|---|---|
| 1366x768 new `reflection` | editable form, prompt, submit button, autosave idle text |
| Dirty -> autosaved | draft POST payload `{ text }`, saved state |
| Autosave error + retry | error state and retry, retry re-saves latest text |
| Submit | submit POST payload `{ text }`, renderer submitted banner |
| 390x844 approved `reflection_ambassador` | approved grade card, no submit UI |
| 390x844 `reflection_space` | pre-assessment context, Markdown write/preview UI |
| Markdown autosave | Markdown text preserved exactly in draft payload |
| Lock gate | `ActivityRenderer` lock message, no form controls |
| Validation failure | too-short text did not submit |

Screenshot captured during the run:
`C:\Users\ahmed\AppData\Local\Temp\wave-b-reflection-1784563270340.png`.

## 10. Tests And Gates

Frontend:

| Gate | Result |
|---|---|
| `npm run test` | 5 files, 112 tests passed |
| `npm run build` | passed |
| `npm run lint` | 62 existing problems (27 errors, 35 warnings), no new Wave B lint issues |
| `npx tsc -p tsconfig.app.json --noEmit` | 31 existing errors, none in Wave B files |

Backend, sequential:

| Gate | Result |
|---|---|
| `php artisan test tests/Feature/Student/ReflectionActivityContractTest.php` | 9 passed, 60 assertions |
| `php artisan test --filter=Reflection` | 9 passed, 60 assertions |
| `php artisan test tests/Feature/Student/KnowledgeMapStepTest.php` | 11 passed, 34 assertions |
| `php artisan test --filter=MoatherMaharyTest` | 1 failed / 15 passed, matching known supporting-resource baseline |

## 11. Pre-existing Issues

- `MoatherMaharyTest` still fails only on `student only sees published supporting resources`.
- TypeScript still has the known 31 diagnostics outside this work.
- Lint still has the known 62 problems.
- Vitest still logs the known `sessionStorage is not defined` message from
  `authService` under Node.
- React-test-renderer logs Radix context warnings for `ReflectionSpaceStep`; tests
  pass and the browser verification covers the real mounted UI.

## 12. Exact Files Changed For T12

- `src/components/journey/activityRegistry.ts`
- `src/components/journey/activityRegistry.test.tsx`
- `src/components/journey/steps/ReflectionStep.tsx`
- `src/components/journey/steps/ReflectionSpaceStep.tsx`
- `src/components/journey/steps/ReflectionAutosaveStatus.tsx`
- `src/components/journey/steps/reflectionTypes.ts`
- `src/components/journey/steps/ReflectionActivity.test.tsx`
- `src/pages/student/StepViewPage.tsx`
- `backend/app/Domain/Journey/ActivityConfig.php`
- `backend/app/Http/Requests/Journey/StepContentRequest.php`
- `backend/app/Http/Controllers/Api/Student/StepController.php`
- `backend/tests/Feature/Student/ReflectionActivityContractTest.php`
- `backend/tests/Feature/Student/WaveAActivityContractTest.php`
- `docs/moather-mahary/PHASE-2-WAVE-B-REPORT.md`
- `docs/moather-mahary/INTERACTIVE-JOURNEY-IMPLEMENTATION-PLAN.md`
- `docs/moather-mahary/AGENT-HANDOFF.md`

## 13. Next Task

T13 - ActivityRenderer Wave C: migrate `guided_reading` and fix the
`ActivityConfig` prompts drop.
