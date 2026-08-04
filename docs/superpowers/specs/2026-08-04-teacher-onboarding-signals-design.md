# Teacher onboarding signals — optional school, receipt mail, activation nudge

**Date:** 2026-08-04
**Status:** Approved, ready for planning
**Builds on:** `2026-08-04-teacher-invite-links-design.md`

## Problem

Three changes to teacher onboarding:

1. School becomes optional when a teacher registers.
2. A teacher is emailed when their account is created.
3. A database notification tells the teacher to add students or share their invite link.

## Starting state

| Path | Account state | Welcome email today | Notification today |
|---|---|---|---|
| Self-registration (`POST /auth/register`) | **inactive**, pending admin approval | none, deliberately | none |
| Admin create (`POST /admin/users`) | **active** (`is_active` defaults to `true`) | yes — `SendWelcomeEmail` with the generated password | none |

`AuthController::register` documents why self-registration sends nothing: *"login() already rejects is_active=false with ACCOUNT_INACTIVE, and the applicant chose their own password, so there is nothing to mail them."*

Reusable machinery that already exists:

| Piece | Location |
|---|---|
| Best-effort welcome mail, never throws | `app/Domain/Users/Actions/SendWelcomeEmail.php` |
| Branded welcome mailable + blade view | `app/Mail/WelcomeAccountMail.php`, `resources/views/emails/account/welcome.blade.php` |
| One-off in-app notification, `['database']` or `['database','mail']` | `app/Notifications/GenericNotification.php` |
| Teacher notification endpoints | `GET/POST /api/v1/teacher/notifications*` |
| Teacher can set their own school later | `TeacherProfilePayload.school_id` in `src/services/teacherApiService.ts` |

Activation has exactly one entry point: `POST /admin/users/{user}/activate` → `SetUserActive`. `UpdateUserRequest` does not accept `is_active`, so the edit form cannot flip it. That single choke point is where the activation signals hang.

## Decisions

| Question | Decision |
|---|---|
| School at teacher registration | Optional. |
| Self-registered teacher, at registration | Short "application received" email. No notification — they cannot log in to see it. |
| Self-registered teacher, at admin approval | Existing welcome email **plus** the onboarding notification. |
| Admin-created teacher (already active) | Existing welcome email (unchanged) **plus** the onboarding notification. |
| Notification channel | `['database']` only. The welcome email is already an email; a second one is spam. |
| Repeat activation | Guarded — the notification is sent once per teacher, ever. |
| Manager visibility of school-less teachers | Accepted as-is. Manager queries are **not** changed. |

### Why the signals are split across two moments

A self-registered teacher cannot log in until an admin approves them, and under the invite-link design their code returns `INVITE_INACTIVE` while inactive. Sending "welcome, share your link with students" at registration instructs them to do two things they are locked out of. So registration gets a receipt, and approval gets the actionable welcome.

### Rejected alternatives

- **Everything at registration** — literal reading of the request, simplest to build, but the teacher is told to act while locked out and their invite link refuses to resolve.
- **Everything at approval only** — fewer emails, but an applicant gets no confirmation their signup worked and no idea what happens next.
- **`GenericNotification` with `['database','mail']`** — one call for both requirements, but it lands a second, plainer email next to the branded welcome.

## Optional school and its cost

`ManagerUserController::teachers()` scopes with `whereHas('school', fn ($q) => $q->where('department_id', $deptId))`, and `students()` does the same. Consequences of a null `school_id`:

- The teacher appears in **no** manager teacher list.
- Students who self-enroll through that teacher's invite link inherit `school_id = null` and are absent from the manager student list too.
- `teacherStudents()` reads `$teacher->school?->department_id` and will not match.

**The manager queries are deliberately not changed** — falling back to `department_id` alters visibility for every existing record, which is far wider than this request.

Mitigation instead:

- The teacher profile already accepts `school_id`, so a teacher can complete it themselves at any time, and manager visibility resumes the moment they do.
- The onboarding notification branches on it: a teacher with no school is pointed at their profile first; a teacher with one is pointed at their dashboard invite card.

This is a known, accepted gap, not an oversight. It is recorded here so nobody debugs "missing teachers" from scratch later.

