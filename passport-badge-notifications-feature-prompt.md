# Claude Code Prompt — Passport & Badge issuance notifications + emails, and journey‑complete alert

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). Backend first, then tests, then verify.
>
> **Depends on P1 (`notifications-core-feature-prompt.md`)** for `App\Notifications\GenericNotification`.
> Merge P1 first.

---

## Goal

At the finish line of the journey, fire three things from the existing eligibility job:

1. **Passport issued →** the student gets a **database notification** *and* an **email**:
   **«تم إصدار جواز المعرفة المهاري»**, with a link to their passport (PDF / shareable page).
2. **Badge issued** (`has_badge`) **→** the student gets a **database notification** *and* an **email**:
   **«تم حصولك على شارة المؤثر المهاري»**, with the **badge image**.
3. **Whole journey completed →** the student's **teacher** gets a database notification:
   «أكمل الطالب {name} الرحلة كاملة».

All three must be **idempotent** — the job re‑runs on every step approval, so each alert fires **once**.

## What exists (verified — read before editing)

- `backend/app/Jobs/CheckPassportEligibility.php` — dispatched from `SubmissionController@approve` on
  every approval. It: (a) has a **completion gate** (~lines 52–75) that `return`s early until the student
  finishes every actionable, non‑external step; (b) checks the absolute `passport_threshold` /
  `badge_threshold` from the active `Journey`; (c) creates/refreshes one `PassportRecord`
  (`has_badge`, `total_score`, `category_id`, `fields_json`, `issued_at`); (d) calls
  `PassportPdfService::resolveBadge($record)` + `->generate($record)` to fill `badge_path` / `pdf_path`.
  **It sends nothing today.**
- `backend/app/Models/PassportRecord.php` — `uuid`, `pdf_path`, `badge_path`, `has_badge`,
  `student()` relation. `resources/views/passport/certificate.blade.php` is the existing PDF template.
- The client‑side celebration (`src/hooks/use-threshold-celebration.ts` +
  `ThresholdCelebrationDialog.tsx`) is a **separate** in‑browser confetti moment — leave it. This prompt
  adds the durable **server‑side** DB notification + email that persist in the inbox and mailbox.

## Scope decisions (don't re‑ask)

- **Idempotency via two new nullable timestamp columns on `passport_records`:**
  `passport_notified_at`, `badge_notified_at`. Send the passport alert only when
  `passport_notified_at` is null; the badge alert only when `has_badge && badge_notified_at` is null;
  stamp them after sending. (The record is authoritative and survives job re‑runs.)
- **Journey‑complete teacher alert fires right after the completion gate passes** (so it triggers even
  for a student who finished but fell short of the passport threshold). It's guarded by a
  notifications‑table existence check (no natural column exists for it):
  `type='journey_complete'` for that teacher+student already present → skip.
- **DB row = `GenericNotification` (database channel); rich email = dedicated Mailables** (`PassportIssuedMail`,
  `BadgeIssuedMail`) with blade views — cleaner than `toMail`. Emails link to the **public passport page**
  `{frontend_url}/passport/{uuid}` (always resolvable, shareable) and the badge email embeds the badge image.
- **Never fail the job on a mail/notify error** — wrap each in try/catch + `Log::warning`. The passport
  record and PDF are the source of truth; alerts are best‑effort.
- Uses `config('app.frontend_url')` — if P3 already added it, reuse it; otherwise add
  `'frontend_url' => env('FRONTEND_URL', env('APP_URL'))` to `config/app.php`.

## BACKEND

### 1) Migration — `backend/database/migrations/2026_07_16_000001_add_notified_at_to_passport_records_table.php`

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('passport_records', function (Blueprint $table) {
            $table->timestamp('passport_notified_at')->nullable()->after('issued_at');
            $table->timestamp('badge_notified_at')->nullable()->after('passport_notified_at');
        });
    }

    public function down(): void
    {
        Schema::table('passport_records', function (Blueprint $table) {
            $table->dropColumn(['passport_notified_at', 'badge_notified_at']);
        });
    }
};
```

Add both columns to `PassportRecord::$fillable` and cast them `'datetime'` in `casts()`.

### 2) Mailables

`backend/app/Mail/PassportIssuedMail.php`:

```php
<?php

