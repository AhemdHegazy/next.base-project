# Teacher invite links — student self-enrollment

**Date:** 2026-08-04
**Status:** Approved, ready for planning

## Problem

Every teacher needs a unique, shareable URL. A student who opens that URL creates their own
account and lands directly in that teacher's roster. Teachers send the link over WhatsApp, so
it must be copyable and shareable in one tap from the teacher dashboard, and admins must be
able to fetch or rotate any teacher's link from `/admin/teachers`.

## Starting state

Worth stating plainly, because it changes the size of this work: **students have no
self-registration path today.** `RegisterStaffRequest` says so in a comment — *"students are
enrolled by an admin/import"* — and hard-limits `role` to `teacher|manager`. The legacy
`src/pages/Auth.tsx` signup form posts to that same endpoint and would 422 today.

So this feature introduces student self-registration into a system that deliberately did not
have it. The invite link is the gate that makes that acceptable.

What already exists and is reused:

| Piece | Location |
|---|---|
| Staff self-signup (inactive, pending approval) | `src/pages/StaffRegister.tsx`, `POST /auth/register` |
| Admin people list with per-row actions dropdown | `src/pages/admin/UsersPage.tsx` (`role="teacher"`) |
| Teacher↔student pivot, one teacher per student | `teacher_student` table, `assigned_by` nullable |
| Attach action with area + capacity invariants | `app/Domain/Users/Actions/AssignStudentToTeacher.php` |
| Session/token plumbing | `signIn()` in `src/contexts/AuthContext.tsx` |

## Decisions

| Question | Decision |
|---|---|
| Can students register without a link? | No. The teacher link is the only self-registration path. No generic `/student/register`. |
| Is a link single-use? | No. One permanent, reusable link per teacher. |
| Account state after signup | Active immediately, attached to the teacher immediately. No approval step. |
| Link format | Short opaque code: `{origin}/join/K7m2Xq9pLd` |
| Form fields | Name, email, password, confirm. Nothing else. |
| Area / department / school | Inherited from the teacher, shown read-only. Never chosen by the student. |
| Link that cannot accept a student | Blocked with a specific message. No half-created accounts. |
| Admin controls | Copy, WhatsApp share, and regenerate (rotating kills the old link). |
| Teacher capacity | **50**, down from the current 100. |

### Rejected alternatives

- **Separate `teacher_invite_links` table** — buys per-link expiry, multiple concurrent links,
  and signup analytics. None were asked for; costs a table, a model, and a join on every
  resolve.
- **Teacher numeric ID in the URL** (`?teacher=12`) — no migration needed, but enumerable,
  unrevocable, and leaks the teacher count.
- **Laravel signed URLs** — no storage, but unrevocable without rotating the app key, and ~120
  characters, which is unusable in a WhatsApp message.
- **UUID codes** — same security as the short code, but wraps badly in chat on mobile.

## Data model

### Migration `add_invite_code_to_users_table`

- `invite_code` — `string(12)`, nullable, unique, indexed. Codes are 10 characters; the column
  is sized to 12 to leave headroom without a second migration.
- Backfills a code for every existing `role = 'teacher'` row, so no teacher sees a dead
  dashboard card on deploy.
- `down()` drops the column.

### Code generation

Lives in a `User::saving` model hook, not a controller. A teacher can be created from four
places — `AuthController::register`, admin `UserController::store`, the CSV importer, and
seeders/factories — and a model hook covers all four plus the case where an admin *edits* an
existing user's role to `teacher`.

Rule: if `role === 'teacher'` and `invite_code` is null, generate one, retrying on unique
collision.

Codes are 10 characters from an alphabet with `0`, `O`, `1`, `l`, and `I` removed, so a code
read aloud or retyped off a screenshot cannot land on the wrong teacher.

### Capacity 100 → 50

Introduce `User::MAX_STUDENTS = 50` and replace four hardcoded literals:

