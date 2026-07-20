# Interactive Journey — Implementation Backlog
### رحلة المؤثر المهاري

> ## Status
>
> | Task | State |
> |---|---|
> | **T15** — slide-09 compass shape | ✅ **Approved: option (i)** — keep single-domain behaviour, restyle later |
> | **T24** — admin-editable map anchors | ⛔ **Deferred** — artwork is stable; anchors stay in `mapAnchors.ts`, no DB columns |
> | **T00** — baseline and safety | ✅ **Done** — see [P0-CORRECTNESS-REPORT.md](./P0-CORRECTNESS-REPORT.md) |
> | **T01** — legacy compass adapter | ✅ **Done** — `LegacyCompassAdapter`, 15 tests |
> | **T02** — lock convergence | ✅ **Done** — `StepLockResolver` is the single source of truth, 14 tests |
> | **T03** — extract map config | ✅ **Done** — see [PHASE-1-MAP-REPORT.md](./PHASE-1-MAP-REPORT.md) |
> | **T04** — verify + correct hotspots | ✅ **Done** — verified in a real browser at 4 viewports |
> | **T05** — replace the emoji ship | ✅ **Done** — `public/journey/map/journey-ship.svg`, from the source deck |
> | **T06** — awaiting / empty / unavailable states | ✅ **Done** — `map/mapStationState.ts`; see [PHASE-1-MAP-STATE-MATRIX.md](./PHASE-1-MAP-STATE-MATRIX.md) |
> | **T07** — previews, «أنت هنا», legend, keyboard | ✅ **Done** — verified in a real browser across 11 scenarios at 4 viewports |
> | **T08** — zoom / pan / reset / focus | ⛔ **Deferred (P3)** — every station is now tabbable, announced and self-explaining |
> | **T09** — autosave hardening | ✅ **Done** — see [T09-AUTOSAVE-HARDENING-REPORT.md](./T09-AUTOSAVE-HARDENING-REPORT.md) |
> | **T11** — Wave A: 6 display-only types | ✅ **Done** — see [PHASE-2-WAVE-A-REPORT.md](./PHASE-2-WAVE-A-REPORT.md) |
> | **T12** — Wave B: reflection types | ✅ **Done** — see [PHASE-2-WAVE-B-REPORT.md](./PHASE-2-WAVE-B-REPORT.md) |
> | **T13 onward** | ⏸ Not started |
> | Everything else | ⏸ Not started — plan only |
>
> Phase 1 is **delivered except the deferred T08**: T03–T07 are done. Phase 2 has
> begun: **T09, T11 and T12 are complete**; T13 onward and Phases
> 3–9 remain **plan only**.

The current repository is the source of truth. Every design document under `docs/journey/`, `docs/05_*`, `docs/06_*`, `docs/PROGRESS.md`, `docs/seeds/*` and ADRs 001/009 has been verified **stale** where it disagrees with shipped code. Where this plan and those documents conflict, **the code wins**.

---

## Already implemented — do not rebuild

Confirmed present and working by direct audit of the current tree:

| Area | Component / service |
|---|---|
| Map & navigation | `JourneyWorldMap.tsx`, `JourneyFlow.tsx`, `JourneyRoadmap.tsx`, `StepDetailSheet.tsx` |
| Activities | `CommunityForumStep`, `KnowledgeMapStep`, `CompassStep`, `SkillPlanStep`, `GuidedReadingStep`, `ReflectionStep`, `ReflectionSpaceStep`, `AttendanceStep`, `AssessmentStep`, `PassportStep`, `ProgressReportStep`, `NominationsStep`, `FinalReportStep` + 3 `*ContentView` read-only renderers |
| Contract | `ActivityRenderer.tsx`, `activityRegistry.ts` (`ActivityComponentProps`, `ActivityResource`) |
| Autosave | `hooks/useAutosaveDraft.ts` (2000 ms debounce, 4 states) |
| Endpoints | `POST /student/journey/steps/{step}/save`, `POST .../submit`, `GET .../{step}`, 6 skill-plan CRUD routes, group-board routes |
| Backend services | `StepLockResolver`, `StudentJourneyProgress`, `ActivityConfig`, `SkillPlanLoader`, `GuidedReadingCategoryLoader`, `AttendanceQueueResolver`, `SyncAssessmentStepSubmission` |
| Lifecycle | Facilitator approve/revise, tier grading, `CheckPassportEligibility`, passport + badge issuance |
| Artwork | `public/journey/map/*`, `public/journey/rhla-almuathir/slide-01..10.png`, `public/journey/compass.png` |
| Map anchors | Percentage-coordinate hotspots + ship stops in `JourneyWorldMap.tsx` |
| Gamification | `JourneyPointsBar`, `CelebrationBurst`, `use-activity-celebration` |

**The work in this backlog is refinement, migration and verification — not construction.**

---

# Phase 0 — Baseline and safety

## 0.1 Recorded repository state

Captured at plan time. **Re-verify before starting; do not trust these values if time has passed.**

| Fact | Value |
|---|---|
| Branch | `feature/journey-images` |
| Commit | `13a378f1ec060ccda87692c74a021e0db04683b3` |
| Subject | `feat: update skills icons and data question form` |
| Date | 2026-07-20 14:15:23 +0300 |
| Working tree | **Clean** — 1 untracked file, this plan document. No modified tracked files. |

> ⚠️ The environment's cached `gitStatus` snapshot showed branch `feature/notifications-achievements` @ `f625529` with ~30 modified files. **That snapshot is stale.** The live tree is clean on `feature/journey-images`. Any agent resuming this work must run `git rev-parse --abbrev-ref HEAD && git status --porcelain` itself rather than trusting injected context.

All journey feature branches are fully merged into `HEAD` (`git rev-list --count HEAD..<branch>` = 0 for `feature/community-forum-step`, `feature/compass-step`, `feature/journey-roadmap`, `feature/knowledge-map-step`, `feature/related-value-skills`, `feat/skills-icons-qabli-data-question-form`). Only `master` is unmerged relative to `HEAD`.

## 0.2 Corruption scan — result: clean

`AUTOMATION_LOG.md` warns of a historical "bridge write bug" that wrote NUL bytes into ~25 files. **That damage is not present in the current tree.**

| Check | Command | Result |
|---|---|---|
| NUL bytes | `grep -rlP '\x00' src/ backend/app/ backend/routes/ backend/database/` | **0 files** |
| Zero-length tracked files | `git ls-files \| while read f; do [ -f "$f" ] && [ ! -s "$f" ] && echo "$f"; done` | 2 files, both legitimate: `backend/public/favicon.ico`, `backend/resources/views/vendor/l5-swagger/.gitkeep` |

**Known-unrecoverable, unrelated to code:** `docs/الوصف الفني الانشطة (نماذج التحليل المهاري).csv` has every Arabic character replaced by literal `?` (0x3F). The corruption **predates the repository** — the initial docs commit `2981a9f` is byte-identical in its lossy form, so there is no clean version in git history. `docs/adr/002` documents the incident. Its recoverable content was already transcribed into `docs/journey/03-grading-rules.md`. The only permanently lost artefact is the 16-row «نماذج التحليل المهاري» matrix. **Nothing in this backlog depends on it.** Do not attempt recovery; re-obtain from the client if it is ever needed.

## 0.3 Test and gate baselines

**Every gate is pre-broken on untouched code.** Method: capture the baseline on a clean tree, then assert your diff adds **nothing new**. Do not fix unrelated pre-existing failures.

✅ **Measured on a clean tree at `13a378f` (2026-07-20).** These supersede the figures previously quoted from `AUTOMATION_LOG.md`, which were stale.

