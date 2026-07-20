# Phase 1 — Map foundation and states (T03 – T07)

**Scope:** extract the map configuration, verify and correct the hotspot
coordinates against the running page, replace the emoji ship with the journey's
own artwork (T03–T05, §1–§16), then give every station a truthful state and make
the map usable by keyboard, touch and screen reader (T06–T07, §17–§30).

T08 (zoom / pan / reset / focus-current) was **not** started.

Sections §1–§16 describe T03–T05 and are unchanged. The T06/T07 work is
§17 onward. The state rules also have a one-page summary in
[PHASE-1-MAP-STATE-MATRIX.md](./PHASE-1-MAP-STATE-MATRIX.md).

---

## 1. Git branch and starting commit

| | |
|---|---|
| Branch created | `feature/journey-phase1-map-foundation` |
| Created from | `feature/journey-p0-correctness` @ `13a378f1ec060ccda87692c74a021e0db04683b3` |
| Starting tree | The P0 work (T00–T02) uncommitted and carried across intact — nothing stashed, reset, cleaned or discarded |
| Backend files changed by this task | **none** (the backend diff in the tree is the P0 work, unchanged) |
| Migrations added | **none** |

Per the T24 decision, no `map_x` / `map_y` columns and no migrations: anchors stay
frontend configuration in `src/components/journey/map/mapAnchors.ts`.

---

## 2. T03 — files changed

| File | Status | What |
|---|---|---|
| [src/components/journey/map/mapAnchors.ts](../../src/components/journey/map/mapAnchors.ts) | **new** | All map placement data + the pure resolution functions |
| [src/components/journey/map/mapAssets.ts](../../src/components/journey/map/mapAssets.ts) | **new** | Typed manifest for the two runtime images |
| [src/components/journey/map/mapAnchors.test.ts](../../src/components/journey/map/mapAnchors.test.ts) | **new** | 28 tests over the pure functions |
| [src/components/journey/JourneyWorldMap.tsx](../../src/components/journey/JourneyWorldMap.tsx) | modified | Consumes the config; renders only |
| `public/journey/map/journey-ship.svg` | **new** | The ship asset (T05) |
| [package.json](../../package.json) | modified | `vitest` devDependency + `"test": "vitest run"` |

Moved out of `JourneyWorldMap.tsx`: the `Hotspot` interface, the four hotspot
coordinates, the title aliases, the label sides, `SHIP_STOPS`, the synthesized
fallback position, the Arabic `normalize()` helper, `assignHotspots()`, the
artwork path and alt text, the parallax scale and the tilt range.

Exported utilities: `normalizeArabicMapLabel()`, `resolveMapAnchor()`,
`buildFallbackAnchor()`, `assignMapAnchors()`, `resolveShipStop()`,
`warnOnMapFallback()`. `MapFocusRegion` is declared for T06+ but nothing
consumes it yet.

### T03 rendering parity — verified, not asserted

The page was screenshotted at all four viewports before and after the extraction
and the pairs pixel-diffed. Every difference was confined to one ~60 × 60 px box
at x ≈ 60–64 %, y ≈ 53–60 % — the ship glyph, caught at a different phase of its
3 s bob:

| Viewport | Differing pixels | Share | Bounding box |
|---|---|---|---|
| 1440 × 900 | 678 | 0.029 % | 60.6–63.5 % × 54.7–59.9 % |
| 1366 × 768 | 245 | 0.010 % | 60.6–63.5 % × 55.0–59.7 % |
| 768 × 1024 | 417 | 0.034 % | 59.9–64.0 % × 53.3–60.5 % |
| 390 × 844 | 77 | 0.027 % | 60.7–65.3 % × 51.0–61.7 % |

No pin, label, popover or artwork pixel moved. T03 is behaviour-neutral.

---

## 3. Matching priority

`resolveMapAnchor()` tries, in order, against anchors not already claimed:

1. **`stationId`** — exact match on the anchor's configured id.
   Deliberately **unset** on all four shipped anchors: station ids are
   per-database (they are 2–5 here), so hard-coding them would be correct in
   exactly one environment. The field exists for a deployment that wants to pin.
2. **`stationOrder`** — the station's `order` within its phase. This is the
   identifier that actually carries the four shipped anchors, because the
   journey's structure is stable while ids and titles are not.
3. **Normalized title aliases** — `match` fragments, alef-folded and
   whitespace-stripped, tested with `includes`.
4. Otherwise `null`, and the caller decides.

A title is **never** the sole identifier: order comes first, and the title is a
recovery path for a re-ordered journey rather than the primary key.

`assignMapAnchors()` runs this in **two passes** — every station that a
configured anchor claims first, then the leftovers. A single pass would let an
early unmatched station take the landmark a later station matches by name; there
is a test for exactly that.

---

## 4. Fallback behaviour

Deterministic, in two tiers:

1. An unmatched station takes the **first unclaimed anchor**, in configuration
   order. Four renamed stations still land on the four landmarks, in order.
