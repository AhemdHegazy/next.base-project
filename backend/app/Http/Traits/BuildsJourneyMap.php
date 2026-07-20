<?php

namespace App\Http\Traits;

use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;

/**
 * The read-only structure payload for a whole journey — every phase (external
 * included), station and step, plus the phase-direct activities the editor tree
 * doesn't surface. The per-student fields are pinned to their no-progress values.
 *
 * Shared by the admin preview and the teacher/manager previews so the one
 * JourneyFlow component can drive them all and they can never structurally drift.
 */
trait BuildsJourneyMap
{
    protected function journeyMapPayload(Journey $journey): array
    {
        $journey->load(['phases' => fn ($q) => $q->orderBy('order')->with([
            'stations' => fn ($q) => $q->orderBy('order')->with([
                'steps' => fn ($q) => $q->orderBy('order'),
            ]),
            'activities' => fn ($q) => $q->orderBy('order'),
        ])]);

        // Typed closures: `$journey->phases` is a generic Collection<int, Model>, so
        // without the hints every ->title_ar below reads as an undefined property.
        $stepShape = fn (Activity $s) => [
            'id'                 => $s->id,
            'title_ar'           => $s->title_ar,
            'title_en'           => $s->title_en,
            'type'               => $s->type,
            'order'              => $s->order,
            'is_primary'         => $s->is_primary,
            'duration_hours'     => $s->duration_hours,
            'duration_minutes'   => $s->duration_minutes,
            'grade_upper'        => $s->grade_upper,
            'grade_lower'        => $s->grade_lower,
            'criterion_upper_ar' => $s->criterion_upper_ar,
            'criterion_lower_ar' => $s->criterion_lower_ar,
            'is_locked'          => false,   // structure view: no lock
            'submission'         => null,    // structure view: no per-student progress
        ];

        return [
            'journey' => ['id' => $journey->id, 'title_ar' => $journey->title_ar, 'title_en' => $journey->title_en],
            'phases'  => $journey->phases->map(fn (JourneyPhase $p) => [
                'id'             => $p->id,
                'title_ar'       => $p->title_ar,
                'title_en'       => $p->title_en,
                'order'          => $p->order,
                'duration_hours' => $p->duration_hours,
                'is_external'    => $p->is_external,
                'is_locked'      => false,
                'stations'       => $p->stations->map(fn (JourneyStation $st) => [
                    'id'             => $st->id,
                    'title_ar'       => $st->title_ar,
                    'title_en'       => $st->title_en,
                    'order'          => $st->order,
                    'duration_hours' => $st->duration_hours,
                    'is_locked'      => false,
                    'steps'          => $st->steps->map($stepShape)->values(),
                ])->values(),
                'activities'     => $p->activities->map($stepShape)->values(),
            ])->values(),
        ];
    }
}
