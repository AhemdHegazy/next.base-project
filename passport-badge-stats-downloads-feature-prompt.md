# Claude Code Prompt — P4 · Passport/badge stats per domain + view/download for facilitator, coordinator & admin

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). Independent of P2/P3 (reads data that already exists),
> but naturally the last piece. Backend counters first, then the UI panels + download actions, then verify.
> Match `CLAUDE.md`.

---

## Goal

Give the **الميسر (facilitator = teacher)**, **المنسق (coordinator = manager)** and **الأدمن (admin)**:

1. **View + download** each qualifying student's **جواز المعرفة (passport PDF)** and **شارة المؤثر
   المهاري (badge image)** — for every student who earned them, within that role's scope.
2. **Counts**, visible at a glance:
   - How many students earned the **passport** — total **and per skill‑domain (مجال / category)**.
   - How many earned the **المؤثر المهاري** badge (`has_badge`) — total **and per domain**.

Scope by role: admin sees everyone; manager sees their department's students; teacher (facilitator) sees
their assigned students.

## Data that already exists (verified)

- **`passport_records`**: one per student (`student_id` unique) — `category_id`, `has_badge`,
  `total_score`, `pdf_path`, `badge_path`, `uuid`. `has_badge=true` ⇒ earned the المؤثر المهاري badge.
  A row existing ⇒ earned the passport. `category_id` = the domain the passport was issued on.
- **Categories** = the skill domains (`categories.name_ar`, `.color`).
- **Admin overview** `Api/Admin/JourneyOverviewController@overview` (route `GET admin/journey/overview`)
  already returns `summary.passports_issued` + `summary.badges_issued` and per‑area/manager/teacher rows
  each with `passports_count` + `badges_count`. It does **not** yet break passports/badges down **by
  category**. `@students` (route `GET admin/journey/students`, filters `filter=passport|badge`) returns
  rows with `has_passport`, `has_badge`; `@studentDetail` returns `passport.{pdf_url,badge_url}`.
  Frontend page `src/pages/admin/JourneyOverviewPage.tsx`; service `adminApi.journeyOverview`.
- **Manager**: `Api/Manager/JourneyController` (`GET manager/journey/overview`, `map`,
  `teacherStudents`); page `src/pages/manager/JourneyPage.tsx`; `managerApiService.ts`. Students list
  `GET manager/students` (`ManagerUserController@students`) already emits a `passport` summary
  (`PassportSummaryResource`, includes `pdf_url`, `badge_url`).
- **Teacher (facilitator)**: `Api/Teacher/JourneyController` (`GET teacher/journey`, `map`, `queue`,
  `studentDetail`); pages under `src/pages/teacher/journey/`; `teacherApiService.ts`. Students list
  `GET teacher/students` (`TeacherStudentController`). The shared `PassportBadge`
  (`src/components/shared/PassportBadge.tsx`) already renders passport/badge chips + `badge_url` and links
  to `passport_url` on student rows/details (per `passport-badge-display-feature-prompt.md`).
- **`PassportSummaryResource`** already exposes `has_passport, has_badge, total_score, badge_url, pdf_url,
  passport_uuid, passport_url`.

## Scope decisions (don't re‑ask)

- **Add a reusable per‑category breakdown** computed once and used by all three roles. Add a private
  helper (a small service or a trait method) `passportBadgeByCategory(Collection $studentIds): array`
  returning, for each category that has ≥1 passport:
  ```json
  [ { "category_id": 2, "name_ar": "المهارات الرقمية", "color": "#…",
      "passports_count": 14, "badges_count": 5 }, … ]
  ```
  plus totals `{ passports_total, badges_total }`. Compute with two grouped queries (no N+1):
  `PassportRecord::whereIn('student_id',$ids)->selectRaw('category_id, count(*) c, sum(has_badge) b')->groupBy('category_id')`.
  Put it where all three controllers can call it (e.g. `App\Domain\Passport\Services\PassportStats` or a
  `HasPassportStats` trait in `App\Http\Controllers\Api\Concerns`).