2. Once the artwork's landmarks are exhausted, `buildFallbackAnchor(station, i)`
   synthesizes a spot down the middle: `x = 48`, `y = 18 + (i × 20 mod 62)`,
   label right. Pure in the index, so the same journey always renders the same.

In development only, `warnOnMapFallback()` logs **one** Arabic console warning
per station that fell back, naming the station, its id, its order and the anchor
it borrowed, and telling the reader to add a `stationOrder` or an alias. The seen
set is module-scoped, so the map's per-pointer-move re-renders cannot spam it.

---

## 5. Final hotspot table

Percentages from the artwork's **left** and **top** edges. Physical, never
flipped by RTL. Station ids are this database's; the anchors match on order.

| Station | Title | key | x | y | Label side | Ship x | Ship y | Rotation | Scale |
|---|---|---|---|---|---|---|---|---|---|
| id 2, order 1 | الأكتشاف والحافزية | `discovery` | **9** | **14** | right | **33** | **32** | — | — |
| id 3, order 2 | الفهم والاكتساب | `understanding` | **67** | **21** | right | **52** | **58** | — | — |
| id 4, order 3 | الأنعكاس والتأثير | `reflection` | **28** | **84** | right | **45** | **70** | — | — |
| id 5, order 4 | قمرة المعرفة بالمهارات | `lighthouse` | **56** | **70** | left | **70** | **76** | — | — |

`rotation` and `scale` are supported per stop (`MapShipStop`) and consumed by the
component, but no stop needs them on this artwork — the ship reads level at every
mooring, so setting them would be decoration for its own sake.

Ship base width: `MAP_VISUALS.shipWidthPercent = 7` % of the artwork's width —
under the ≈10 % of the two ships drawn into the artwork, so it reads as the
marker rather than a third fixture. Measured back off the live page: 7.3 % with
parallax, 7.0 % without.

---

## 6. Browser viewports tested

Real page, `http://localhost:8080/journey`, against the live Laravel API on
`:8000` and the live journey data (journey 1, phase 5, stations 2–5).

| Viewport | Status |
|---|---|
| 1440 × 900 | ✅ |
| 1366 × 768 | ✅ |
| 768 × 1024 | ✅ |
| 390 × 844 | ✅ |

Automation: Playwright (Chromium 1228, already installed on this machine),
`deviceScaleFactor: 2`, `locale: ar-SA`.

Two journey states were photographed:

* **done** — the real data: student 4 has all 11 activities approved, so every
  station reads `done` and the ship holds at the last completed station.
* **partway** — the same page with the `/student/journey` response rewritten
  **in flight, in the browser only** so station 1 is done and station 2 is
  current. **The database was not touched.**

Auth was a real Sanctum token minted for student 4, injected into
`sessionStorage` where `authService` keeps it. **The token was revoked after the
run** (`phase1-map-visual-check`, 0 remaining).

Screenshots live in the session scratchpad
(`…/scratchpad/final/{done,partway}-<viewport>.png`) and are not committed —
they are a verification artefact, not a fixture.

---

## 7. Visual issues found

Everything below was observed on the running page, not inferred from source.

1. **The parallax moved the artwork out from under the pins.** `scale(1.04)`
   plus up to 10 px of tilt sat on the `<img>` alone while the overlay layer
   stayed still. Every anchor was therefore being read against an artwork that
   had already shifted — about 1.4 percentage points at the map's edges, plus a
   live 10 px drift as the pointer moved. The pins had never actually been
   measured against the artwork they claim to sit on.
2. **The ⛵ emoji.** Rendered as a small blue/red/yellow sailboat — a different
   drawing on every platform, in a palette the flat vector artwork does not use —
   and at ship stop 4 it sat **on the lighthouse's roof**.
3. **Ship stops 1 and 2 sat on top of the two ships drawn into the artwork**
   (`33,13` and `61,43`), stacking two vessels; stops 3 and 4 (`33,75`, `62,58`)
   were **on land**.
4. **الأكتشاف والحافزية** — the nameplate ran over the drawn ship's sails.
5. **الفهم والاكتساب** — the nameplate ran left across the reading girl's legs
   and the trail's arrowhead.
6. **الأنعكاس والتأثير** — the nameplate ran right straight over the trail's
   arrowhead.
7. **At 390 × 844 the longest nameplate was clipped by the frame** and the 44 px
   pins covered roughly a fifth of the map's height each. Pin and label chrome
   was fixed-size while the map scaled with the viewport.

---

## 8. Coordinate changes made

