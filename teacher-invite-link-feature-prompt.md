# Claude Code Prompt — Teacher invite link: unique per‑teacher student registration URL + dashboard link card

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`).
>
> **Read `What already exists` first — most of the backend is already built.** Do **not** rebuild
> the invite‑code column, the model hook, the public resolve endpoint, the assignment action, or the
> `InviteUnavailable` exception. This feature *finishes* them: one new backend endpoint (student
> self‑registration via a code), one small teacher endpoint (surface the link + seats), and the whole
> frontend (dashboard link card + public join page).
>
> **Database safety (from `CLAUDE.md`, repeat in every subagent dispatch):** never run
> `migrate:fresh|refresh|reset|rollback`, `db:wipe`, or bare `db:seed`; never pass `--env=testing`;
> every new column is `->nullable()`. Only `php artisan migrate` (additive) and `php artisan test`
> (Pest → disposable `baseproject_test`) are allowed. Verify the DB before any schema command:
> `php artisan tinker --execute="echo config('database.connections.mysql.database');"`.

---

## Goal

Every teacher has a **unique registration URL**. A student who opens it lands on a public join page,
registers, and is **automatically enrolled under that teacher** (same area/department/school, no admin
step). The teacher sees the link on **a card at the very top of their dashboard**, with a **copy
button**, a **WhatsApp share button**, and a **flash/shine animation** on the card.

- Dev frontend runs at `http://localhost:8080`, so a link looks like
  **`http://localhost:8080/join/{invite_code}`** (e.g. `.../join/K7mNp3Rs9T`).
- The frontend composes the URL from `window.location.origin`, so it is correct in dev and prod
  without config.
- `http://localhost:8080/teacher/register` (staff self‑registration) and
  `http://localhost:8080/admin/teachers` (admin teachers list) already exist and are **left unchanged**.

---

## What already exists (verified — do NOT rebuild)

**Backend**

- **`users.invite_code`** — migration `backend/database/migrations/2026_08_04_000001_add_invite_code_to_users_table.php`
  adds `string('invite_code', 12)->nullable()->unique()` and backfills every existing teacher.
- **Auto‑generation for every teacher** — `App\Models\User::booted()` has a `saving` hook that sets a
  fresh `invite_code` whenever `role === 'teacher'` and the code is empty. This covers **all four
  creation paths** (public registration, admin create, CSV import, seeders) plus an admin changing a
  user's role to teacher. `User::generateInviteCode()` uses a confusion‑free alphabet (no `0/O/1/l/I`),
  length 10. **So "for each teacher registered or created by admin" is already satisfied.**
- **`User` helpers** — `const MAX_STUDENTS = 50`, `assignedStudents()` (pivot `teacher_student` with
  `assigned_at, assigned_by`), `isAtCapacity()`, `students()`. `invite_code` is **not** in `$hidden`.
- **Public resolve endpoint** — `GET /public/invite/{code}` → `App\Http\Controllers\Api\Public\InviteController@show`
  (throttle `30,1`, registered in `backend/routes/api.php`). Returns
  `{ teacher: { name }, area, department, school, seats_left }` and throws `InviteUnavailable` for the
  three refusals.
- **`App\Exceptions\InviteUnavailable`** — self‑rendering, single source of the three Arabic messages +
  codes: `notFound()` → 404 `INVITE_NOT_FOUND`, `inactive()` → 403 `INVITE_INACTIVE`, `full()` → 409
  `INVITE_FULL`. Render shape is `{ success:false, error:{ message, code } }`.
- **`App\Domain\Users\Actions\AssignStudentToTeacher`** — `execute(User $teacher, User $student, ?User $assignedBy = null)`.
  `assignedBy = null` is exactly "student enrolled themselves via an invite link." Validates roles,
  **same area**, and capacity inside a `DB::transaction`; replaces any existing assignment.
- **`teacher_student`** pivot — `student_id` is `unique()`, `assigned_by` nullable, `assigned_at` useCurrent.

**Frontend**

- `src/services/teacherApiService.ts` — `teacherApi` object (add an `invite` group).
- `src/pages/teacher/Dashboard.tsx` — teacher dashboard (add the card at the top).
- `src/pages/StaffRegister.tsx` — the closest existing public registration page to model the join page on
  (RTL, `ThemeToggle`, `handleFormError`, show/hide password). The join page is **simpler**: it collects
  only name/email/phone/password — **no** area/department/school selectors (those are inherited).
