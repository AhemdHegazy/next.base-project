# MASTER PROMPT — Autonomous overnight build of 5 feature prompts (branch‑per‑feature)

> Paste this whole document into **Claude Code**, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`), and let it run unattended. Your job is to
> implement five prepared feature specs, **each on its own git branch**, with a strong bias
> toward **delightful, interactive, student‑loved UI**. Work autonomously — do **not** stop to
> ask questions; make the most reasonable decision, **write it into the log**, and keep going.

---

## 0) Mission & operating rules

- **Unattended mode.** The user is asleep. Never block on a question. If a spec is ambiguous,
  pick the most sensible option, record it under "Assumptions" in the log, and proceed.
- **One branch per feature spec** (5 branches). Each branch is cut from the same base and is
  self‑contained.
- **Quality gates are mandatory** before each commit (see §5). If they can't pass after **3
  focused fix attempts**, commit the work‑in‑progress on that branch, log the blocker, and
  **move on to the next feature** — do not let one feature stall the night.
- **Safety:** never force‑push; never delete existing features/board endpoints; never commit to
  `master`/`development` directly (only branch from the base). Prefer explicit `git add <paths>`
  for the files a feature actually changes.
- **Every feature must feel alive** — see the Delight Mandate in §3. This is the #1 acceptance
  criterion beyond "it works": the platform is for students and must make them *love* learning.
- Keep a running log at repo root: **`AUTOMATION_LOG.md`** (append after every feature).

## 1) One‑time setup (do this first, once)

1. **Read** `CLAUDE.md`, `CODING_GUIDELINES.md`, and `FRONTEND_STRUCTURE.md` for conventions
   (RTL Arabic, sonner toasts, `handleFormError`/`FieldError`, DDD actions, `ApiResponse`).
2. **Enable the design skills** (use them for ALL frontend work):
   - `/frontend-design` — invoke it before building any UI.
   - **ui‑ux‑pro‑max** — install and use it. Preferred (CLI):
     ```bash
     npm install -g ui-ux-pro-max-cli
     uipro init --ai claude
     ```
     Fallback (Claude Code marketplace):
     ```
     /plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill
     /plugin install ui-ux-pro-max@ui-ux-pro-max-skill
     ```
     It auto‑activates on UI requests; if it generates `design-system/MASTER.md`, read it and
     keep the whole app visually consistent with it. If neither install path works in this
     environment, log it and continue using `/frontend-design` + the existing Tailwind/shadcn theme.
3. **Toolchain:** ensure deps are present — `cd backend && composer install`; at root `npm install`.
   You MAY add small, popular libraries where they materially improve delight
   (e.g. `framer-motion` for motion, `canvas-confetti` for celebrations) — install them, and keep
   `npm run build` green. `tailwindcss-animate` and `embla-carousel-react` are already available.
4. **Base branch:** run `git branch --show-current` → call it **BASE** (likely `development`).
   If the working tree is dirty, make ONE checkpoint commit on BASE first
   (`git add -A && git commit -m "chore: checkpoint before automation"`), so feature branches
   start from a clean, committed base. Record BASE + its commit SHA in the log.
5. **Stage the map assets** (used by two features). The source art is in
   `converted_output/images_رحلة_المؤثر/` as `slide-01.png … slide-10.png`. **Open the folder and
   identify** the three you need, then copy them into `public/` so Vite serves them:
   - the **title world‑map** (the "رحلة المؤثر المهاري" landscape map) ≈ `slide-01.png`
   - the **phases world‑map** (map with «الاكتشاف والحافزية / الفهم والاكتساب / الانعكاس والتأثير») ≈ `slide-02.png`
   - the **compass photo** (dark compass, «البوصلة أداة لتحديد اتجاهك المهاري») ≈ `slide-09.png`
   Copy to e.g. `public/journey/map/worldmap-title.png`, `public/journey/map/worldmap-phases.png`,
   `public/journey/compass.png` (confirm the actual slide numbers by eye before copying).

## 2) The five features (branch‑per‑spec)

Each spec file is at the repo root. Build order below keeps the risky/shared‑file features last.

| # | Spec file | Branch | Notes / deps |
|---|-----------|--------|--------------|
| 1 | `related-value-skills-feature-prompt.md` | `feature/related-value-skills` | Admin CRUD embedded in the Career Paths screens (career‑paths already exists). Low risk. |
| 2 | `journey-roadmap-feature-prompt.md` | `feature/journey-roadmap` | Frontend‑heavy + **the interactive world‑map beginning** (§4A). Uses the map assets. |
| 3 | `community-forum-step-prompt.md` | `feature/community-forum-step` | Worksheet step. Touches shared step files (see merge note §7). |
| 4 | `knowledge-map-step-prompt.md` | `feature/knowledge-map-step` | Worksheet step; related‑value dropdown from career‑paths. Shared step files. |
| 5 | `compass-step-prompt.md` | `feature/compass-step` | Worksheet + passport rules + **the interactive compass** (§4B). Shared step files. |

Each branch is cut fresh from **BASE**, so every branch already has the prerequisites that live in
BASE (career‑paths, the step framework, etc.). The three worksheet steps independently edit the
same shared files (`StepController.php`, `StepApprovalView.tsx`, `StudentJourneyDetail.tsx`) — that
is expected; §7 explains the merge order.

## 3) Delight Mandate (applies to EVERY feature)

The goal is students who *love* the experience. For all UI you build or touch, add tasteful,
performant interactivity — driven by `/frontend-design` + ui‑ux‑pro‑max:

- **Motion:** smooth enter/exit transitions, hover/press feedback, staggered list reveals, animated
  progress bars/rings, the existing pulsing "current step" language. Use Tailwind/`tailwindcss-animate`
  or `framer-motion`.
- **Celebration:** reward progress — a confetti burst / animated stamp when a student **submits a
  step**, when a step is **approved**, and especially when the **passport/badge is earned**. Keep it
  brief and skippable.
- **Playful adventure theme:** lean into the treasure‑map / explorer world the artwork establishes
  (maps, ship, compass, lighthouse). Warm, encouraging Arabic microcopy.
- **Feedback & states:** every action has an obvious optimistic/loading/success/error state (sonner
  toasts per CLAUDE.md). No dead clicks.
- **Accessibility & performance:** RTL throughout; respect `prefers-reduced-motion` (gate the big
  animations); keep bundle sane; lazy‑load heavy assets; keyboard‑focusable interactive elements.
- Do **not** sacrifice the spec's data/logic for polish — polish is additive.

## 4) Two image enhancements (fold into their branches)

### 4A) Interactive **world‑map beginning** → on `feature/journey-roadmap`

In addition to everything in `journey-roadmap-feature-prompt.md`, make the two map images the
**interactive entry point** of the student journey (`/journey`) — the first thing a student sees.

- Build `src/components/journey/JourneyWorldMap.tsx`: render the **phases world‑map** PNG
  (`/journey/map/worldmap-phases.png`) as a full‑bleed, responsive hero (use the title map for the
  very first landing / loading state). Overlay **absolutely‑positioned hotspot buttons** at
  percentage coordinates for each phase location on the map (الاكتشاف والحافزية، الفهم والاكتساب،
  الانعكاس والتأثير، … map each to the real `JourneyPhase`/station from `/student/journey`).
- **Interactive & animated:** a ship/marker that travels the dotted path; the **current phase glows
  and pulses**; **completed** locations get a flag/checkmark, **locked** ones are dimmed with a lock;
  hover/tap a location → a small popover with the phase title + progress; click → navigate into that
  phase (the roadmap/step list). Subtle parallax on pointer/scroll. Respect reduced‑motion.
- Wire it as the **default view** of the journey page (a «الخريطة» hero) with the existing
  list/roadmap available via the view toggle. Reuse the progress helpers
  (`findCurrentStep`, `isActivityFinished`) from the roadmap spec so map state matches the list.
- Keep hotspot coordinates in a small config array so they're easy to tweak; log that they may need
  fine‑tuning against the exact PNG.

### 4B) Interactive **compass** → on `feature/compass-step`

In addition to everything in `compass-step-prompt.md`, make the compass **intro/definition** screen a
live compass (the "البوصلة أداة لتحديد اتجاهك المهاري" slide):

- Render an **animated compass** — prefer a crisp **SVG/CSS compass** (optionally textured with
  `/journey/compass.png`) with a **needle that spins on load and settles pointing to the student's
  strongest domain** (from the assessment scores already in the `compass` payload —
  `compass.top_category_id` / category `score_percentage`). Map the 4 domains to the 4 cardinal
  directions (الذهنية=N, الرقمية=E, الشخصية=S, الاجتماعية=W, matching the البوصلة المهارية art).
- Show, next to the needle, a **result card** revealing «المجال الأقوى» + the chosen **مسار (path)**
  and **دور (role)** from Part B, **each with a meaningful icon** (lucide / the domain's icon from
  the skills/career‑paths data) — this realizes the slide's note «هنا يظهر المجال الأقوى واختياره
  المهني ودوره مع أيقونات دلالية». Animate the reveal.
- The needle re‑points if the student changes their chosen category in Part B. Respect reduced‑motion
  (fall back to an instant, non‑spinning state).

## 5) Per‑feature execution protocol (repeat for each of the 5)

```
1.  git checkout BASE
2.  git checkout -b <feature/branch-from-the-table>
3.  Invoke /frontend-design (+ ui-ux-pro-max auto-activates) for the UI portions.
4.  Read the spec .md fully. Implement it end-to-end, applying the Delight Mandate (§3)
    and the image enhancement (§4) if this feature has one.
