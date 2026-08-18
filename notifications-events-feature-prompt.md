# Claude Code Prompt — Notifications for the five journey events (teacher / student)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`).
>
> **Read `What already exists` first.** The notification system and **three of the five events are
> already built and firing.** This feature adds only the **two missing teacher notifications**
> (passport, badge), wires the **one missing assignment case** (invite self‑registration), and
> **verifies** the rest with tests. Do **not** rebuild the notification pipeline and do **not** add a
> second notification to any event that already has one — duplicates are the main risk here.
>
> **Database safety (`CLAUDE.md`, repeat in every subagent dispatch):** never
> `migrate:fresh|refresh|reset|rollback`, `db:wipe`, or bare `db:seed`; never `--env=testing`; any new
> column `->nullable()`. Only `php artisan migrate` (additive) and `php artisan test` (Pest →
> disposable `baseproject_test`). This change needs **no migration at all**.

---

## Goal

In‑app (bell) notifications for these five events:

1. A student joins a teacher → **notify the teacher** (student self‑registers via invite link, **or** an
   admin assigns / bulk‑auto‑assigns the student).
2. A student submits an activity (or is waiting on an attendance step) that needs approval → **notify the
   approver** (the assigned teacher).
3. A teacher approves an activity or records attendance → **notify the student**.
4. A student is issued a **passport** → **notify the teacher**.
5. A student earns a **badge** → **notify the teacher**.

---

## What already exists (verified — do NOT rebuild or double‑fire)

**The pipeline is complete.** `App\Notifications\GenericNotification` is the one reusable class
(`type, title, description, link, channels=['database'], extra`), writing to the standard Laravel
`notifications` table and optionally emailing. Every role already has a wired
`NotificationController` (via the `HandlesUserNotifications` trait) and the frontend
`src/components/shared/NotificationBell.tsx` polls unread every 60 s and renders any notification
generically (title + body + link). **`src/lib/notification-link.ts`** follows SPA‑relative links in
place. **So new notifications need zero frontend work and zero schema work** — they appear in the bell
automatically.

Event‑by‑event current state:

| # | Event | Who | Status | Where it fires |
|---|-------|-----|--------|----------------|
| 1a | Admin assigns one student | teacher **+** student | ✅ done | `Api/Admin/AssignmentController@assign` → `NotifyAssignment::forSingle` |
| 1b | Admin bulk auto‑assign | each student + teacher (one summary) | ✅ done | `Api/Admin/UserController@autoAssignStudents` → `NotifyAssignment::forBulk` |
| 1c | **Student self‑registers via invite link** | teacher | ❌ **missing** | invite endpoint doesn't call `NotifyAssignment` yet |
| 2a | Student submits an activity for approval | teacher | ✅ done | `Api/Student/StepController@submit` → `notifyTeacherOfSubmission` («نشاط بانتظار الاعتماد») |
| 2b | Student reaches an attendance step (teacher must act) | teacher | ✅ done | `Api/Teacher/SubmissionController@approve` → `notifyTeacherAttendanceDue` («بانتظار تسجيل الحضور») |
| 2c | Activity that needs **admin** approval | admin | ⚠️ **no such flow exists** — see Scope note | — |
| 3a | Teacher approves an activity | student | ✅ done | `SubmissionController@approve` → `notifyStudent` («تم اعتماد نشاطك») |
| 3b | Teacher requests changes (revise) | student | ✅ done | `SubmissionController@revise` («نشاطك يحتاج إلى تعديل») |
| 3c | Teacher records attendance (present) | student | ✅ done | `Api/Teacher/AttendanceController@store` → `notifyStudentOfAttendance` («تم اعتماد حضورك») |
| 4 | Passport issued | student | ✅ done | `Jobs/CheckPassportEligibility@notifyStudentArtifacts` (guarded by `passport_notified_at`) |
| 4 | Passport issued | **teacher** | ❌ **missing** | — |
| 5 | Badge earned | student | ✅ done | same job (guarded by `badge_notified_at`) |
| 5 | Badge earned | **teacher** | ❌ **missing** | — |
| — | Journey completed | teacher | ✅ already exists | same job → `notifyTeacherJourneyComplete` («إكمال الرحلة») |

**Net: implement only the four ❌ rows** (1c, passport→teacher, badge→teacher) **and verify the ✅ rows
with tests.** Every existing notification is best‑effort (its own `try/catch` + `Log::warning`) and
fires **once** — match that.

---

## Scope decisions (don't re‑ask)