| What | Before | After | Why |
|---|---|---|---|
| discovery pin | 16, 12 | **9, 14** | Clear of the chest above and the binoculars below; far enough left that its nameplate stops short of the drawn ship at x ≈ 29 |
| understanding pin | 68, 17 | **67, 21** | Dropped below the reader; label flipped `left → right` into open green, which is the only side that does not cross her |
| reflection pin | 29, 78 | **28, 84** | Down between the compass and the council table, so the nameplate clears the trail's arrowhead |
| lighthouse pin | 57, 66 | **56, 70** | Beside the tower's body rather than level with its lamp |
| ship stop 1 | 33, 13 | **33, 32** | Downstream of the drawn ship instead of on top of it |
| ship stop 2 | 61, 43 | **52, 58** | Off the second drawn ship and clear of the title block baked into the artwork |
| ship stop 3 | 33, 75 | **45, 70** | Was on grass; now the channel off the compass's shoulder |
| ship stop 4 | 62, 58 | **70, 76** | Was on the lighthouse's roof; now open sea on its seaward side |
| pin size | `h-11 w-11` | `h-7 w-7 sm:h-9 sm:w-9 lg:h-11 lg:w-11` | Chrome has to shrink with the map |
| label type | `text-xs sm:text-sm lg:text-base` | `text-[9px] sm:text-sm lg:text-base` + tighter mobile padding | The longest nameplate was being clipped at 390 px |
| overlay layer | outside the parallax transform | inside it | So a percentage means a percentage *of the artwork* |

**No responsive coordinate variants were introduced.** The 390 px failure was
chrome scale, not coordinates: one percentage per anchor holds at every
breakpoint, which is what requirement 9 asks for.

Every ship stop was chosen by sampling the PNG's own pixels — a classifier over
the artwork's flat palette, checking a disc around each candidate — not by eye.
All four moorings are **100 % water** across that disc.

### Verified back off the live page

Read out of the rendered DOM at each viewport. `insideFrame` compares the label's
box against the map frame's.

| Viewport | discovery | understanding | reflection | lighthouse |
|---|---|---|---|---|
| 1440 × 900 | 10.4–25.5 % ✅ | 70.7–84.6 % ✅ | 30.2–43.2 % ✅ | 35.5–53.2 % ✅ |
| 1366 × 768 | 10.4–25.5 % ✅ | 70.7–84.6 % ✅ | 30.2–43.2 % ✅ | 35.5–53.2 % ✅ |
| 768 × 1024 | 11.0–29.8 % ✅ | 71.4–88.7 % ✅ | 30.8–47.0 % ✅ | 30.6–52.6 % ✅ |
| 390 × 844 | 12.6–37.3 % ✅ | 72.9–95.6 % ✅ | 32.4–53.6 % ✅ | 22.2–51.0 % ✅ |

All sixteen labels sit inside the frame. The artwork reports
`object-fit: cover`, `transform` with no negative x-scale, and the frame reports
`dir="rtl"` — **the map is not mirrored under RTL**.

---

## 9. Image fit decision: cover vs contain

**Kept `object-cover`**, and it is not a coin toss:

* The artwork is **3000 × 1688 px = 1.77725**. The frame is `aspect-[16/9] = 1.77778`.
* The mismatch is **0.03 %** — about half a pixel of vertical crop on a 1700 px-wide map.
* At that ratio `cover` and `contain` produce the same picture, except `contain`
  would introduce a sub-pixel letterbox against the border. `cover` keeps the
  corners flush.

The cropping seen in the first screenshots was **not** `object-cover` — it was
the `scale(1.04)` parallax overscan, which is intentional and now applies to the
pins as well, so nothing drifts relative to anything else.

---

## 10. Ship source

Extracted from the project's own source deck:
`docs/journey/قالب تصميم رحلة المؤثر المهاري.pptx` → `ppt/media/image8.svg`.

This is **the same vector the map artwork is built from** — the ship drawn twice
on `worldmap-phases.png` is this file placed twice. So the marker is not a
look-alike; it is the artwork.

Search order followed:

| Preference | Result |
|---|---|
| (a) existing transparent ship SVG | None in `public/` or `src/` — searched `*ship*`, `*boat*`, `*sail*` |
| (b) existing transparent ship PNG | None |
| **(c) extraction from the original PPTX / vector artwork** | **Used.** The deck's 76 media files were rendered to a contact sheet; three ships were found — `image8`/`image37` (identical sailing ships) and `image13` (a beached **wreck**, rejected) |
| (d) crop from the raster map | Not needed |

Build, scripted and reproducible: unzip the PPTX, drop the single `<g>` filled
`#b9d3d8` (the pale-blue water blob the ship sits in), measure the remaining
geometry's bounding box in a real browser via `getBBox()`, and rewrite the root
`<svg>` with a tight `viewBox` and no fixed `width`/`height`. Two assertions
guard it: the water group must be found, and no `b9d3d8` may survive.

No new artwork was generated.

---

## 11. Ship file format and size

| | |
|---|---|
| Path | `public/journey/map/journey-ship.svg` |
| Format | SVG (vector — retina-sharp at any density by construction) |
| Size | **19,969 bytes** (down from the 20,950-byte source) |
| `viewBox` | `43.6 -2.0 503.6 453.6` — tightened onto the geometry, 2 units of padding |
| Background | Transparent. No water, no sand, no route marks, no nearby artwork |
| Rendering | `<img>`, sized in **percent of the map**, so it scales with the artwork |

---

## 12. Accessibility behaviour of the ship

Read back off the live page rather than asserted:

