<?php

namespace App\Domain\Journey\Services;

use App\Models\Activity;
use App\Models\JourneyPhase;
use App\Models\StepSubmission;

/**
 * Single source of truth for whether one step is locked for one student.
 *
 * Mirrors the sequential rule the journey map already applies in
 * {@see \App\Http\Controllers\Api\Student\JourneyController::index()}: within a
 * phase, steps unlock one after another — a step is unlocked only once the step
 * immediately before it (in phase order: stations by order → their steps by
 * order → the phase's station-less activities by order) has been approved. The
 * first step of every non-external phase is always unlocked.
 *
 * Extracting it here lets the single-step endpoint enforce the same lock the map
 * shows, so a student cannot deep-link past a lock. JourneyController::index()
 * keeps its own inline pass for now; both are converged in a later phase.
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

        $pos = array_search($step->id, $orderedIds, true);

        // First step of the phase (or a step not in the active sequence) is open.
        if ($pos === false || $pos === 0) {
            return false;
        }

        $previousId = $orderedIds[$pos - 1];

        return ! StepSubmission::query()
            ->where('student_id', $studentId)
            ->where('step_id', $previousId)
            ->where('status', 'approved')
            ->exists();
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
