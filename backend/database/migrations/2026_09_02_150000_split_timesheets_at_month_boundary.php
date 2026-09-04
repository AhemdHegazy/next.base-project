<?php

use App\Services\TimesheetWeekSegment;
use Carbon\Carbon;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Split every timesheet that straddles a month end into two segments.
 *
 * A row used to be a whole Sunday–Saturday week, so the week of 30 Aug 2026
 * held 30–31 Aug and 1–5 Sep behind one status and one Submit button, and
 * August could not be closed until a sheet that is mostly September had been
 * dealt with. After this migration a row is a week clipped to one calendar
 * month, which is what makes the denormalised `month` / `year` columns
 * truthful. See {@see TimesheetWeekSegment}.
 *
 * Hours are NOT touched: entries move between rows by `work_date`, so the sum
 * of hours in any calendar month is identical before and after. Everything
 * downstream (payroll, reporting, the monthly commitment) aggregates from
 * `timesheet_entries.work_date` rather than from the owning week, so none of
 * it needs to change — the migration test asserts that rather than trusting it.
 *
 * Watermarks are a PREFIX of a row's date range, so splitting them is just a
 * clamp into each half. A prefix that stops inside the head leaves the tail
 * with no watermark at all, which is exactly "untouched, fully editable".
 */
return new class extends Migration
{
    public function up(): void
    {
        $straddling = DB::table('timesheets')
            ->whereRaw('(YEAR(week_start_date) <> YEAR(week_end_date) OR MONTH(week_start_date) <> MONTH(week_end_date))')
            ->orderBy('week_start_date')
            ->get();

        foreach ($straddling as $sheet) {
            DB::transaction(fn () => $this->split($sheet));
        }
    }

    private function split(object $sheet): void
    {
        $headStart = Carbon::parse($sheet->week_start_date)->startOfDay();
        $headEnd = $headStart->copy()->endOfMonth()->startOfDay();
        $tailStart = $headEnd->copy()->addDay();
        $tailEnd = Carbon::parse($sheet->week_end_date)->startOfDay();

        $submitted = $sheet->submitted_through ? Carbon::parse($sheet->submitted_through)->startOfDay() : null;
        $approved = $sheet->approved_through ? Carbon::parse($sheet->approved_through)->startOfDay() : null;

        // The tail row may already exist if this migration was interrupted
        // part-way; reuse it rather than tripping the unique index.
        $existingTailId = DB::table('timesheets')
            ->where('employee_id', $sheet->employee_id)
            ->where('week_start_date', $tailStart->toDateString())
            ->value('id');

        $tailId = $existingTailId ?? (string) Str::uuid();

        $tailSubmitted = $this->clampToTail($submitted, $tailStart, $tailEnd);
        $tailApproved = $this->clampToTail($approved, $tailStart, $tailEnd);

        $tailRow = [
            'employee_id' => $sheet->employee_id,
            'week_start_date' => $tailStart->toDateString(),
            'week_end_date' => $tailEnd->toDateString(),
            'month' => (int) $tailStart->format('n'),
            'year' => (int) $tailStart->format('Y'),
            'status' => $this->statusFor($sheet->status, $tailSubmitted, $tailApproved),
            'submitted_through' => $tailSubmitted?->toDateString(),
            'approved_through' => $tailApproved?->toDateString(),
            'total_hours' => 0,
            'total_overtime' => 0,
            'submitted_at' => $tailSubmitted ? $sheet->submitted_at : null,
            'approved_by' => $tailApproved ? $sheet->approved_by : null,
            'approved_at' => $tailApproved ? $sheet->approved_at : null,
            'rejection_reason' => $sheet->status === 'rejected' ? $sheet->rejection_reason : null,
            'updated_at' => now(),
        ];

        if ($existingTailId) {
            DB::table('timesheets')->where('id', $tailId)->update($tailRow);
        } else {
            DB::table('timesheets')->insert($tailRow + [
                'id' => $tailId,
                'created_at' => $sheet->created_at ?? now(),
            ]);
        }

        // Move the tail month's entries. This is the only thing that touches
        // hours, and it preserves them exactly.
        DB::table('timesheet_entries')
            ->where('timesheet_id', $sheet->id)
            ->where('work_date', '>=', $tailStart->toDateString())
            ->update(['timesheet_id' => $tailId]);

        $headSubmitted = $this->clampToHead($submitted, $headEnd);
        $headApproved = $this->clampToHead($approved, $headEnd);

        DB::table('timesheets')->where('id', $sheet->id)->update([
            'week_end_date' => $headEnd->toDateString(),
            'month' => (int) $headStart->format('n'),
            'year' => (int) $headStart->format('Y'),
            'status' => $this->statusFor($sheet->status, $headSubmitted, $headApproved),
            'submitted_through' => $headSubmitted?->toDateString(),
            'approved_through' => $headApproved?->toDateString(),
            'updated_at' => now(),
        ]);

        $this->recomputeTotals($sheet->id);
        $this->recomputeTotals($tailId);
    }

    /** A prefix ending inside the head shortens; one running past it stops at the head end. */
    private function clampToHead(?Carbon $mark, Carbon $headEnd): ?Carbon
    {
        return $mark === null ? null : $mark->copy()->min($headEnd);
    }

    /** A prefix that never reaches the tail leaves it with no watermark at all. */
    private function clampToTail(?Carbon $mark, Carbon $tailStart, Carbon $tailEnd): ?Carbon
    {
        if ($mark === null || $mark->lt($tailStart)) {
            return null;
        }

        return $mark->copy()->min($tailEnd);
    }

    /**
     * `submitted` means a pending range exists; `approved` means the whole
     * watermarked prefix has been approved. A segment with no watermarks was
     * never acted on, so it falls back to the parent's editable status.
     */
    private function statusFor(string $parentStatus, ?Carbon $submitted, ?Carbon $approved): string
    {
        if ($submitted === null && $approved === null) {
            return $parentStatus === 'rejected' ? 'rejected' : 'draft';
        }

        if ($approved !== null && ($submitted === null || $approved->gte($submitted))) {
            return 'approved';
        }

        return 'submitted';
    }

    private function recomputeTotals(string $timesheetId): void
    {
        $totals = DB::table('timesheet_entries')
            ->where('timesheet_id', $timesheetId)
            ->selectRaw('COALESCE(SUM(hours), 0) AS hours, COALESCE(SUM(overtime_hours), 0) AS overtime')
            ->first();

        DB::table('timesheets')->where('id', $timesheetId)->update([
            'total_hours' => $totals->hours ?? 0,
            'total_overtime' => $totals->overtime ?? 0,
        ]);
    }

    /**
     * Recombine sibling segments back into whole weeks.
     *
     * Faithful rather than lossy: a pair is merged only when the two rows are
     * genuinely the two halves of ONE Sunday–Saturday week (the head ends on a
     * month end, the tail starts the next day, and the union is exactly that
     * week). The surviving row takes the widest watermark of the two, which is
     * the only reading that cannot un-approve hours payroll has already seen.
     */
    public function down(): void
    {
        $heads = DB::table('timesheets')
            ->whereRaw('week_end_date = LAST_DAY(week_end_date)')
            ->orderBy('week_start_date')
            ->get();

        foreach ($heads as $head) {
            $headStart = Carbon::parse($head->week_start_date)->startOfDay();
            $headEnd = Carbon::parse($head->week_end_date)->startOfDay();
            $weekEnd = $headStart->copy()->endOfWeek(Carbon::SATURDAY)->startOfDay();

            // Not a split week — it just happens to end on a month end.
            if ($weekEnd->lte($headEnd)) {
                continue;
            }

            $tailStart = $headEnd->copy()->addDay();

            $tail = DB::table('timesheets')
                ->where('employee_id', $head->employee_id)
                ->where('week_start_date', $tailStart->toDateString())
                ->where('week_end_date', $weekEnd->toDateString())
                ->first();

            if (! $tail) {
                continue;
            }

            DB::transaction(function () use ($head, $tail, $weekEnd) {
                DB::table('timesheet_entries')
                    ->where('timesheet_id', $tail->id)
                    ->update(['timesheet_id' => $head->id]);

                $submitted = $this->widest($head->submitted_through, $tail->submitted_through);
                $approved = $this->widest($head->approved_through, $tail->approved_through);

                DB::table('timesheets')->where('id', $head->id)->update([
                    'week_end_date' => $weekEnd->toDateString(),
                    // Derive from the MERGED watermarks with the same rule the
                    // split used, so the round trip lands back where it began.
                    // Picking the "least settled" of the two labels instead
                    // would call an approved-through-31-Aug week a draft.
                    'status' => $this->statusFor(
                        $head->status === 'rejected' || $tail->status === 'rejected' ? 'rejected' : 'draft',
                        $submitted ? Carbon::parse($submitted) : null,
                        $approved ? Carbon::parse($approved) : null,
                    ),
                    'submitted_through' => $submitted,
                    'approved_through' => $approved,
                    'updated_at' => now(),
                ]);

                DB::table('timesheets')->where('id', $tail->id)->delete();

                $this->recomputeTotals($head->id);
            });
        }
    }

    /**
     * The further of the two watermarks.
     *
     * A watermark is a prefix, and the merged row's prefix is whatever the
     * later segment reached — anything shorter would reopen days that have
     * already been approved and paid.
     */
    private function widest(?string $a, ?string $b): ?string
    {
        return collect([$a, $b])->filter()->max();
    }
};
