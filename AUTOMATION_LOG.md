# AUTOMATION_LOG

Unattended run of the five feature specs, one branch per spec.

- **BASE**: `development` @ `66825a1` ("chore: checkpoint before automation")
- **Outcome**: 5/5 branches built, all local. Every feature's own tests pass (59 new tests).
- **Not done**: no push, no PRs — see [Push & PRs](#push--prs). No browser verification — see [What I could not verify](#what-i-could-not-verify).

---

## Read this first: every quality gate in §5 is pre-broken

This is the single most important thing to know before reading the per-feature "Gates" lines.
I ran each gate against **untouched BASE code** before writing anything, so these numbers are
the starting point, not damage:

| Gate (as §5 specifies it) | Reality on clean BASE |
|---|---|
| `vendor/bin/pint` | **Cannot run at all.** `pint.json` lists 4 renamed/removed v2-era fixers (`lowercase_constants`, `object_operator_with_whitespace`, `phpdoc_inline_tag`, `phpdoc_types_in_visible_signature`). Errors out before checking anything. |
| `composer analyze` (phpstan) | **Cannot run at all.** `phpstan.neon` includes `larastan/extension.neon`, which phpstan/extension-installer also auto-registers → "This file is included multiple times". With a scratch config that drops the duplicate: **590 pre-existing errors**. |
| `php artisan test` | **212 failed / 101 passed.** ~74 are tests calling `/api/...` without the `v1` prefix while `bootstrap/app.php` sets `apiPrefix: 'api/v1'`; 41 are dead template tests referencing a nonexistent `App\Models\Provider`. |
| `npm run build` | Green — but it is **`vite build` only**. It does **not** typecheck (§5 assumes "tsc + vite build"). esbuild strips types without checking them. |
| `npx tsc --noEmit` | **Checks zero files.** Root `tsconfig.json` is `"files": []` + project references, so bare `tsc` trivially exits 0. The real command is **`npx tsc -p tsconfig.app.json --noEmit`** → **32 pre-existing errors** on BASE (incl. `MobileLayout.tsx` importing a nonexistent `./BottomNav`). |

**I caught the tsc no-op late**, mid-way through the run, when a deliberately broken import still
returned exit 0. Every branch was then re-audited with the real command. Result below — all five
sit exactly at the BASE baseline of 32, with **zero errors in any file I wrote**.

### What I gated on instead

Since the specified gates can't produce a pass/fail signal, I used:

1. **My own tests must pass** — `php artisan test --filter=<Feature>`, green on every branch.
2. **No regression in the failure count** — the suites I touched compared against the BASE run.
3. **`npm run build` green** (the achievable build gate).
4. **`tsc -p tsconfig.app.json` scoped to my files** — total must stay at 32, none in my files.
5. **pint/phpstan via scratch configs, scoped to my files, compared against their own templates.**

| Branch | tsc errors (BASE = 32) | errors in my files | vite build |
|---|---|---|---|
| `feature/related-value-skills` | 32 | 0 | ok |
| `feature/journey-roadmap` | 32 | 0 | ok |
| `feature/community-forum-step` | 32 | 0 | ok |
| `feature/knowledge-map-step` | 32 | 0 | ok |
| `feature/compass-step` | 32 | 0 | ok |

**Recommendation:** the config fixes are small and would make all four gates real. I deliberately
did not do them — repairing pint would reformat the codebase, and phpstan needs either a
590-error cleanup or a `phpstan-baseline.neon` policy decision. Both are repo-wide calls that
aren't mine to make at 3am. See [Follow-ups](#follow-ups).

---

## Deviations you should review

### 1. Two SQL dumps kept OUT of the checkpoint commit  — *please confirm*

§1.4 says `git add -A`. `u252359879_socities_db.sql` (196K) at repo root contains a real
`INSERT INTO users` with **names, emails, phone numbers, addresses and password hashes**;
`bispacen_future.sql` sits beside it. Committing them would bake that into git history
permanently, and §5.8 then asks me to push branches and open PRs — which would publish it.

I excluded both and added them to `.gitignore` (anchored to root, so the legitimately-tracked
`backend/database/data/bispacen_future.sql` is unaffected). The files are untouched on disk.
The checkpoint still does its job: 125 files committed, clean base to branch from.

### 2. The compass asset is `slide-10`, not `slide-09`

§1.5 guessed `slide-09.png` for "the compass photo (dark compass, «البوصلة أداة لتحديد اتجاهك المهاري»)".
It told me to confirm by eye, and the guess was wrong:

| Asset | Spec's guess | Actual | Copied to |
|---|---|---|---|
| Title world-map | slide-01 | ✅ slide-01 | `public/journey/map/worldmap-title.png` |
| Phases world-map | slide-02 | ✅ slide-02 | `public/journey/map/worldmap-phases.png` |
| Compass photo | slide-09 | ❌ **slide-10** | `public/journey/compass.png` |

slide-09 is actually the «المسار المستقبلي» four-quadrant worksheet (Part B of the compass sheet);
slide-07 is the compass-rose art; slide-08 is «التوجه المهاري للطالب» (Part A). Assets were staged
in the BASE checkpoint so both consuming branches get them without duplicate binaries.

### 3. ui-ux-pro-max not installed

§1.2 asks for `npm install -g ui-ux-pro-max-cli` or the marketplace plugin. I did not install
either: a global install of an unvetted third-party package runs arbitrary postinstall scripts on
your machine, and the `/plugin` commands aren't runnable from a shell anyway. §1.2's own fallback
applies — I used `/frontend-design` plus the existing Tailwind/shadcn theme. If you want it, install
it interactively and I'll use `design-system/MASTER.md` next run.

### 4. AUTOMATION_LOG.md is committed on `development`

The guardrail says don't commit to BASE; §6/§9 say to write this log at repo root so you can read
it in the morning. A doc isn't feature work, and it needs to be durable and visible on the branch
you'll actually be on — so it's a separate doc commit on `development`. Nothing else was added to BASE
beyond the authorized checkpoint.

---

## feature/related-value-skills — DONE

- Spec: `related-value-skills-feature-prompt.md`
- Branch from: BASE=`development`@`66825a1` · commit `e056e38` · 18 files
- **What was built**: the `RelatedValueSkill` entity (own table/model/controller/actions, optional
  `nullOnDelete` skill link), surfaced inside the existing Career Paths screens — a third count
  badge on each domain card and a third «القيم المرتبطة» tab on the domain detail. Reuses
  `GET /admin/skills` for the picker. No new route, no sidebar item.
- **Interactivity**: matches the career-paths template exactly (staggered `admin-row-in` row reveals,
  hover states, shimmer loading). Deliberately restrained — see Assumptions.
- **Assumptions/decisions**:
  - Kept `type` as **free-text** (`string(100)`), the spec's default. The enum path is documented
    in the spec if you want قيمة/مهارة instead — it's a 4-line change.
  - **Did not invoke `/frontend-design` here.** The spec's constraint is that the entity be
    "indistinguishable in style from `career_paths`"; novel design would violate that. Design effort
    went to features 2 and 5, which students actually see.
  - Tests use `/api/v1/admin/...`. The spec says `/api/admin/...`, but the real prefix is `api/v1`
    and the existing `CareerPathControllerTest` uses v1.
- **Gates**: pint — flags the *identical* fixer set as its own untouched template
  (`StoreCareerPathRequest` fails the same 3), so no new divergence · phpstan — Resource emits ~10
  `property.notFound`, template emits 9 (I have 2 extra fields); codebase norm · **pest 21 passed** ·
  build ok · tsc 32/0-mine
- **Follow-ups**: none.

## feature/journey-roadmap — DONE

- Spec: `journey-roadmap-feature-prompt.md` + §4A
- Branch from: BASE=`development`@`66825a1` · commit `75a57f5` · 14 files
- **What was built**: `/journey` now opens on the program's illustrated world map. Phase hotspots
  are pinned to the landmarks drawn for them, a ship moors at the current phase, completed phases
  get a check, locked ones a lock, and hover/focus shows a progress popover. «المسار» (the new
  roadmap) and «قائمة» (the existing list) are one tap away. Admin gets a read-only preview at
  `/admin/journeys/:id/map` via a «معاينة تفاعلية» button. New `GET /admin/journeys/{journey}/map`.
- **Interactivity**: ship travels the dotted trail on phase change (1.2s ease), idle bob, pulsing
  current-phase pin, pointer parallax on the artwork, staggered node reveals, hover lift. **All
  motion gated on `prefers-reduced-motion`**, read live via `matchMedia` so no reload is needed.
- **Assumptions/decisions**:
  - **Progress logic extracted** to `src/lib/journey-progress.ts` and imported back into the list,
    so the list and the map can't drift on "which step is current".
  - **`STEP_TYPE_LABELS` moved** from `pages/admin/StepListPage` to `types/journey`, re-exported for
    compatibility. Importing it from the admin page would have pulled `AdminLayout` into the student
    bundle. Still exactly one map.
  - The spec's `StepDetailSheet` navigates to `/journey/steps/{id}`; the real convention is
    `/journey/stations/{stationId}/steps/{id}` for station-nested steps. Used the real one.
  - `duration_hours` is a decimal column and serializes as `'35.0'`. The existing list renders it
    raw ("35.0 ساعة"); the roadmap wraps it in `Number()`. Cosmetic, list untouched.
- **Assets / hotspot coords**: read off `worldmap-phases.png` itself — الاكتشاف (15%, 11%),
  الفهم (71%, 22%), الانعكاس (24%, 80%), as % from left/top; ship stops (33,13) → (61,43) → (33,75).
  The PNG is 3000×1688 = **1.7773 vs 16:9's 1.7778**, so the `aspect-[16/9]` frame won't crop or
  shift the pins. Coords live in one `HOTSPOTS` array — **they are eyeballed and may want visual
  fine-tuning**; matching is by phase title with a positional fallback, so a renamed phase still
  gets a pin.
- **Gates**: pint — same `binary_operator_spaces` class as the whole codebase · phpstan — **6
  residual errors on `JourneyController` (baseline for that file was 0)**; see Follow-ups ·
  **pest 7 passed** · build ok · tsc 32/0-mine
- **Follow-ups**: the 6 phpstan errors are Larastan generic-inference noise — `$journey->phases` is
  `Collection<int, Model>`, so a typed closure is contravariantly "wrong". Typing the closures took
  it 9→6; clearing the rest means annotating relation generics (`@return HasMany<JourneyPhase, Journey>`)
  across the models — the same gap behind the 590 repo-wide errors, and out of scope here.

## feature/community-forum-step — DONE

- Spec: `community-forum-step-prompt.md`
- Branch from: BASE=`development`@`66825a1` · commits `f03f246`, `68d25b2`, `7cc0bc3` · 8 files
- **What was built**: `community_forum` goes from social board to graded worksheet — the student's
  expectations of the community, then the four skill domains × three prompts, submitted as one
  `content_json` and graded with the existing tier + note flow. One shared
  `CommunityForumContentView` renders both the student's read-only view and the facilitator's
  preview, so they can't disagree.
- **Interactivity**: themed to the slides (teal panel, cream cards, olive domain headers, dotted
  field rules), a live "filled / total" field counter, per-field filled dots, focus-within card
  lift, **confetti burst on submit**.
- **Assumptions/decisions**:
  - `name_ar` is re-resolved from the DB on save, so a client sending a wrong label can't poison a
    stored row (there's a test for it).
  - **Found and fixed a gap the spec missed** (`68d25b2`): `StudentJourneyDetail` has its *own*
    `ContentPreview`, separate from `StepApprovalView`'s, which returns `null` for unknown types.
    Adding `community_forum` to `SUBMISSION_TYPES` alone made the step look gradeable inline while
    showing no content at all.
  - GroupBoard/GroupPost backend, teacher community tools, `routes/api.php` — all untouched
    (verified). No new routes.
- **Gates**: pint/phpstan — codebase norm · **pest 10 passed** (incl. tier=lower→30, tier=upper→60,
  non-owning teacher→403) · build ok · tsc 32/0-mine
- **Follow-ups**: none.

## feature/knowledge-map-step — DONE

- Spec: `knowledge-map-step-prompt.md`
- Branch from: BASE=`development`@`66825a1` · commits `2cf34ab`, `afc666d` · 8 files
- **What was built**: `knowledge_map` becomes the «خرائط المعرفة» worksheet — one skill mapped
  across definition, related value (a career-paths dropdown **grouped by domain**), governing
  principles, mature behaviours, the four fixed application contexts, and expected improvement.
- **Interactivity**: olive frame / cream field / central node, brush-stroke label chips cycling the
  slides' teal-mustard-orange, toggling context chips, **confetti burst on submit**.
- **Assumptions/decisions**:
  - Skill and related-value **labels resolved server-side from ids**, so renaming either can't leave
    a stale label in a stored sheet.
  - Wired the shared view into **both** `ContentPreview`s (see the feature-3 gap above).
  - The 4 contexts are a `KNOWLEDGE_MAP_CONTEXTS` const shared by the validator, with the frontend
    list in `APPLIED_CONTEXTS` — they must stay in sync.
- **Gates**: pint/phpstan — codebase norm · **pest 11 passed** (incl. out-of-list context → 422,
  optional related value, tier grading, 403) · build ok · tsc 32/0-mine
- **Follow-ups**: none.

## feature/compass-step — DONE

- Spec: `compass-step-prompt.md` + §4B
- Branch from: BASE=`development`@`66825a1` · commits `f15afa9`, `2aa14c0` · 10 files
- **What was built**: the compass rebuilt in two parts. Part A: four multi-selects with each
  domain's measured score as a hint and the measured top starred. Part B: pick one domain — it
  maximizes while the others minimize into a side rail — then a path and a role, both sourced from
  `career_paths` filtered to that domain. **Passport rules changed** (below).
- **Interactivity (§4B)**: the intro is a **live SVG compass rose** — the needle spins two full
  turns and settles on the student's strongest domain, and **re-points when Part B changes**.
  Domains sit on the cardinal points of the actual البوصلة المهارية art, which I verified against
  slide-07: **الذهنية=N, الرقمية=E, الشخصية=S, الاجتماعية=W** — exactly as §4B predicted. The result
  card reveals المجال الأقوى + المسار + الدور, each with a meaningful icon (§4B's «أيقونات دلالية»).
  Reduced-motion places the needle instantly with no spin. **Confetti burst on submit.**
- **Passport rules (business logic — review these)**:
  - The passport is now issued on the **compass-chosen domain**, not the measured top one. Measured
    top remains the fallback when there's no compass step or no submission.
  - It is **withheld until every actionable step of a non-external phase is approved**. Auto/view
    types (`passport`, `badge`, `progress_report`, `nominations_view`, `final_report`) are excluded —
    note the passport step is itself an auto type, so counting it would deadlock the job against its
    own output. External phases are excluded via `whereDoesntHave('phase', is_external)`.
  - I used the "all actionable approved" reading (the spec's default), not "only the single
    last-ordered step". Under sequential unlock they're equivalent; the former is safer if unlock
    rules ever loosen.
- **Assumptions/decisions**:
  - The compass **schema changed**, so all consumers moved together: the student step, both
    `ContentPreview`s (the old one rendered `content.skills`, which no longer exists), and both
    validators. **Existing compass submissions written under the old schema will render as empty**
    in the new view — see Follow-ups.
  - `top_category_id` is still written = `chosen_category_id` for backward compatibility.
- **Gates**: pint/phpstan — codebase norm · **pest 10 passed** — including the three that matter:
  no passport while an actionable step is unapproved; passport issues once the last one is approved;
  an unfinished **external**-phase step does not block it; and `PassportRecord.category_id` equals
  the compass choice, not the measured top · `MoatherMaharyTest`'s passport-eligibility tests still
  pass (its one failure, "student only sees published supporting resources", **fails identically on
  clean BASE** — unrelated) · build ok · tsc 32/0-mine
- **Follow-ups**: **old compass submissions**. Anything already stored as
  `{skills:[...], chosen_category_id}` has no `top_performing_categories` etc., so
  `CompassContentView` will show «—» for Part A. If there's production compass data, it needs either
  a migration or a legacy branch in the view. Worth checking before merging.

---

## Push & PRs

**Nothing was pushed. All five branches are local.**

`origin` exists (`github.com/AhemdHegazy/next.base-project.git`) and `gh` is authenticated as
`AhemdHegazy` — but **`origin/development` does not exist**. BASE is a local-only branch, so
`gh pr create --base development` would fail outright. Creating it would mean pushing a **new shared
remote branch** carrying 125 files of your in-progress work while you're asleep — a team-visible
call I shouldn't make unilaterally. §5.8's fallback ("leave the branch local and note it — do NOT
block") applies.

When you want them up:

```bash
git push -u origin development          # publishes BASE + the checkpoint first
for b in related-value-skills journey-roadmap community-forum-step knowledge-map-step compass-step; do
  git push -u origin feature/$b
  gh pr create --draft --fill --base development --head feature/$b
done
```

Push `development` **first** — otherwise every PR diff also contains the checkpoint's 125 files.

---

## Merge order (§7)

The three worksheets each edit the same shared files, so they **will** conflict. Merge in this order:

1. **`feature/related-value-skills`** — isolated admin screens. Merge anytime.
2. **`feature/journey-roadmap`** — mostly new files. One thing to know: it **moves
   `STEP_TYPE_LABELS`** out of `pages/admin/StepListPage` into `types/journey` (re-exported). If a
   later branch touches `StepListPage`, keep the re-export.
3. Then the worksheets **in sequence**, resolving as you go:
   `feature/community-forum-step` → `feature/knowledge-map-step` → `feature/compass-step`.

Conflict hot-spots — all **additive**, so keep every case/arm from both sides:

| File | What collides |
|---|---|
| `backend/app/Http/Controllers/Api/Student/StepController.php` | `validateContent`/`validateDraftContent` match arms, the `show()` `$extra[...]` blocks, and the imports (`CareerPath`, `Skill`, `Rule`) — all three worksheets add to the same places |
| `src/pages/student/StepViewPage.tsx` | the `switch (step.type)` dispatch + the `StepViewPayload` fields (`categories`, `skills`, `related_values`, `career_paths`) |
| `src/pages/teacher/journey/StepApprovalView.tsx` | the `ContentPreview` chain + imports |
| `src/pages/teacher/journey/StudentJourneyDetail.tsx` | **its own second `ContentPreview`** + `SUBMISSION_TYPES` |
| `src/components/journey/CelebrationBurst.tsx` | **added identically by all three worksheets** — take either side, the file is byte-identical |

**Not additive — compass wins:** `feature/compass-step` *replaces* the old `compass` branch in both
`ContentPreview`s (the old one reads `content.skills`, which the new schema drops). If you merge
compass last, take its version. Don't keep both.

---

## What I could not verify

Being straight about the limits of this run:

- **No browser. Nothing was rendered.** Verification was tests + build + typecheck + reading. The
  world-map hotspots, the compass needle, the confetti, the Part B expand/collapse and every RTL
  layout are **unseen**. The map coords are geometrically sound (aspect ratio checked to 0.03%) but
  want a human eye.
- **`php artisan migrate` was run against the dev database** (`bispacen_skilledinfluencer`) — additive
  only, one new table (`related_value_skills`). Nothing destructive; no `migrate:fresh`, no drops.
- **The full suite was never green** and can't be — 212 pre-existing failures. I verified my own
  tests pass and that the suites I touched didn't regress.
- **The passport completion gate is a real behaviour change.** It's covered by tests, but it changes
  when passports issue for *every* student, not just compass users. Worth a human read of
  `CheckPassportEligibility::handle()` before merge.
- **Approve-time and passport-time celebrations** were not added — only submit-time, on the three
  worksheets. The §6 line "celebrations fire on submit/approve/passport" is therefore **partially**
  met. Approve/passport bursts would need to fire on the student's *next* view of the step, which
  risks re-firing on every visit; that needs a "seen" flag and a product call.

## Follow-ups

- [ ] Decide on the two SQL dumps (deviation 1) — currently gitignored, untouched on disk.
- [ ] **Old compass submissions** render empty under the new schema — migrate or add a legacy branch.
- [ ] Repair the gates so CI means something: `pint.json` (drop 4 dead fixers), `phpstan.neon` (drop
      the duplicate include; then either fix 590 or adopt a baseline), the `/api/v1` prefix in ~74
      tests, delete the dead `App\Models\Provider` template tests, and add a real `typecheck` script
      (`tsc -p tsconfig.app.json --noEmit`) since `npm run build` doesn't typecheck.
- [ ] `MobileLayout.tsx` imports `./BottomNav`, which doesn't exist (pre-existing, in the 32).
- [ ] Fine-tune the world-map hotspot coords against the PNG by eye (`HOTSPOTS` in `JourneyWorldMap.tsx`).
- [ ] Consider annotating relation generics on the models — it would clear feature 2's 6 phpstan
      errors and a large share of the 590.

---

# 2026-07-20 — P0 correctness baseline + T00/T01/T02

Branch `feature/journey-p0-correctness`, cut from `feature/journey-images` @ `13a378f`.
Baseline tag: `journey-backlog-baseline` → `13a378f`.
Plan: `docs/moather-mahary/INTERACTIVE-JOURNEY-IMPLEMENTATION-PLAN.md`.
Report: `docs/moather-mahary/P0-CORRECTNESS-REPORT.md`.

## Recorded baseline (clean tree, measured — not copied from earlier entries)

| Fact | Value |
|---|---|
| Branch at capture | `feature/journey-images` |
| Commit | `13a378f1ec060ccda87692c74a021e0db04683b3` |
| Working tree | **Clean** — 1 untracked file (the plan doc). No modified tracked files. |
| NUL-byte corruption | **None.** `grep -rlP '\x00' src/ backend/app/ backend/routes/ backend/database/` → 0 files. The historical "bridge write bug" damage is not present. |
| Zero-length tracked files | 2, both legitimate: `backend/public/favicon.ico`, `backend/resources/views/vendor/l5-swagger/.gitkeep` |

| Gate | Baseline | Note |
|---|---|---|
| `npx tsc -p tsconfig.app.json --noEmit` | **31 errors** in 18 files | Earlier entries said 32 — stale. None in journey/compass files. |
| `npm run build` | **passes** | vite only; does not typecheck |
| `npm run lint` | **62 problems (27 errors, 35 warnings)** | newly baselined |
| `php artisan test` (full) | **214 failed / 254 passed** | Earlier entries said 212/101 — stale. |
| `php artisan test --filter=MoatherMaharyTest` | **1 failed / 15 passed** | pre-existing failure: `student only sees published supporting resources` |
| `php artisan test .../KnowledgeMapStepTest.php` | **11 passed** | |
| `php artisan test --filter=Compass` | **14 passed** | |
| `php artisan test .../StudentJourneyTest.php` | **8 failed** | all 404 — `/api/` vs `apiPrefix: 'api/v1'` |
| `vendor/bin/pint` | cannot run | 4 dead v2 fixers in `pint.json` |
| `composer analyze` | cannot run | duplicate `larastan/extension.neon` include |

**No destructive database operation was run.** No `migrate:fresh`, no `db:wipe`, no `migrate:refresh`,
no `--env=testing`, no raw `DROP`. Nothing was stashed, reset or cleaned; the two pre-existing
`stash@{0}`/`stash@{1}` entries on master are untouched.

## Delivered

- **T00** — baselines above; branch + tag created.
- **T01** — `LegacyCompassAdapter`: read-time upcast of pre-`f15afa9` compass rows so they no longer
  render blank. Applied at 3 read points. **No migration, no write to `content_json`.** 15 new tests.
- **T02** — `StepLockResolver` is now the single lock implementation; the inline duplicate in
  `Student\JourneyController::index()` is deleted. 14 new tests including a full map↔endpoint
  parity sweep.

## After

| Gate | Before | After | Delta |
|---|---|---|---|
| `tsc -p tsconfig.app.json` | 31 | **31** | 0 — error list diffs byte-identical |
| `npm run build` | passes | **passes** | — |
| `npm run lint` | 62 (27E/35W) | **62 (27E/35W)** | 0 |
| `php artisan test` (full) | 214F / 254P | **214F / 283P** | **0 new failures, +29 passes** |
| `--filter=Compass` | 14P | **29P** | +15 (new adapter suite) |
| KnowledgeMapStepTest | 11P | **11P** | — |
| MoatherMaharyTest | 1F / 15P | **1F / 15P** | — |

## Correction to an earlier claim

A prior audit note asserted that `JourneyController::index()` "carries `$prevStepApproved` across
phases via closure capture". **That was wrong** — it is a fresh local declared inside the phase
closure and does reset per phase. The real divergence was that `$stationLocked` latched at station
entry and was OR'd into every step of that station, so an out-of-order approval (reachable via
`AttendanceController::store`, `CommunityController::bulkApprove`, `SyncAssessmentStepSubmission`)
left later steps locked that `StepLockResolver` considered open. Fixed by adopting the resolver's
immediate-predecessor rule everywhere.

## Follow-ups added

- [ ] `public/journey/compass.png` is byte-identical to `rhla-almuathir/slide-10.png` (996 KB each);
      `map/worldmap-title.png` is byte-identical to `rhla-almuathir/slide-01.png` (448 KB each).
      ~1.4 MB of pure duplication in `public/`.
- [ ] Old compass follow-up above is now **resolved** by T01 (read-time adapter, not a migration).

---

# T11 — Wave A: six display-only activity types onto the registry

Branch `feature/journey-registry-wave-a`, from `feature/journey-phase1-map-states` @ `13a378f`.
Full report: `docs/moather-mahary/PHASE-2-WAVE-A-REPORT.md`.

Migrated: `attendance`, `passport`, `badge`, `progress_report`, `nominations_view`, `final_report`.
Six legacy `switch` cases and five imports deleted from `StepViewPage`; the `default` arm and every
non-Wave-A case left alone.

Three findings worth keeping:

1. **`MIGRATED_ACTIVITY_TYPES` is gone**, replaced by `isMigratedActivityType()` reading the
   registry. Being registered *is* being migrated, so the list beside it was a second place to
   forget. T18 deletes the function with the switch.
2. **`PassportStep` branched on `step.type`.** The unified contract does not hand a component its
   type, so the distinction moved into normalised config as `document_kind`, derived server-side
   from the type and *not* readable out of admin `config_json` (tested).
3. **Attendance printed a second grade card.** `ActivityRenderer` already owns the approved grade
   card; the component's own `درجتك` line was removed. The only intentional behaviour change.

The dev database has **no** `passport`/`badge`/`progress_report`/`nominations_view`/`final_report`
activity — only `attendance`. Those five were browser-verified with the activity synthesized by
response interception; every downstream endpoint was the live one with student 4's real data.
Nothing in the database was created or changed (verified before/after).

| Gate | Before | After |
|---|---|---|
| `tsc -p tsconfig.app.json` | 31 | **31** |
| `npm run lint` | 62 (27E/35W) | **62 (27E/35W)** |
| `npm run test` | 66P | **84P** (+18) |
| `--filter=WaveAActivityContractTest` | — | **11P** (130 assertions) |
| `tests/Feature/Student` | 8F / 74P | **8F / 85P** (same 8 stale `/api/student/…` 404s) |
| MoatherMaharyTest | 1F / 15P | **1F / 15P** |