## Design

### 1. School becomes optional

`RegisterStaffRequest`: `school_id` drops `required_if:role,teacher` and becomes `nullable|integer|exists:schools,id`. The cross-field check in `withValidator()` that a chosen school belongs to the chosen department **stays** — it already runs only when `school_id` is filled.

`StaffRegister.tsx`: the school field loses its client-side required check and gains the `(اختياري)` label the form already supports via `<Label required={false}>`, plus a one-line hint that it can be completed later from the profile.

`StoreUserRequest` (admin create) is **not** relaxed. An admin filling the form has the school in front of them; only self-service signup is being made frictionless.

### 2. Application-received email at self-registration

New `app/Mail/TeacherApplicationReceivedMail.php` + `resources/views/emails/account/application-received.blade.php`, styled after the existing welcome view.

Contents: the account was created, it is pending review, they will be emailed once it is approved, and they cannot sign in before then. No password (they chose it), no invite link (it does not resolve yet).

Dispatched from `AuthController::register` through a new best-effort action `SendApplicationReceivedEmail`, mirroring `SendWelcomeEmail`: wrapped in try/catch, logs a warning, returns bool, **never throws**. A mail outage must not undo a successful registration.

Sent for `teacher` and `manager` alike — both self-register into the same pending state.

### 3. Onboarding notification

New `app/Domain/Users/Actions/SendTeacherOnboarding.php`:

```
execute(User $teacher): bool
```

- Returns `false` immediately unless `role === 'teacher'`.
- **Idempotency:** returns `false` if the teacher already has a notification whose `data->type` is `teacher_onboarding`. No new column — the notifications table is the record. This is what stops a deactivate/reactivate cycle from re-nudging.
- Sends `GenericNotification` on `['database']` only.

Copy branches on whether the teacher has a school:

| `school_id` | Title | Description | Link |
|---|---|---|---|
| set | `مرحباً بك! ابدأ بإضافة طلابك` | `شارك رابط التسجيل الخاص بك مع طلابك لينضموا إلى قائمتك مباشرة.` | `/teacher` |
| null | `أكمل بياناتك ثم ابدأ بإضافة طلابك` | `أضف مدرستك من صفحة الملف الشخصي، ثم شارك رابط التسجيل مع طلابك.` | `/teacher/profile` |

`/teacher` is where the invite card from the linked spec lives, so the notification lands the teacher directly on the thing it is telling them to use.

### 4. Call sites

| Site | Change |
|---|---|
| `AuthController::register` | Call `SendApplicationReceivedEmail`. |
| `UserController::store` | After the existing `SendWelcomeEmail`, call `SendTeacherOnboarding`. Fires only for active teachers. |
| `UserController::activate` | Capture `is_active` **before** the update. If it was false and the user is a teacher, call `SendWelcomeEmail` then `SendTeacherOnboarding`. |

The transition guard matters: re-activating an already-active teacher must send nothing, and the idempotency check inside `SendTeacherOnboarding` is the second line of defence behind it.

## Testing

`backend/tests/Feature/Auth/TeacherOnboardingSignalsTest.php`:

- A teacher can self-register with no `school_id`.
- A supplied `school_id` that does not belong to the chosen department is still rejected.
- Self-registration queues `TeacherApplicationReceivedMail` to the applicant.
- Self-registration creates **no** notification.
- Admin-creating an active teacher produces exactly one `teacher_onboarding` notification.
- Activating an inactive teacher sends the welcome mail and creates the notification.
- Activating an already-active teacher sends nothing.
- Deactivating then re-activating does **not** create a second notification.
- Activating a *manager* creates no teacher notification.
- The notification points at `/teacher/profile` when the teacher has no school, `/teacher` when they do.
- A mail transport failure does not fail registration.

Same verification caveat as the linked spec: this backend suite is already red on untouched code (~212 failed / 101 passed on a clean base), and `pint`/`phpstan` fail pre-existing. Only the new file is run and reported.

## Out of scope

- Changing `ManagerUserController` so school-less teachers and students become visible.
- Making school optional for admin-created users.
- Backfilling notifications for teachers who were activated before this ships.
- Any student-facing email or notification.