| Property | Value |
|---|---|
| `alt` | `""` — decorative |
| `aria-hidden` on the wrapper | `"true"` |
| `pointer-events` | `none` |
| Animation, default | `journey-ship-bob` |
| Animation, `prefers-reduced-motion: reduce` | `none` |
| Focusable | No |

Under reduced motion the ship is still **present and correctly placed** (measured
at 70 %, 76 %) — it stops moving; it does not disappear. The parallax layer also
reports `transform: none` in that mode, so pins and artwork stay locked together.

The bob keyframe was rewritten from `translate(-50%, -50%) rotate(…)` to
`translateY(…) rotate(…)`: centring and any per-stop heading now live on the
wrapper, so a `rotation` in `mapAnchors.ts` cannot be silently cancelled by the
animation. A CSS transform animation **replaces** the transform; it does not add.

---

## 13. Test files and results

`src/components/journey/map/mapAnchors.test.ts` — **28 tests, all passing**
(`npx vitest run`, 11 ms).

Coverage against the required minimum:

| Required | Covered by |
|---|---|
| أ / إ / آ / ا normalize consistently | 1 test, all three forms vs bare alef |
| spaces ignored | 1 test, including tabs and newlines |
| unrelated titles do not match | 2 tests (distinct titles; empty title vs alias-less anchor) |
| stationId wins | 1 test, against an anchor that also matches by order and title |
| stationOrder fallback works | 1 test |
| title alias fallback works | 2 tests, one through the hamza spelling |
| unmatched station returns deterministic fallback | 4 tests (renamed set, two-pass priority, synthesized spots stable across runs, empty journey) |
| current station resolves the configured stop | 1 test |
| missing stop uses the anchor location or controlled fallback | 3 tests (stopless anchor, no anchors at all, clamped index) |
| no mutation of configuration objects | 3 tests (`Object.isFrozen`, push throws, full resolve pass leaves the JSON byte-identical, returned stop is a copy) |

Plus a guard that every coordinate is within 0–100 and every anchor key unique.

`vitest` was added as a devDependency — the project had no frontend test stack,
and this is the conventional one for a Vite project. **`npm run test`** runs it.

**No backend tests were run and no backend file was changed.**

---

## 14. Typecheck / build / lint baseline diff

| Gate | Baseline (T00) | After T03–T05 | Delta |
|---|---|---|---|
| `npx tsc -p tsconfig.app.json --noEmit` | 31 errors | **31 errors** | **0** — none in the new or changed files |
| `npm run build` | passes | **passes** (15.73 s) | — |
| `npm run lint` | 62 problems (27 errors, 35 warnings) | **62 problems (27 errors, 35 warnings)** | **0** |
| `npx vitest run` | *(no test stack existed)* | **28 passed** | +28 |

Zero new TypeScript errors, zero new lint issues, build green. No pre-existing
baseline problem was fixed — they are out of scope.

---

## 15. Unresolved map issues

1. **At 390 × 844 the discovery nameplate crosses the drawn ship's sails**
   (12.6–37.3 % against a hull at 29–38 %), and at 768 × 1024 it grazes the stern
   (ends 29.8 %). Inside the frame and readable at both, but it overlaps artwork.
   Closing it fully means either a coordinate that abandons the chest and
   binoculars, or per-breakpoint label sizing beyond what T04 should decide.
2. **The lighthouse nameplate clips a few of the trail's dots** at its right end
   at 1440 px. Cosmetic.
3. **The artwork's drawn trail and the journey's station order disagree.** The
   dotted trail runs discovery → understanding, then past the **lighthouse** and
   on to the **compass**; the journey's order is compass (station 3) *then*
   lighthouse (station 4). The anchors follow the data, which is the source of
   truth. Worth a designer's eye, not a code change.
4. **No water reaches the understanding station's corner of the artwork.** Its
   ship stop is the main channel mid-map — correct-looking, but further from its
   station than the other three. A ship on grass was the worse option.
5. **Only two journey states were photographed** (all-done, and one synthetic
   partway). A station in `submitted`-but-unapproved was not — that is T06's
   `awaiting` state and deliberately out of scope.
6. **One journey shape was exercised**: four stations in one non-external phase.
   The fallback tiers are covered by tests but have never rendered in a browser.

---

## 16. T06–T08 — as of the T03–T05 delivery

*Historical, true at the close of T05.* T06 and T07 have since been delivered —
see §17 onward. **T08 remains not started**; §36 restates that.

At the time, confirmed **not** started, no partial code, no dead scaffolding:

* **T06** — awaiting / unavailable / empty states *(delivered later; §17–§24)*
* **T07** — tooltips, legend, «أنت هنا», keyboard interaction *(delivered later; §25–§32)*
* **T08** — zoom, pan, reset, focus-current *(still not started)*

`MapFocusRegion` is declared in `mapAnchors.ts` as a type only — no values, no
consumer, no control. It is a placeholder for T08's shape, nothing more.

Also untouched, as instructed: the ActivityRenderer migration, every backend
file, and any migration or schema change.

---
---

# T06 — map state model

## 17. Git branch and files changed

