# MASTER PROMPT — Student celebrations & «الاحتفاءات» experience (run order + shared context)

> Index for four Claude Code prompts that build the student's **celebration + achievements experience** on
> top of the working passport/badge pipeline. Run each file **in order**, one Claude Code session per file,
> verifying (`php artisan test`, `vendor/bin/pint`, `composer analyze`, `npm run build`, ESLint) before the
> next. Repo root: `D:\Projects\Devolopment\bis.socitiesskill`.

## What we're building (from the client's request)

- **Home + a new «الاحتفاءات» page** that surface the جواز المعرفة and شارة المؤثر with celebration,
  every completed activity with encouraging messages, points, progress, the teacher's name, activity
  counts, grade out of 100, and a progress‑over‑days chart — with download for both artifacts.
- **Identity in the top bar:** the role line under the name becomes **«جواز المعرفة»** (passport) or
  **«المؤثر المهاري»** (badge); the passport and/or badge image show in the header; the **header + sidebar
  get two distinct animated themes**.
- **A celebration ladder** (all via **canvas‑confetti**, already wrapped in `src/lib/confetti.ts`):
  activity approved / assessment finished → a nice burst; crossing **جواز المعرفة** → a **big** celebration
  + theme; earning **المؤثر المهاري** → **huge fireworks** + a **popup showing the badge** that never
  returns once dismissed.
- **A server gate `celebration_level` (0/1/2)** on the passport record — the `is_celebrated` field you
  described — so passport/badge celebrations fire **once**, cross‑device, on dashboard **or** journey.

## Run order

| # | File | What it does | Depends on |
|---|------|--------------|------------|
| C1 | `celebration-01-state-engine-feature-prompt.md` | `celebration_level` gate + passport endpoint enrichment + `celebrate` endpoint + `AchievementProvider`/`useAchievement()` | — |
| C2 | `celebration-02-celebrations-feature-prompt.md` | Confetti tiers (activity/passport‑big/badge‑fireworks) + passport dialog + badge popup + activity/assessment bursts, wired via the context on dashboard+journey | C1 |
| C3 | `celebration-03-header-identity-themes-feature-prompt.md` | Header role label swap + passport/badge thumbnails + animated header/sidebar themes | C1 |
| C4 | `celebration-04-achievements-dashboard-feature-prompt.md` | «الاحتفاءات» page + enriched dashboard (counts, grade/100, teacher, progress chart, activity log, passport/badge) | C1 (+ optional P3 viewer) |

C1 is the foundation; C2/C3/C4 are independent of each other and can run in any order after C1.

## The existing pieces these build on (verified — extend, don't duplicate)

- **Celebration today:** `src/hooks/use-threshold-celebration.ts` (localStorage high‑water gate, journey
  page only) + `src/components/journey/ThresholdCelebrationDialog.tsx` + `src/lib/confetti.ts`
  (`fireRealistic`, `fireSchoolPride`) + `src/components/journey/JourneyPointsBar.tsx` +
  `src/lib/journey-thresholds.ts`. **C1 replaces the localStorage gate with the server
  `celebration_level`; C2 escalates the visuals and moves firing into a global `CelebrationHost`.**
- **Passport issuance:** `App\Jobs\CheckPassportEligibility` — dispatched on teacher approval
  (`Teacher\SubmissionController@approve`) and after the last actionable non‑external step; badge when
  points ≥ `journey.badge_threshold` (`has_badge`). Student endpoint `GET /student/journey/passport`.
- **Layout:** `src/components/student/StudentLayout.tsx` (header + `SidebarNav`), role label in
  `src/components/shared/UserMenu.tsx` (`ROLE_LABELS.student='طالب'`); auth `useAuth()`
  (`src/contexts/AuthContext.tsx`); student routes under `StudentRouteGuard` in `src/App.tsx`.
- **Journey data:** `App\Domain\Journey\Services\StudentJourneyProgress::build()` (phases→steps with grades
  + notes), `Api/Student/JourneyController@index/@progress/@teacher`.

## Stack / conventions (all four)

- **Backend**: Laravel (domain‑structured), Sanctum + `role:student`, Pest. **Frontend**: React + TS + Vite
  + Tailwind + shadcn/ui, **RTL Arabic**, sonner, forms per `CLAUDE.md`. Charts per the `dataviz` skill.
  canvas‑confetti is already installed and wrapped in `src/lib/confetti.ts`; all bursts respect
  `prefers-reduced-motion`.

## Definition of done (whole initiative)

- [ ] `celebration_level` (0/1/2) gates passport/badge celebrations once, cross‑device; `useAchievement()`
      is the single status source across the student area.
- [ ] Celebration ladder: activity/assessment burst < passport big < badge huge fireworks + badge popup;
      fires on dashboard or journey; never repeats after acknowledge.
- [ ] Top bar shows «جواز المعرفة»/«المؤثر المهاري», the passport/badge thumbnails, and two distinct
      animated header/sidebar themes.
- [ ] Dashboard shows activity counts, completed, grade/100, teacher name, a progress‑over‑days chart, and
      the passport/badge with download; «الاحتفاءات» page lists every completed activity with encouraging
      messages + points + motivation and the artifacts at the top.
- [ ] All backend green (`php artisan test`, `pint`, `analyze`); frontend green (`npm run build`, ESLint);
      RTL Arabic throughout; reduced motion respected.

## Relationship to the earlier passport batch

These assume passport & badge issuance already work (they do). They do **not** require the
`MASTER-PROMPT-passport-badge-redesign` batch (P1–P4) to be applied first. If that batch **is** applied,
C4 will reuse its `StudentPassportViewer`, and the header thumbnail will use the design's real cover image;
otherwise both degrade gracefully to the cover/badge images and PDF download that exist today.
