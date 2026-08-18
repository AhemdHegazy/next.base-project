# Agent Handoff

## Repository

- Frontend/repository root: `D:\Projects\Devolopment\bis.socitiesskill`
- Backend path: `D:\Projects\Devolopment\bis.socitiesskill\backend`
- Student journey page: `http://localhost:8080/journey`
- Live branch: `feature/activity-visual-layout-admin`
- Live/base commit: `830f92a7bae194dc79e96c2af2bccd375fb76c1e`
- Captured: `2026-07-20`
- Working tree state: dirty. The modified/untracked files include the Activity Visual Canvas backend foundation and docs. No reset, clean, stash, destructive database command, commit, push, `migrate:fresh`, `migrate:refresh`, `db:wipe`, or raw `DROP` was performed.

## Completed Tasks

- T00 - baseline and repository safety verified against the live repo, not cached context.
- T01 - legacy compass read-time adapter exists under `backend/app/Domain/Journey/Compass/LegacyCompassAdapter.php`; it is applied at student step/submission reads, teacher submission reads, and progress tree reads. No `content_json` migration was added.
- T02 - `StepLockResolver` is the documented single lock source. It resets progression per phase, unlocks from the immediate predecessor approval, and station lock follows the first step.
- T03 - map anchors and ship stops are extracted to `src/components/journey/map/mapAnchors.ts`.
- T04 - docs report browser verification at 1440, 1366, 768, and 390 widths. Source contains the tuned anchors.
- T05 - emoji ship was replaced with `public/journey/map/journey-ship.svg`.
- T06 - map station states are implemented: `unavailable`, `completed`, `awaiting`, `current`, `locked`.
- T07 - accessible station buttons, previews, "you are here", legend, keyboard behavior, and reduced-motion handling are implemented in the map components.
- T08 - zoom/pan/reset/focus-current remains explicitly deferred as P3.
- T09 - `useAutosaveDraft` is hardened; see `docs/moather-mahary/T09-AUTOSAVE-HARDENING-REPORT.md`.
- T11 - Wave A registry migration is implemented for `attendance`, `passport`, `badge`, `progress_report`, `nominations_view`, and `final_report`.
- T12 - Wave B registry migration is implemented for `reflection`, `reflection_ambassador`, and `reflection_space`; see `docs/moather-mahary/PHASE-2-WAVE-B-REPORT.md`.
- Activity Visual Canvas audit and plan - complete; see `docs/moather-mahary/ACTIVITY-VISUAL-CANVAS-PLAN.md`.
- Activity Visual Canvas backend foundation - complete; see `docs/moather-mahary/ACTIVITY-VISUAL-CANVAS-BACKEND-REPORT.md`.
- Activity Visual Canvas React admin editor - complete; see `docs/moather-mahary/ACTIVITY-VISUAL-CANVAS-ADMIN-REPORT.md`.
- Activity Visual Canvas attendance student runtime - complete for `attendance` visual layouts. The student page now renders the uploaded background, CSS grayscale before approval, color after approval, and positioned `attendance_status`/`static_label` elements.

## Current Architecture

