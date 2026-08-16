<?php

use App\Domain\Notifications\NotificationMessages;
use Illuminate\Support\Carbon;

/**
 * Guards the house style of every notification message.
 *
 * The copy used to be inlined at fourteen dispatch sites and drifted; these
 * assertions are what stop it drifting again. No database is touched — the
 * builders are pure.
 */

/** Every builder, invoked with representative arguments. */
function allMessages(): array
{
    $on = Carbon::create(2026, 8, 13, 10, 0, 0);

    return [
        'activityAwaitingApproval' => NotificationMessages::activityAwaitingApproval('سارة القحطاني', 'اللقاء التعريفي'),
        'activityApproved' => NotificationMessages::activityApproved('اللقاء التعريفي', 80),
        'activityApprovedNoGrade' => NotificationMessages::activityApproved('اللقاء التعريفي'),
        'activityNeedsRevision' => NotificationMessages::activityNeedsRevision('اللقاء التعريفي', 'أعد صياغة الفقرة'),
        'activityNeedsRevisionNoNote' => NotificationMessages::activityNeedsRevision('اللقاء التعريفي'),
        'attendanceApproved' => NotificationMessages::attendanceApproved('اللقاء التعريفي', $on),
        'attendanceDue' => NotificationMessages::attendanceDue('سارة القحطاني', 'اللقاء التعريفي', $on),
        'attendanceDueNoName' => NotificationMessages::attendanceDue(null, 'اللقاء التعريفي', $on),
        'studentAssignedToTeacher' => NotificationMessages::studentAssignedToTeacher('سارة القحطاني'),
        'studentSelfEnrolled' => NotificationMessages::studentSelfEnrolled('سارة القحطاني'),
        'teacherAssignedToStudent' => NotificationMessages::teacherAssignedToStudent('محمد عبد الله'),
        'studentsAssignedInBulk' => NotificationMessages::studentsAssignedInBulk(3),
        'passportIssued' => NotificationMessages::passportIssued('المهارات الذهنية', $on),
        'badgeIssued' => NotificationMessages::badgeIssued($on),
        'studentPassportIssued' => NotificationMessages::studentPassportIssued('سارة القحطاني', $on),
        'studentBadgeIssued' => NotificationMessages::studentBadgeIssued('سارة القحطاني', $on),
        'journeyCompleted' => NotificationMessages::journeyCompleted('سارة القحطاني', $on),
    ];
}

test('every message has a title and a body', function () {
    foreach (allMessages() as $name => $message) {
        expect($message)->toHaveKeys(['title', 'description']);
        expect(trim($message['title']))->not->toBe('', "[$name] has an empty title");
        expect(trim($message['description']))->not->toBe('', "[$name] has an empty body");
    }
});

test('every body is a real sentence, not a fragment', function () {
    // The old copy was «سارة — اللقاء التعريفي». Anything that short is a label.
    foreach (allMessages() as $name => $message) {
        expect(mb_strlen($message['description']))->toBeGreaterThan(60, "[$name] is too terse");
    }
});

test('no body embeds a URL', function () {
    // Links belong in the notification's `link` field: a bare URL cannot wrap and
    // the notification row clips it.
    foreach (allMessages() as $name => $message) {
        expect($message['description'])->not->toContain('http');
        expect($message['description'])->not->toContain('/journey');
    }
});

test('no message uses a transliteration we have an Arabic word for', function () {
    foreach (allMessages() as $name => $message) {
        $text = $message['title'].' '.$message['description'];
        expect($text)->not->toContain('بادج');
    }
});

test('the subject of each message is named in its body', function () {
    $cases = [
        'activityAwaitingApproval' => ['سارة القحطاني', 'اللقاء التعريفي'],
        'activityApproved' => ['اللقاء التعريفي'],
        'attendanceDue' => ['سارة القحطاني', 'اللقاء التعريفي'],
        'studentAssignedToTeacher' => ['سارة القحطاني'],
        'teacherAssignedToStudent' => ['محمد عبد الله'],
        'journeyCompleted' => ['سارة القحطاني'],
    ];

    $messages = allMessages();

    foreach ($cases as $name => $needles) {
        foreach ($needles as $needle) {
            expect($messages[$name]['description'])->toContain($needle);
        }
    }
});

test('a graded approval states the points and an ungraded one does not', function () {
    expect(NotificationMessages::activityApproved('اللقاء التعريفي', 80)['description'])->toContain('80');
    expect(NotificationMessages::activityApproved('اللقاء التعريفي')['description'])->not->toContain('نقطة');
});

test('a whole grade is not rendered with decimals', function () {
    expect(NotificationMessages::activityApproved('نشاط', 80.0)['description'])->toContain('80 نقطة');
    expect(NotificationMessages::activityApproved('نشاط', 80.0)['description'])->not->toContain('80.0');
});

test('the revision note is quoted when present', function () {
    expect(NotificationMessages::activityNeedsRevision('نشاط', 'أعد صياغة الفقرة')['description'])
        ->toContain('أعد صياغة الفقرة');
});

test('a missing student name falls back rather than printing an empty gap', function () {
    $body = NotificationMessages::attendanceDue(null, 'اللقاء التعريفي')['description'];

    expect($body)->toContain('أحد الطلاب')
        ->and($body)->not->toContain('الطالب  ');
});

test('bulk assignment inflects the student noun and keeps the count', function () {
    expect(NotificationMessages::studentsAssignedInBulk(1)['description'])->toContain('طالبًا واحدًا');
    expect(NotificationMessages::studentsAssignedInBulk(2)['description'])->toContain('طالبين');
    expect(NotificationMessages::studentsAssignedInBulk(3)['description'])->toContain('3')->toContain('طلاب');
    expect(NotificationMessages::studentsAssignedInBulk(20)['description'])->toContain('20')->toContain('طالبًا');
});

test('a date is rendered in Arabic when one is supplied, and omitted when not', function () {
    $on = Carbon::create(2026, 8, 13, 10, 0, 0);

    expect(NotificationMessages::badgeIssued($on)['description'])->toContain('بتاريخ')
        ->and(NotificationMessages::badgeIssued($on)['description'])->toContain('أغسطس');

    expect(NotificationMessages::badgeIssued(null)['description'])->not->toContain('بتاريخ');
});
