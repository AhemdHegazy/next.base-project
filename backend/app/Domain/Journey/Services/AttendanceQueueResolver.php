<?php

namespace App\Domain\Journey\Services;

use App\Models\Activity;
use App\Models\Journey;
use App\Models\StepSubmission;
use Illuminate\Support\Collection;

/**
 * The attendance steps a student is stuck on.
 *
 * Journey steps unlock one after another (see {@see StepLockResolver}): within a
 * non-external phase, stations by order → their active steps by order → the
 * phase's station-less activities by order, and the first step of every phase is
 * always open. A student's "frontier" is the first step in that sequence not yet
 * approved. Attendance steps carry no student submission — only the facilitator
 * clears them — so when the frontier is an attendance step the student can do
 * nothing but wait. Those are the steps this resolver surfaces, both for the
 * teacher review queue and the "student is waiting" notification.
 */
class AttendanceQueueResolver
{
    /**
     * Attendance steps at the frontier of the given students, grouped by step.
     *
     * @param  Collection<int, int>  $studentIds
     * @return Collection<int, array{step: Activity, student_ids: array<int, int>}>
     *         keyed by step id, in journey sequence order.
     */
    public function pending(Journey $journey, Collection $studentIds): Collection
    {
        $studentIds = $studentIds->map(fn ($id) => (int) $id)->values();

        if ($studentIds->isEmpty()) {
            return collect();
        }

        $sequence = $this->sequenceByPhase($journey);
        $statuses = $this->statusMap($sequence, $studentIds);

        // step id => ['step' => Activity, 'student_ids' => [...]]
        $groups = [];

        foreach ($studentIds as $studentId) {
            foreach ($this->frontierAttendancesFor($sequence, $statuses[$studentId] ?? []) as $step) {
                $groups[$step->id] ??= ['step' => $step, 'student_ids' => []];
                $groups[$step->id]['student_ids'][] = $studentId;
            }
        }

        // Order the groups by their position in the journey sequence so the queue
        // reads top-to-bottom in journey order rather than by first-seen student.
        $ordered = [];
        foreach ($sequence as $steps) {
            foreach ($steps as $step) {
                if (isset($groups[$step->id])) {
                    $ordered[$step->id] = $groups[$step->id];
                }
            }
        }

        return collect($ordered);
    }

    /** The attendance step at this student's frontier, or null if none. */
    public function frontierAttendance(Journey $journey, int $studentId): ?Activity
    {
        $sequence = $this->sequenceByPhase($journey);
        $statuses = $this->statusMap($sequence, collect([$studentId]));

        return $this->frontierAttendancesFor($sequence, $statuses[$studentId] ?? [])[0] ?? null;
    }

    /**
     * The active steps of each non-external phase, in unlock order.
     *
     * @return array<int, array<int, Activity>>  one inner list per phase
     */
    private function sequenceByPhase(Journey $journey): array
    {
        $phases = $journey->phases()
            ->where('is_external', false)
            ->orderBy('order')
            ->with([
                'stations' => fn ($q) => $q->orderBy('order')->with([
                    'steps' => fn ($q) => $q->where('is_active', true)->orderBy('order'),
                ]),
                'activities' => fn ($q) => $q->where('is_active', true)->orderBy('order'),
            ])
            ->get();

        $sequence = [];

        foreach ($phases as $phase) {
            $steps = [];
            foreach ($phase->stations as $station) {
                foreach ($station->steps as $step) {
                    $steps[] = $step;
                }
            }
            foreach ($phase->activities as $activity) {
                $steps[] = $activity;
            }
            if ($steps) {
                $sequence[] = $steps;
            }
        }

        return $sequence;
    }

    /**
     * student_id => (step_id => status) for every step in the sequence.
     *
     * @param  array<int, array<int, Activity>>  $sequence
     * @param  Collection<int, int>  $studentIds
     * @return array<int, array<int, string>>
     */
    private function statusMap(array $sequence, Collection $studentIds): array
    {
        $stepIds = [];
        foreach ($sequence as $steps) {
            foreach ($steps as $step) {
                $stepIds[] = $step->id;
            }
        }

        if (! $stepIds) {
            return [];
        }

        $map = [];
        StepSubmission::whereIn('student_id', $studentIds)
            ->whereIn('step_id', $stepIds)
            ->get(['student_id', 'step_id', 'status'])
            ->each(function ($sub) use (&$map) {
                $map[(int) $sub->student_id][(int) $sub->step_id] = $sub->status;
            });

        return $map;
    }

    /**
     * Walk each phase from its first step; the first step not yet approved is the
     * student's frontier for that phase. Collect those frontiers that are
     * attendance steps (one internal phase today, but the per-phase reset keeps
     * the same unlock rule StepLockResolver documents).
     *
     * @param  array<int, array<int, Activity>>  $sequence
     * @param  array<int, string>  $status  step_id => status for one student
     * @return array<int, Activity>
     */
    private function frontierAttendancesFor(array $sequence, array $status): array
    {
        $out = [];

        foreach ($sequence as $steps) {
            foreach ($steps as $step) {
                if (($status[$step->id] ?? 'not_started') === 'approved') {
                    continue; // approved → move to the next step in the phase
                }

                // First non-approved step in this phase = the frontier.
                if (in_array($step->type, ['attendance', 'attendance_workshop'], true)) {
                    $out[] = $step;
                }

                break; // stop at the frontier; later steps are locked
            }
        }

        return $out;
    }
}
