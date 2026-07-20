# Claude Code Prompt — Activity approval notifications (تسليم/اعتماد النشاط)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). Backend first, then tests, then verify.
>
> **Depends on P1 (`notifications-core-feature-prompt.md`)** for `App\Notifications\GenericNotification`
> and the student/teacher inboxes. Merge P1 first.

---

## Goal

Two event notifications around the journey step approval loop:

1. **Student submits a step that needs approval →** notify the student's **teacher**:
   «نشاط بانتظار الاعتماد: {student} — {step}». Opens the teacher approval queue.
2. **Teacher approves the step →** notify the **student**:
   «تم اعتماد نشاطك: {step} — يمكنك متابعة الرحلة». Opens that step.
   *(Bonus, same shape)* **Teacher requests a revision →** notify the student:
   «يحتاج نشاطك إلى تعديل: {step}».

## Where these happen (verified)

- **Submit:** `backend/app/Http/Controllers/Api/Student/StepController.php` → `submit()` (~line 137).
  It `updateOrCreate`s the submission and sets `status = 'submitted'`. That transition is the trigger.
- **Approve / revise:** `backend/app/Http/Controllers/Api/Teacher/SubmissionController.php` →
  `approve()` sets `status='approved'` (and already `CheckPassportEligibility::dispatch(...)`), `revise()`
  sets `status='in_progress'`.
- **Student → teacher link:** the student's teacher is the `teacher_student` pivot
  (`teacher_id` where `student_id = student`). The `User` model has `assignedStudents()` /
  `students()` on the teacher side.

## Scope decisions (don't re‑ask)

- **In‑app (database) only** — the request says *notification*.
- **Notify the teacher on the `submit()` transition to `submitted`** (skip if the student has no
  assigned teacher, and skip re‑notifying if it was already `submitted`). Some steps auto‑resolve, but
  `submit()` always sets `submitted`, so notifying there matches the teacher approval queue exactly.
- **Notify the student inside `approve()` and `revise()`**, using the `$sub->student` + `$sub->step`.
  The approval notification is **separate** from the passport/badge/journey‑complete ones (P5) — this
  one fires per step; P5 fires once at the finish line.
- `type` = `activity` (submit + approve + revise all use it, distinguished by title/body).
- Notifications must be **best‑effort** (wrapped) — a notify failure must never block a submit/approve.

## BACKEND

### 1) Student submit → notify teacher — `StepController@submit`

After the submission is saved as `submitted`, resolve the teacher and notify. Add near the top:
`use App\Notifications\GenericNotification;` and `use Illuminate\Support\Facades\DB;` (if absent).

Right after the `$submission->update([... 'status' => 'submitted' ...])` (before the return), add:

```php
// Notify the assigned teacher that a step is awaiting approval.
if (($submission->wasChanged('status') || $submission->wasRecentlyCreated) && $submission->status === 'submitted') {
    try {
        $teacherId = DB::table('teacher_student')->where('student_id', $submission->student_id)->value('teacher_id');
        if ($teacherId) {
            $step = \App\Models\Activity::find($stepId);
            \App\Models\User::find($teacherId)?->notify(new GenericNotification(
                type: 'activity',
                title: 'نشاط بانتظار الاعتماد',
                description: (auth()->user()->name).' — '.($step?->title_ar ?? 'نشاط'),
                link: '/teacher/journey/queue',
            ));
        }
    } catch (\Throwable $e) {
        \Illuminate\Support\Facades\Log::warning('Submit notification failed', ['step' => $stepId, 'e' => $e->getMessage()]);
    }
}
```

> Confirm the actual variable names in `submit()` (`$submission`, `$stepId`) and the model used for
> steps (`App\Models\Activity`, as elsewhere in this controller). Adapt if the method names them
> differently — the intent is: *when a submission becomes `submitted`, notify the student's teacher once*.

### 2) Teacher approve → notify student — `SubmissionController@approve`

After the existing `$sub->update([... 'status' => 'approved' ...])` and **before/after** the existing
`CheckPassportEligibility::dispatch($sub->student_id);`, add:

```php
try {
    \App\Models\User::find($sub->student_id)?->notify(new \App\Notifications\GenericNotification(
        type: 'activity',
        title: 'تم اعتماد نشاطك',
        description: 'تم اعتماد: '.($sub->step->title_ar ?? 'نشاط').' — يمكنك متابعة رحلتك.',
        link: '/journey/steps/'.$sub->step_id,
    ));
} catch (\Throwable $e) {
    \Illuminate\Support\Facades\Log::warning('Approval notification failed', ['sub' => $sub->id, 'e' => $e->getMessage()]);
}
```

`$sub` already eager‑loads `step` in `approve()`. Keep the `CheckPassportEligibility::dispatch` call —
P5 handles the finish‑line passport/badge/journey‑complete notifications.

### 3) Teacher revise → notify student — `SubmissionController@revise`

After `$sub->update([... 'status' => 'in_progress' ...])`:

```php
try {
    $step = \App\Models\Activity::find($sub->step_id);
    \App\Models\User::find($sub->student_id)?->notify(new \App\Notifications\GenericNotification(
        type: 'activity',
        title: 'نشاطك يحتاج إلى تعديل',
        description: ($step?->title_ar ?? 'نشاط').' — راجع ملاحظات الميسر.',
        link: '/journey/steps/'.$sub->step_id,
    ));
} catch (\Throwable $e) {
    \Illuminate\Support\Facades\Log::warning('Revise notification failed', ['sub' => $sub->id, 'e' => $e->getMessage()]);
}
```

(`revise()` doesn't currently load `step`; fetch it as above or add `->with('step')` to the `findOrFail`.)

## Tests (Pest) — `backend/tests/Feature/ActivityApprovalNotificationTest.php`

`uses(RefreshDatabase::class)`, `Notification::fake()`. You'll need a minimal journey graph — reuse
whatever factory/seed helper the existing journey/step tests use (search `tests/Feature` for a test that
creates an `Activity` step + `StepSubmission`; mirror its setup). Assert:

- A student (assigned to a teacher via `teacher_student`) submitting a step → the **teacher** is
  `Notification::assertSentTo($teacher, GenericNotification::class)` with a title containing «الاعتماد».
- The teacher approving that submission → the **student** is
  `assertSentTo($student, GenericNotification::class)` with «اعتماد» and a `link` to `/journey/steps/{id}`.
- `revise` → student notified with «تعديل».
- A student with **no** assigned teacher submitting → no exception, no teacher notification
  (`Notification::assertNothingSentTo(...)` where applicable).

> If the journey/step setup is heavy, at minimum unit‑test the resolver line (student→teacher lookup)
> and assert the approve/revise notifications with a hand‑built `StepSubmission` + `Activity`.

## Definition of done

- [ ] `php artisan test` green; `pint` clean; `composer analyze` no new errors.
- [ ] Manual: as a student, submit a step → the assigned teacher's bell increments and links to the
      approval queue. Approve it as the teacher → the student's bell increments and links to that step.
      Send it back for revision → the student is notified.
- [ ] No notification path can 500 the submit/approve/revise request.

## Constraints

1. In‑app only; reuse `GenericNotification` with `type='activity'` and the P1 data contract.
2. Wrap every dispatch in try/catch + `Log::warning`; never block the underlying request.
3. Don't remove or reorder the existing `CheckPassportEligibility::dispatch` in `approve()`.
4. Notify the teacher only on a genuine transition to `submitted`, and only when a teacher is assigned.