| | |
|---|---|
| Branch created | `feature/journey-phase1-map-states` |
| Created from | `feature/journey-phase1-map-foundation` @ `13a378f1ec060ccda87692c74a021e0db04683b3` |
| Starting tree | T00–T05 carried across uncommitted and intact |
| Backend files changed by T06/T07 | **none** — the backend diff in the tree is still the P0 work, byte-for-byte |
| Migrations, schema or route changes | **none** |

| File | Status | What |
|---|---|---|
| [map/mapStationState.ts](../../src/components/journey/map/mapStationState.ts) | **new** | The state resolver and every pure helper around it |
| [map/mapStateStyles.ts](../../src/components/journey/map/mapStateStyles.ts) | **new** | Icon + colour per state, in one place so pin, plate and legend cannot drift |
| [map/JourneyMapAnchor.tsx](../../src/components/journey/map/JourneyMapAnchor.tsx) | **new** | One station: pin, nameplate, «أنت هنا», preview |
| [map/StationPreviewCard.tsx](../../src/components/journey/map/StationPreviewCard.tsx) | **new** | The preview card |
| [map/JourneyMapLegend.tsx](../../src/components/journey/map/JourneyMapLegend.tsx) | **new** | The legend |
| [map/mapStationState.test.ts](../../src/components/journey/map/mapStationState.test.ts) | **new** | 38 tests over the pure functions |
| [JourneyWorldMap.tsx](../../src/components/journey/JourneyWorldMap.tsx) | modified | Composes the above; owns Escape, the empty state and the image-failure state |
| [pages/student/JourneyPage.tsx](../../src/pages/student/JourneyPage.tsx) | modified | Passes `onShowList`; navigates to the clicked station's **own** next step |
| [PHASE-1-MAP-STATE-MATRIX.md](./PHASE-1-MAP-STATE-MATRIX.md) | **new** | The state table |

## 18. What the payload actually offers

Read off `Api\Student\JourneyController::index` and confirmed against a live
response. Nothing was invented; nothing else exists.

| Needed | Available as | Notes |
|---|---|---|
| station lock state | `station.is_locked` | true exactly when the station's **first** step is locked — it is not an independent gate |
| step submission status | `step.submission.status` | `not_started` / `in_progress` / `submitted` / `approved`; `submission` is `null` before any attempt |
| approved steps | count of `status === 'approved'` | no per-station count is sent |
| submitted steps | count of `status === 'submitted'` | ditto |
| points | `step.grade_upper` (nullable) and `submission.grade_awarded` | no per-station totals are sent |
| empty station | `station.steps.length === 0` | |
| unavailable station | **nothing** — there is no such field | derived from the above only |
| current step | **nothing** — no `is_current` flag | derived; see §19 |

`progress.submitted_count` exists but is journey-wide and counts submitted **and**
approved together, so it is useless per station and is not used.

## 19. Exact state rules and precedence

Full table in [PHASE-1-MAP-STATE-MATRIX.md](./PHASE-1-MAP-STATE-MATRIX.md).
Precedence, first match wins:

1. **`unavailable`** — `steps.length === 0`
2. **`completed`** — at least one step and every step `approved` (delegated to
   `isStationComplete()` in `@/lib/journey-progress`, so the map and the list
   cannot disagree about "done")
3. **`awaiting`** — not completed, **no actionable step**, at least one `submitted`
4. **`current`** — has an actionable step
5. **`locked`** — steps exist, none reachable

**Actionable** = `!step.is_locked && status !== 'submitted' && status !== 'approved'`.

Rules 3 and 4 cannot both fire: `awaiting` requires that no actionable step
remains. The backend's unlock rule is read, never re-implemented — the resolver
consumes `is_locked` and computes nothing about prerequisites.

`station.is_locked` is honoured through rule 5 rather than short-circuiting rule
4. If the server has unlocked a step inside the station, that work is real and
the student should reach it. Approvals do land out of order:
`AttendanceController::store()` and `CommunityController::bulkApprove()` both
approve without consulting a lock, which can leave a station flagged locked while
holding reachable work. There is a test for that case.

## 20. How `awaiting` is derived, and why it had to exist

`StepLockResolver` unlocks a step exactly when its immediate predecessor is
`approved`. So a **submitted** step is itself unlocked while everything after it
locks. A station mid-review therefore has no full approval (not `completed`), no
actionable step (not `current`) and a locked tail — and under the old three-state
model it landed on `locked` and rendered a padlock with «مقفلة — أكمل ما قبلها».
That told a student to finish work they had already finished.

`awaiting` is the state that was missing. It carries a clock, amber, the label
«قيد مراجعة الميسّر», and the line «N نشاط بانتظار اعتماد الميسّر». It never
carries a padlock. Four shapes of waiting station are pinned by a regression
test, and the state was photographed on the running page (§25).

The map's own `findMapCurrentStep()` is deliberately **stricter** than
`findCurrentStep()` in `@/lib/journey-progress`, which counts a submitted step as
current because the list view needs somewhere to scroll to. The divergence is the
whole point and is commented at both sites.

## 21. How `unavailable` is derived