- `ActivityRenderer` resolves the normalised `activity` payload through `activityRegistry`, owns save/submit calls, lock gate, celebration, submitted banner, and approved grade card.
- `activityRegistry` currently registers `knowledge_map`, the six Wave A display-only activity types, and the three Wave B reflection activity types. `isMigratedActivityType()` reads the registry; the old hand-kept migrated set is gone.
- `StepViewPage` still has the legacy switch for non-migrated types: guided reading, skill plan, community forum, compass, and assessments. It routes registered types to `ActivityRenderer` only when `payload.activity` exists.
- Reflection payloads remain `{ text, _type }` when persisted. Registry empty values are `{ text: '' }`; `StepController` still adds `_type`.
- `ReflectionStep` now has autosave as an intentional UX improvement. `ReflectionSpaceStep` keeps the manual draft button, but it calls `autosave.saveNow()` rather than a separate API path.
- `useAutosaveDraft` now returns a structured result with `status`, dirty/saving/pending flags, consecutive failure count, `lastSavedAt`, `error`, `saveNow()`, `retry()`, and `cancel()`. It suppresses initial and duplicate saved values, serializes one active save at a time, queues the latest edit, ignores stale request results, warns on unload only while dirty, and avoids state updates after unmount.
- Laravel student save/submit endpoints remain `POST /api/v1/student/journey/steps/{step}/save` and `POST /api/v1/student/journey/steps/{step}/submit`.
- `activity_visual_layouts` now provides one optional visual layout per `Activity` record. The supported layout schema version is `1`.
- `ActivityResource` now returns optional `visual_layout`; activities without a layout return `visual_layout: null`.
- Admin-only backend endpoints exist for activity visual layout read/update/reset and background upload/delete under `/api/v1/admin/activities/{activity}/visual-layout`.
- Admin upload/edit entry point is the existing activity edit sheet on `/admin/journeys/{journeyId}/stations/{stationId}/steps` and `/admin/journeys/{journeyId}/phases/{phaseId}/activities`, tab `التصميم التفاعلي`, section `صورة الخلفية`.
- Student attendance visual runtime lives in `src/components/journey/ActivityVisualCanvas.tsx` and is selected by `ActivityRenderer` only when `activity.type === 'attendance'` and `activity.visual_layout.background_image_url` exists. Other activity types still use the existing components until their adapters are implemented.
- Visual layout storage is presentation-only. Do not store student answers in `elements_json`, `settings_json`, or images.
- SkillPlan remains externally persisted through dedicated CRUD endpoints under `/student/journey/steps/{step}/plan/sections` and `/plan/works`. Do not convert it blindly to plain `content_json`.
- `StepLockResolver` is the lock authority; do not add parallel locking/progress/scoring systems.
- Map configuration is frontend-owned in `src/components/journey/map/mapAnchors.ts`; T24 database/admin-editable anchors are deferred.

## Approved Decisions

1. Main map uses a raster artwork background with React interaction layers. Do not trace the full map into SVG paths.
2. Map coordinates remain frontend configuration. T24 database-driven/admin-editable anchors are deferred.
3. T08 zoom and pan remain deferred unless real student feedback justifies them.
4. Knowledge map keeps the structured worksheet input. React Flow is not recommended for its editing interface.
5. Compass retains the shipped single-domain selection: one chosen category, one path, and one role.
6. Legacy compass `chosen_category_id` must not be presented as a measured top-performing category unless historical assessment evidence proves it.
7. Do not use static slide images as editable form controls.
8. Do not change existing `content_json` keys without an approved compatibility strategy.
9. Do not add parallel journey, progress, scoring, or locking systems.
10. Backend scores remain authoritative.
11. SkillPlan is externally persisted through dedicated CRUD endpoints. Do not convert it blindly to plain `content_json`.

## Current Baselines

- TypeScript: `npx tsc -p tsconfig.app.json --noEmit` exits 1 with the same 31 pre-existing errors. No autosave, KnowledgeMap, or new test errors remain.
- Lint: `npm run lint` is runnable again and reports 62 problems (27 errors / 35 warnings), matching the previous known count. The earlier missing Vite timestamp module did not reproduce on the final run.
- Build: `npm run build` passes.
- Frontend tests: `npm run test` passes, 8 files / 147 tests.
- Activity visual admin targeted tests: `npm run test -- src/lib/activity-visual-layout.test.ts src/services/adminApiService.activityVisualLayout.test.ts` passes, 2 files / 31 tests.
- Activity visual runtime targeted tests: `npm run test -- src/components/journey/ActivityVisualCanvas.test.tsx src/lib/activity-visual-layout.test.ts` passes, 2 files / 30 tests.
- Targeted backend tests, sequential:
  - `php artisan test tests/Feature/Student/WaveAActivityContractTest.php`: 11 passed.
  - `php artisan test tests/Feature/Student/LegacyCompassAdapterTest.php tests/Feature/Student/StepLockParityTest.php tests/Feature/Student/KnowledgeMapStepTest.php`: 40 passed.
  - `php artisan test --filter=Reflection`: 9 passed.
  - `php artisan test tests/Feature/Student/ReflectionActivityContractTest.php`: 9 passed.
  - `php artisan test tests/Feature/Admin/ActivityVisualLayoutBackendTest.php`: 24 passed, 101 assertions.
  - `php artisan test --filter=Reflection`: 10 passed, 64 assertions on this branch because the filter also matches one new visual-layout test named with "reflection".
  - `php artisan test tests/Feature/Student/KnowledgeMapStepTest.php`: 11 passed, 34 assertions.
  - `php artisan test --filter=WaveAActivityContractTest`: 11 passed, 131 assertions.
  - `php artisan test --filter=LegacyCompass`: 15 passed, 46 assertions.
  - `php artisan test --filter=StepLock`: 14 passed, 50 assertions.
  - `php artisan migrate --pretend`: inspected the additive `activity_visual_layouts` SQL only; migration was not applied.
  - `php artisan test --filter=MoatherMaharyTest`: 1 failed / 15 passed; failure is the known `student only sees published supporting resources`.
