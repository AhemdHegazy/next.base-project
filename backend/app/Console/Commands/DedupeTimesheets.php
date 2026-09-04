<?php

namespace App\Console\Commands;

use App\Enums\TimesheetStatus;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Services\TimesheetWeekSegment;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Find and optionally merge duplicate timesheets for the same employee + week.
 *
 * Groups by employee and segment start, so overlapping off-segment starts
 * (allowed by the unique index) are caught too. Grouping by the week's Sunday
 * instead would be wrong: a week straddling a month end is legitimately two
 * rows, and this command would merge them.
 */
class DedupeTimesheets extends Command
{
    protected $signature = 'timesheets:dedupe
                            {--dry-run : Report duplicate groups without changing data (default)}
                            {--force : Merge duplicates — keeper wins, losers deleted}';

    protected $description = 'Report or merge duplicate timesheets for the same employee and week';

    /** @var array<string, int> */
    private array $statusPriority = [
        TimesheetStatus::Approved->value => 4,
        TimesheetStatus::Submitted->value => 3,
        TimesheetStatus::Rejected->value => 2,
        TimesheetStatus::Draft->value => 1,
    ];

    public function handle(): int
    {
        $force = (bool) $this->option('force');
        $dryRun = ! $force;

        if ($dryRun) {
            $this->info('Dry run — no changes will be made. Pass --force to merge.');
        }

        $groups = $this->duplicateGroups();

        if ($groups->isEmpty()) {
            $this->info('No duplicate timesheet groups found.');

            return self::SUCCESS;
        }

        $this->warn(sprintf('Found %d duplicate group(s).', $groups->count()));

        $merged = 0;

        foreach ($groups as $group) {
            $this->printGroup($group);

            if ($force) {
                DB::transaction(function () use ($group): void {
                    $this->mergeGroup($group);
                });
                $merged++;
                $this->line('  → merged.');
            }
        }

        if ($force) {
            $this->info("Merged {$merged} group(s).");
        } else {
            $this->line('');
            $this->comment('Re-run with --force to merge these groups.');
        }

        return self::SUCCESS;
    }

    /**
     * @return Collection<int, Collection<int, Timesheet>>
     */
    private function duplicateGroups(): Collection
    {
        $timesheets = Timesheet::query()
            ->with(['employee', 'entries'])
            ->orderBy('employee_id')
            ->orderBy('week_start_date')
            ->get();

        return $timesheets
            ->groupBy(fn (Timesheet $ts): string => $ts->employee_id.'|'.$this->normaliseToSegmentStart($ts->week_start_date))
            ->filter(fn (Collection $group): bool => $group->count() > 1)
            ->values();
    }

    /**
     * @param  Collection<int, Timesheet>  $group
     */
    private function printGroup(Collection $group): void
    {
        /** @var Timesheet $first */
        $first = $group->first();
        $employeeName = $first->employee?->full_name_en ?? $first->employee_id;
        $segmentStart = $this->normaliseToSegmentStart($first->week_start_date);

        $this->line('');
        $this->line("Employee: {$employeeName} — segment starting: {$segmentStart}");

        foreach ($group as $timesheet) {
            $entryCount = $timesheet->entries->count();
            $total = round((float) $timesheet->total_hours + (float) $timesheet->total_overtime, 2);
            $this->line(sprintf(
                '  id=%s  week_start=%s  status=%s  entries=%d  hours=%.2f',
                $timesheet->id,
                $timesheet->week_start_date->toDateString(),
                $timesheet->status->value,
                $entryCount,
                $total,
            ));
        }

        if ($this->option('force')) {
            $keeper = $this->pickKeeper($group);
            $this->comment("  keeper: {$keeper->id} ({$keeper->status->value})");
        }
    }

