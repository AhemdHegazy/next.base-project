# Phase 1 — map station state matrix

The whole of `resolveMapStationState()` in
[src/components/journey/map/mapStationState.ts](../../src/components/journey/map/mapStationState.ts),
in one table. First matching row wins.

## Inputs

Only these five facts, all of them already in the `/student/journey` payload:

| Fact | Where it comes from |
|---|---|
| `station.steps.length` | payload |
| `step.submission.status` | `not_started` \| `in_progress` \| `submitted` \| `approved` |
| `step.is_locked` | resolved by `StepLockResolver` on the server |
| `station.is_locked` | the server's flag: true when the station's **first** step is locked |
| the journey-wide current step | `findMapCurrentStep()` — the first *actionable* step, scanning stations in order |

**Actionable** = `!is_locked` **and** status is neither `submitted` nor `approved`.
A submitted step is not actionable: the student is waiting, not working.

## Resolution

| # | Input condition | State | Icon | Label | Clickable |
|---|---|---|---|---|---|
| 1 | `steps.length === 0` | `unavailable` | `Minus`, dashed ring | غير متاحة | no |
| 2 | ≥1 step **and** every step `approved` | `completed` | `Check`, emerald | مكتملة | no |
| 3 | not completed, **no** actionable step, ≥1 `submitted` | `awaiting` | `Clock`, amber | قيد مراجعة الميسّر | no |
| 4 | has an actionable step | `current` | `Flag`, primary | محطتك الحالية | **yes** |
| 5 | anything else — steps exist, none reachable | `locked` | `Lock`, muted slate | مقفلة | no |

Precedence is exactly `unavailable → completed → awaiting → current → locked`,
and rows 3 and 4 are mutually exclusive by construction: `awaiting` requires that
no actionable step remains in the station.

## Rows 3 and 5 are the point of this table

The old map had three buckets — done / current / locked — so **row 3 fell into
row 5**: a station whose work was all handed in and waiting on the facilitator
rendered with a padlock and the line «مقفلة — أكمل ما قبلها», telling the student
to finish work they had already finished.

The backend makes this the normal case rather than an edge case. `StepLockResolver`
unlocks a step exactly when its immediate predecessor is `approved`, so a
submitted step is itself unlocked while everything after it is locked. A station
mid-review therefore has: no approved-only set (not row 2), no actionable step
(not row 4), and a locked tail (looks like row 5).

## The «أنت هنا» marker is not a state

`isHere` is a separate flag on the presentation, true for the single station
holding `findMapCurrentStep()`. It drives the badge, the pulse and the ship's
mooring. It is possible — via out-of-order approval, which
`AttendanceController` and `CommunityController::bulkApprove` both perform
without consulting a lock — for two stations to resolve to `current` while only
one is `here`.

## Detail lines

Shown under the status in the preview card. Each is derived, never invented:

| State | Detail | Derived from |
|---|---|---|
| `awaiting` | «N نشاط بانتظار اعتماد الميسّر» | count of `submitted` steps |
| `locked` | «تُفتح بعد اعتماد النشاط الذي قبلها» | the rule `StepLockResolver` documents and enforces |
| `unavailable` | «لا توجد أنشطة في هذه المحطة» | `steps.length === 0` |
| `completed`, `current` | — | the status label says it |

No unlock *requirement* is ever described beyond that one sentence, because the
API does not express one.

## Points

`earnedPoints` / `totalPoints` are present **only** when
`Σ step.grade_upper > 0`. `grade_upper` is nullable per step, so a station can
legitimately carry no points; a «0 / 0 نقطة» row would be noise dressed as
information. Earned counts `grade_awarded` from `approved` steps only — a
submitted step's provisional grade is not the student's yet.

## Journey-level states

| Condition | What renders |
|---|---|
| no stations in any non-external phase | An Arabic empty-state card, plus «عرض الرحلة كقائمة» when the page passes `onShowList` |
| the artwork's `<img>` fires `onError` | An Arabic failure card, same escape hatch. **The whole overlay is dropped** — pins, labels, ship — so no invisible hotspot is left floating over blank space |
| a station matches no configured anchor | It still resolves its real state; it is *not* forced to `unavailable`. It takes the deterministic fallback anchor and, in development only, logs one console warning |
