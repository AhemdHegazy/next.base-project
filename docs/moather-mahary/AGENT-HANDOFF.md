# Agent Handoff

## Repository

- Frontend/repository root: `D:\Projects\Devolopment\bis.socitiesskill`
- Backend path: `D:\Projects\Devolopment\bis.socitiesskill\backend`
- Student journey page: `http://localhost:8080/journey`
- Live branch: `feature/journey-registry-wave-b-reflections`
- Live commit: `13a378f1ec060ccda87692c74a021e0db04683b3`
- Captured: `2026-07-20 19:02:57 +03:00`
- Working tree state: dirty. The modified/untracked files include the carried journey work plus T09 autosave hardening, T11 Wave A, and T12 Wave B. No reset, clean, stash, destructive database command, commit, or push was performed during T12.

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

## Current Architecture

- `ActivityRenderer` resolves the normalised `activity` payload through `activityRegistry`, owns save/submit calls, lock gate, celebration, submitted banner, and approved grade card.
- `activityRegistry` currently registers `knowledge_map`, the six Wave A display-only activity types, and the three Wave B reflection activity types. `isMigratedActivityType()` reads the registry; the old hand-kept migrated set is gone.
- `StepViewPage` still has the legacy switch for non-migrated types: guided reading, skill plan, community forum, compass, and assessments. It routes registered types to `ActivityRenderer` only when `payload.activity` exists.
- Reflection payloads remain `{ text, _type }` when persisted. Registry empty values are `{ text: '' }`; `StepController` still adds `_type`.
- `ReflectionStep` now has autosave as an intentional UX improvement. `ReflectionSpaceStep` keeps the manual draft button, but it calls `autosave.saveNow()` rather than a separate API path.
- `useAutosaveDraft` now returns a structured result with `status`, dirty/saving/pending flags, consecutive failure count, `lastSavedAt`, `error`, `saveNow()`, `retry()`, and `cancel()`. It suppresses initial and duplicate saved values, serializes one active save at a time, queues the latest edit, ignores stale request results, warns on unload only while dirty, and avoids state updates after unmount.
- Laravel student save/submit endpoints remain `POST /api/v1/student/journey/steps/{step}/save` and `POST /api/v1/student/journey/steps/{step}/submit`.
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
- Frontend tests: `npm run test` passes, 5 files / 112 tests.
- Targeted backend tests, sequential:
  - `php artisan test tests/Feature/Student/WaveAActivityContractTest.php`: 11 passed.
  - `php artisan test tests/Feature/Student/LegacyCompassAdapterTest.php tests/Feature/Student/StepLockParityTest.php tests/Feature/Student/KnowledgeMapStepTest.php`: 40 passed.
  - `php artisan test --filter=Reflection`: 9 passed.
  - `php artisan test tests/Feature/Student/ReflectionActivityContractTest.php`: 9 passed.
  - `php artisan test --filter=MoatherMaharyTest`: 1 failed / 15 passed; failure is the known `student only sees published supporting resources`.
- Backend test warning: do not run backend Pest suites in parallel. They share `baseproject_test`; parallel `RefreshDatabase` cycles race and produce table missing/table exists errors that are not product regressions.
- Known pre-existing backend failures include stale `/api/...` tests that should call `/api/v1/...`, the Moather supporting-resource failure above, old full-suite failures documented in P0, and Pint/PHPStan configuration problems.

## Current Task

T12 - migrate reflection activity types is complete.

The next planned work is T13 - Guided Reading Wave C.

Do not begin T13 until the next agent re-verifies the live Git state and reads this handoff plus the T12 report.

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
5. Implement one task only. Next task is T13 Guided Reading Wave C unless source code proves it has already landed.
6. Do not use destructive database commands: no `migrate:fresh`, `migrate:refresh`, `db:wipe`, raw `DROP`, destructive seed/reset commands, or `--env=testing` unless a safe isolated database is proven first.
7. Preserve existing `content_json` shapes, routes, lock semantics, server-authoritative scores, frontend map config, and external SkillPlan persistence.
8. Before stopping, update this file with the live branch, commit, dirty-tree state, baseline deltas, tests run, what changed, and the exact recommended next task.