1. **New notifications use the `database` channel only** (in‑app bell), matching every existing
   *teacher‑facing* notification. Email is a one‑word change (`channels: ['database','mail']`) if the
   owner later wants it — do not add it now.
2. **Fire‑once, best‑effort, guarded.** No new columns. Teacher passport/badge/assignment notifications
   are made idempotent with the **notifications‑table existence check** already used by
   `notifyTeacherJourneyComplete` / `notifyTeacherAttendanceDue` (match on `data->type` +
   `data->student_id`).
3. **Event 2c ("activity need admin approval") is deferred.** There is **no admin approval flow** in the
   app today: `activities.approval_indicator` exists but is informational (surfaced once in the student
   step payload, unused in the frontend, no admin approval route or queue). Building admin‑approval
   *notifications* before the admin‑approval *feature* would link to a screen that doesn't exist. An
   optional, clearly‑isolated hook is given at the end — **leave it out unless the owner asks.**
4. **No duplicate notifications.** Events 1a/1b, 2a/2b, 3a/3b/3c, and both student passport/badge
   notifications already exist — do not add a second one. Touch only the four missing rows.

---

## BACKEND (only file edits below — no migration, no routes, no frontend)

### 1) Passport → teacher, and Badge → teacher — `backend/app/Jobs/CheckPassportEligibility.php`

The job already notifies the **student** (`notifyStudentArtifacts`) and already has the exact helper
shape to copy from (`notifyTeacherJourneyComplete`). Add one small helper and two calls.