namespace App\Mail;

use App\Models\PassportRecord;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class PassportIssuedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public PassportRecord $record) {}

    public function build()
    {
        $record = $this->record->loadMissing('student', 'category');

        return $this->subject('تم إصدار جواز المعرفة المهاري')
            ->view('emails.passport.issued', [
                'name'        => $record->student?->name ?? '',
                'domain'      => $record->fields_json['domain'] ?? ($record->category?->name_ar ?? ''),
                'passportUrl' => rtrim(config('app.frontend_url'), '/').'/passport/'.$record->uuid,
            ]);
    }
}
```

`backend/app/Mail/BadgeIssuedMail.php` — same shape, subject **«تم حصولك على شارة المؤثر المهاري»**,
view `emails.passport.badge`, and pass a resolvable badge image URL:

```php
'badgeUrl' => $record->badge_path
    ? \Illuminate\Support\Facades\Storage::disk('public')->url($record->badge_path)
    : null,
'passportUrl' => rtrim(config('app.frontend_url'), '/').'/passport/'.$record->uuid,
```

### 3) Views (RTL Arabic, inline CSS — mirror `emails/admin/temporary-password.blade.php`)

- `resources/views/emails/passport/issued.blade.php`: greeting «مبروك يا {{ $name }}!», line
  «لقد أصدرت جواز المعرفة المهاري في مجال {{ $domain }}.», a «عرض الجواز» button → `$passportUrl`.
- `resources/views/emails/passport/badge.blade.php`: «تهانينا يا {{ $name }}!», line «حصلت على شارة
  المؤثر المهاري 🏅», `@if($badgeUrl)<img src="{{ $badgeUrl }}" alt="شارة المؤثر" width="180" />@endif`,
  a «عرض جوازك وشارةك» button → `$passportUrl`.

### 4) The job — `backend/app/Jobs/CheckPassportEligibility.php`

Add imports: `use App\Mail\PassportIssuedMail; use App\Mail\BadgeIssuedMail;
use App\Notifications\GenericNotification; use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;` (`Log` is already imported).

**(a) Teacher journey‑complete** — insert immediately **after** the completion gate passes (right after
the `if ($actionableStepIds->isNotEmpty()) { ... }` block, ~line 75, before the threshold `return`s):

```php
$this->notifyTeacherJourneyComplete($this->studentId);
```

**(b) Passport + badge** — at the very end of `handle()`, after the PDF/badge `try/catch`, add:

```php
$this->notifyStudentArtifacts($record, $hasBadge);
```

**(c) Helper methods** on the job:

```php
private function notifyTeacherJourneyComplete(int $studentId): void
{
    try {
        $student   = User::find($studentId);
        $teacherId = DB::table('teacher_student')->where('student_id', $studentId)->value('teacher_id');
        if (! $student || ! $teacherId) return;

        $already = DB::table('notifications')
            ->where('notifiable_id', $teacherId)
            ->where('notifiable_type', User::class)
            ->where('data->type', 'journey_complete')
            ->where('data->student_id', $studentId)
            ->exists();
        if ($already) return;

        User::find($teacherId)?->notify(new GenericNotification(
            type: 'journey_complete',
            title: 'إكمال الرحلة',
            description: 'أكمل الطالب '.$student->name.' الرحلة كاملة.',
            link: '/teacher/journey/students/'.$studentId,
            extra: ['student_id' => $studentId],
        ));
    } catch (\Throwable $e) {
        Log::warning('Journey-complete notification failed', ['student' => $studentId, 'e' => $e->getMessage()]);
    }
}