| Gate | Command | Baseline | Note |
|---|---|---|---|
| Frontend typecheck | `npx tsc -p tsconfig.app.json --noEmit` | **31 errors** in 18 files | ⚠️ See 0.4. AUTOMATION_LOG said 32 — stale. **No errors in any journey/compass file.** |
| Frontend build | `npm run build` | **passes** (~25 s) | `vite build` only — **does not typecheck** |
| Lint | `npm run lint` | **62 problems (27 errors, 35 warnings)** | Newly baselined |
| Backend tests | `cd backend && php artisan test` | **214 failed / 254 passed** | AUTOMATION_LOG said 212/101 — stale. ~74 call `/api/...` but `bootstrap/app.php` sets `apiPrefix: 'api/v1'`; 41 reference a nonexistent `App\Models\Provider` |
| Backend style | `cd backend && vendor/bin/pint` | **cannot run** | `pint.json` lists 4 fixers removed in Pint v2 |
| Static analysis | `cd backend && composer analyze` | **cannot run** | duplicate `larastan/extension.neon` include; with a scratch config, ~590 pre-existing errors |

**Targeted suites — measured, with honest status:**

| Suite | Baseline |
|---|---|
| `php artisan test --filter=MoatherMaharyTest` | **1 failed / 15 passed** — ⚠️ *not* fully green. The failure is `student only sees published supporting resources`, pre-existing and unrelated. |
| `php artisan test tests/Feature/Student/KnowledgeMapStepTest.php` | **11 passed** ✅ |
| `php artisan test --filter=Compass` | **14 passed** ✅ |
| `php artisan test tests/Feature/Student/StudentJourneyTest.php` | **8 failed** — all 404s from the `/api/` vs `/api/v1/` prefix mismatch. Pre-existing. |

> Any new test must call `/api/v1/...`. Tests using the bare `/api/...` prefix 404 and are part of the pre-broken baseline.

## 0.4 The correct frontend typecheck command

**This is the single most important line in Phase 0.**

```bash
# ❌ WRONG — silently checks ZERO files and always exits 0
npx tsc --noEmit

# ✅ CORRECT
npx tsc -p tsconfig.app.json --noEmit
```

Root `tsconfig.json` is `{ "files": [], "references": [...] }` — a solution-style config. `tsc --noEmit` against it resolves an empty file set and reports success unconditionally. `npm run build` is `vite build`, which transpiles without type checking. **Both give a false green.** Only the `-p tsconfig.app.json` form checks `src/`.

Note also that the root config sets `strictNullChecks: false`, `noImplicitAny: false`, `noUnusedLocals: false`. Do not tighten these as part of this work — it would explode the 32-error baseline.

## 0.5 Checkpoint strategy

1. **Branch per phase**, cut from the verified baseline commit:
   `feature/journey-phase1-map`, `feature/journey-phase2-registry-waveA`, …
   Never work directly on `feature/journey-images`.
2. **Tag the baseline before starting:**
   `git tag journey-backlog-baseline 13a378f`
3. **Commit per migrated activity type**, not per phase — every wave in Phase 2 is independently revertable.
4. **Record the four gate baselines into `AUTOMATION_LOG.md`** before the first code change, with the date and commit they were measured at.
5. **Never run destructive DB commands.** There is no `.env.testing`, so `--env=testing` falls back to `.env` and targets the **development database**. `migrate:fresh`, `db:wipe` and raw `DROP` are forbidden in this repo. New migrations must be additive and reversible (`down()` implemented and tested via `migrate:rollback --step=1`).
6. **Back up the dev database before any migration** in Phases 5/8: `mysqldump` to a timestamped file outside the repo.
7. **Do not push** without explicit instruction.

---

# Phase 1 — Main journey map refinement

Upgrade `src/components/journey/JourneyWorldMap.tsx` **in place**. Do not replace it, do not fork it, do not switch rendering technology.

## 1.1 What exists now

- Single `<img src="/journey/map/worldmap-phases.png">` in an `aspect-[16/9]` frame with a pointer-driven parallax tilt.
- 4 hotspots as a module-level `const HOTSPOTS`, matched to stations by **alef-normalised Arabic substring** on the station title, with a positional fallback and a synthesized spread.
- 4 `SHIP_STOPS` percentage pairs.
- Station state `'done' | 'current' | 'locked'`; **only `current` is clickable** (`clickable = isCurrent && !!onStationClick`).
- A `⛵` **emoji** glyph as the ship marker.
- 5 scoped `@keyframes` injected via an inline `<style>` block.
- `prefers-reduced-motion` read live via `matchMedia` + `change` listener; gates ship, pulse and parallax.
- Coordinates applied as **physical** `left`/`top` percentages — deliberately, because the artwork's coordinate space is LTR and must not flip under `dir="rtl"`.

## 1.2 Required improvements

**a. Replace the emoji ship with artwork.**
`⛵` renders differently on every platform and is off-register with the illustration. The map artwork itself contains two drawn ships (slide-02, at roughly 33/13 and 61/43). Extract one to a transparent PNG or trace it to SVG, store as `public/journey/map/ship.svg` (or `.png`), and render it as an `<img>`/inline SVG positioned at the current stop. Keep the existing bob animation and reduced-motion gate.

**b. Extract hotspots and ship stops to configuration.**
Move `HOTSPOTS` and `SHIP_STOPS` out of the component into `src/components/journey/map/mapAnchors.ts` as a typed, exported const:

```ts
export interface MapAnchor {
  /** Station title fragments, alef-normalised, for matching. */
  match: string[];
  /** Percentage from the artwork's LEFT edge. Physical, never flipped. */
  x: number;
  /** Percentage from the artwork's TOP edge. */
  y: number;
  labelSide: 'left' | 'right';
}
```

Keep title-matching as the resolution strategy for now — **this phase does not add database columns.** Extracting to config is what makes a later data-driven upgrade (Phase 8) a small change rather than a rewrite.

**c. Add a submitted / awaiting-review station state.**
Today a station is `done | current | locked`. A station whose steps are all `submitted` but not yet `approved` currently renders as `current`, which reads as "you still have work to do" when the student is actually waiting on their facilitator. Add a fourth state `awaiting` with its own colour, icon and label «قيد المراجعة». Derive it from the existing step submission statuses already present in the payload — **do not add a parallel progress calculation.**

**d. Add an unavailable / empty state.**
Cover three cases that currently render as a blank or broken map:
- The journey has no phases/stations → friendly empty card, not an empty frame.
- A station has no matching anchor → today it gets a synthesized spread position; make that visible in dev and log a warning, rather than silently placing pins in arbitrary spots.
- The artwork fails to load → fall back to the list view with a non-blocking notice.

**e. Accessible tooltips.**
Hover **and focus** open a `StationPreviewCard` — station title, step count, points earned / available, status. Must be reachable by keyboard, dismissible with `Escape`, and announced via `aria-describedby`. Not a `title` attribute (invisible to touch, unstyleable, slow).

**f. «أنت هنا» marker.**
An explicit, always-visible current-position label anchored to the current station — distinct from the ship, which moves along the route. Include it in the accessible name of that station's button.

**g. Legend.**
A compact key for the four states (done / current / awaiting / locked) plus the ship and «أنت هنا». Collapsible on mobile. This is also the accessibility fallback that stops colour being the sole status carrier.

**h. Optional zoom / pan / reset / focus-current controls.**
A small control cluster: `+`, `−`, `⟲ إعادة الضبط`, `⦿ محطتي الحالية`. Constrain pan to the image bounds. On mobile this is what makes the 16:9 artwork usable at 375px. Ship this **behind the existing view toggle** — the map must remain usable if the controls are never touched.

**i. Preserve, without exception:**
- Percentage coordinates and their physical `left`/`top` application, with the existing explanatory comment.
- Current lock semantics — locked stations stay non-navigable. *(Making unlocked non-current stations clickable is a candidate improvement, but it changes navigation behaviour: propose it, do not ship it unilaterally.)*
- RTL: `dir` handling unchanged; numerals stay wrapped in `dir="ltr"`.
- `prefers-reduced-motion`: all new animation (ship travel, zoom transitions, tooltip entry) must be gated by the existing live `matchMedia` listener.

## 1.3 Visual verification — mandatory

Hotspot positions were **eyeballed and never rendered in a browser** (`AUTOMATION_LOG`: "world-map hotspots, compass needle, confetti, RTL layouts are unseen"). Every anchor must be visually confirmed against the artwork at `http://localhost:8080/journey` at 375 / 768 / 1440 px before this phase is considered done, and corrected coordinates written back to `mapAnchors.ts`.