    /**
     * @param  Collection<int, Timesheet>  $group
     */
    private function mergeGroup(Collection $group): void
    {
        $keeper = $this->pickKeeper($group);
        $losers = $group->filter(fn (Timesheet $ts): bool => $ts->id !== $keeper->id);

        foreach ($losers as $loser) {
            foreach ($loser->entries as $entry) {
                $this->mergeEntryOntoKeeper($keeper, $entry);
            }

            $loser->entries()->delete();
            $loser->delete();
        }

        // Carry the widest watermarks across the group. A loser's entries
        // now live on the keeper, and "approved" is decided per entry by
        // `work_date <= approved_through` — so keeping only the keeper's
        // watermark would silently drop a loser's approved days out of
        // payroll instead of merging them in.
        $this->widenWatermarks($keeper, $group);

        $this->recomputeTotals($keeper);
    }

    /**
     * @param  Collection<int, Timesheet>  $group
     */
    private function widenWatermarks(Timesheet $keeper, Collection $group): void
    {
        $widest = function (string $column) use ($group): ?string {
            $dates = $group
                ->map(fn (Timesheet $ts) => $ts->{$column}?->toDateString())
                ->filter()
                ->values();

            return $dates->isEmpty() ? null : $dates->max();
        };

        $submittedThrough = $widest('submitted_through');
        $approvedThrough = $widest('approved_through');

        if ($submittedThrough === null && $approvedThrough === null) {
            return;
        }

        $keeper->update([
            'submitted_through' => $submittedThrough,
            'approved_through' => $approvedThrough,
        ]);
    }

    private function mergeEntryOntoKeeper(Timesheet $keeper, TimesheetEntry $entry): void
    {
        $match = TimesheetEntry::query()
            ->where('timesheet_id', $keeper->id)
            ->where('work_date', $entry->work_date->toDateString())
            ->where('project_id', $entry->project_id)
            ->when(
                $entry->non_billable_category,
                fn ($q) => $q->where('non_billable_category', $entry->non_billable_category->value),
                fn ($q) => $q->whereNull('non_billable_category'),
            )
            ->first();

        if ($match) {
            $match->update([
                'hours' => round((float) $match->hours + (float) $entry->hours, 2),
                'overtime_hours' => round((float) $match->overtime_hours + (float) $entry->overtime_hours, 2),
            ]);
            $entry->taskAllocations()->delete();
            $entry->delete();

            return;
        }

        $entry->update(['timesheet_id' => $keeper->id]);
    }

    private function recomputeTotals(Timesheet $timesheet): void
    {
        $totals = TimesheetEntry::query()
            ->where('timesheet_id', $timesheet->id)
            ->selectRaw('COALESCE(SUM(hours), 0) as regular, COALESCE(SUM(overtime_hours), 0) as overtime')
            ->first();

        $timesheet->update([
            'total_hours' => round((float) ($totals->regular ?? 0), 2),
            'total_overtime' => round((float) ($totals->overtime ?? 0), 2),
        ]);
    }

    /**
     * @param  Collection<int, Timesheet>  $group
     */
    private function pickKeeper(Collection $group): Timesheet
    {
        return $group
            ->sortByDesc(fn (Timesheet $ts): array => [
                $this->statusPriority[$ts->status->value] ?? 0,
                $ts->entries->count(),
                $ts->created_at?->timestamp ?? 0,
            ])
            ->first();
    }

    /**
     * The start of the segment that owns `$date`.
     *
     * A timesheet row is a week clipped to a calendar month, so the straddling
     * week of 30 Aug 2026 is legitimately TWO rows (30–31 Aug and 1–5 Sep).
     * Normalising to the week's Sunday would collapse them into one group and
     * this command would merge two real segments into one. Grouping by segment
     * start still catches the case this command exists for — a legacy row saved
     * with a Monday `week_start_date` resolves to the same segment as the
     * Sunday row beside it.
     */
    private function normaliseToSegmentStart(Carbon|string $date): string
    {
        return TimesheetWeekSegment::containing(Carbon::parse($date))->startDate();
    }
}
