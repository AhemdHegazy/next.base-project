# Claude Code Prompt — Show passport & badge on student home + in every students list & user detail

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). Backend first (one relation + one resource +
> eager‑loads), then a shared UI component wired into each surface, then verify.
>
> Reads passport/badge data that already exists (`passport_records`). Independent of the notification
> prompts, but naturally paired with P5/P7.

---

## Goal

Surface the **جواز المعرفة (passport)** and **بادج المؤثر (badge)** a student has earned everywhere a
human looks at that student:

- **Student home** (`/dashboard`) — a card showing the student's own passport + badge (or a "keep going"
  state if not yet earned).
- **Students lists** for **teacher**, **manager** and **admin** — a small passport/badge indicator on
  each student row.
- **User / student detail views** — the same, larger, in the profile/detail panel.

## Data that already exists (verified)

- `passport_records`: one row per student — `student_id`, `uuid`, `pdf_path`, `badge_path`,
  `has_badge` (bool), `total_score`, `category_id`, `issued_at`. Model: `App\Models\PassportRecord`
  (`student()` belongsTo). Badge/PDF files live on the **public** disk.
- `App\Models\User` — students are `role='student'`. Lists: teacher `GET /teacher/students`
  (`Api/Teacher/StudentController`), manager `GET /manager/students` (`Api/Manager/ManagerUserController@students`),
  admin `GET /admin/users?role=student` (`Api/Admin/UserController@index` → `UserResource`), plus the
  admin journey overview `GET /admin/journey/students` (`JourneyOverviewController@students`).
- Student's own passport endpoint already exists: `GET /student/journey/passport` →
  `studentApi.passport.get()`.

## Scope decisions (don't re‑ask)

- **Add a `passportRecord` hasOne relation to `User`** and a compact **`PassportSummaryResource`** so
  every surface emits the *same* shape. No per‑student N+1: eager‑load `passportRecord` in the list queries.
- **Summary shape (the contract for the whole feature):**
  ```json
  { "has_passport": true, "has_badge": true, "total_score": 87,
    "badge_url": "https://.../badge.png", "passport_uuid": "…", "passport_url": "…/passport/{uuid}" }
  ```
  `has_passport` = a `passport_records` row exists; `has_badge` = that row's `has_badge`. Null summary
  (no row) renders nothing / the empty state.
- **One shared React component `PassportBadge`** with a `size` prop (`sm` for list rows, `lg` for detail
  / home) renders the chips + badge image + tooltips. Reused on every surface — build it once.
- All UI Arabic + RTL, shadcn + lucide, per `CLAUDE.md`.

## BACKEND

### 1) Relation + accessor — `backend/app/Models/User.php`

```php
use Illuminate\Database\Eloquent\Relations\HasOne;

public function passportRecord(): HasOne
{
    return $this->hasOne(PassportRecord::class, 'student_id')->latestOfMany();
}
```

### 2) Reusable summary — `backend/app/Http/Resources/PassportSummaryResource.php`

```php
<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class PassportSummaryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'has_passport'  => true,
            'has_badge'     => (bool) $this->has_badge,
            'total_score'   => $this->total_score,
            'badge_url'     => $this->badge_path ? Storage::disk('public')->url($this->badge_path) : null,
            'passport_uuid' => $this->uuid,
            'passport_url'  => rtrim(config('app.frontend_url', config('app.url')), '/').'/passport/'.$this->uuid,
        ];
    }
}
```

### 3) Emit it wherever students are listed / shown

- **`UserResource`** (`backend/app/Http/Resources/UserResource.php`): add
  ```php
  'passport' => $this->whenLoaded('passportRecord', fn () =>
      $this->passportRecord ? new PassportSummaryResource($this->passportRecord) : null),
  ```
  and in `Api/Admin/UserController@index`/`show` add `passportRecord` to the `with([...])` (index) /
  `load([...])` (show). (Guard the list: only students have one, which `whenLoaded` handles.)
- **Teacher list** (`Api/Teacher/StudentController@index`/`show`): eager‑load `passportRecord` and add a
  `passport` key to each row's payload using `PassportSummaryResource` (or `optional`‑map it if the
  controller builds arrays by hand — match its existing style).
- **Manager list** (`Api/Manager/ManagerUserController@students`): same — eager‑load + add `passport`.
- **Admin journey overview** (`JourneyOverviewController@students`): same, if it isn't already exposing
  score/badge — add the `passport` summary so the overview table can show it too.

> Each controller returns slightly different payloads; the rule is uniform: **eager‑load `passportRecord`,
> emit the `PassportSummaryResource` shape under a `passport` key (null when absent).**

## FRONTEND

### 1) Shared component — `src/components/shared/PassportBadge.tsx`