- **Scope the student‑id set per role** using each controller's existing scoping (admin = all active
  students; manager = department students, same logic as `JourneyOverviewController@students` `manager`
  case; teacher = `teacherAssignment.teacher_id = me` / `me->students`).
- **Downloads reuse existing URLs** — `pdf_url` (passport PDF) and `badge_url` (badge image) from
  `PassportSummaryResource` / the detail endpoints. No new file endpoints; the badge "image download" is
  just the `badge_url` (optionally the P3 name‑composited variant on the student side — here a plain
  download of the earned badge is enough). Make sure each role's student list/detail actually carries
  `pdf_url` + `badge_url` (admin `@students` currently returns only `has_passport`/`has_badge` — add
  `pdf_url`/`badge_url` there so the row can offer downloads).
- All Arabic + RTL, shadcn + lucide; counts as clean **stat tiles + a per‑domain table/cards** (follow the
  `dataviz` conventions for the number display — simple, legible, domain colour as the only accent).

## BACKEND

### 1) Shared stats helper

Create `App\Domain\Passport\Services\PassportStats` with:

```php
/** @param \Illuminate\Support\Collection<int,int> $studentIds */
public function byCategory(\Illuminate\Support\Collection $studentIds): array
{
    if ($studentIds->isEmpty()) {
        return ['totals' => ['passports_total' => 0, 'badges_total' => 0], 'categories' => []];
    }
    $rows = \App\Models\PassportRecord::whereIn('student_id', $studentIds)
        ->selectRaw('category_id, COUNT(*) as passports, SUM(has_badge) as badges')
        ->groupBy('category_id')->get()->keyBy('category_id');

    $categories = \App\Models\Category::orderBy('order')->get(['id','name_ar','color'])
        ->map(fn ($c) => [
            'category_id'     => $c->id,
            'name_ar'         => $c->name_ar,
            'color'           => $c->color,
            'passports_count' => (int) ($rows[$c->id]->passports ?? 0),
            'badges_count'    => (int) ($rows[$c->id]->badges ?? 0),
        ])
        ->filter(fn ($r) => $r['passports_count'] > 0)->values();

    return [
        'totals' => [
            'passports_total' => (int) $rows->sum('passports'),
            'badges_total'    => (int) $rows->sum('badges'),
        ],
        'categories' => $categories,
    ];
}
```
(Passports with a null `category_id` fall outside every row — acceptable, or add a «غير محدد» bucket if
you prefer; note the choice in a comment. `SUM(has_badge)` works for MySQL boolean columns.)

### 2) Admin — `JourneyOverviewController@overview`

Add `'passport_stats' => app(PassportStats::class)->byCategory($students->pluck('id'))` to the response
(`$students` is already loaded). Keep the existing `summary.passports_issued`/`badges_issued`.

### 3) Admin — `JourneyOverviewController@students`

Add `pdf_url` + `badge_url` to each row so the drill‑down (and the `filter=passport|badge` views) can
offer downloads:

```php
'pdf_url'    => $passport?->pdf_path   ? Storage::disk('public')->url($passport->pdf_path)   : null,
'badge_url'  => $passport?->badge_path ? Storage::disk('public')->url($passport->badge_path) : null,
```
(`$passportByStudent` already selects the record per student — add `pdf_path`,`badge_path` to that
`get([...])`.)

### 4) Manager — `Manager/JourneyController@overview`

Compute the manager's student‑id set (its department students — reuse the same predicate as
`JourneyOverviewController@students` `manager` case, scoped to the authed manager's `department_id`) and
add `'passport_stats' => app(PassportStats::class)->byCategory($ids)` to the payload. The manager students
list already carries `passport.{pdf_url,badge_url}` via `PassportSummaryResource`.

### 5) Teacher (facilitator) — `Teacher/JourneyController@dashboard` (and/or `map`)

Add `'passport_stats' => app(PassportStats::class)->byCategory($me->students()->pluck('users.id'))` to the
facilitator's journey dashboard payload. Ensure the teacher students list/detail expose `pdf_url` +
`badge_url` (via `PassportSummaryResource` or the same inline pattern) so the facilitator can download.