| Location | Today |
|---|---|
| `backend/app/Models/User.php:105` | `count() >= 100` |
| `backend/app/Domain/Users/Actions/AssignStudentToTeacher.php:19` | `'reached the 100-student limit'` |
| `backend/app/Http/Controllers/Api/Admin/UserController.php:178` | `$capacity = 100 - $current` |
| `src/pages/admin/AssignmentsPage.tsx:100-111` | `>= 100`, `/ 100`, `< 100` |

**Teachers already holding more than 50 students keep them.** Lowering the cap blocks new
assignments; it does not unassign anyone. Auto-assign and the invite link refuse to add more
until the count drops below 50. Surfacing over-cap teachers for cleanup is explicitly out of
scope.

## Backend API

### Resolve a link — public, `throttle:30,1`

```
GET /api/v1/public/invite/{code}

200 → { teacher: { name }, area, department, school, seats_left }
404   INVITE_NOT_FOUND   unknown or rotated code
403   INVITE_INACTIVE    teacher is_active = false
409   INVITE_FULL        teacher at MAX_STUDENTS
```

### Register — public, `throttle:5,1`

```
POST /api/v1/auth/register-student
{ invite_code, name, email, password, password_confirmation }

201 → { user: { id, name, email, role } }
```

`RegisterStudentRequest` extends plain `FormRequest`, **not** `BaseFormRequest` — the same
reason `RegisterStaffRequest` does. `BaseFormRequest` emits `error.details`, which the SPA's
`extractFieldErrors()` does not read, and every inline field error would render blank.
Attribute names and messages are Arabic, matching `RegisterStaffRequest`.

The three link states are re-checked here, not only on resolve: a student can sit on the form
while the teacher fills up. The write runs in a transaction with `lockForUpdate()` on the
teacher row, so two students submitting simultaneously cannot both take the last seat.

The student is created with `role = 'student'`, `is_active = true`, and `area_id`,
`district_id`, `department_id`, `school_id` copied from the teacher. `address` and `phone` are
left null and collected later from the student profile.

Attachment reuses `AssignStudentToTeacher` rather than a second hand-rolled pivot insert —
that action already owns the same-area and capacity invariants and is the single place those
rules live. One change to it: `$assignedBy` becomes nullable, so `assigned_by = null` reads as
*self-enrolled via link*. The pivot column is already nullable.

The controller performs the friendly pre-checks that return specific Arabic messages and error
codes; the action stays as the last-line invariant guard.

**No token is returned.** The frontend calls the existing `signIn(email, password)` from
`AuthContext` with the credentials the student just typed. This reuses the exact session path
login already takes instead of duplicating token plumbing in a second place.

### Teacher — auth, `role:teacher`

```
GET /api/v1/teacher/invite-link
200 → { code, students_count, capacity, seats_left }
```

### Admin — auth, `role:admin`

```
POST /api/v1/admin/users/{user}/invite-code/regenerate
200 → { invite_code }
422   target is not a teacher
```

`UserResource` gains `invite_code`, gated with `$this->when(...)` to *an admin requester
viewing a teacher*, so it stays off manager, teacher, and student payloads.

### URL construction

The absolute URL is built **client-side** from `window.location.origin + '/join/' + code`,
never on the server. A wrong `APP_URL` in `.env` would otherwise silently ship
`http://localhost` links into real WhatsApp messages.

## Frontend

### `/join/:code` — new public page

`src/pages/StudentJoin.tsx`, registered in `App.tsx` with no route guard. Four states:

1. **Resolving** — spinner while `GET /public/invite/{code}` runs.
2. **Blocked** — one of three full-screen messages, each with a "contact your teacher" hint:
   - `رابط غير صالح` (404)
   - `هذا الرابط غير مفعّل حالياً` (403)
   - `اكتمل العدد` (409)
3. **Form** — name, email, password, confirm, above a read-only panel showing the teacher name
   and school the student is joining.
4. **Submitting** → on success `signIn()` then `navigate('/dashboard')`.

**Visitor already signed in.** The page has no route guard, so a logged-in user can open it.
If a session exists, the form is replaced by a notice naming the signed-in account, with a
button to their own dashboard and a sign-out button that returns them to the form. Silently
showing a signup form to someone who is already authenticated invites a confusing duplicate
account attempt.