- Backend test warning: do not run backend Pest suites in parallel. They share `baseproject_test`; parallel `RefreshDatabase` cycles race and produce table missing/table exists errors that are not product regressions.
- Known pre-existing backend failures include stale `/api/...` tests that should call `/api/v1/...`, the Moather supporting-resource failure above, old full-suite failures documented in P0, and Pint/PHPStan configuration problems.

## Current Task

Activity Visual Canvas backend foundation, React admin editor, and attendance student runtime are complete.

The exact recommended next task is to continue student runtime adapters for reflection/reflection_space, guided_reading, and assessment actions while preserving existing save/submit, attendance, and assessment flows.

Do not begin T13 Guided Reading until the visual-canvas runtime priority is confirmed or completed.

## Open Issues

- `ProgressReportStep` null-payload toast issue is pre-existing and out of scope.
- Five Wave A types were browser-tested with response interception because the development database lacked their activity rows.
- No DOM testing stack is currently installed.
- Discovery map label still overlaps artwork at 390px.
- Two stations can both appear actionable after out-of-order approval; only one gets the "you are here" marker.
- Legacy compass product wording still needs care, especially not implying a measured top-performing category when only legacy chosen-category data exists.
- `AUTOMATION_LOG.md` contains older stale baseline numbers; prefer the later P0/Phase reports and live verification.
- P0 documentation corrects an earlier audit claim: progression did reset per phase; the real old bug was sticky station locking.
- Browser unload persistence remains best-effort only; the hook warns while dirty and starts a normal async save, but browser shutdown does not guarantee completion.
- An already-started draft HTTP request cannot be physically aborted by the hook; T09 cancels timers/queues and ignores stale client results, while the backend remains the final guard after submit.
- SVG upload is deliberately deferred for activity visual backgrounds because no approved sanitizer exists in this feature path.
- Direct database deletion of an activity will cascade-delete its visual layout row, but storage cleanup only runs through Eloquent/controller deletion paths.
- `docs/moather-mahary/ACTIVITY-VISUAL-CANVAS-PLAN.md` was originally drafted with activity-table columns; it now records the implemented dedicated table.
- Full authenticated browser verification of upload/drag/resize/save/reload and student attendance image display still needs a working admin/student session and backend data. Unauthenticated admin access was verified to redirect to `/admin/login` at 1366 x 768 and 390 x 844.

## Continuation Protocol

1. From the repository root, re-run live Git verification before trusting any summary:
   - `git rev-parse --show-toplevel`
   - `git rev-parse --abbrev-ref HEAD`
   - `git rev-parse HEAD`
   - `git status --short`
   - `git log -5 --oneline --decorate`
2. Read this handoff first, then inspect the last commit and the current diff. Do not reset, clean, stash, discard, or switch branches until the dirty tree is understood.
3. Re-run the safe frontend baselines: `npx tsc -p tsconfig.app.json --noEmit`, `npm run build`, `npm run test`, and `npm run lint` if the lint config can load.
4. Run backend tests sequentially only. Do not run Pest suites in parallel against `baseproject_test`.
5. Implement one task only. Next task should be chosen from the Current Task section above.
6. Do not use destructive database commands: no `migrate:fresh`, `migrate:refresh`, `db:wipe`, raw `DROP`, destructive seed/reset commands, or `--env=testing` unless a safe isolated database is proven first.
7. Preserve existing `content_json` shapes, routes, lock semantics, server-authoritative scores, frontend map config, and external SkillPlan persistence.
8. Before stopping, update this file with the live branch, commit, dirty-tree state, baseline deltas, tests run, what changed, and the exact recommended next task.