---

# Phase 2 — Unified activity renderer migration

Complete the staged migration that `MASTER-PROMPT-journey-recovery-and-migration.md` began. Its Phase-D deliverable `RECOVERY_REPORT.md` was never produced; `activityRegistry.ts` has **exactly one** entry.

**Adapt the existing components. Do not rewrite them.**

**No database schema changes in this phase.**

## 2.1 The contract (already defined — do not alter)

```ts
export interface ActivityComponentProps<V = Record<string, unknown>> {
  config: Record<string, unknown>;
  value: V;
  status: 'not_started' | 'in_progress' | 'submitted' | 'approved';
  readOnly: boolean;
  onSave: (value: V, opts: { mode: 'draft' | 'submit' }) => Promise<void>;
}

export interface ActivityDefinition<V = unknown> {
  component: ComponentType<ActivityComponentProps<V>>;
  emptyValue: (config: Record<string, unknown>) => V;
}
```

Legacy components today receive `{ step, submission, onRefresh, readOnly }` and call `studentApi.steps.save/submit` directly. Migration replaces that with `value` in / `onSave` out. `ActivityRenderer` already owns the lock gate, celebration, submitted banner and approved grade card — **delete those from each component as you migrate it.**

## 2.2 Per-type checklist (6 steps, all required)

1. Adapt the component to `ActivityComponentProps`; remove its direct `studentApi` calls and its own lock/celebration chrome.
2. Register it in `activityRegistry` with a stable `emptyValue(config)` — a complete empty answer object so the component never null-checks `value`.
3. Add / complete its `ActivityConfig::normalize()` branch so `activity.config` carries everything the component reads.
4. Move validation into `StepContentRequest::rules()` — strict on `/submit`, lenient on `/save` (the request already derives mode from the URL suffix). Delete the corresponding arm from `StepController::validateContent` **and** `validateDraftContent`.
5. Verify end-to-end in a browser: draft → reload → submit → approve → read-only.
6. **Only then** add the type to `MIGRATED_ACTIVITY_TYPES` in `StepViewPage.tsx` and delete its legacy `case`.

**Preserve exactly:** `content_json` shape, both endpoint URLs, approval rules, lock rules.

## 2.3 Migration waves

| Wave | Types | Character | Risk |
|---|---|---|---|
| **A** | `attendance`, `passport`, `badge`, `progress_report`, `nominations_view`, `final_report` | Display-only — no `onSave`, no validation to move. Retires 6 cases at near-zero risk. | Very low |
| **B** | `reflection`, `reflection_ambassador`, `reflection_space` | One `text` field; three near-identical arms collapse into one component. Note `ReflectionStep` currently has **no draft path** — gaining one is a behaviour improvement, verify it with the facilitator flow. | Low |
| **C** | `guided_reading` | Repeating per-category rows. Also fixes the `config_json.prompts` drop (§2.4). | Low |
| **D** | `community_forum` | See Phase 3. | Medium |
| **E** | `compass` | See Phase 5. Carries the legacy-data fix. | Medium-High |
| **F** | `skill_plan` | See Phase 6. Bespoke — answers are not in `content_json`. | High |
| **—** | `assessment`, `assessment_pre`, `assessment_post` | Special: these launch an attempt and navigate away; `SyncAssessmentStepSubmission` writes the submission server-side. Migrate presentation only; **no `onSave`**. Note `assessment_pre`/`assessment_post` currently fall through to `StepController`'s `default` arm and store `null` on manual submit — preserve that, or fix deliberately and test. | Low |

**Final cleanup, only after every wave verifies:** delete the legacy `switch`, delete `MIGRATED_ACTIVITY_TYPES` (a hand-synced second source of truth), remove the duplicated top-level config extras from `StepController@show`, keep `Unsupported` as the fallback.

## 2.4 `ActivityConfig` bugs to fix during the relevant waves

`normalize()` **silently drops keys the loaders actually read**. Harmless only while those loaders bypass `activity.config` — which stops being true the moment the type migrates.

- `guided_reading` — seeded config is `{prompts: [{category_id, prompt_ar}]}`; `normalize` emits only `prompt_ar` and discards `prompts`, which `GuidedReadingCategoryLoader` depends on. **Fix in wave C.**
- `knowledge_map` — seeded `{fields: [...]}` is discarded. Believed harmless (the field list is now fixed in code); **confirm before removing the seeded key.**

## 2.5 Contract-compatibility note

`ActivityConfig::KNOWLEDGE_MAP_CONTEXTS` (server) and `APPLIED_CONTEXTS` (client) are two hand-maintained copies of the same 4-value list `['اجتماعية','تعليمية','مهنية','ذاتية']`. Add a drift-canary test asserting the server literal (§9).

---

# Phase 3 — Community forum polish

**The activity already exists and works.** `CommunityForumStep.tsx` + `CommunityForumContentView.tsx`, seeded as station 3 / step 1, graded 10 upper / 8 lower.

## 3.1 Payload — preserve exactly, byte for byte

```jsonc
{
  "_type": "community_forum",
  "community_expectations": "…",
  "categories": [
    {
      "category_id": 1,
      "name_ar": "المهارات الذهنية",
      "description": "…",
      "uses_in_practical_and_daily_life": "…",
      "impact_on_individual_society": "…"
    }
    // × 4 domains
  ]
}
```

**Do not create a new community-forum schema.** `_type` is written by the server normaliser and must be preserved. The canonical field list lives in `CommunityForumContentView.COMMUNITY_FORUM_FIELDS` — keep it as the single source and import it rather than re-declaring the keys.

## 3.2 Scope of improvement — nothing else

| Improvement | Detail |
|---|---|
| ActivityRenderer integration | Wave D of Phase 2. Drop the component's own `studentApi` calls, lock card and `CelebrationBurst`. |
| Autosave | Use the existing `useAutosaveDraft` unchanged. Demote the manual «حفظ كمسودة» button to secondary — keep it as an escape hatch, do not remove it. |
| Last-saved state | Surface «تم الحفظ تلقائياً» + a timestamp. `updated_at` currently conflates "student typed" with "teacher approved"; until Phase 8 adds `draft_saved_at`, show a relative state without a misleading clock time. |
| Error / retry | Autosave failure is a `role="status" aria-live="polite"` line, **never** a toast. On the 2nd consecutive failure escalate to `toast.error('تعذّر الحفظ التلقائي — احفظ يدوياً')` and re-emphasise the manual button. |
| Unsaved-change protection | `beforeunload` guard while a debounced save is pending; flush on unmount. Not needed once `status === 'submitted'` (the server 422s anyway). |
| Slide-inspired styling | Slides 03 + 04. The palette is already hardcoded (`#4E9A98` outer, `#EFECD6` paper, `#86A15A` header, `#2E4E4E` ink) — extract to `src/lib/journey-palette.ts` and share with the other worksheets. Taped-note header, torn-paper edges, dotted rules — **all CSS, no image overlay.** |
| Responsive | 2×2 domain grid ≥1024px → 1 column <640px. Sticky bottom action bar on mobile. |
| Read-only facilitator rendering | `CommunityForumContentView` already exists; ensure `ActivityRenderer` routes to it for `submitted` and `approved`, and that the teacher review screen uses the same renderer rather than the shape-agnostic key/value dump in `StepDetailSheet`. |
| Validation consistency | Server requires `community_expectations` and **all three fields on every category**, `min:3 max:50000`, `category_id` must `exist`. Mirror those exact bounds client-side with Zod so the student never gets a server-side surprise. `handleFormError` must resolve dotted 422 keys (`categories.0.description`) onto the right card — verify; `SkillPlanStep` needed three separate error maps for exactly this reason. |

---

# Phase 4 — Knowledge map: decision and implementation

## 4.1 Current state