- `src/App.tsx` — routing (public routes near the top: `/`, `/passport/:uuid`, `/login`, `/teacher/register`…).
- **`animate-shimmer` already exists** in `tailwind.config.ts` (`shimmer` keyframe →
  `100% { transform: translateX(100%) }`, `animation: shimmer 2s infinite`). **Reuse it for the flash —
  no Tailwind config change needed.**
- Form conventions are codified in `CLAUDE.md`: `toast` from `sonner` (never `useToast`),
  `handleFormError(err, setFieldErrors, msg)`, `<FieldError msg={...} />`, `cn(fieldErrors.x && 'border-destructive')`.
- Egyptian phone input: `src/components/forms/EgyptianPhoneInput.tsx`. Post‑login auth hydration lives in
  `src/contexts/AuthContext.tsx` and is used by `src/pages/login.tsx` — reuse that same flow.

---

## Scope decisions (don't re‑ask)

1. **Student invite route is `/join/:code`** (public, no route guard). Rationale: the backend author
   already wrote `InviteController` for "the public /join/{code} screen," and `/teacher/register` is
   taken by staff self‑registration. (If the owner later prefers `/register/:code`, it is a one‑line
   change in `App.tsx` + the URL the dashboard composes.)
2. **Students enrolled via a link are immediately active and auto‑logged‑in.** Set `is_active = true`
   unconditionally (there is no "student auto‑approve" setting; students are normally active). On
   success the API returns a Sanctum token and the join page lands the student on `/dashboard`.
3. **The student inherits the teacher's `area_id`, `department_id`, `school_id`.** This is what makes
   `AssignStudentToTeacher`'s same‑area check pass and keeps the student inside the correct hierarchy.
   The join form does **not** ask for location.
4. **New student‑registration endpoint is public and separate** from `/auth/register` (which is
   staff‑only). Do not touch the staff flow.
5. **Teacher sees the link via a dedicated `GET /teacher/invite-link`** endpoint returning the code + seat
   counts. (The code also already rides along on `/auth/me`, but the dedicated endpoint gives the seat
   numbers and keeps the card self‑contained.)
6. **Additive only.** New migration columns (if any) are `->nullable()`. Do not modify existing response
   fields other pages read.

---

## BACKEND

### 1) `RegisterStudentRequest` — `backend/app/Http/Requests/Auth/RegisterStudentRequest.php`

