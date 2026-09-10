<?php

namespace App\Http\Resources;

use App\Enums\TimesheetStatus;
use App\Models\Timesheet;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Timesheet
 */
class TimesheetResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'employee_id' => $this->employee_id,
            'employee' => $this->whenLoaded('employee', fn () => $this->employee ? [
                'id' => $this->employee->id,
                'employee_code' => $this->employee->employee_code,
                'display_name' => $this->employee->display_name,
                'department' => $this->employee->department,
            ] : null),
            'week_start_date' => $this->week_start_date?->toDateString(),
            'week_end_date' => $this->week_end_date?->toDateString(),
            'month' => (int) $this->month,
            'year' => (int) $this->year,
            'status' => $this->status?->value,
            // Partial-submit watermarks. `status` describes the current
            // submission; these describe the week, and are what decides
            // whether a given day can still be edited.
            'submitted_through' => $this->submitted_through?->toDateString(),
            'approved_through' => $this->approved_through?->toDateString(),
            // The field the grid actually uses: a day is locked iff
            // `date < open_from`. Emitted as YYYY-MM-DD so the client can
            // compare it as a plain string — lexicographic order matches
            // chronological order, so no date parsing or timezone handling
            // is needed for the lock test.
            'open_from' => $this->openFrom()->toDateString(),
            'has_open_days' => $this->hasOpenDays(),
            'is_partially_approved' => $this->isPartiallyApproved(),
            'is_fully_approved' => $this->isFullyApproved(),
            'pending_hours' => $this->pendingHours(),
            // List rows: weekly working-days cap (TimesheetService::
            // attachWeeklyListHours). Show / salary: monthly commitment
            // (attachClassifiedHours). Either way `total_hours` +
            // `total_overtime` is the week's logged total.
            'total_hours' => $this->classifiedRegularHours(),
            'total_overtime' => $this->classifiedOvertimeHours(),
            'filtered_hours' => $this->filteredHoursFor($request),
            'filtered_overtime' => $this->filteredOvertimeFor($request),
            // Grid display OT: hours past this many hours on a given day.
            'hours_per_day' => $this->displayHoursPerDay(),
            // Per-month commitment context for salary preview / payroll.
            'month_commitments' => $this->resource->getAttribute('classified_months') ?? [],
            'holidays' => $this->resource->getAttribute('classified_holidays') ?? [],
            'leaves' => $this->resource->getAttribute('classified_leaves') ?? [],
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'approved_by' => $this->approved_by,
            'approver' => $this->whenLoaded('approver', fn () => $this->approver ? [
                'id' => $this->approver->id,
                'name' => $this->approver->name,
            ] : null),
            'approved_at' => $this->approved_at?->toIso8601String(),
            'rejection_reason' => $this->rejection_reason,
            'entries' => TimesheetEntryResource::collection($this->whenLoaded('entries')),
            // Live hours-budget warnings produced by a bulk-save when the
            // engineer's hours pushed a project over its estimate. Empty
            // on every other response (the transient attribute is only set
            // by TimesheetService::bulkSaveEntries).
            'warnings' => $this->resource->getAttribute('budget_warnings') ?? [],
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /** Month-classified regular hours, falling back to the logged total. */
    private function classifiedRegularHours(): float
    {
        $attributes = $this->resource->getAttributes();

        if (array_key_exists('classified_regular_hours', $attributes)) {
            return round((float) $attributes['classified_regular_hours'], 2);
        }

        return round((float) $this->total_hours + (float) $this->total_overtime, 2);
    }

    private function classifiedOvertimeHours(): float
    {
        $attributes = $this->resource->getAttributes();

        if (array_key_exists('classified_overtime_hours', $attributes)) {
            return round((float) $attributes['classified_overtime_hours'], 2);
        }

        return 0.0;
    }

    private function displayHoursPerDay(): float
    {
        $attributes = $this->resource->getAttributes();

        if (array_key_exists('display_hours_per_day', $attributes)) {
            return round((float) $attributes['display_hours_per_day'], 2);
        }

        return 8.0;
    }

    /**
     * Hours in the range awaiting a decision — `[open_from, submitted_through]`.
     *
     * The reviewer's approve dialog needs this instead of `total_hours`: on a
     * partial submission the week total includes days that are already
     * approved and days not yet submitted, so quoting it would tell the
     * manager they are approving several hours more than they are.
     *
     * Null when nothing is pending, or when entries aren't loaded (list rows
     * where the UI falls back to showing the date range). Note that for a
     * manager the loaded entries are already scoped to their projects, so
     * this follows the same scoping as `filtered_hours`.
     */
    private function pendingHours(): ?float
    {
        if ($this->status !== TimesheetStatus::Submitted || ! $this->relationLoaded('entries')) {
            return null;
        }

        $from = $this->openFrom();
        $to = $this->submitted_through ?? $this->week_end_date;

        return round((float) $this->entries
            ->filter(fn ($entry) => $entry->work_date !== null
                && $entry->work_date->betweenIncluded($from, $to))
            ->sum(fn ($entry) => (float) $entry->hours + (float) $entry->overtime_hours), 2);
    }

    /**
     * Hours on the filtered project set. Present when the list query
     * scoped hours to a single `project_id` or a manager's led projects.
     * Null otherwise so the UI keeps week totals.
     */
    private function filteredHoursFor(Request $request): ?float
    {
        $attributes = $this->resource->getAttributes();

        if (array_key_exists('classified_filtered_regular_hours', $attributes)) {
            return round((float) $attributes['classified_filtered_regular_hours'], 2);
        }

        $projectId = $this->projectFilterId($request);
        if ($projectId === null) {
            return null;
        }

        if ($this->relationLoaded('entries')) {
            return round((float) $this->entries
                ->where('project_id', $projectId)
                ->sum(fn ($entry) => (float) ($entry->getAttribute('classified_regular_hours')
                    ?? (float) $entry->hours + (float) $entry->overtime_hours)), 2);
        }

        return null;
    }

    private function filteredOvertimeFor(Request $request): ?float
    {
        $attributes = $this->resource->getAttributes();

        if (array_key_exists('classified_filtered_overtime_hours', $attributes)) {
            return round((float) $attributes['classified_filtered_overtime_hours'], 2);
        }

        $projectId = $this->projectFilterId($request);
        if ($projectId === null) {
            return null;
        }

        if ($this->relationLoaded('entries')) {
            return round((float) $this->entries
                ->where('project_id', $projectId)
                ->sum(fn ($entry) => (float) ($entry->getAttribute('classified_overtime_hours') ?? 0.0)), 2);
        }

        return null;
    }

    private function projectFilterId(Request $request): ?string
    {
        $projectId = $request->input('project_id');

        return is_string($projectId) && $projectId !== '' ? $projectId : null;
    }
}