`KnowledgeMapStep.tsx` is the **reference migrated implementation** — the only registry entry, the only autosave consumer, backed by `StepContentRequest::knowledgeMapRules()` and `ActivityConfig`'s fully-specified branch. Graded 15 upper / 8 lower (the highest-value step in the journey). Covered by `tests/Feature/Student/KnowledgeMapStepTest.php` (11 Pest tests).

Payload (8 semantic fields, one skill):

```jsonc
{
  "_type": "knowledge_map",
  "expectations": "…", "skill_id": 3, "skill_name": "…",
  "definition_and_goal": "…", "related_value_id": 42, "related_value": "…",
  "governing_principles": "…", "mature_behaviors": "…",
  "applied_contexts": ["اجتماعية", "تعليمية"],
  "improvement_after_applying": "…"
}
```

Slide-06 is a six-branch mind map around a central «خرائط المعرفة» node. Every branch maps 1:1 onto an existing field. **The semantics are already complete — this is purely a presentation question.**

## 4.2 The two options

| | **Option A — keep the structured worksheet** | **Option B — add `@xyflow/react` as a visual editor** |
|---|---|---|
| **Migration impact** | None. Already migrated; already the reference implementation. | Rebuild the primary input surface of the highest-scoring activity. Re-do its 11 Pest tests' UI assumptions. |
| **Backend compatibility** | Perfect — no change. | Achievable (serialise nodes back to the 8 flat fields), but the graph's own state — node positions, collapse state — has nowhere to live without a `content_json` change and a versioning strategy. |
| **Facilitator review** | Linear, scannable, printable. `KnowledgeMapContentView` already renders it. | A node canvas is hostile to review: facilitators compare many students quickly and need consistent field order. Would need a second linear view built anyway. |
| **Mobile usability** | Good. Stacks to one column. | Poor. Pan/zoom/drag on a 375px viewport for a **text-entry** task is a known-bad pattern. |
| **Existing submissions** | Fully compatible. | Compatible only if the graph is derived from the flat fields on read — which means the graph is a *view*, not a *model*. |
| **Implementation cost** | Low — styling only. | High: canvas, node components, layout, serialisation, mobile fallback, a11y fallback, plus a linear view for facilitators. |
| **Accessibility** | Standard labelled inputs. | React Flow canvases need a full parallel accessible surface. |

## 4.3 Recommendation — **Option A**, with a read-only mind-map view

**Adopt Option A.** Keep the structured worksheet as the input surface and invest the effort in slide-06 styling: the olive centre disc, the six coloured brush-stroke branches, the curved connector arrows — all achievable with CSS and inline SVG.

Then add the slide-06 look where it actually pays: a **non-interactive mind-map rendering for the read-only and approved states**, and for facilitator review. That delivers the visual payoff of the design with none of the editor's cost or risk.

**`@xyflow/react` is not recommended here.** It is already a dependency (used by `JourneyFlow`), so bundle size is not the objection — the objections are mobile usability, facilitator review ergonomics, accessibility burden, and rebuilding the one component that is already correct. React Flow is the right tool for `JourneyFlow`, where the data genuinely *is* a graph. Knowledge map data is a **fixed 8-field taxonomy**, not a graph.

**Hard constraint either way:** do not change `content_json` unless a backward-compatible versioning strategy (`_schema_version`, read-time upcasting, and a verified rollback) is written down and approved first.

---

# Phase 5 — Compass polish and legacy compatibility

## 5.1 Current state

`CompassStep.tsx` (two-part worksheet) + `CompassContentView.tsx` + `SkillCompassRose.tsx` (inline SVG, animated needle, 4 domains at bearings 0/90/180/270). Graded 10 upper / 7 lower. Feeds passport issuance: `CheckPassportEligibility` resolves the student's domain from `content_json.chosen_category_id`, falling back to `TopCategoryResolver`.

Current payload — **preserve for all new submissions:**

```jsonc
{
  "_type": "compass",
  "top_performing_categories": [{ "id": 1, "name": "المهارات الذهنية" }],
  "skills_drawn_to":          [{ "id": 3, "name": "…" }],
  "skills_actually_applied":  [{ "id": 3, "name": "…" }],
  "skills_with_impact":       [{ "id": 5, "name": "…" }],
  "chosen_category_id": 2, "chosen_category_name": "المهارات الرقمية",
  "chosen_path": { "id": 42, "name": "…" },
  "chosen_role": { "id": 55, "name": "…" },
  "top_category_id": 2
}
```

## 5.2 ⚠️ Legacy submissions render as empty — the highest-severity item in this backlog

Submissions saved under the pre-merge schema `{ skills: [...], chosen_category_id }` have **no** `top_performing_categories` / `skills_drawn_to` / `skills_actually_applied` / `skills_with_impact`. `CompassContentView` renders «—» for all four. A student's approved, graded work displays as blank. `AUTOMATION_LOG` flags this as unresolved and production-blocking.

### Recommended fix: **read-time legacy adapter** (not a data migration)

```php
// App\Domain\Journey\Compass\LegacyCompassAdapter
public static function upcast(?array $content): ?array
```

Detect the legacy shape (`isset($content['skills']) && !isset($content['top_performing_categories'])`), map `skills[]` onto `skills_drawn_to` / `skills_actually_applied` as the old semantics allow, derive `top_performing_categories` from `chosen_category_id`, and stamp `_legacy: true` so the UI can show «تم تسجيل هذا النشاط بنموذج سابق» rather than pretending the missing fields were answered.

**Why an adapter over a migration:**
- Non-destructive and instantly reversible — no write to student answer data.
- This repo has **no `.env.testing`**; `--env=testing` falls back to `.env` and hits the **development database**. Any data migration here is high-consequence.
- The old and new shapes are not losslessly equivalent. A migration would have to *invent* values for three fields; an adapter can honestly mark them absent.

Apply the adapter at every read point: `StepController@show`, `StepController@submission`, `Teacher\SubmissionController@show`, `StudentJourneyProgress::stepRow`.

**An optional backfill migration may follow later**, once the adapter has proven the mapping in production — but only additively, only with a database dump taken first, and only with a working `down()`.

**Non-negotiable:** never silently render an old submission as empty. If the adapter cannot map a field, label it «غير مسجّل في النموذج السابق».

**Sequencing:** this fix lands **before** wave E ships.

## 5.3 Other required work

- **Migrate to `ActivityRenderer`** (wave E).
- **Server-authoritative data.** `top_skills`, `compass.categories`, `compass.top_category_id`, `skills[]` and `career_paths[]` all come from the server. The component pre-selects the measured top domain when nothing is saved — keep that. **Never compute or infer a score client-side.**
- **Visualisation + responsive.** Reuse `SkillCompassRose` for the slide-07 intro. Part B currently maximises the chosen domain card while the other three collapse to a `w-24` rail — verify that at 375px; a collapsed rail is likely unusable there and should stack instead.
- **Compass artwork, decoratively only.** `public/journey/compass.png` (996 KB) is currently unreferenced and is **byte-identical** to `slide-10.png`. Use one copy as the decorative backdrop of the result card and delete the duplicate (§7).
- **Accessible textual result summary.** The animated needle conveys the outcome visually only. Add a `role="status"` sentence: «مجالك الأقوى: المهارات الرقمية — المسار: مطور تطبيقات — الدور: مبتكر رقمي». This is also the slide-10 result card.

## 5.4 Design conflict — ✅ RESOLVED: option (i) approved

> **Approved decision.** Keep the shipped single-domain behaviour: the student selects
> exactly one skill domain, then one future path and one role under that domain.
> `chosen_category_id`, `chosen_path` and `chosen_role` are preserved and the compass
> `content_json` schema does **not** change. Path and role are **not** collected
> independently for all four domains. The UI is restyled later to show four domain
> cards with the three unselected ones dimmed.

The original analysis is retained below for context.

Slide-09 shows **four** domain cards, each with two dropdowns («قائمتان منسدلتان … اختيار واحد فقط»). The shipped component has the student choose **one** domain, then a path + role within it, and `content_json` carries a single `chosen_category_id`.

