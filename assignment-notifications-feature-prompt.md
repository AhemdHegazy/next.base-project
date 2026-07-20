# Claude Code Prompt — Notify teacher & student on assignment (إسناد طالب لميسر)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). Backend first, then a test, then verify.
>
> **Depends on P1 (`notifications-core-feature-prompt.md`)** for `App\Notifications\GenericNotification`
> and the per‑role notification inboxes. Cut this branch from a base that already contains P1
> (or merge P1 first).

---

## Goal

When a student is assigned to a teacher, **both** the teacher and the student get an in‑app
notification:

- **Teacher →** «تم إسناد طالب جديد إليك: {student name}»
- **Student →** «تم إسنادك إلى الميسر: {teacher name}»

This is **in‑app (database) only** — the request says *notification*, not email. (Email on account
events is a separate feature, P3.)

## Where assignment happens (verified)

- `backend/app/Domain/Users/Actions/AssignStudentToTeacher.php` —
  `execute(User $teacher, User $student, User $assignedBy)`. Called by the admin single‑assign route.
- `backend/app/Http/Controllers/Api/Admin/AssignmentController.php` — `assign()` resolves
  `$teacher`/`$student` and calls the action. Route: `POST /api/admin/assignments`.
- `backend/app/Http/Controllers/Api/Admin/UserController.php` — `autoAssignStudents(User $user)`
  bulk‑attaches up to 100 unassigned students to one teacher. Route:
  `POST /api/admin/users/{user}/auto-assign-students`.

## Scope decisions (don't re‑ask)

- **A dedicated action `App\Domain\Users\Actions\NotifyAssignment`** does the notifying, so both the
  single‑assign and (optionally) the auto‑assign paths reuse it and controllers stay thin.
- **Single assign notifies both parties.** **Bulk auto‑assign notifies only each student** (and skips
  the teacher, or sends the teacher **one** summary notification) — assigning 100 students must not
  spam the teacher with 100 rows. Default: notify each student + one teacher summary «تم إسناد {n} طالباً إليك».
- **`type` = `assignment`.** Links: teacher → `/teacher/students`, student → `/journey` (the student's
  home is the journey). Both use the P1 `data` key contract (`type/title/description/link`).
- Notifications must **never break the assignment**: wrap dispatch so a mail/notify failure can't roll
  back the pivot write (assignment already committed before we notify).

## BACKEND

### 1) New action — `backend/app/Domain/Users/Actions/NotifyAssignment.php`

```php
<?php

namespace App\Domain\Users\Actions;

use App\Models\User;
use App\Notifications\GenericNotification;
use Illuminate\Support\Facades\Log;

class NotifyAssignment
{
    /** Notify one student + their teacher that the student was assigned. */
    public function forSingle(User $teacher, User $student): void
    {
        try {
            $teacher->notify(new GenericNotification(
                type: 'assignment',
                title: 'طالب جديد',
                description: "تم إسناد الطالب {$student->name} إليك.",
                link: '/teacher/students',
            ));

            $student->notify(new GenericNotification(
                type: 'assignment',
                title: 'تم إسنادك إلى ميسر',
                description: "تم إسنادك إلى الميسر {$teacher->name}.",
                link: '/journey',
            ));
        } catch (\Throwable $e) {
            Log::warning('Assignment notification failed', ['teacher' => $teacher->id, 'student' => $student->id, 'e' => $e->getMessage()]);
        }
    }

    /** Notify each student individually + the teacher once, for a bulk auto-assign. */
    public function forBulk(User $teacher, \Illuminate\Support\Collection $students): void
    {
        try {
            foreach ($students as $student) {
                $student->notify(new GenericNotification(
                    type: 'assignment',
                    title: 'تم إسنادك إلى ميسر',
                    description: "تم إسنادك إلى الميسر {$teacher->name}.",
                    link: '/journey',
                ));
            }

            if ($students->isNotEmpty()) {
                $teacher->notify(new GenericNotification(
                    type: 'assignment',
                    title: 'طلاب جدد',
                    description: 'تم إسناد '.$students->count().' طالباً إليك.',
                    link: '/teacher/students',
                ));
            }
        } catch (\Throwable $e) {
            Log::warning('Bulk assignment notification failed', ['teacher' => $teacher->id, 'e' => $e->getMessage()]);
        }
    }
}
```

### 2) Single assign — `backend/app/Http/Controllers/Api/Admin/AssignmentController.php`

Inject and call the action after `AssignStudentToTeacher::execute` succeeds (only notify on a real,
committed assignment):

```php
public function assign(AssignStudentRequest $request, AssignStudentToTeacher $action, NotifyAssignment $notify): JsonResponse
{
    $teacher = User::findOrFail($request->teacher_id);
    $student = User::findOrFail($request->student_id);

    $action->execute($teacher, $student, $request->user());
    $notify->forSingle($teacher, $student);   // ← after the pivot is written

    return response()->json(['success' => true, 'data' => null, 'message' => 'Student assigned'], 201);
}
```

Add `use App\Domain\Users\Actions\NotifyAssignment;` at the top.

### 3) Bulk auto‑assign — `backend/app/Http/Controllers/Api/Admin/UserController.php`

In `autoAssignStudents`, after `$user->assignedStudents()->attach($pivotRows);`, load the freshly
assigned students and notify:

```php
$user->assignedStudents()->attach($pivotRows);

app(\App\Domain\Users\Actions\NotifyAssignment::class)
    ->forBulk($user, User::whereIn('id', $studentIds)->get(['id', 'name', 'email']));
```

> `$studentIds` is already in scope (the ids just attached). Keep everything else in the method as‑is.

## Tests (Pest) — `backend/tests/Feature/AssignmentNotificationTest.php`

`uses(RefreshDatabase::class)`. Use `Notification::fake()` and assert dispatch rather than DB rows:

- Build an admin, a teacher and a student **in the same `area_id`** (the action aborts 422 otherwise),
  `actingAs($admin,'sanctum')`, `POST /api/admin/assignments` with `{teacher_id, student_id}` →
  `assertCreated`; then `Notification::assertSentTo($teacher, GenericNotification::class)` and
  `Notification::assertSentTo($student, GenericNotification::class)`.
- Optionally: auto‑assign a couple of unassigned students in the teacher's department →
  each student is `assertSentTo`, teacher gets exactly one.

> Assignment guards (same area, ≤100) live in `AssignStudentToTeacher`; put the teacher & student in
> the same area so the happy path runs.

## Definition of done

- [ ] `php artisan test` green (new test passes); `pint` clean; `composer analyze` no new errors.
- [ ] Manual: assign a student to a teacher in the admin UI → both users' bells increment; each sees
      the right Arabic line; opening the notification navigates to `/teacher/students` (teacher) or
      `/journey` (student).
- [ ] A failing notify never rolls back the assignment (the pivot row still exists).

## Constraints

1. Notify **after** the assignment is committed; never let notification errors bubble up.
2. In‑app (database) channel only — no email here.
3. Reuse `GenericNotification` + the P1 `type/title/description/link` contract; `type='assignment'`.
4. Bulk assign must not send the teacher one row per student.