`steps.length === 0`, and nothing else. It renders dashed and muted with a
neutral `Minus`, the label «غير متاحة» and the line «لا توجد أنشطة في هذه
المحطة». **No lock icon and no lock explanation**: nothing is being withheld, the
station is simply empty. `unavailableReason` is typed as `'no-steps'` — the only
reason the payload can prove.

## 22. Image-load fallback

The artwork's `<img>` carries `onError`. When it fires:

* the entire overlay is dropped — pins, nameplates, badge and ship all go with
  the picture, so **no invisible hotspot is left over blank space**;
* an Arabic card takes the map's place: «تعذّر تحميل صورة الخريطة»;
* «عرض الرحلة كقائمة» appears when the page passed `onShowList`, which
  `StudentJourneyPage` does because it already owns a list view.

Verified by aborting the PNG request at all four viewports. The escape hatch was
clicked and lands on the list with all 11 step cards rendered and the «قائمة» tab
selected.

## 23. Empty-journey behaviour

`isJourneyMapEmpty(stations)` — no stations across all non-external phases. The
map renders the same style of card («لا توجد محطات في هذه الرحلة بعد») with the
same escape hatch, rather than a blank 16:9 box. Verified at all four viewports
by emptying `phase.stations` in flight.

## 24. Unmatched anchor

Unchanged from T03 and deliberately **not** wired into the state model: a station
whose anchor came from the fallback still resolves its real state. Falling back
is a configuration gap in the artwork mapping, not a fact about the student's
work. The one dev-only console warning per station still fires. No production
visual distinction was added — it would tell the student something about our
configuration rather than about their journey.

---

# T07 — accessible interaction and status UI

## 25. Browser verification

Real page, `http://localhost:8080/journey`, live Laravel API, live journey data
(journey 1, phase 5, stations 2–5). Playwright/Chromium, `deviceScaleFactor: 2`,
`locale: ar-SA`, and `hasTouch`/`isMobile` at 390 × 844.

Auth was a real Sanctum token for student 4, injected into `sessionStorage`.
**It was revoked after the run** (`phase1-map-states-check`, 0 remaining). Every
state other than the real one was produced by rewriting the `/student/journey`
response **in flight, in the browser**. **The database was not touched.**

28 captures — six scenarios by four viewports, plus both motion modes for
`progress` — and 3 extra artefacts.

| Scenario | 1440×900 | 1366×768 | 768×1024 | 390×844 | What was checked |
|---|---|---|---|---|---|
| 1. current station | ✅ | ✅ | ✅ | ✅ | pin lit, «أنت هنا» present, clickable, ship moored at that station's stop |
| 2. completed station | ✅ | ✅ | ✅ | ✅ | emerald check, «مكتملة», not clickable |
| 3. **awaiting station** | ✅ | ✅ | ✅ | ✅ | amber clock, «قيد مراجعة الميسّر», **no padlock**, not clickable |
| 4. locked station | ✅ | ✅ | ✅ | ✅ | padlock, «مقفلة», not clickable, still focusable |
| 5. unavailable / empty station | ✅ | ✅ | ✅ | ✅ | dashed neutral, «غير متاحة», no lock wording |
| 6. empty journey | ✅ | ✅ | ✅ | ✅ | card instead of a blank map, no hotspots |
| 7. missing map image | ✅ | ✅ | ✅ | ✅ | card, overlay dropped, escape hatch works |
| 8. keyboard-only | ✅ | ✅ | ✅ | ✅ | see §26 |
| 9. reduced motion | ✅ | ✅ | ✅ | ✅ | see §29 |
| 10. mobile legend | — | — | — | ✅ | collapsed by default, expands on tap, `aria-expanded` flips |
| 11. touch | — | — | — | ✅ | tapping a non-clickable station opens its card |

Screenshots live in the session scratchpad (`…/scratchpad/states/`) and are not
committed — a verification artefact, not a fixture. Captured: every scenario at
every viewport; both motion modes;
`extra-awaiting-preview-{1440x900,390x844}.png`;
`extra-keyboard-focus-{1440x900,390x844}.png`; `extra-broken-escape-hatch.png`;
`*-legend-open.png`; `*-touch.png`.

## 26. Keyboard behaviour

Measured, not asserted: focus was placed on the first station and Tab walked the
rest, at every viewport and in every scenario that renders a map.

| Behaviour | Result |
|---|---|
| Tab reaches every station | ✅ 4 / 4, in journey order |
| Tab reaches **non-actionable** stations too | ✅ — they are real `<button>`s with `aria-disabled`, never `disabled`, because a `disabled` button drops out of the tab order and would leave a keyboard user unable to read any station's status but their own |
| Focus opens the station's preview | ✅ `aria-describedby` points at the card on all 4 |
| Focus ring visible | ✅ `outline: 2px solid` plus a white ring with a dark offset, on every pin |
| Enter / Space activate a clickable station | ✅ native `<button>` semantics; no key handling of our own |
| Escape closes the preview | ✅ previews 1 → 0 at every viewport |
| Escape does not move focus | ✅ focus stays on the station |
| Focus is never trapped | ✅ the card takes no focus and contains none |
| Hover-only behaviour | none — every path is reachable by focus and by tap |

