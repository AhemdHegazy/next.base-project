# MASTER PROMPT — Recover the broken build, then finish the Journey activity migration

You are an autonomous coding agent (OpenCode) running **natively** on the developer's Windows machine, at the repo root of `bis.socitiesskill` (Laravel API in `backend/` + Vite/React/TS in `src/`, branch `feature/notifications-achievements`). Frontend dev server runs on **port 8080** (`npm run dev`); backend via `php backend/artisan serve`.

## ⛔ PRIME DIRECTIVE — do not stop until DONE

Work autonomously and **do not stop** until BOTH are true:
1. `npm run build` completes successfully (exit 0), and
2. Every remaining student activity type is migrated to the unified `ActivityRenderer` contract (see Phase C) with the legacy dispatch removed.

After every change, run the relevant check and keep going. If one item is genuinely blocked, isolate it (comment/skip with a `// TODO(recovery):` note), continue with everything else, and report all blockers at the very end. Commit after each milestone. Never leave the tree un-buildable between milestones.

---

## Why the build is broken (root cause — read this)

A previous tool wrote many files through a buggy bridge that **does not resize on overwrite**: when new content was *shorter* than the old file it left trailing **NUL bytes** (`\0`), and when *longer* it **truncated the tail**. This produced ~25 files with parse-level corruption (unterminated JSX/braces, "Invalid character"). This is a *file-content* problem, not a logic problem. You (native git + normal file writes) can fix it cleanly.

---

## ✅ PRESERVE — never restore or overwrite these (they are correct, intended work)

These are clean and must be kept exactly as-is. **Do NOT `git checkout` / revert them.** Only touch them if a detector proves one is actually corrupted (NUL bytes or a parse error), in which case reconstruct it, never blanket-revert:

- Backend (new/edited, correct): `backend/app/Domain/Journey/ActivityConfig.php`, `backend/app/Http/Resources/ActivityResource.php`, `backend/app/Domain/Journey/Services/StepLockResolver.php`, `backend/app/Http/Requests/Journey/StepContentRequest.php`, `backend/app/Http/Controllers/Api/Student/StepController.php`.
- Frontend pilot (new/edited, correct): `src/components/journey/activityRegistry.ts`, `src/components/journey/ActivityRenderer.tsx`, `src/components/journey/steps/Unsupported.tsx`, `src/hooks/useAutosaveDraft.ts`, `src/components/journey/steps/KnowledgeMapStep.tsx` (already on the new contract), and the edited `src/pages/student/StepViewPage.tsx`.
- Flow feature (new, correct): `src/components/journey/JourneyFlow.tsx`, `src/components/journey/activityHotspots.ts`, `src/lib/journey-accents.ts` (if present), `src/pages/dev/HotspotEditorPage.tsx` (if present).

> These are the reference for the rest of the work. Study `KnowledgeMapStep.tsx` + `activityRegistry.ts` + `ActivityRenderer.tsx` + `StepContentRequest.php` before Phase C.

---

## Phase A — Repair the corruption

1. **Detect.** Run `npx tsc --noEmit -p tsconfig.app.json` and collect every file reporting a *parse/character* error (codes `TS1005`, `TS1109`, `TS1127`, `TS1128`, `TS1131`, `TS17008`, `TS17014`). Also treat any file containing a NUL byte as corrupted. These — and only these — are "corrupted".
2. **Restore tracked corrupted files.** For each corrupted file that is tracked in git (`git ls-files --error-unmatch <file>` succeeds) **and is not in the PRESERVE list**: `git checkout -- <file>` to restore its last committed (clean) version. This is safe: the in-tree edits were corrupted anyway.
3. **Handle untracked corrupted files (the onboarding feature).** Files like `src/components/onboarding/OnboardingProvider.tsx`, `src/components/onboarding/TourReplayButton.tsx`, `src/components/onboarding/tourContent.ts`, `src/services/tourApiService.ts` are **untracked and corrupted (no git backup — source is lost)**. Decide per file:
   - If the file's intended content is small and unambiguously reconstructable from how it is imported/used, reconstruct it cleanly.
   - Otherwise, to unblock the build, **remove the corrupted onboarding files and strip every reference to them** (imports/usages in `src/App.tsx`, the layout files, `JourneyPage.tsx`, etc.). Log exactly what you removed so the developer can re-add onboarding later from a clean branch. Do not let a lost, uncommitted, half-built feature keep the whole app from building.
4. **Re-apply the JourneyFlow wiring.** Restoring `src/pages/student/JourneyPage.tsx` from git reverts the flow wiring. Re-apply only these two edits (keep everything else from the restored file):
   - Replace the roadmap import with `import { JourneyFlow } from '@/components/journey/JourneyFlow';` (keep the `JourneyRoadmap` import only if still used elsewhere in the file; it is otherwise unused here).
   - In the `roadmap` tab branch, render `<JourneyFlow phases={data.phases} onStepClick={(step, ctx) => setSheet({ step, stationId: ctx.station?.id })} />` instead of `<JourneyRoadmap ... />`. Do **not** modify the admin `src/pages/admin/JourneyMapPage.tsx` — it still uses `JourneyRoadmap` (structure mode); `JourneyRoadmap.tsx` must remain intact.