- **(i) Keep shipped behaviour**, restyle Part B to *look* like slide-09 with the three unchosen cards visibly dimmed. **No schema change. Recommended** — passport issuance requires exactly one domain.
- **(ii) Follow the artwork literally** — collect path + role for all four domains. Requires a `content_json` change, a versioning strategy, a migration, and a new rule for which domain the passport uses.

**Recommend (i).** Confirm before wave E.

---

# Phase 6 — Skill plan and future path

## 6.1 Why this one is different

`SkillPlanStep` **does not use `content_json` for answers.** Sections and works are first-class rows:

- `plans` — `unique(activity_id, student_id)`, links `journey_id`, `assessment_attempt_id`, `step_submission_id`
- `plan_sections` — `item_type ENUM('strengths_point','fields_of_development','goals_selection','followup_activities','followup_challenges','followup_future_steps','guidelines')`, `description`, `order`
- `plan_works` — `category_id`, `skill_id`, `goal`, `activity`, `period`, `support`, `indicator`, `order`

Managed by **6 dedicated CRUD endpoints** (`POST/PUT/DELETE .../plan/sections`, `.../plan/works`), each followed by `onRefresh()`. Submit posts an **empty body**: `studentApi.steps.submit(step.id, {})`. Server-side, `validateSkillPlanSubmit` validates the *graph* (≥1 `strengths_point`, ≥1 `fields_of_development`, ≥1 `plan_works`) and stores only `{"_type": "skill_plan"}`.

`SkillPlanLoader::load()` is **side-effecting** — it `firstOrCreate`s the `Plan` and the `StepSubmission` and backfills FKs.

**Do not convert this blindly to plain `content_json`.** It would destroy the structured data, break `Admin\SkillPlanController` (4 endpoints), and lose the assessment linkage.

## 6.2 How to wrap CRUD inside `ActivityRenderer`

The `ActivityComponentProps` contract assumes `value` in / `onSave` out. Skill plan needs an escape hatch. Extend the contract **additively** — do not change it for the other 15 types:

```ts
export interface ActivityDefinition<V = unknown> {
  component: ComponentType<ActivityComponentProps<V>>;
  emptyValue: (config: Record<string, unknown>) => V;
  /** Opt-out: this type persists through its own endpoints; `value` is read-only projection. */
  externallyPersisted?: boolean;
  /** Called after the component mutates external state, to refetch. */
  onExternalChange?: () => void;
}
```

- `externallyPersisted: true` for `skill_plan`.
- `ActivityRenderer` then: does **not** wire autosave, does **not** treat `value` as the submit payload, and passes a `refresh` callback so section/work CRUD can re-pull.
- `value` becomes a read-only projection of the plan graph (from the existing `plan` / `assessment_summary` / `plan_options` payload) so the component still gets a uniform prop shape.

## 6.3 Draft / save / submit semantics

| Operation | Behaviour |
|---|---|
| Draft | **There is no draft.** Every section/work CRUD call is an immediate, atomic persist. `useAutosaveDraft` must **not** be wired. The `save` endpoint for this type stores only `{"_type":"skill_plan"}` — calling it changes `status` to `in_progress` and nothing else. |
| "Last saved" | Per-row: show a brief confirmation on each successful CRUD call. Do not display a global autosave hint — it would be a lie. |
| Submit | Unchanged: `POST /student/journey/steps/{step}/submit` with an **empty body**. Server validates the graph. |
| Validation errors | Server returns 422 keyed to the graph, not to form fields, and dialogs are closed at submit time. The existing three-map approach (`sectionErrors`, `workErrors`, `submitErrors`) is a correct response to that — **preserve it**, don't "simplify" it away. |
| Deletes | Currently `window.confirm`. Replace with the shadcn `AlertDialog` for consistency and RTL correctness. |

## 6.4 Facilitator read-only rendering

`Teacher\SubmissionController@show` already returns `plan_payload: {plan, assessment_summary, plan_options}`. Build a `SkillPlanContentView` mirroring the other three `*ContentView` components, and use it for `submitted` / `approved` on both the student and teacher sides. Read-only means CRUD controls are **absent**, not merely disabled.

## 6.5 Future-path artwork

Slide-09 is the visual reference for the **compass** Part B (Phase 5), not for skill plan. If a shared card treatment is wanted, extract a `DomainCard` component used by both — but skill plan's own layout is driven by `plan_sections.item_type`, which has no slide equivalent. **Use the artwork as styling reference only; invent no new fields to match it.**

---

# Phase 7 — Artwork integration

**Static images are never editable form controls.** `activityHotspots.ts` describes an `ImageActivity` that positions `<textarea>`s over a slide PNG at percentage coordinates. It was never built, `getActivitySheet()` has **zero callers**, and its single box is marked `⚠️ PLACEHOLDER BOX`. It is incompatible with this brief, with responsive layout and with screen readers.

**Action:** delete `src/components/journey/activityHotspots.ts` and `src/pages/dev/HotspotEditorPage.tsx`, and remove the lazy `/dev/hotspot-editor` route from `App.tsx`.

## 7.1 Slide → component → role

| Slide | Component | Role at runtime |
|---|---|---|
| 01 | `JourneyPage.tsx:473` (loading), `tourContent.ts:138` | **Loading artwork** + onboarding illustration. Served as `worldmap-title.png`. |
| 02 | `JourneyWorldMap.tsx:186` | **Functional map background** — the only slide whose geometry is load-bearing. Served as `worldmap-phases.png`. |
| 03 | `CommunityForumStep` | **Background reference** — palette/layout source. Not loaded at runtime. |
| 04 | `CommunityForumStep` | **Background reference** — 4-domain grid. Not loaded at runtime. |
| 05 | `KnowledgeMapStep` | **Background reference** — expectations panel. Not loaded at runtime. |
| 06 | `KnowledgeMapStep` / read-only mind-map view | **Background reference**, and the model for the Phase-4 read-only rendering. Not loaded at runtime. |
| 07 | `SkillCompassRose` / compass intro | **Activity introduction** — decorative header illustration. Candidate for runtime use. |
| 08 | `CompassStep` Part A | **Background reference** — 4 bubbles. Not loaded at runtime. |
| 09 | `CompassStep` Part B | **Background reference** — 4 domain cards. Not loaded at runtime. |
| 10 | `CompassContentView` result card | **Decorative illustration** — compass photo behind the result. Candidate for runtime use. |

Slides 03–06, 08, 09 are **not used at runtime.** They stay in the repo as design reference; components reproduce them natively.

## 7.2 Duplicate and oversized assets — measured

`public/journey/` totals **7.0 MB**.

| Finding | Detail | Action |
|---|---|---|
| **Byte-identical duplicate** | `public/journey/compass.png` ≡ `public/journey/rhla-almuathir/slide-10.png` (md5 `277d16b6…`), **996 KB each** | Keep one. `compass.png` is currently unreferenced; prefer the `rhla-almuathir` copy and delete `compass.png`, or repoint. **Saves 996 KB.** |
| **Byte-identical duplicate** | `public/journey/map/worldmap-title.png` ≡ `public/journey/rhla-almuathir/slide-01.png` (md5 `a907a5eb…`), **448 KB each** | Keep `worldmap-title.png` (referenced twice); delete the slide-01 copy or symlink. **Saves 448 KB.** |
| **Not duplicates** | The `public/journey/rhla-almuathir/*` files differ in hash from `converted_output/images_رحلة_المؤثر/*`. They were separately derived/re-encoded — **do not assume they are copies** and do not "deduplicate" across those directories. | No action |
| **Oversized** | `worldmap-phases.png` 977 KB · `slide-10/compass` 996 KB · `slide-02` 854 KB | Compress (§7.3) |
| **Unused at runtime** | slides 03, 04, 05, 06, 08, 09 (**2.06 MB**) | They are design reference. Either move out of `public/` into `docs/moather-mahary/design-reference/`, or accept the cost — they are not fetched by the browser, only shipped in the build output. **Recommend moving.** |

Removing both duplicates and relocating the six reference-only slides takes the runtime `public/journey/` payload from 7.0 MB to roughly **2.5 MB**.

## 7.3 Format guidance