The nameplate is a second click target for the same station, so it is
`tabIndex={-1}` and `aria-hidden`: the pin already carries the name and status,
and hearing each station twice is noise.

## 27. Accessible names

Built by `buildStationAccessibleName()` and read back off the live DOM:

* «الأكتشاف والحافزية، مكتملة، 4 من 4 نشاط معتمد»
* «الفهم والاكتساب، محطتك الحالية، أنت هنا، 1 من 3 نشاط معتمد، اضغط للمتابعة»
* «الفهم والاكتساب، قيد مراجعة الميسّر، 1 من 3 نشاط معتمد، 1 بانتظار المراجعة»
* «الأنعكاس والتأثير، مقفلة، 0 من 3 نشاط معتمد»
* «قمرة المعرفة بالمهارات، غير متاحة»

Title, status, «أنت هنا» when current, counts, the waiting count when non-zero,
and the action hint when clickable. `title` attributes are not used anywhere. A
test asserts that every state's label appears in the name, so no station is ever
distinguished by colour alone.

## 28. Preview card

Opens on hover, on keyboard focus and on tap. Contents:

station title · status label with its icon · progress bar · approved / total ·
submitted count when above zero · earned / available points **only when
`Σ grade_upper > 0`** · the state's detail line · «اضغط للمتابعة» when clickable.

| Rule | How |
|---|---|
| Dismiss with Escape | handled on the map frame, so it works wherever focus is |
| Does not trap focus | the card is inert content: `pointer-events-none`, no focusable children |
| Does not cover its own anchor | opens above or below the pin by `resolvePreviewPlacement()`, never over it |
| Stays inside the map | see below |
| RTL | `dir="rtl"`, numbers wrapped `dir="ltr"` so «1 / 3» does not reverse |
| Reduced motion | `motion-reduce:animate-none motion-reduce:duration-0` |

**Every one of the 16 cards (4 stations × 4 viewports) was measured against the
map frame, in both the short and the tall card shape.** That measurement caught
two real defects:

1. **`animate-in` carries `animation-fill-mode: both`**, so the enter keyframe's
   `translate3d(0,0,0)` stuck to the card permanently and cancelled its centring
   `-translate-x-1/2`. Two stations' cards hung 50 px and 10 px off the right
   edge of the map at 390 px. Fixed by splitting placement (outer element) from
   animation (inner element) — the same lesson as the ship's bob in §12: a
   transform animation **replaces**, it does not add.
2. **The desktop card cannot fit a 200 px-tall map.** At 390 px the taller
   `awaiting` card overflowed by 19 px below one pin and 28 px above another.
   Fixed by making the mobile card compact — tighter padding, the points row and
   the action hint hidden below `sm`, the detail line clamped to one line. The
   status, the counts and the waiting count all stay.

After both fixes: **16 / 16 inside the frame, in both card shapes, at all four
viewports.**

## 29. «أنت هنا» and reduced motion

* Always visible beside the current station — not only on hover.
* **Additional** to the nameplate, which still shows the station's title.
* Visually distinct from all three of: the ship (a drawn vessel on the water),
  the status icon (inside the pin disc) and the nameplate (a dark plate beside
  the pin). It is a small filled pill with a live dot — the same mark the list
  view uses for the current activity, so the two views speak one language.
* Included in the station's accessible name.
* Placed above the pin, or **below** it when the anchor sits above y = 20 %,
  where there is no room above. `resolvePreviewPlacement()` decides, and the
  preview's clearance grows to 26 px when the badge is on the same side, so the
  two never stack.

At 390 × 844 the badge measures 60.8–74.6 % × 2.7–11.0 % and is **inside the
frame**. It sits above its pin and adds nothing to the discovery ship overlap —
the discovery station is not the current one in any photographed state, and were
it current its badge would render *below* its pin (y = 14 < 20), clear of the
sails at 3–15 % where the drawn hull is 29–38 %.

**Reduced motion**, measured under `prefers-reduced-motion: reduce` at all four
viewports: the parallax layer reports `transform: none`, the ship reports
`animation-name: none` while staying present and correctly placed, the badge's
live dot stops pinging, the pin's pulse/glow/breathe are not rendered at all, and
the preview card's enter animation is disabled. Every state, label and position
is unchanged — nothing is conveyed by motion alone.

## 30. Legend

Seven entries: the five station states plus «أنت هنا» and the ship. Every entry
carries an **icon and text**, never colour alone, plus a one-line hint.

| Requirement | How |
|---|---|
| Arabic, RTL | `dir="rtl"` |
| Collapsible on mobile | a toggle rendered only below `sm`, with `aria-expanded` + `aria-controls` |
| Expanded by default on desktop | the list is `hidden sm:grid`; the toggle is `sm:hidden`, so a control that cannot change anything is never reachable |
| State in component state only | `useState`, no storage |
| Keyboard accessible | a real `<button>` |
| Reduced-motion safe | only the chevron rotates, and `motion-reduce:transition-none` |