```tsx
import { BadgeCheck, Award } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface PassportSummary {
  has_passport: boolean;
  has_badge: boolean;
  total_score?: number | null;
  badge_url?: string | null;
  passport_uuid?: string | null;
  passport_url?: string | null;
}

export function PassportBadge({ passport, size = 'sm' }: { passport?: PassportSummary | null; size?: 'sm' | 'lg' }) {
  if (!passport?.has_passport) return null;
  const lg = size === 'lg';

  return (
    <div dir="rtl" className={cn('flex items-center gap-2', lg && 'gap-3')}>
      {/* Passport chip */}
      <Tooltip>
        <TooltipTrigger asChild>
          {passport.passport_url ? (
            <a href={passport.passport_url} target="_blank" rel="noopener noreferrer"
               className={cn('inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5', lg && 'px-3 py-1 text-sm')}>
              <BadgeCheck className={cn('h-3.5 w-3.5', lg && 'h-4 w-4')} />
              جواز المعرفة
            </a>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5">
              <BadgeCheck className="h-3.5 w-3.5" /> جواز المعرفة
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent>جواز المعرفة المهاري{passport.total_score != null ? ` — ${passport.total_score} نقطة` : ''}</TooltipContent>
      </Tooltip>

      {/* Badge chip / image */}
      {passport.has_badge && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className={cn('inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 px-2 py-0.5', lg && 'px-3 py-1 text-sm')}>
              {passport.badge_url
                ? <img src={passport.badge_url} alt="بادج المؤثر" className={cn('h-4 w-4 rounded-full object-contain', lg && 'h-6 w-6')} />
                : <Award className={cn('h-3.5 w-3.5', lg && 'h-4 w-4')} />}
              بادج المؤثر
            </span>
          </TooltipTrigger>
          <TooltipContent>بادج المؤثر المهاري</TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
```

### 2) Student home card — `src/pages/student/Dashboard.tsx`

Fetch `studentApi.passport.get()` on mount; when a passport exists, render a celebratory card (use
`PassportBadge size="lg"` + a «تحميل الجواز» button linking to `passport_url` and the badge image when
`has_badge`). When there's no passport yet, show an encouraging «واصل رحلتك لتحصل على جواز المعرفة» state
(reuse the `journey-thresholds.ts` `motivationalMessage` if the journey payload is handy). Keep it a small
card at the top of the dashboard; the full celebration lives on the achievements page (P7).

> The passport endpoint returns the student's own record; map its fields into the `PassportSummary` shape
> (`has_passport` = record present, `has_badge`, `badge_url`, `passport_url`/`pdf_url`, `total_score`).

### 3) Lists — teacher, manager, admin

In each students table, read `row.passport` and render `<PassportBadge passport={row.passport} size="sm" />`
in a new «الإنجازات» column (or inline next to the name). Surfaces:

- Teacher: `src/pages/teacher/StudentsPage.tsx`.
- Manager: `src/pages/manager/StudentsPage.tsx`.
- Admin: `src/pages/admin/UsersPage.tsx` (when the role filter is `student`) and, if it drives a table,
  `src/pages/admin/JourneyOverviewPage.tsx`.

### 4) Detail views

Add `<PassportBadge passport={...} size="lg" />` to each student/user detail panel:

- Teacher: `src/pages/teacher/StudentDetailPage.tsx` and `src/pages/teacher/journey/StudentJourneyDetail.tsx`.
- Admin: the user detail/drawer in `UsersPage.tsx` (or `Users.tsx`) — wherever a single user is shown.
- Manager: the student detail area of `src/pages/manager/StudentsPage.tsx` if it has one.

## Tests

Backend Pest — `backend/tests/Feature/PassportSummaryExposureTest.php`: create a student with a
`PassportRecord` (`has_badge=true`, a `badge_path`), assert `GET /api/admin/users?role=student` (admin)
returns a `passport` object with `has_passport=true`, `has_badge=true`, and a `passport_url` containing
the uuid; a student **without** a record returns `passport: null`. (Repeat one assertion for the teacher
list if its setup is cheap.)

Frontend: `npm run build` clean; ESLint clean on changed files.

## Definition of done

- [ ] Backend eager‑loads `passportRecord` (no N+1 in the lists); `php artisan test` green; `pint`/`analyze` clean.
- [ ] `npm run build` green.
- [ ] Manual: a student who earned a passport (+badge) sees the card on `/dashboard`; the teacher,
      manager and admin students lists show the passport/badge chip on that student's row; opening that
      student's detail shows the larger version; students without a passport show nothing (or the
      encouraging home state).

## Constraints

1. One relation + one `PassportSummaryResource` = one shape everywhere; don't hand‑roll per surface.
2. Eager‑load `passportRecord` in every list query (no N+1).
3. One shared `PassportBadge` component reused on all six+ surfaces.
4. Badge/PDF URLs via the public disk / `{frontend_url}/passport/{uuid}`; RTL Arabic throughout.