| Asset | Keep raster / convert | Reasoning |
|---|---|---|
| `worldmap-phases.png`, `worldmap-title.png` | **Raster.** Add `.webp` alongside with a `<picture>` fallback. | Complex illustrated artwork with many gradients. WebP typically saves 60–70% here at visually identical quality. |
| slide-10 / compass photo | **Raster.** Convert to WebP or JPEG. | It is a **photograph**, not vector art. PNG is the wrong container — this alone should drop ~996 KB to well under 200 KB. |
| Ship marker (Phase 1a) | **SVG, if traceable** | Small, flat-colour, few paths. |
| Domain icons | Already `lucide-react` SVG components | No change |
| Slides 03–09 | **Raster**, as design reference only | Not served |

**Convert to SVG only where original vector artwork exists.** Auto-tracing these illustrations would produce enormous path data and visible artefacts — worse than the PNG on every axis. The source `.pptx` files under `docs/journey/` may contain the original vectors; check there before tracing anything.

## 7.4 Proposed typed asset manifest

Create `src/components/journey/journeyAssets.ts`. **Reference the existing files; do not copy or duplicate anything already correctly stored under `public/journey/`.**

```ts
export type AssetRole =
  | 'map-background'      // geometry is load-bearing
  | 'loading-artwork'
  | 'activity-intro'
  | 'decorative'
  | 'design-reference';   // not served at runtime

export interface JourneyAsset {
  src: string;            // absolute path under /public
  role: AssetRole;
  /** Arabic alt text; null for purely decorative assets (alt=""). */
  alt: string | null;
  aspectRatio: string;
  /** Present when a compressed variant exists. */
  webp?: string;
}

export const journeyAssets = {
  mapPhases:  { src: '/journey/map/worldmap-phases.png', role: 'map-background',  alt: 'خريطة رحلة المؤثر المهاري', aspectRatio: '16 / 9' },
  mapTitle:   { src: '/journey/map/worldmap-title.png',  role: 'loading-artwork', alt: null, aspectRatio: '16 / 9' },
  compassArt: { src: '/journey/rhla-almuathir/slide-10.png', role: 'decorative',  alt: null, aspectRatio: '16 / 9' },
  compassIntro:{ src: '/journey/rhla-almuathir/slide-07.png', role: 'activity-intro', alt: 'البوصلة المهارية', aspectRatio: '16 / 9' },
} as const satisfies Record<string, JourneyAsset>;
```

This replaces `JOURNEY_SLIDES` from the deleted `activityHotspots.ts` and gives every runtime image a declared role, alt text and aspect ratio.

---

# Phase 8 — Admin configuration

**Audit before proposing. Do not create a new admin journey system.**

## 8.1 What the Journey Editor already does

Existing admin surface: `JourneyEditorPage.tsx`, `JourneysPage.tsx`, `JourneyMapPage.tsx`, `JourneyOverviewPage.tsx`, `StepListPage.tsx`, `ActivitiesPage.tsx`, plus `SkillPlansPage.tsx`.

`StepListPage.tsx` **already has a per-type `config_json` editor** driven by a `buildConfigJson(form)` switch. It currently reads and writes:

| Key | Types |
|---|---|
| `prompt_ar`, `prompt_en` | `reflection_space`, `skill_plan` |
| `assessment_id`, `assessment_type` | `assessment_pre`, `assessment_post` |
| `subtype` | `reflection` |
| `top_skills_count` | `compass` |
| `facilitator_options_ar` | any type with `approval_indicator === 'facilitator_dropdown'` |

Full CRUD + reorder already exists for journeys, phases, stations, steps and phase-level activities.

## 8.2 Genuine gaps — only add UI the backend and components actually support

| Config key | Type | Backend support | Component reads it | Add UI? |
|---|---|---|---|---|
| `intro_ar` | `knowledge_map` | ✅ `ActivityConfig` normalises it with a long Arabic default | ✅ `KnowledgeMapStep` | **Yes** — a facilitator cannot currently change the intro text |
| `require_related_value` | `knowledge_map` | ✅ normalised, defaults `false` | ✅ | **Yes** — a simple switch |
| `applied_contexts` | `knowledge_map` | ✅ normalised | ✅ | **No.** The 4 values are a fixed taxonomy mirrored in both codebases (§2.5). Exposing them invites drift. |
| `prompts[]` | `guided_reading` | ⚠️ read by `GuidedReadingCategoryLoader` but **dropped by `ActivityConfig::normalize`** | ✅ | **Yes, but only after the §2.4 fix lands in wave C.** Per-category prompt rows. |
| `fields` | `community_forum` | ⚠️ normalised but the field list is now fixed in code | ❌ ignored by the component | **No.** Would create a control that does nothing. |
| `map_x` / `map_y` | station | ❌ columns do not exist | ❌ | **Only if** Phase 1b is promoted to data-driven anchors. Requires a migration — see below. |

## 8.3 The one candidate database change — ⛔ DEFERRED

> **Approved decision: do not implement T24 now.** The current artwork is stable, so
> config-file anchors are sufficient. Map anchors remain frontend configuration in
> `src/components/journey/map/mapAnchors.ts`. Do **not** add `map_x`/`map_y` columns
> and do **not** create migrations for map anchors. Revisit only if the artwork
> changes or facilitators ask to reposition pins themselves.

The original analysis is retained below for context.

Phase 1 deliberately keeps anchors in a config file. **If** stakeholders want facilitator-editable map positions, the additive change is:

```php
Schema::table('journey_stations', fn (Blueprint $t) => $t
    ->decimal('map_x', 5, 2)->nullable()->after('order'));   // 0–100, % from artwork LEFT
// + map_y, + journey_phases.map_label_x / map_label_y
```

Nullable, with the `mapAnchors.ts` config as fallback, so behaviour is identical until an admin sets a value. Serialisers to update: `Student\JourneyController@index`, `BuildsJourneyMap::journeyMapPayload`, `StudentJourneyProgress::build` — **three independent serialisers**, all must be updated together.

**This is a stakeholder decision, not a technical one.** If the artwork is stable, config-file anchors are sufficient and this change should be skipped.

---

# Phase 9 — Integration and QA

Nothing in this feature area has ever been rendered in a browser (`AUTOMATION_LOG`: map hotspots, compass needle, confetti and RTL layouts are all **unseen**). Browser verification is not optional.

## 9.1 Browser verification matrix

Run at `http://localhost:8080/journey`.

| # | Scenario | Pass criteria |
|---|---|---|
| 1 | Map view | Every station pin sits on its intended landmark; ship at the current stop; «أنت هنا» visible; legend correct |
| 2 | Flow view | React Flow renders; travelled/arriving/ahead edge styling correct; no overlap |
| 3 | List view | Phases → stations → steps; scroll-to-current fires |
| 4 | Each activity (×16) | Renders through `ActivityRenderer`; draft → reload → values restored → submit → read-only |
| 5 | Submitted state | Inputs non-editable; «قيد المراجعة»; `save` returns 422 and is surfaced, not swallowed |
| 6 | Approved state | Grade card + teacher note; no editable control anywhere |
| 7 | Locked state | Lock card names the prerequisite; direct URL access blocked; **map and step page agree** (§9.3) |
| 8 | Mobile 375px | No horizontal scroll; map usable or list default; sticky action bars reachable |
| 9 | RTL | No numeral reversal, no mirrored map, no clipped Arabic, `dir="ltr"` on every numeric |
| 10 | Reduced motion | `prefers-reduced-motion: reduce` → no parallax, no needle spin, no confetti, no ship travel |
| 11 | **Legacy compass submission** | An old `{skills:[…]}` row renders with real content and a «نموذج سابق» notice — **never blank** |
| 12 | Keyboard only | Map anchors traversable; every worksheet completable without a mouse |

## 9.2 Gate commands