5. **Iterate** Phase A until `npx tsc` reports **zero** parse/character errors (pre-existing *type* errors are fine for now — the project has ~32 long-standing ones that vite build tolerates).

Commit: `fix(build): recover files corrupted by bridge write bug; re-wire JourneyFlow`.

---

## Phase B — Green build gate

Run `npm run build`. It must exit 0. Fix any remaining blockers (they will be parse/import/module errors, not the tolerated type errors). Do not proceed until the build is green. Commit: `chore(build): restore green production build`.

---

## Phase C — Finish the unified ActivityRenderer migration

`knowledge_map` is the reference implementation, already done end-to-end. Migrate every remaining **interactive** student activity type to the same contract, one type at a time, keeping the build green after each.

**Types still on the legacy path** (each currently imports `StepData` from `@/pages/student/StepViewPage` and calls `studentApi` directly): `compass`, `community_forum`, `guided_reading`, `reflection_space` (+ `reflection`, `reflection_ambassador`), `skill_plan`, `attendance`, `assessment` / `assessment_pre` / `assessment_post`, `passport` / `badge`, `progress_report`, `nominations_view`, `final_report`.

Note: `attendance`, `passport`, `badge`, `progress_report`, `nominations_view`, `final_report` are **display-only** (no student save/submit). For these, migrate presentation to the registry/renderer but mark them non-interactive (no `onSave`); do not invent a write path.

**Per-type checklist** (mirror the knowledge_map slice exactly):
1. **Component** — refactor `src/components/journey/steps/<Type>Step.tsx` to the unified signature `ActivityComponentProps` (`{ config, value, status, readOnly, onSave }`) from `activityRegistry.ts`. Read type-specific options/config from `config` (never null); read the student's answer from `value`; persist via `onSave(value, { mode: 'draft' | 'submit' })`. Remove its direct `studentApi.steps.save/submit` calls and its `StepData`/`onRefresh` props. Keep the existing visual design.
2. **Registry** — add an entry to `activityRegistry.ts` with `component` + `emptyValue(config)` (a stable empty answer for interactive types).
3. **Server config** — extend `ActivityConfig::normalize()` with a complete branch for the type (defaults + shape). In `StepController::show()`, fold that type's runtime options (loaded lists) into `activity.config` (as done for `knowledge_map`'s `skills`/`related_values`).
4. **Validation** — move the type's rules from `StepController` into `StepContentRequest::rules()` (submit-strict vs draft-lenient), then delete that type's arm from the controller's `validateContent`/`validateDraftContent` (leave imperative checks like skill_plan's plan-existence where they must stay, or port them into `withValidator`).
5. **Wire** — add the type to `MIGRATED_ACTIVITY_TYPES` in `StepViewPage.tsx` and remove its `case` from the legacy `StepComponent` switch (and its now-unused import).
6. **Verify** — `npx tsc` (no new errors) and, for interactive types, sanity-check the draft-autosave + submit + read-only flow. Commit per type: `refactor(journey): migrate <type> to ActivityRenderer contract`.

When **all** types are migrated: delete the legacy `StepComponent` switch and any now-dead inline validation/normalization in `StepController`, and drop the `MIGRATED_ACTIVITY_TYPES` gate (route everything through `ActivityRenderer`). Ensure `Unsupported` remains the fallback for unknown types.

---

## Phase D — Final verification

- `npm run build` → exit 0.
- `npx tsc --noEmit -p tsconfig.app.json` → no **new** errors vs the pre-existing baseline (ideally fewer).
- `php -l` clean on every changed PHP file.
- Manually reason through: student `/journey` → «المسار» tab renders JourneyFlow; opening each activity type renders via `ActivityRenderer`; locked steps blocked; admin `JourneyMapPage` unaffected.
- Write a short `RECOVERY_REPORT.md` at the repo root: what was corrupted and restored, what onboarding files were removed (if any), which types were migrated, and any `TODO(recovery)` left. Commit: `docs: recovery + migration report`.

---

## Guardrails (non-negotiable)

- **No** database schema changes, **no** route renames (keep `POST /student/journey/steps/{id}/save` and `/submit`).
- Do **not** break the admin: `JourneyRoadmap.tsx` is shared with `admin/JourneyMapPage`; leave it intact.
- Follow `CLAUDE.md` + `.cursorrules`: RTL/Arabic-first, `sonner` (never `useToast`), `cn` from `@/lib/utils`, `laravelGet/Post/...` from `@/integrations/laravel/client`, strict TypeScript (no unjustified `any`).
- Only new dependency already added is `@xyflow/react` — do not add others.
- Never blanket-run `git checkout .` or `git restore .` — restore **only** the specifically-detected corrupted tracked files, and never those in the PRESERVE list.
- Commit frequently with clear messages; keep the tree buildable between commits.

Begin with Phase A now, and keep working through Phase D without stopping.
