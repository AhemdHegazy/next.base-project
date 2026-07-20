<?php

namespace App\Domain\Journey\Services;

use App\Models\Activity;
use App\Models\JourneyPhase;
use App\Models\StepSubmission;
use Illuminate\Support\Collection;

/**
 * Single source of truth for whether a step is locked for a student.
 *
 * THE RULE (authoritative — every caller must go through this class):
 *
 *   Progression resets at each phase. Within a phase, steps unlock strictly one
 *   after another in phase order — stations by `order` → their active steps by
 *   `order` → the phase's station-less activities by `order`. A step is unlocked
 *   exactly when its IMMEDIATE PREDECESSOR in that sequence is `approved`. The
 *   first step of every non-external phase is always unlocked, and external
 *   phases are never gated at all.
 *
 * Two consequences worth stating, because the superseded inline implementation
 * in JourneyController::index() got them different:
 *
 *   1. Only the immediate predecessor matters. If a step is approved out of
 *      order — which several paths can do, since AttendanceController::store(),
 *      CommunityController::bulkApprove() and SyncAssessmentStepSubmission all
 *      approve without consulting a lock — the step after it unlocks. The old
 *      inline pass instead latched a "station locked" flag at station entry and
 *      applied it to every step in that station, so it kept later steps locked
 *      even once their own predecessor had been approved.
 *   2. Station boundaries carry no extra gate. A station is locked precisely
 *      when its first step is locked; it is not an independent prerequisite.
 *
 * Callers holding a student's submissions already should use lockMapForPhase()
 * rather than calling isLocked() per step — same rule, no N+1.
 */
class StepLockResolver
{
    public function isLocked(Activity $step, int $studentId): bool
    {
        // Resolve the owning phase (station steps carry phase_id; fall back via the station).
        $phase = $step->phase ?? $step->journeyStation?->phase;

        // External phases are never shown to the student; phase-less rows are not gated.
        if (! $phase instanceof JourneyPhase || $phase->is_external) {
            return false;
        }

        $orderedIds = $this->phaseStepSequence($phase);

        // A step outside the active sequence (e.g. is_active = false) is not gated.
        if (! in_array((int) $step->id, $orderedIds, true)) {
            return false;
        }

        $submissions = StepSubmission::query()
            ->where('student_id', $studentId)
            ->whereIn('step_id', $orderedIds)
            ->get()
            ->keyBy('step_id');

        return $this->lockMapForSequence($orderedIds, $submissions)[(int) $step->id] ?? false;
    }

    /**
     * Batch form of isLocked() for one phase, for callers that already hold the
     * student's submissions. Delegates to the same pass, so the rule cannot drift.
     *
     * @param  Collection<int, StepSubmission>  $submissions  keyed by step_id
     * @return array<int, bool>  step id => locked
     */
    public function lockMapForPhase(JourneyPhase $phase, Collection $submissions): array
    {
        $orderedIds = $this->phaseStepSequence($phase);

        if ($phase->is_external) {
            return array_fill_keys($orderedIds, false);
        }

        return $this->lockMapForSequence($orderedIds, $submissions);
    }

    /**
     * The one place the rule is expressed: walk the phase sequence forward,
     * locking each step unless the step before it was approved.
     *
     * @param  array<int, int>  $orderedIds
     * @param  Collection<int, StepSubmission>  $submissions  keyed by step_id
     * @return array<int, bool>
     */
    private function lockMapForSequence(array $orderedIds, Collection $submissions): array
    {
        $map = [];
        $previousApproved = true; // the first step of a phase is always open

        foreach ($orderedIds as $id) {
            $map[$id] = ! $previousApproved;
            $previousApproved = $submissions->get($id)?->status === 'approved';
        }

        return $map;
    }

    /**
     * The phase's active steps in unlock order: each station (by order) with its
     * steps (by order), followed by the phase's station-less activities (by order).
     *
     * @return array<int, int> ordered activity ids
     */
    private function phaseStepSequence(JourneyPhase $phase): array
    {
        $phase->load([
            'stations' => fn ($q) => $q->orderBy('order')->with([
                'steps' => fn ($q) => $q->where('is_active', true)->orderBy('order'),
            ]),
            'activities' => fn ($q) => $q->where('is_active', true)->orderBy('order'),
        ]);

        $ids = [];

        foreach ($phase->stations as $station) {
            foreach ($station->steps as $step) {
                $ids[] = (int) $step->id;
            }
        }

        foreach ($phase->activities as $activity) {
            $ids[] = (int) $activity->id;
        }

        return $ids;
    }
}