private function notifyStudentArtifacts(PassportRecord $record, bool $hasBadge): void
{
    $student = $record->student ?: User::find($record->student_id);
    if (! $student) return;

    // Passport — once.
    if ($record->passport_notified_at === null) {
        try {
            $student->notify(new GenericNotification(
                type: 'passport',
                title: 'تم إصدار جواز المعرفة المهاري',
                description: 'مبروك! أصبح جوازك المهاري جاهزاً.',
                link: '/dashboard',
                extra: ['passport_uuid' => $record->uuid],
            ));
            if (! empty($student->email)) {
                Mail::to($student->email)->send(new PassportIssuedMail($record));
            }
            $record->forceFill(['passport_notified_at' => now()])->save();
        } catch (\Throwable $e) {
            Log::warning('Passport notification failed', ['student' => $student->id, 'e' => $e->getMessage()]);
        }
    }

    // Badge — once, only when earned.
    if ($hasBadge && $record->badge_notified_at === null) {
        try {
            $student->notify(new GenericNotification(
                type: 'badge',
                title: 'تم حصولك على شارة المؤثر المهاري',
                description: 'أعلى وسام في الرحلة — شارة المؤثر المهاري 🏅',
                link: '/dashboard',
                extra: ['passport_uuid' => $record->uuid],
            ));
            if (! empty($student->email)) {
                Mail::to($student->email)->send(new BadgeIssuedMail($record));
            }
            $record->forceFill(['badge_notified_at' => now()])->save();
        } catch (\Throwable $e) {
            Log::warning('Badge notification failed', ['student' => $student->id, 'e' => $e->getMessage()]);
        }
    }
}
```

> The passport is only ever *issued* once the completion gate passed **and** the threshold was met, so
> `notifyStudentArtifacts` runs only for real passports. The teacher alert is separate so a
> finished‑but‑below‑threshold student still tells their teacher the journey is done.

## Tests (Pest) — `backend/tests/Feature/PassportBadgeNotificationTest.php`

`uses(RefreshDatabase::class)`, `Notification::fake()`, `Mail::fake()`. Reuse the setup the existing
passport/journey tests use to drive `CheckPassportEligibility` to issue a record (search `tests/` for
`CheckPassportEligibility` or `PassportRecord`; mirror it). Assert:

- Running the job for a student who just crossed the passport threshold → a `PassportRecord` exists,
  `Notification::assertSentTo($student, GenericNotification::class)` (a `passport` one), and
  `Mail::assertSent(PassportIssuedMail::class)`; `passport_notified_at` is set.
- **Re‑running the job does not send a second** passport notification/email (idempotent).
- Crossing the badge threshold → a `badge` notification + `Mail::assertSent(BadgeIssuedMail::class)`,
  `badge_notified_at` set; re‑run sends no duplicate.
- The assigned teacher gets exactly one `journey_complete` notification, even across re‑runs.
- A below‑threshold but journey‑finished student → teacher gets `journey_complete`, student gets **no**
  passport/badge alert.

## Definition of done

- [ ] `php artisan migrate` adds the two columns; `php artisan test` green; `pint` clean; `analyze` clean.
- [ ] Manual (tinker): dispatch `CheckPassportEligibility::dispatchSync($studentId)` for a qualifying
      student → the student's bell shows «تم إصدار جواز المعرفة المهاري», the mailbox/log has the passport
      email with a working «عرض الجواز» link; badge likewise when earned; the teacher's bell shows the
      completion alert. Running it again adds nothing.

## Constraints

1. Idempotent: passport/badge via the new `*_notified_at` columns; teacher via the notifications lookup.
2. DB notifications use `GenericNotification` (P1 contract, `type` ∈ `passport|badge|journey_complete`).
3. Rich emails via dedicated Mailables/views; link to `{frontend_url}/passport/{uuid}`.
4. Every alert wrapped so the job never fails because of it; do not touch the PDF/badge generation logic.
5. Do not remove the client‑side confetti celebration — this is the durable server‑side complement.