```bash
# Frontend — the ONLY correct typecheck (baseline: 32 errors)
npx tsc -p tsconfig.app.json --noEmit
npm run build
npm run lint

# Backend — targeted suites that must stay green
cd backend && php artisan test --filter=MoatherMaharyTest
cd backend && php artisan test tests/Feature/Student/KnowledgeMapStepTest.php

# Full suite: baseline 212 failed / 101 passed — diff only, do not fix unrelated failures
cd backend && php artisan test
```

## 9.3 Regression tests worth adding

- **Lock parity.** `StepLockResolver::isLocked` resets its `$prevStepApproved` chain per phase; the inline duplicate in `Student\JourneyController@index` carries it **across** phases via closure capture. The two disagree at every phase boundary — the map can show a step unlocked that the step page then refuses to open. Assert both agree for every step. *(Fix by converging on `StepLockResolver` — do **not** add a third implementation.)*
- **Config drift canary.** Assert `ActivityConfig::KNOWLEDGE_MAP_CONTEXTS === ['اجتماعية','تعليمية','مهنية','ذاتية']`.
- **Legacy compass adapter.** Feed a real legacy row through the adapter and assert no field renders empty.
- **Per-type payload round-trip.** For each migrated type: `save` → read back → `submit` → `content_json` byte-identical to what was sent.

## 9.4 Known issues observed but **out of scope**

Record; do not fix as part of this backlog unless separately approved.

- `CheckPassportEligibility` is dispatched from exactly one place (`Teacher\SubmissionController@approve`). `AttendanceController@store`, `CommunityController@bulkApprove` and `SyncAssessmentStepSubmission::applySync` all approve steps without it — a student whose final approval arrives via those paths has their passport silently withheld.
- `SubmissionController@revise` sets `status='in_progress'` without clearing `grade_awarded` / `approved_by` / `approved_at`. Latent, currently harmless (every sum filters on `status='approved'`).
- `steps.board` / `steps.createPost` / `posts.*` exist in `studentApiService` with no student-side caller. **Do not delete the `GroupPost` backend** — still used by `nominations_view` and teacher tools.
- `JourneyRoadmap.tsx` (486 lines) appears superseded by `JourneyFlow`, but is flagged as shared with `admin/JourneyMapPage`. **Verify before touching. Not in scope.**

---

# Constraints — binding on all phases

1. Do not rewrite working features.
2. Do not change route names. `POST /student/journey/steps/{step}/save` and `/submit` are the contract.
3. Do not add parallel progress or locking logic. Converge on `StepLockResolver`; never add a third implementation.
4. Do not trust frontend-calculated scores. Points are always `SUM(grade_awarded) WHERE status='approved'`, server-side.
5. Do not change existing `content_json` keys without an explicit versioned compatibility strategy.
6. Do not remove the legacy renderer until each type is individually migrated **and browser-verified**.
7. Do not fix unrelated test-baseline failures.
8. Do not use static images as editable form controls.
9. Do not run destructive database commands — no `migrate:fresh`, no `db:wipe`, no raw `DROP`. There is no `.env.testing`; `--env=testing` hits the **development** database.
10. Preserve Arabic RTL, the existing artwork and the current visual identity throughout.

---

# Ordered task table

Priority: **P0** blocking · **P1** high · **P2** medium · **P3** optional.
Risk: likelihood × blast radius if it goes wrong.

