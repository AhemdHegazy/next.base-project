<?php

namespace App\Domain\Notifications;

use Illuminate\Support\Carbon;

/**
 * Every in-app notification's wording, in one place.
 *
 * The copy used to be inlined at fourteen dispatch sites, which is why the tone
 * drifted — some messages were a bare fragment, others a full sentence. Keeping
 * it here gives one file to review for register and consistency.
 *
 * House style, applied to every message below:
 *
 * - Formal Modern Standard Arabic (الفصحى). No transliterations — «شارة», never
 *   «بادج».
 * - **Gender-neutral.** `users` has no gender column, so any verb whose subject
 *   is a person's name would be wrong half the time. Prefer a nominal or
 *   impersonal construction: «تمّ انضمام سارة…», never «انضمّ/انضمّت سارة…».
 * - The body answers من / ماذا / متى, then closes with the reader's next step,
 *   naming the destination screen in words. The notification's own `link`
 *   carries the navigation — never put a URL in the text, because a bare URL
 *   cannot wrap and the notification row clips it.
 * - A date is included only when it is a fact the reader cannot infer. The
 *   inbox already renders «منذ ساعة» beside every row, so stamping a date on
 *   something that just happened is noise; a date earns its place when the
 *   event refers to a moment other than now.
 *
 * Each method returns `['title' => …, 'description' => …]`, which the caller
 * spreads into GenericNotification. `type` and `link` stay at the call site on
 * purpose: they are machinery, not copy. Several `data->type` values back
 * once-only guards that read the notifications table, so renaming one would
 * silently re-notify everybody who had already been told.
 */
class NotificationMessages
{
    /** Used when a student's name cannot be resolved. */
    private const UNKNOWN_STUDENT = 'أحد الطلاب';

    /* ── Journey activities ──────────────────────────────────────────────── */

    /** To the facilitator: a student submitted an activity for review. */
    public static function activityAwaitingApproval(string $studentName, string $activityTitle): array
    {
        return [
            'title' => 'نشاط بانتظار الاعتماد',
            'description' => 'قدّم الطالب '.$studentName.' نشاط «'.$activityTitle.'» ويحتاج إلى مراجعتك واعتماده. '
                .'يمكنك الاطّلاع على إجابته واتّخاذ القرار من قائمة الاعتماد في صفحة الرحلة.',
        ];
    }

    /** To the student: the facilitator approved their activity. */
    public static function activityApproved(string $activityTitle, ?float $grade = null): array
    {
        $earned = $grade === null
            ? ''
            : ' وحصلت على '.self::number($grade).' نقطة.';

        return [
            'title' => 'اعتماد نشاطك',
            'description' => 'اعتمد الميسّر نشاط «'.$activityTitle.'».'.$earned.' '
                .'تمّت إضافة النشاط إلى سجلّ تقدّمك، ويمكنك متابعة المحطة التالية من صفحة الرحلة.',
        ];
    }

    /** To the student: the facilitator sent the activity back for revision. */
    public static function activityNeedsRevision(string $activityTitle, ?string $note = null): array
    {
        $reason = filled($note)
            ? ' وقد دوّن الميسّر الملاحظة الآتية: «'.$note.'».'
            : ' وقد دوّن الميسّر ملاحظاته على إجابتك.';

        return [
            'title' => 'نشاطك يحتاج إلى تعديل',
            'description' => 'أعاد الميسّر نشاط «'.$activityTitle.'» إليك للتعديل.'.$reason.' '
                .'راجع الملاحظات وعدّل إجابتك ثمّ أعد إرسال النشاط من صفحة الرحلة.',
        ];
    }

    /* ── Attendance ──────────────────────────────────────────────────────── */

    /** To the student: attendance was registered, which approves the step. */
    public static function attendanceApproved(string $activityTitle, ?Carbon $attendedOn = null): array
    {
        return [
            'title' => 'اعتماد حضورك',
            'description' => 'سجّل الميسّر حضورك في «'.$activityTitle.'»'.self::on($attendedOn).'، '
                .'واعتُمد النشاط ضمن رحلتك. يمكنك متابعة بقيّة المحطات من صفحة الرحلة.',
        ];
    }

    /** To the facilitator: a student reached an attendance step and is waiting. */
    public static function attendanceDue(?string $studentName, string $activityTitle, ?Carbon $since = null): array
    {
        $student = filled($studentName) ? $studentName : self::UNKNOWN_STUDENT;

        return [
            'title' => 'بانتظار تسجيل الحضور',
            'description' => 'أتمّ الطالب '.$student.' جميع الأنشطة السابقة لنشاط «'.$activityTitle.'»'
                .self::on($since).'، وهو الآن بانتظار تسجيل حضوره. '
                .'لا يمكنه متابعة رحلته قبل ذلك، ويمكنك تسجيل الحضور من صفحة حضور النشاط.',
        ];
    }

    /* ── Assignment ──────────────────────────────────────────────────────── */

    /** To the facilitator: an administrator assigned a student to them. */
    public static function studentAssignedToTeacher(string $studentName): array
    {
        return [
            'title' => 'طالب جديد في مجموعتك',
            'description' => 'تمّ إسناد الطالب '.$studentName.' إلى مجموعتك. '
                .'يمكنك الاطّلاع على بياناته ومتابعة تقدّمه واعتماد أنشطته من صفحة «طلابي».',
        ];
    }