> No new routes — extend existing overview/dashboard responses and the student rows.

## FRONTEND

### 6) Shared stats panel — `src/components/passport/PassportStatsPanel.tsx`

Props `{ stats: { totals: {passports_total, badges_total}, categories: {category_id,name_ar,color,passports_count,badges_count}[] } }`.
Render, RTL:
- Two headline **stat tiles**: «حاصلون على جواز المعرفة: {passports_total}» and «حاصلون على المؤثر
  المهاري: {badges_total}» (lucide `BadgeCheck` / `Award`).
- A per‑domain block: for each category, a card/row with the domain name (accented by `color`) and two
  numbers — «الجواز: {passports_count}» و«المؤثر المهاري: {badges_count}» — optionally a tiny bar. Follow
  `dataviz` (legible numbers, domain colour as the only accent, works in light/dark).

Reused by all three role pages.

### 7) Downloads — small shared control

`src/components/passport/PassportDownloads.tsx`: given `{ pdf_url, badge_url, name }`, render «تحميل الجواز»
(→ `pdf_url`) and «تحميل الشارة» (→ `badge_url`) as `download`/`target=_blank` buttons, each disabled/hidden
when its url is null. Drop this into each role's student row/detail (admin overview drill‑down, manager &
teacher student detail) alongside the existing `PassportBadge`.

### 8) Wire the panels in

- **Admin** `src/pages/admin/JourneyOverviewPage.tsx`: render `<PassportStatsPanel stats={data.passport_stats}/>`
  near the summary tiles; add `<PassportDownloads …/>` in the students drill‑down rows (the
  `filter=passport|badge` list) using the new `pdf_url`/`badge_url`.
- **Manager** `src/pages/manager/JourneyPage.tsx`: render the same panel from `overview.passport_stats`;
  add downloads in the student detail/list (data already on `passport`).
- **Teacher** the facilitator journey dashboard (`src/pages/teacher/journey/TeacherJourneyDashboard.tsx`
  or `JourneyPage.tsx`): render the panel from `passport_stats`; add downloads in
  `src/pages/teacher/journey/StudentJourneyDetail.tsx` / `StudentDetailPage.tsx`.
- Update `adminApiService.ts` / `managerApiService.ts` / `teacherApiService.ts` types only if they
  strongly type these payloads (most use `Record<string, unknown>` — just read the new keys).

## Tests

Backend Pest — `backend/tests/Feature/PassportStatsTest.php`:
- Seed students across ≥2 categories, some with `has_badge=true`. Assert `PassportStats::byCategory`
  returns correct per‑category `passports_count`/`badges_count` and totals.
- `GET admin/journey/overview` includes `passport_stats` with the right numbers; `GET admin/journey/students?filter=badge`
  rows include `pdf_url`/`badge_url`.
- **Scope**: a manager's overview counts only their department's students; a teacher's only their assigned
  students (seed an out‑of‑scope passport holder and assert it's excluded).

Frontend: `npm run build` clean; ESLint clean.

## Definition of done

- [ ] `passport_stats` (totals + per‑domain) on admin, manager and teacher journey payloads, correctly
      scoped; `php artisan test` green; `pint`/`analyze` clean.
- [ ] Admin/manager/teacher each see «كم حصل على الجواز» and «كم حصل على المؤثر المهاري» overall **and per
      مجال**.
- [ ] Each role can download a qualifying student's passport PDF and badge image from the student
      row/detail. `npm run build` green.

## Constraints

1. One shared `PassportStats::byCategory` helper feeding all three roles (no per‑controller re‑implementation,
   no N+1).
2. Counts scoped correctly per role (admin=all, manager=department, teacher=assigned).
3. Downloads reuse `pdf_url` / `badge_url`; add them to the admin `@students` rows where missing.
4. One shared `PassportStatsPanel` + one `PassportDownloads` component across surfaces.
5. Arabic + RTL; `dataviz` conventions for the counts; `CLAUDE.md` throughout.