| ID | Priority | Task | Frontend files | Backend files | Depends on | Acceptance criteria | Testing commands | Risk | DB? |
|---|---|---|---|---|---|---|---|---|---|
| **T00** ✅ | P0 | Verify + record baselines; tag `journey-backlog-baseline`; write the 4 gate numbers into `AUTOMATION_LOG.md` | — | — | — | Branch, commit, clean tree and 4 gate baselines recorded with date | all of §9.2 | None | No |
| **T01** ✅ | P0 | Fix legacy compass rendering via `LegacyCompassAdapter` | `CompassContentView.tsx` | `Domain/Journey/Compass/LegacyCompassAdapter.php`, `Student/StepController.php`, `Teacher/SubmissionController.php`, `StudentJourneyProgress.php` | T00 | An old `{skills:[…]}` row renders real content + «نموذج سابق»; never blank | `php artisan test --filter=Compass` + browser #11 | **High** | No |
| **T02** ✅ | P0 | Converge lock logic onto `StepLockResolver`; delete the inline duplicate | — | `Student/JourneyController.php`, `StepLockResolver.php` | T00 | Map and step page agree on every step's lock state across phase boundaries | new parity test + browser #7 | **High** | No |
| **T03** ✅ | P1 | Extract hotspots + ship stops to `map/mapAnchors.ts` | `JourneyWorldMap.tsx`, `map/mapAnchors.ts`, `map/mapAssets.ts`, `map/mapAnchors.test.ts` | — | T00 | **Met** — pixel-diffed before/after at 4 viewports; only the animating ship differed (≤0.034% of pixels, all inside one 60×60px box) | `npx tsc -p tsconfig.app.json --noEmit`, `npx vitest run` | Low | No |
| **T04** ✅ | P1 | **Visually verify and correct every hotspot** at 4 breakpoints | `map/mapAnchors.ts`, `JourneyWorldMap.tsx` | — | T03 | **Met** — verified in a real browser at 1440×900 / 1366×768 / 768×1024 / 390×844 against live data; all 4 pins re-placed, all 4 ship stops moved onto water, all 16 labels measured inside the frame; artwork not mirrored. Residuals in §15 of the Phase 1 report | Playwright at the 4 viewports; DOM read-back | Low | No |
| **T05** ✅ | P1 | Replace emoji ship with extracted artwork | `JourneyWorldMap.tsx`, `map/mapAssets.ts`, `public/journey/map/journey-ship.svg` | — | T03 | **Met** — the deck's own `image8.svg` (the vector the map is built from), water blob removed, 19.9 KB; bob, reduced-motion, `pointer-events:none` and `alt=""` all verified off the live DOM | Playwright DOM read-back, both motion modes | Low | No |
| **T06** ✅ | P1 | Add `awaiting` station state + empty/unavailable states | `map/mapStationState.ts`, `map/mapStateStyles.ts`, `map/mapStationState.test.ts`, `JourneyWorldMap.tsx` | — | T03 | **Met** — a submitted-but-unapproved station now reads «قيد مراجعة الميسّر» with a clock, never a padlock (2 regression tests + photographed at 4 viewports); empty journey and image-load failure each render an Arabic card with a list escape hatch, and the failure case drops the whole overlay so no invisible hotspot survives | `npx vitest run` (38 new tests), Playwright scenarios 3, 5, 6, 7 | Low | No |
| **T07** ✅ | P1 | Accessible previews, «أنت هنا», legend, keyboard nav | `map/JourneyMapAnchor.tsx`, `map/StationPreviewCard.tsx`, `map/JourneyMapLegend.tsx`, `JourneyWorldMap.tsx`, `pages/student/JourneyPage.tsx` | — | T03 | **Met** — every station is a tabbable `<button>` (`aria-disabled`, never `disabled`), focus opens its `aria-describedby` preview, `Escape` closes it without moving focus, focus ring measured on all 4; all 16 preview cards measured inside the frame in both card shapes; legend carries icon + text for all 7 marks, collapsed on mobile; colour is never the sole status carrier | Playwright keyboard walk + card measurement at the 4 viewports, both motion modes | Low | No |
| **T08** ⛔ | P3 | *(DEFERRED — approved; T07 made the map keyboard- and screen-reader-usable without magnification)* Optional zoom / pan / reset / focus-current | `JourneyWorldMap.tsx` | — | T04, T07 | Pan constrained to bounds; map fully usable if controls untouched | browser #1, #8 | Low | No |
| **T09** ✅ | P1 | Harden `useAutosaveDraft`: dirty tracking, single-flight queue, manual flush/retry, stale-result protection, submit-race cancellation, beforeunload warning | `hooks/useAutosaveDraft.ts`, `KnowledgeMapStep.tsx`, `useAutosaveDraft.test.tsx` | — | T00 | **Met** — initial value suppressed; duplicate successful saves suppressed; edits during active save queue latest; stale requests cannot mark newer content saved; `saveNow`, `retry`, failure count, `lastSavedAt`, dirty-only unload warning and no state update after unmount are covered; KnowledgeMap cancels pending drafts before submit and submits latest content | `npx tsc -p tsconfig.app.json --noEmit`, `npm run build`, `npm run test`, `npm run lint` | Medium | No |
| **T10** | P2 | Extract `lib/journey-palette.ts`; add `WorksheetShell`, `FieldProgress`, `AutosaveHint`, `DomainCard` | `lib/journey-palette.ts`, `journey/*.tsx` | — | T00 | No visual change to already-styled steps | `npx tsc -p tsconfig.app.json --noEmit` | Low | No |
| **T11** ✅ | P1 | **Wave A** — migrate 6 display-only types | `activityRegistry.ts`, `StepViewPage.tsx`, 5 step components, `activityRegistry.test.tsx` | `ActivityConfig.php`, `WaveAActivityContractTest.php` | T00 | **Met** — 6 legacy cases deleted; all six browser-verified at 1366×768 and 390×844 with two controls proving ActivityRenderer is the path; passport/badge told apart by `config.document_kind`, never by type or route; `MIGRATED_ACTIVITY_TYPES` replaced by a registry read; one deliberate fix — attendance no longer prints a second grade card | 18 frontend + 11 backend tests, browser #4 ×14 scenarios | Low | No |
| **T12** ✅ | P1 | **Wave B** — 3 reflection types | `ReflectionStep.tsx`, `ReflectionSpaceStep.tsx`, `activityRegistry.ts`, `StepViewPage.tsx` | `ActivityConfig.php`, `StepContentRequest.php`, `StepController.php` | T09, T11 | **Met** — `reflection`, `reflection_ambassador`, and `reflection_space` resolve from the registry; `reflection` with `subtype=space` still renders the Markdown space UI; autosave draft/retry/submit cancellation verified; `content_json` remains `{ text, _type }`; submitted/approved rows render read-only through `ActivityRenderer` | 28 focused frontend registry/reflection tests, 9 backend reflection tests, browser pass at 1366x768 and 390x844 | Low | No |
| **T13** | P1 | **Wave C** — `guided_reading` + fix the `prompts` config drop | `GuidedReadingStep.tsx`, `activityRegistry.ts`, `StepViewPage.tsx` | `ActivityConfig.php`, `StepContentRequest.php`, `StepController.php` | T12 | Per-category prompts survive `normalize()`; round-trip byte-identical | `php artisan test --filter=GuidedReading` + browser #4 | Medium | No |
| **T14** | P1 | **Wave D** — `community_forum` + autosave + slide styling + responsive | `CommunityForumStep.tsx`, `CommunityForumContentView.tsx`, `activityRegistry.ts`, `StepViewPage.tsx` | `ActivityConfig.php`, `StepContentRequest.php`, `StepController.php` | T09, T10, T13 | All 7 payload keys preserved exactly; Zod bounds match server; dotted 422 keys land on the right card | `php artisan test --filter=CommunityForum` + browser #4, #8, #9 | Medium | No |
| **T15** ✅ | P0 | Decide §5.4 slide-09 shape (recommend option (i)) | — | — | T00 | Written decision recorded in this document | — | — | No |
| **T16** | P1 | **Wave E** — `compass` + result card + accessible summary | `CompassStep.tsx`, `CompassContentView.tsx`, `SkillCompassRose.tsx`, `activityRegistry.ts`, `StepViewPage.tsx` | `ActivityConfig.php`, `StepContentRequest.php`, `StepController.php` | **T01**, T15, T14 | New payload unchanged; legacy rows still render; `role="status"` summary present | `php artisan test --filter=Compass` + browser #4, #11 | **High** | No |
| **T17** | P2 | **Wave F** — `skill_plan` via `externallyPersisted` opt-out + `SkillPlanContentView` | `SkillPlanStep.tsx`, `SkillPlanContentView.tsx`, `activityRegistry.ts`, `StepViewPage.tsx` | `StepController.php` | T16 | 6 CRUD endpoints unchanged; submit still sends `{}`; no autosave wired; 3 error maps preserved | `php artisan test --filter=SkillPlan` + browser #4, #6 | **High** | No |
| **T18** | P1 | Final cleanup — delete legacy `switch`, `MIGRATED_ACTIVITY_TYPES`, duplicated config extras | `StepViewPage.tsx` | `StepController.php` | T11–T17 all verified | `Unsupported` remains the only fallback; all 16 types render via registry | full §9.2 + browser #4 ×16 | Medium | No |
| **T19** | P2 | **Phase 4** — slide-06 styling + read-only mind-map view (Option A) | `KnowledgeMapStep.tsx`, `KnowledgeMapContentView.tsx` | — | T10 | 8 fields and payload unchanged; 11 existing Pest tests stay green | `php artisan test tests/Feature/Student/KnowledgeMapStepTest.php` | Low | No |
| **T20** | P2 | **Phase 7** — delete `activityHotspots.ts` + `HotspotEditorPage`; add `journeyAssets.ts` | `activityHotspots.ts` (del), `pages/dev/HotspotEditorPage.tsx` (del), `App.tsx`, `journey/journeyAssets.ts` | — | T00 | No dangling imports; `/dev/hotspot-editor` route gone | `npx tsc -p tsconfig.app.json --noEmit && npm run build` | Low | No |
| **T21** | P2 | Deduplicate + compress artwork (~4.5 MB saved) | `public/journey/*`, `journeyAssets.ts` | — | T20 | Both byte-identical duplicates removed; WebP variants with `<picture>` fallback; no broken image | `npm run build` + browser #1 | Low | No |
| **T22** | P3 | Admin config UI for `knowledge_map.intro_ar` + `require_related_value` | `StepListPage.tsx` | `Admin/JourneyStepController.php` | T19 | Values persist and reach the component; no control that does nothing | `php artisan test --filter=JourneyStep` | Low | No |
| **T23** | P3 | Admin config UI for `guided_reading.prompts[]` | `StepListPage.tsx` | `Admin/JourneyStepController.php` | **T13** | Per-category prompts persist and survive `normalize()` | `php artisan test --filter=GuidedReading` | Low | No |
| **T24** ⛔ | P3 | *(DEFERRED — artwork stable; anchors stay in `mapAnchors.ts`, no DB columns)* Data-driven map anchors | `JourneyWorldMap.tsx`, `map/useMapAnchors.ts`, `types/journey.ts`, `JourneyMapPage.tsx` | 2 migrations, `JourneyStation.php`, `JourneyPhase.php`, `Student/JourneyController.php`, `BuildsJourneyMap.php`, `StudentJourneyProgress.php`, 2 admin controllers, `JourneySeeder.php` | T04, T08 | Nullable columns; config fallback keeps behaviour identical until set; **all three serialisers** updated; `down()` tested | `php artisan migrate --pretend`, `migrate:rollback --step=1`, browser #1 | **High** | **Yes** |
| **T25** | P0 | Full browser QA matrix (§9.1) + gate diff vs baseline | — | — | T18 | 12/12 scenarios pass; zero new errors vs the T00 baselines | full §9.2 | Medium | No |
| **T26** | P2 | Write `RECOVERY_REPORT.md` — the never-produced deliverable | — | — | T25 | Documents which types migrated, what changed, what remains | — | None | No |

**T24 is the only task in this backlog that requires a database change**, and it is optional and stakeholder-gated.

---

## Sequencing summary

```
T00 ──┬─ T01 ─────────────────────────────┐         (P0 correctness)
      ├─ T02                              │
      ├─ T03 ─ T04 ─┬─ T05                │
      │             ├─ T06                │         (Phase 1 map)
      │             ├─ T07 ─ T08          │
      ├─ T09 ─┐                           │
      ├─ T10 ─┤                           │
      ├─ T15 ─────────────────────────────┤
      └─ T11 ─ T12 ─ T13 ─ T14 ─ T16 ─ T17 ─ T18 ─ T25 ─ T26
                       │      │
                    T23 ◄─────┘
      T19 ─ T22
      T20 ─ T21
      T04, T08 ─ T24  (optional, DB)
```