    /** To the facilitator: a student joined through their invite link. */
    public static function studentSelfEnrolled(string $studentName): array
    {
        return [
            'title' => 'طالب جديد في مجموعتك',
            'description' => 'تمّ انضمام الطالب '.$studentName.' إلى مجموعتك عبر رابط الدعوة الخاص بك. '
                .'يمكنك الاطّلاع على بياناته ومتابعة بداية رحلته من صفحة «طلابي».',
        ];
    }

    /** To the student: they now have a facilitator. */
    public static function teacherAssignedToStudent(string $teacherName): array
    {
        return [
            'title' => 'إسنادك إلى ميسّر',
            'description' => 'تمّ إسنادك إلى الميسّر '.$teacherName.'، وهو المسؤول عن متابعة رحلتك '
                .'ومراجعة أنشطتك واعتمادها. يمكنك بدء رحلتك ومتابعة محطاتها من صفحة الرحلة.',
        ];
    }

    /** To the facilitator: one summary row for a bulk assignment. */
    public static function studentsAssignedInBulk(int $count): array
    {
        return [
            'title' => 'طلاب جدد في مجموعتك',
            'description' => 'تمّ إسناد '.self::number($count).' '.self::studentWord($count).' إلى مجموعتك دفعة واحدة. '
                .'يمكنك الاطّلاع على قائمتهم ومتابعة تقدّمهم من صفحة «طلابي».',
        ];
    }

    /* ── Passport, badge, journey completion ─────────────────────────────── */

    /** To the student: their passport was issued. */
    public static function passportIssued(?string $domain = null, ?Carbon $issuedOn = null): array
    {
        $inDomain = filled($domain) ? ' في مجال '.$domain : '';

        return [
            'title' => 'إصدار جواز المعرفة المهاري',
            'description' => 'تهانينا! صدر لك جواز المعرفة المهاري'.$inDomain.self::on($issuedOn).' '
                .'تقديرًا لما أنجزته في رحلتك. يمكنك استعراض الجواز وتنزيله ومشاركته من صفحتك الرئيسية.',
        ];
    }

    /** To the student: they earned the badge. */
    public static function badgeIssued(?Carbon $issuedOn = null): array
    {
        return [
            'title' => 'حصولك على شارة المعرفة بمهارات المستقبل',
            'description' => 'تهانينا! حصلت على شارة المعرفة بمهارات المستقبل'.self::on($issuedOn).'، '
                .'وهي أعلى وسام في الرحلة ولا تُمنح إلا لمن أتمّ متطلّباتها كاملة. '
                .'تظهر الشارة الآن على جوازك المهاري، ويمكنك استعراضها من صفحتك الرئيسية.',
        ];
    }

    /** To the facilitator: their student's passport was issued. */
    public static function studentPassportIssued(string $studentName, ?Carbon $issuedOn = null): array
    {
        return [
            'title' => 'حصول أحد طلابك على الجواز',
            'description' => 'صدر جواز المعرفة المهاري للطالب '.$studentName.self::on($issuedOn).' '
                .'بعد استيفائه متطلّبات الرحلة. يمكنك الاطّلاع على جوازه من صفحة متابعة الطالب.',
        ];
    }

    /** To the facilitator: their student earned the badge. */
    public static function studentBadgeIssued(string $studentName, ?Carbon $issuedOn = null): array
    {
        return [
            'title' => 'حصول أحد طلابك على الشارة',
            'description' => 'حصل الطالب '.$studentName.' على شارة المعرفة بمهارات المستقبل'.self::on($issuedOn).'، '
                .'وهي أعلى وسام في الرحلة. يمكنك الاطّلاع على إنجازه من صفحة متابعة الطالب.',
        ];
    }

    /** To the facilitator: their student finished the whole journey. */
    public static function journeyCompleted(string $studentName, ?Carbon $completedOn = null): array
    {
        return [
            'title' => 'إكمال أحد طلابك للرحلة',
            'description' => 'أتمّ الطالب '.$studentName.' جميع محطات الرحلة وأنشطتها'.self::on($completedOn).'. '
                .'يمكنك مراجعة سجلّ إنجازه الكامل من صفحة متابعة الطالب.',
        ];
    }

    /* ── Helpers ─────────────────────────────────────────────────────────── */

    /** «بتاريخ ١٣ أغسطس ٢٠٢٦», or nothing when no date is worth stating. */
    private static function on(?Carbon $date): string
    {
        return $date === null ? '' : ' بتاريخ '.$date->locale('ar')->translatedFormat('j F Y');
    }

    /** Trims a float that happens to be whole, so grades read «٨٠» not «٨٠٫٠٠». */
    private static function number(float|int $value): string
    {
        return (string) (floor((float) $value) === (float) $value ? (int) $value : round($value, 2));
    }

    /** Arabic counts inflect the noun: ٢ طالبين, ٣ طلاب, ١١ طالبًا. */
    private static function studentWord(int $count): string
    {
        return match (true) {
            $count === 1 => 'طالبًا واحدًا',
            $count === 2 => 'طالبين',
            $count >= 3 && $count <= 10 => 'طلاب',
            default => 'طالبًا',
        };
    }
}