**Existing student opening a different teacher's link.** Not supported. The email is already
taken, so the request returns 422 with a field error on `email`. Reassignment between teachers
stays an admin action via `/admin/assignments`. The form surfaces that hint alongside the
email error rather than leaving the student guessing.

Layout reuses the two-panel structure of `StaffRegister.tsx` with a student accent color, so
the auth screens stay one visual system. Error handling follows the project standard:
`handleFormError` into `fieldErrors`, `sonner` toasts, bare inputs with inline
`borderColor: '#ef4444'` (Type C in CLAUDE.md).

### Teacher dashboard card

A hero card at the very top of `src/pages/teacher/Dashboard.tsx`, above the welcome card.

- The URL in an `ltr` monospace box that truncates rather than wraps.
- Copy button: icon swaps to a check for 2s, plus `toast.success('تم نسخ الرابط')`.
- WhatsApp button: opens `https://wa.me/?text=<encoded>` in a new tab with an Arabic invite
  message containing the teacher's name and the link. `wa.me` works for both the mobile app
  and WhatsApp Web.
- Seats counter `{count} / 50`. At capacity the card goes muted and both buttons disable.

The flash animation is a `shimmer` keyframe added to the existing `keyframes` block in
`tailwind.config.ts`, applied under Tailwind's `motion-safe:` prefix — a user with
reduced-motion enabled gets the same card without a permanently pulsing element on their
dashboard.

`navigator.clipboard` requires a secure context. `localhost:8080` qualifies, so dev is fine,
but **production must be served over https or copy will fail**. The rejection is caught and
surfaced as `toast.error('تعذّر نسخ الرابط')` rather than failing silently.

### Admin dialog

A `رابط التسجيل` item in the existing teacher actions dropdown in
`src/pages/admin/UsersPage.tsx`, opening a dialog with the link, copy, WhatsApp share, and
`إنشاء رابط جديد` behind a confirm step, since rotating kills the old link.

### Shared units

So the two surfaces cannot drift apart:

| Unit | Responsibility | Depends on |
|---|---|---|
| `src/components/invite/inviteLink.ts` | `buildInviteUrl(code)`, `whatsappShareUrl(url, teacherName)` — pure functions | nothing |
| `src/components/invite/InviteLinkField.tsx` | URL box + copy + share; the only place clipboard and `wa.me` are touched | `inviteLink.ts`, sonner |
| `src/components/teacher/TeacherInviteCard.tsx` | Hero framing, shimmer, seats counter | `InviteLinkField` |

The admin dialog composes `InviteLinkField` directly and adds its own regenerate button.

## Testing

`backend/tests/Feature/Auth/StudentInviteRegistrationTest.php`:

- Valid code creates an active student, attaches to the teacher, and inherits area /
  district / department / school.
- Unknown code → 404 `INVITE_NOT_FOUND`.
- Deactivated teacher → 403 `INVITE_INACTIVE`.
- Teacher with 49 students accepts the 50th; a teacher at 50 rejects with 409 `INVITE_FULL`.
- Duplicate email → 422 with a field error on `email`, and no partial student row is left
  behind.
- Regenerating a code makes the old link resolve 404 and the new one resolve 200.
- A newly created teacher receives an `invite_code` automatically.
- Backfilled existing teachers have codes.

**Verification honesty:** this backend suite is already red on untouched code — a clean base
run is roughly 212 failed / 101 passed, and `pint` and `phpstan` also fail on code this work
does not touch. The new test file will be run and reported specifically. A green full suite
will not be produced and will not be claimed.

Frontend has no test runner worth wiring up for this; the three screens are verified by running
the app.

## Out of scope

- Link expiry, per-link analytics, or multiple concurrent links per teacher.
- A generic student registration page not behind a teacher link.
- Manager access to teacher invite links.
- Reconciling teachers who already exceed the new 50-student cap.
- Repairing or removing the legacy `src/pages/Auth.tsx` signup form.