Model it on `RegisterStaffRequest` (extend the **plain** `FormRequest`, not `BaseFormRequest`, so 422
renders as `{message, errors}` for the SPA's `extractFieldErrors()`). Collect only account fields — no
role, no location:

```php
public function authorize(): bool { return true; }

public function rules(): array
{
    return [
        'name'     => 'required|string|max:200',
        'email'    => 'required|email|max:255|unique:users,email',
        'password' => ['required', 'confirmed', \Illuminate\Validation\Rules\Password::min(8)],
        'phone'    => 'nullable|string|max:20',
    ];
}
```

Reuse the Arabic `attributes()` / `messages()` wording from `RegisterStaffRequest` (name/email/password/phone
lines only). Include `email.unique => 'هذا البريد الإلكتروني مسجّل بالفعل.'`.

### 2) Student self‑registration — add `register()` to `InviteController`

Keep resolve + register in one controller. Refactor the three refusal checks in `show()` into a private
resolver so both methods word the refusals identically:

```php
/** The single place the three refusals are decided, shared by show() and register(). */
private function resolveTeacherOrFail(string $code): User
{
    $teacher = User::with(['area', 'department', 'school'])
        ->where('role', 'teacher')
        ->where('invite_code', $code)
        ->first();

    if (! $teacher)              throw InviteUnavailable::notFound();
    if (! $teacher->is_active)   throw InviteUnavailable::inactive();
    if ($teacher->assignedStudents()->count() >= User::MAX_STUDENTS) throw InviteUnavailable::full();

    return $teacher;
}
```

Point `show()` at it (it already returns the display payload). Then add:

```php
public function register(RegisterStudentRequest $request, string $code, AssignStudentToTeacher $assign): JsonResponse
{
    $teacher = $this->resolveTeacherOrFail($code);           // 404 / 403 / 409 with shared copy
    $data    = $request->validated();

    $student = DB::transaction(function () use ($teacher, $data, $assign) {
        $student = User::create([
            'name'          => $data['name'],
            'email'         => $data['email'],
            'password'      => $data['password'],            // hashed by the model's 'password' => 'hashed' cast
            'phone'         => $data['phone'] ?? null,
            'role'          => 'student',
            'is_active'     => true,
            'area_id'       => $teacher->area_id,            // inherit the teacher's hierarchy
            'department_id' => $teacher->department_id,
            'school_id'     => $teacher->school_id,
        ]);

        // assignedBy = null → self‑enrolled via link. Re‑checks role/same‑area/capacity inside its own
        // transaction; the guard above already turned "full" into the friendly 409, this is the backstop.
        $assign->execute($teacher, $student, null);

        return $student;
    });

    $token = $student->createToken('api')->plainTextToken;    // auto‑login, same shape as AuthController@login

    return $this->successResponse([
        'user' => [
            'id' => $student->id, 'name' => $student->name, 'email' => $student->email,
            'role' => $student->role, 'area_id' => $student->area_id,
            'department_id' => $student->department_id, 'school_id' => $student->school_id,
        ],
        'access_token' => $token,
        'token_type'   => 'Bearer',
        'expires_in'   => 31536000,
    ], 'تم إنشاء الحساب بنجاح.', 201);
}
```

Add the imports (`RegisterStudentRequest`, `AssignStudentToTeacher`, `DB`). Register the route in the
**Public** block of `backend/routes/api.php`, right after the resolve route:

```php
Route::post('/public/invite/{code}/register', [InviteController::class, 'register'])->middleware('throttle:5,1');
```

### 3) Teacher's own link — `GET /teacher/invite-link`

Add a method to `App\Http\Controllers\Api\Teacher\ProfileController` (it already handles the teacher's own
record) and register it inside the `Route::prefix('teacher')…role:teacher` group in `api.php`:

```php
// ProfileController
public function inviteLink(Request $request): JsonResponse
{
    $teacher = $request->user();

    // Defensive: the saving hook guarantees this, but if a legacy row is null, minting one here is safe.
    if (empty($teacher->invite_code)) {
        $teacher->save(); // hook fills invite_code for teachers
        $teacher->refresh();
    }

    $count = $teacher->assignedStudents()->count();

    return $this->successResponse([
        'code'           => $teacher->invite_code,
        'students_count' => $count,
        'seats_left'     => max(0, User::MAX_STUDENTS - $count),
        'max_students'   => User::MAX_STUDENTS,
    ]);
}
```

```php
// api.php, inside the teacher group
Route::get('invite-link', [TeacherProfileController::class, 'inviteLink']);
```

> The frontend builds the full URL itself (`window.location.origin + '/join/' + code`); the backend never
> needs to know the SPA origin.

---

## FRONTEND

### 1) Services

**`src/services/teacherApiService.ts`** — add to the `teacherApi` object:

```ts
invite: {
  link: async () => wrap(await laravelGet<{
    code: string; students_count: number; seats_left: number; max_students: number;
  }>('/teacher/invite-link')),
},
```

**`src/services/inviteApiService.ts`** (new) — the two public calls the join page needs:

```ts
import { laravelGet, laravelPost } from '@/integrations/laravel/client';

export interface InviteInfo {
  teacher: { name: string };
  area: string | null;
  department: string | null;
  school: string | null;
  seats_left: number;
}

export interface InviteRegisterPayload {
  name: string;
  email: string;
  phone?: string;
  password: string;
  password_confirmation: string;
}

export interface InviteRegisterResult {
  user: { id: number; name: string; email: string; role: string;
          area_id: number | null; department_id: number | null; school_id: number | null };
  access_token: string;
  token_type: string;
  expires_in: number;
}

export const resolveInvite = (code: string) =>
  laravelGet<InviteInfo>(`/public/invite/${code}`);

export const registerViaInvite = (code: string, payload: InviteRegisterPayload) =>
  laravelPost<InviteRegisterResult>(`/public/invite/${code}/register`, payload);
```

### 2) Teacher dashboard card — `src/components/teacher/TeacherInviteCard.tsx` (new)

Full component, RTL, reusing the existing `animate-shimmer` for the flash. Copy + WhatsApp + seats:

```tsx
import { useEffect, useState } from 'react';
import { Copy, Check, Share2, Link2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { teacherApi } from '@/services/teacherApiService';

export function TeacherInviteCard() {
  const [code, setCode] = useState<string | null>(null);
  const [seatsLeft, setSeatsLeft] = useState<number | null>(null);
  const [studentsCount, setStudentsCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    teacherApi.invite.link()
      .then((r) => {
        setCode(r.data.code);
        setSeatsLeft(r.data.seats_left);
        setStudentsCount(r.data.students_count);
      })
      .catch(() => toast.error('فشل تحميل رابط التسجيل'))
      .finally(() => setLoading(false));
  }, []);

  const inviteUrl = code ? `${window.location.origin}/join/${code}` : '';

  const copy = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast.success('تم نسخ الرابط');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('تعذّر نسخ الرابط');
    }
  };

  const shareWhatsApp = () => {
    if (!inviteUrl) return;
    const msg = `مرحباً 👋 سجّل في المنصة عبر هذا الرابط لتنضم إلى مجموعتي:\n${inviteUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <Card
      dir="rtl"
      className="relative mb-6 overflow-hidden border-primary/30 bg-gradient-to-l from-primary/10 via-primary/5 to-transparent p-5"
    >
      {/* Flash / shine sweep — reuses the existing `animate-shimmer` keyframe. */}
      <div className="pointer-events-none absolute inset-0 -translate-x-full animate-shimmer
                      bg-gradient-to-r from-transparent via-white/40 to-transparent -skew-x-12" />

      <div className="relative flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Link2 className="h-4 w-4" />
            رابط تسجيل الطلاب الخاص بك
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            شارك هذا الرابط مع طلابك — كل من يسجّل عبره ينضم تلقائياً إلى مجموعتك.
            {seatsLeft !== null && (
              <span className="mr-1 font-medium text-foreground"> (مقاعد متبقية: <span dir="ltr">{seatsLeft}</span>)</span>
            )}
          </p>

          <div className="mt-2 flex items-center gap-2 rounded-lg border bg-background/70 px-3 py-2">
            {loading ? (
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> جارٍ التحميل…
              </span>
            ) : (
              <code dir="ltr" className="flex-1 truncate text-sm">{inviteUrl || '—'}</code>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button onClick={copy} disabled={!inviteUrl} className="gap-2">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'تم النسخ' : 'نسخ الرابط'}
          </Button>
          <Button onClick={shareWhatsApp} disabled={!inviteUrl} variant="outline"
                  className="gap-2 border-emerald-500 text-emerald-600 hover:bg-emerald-50">
            <Share2 className="h-4 w-4" />
            واتساب
          </Button>
        </div>
      </div>
    </Card>
  );
}
```

Then render it **as the very first element** inside `TeacherLayout` in `src/pages/teacher/Dashboard.tsx`,
above the "مرحباً بعودتك" welcome card:

```tsx
import { TeacherInviteCard } from '@/components/teacher/TeacherInviteCard';
// ...
return (
  <TeacherLayout title="الرئيسية">
    <TeacherInviteCard />
    {/* existing Welcome card follows … */}
```

### 3) Public join page — `src/pages/public/JoinPage.tsx` (new)

Behavior:

- Read `:code` from the route. On mount call `resolveInvite(code)`.
  - **loading** → skeleton/spinner.
  - **error** → read the API message and show it in a calm card (the three cases already carry the right
    Arabic copy: not found / inactive / full). `LaravelApiError.message` holds the text; no need to switch
    on the code, but you may show a "العودة للرئيسية" link.
  - **success** → header showing `teacher.name` (e.g. «سجّل لدى الميسر: {name}»), and optionally
    `area` + `seats_left`.
- Registration form (name, email, `EgyptianPhoneInput` for phone, password + confirm with show/hide),
  following the `CLAUDE.md` form‑error standard exactly: `useState<Record<string,string>>` for
  `fieldErrors`, `clearFieldError` on change, `cn(fieldErrors.x && 'border-destructive')`, `<FieldError>`,
  and in the catch block `handleFormError(err, setFieldErrors, 'فشل إنشاء الحساب')`.
- On submit → `registerViaInvite(code, payload)`. On success: **persist the token and hydrate auth exactly
  the way `src/pages/login.tsx` does after a successful `login()`** — reuse the same `AuthContext`
  method / `setAccessToken` path already used there — then `navigate('/dashboard')`. Do not invent a new
  auth‑storage mechanism.
- RTL, Arabic, include `ThemeToggle`, and visually echo `StaffRegister.tsx` (same card/spacing language)
  but without the location selectors.

Wire the route in `src/App.tsx`, next to the other public routes (no guard):

```tsx
import JoinPage from "./pages/public/JoinPage";
// ...
<Route path="/join/:code" element={<JoinPage />} />
```

### 4) Animation note

No Tailwind change: `animate-shimmer` already exists. The card above puts an absolutely‑positioned
`-skew-x-12` gradient bar with `animate-shimmer` inside an `overflow-hidden relative` card — that is the
flash/shine sweep. If the owner wants a stronger pulse, add a `flash` keyframe to `tailwind.config.ts`
(additive), but the default reuse is intended.

---

## Tests

**Backend (Pest, reuses whatever User/geo factories the existing tests use). Run with `php artisan test`
(hits the disposable `baseproject_test`).**

- `backend/tests/Feature/InviteRegistrationTest.php`
  - Active teacher with an area → `POST /public/invite/{code}/register` with a valid student payload →
    **201**, response carries `access_token`; a `users` row exists with `role=student`, `is_active=true`,
    and `area_id/department_id/school_id` equal to the teacher's; `teacher_student` has one row linking
    them with `assigned_by = null`.
  - Unknown code → **404** `INVITE_NOT_FOUND`. Inactive teacher → **403** `INVITE_INACTIVE`. Teacher already
    at `User::MAX_STUDENTS` → **409** `INVITE_FULL`. Duplicate email → **422** with an `email` error.
- `backend/tests/Feature/TeacherInviteLinkTest.php`
  - Authenticated teacher → `GET /teacher/invite-link` → **200** with a non‑empty `code` and numeric
    `students_count` / `seats_left` / `max_students`. A student or manager token → **403** (role guard).

**Frontend**

- `npm run build` clean; ESLint clean.

---

## Definition of done

- [ ] `POST /public/invite/{code}/register` creates an active student, inherits the teacher's
      area/department/school, assigns via `AssignStudentToTeacher` (`assigned_by=null`), returns a token;
      the three refusals reuse `InviteUnavailable` copy. Pest green; `pint` / `analyze` clean.
- [ ] `GET /teacher/invite-link` returns the code + seat counts, role‑guarded to teachers.
- [ ] Teacher dashboard shows the link card **at the top** with a working copy button, a WhatsApp share
      button, the shimmer/flash sweep, and "مقاعد متبقية".
- [ ] `/join/:code` resolves the teacher, shows their name, registers the student, auto‑logs‑in, and lands
      on `/dashboard`; the three invalid‑link states show the correct Arabic message.
- [ ] `npm run build` green.
- [ ] Manual: open a teacher dashboard → copy the link → open it in a private window → register → the new
      student appears under `/teacher/students` for that teacher.

## Constraints

1. **Do not rebuild** the invite_code column, the `User` saving hook, `InviteController@show`,
   `InviteUnavailable`, or `AssignStudentToTeacher`. Finish around them.
2. **Additive only** — no destructive DB commands; any new column `->nullable()`; don't change existing
   response fields other pages consume.
3. Student invite route is `/join/:code`; leave `/teacher/register` and `/admin/teachers` unchanged.
4. Students via link are `is_active=true` and auto‑logged‑in; they inherit the teacher's hierarchy.
5. Follow `CLAUDE.md`: `sonner` toasts (never `useToast`), `handleFormError` + `<FieldError>` + `cn`
   border pattern on every form field; Arabic + RTL throughout.
6. Reuse the existing `animate-shimmer`; build the full invite URL from `window.location.origin`.