Verified at 390 × 844: collapsed on load (`aria-expanded="false"`, list hidden),
expanded on tap (`aria-expanded="true"`, list visible). At 768 px and above the
list is shown and the toggle is absent.

## 31. Visual states

| State | Icon | Colour | Label | Pulse | Clickable |
|---|---|---|---|---|---|
| completed | `Check` | emerald 600 | مكتملة | no | no |
| current | `Flag` | primary | محطتك الحالية | only when `isHere` | **yes** |
| awaiting | `Clock` | amber 500 | قيد مراجعة الميسّر | no | no |
| locked | `Lock` | slate 400, muted | مقفلة | no | no |
| unavailable | `Minus` | slate, **dashed** ring | غير متاحة | no | no |

The pulse, the glow and the breathe now belong to `isHere` rather than to
"current" — the map keeps exactly one loud element. The map artwork itself was
not touched.

## 32. Existing unresolved visual issues (F)

1. **Discovery nameplate over the drawn ship at 390 px.** Not fixed, and not
   made worse. The verified anchor was not moved. The nameplate still measures
   12.6–37.3 % against a hull at 29–38 % at 390 px, and grazes the stern at
   768 px. The responsive options offered (smaller offset, compact label, wrap)
   all trade legibility for overlap on a plate that is already at `text-[9px]`;
   moving «أنت هنا» does not help, because the badge is not what overlaps. Left
   as a designer's call — it is an aesthetic overlap, not a legibility or
   correctness failure.
2. **Artwork route order vs data order.** Unchanged and undisturbed: stations
   were not reordered and the dotted trail was not redrawn. Documented in §15.3.
3. **Understanding ship stop.** Unchanged at (52, 58) — the verified water stop.
   Not moved onto land.

## 33. Tests

`src/components/journey/map/mapStationState.test.ts` — **38 tests**.
Total suite: **66 passing** (28 from T03 plus 38), `npx vitest run`.

| Required | Covered by |
|---|---|
| station state resolution | 8 tests, one per rule plus in-progress and the out-of-order-approval case |
| state precedence | 4 tests, one per boundary between adjacent rules |
| **submitted-is-not-locked regression** | 2 tests — four station shapes asserted `not.toBe('locked')`, plus one asserting the label and detail carry no lock wording |
| accessible label builder | 4 tests, including one that every state's label reaches the name |
| legend item definitions | 4 tests — order, wording shared with the states, every hint non-empty, frozen |
| preview metrics | 7 tests — counts, points from approved work only, points omitted when unconfigured, «أنت هنا», clickability |
| empty journey detection | 1 test |
| image-error interaction disablement | **not unit-testable** — the project has no React Testing Library and T06/T07 was not the place to add one. Verified in a real browser instead, at all four viewports: the artwork's `onError` drops the whole overlay, so no pin, nameplate or ship survives to be clicked |

All pure-function tests. No DOM testing stack was installed.

## 34. Baseline diff

| Gate | Baseline | After T06 + T07 | Delta |
|---|---|---|---|
| `npx tsc -p tsconfig.app.json --noEmit` | 31 errors | **31 errors** | **0** — none in the new or changed files |
| `npm run build` | passes | **passes** (14.9 s) | — |
| `npm run lint` | 62 problems (27 errors, 35 warnings) | **62 problems (27 errors, 35 warnings)** | **0** |
| `npm run test` | 28 passing | **66 passing** | +38 |

Zero new TypeScript errors, zero new lint issues, build green, all 28 earlier
tests still pass. No pre-existing baseline problem was fixed. **No backend file
was changed, so no backend test was run.**

## 35. Unresolved issues after T06/T07

1. **The discovery nameplate / drawn-ship overlap at 390 px persists** (§32.1).
2. **The artwork's trail order still disagrees with the data order** (§15.3).
3. **Two stations can resolve to `current` at once** if a facilitator approves
   out of order. Only one is ever `here`, so the badge, the pulse and the ship
   stay unambiguous, but two pins would read as open. This is honest — both
   *are* open — yet it has never been seen on real data and was not photographed.
4. **The mobile preview card drops the points row, the action hint and the
   second line of the detail.** Forced by a 200 px-tall map frame; the status,
   counts and waiting count all survive. A student on a phone who wants points
   sees them in the list view.
5. **No DOM-level test covers the components.** The state model is thoroughly
   unit-tested and the components were verified in a real browser, but a
   refactor of `JourneyMapAnchor` could regress `aria-describedby` or the tab
   order without a test failing. Adding React Testing Library is the fix, and is
   a decision beyond this task.
6. **One journey shape was exercised** — four stations in one non-external
   phase. The fallback anchor tiers are still test-only.

## 36. T08 — explicitly not implemented

Confirmed not started, no partial code, no dead scaffolding: zoom, pan, reset,
focus-current. `MapFocusRegion` remains a type in `mapAnchors.ts` with no values
and no consumer.

Also untouched, as instructed: the ActivityRenderer migration, every backend
file, every route, every migration, progress percentages, `StepLockResolver`,
and `content_json`.