5.  Copy any needed assets into public/ (world-map / compass) and reference them.
6.  Quality gates — all must pass (fix and re-run, up to 3 focused attempts):
      Backend:  cd backend && vendor/bin/pint && composer analyze && php artisan test
      Frontend: (root) npm run build   # tsc + vite build must succeed; also lint changed files
      Do a quick manual sanity pass of the spec's "Definition of done" checklist.
7.  Commit with a clear message, e.g.:
      git add <the files this feature changed>
      git commit -m "feat(<area>): <feature> — worksheet/UI + interactive polish

      Implements <spec-file>. <one-line summary>. Adds student-facing interactivity.
      Co-Authored-By: Claude <noreply@anthropic.com>"
8.  If a remote + gh auth are available: git push -u origin <branch> and open a DRAFT PR
      (gh pr create --draft --fill --base BASE). If push/PR fails (no auth), leave the branch
      local and note it — do NOT block.
9.  Append a section to AUTOMATION_LOG.md (see §8 format).
10. git checkout BASE   # return to base for the next feature
```

If gates fail after 3 attempts: `git add -A && git commit -m "wip(<area>): partial — see AUTOMATION_LOG"`,
log the exact failure + what you tried, then continue to the next feature.

## 6) Definition of done (whole run)

- [ ] 5 branches exist, each cut from BASE, each with its feature implemented (or a clearly‑logged partial).
- [ ] Each branch: `pint` clean, `composer analyze` no new errors, `php artisan test` green, `npm run build` green — or the failure is logged with detail.
- [ ] The journey page opens on the **interactive world map**; the compass step shows the **animated compass**; celebrations fire on submit/approve/passport.
- [ ] `AUTOMATION_LOG.md` written with per‑feature outcomes, assumptions, test results, PR links, and the merge‑order guidance (§7).
- [ ] Nothing on BASE/`master`/`development` was force‑changed; no existing feature deleted.

## 7) Merge‑order guidance (put this in the log for the user)

The three worksheet steps each edit the same shared files, so their branches **will conflict** on
merge. Recommend this review/merge order and note the conflict hot‑spots:

1. `feature/related-value-skills` (isolated admin screens) — merge anytime.
2. `feature/journey-roadmap` (mostly new files + student journey page) — low conflict.
3. Then the worksheets **in sequence**, resolving conflicts each time, in these files:
   `backend/app/Http/Controllers/Api/Student/StepController.php` (the `validateContent`/
   `validateDraftContent` match arms + `show()` extras), `src/pages/teacher/journey/StepApprovalView.tsx`
   (the `ContentPreview` switch), `src/pages/student/StepViewPage.tsx` (the type dispatch), and
   `src/pages/teacher/journey/StudentJourneyDetail.tsx` (`SUBMISSION_TYPES`).
   Order: `feature/community-forum-step` → `feature/knowledge-map-step` → `feature/compass-step`.
   (Each only *adds* a new `case`/arm, so conflicts are additive and easy to resolve — keep all cases.)

## 8) `AUTOMATION_LOG.md` entry format (append one per feature)

```
## <feature/branch>  —  <DONE | PARTIAL | FAILED>
- Spec: <spec-file>
- Branch created from: BASE=<name>@<sha>
- What was built: <2–4 lines>
- Interactivity added: <animations/celebrations/etc.>
- Assumptions/decisions: <bullets>
- Assets used: <files copied to public/, hotspot coords, etc.>
- Gates: pint <ok/fail> · analyze <ok/fail> · pest <n passed> · build <ok/fail>
- PR: <url or "local branch only (no remote auth)">
- Follow-ups / known gaps: <bullets>
```

## 9) Guardrails recap

- Autonomous, no questions; log every assumption. One branch per spec, cut from BASE.
- Gates before every commit; 3‑attempt cap then WIP‑commit + move on.
- Add delight everywhere (motion, celebration, adventure theme) but never break the spec's logic.
- Respect `prefers-reduced-motion`; RTL Arabic; keep builds green; don't add heavy deps casually.
- Never force‑push, never touch BASE/`master`/`development` except to branch, never delete existing features.
- Finish by writing the full `AUTOMATION_LOG.md` so the user can review everything in the morning.
