<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JourneyController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $journeys = Journey::withCount('phases')->orderByDesc('id')->get();
        return $this->successResponse($journeys);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title_ar'            => 'required|string|max:200',
            'title_en'            => 'required|string|max:200',
            'description_ar'      => 'nullable|string',
            'description_en'      => 'nullable|string',
            'passport_threshold'  => 'nullable|integer|min:0',
            'badge_threshold'     => 'nullable|integer|min:0|gte:passport_threshold',
        ], [
            'badge_threshold.gte' => 'عتبة البادج لازم تكون أكبر من أو تساوي عتبة الجواز',
        ]);

        $journey = Journey::create(array_merge($data, ['is_active' => false]));
        return $this->successResponse($journey, null, 201);
    }

    public function show(Journey $journey): JsonResponse
    {
        $journey->load(['phases' => function ($q) {
            $q->orderBy('order')->with(['stations' => function ($q) {
                $q->orderBy('order')->with(['steps' => function ($q) {
                    $q->orderBy('order');
                }]);
            }]);
        }]);
        return $this->successResponse($journey);
    }

    /**
     * The whole journey structure, normalized for the roadmap preview.
     *
     * `show()` omits the phase-direct activities (station_id null), which the roadmap
     * must render as steps — hence a dedicated endpoint rather than widening `show()`.
     * The shape mirrors the student `GET /student/journey` payload so one component can
     * drive both audiences; external phases are kept, since the admin sees the full
     * structure, and the per-student fields are pinned to their no-progress values.
     */
    public function map(Journey $journey): JsonResponse
    {
        $journey->load(['phases' => fn ($q) => $q->orderBy('order')->with([
            'stations' => fn ($q) => $q->orderBy('order')->with([
                'steps' => fn ($q) => $q->orderBy('order'),
            ]),
            'activities' => fn ($q) => $q->orderBy('order'),
        ])]);

        // The closures are typed because `$journey->phases` is a generic
        // Collection<int, Model>: without the hints every ->title_ar below reads as
        // an undefined property on Model.
        $stepShape = fn (Activity $s) => [
            'id'                 => $s->id,
            'title_ar'           => $s->title_ar,
            'title_en'           => $s->title_en,
            'type'               => $s->type,
            'order'              => $s->order,
            'is_primary'         => $s->is_primary,
            'grade_upper'        => $s->grade_upper,
            'grade_lower'        => $s->grade_lower,
            'criterion_upper_ar' => $s->criterion_upper_ar,
            'criterion_lower_ar' => $s->criterion_lower_ar,
            'is_locked'          => false,   // structure view: no lock
            'submission'         => null,    // structure view: no per-student progress
        ];

        return $this->successResponse([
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
        ]);
    }

    public function update(Request $request, Journey $journey): JsonResponse
    {
        $data = $request->validate([
            'title_ar'            => 'sometimes|required|string|max:200',
            'title_en'            => 'sometimes|required|string|max:200',
            'description_ar'      => 'nullable|string',
            'description_en'      => 'nullable|string',
            'passport_threshold'  => 'nullable|integer|min:0',
            'badge_threshold'     => 'nullable|integer|min:0|gte:passport_threshold',
        ], [
            'badge_threshold.gte' => 'عتبة البادج لازم تكون أكبر من أو تساوي عتبة الجواز',
        ]);

        $journey->update($data);
        return $this->successResponse($journey);
    }

    public function destroy(Journey $journey): JsonResponse
    {
        $journey->delete();
        return $this->successResponse(null);
    }

    public function activate(Journey $journey): JsonResponse
    {
        // Only one journey active at a time
        Journey::where('id', '!=', $journey->id)->update(['is_active' => false]);
        $journey->update(['is_active' => true]);
        return $this->successResponse($journey);
    }

    public function deactivate(Journey $journey): JsonResponse
    {
        $journey->update(['is_active' => false]);
        return $this->successResponse($journey);
    }
}