Add the helper (mirrors `notifyTeacherJourneyComplete`, self‑guarded so it fires once and never affects
the student's once‑guard):

```php
/**
 * Tell the student's teacher their student earned an artifact (passport / badge).
 * Fires once per (teacher, type, student), guarded by a notifications-table lookup
 * since no natural column records it. Best-effort — never fails the job.
 */
private function notifyTeacherOfArtifact(User $student, string $type, string $title, string $description): void
{
    try {
        $teacherId = DB::table('teacher_student')->where('student_id', $student->id)->value('teacher_id');
        if (! $teacherId) return;

        $already = DB::table('notifications')
            ->where('notifiable_id', $teacherId)
            ->where('notifiable_type', User::class)
            ->where('data->type', $type)
            ->where('data->student_id', $student->id)
            ->exists();
        if ($already) return;

        User::find($teacherId)?->notify(new GenericNotification(
            type: $type,
            title: $title,
            description: $description,
            link: '/teacher/journey/students/'.$student->id,   // existing teacher route
            extra: ['student_id' => $student->id],
        ));
    } catch (\Throwable $e) {
        Log::warning('Teacher artifact notification failed', [
            'student' => $student->id, 'type' => $type, 'e' => $e->getMessage(),
        ]);
    }
}
```

Then, inside `notifyStudentArtifacts(PassportRecord $record, bool $hasBadge)`, right after the
`$student` is resolved (and the `if (! $student) return;` guard), add — **outside** the student's
`passport_notified_at` / `badge_notified_at` blocks so a teacher notification is emitted even for a
passport that was issued before this feature existed (the existence check keeps it once‑only):

```php
// Notify the teacher too — once each, independent of the student's once-guards above.
$this->notifyTeacherOfArtifact(
    $student,
    'passport_student',
    'حصل طالبك على الجواز',
    'حصل الطالب '.$student->name.' على جواز المعرفة المهاري.',
);

if ($hasBadge) {
    $this->notifyTeacherOfArtifact(
        $student,
        'badge_student',
        'حصل طالبك على الشارة',
        'حصل الطالب '.$student->name.' على شارة المعرفة بمهارات المستقبل 🏅.',
    );
}
```

Notes: keep the teacher `type` values **distinct** from the student‑facing `passport` / `badge`
(`passport_student` / `badge_student`) so the two never collide in the existence guard or the bell.
`DB`, `Log`, `User`, `GenericNotification` are already imported in this file.

### 2) Invite self‑registration → teacher — event 1c

When a student self‑registers through a teacher's invite link, the teacher must be notified exactly like
an admin assignment does. This lives in the **invite‑link feature**
(`Api/Public/InviteController@register`, see `teacher-invite-link-feature-prompt.md`).

**If that endpoint exists**, add one line immediately after the assignment commits — reuse the same
action the admin controller uses (`NotifyAssignment::forSingle` notifies the teacher *and* welcomes the
student):

```php
// after: $assign->execute($teacher, $student, null);
app(\App\Domain\Users\Actions\NotifyAssignment::class)->forSingle($teacher, $student);
```

`forSingle` is already best‑effort internally (each dispatch guarded), so no extra try/catch is needed.
**If the invite endpoint does not exist yet**, do nothing here and instead add this same line to that
feature when it's built — note it in that prompt's checklist. Admin‑driven assignment (1a/1b) already
notifies and must not be touched.

### 3) Verify (no code) — events 2a, 2b, 3a, 3b, 3c, 1a, 1b

These already fire. Confirm they still do after your edits and cover them with tests below. Do **not**
add new notifications for them.

---

## Tests (Pest — `php artisan test`, hits disposable `baseproject_test`)

Reuse whatever User / journey / activity / submission factories the existing feature tests use. Assert
**presence and single‑fire**, matching on the notification `data->type`.

`backend/tests/Feature/ArtifactTeacherNotificationTest.php`

- A student assigned to a teacher crosses the passport threshold → run
  `(new CheckPassportEligibility($student->id))->handle();` → the teacher has **one**
  `data->type = passport_student` notification; running the job again does **not** add a second.
- Crossing the badge threshold → teacher gets **one** `badge_student` too. Below badge threshold → none.
- Student with **no** teacher → job completes, issues the passport, and no teacher notification is
  attempted (no error).
- Regression: the **student** still gets their `passport` / `badge` notifications exactly once (guard
  columns unaffected).

`backend/tests/Feature/AssignmentNotificationTest.php` (extend if one exists)

- `POST /admin/assignments` → teacher gets a `assignment` notification (existing behaviour, lock it in).
- *(If the invite endpoint exists)* `POST /public/invite/{code}/register` → the teacher gets a
  `assignment` notification and the student is enrolled.

`backend/tests/Feature/SubmissionNotificationTest.php` (verify existing wiring)

- Student `submit` on an activity → assigned teacher gets `activity` («نشاط بانتظار الاعتماد») once.
- Teacher `approve` → student gets `activity` («تم اعتماد نشاطك»). Teacher `attendance store` (present)
  → student gets «تم اعتماد حضورك». (These already pass or should — they guard the ✅ rows against
  regressions.)

Frontend: `npm run build` clean; ESLint clean. (No frontend files change.)

---

## Definition of done

- [ ] `CheckPassportEligibility` notifies the student's teacher **once** on passport issue
      (`passport_student`) and **once** on badge earn (`badge_student`); links open
      `/teacher/journey/students/{id}`; existing student passport/badge notifications unchanged.
- [ ] Student self‑registration via invite link notifies the teacher (`NotifyAssignment::forSingle`), or
      the line is queued into the invite‑link prompt if that endpoint isn't built yet.
- [ ] No event fires two notifications to the same recipient; every new dispatch is guarded + best‑effort.
- [ ] `php artisan test` green (`pint` / `analyze` clean); `npm run build` green.
- [ ] Manual: approve a student through to a passport/badge → the teacher's bell shows the new rows; the
      student's bell is unchanged; re‑running issuance adds nothing.

## Constraints

1. **Do not rebuild** `GenericNotification`, the notification controllers, the bell, or any existing
   dispatch. Only add the four missing notifications.
2. **No migration, no routes, no frontend.** New notifications surface in the bell automatically.
3. Guarded + best‑effort + **fire‑once** (notifications‑table existence check), matching
   `notifyTeacherJourneyComplete`.
4. Arabic + RTL copy; `database` channel only; teacher `type`s are `passport_student` / `badge_student`.

---

## OPTIONAL — event 2c, only if the owner explicitly wants it (recommend: defer)

There is **no admin approval flow** today, so this notifies admins about submissions they have no screen
to act on. Include only on request. If asked: in `Api/Student/StepController@submit`, after the existing
`notifyTeacherOfSubmission(...)` call, when `$step->approval_indicator` marks the step admin‑approved
(agree the sentinel with the owner — e.g. `=== 'admin'`), also notify admins:

```php
if ($step->approval_indicator === 'admin') {           // sentinel TBD with owner
    foreach (User::where('role', 'admin')->get() as $admin) {
        try {
            $admin->notify(new GenericNotification(
                type: 'activity_admin_review',
                title: 'نشاط بانتظار اعتماد الإدارة',
                description: $student->name.' — '.$step->title_ar,
                link: '/admin/…',                        // needs an admin approvals screen first
            ));
        } catch (\Throwable $e) {
            Log::warning('Admin review notification failed', ['step' => $step->id, 'e' => $e->getMessage()]);
        }
    }
}
```

Pair this with a real admin approval queue (route + page + approve/revise endpoints) as a **separate
feature** before shipping the notification — otherwise the link goes nowhere.
