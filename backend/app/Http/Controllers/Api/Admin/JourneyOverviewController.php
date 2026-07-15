<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Journey\Services\StudentJourneyProgress;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\Area;
use App\Models\Journey;
use App\Models\PassportRecord;
use App\Models\StepSubmission;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class JourneyOverviewController extends Controller
{
    use ApiResponse;

    public function overview(): JsonResponse
    {
        $journey = Journey::where('is_active', true)->first();

        if (!$journey) {
            return $this->successResponse(null);
        }

        $phase2Steps   = $this->phase2Steps($journey);
        $phase2StepIds = $phase2Steps->pluck('id');
        $stepsCount    = $phase2StepIds->count();
        $totalPossible = (int) $phase2Steps->sum('grade_upper');

        $students = User::where('role', 'student')
            ->where('is_active', true)
            ->with('school:id,department_id')
            ->get(['id', 'name', 'area_id', 'department_id', 'school_id']);

        $subsByStudent = StepSubmission::whereIn('student_id', $students->pluck('id'))
            ->whereIn('step_id', $phase2StepIds)
            ->get(['student_id', 'status', 'grade_awarded'])
            ->groupBy('student_id');

        // student_id => has_badge (key present ⇒ the student holds a passport)
        $passportByStudent = PassportRecord::pluck('has_badge', 'student_id');

        $countsFor = function ($studentIds) use ($subsByStudent, $passportByStudent, $stepsCount, $totalPossible) {
            $c = [
                'students' => 0, 'completed' => 0, 'passports' => 0, 'badges' => 0,
                'approved' => 0, 'pending' => 0, 'earned' => 0,
            ];

            foreach ($studentIds as $sid) {
                $c['students']++;

                $subs     = $subsByStudent->get($sid, collect());
                $approved = $subs->where('status', 'approved');

                $c['approved'] += $approved->count();
                $c['pending']  += $subs->where('status', 'submitted')->count();
                $c['earned']   += (int) $approved->sum('grade_awarded');

                if ($stepsCount > 0 && $approved->count() >= $stepsCount) {
                    $c['completed']++;
                }

                if ($passportByStudent->has($sid)) {
                    $c['passports']++;
                    if ($passportByStudent->get($sid)) {
                        $c['badges']++;
                    }
                }
            }

            $denominator      = $totalPossible * max($c['students'], 1);
            $c['percentage']  = $denominator > 0 ? round(($c['earned'] / $denominator) * 100, 1) : 0;

            return $c;
        };

        $row = fn (array $meta, array $c) => array_merge($meta, [
            'students_count'  => $c['students'],
            'completed_count' => $c['completed'],
            'passports_count' => $c['passports'],
            'badges_count'    => $c['badges'],
            'approved_count'  => $c['approved'],
            'pending_count'   => $c['pending'],
            'steps_count'     => $stepsCount,
            'percentage'      => $c['percentage'],
        ]);

        $byArea = $students->groupBy('area_id');
        $byDept = $students->groupBy(fn ($s) => $s->department_id ?: $s->school?->department_id);

        $areaRows = Area::all(['id', 'name_ar'])
            ->map(fn ($area) => $row(
                ['id' => $area->id, 'name_ar' => $area->name_ar],
                $countsFor(($byArea[$area->id] ?? collect())->pluck('id')),
            ))
            ->filter(fn ($r) => $r['students_count'] > 0)
            ->values();

        $managerRows = User::where('role', 'manager')
            ->orderBy('name')
            ->get(['id', 'name', 'department_id'])
            ->map(fn ($manager) => $row(
                ['id' => $manager->id, 'name' => $manager->name, 'department_id' => $manager->department_id],
                $countsFor($manager->department_id
                    ? ($byDept[$manager->department_id] ?? collect())->pluck('id')
                    : collect()),
            ))
            ->values();

        $teacherRows = User::where('role', 'teacher')
            ->where('is_active', true)
            ->with('students:id')
            ->withCount('students')
            ->orderByDesc('students_count')
            ->get()
            ->map(fn ($teacher) => $row(
                ['id' => $teacher->id, 'name' => $teacher->name],
                $countsFor($teacher->students->pluck('id')),
            ))
            ->values();

        $all = $countsFor($students->pluck('id'));

        return $this->successResponse([
            'journey' => ['id' => $journey->id, 'title_ar' => $journey->title_ar],
            'summary' => [
                'total_students'     => $all['students'],
                'completed_journeys' => $all['completed'],
                'passports_issued'   => $all['passports'],
                'badges_issued'      => $all['badges'],
                'total_approved'     => $all['approved'],
                'total_pending'      => $all['pending'],
                'overall_pct'        => $all['percentage'],
            ],
            'areas'    => $areaRows,
            'managers' => $managerRows,
            'teachers' => $teacherRows,
        ]);
    }

    /**
     * Students for every drill-down: the four summary counters (scope=all + a
     * filter) and the per-area / per-manager / per-teacher rows.
     */
    public function students(Request $request): JsonResponse
    {
        $journey = Journey::where('is_active', true)->first();

        $phase2Steps   = $journey ? $this->phase2Steps($journey) : collect();
        $phase2StepIds = $phase2Steps->pluck('id');
        $stepsCount    = $phase2StepIds->count();
        $totalPossible = (int) $phase2Steps->sum('grade_upper');

        $query = User::where('role', 'student')
            ->where('is_active', true)
            ->with(['school:id,name_ar', 'area:id,name_ar', 'teacherAssignment.teacher:id,name']);

        switch ($request->input('scope')) {
            case 'area':
                $query->where('area_id', (int) $request->input('scope_id'));
                break;

            case 'manager':
                $deptId = User::where('id', $request->input('scope_id'))->value('department_id');
                // A manager with no department owns no students — don't match the
                // students whose department is also null.
                if (!$deptId) {
                    $query->whereRaw('1 = 0');
                    break;
                }
                $query->where(fn ($q) => $q->where('department_id', $deptId)
                    ->orWhere(fn ($q2) => $q2->whereNull('department_id')
                        ->whereHas('school', fn ($q3) => $q3->where('department_id', $deptId))));
                break;

            case 'teacher':
                $query->whereHas('teacherAssignment', fn ($q) => $q->where('teacher_id', (int) $request->input('scope_id')));
                break;
        }

        // Counter drill-downs.
        if ($request->input('filter') === 'passport') {
            $query->whereIn('id', PassportRecord::pluck('student_id'));
        } elseif ($request->input('filter') === 'badge') {
            $query->whereIn('id', PassportRecord::where('has_badge', true)->pluck('student_id'));
        } elseif ($request->input('filter') === 'completed') {
            $completedIds = $stepsCount > 0
                ? StepSubmission::whereIn('step_id', $phase2StepIds)
                    ->where('status', 'approved')
                    ->selectRaw('student_id, count(*) as approved_total')
                    ->groupBy('student_id')
                    ->having('approved_total', '>=', $stepsCount)
                    ->pluck('student_id')
                : collect();
            $query->whereIn('id', $completedIds);
        }

        if ($request->filled('search')) {
            $search = $request->input('search');
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")
                ->orWhere('email', 'like', "%{$search}%"));
        }

        $perPage   = max(1, min($request->integer('per_page', 20), 100));
        $paginator = $query->orderBy('name')->paginate($perPage);

        $ids = collect($paginator->items())->pluck('id');

        $subsByStudent = StepSubmission::whereIn('student_id', $ids)
            ->whereIn('step_id', $phase2StepIds)
            ->get(['student_id', 'status', 'grade_awarded'])
            ->groupBy('student_id');

        $passportByStudent = PassportRecord::whereIn('student_id', $ids)
            ->get(['student_id', 'has_badge'])
            ->keyBy('student_id');

        $rows = collect($paginator->items())->map(function ($student) use ($subsByStudent, $passportByStudent, $stepsCount, $totalPossible) {
            $subs     = $subsByStudent->get($student->id, collect());
            $approved = $subs->where('status', 'approved');
            $earned   = (int) $approved->sum('grade_awarded');
            $passport = $passportByStudent->get($student->id);

            return [
                'id'             => $student->id,
                'name'           => $student->name,
                'school'         => $student->school?->name_ar,
                'area'           => $student->area?->name_ar,
                'teacher_name'   => $student->teacherAssignment?->teacher?->name,
                'approved_count' => $approved->count(),
                'pending_count'  => $subs->where('status', 'submitted')->count(),
                'steps_count'    => $stepsCount,
                'earned'         => $earned,
                'total_possible' => $totalPossible,
                'percentage'     => $totalPossible > 0 ? round(($earned / $totalPossible) * 100, 1) : 0,
                'completed'      => $stepsCount > 0 && $approved->count() >= $stepsCount,
                'has_passport'   => (bool) $passport,
                'has_badge'      => (bool) ($passport->has_badge ?? false),
            ];
        });

        // Mirrors ApiResponse::paginatedResponse — spelled out because the rows are
        // computed arrays rather than a Resource over the paginator's models.
        return response()->json([
            'success' => true,
            'data'    => [
                'data' => $rows,
                'meta' => [
                    'current_page' => $paginator->currentPage(),
                    'per_page'     => $paginator->perPage(),
                    'total'        => $paginator->total(),
                    'last_page'    => $paginator->lastPage(),
                ],
            ],
        ]);
    }

    /** One student's full journey progress, plus their passport/badge status. */
    public function studentDetail(User $student): JsonResponse
    {
        abort_unless($student->role === 'student', 404);

        $progress = app(StudentJourneyProgress::class)->build($student);
        $passport = PassportRecord::where('student_id', $student->id)->first();

        return $this->successResponse(array_merge($progress, [
            'passport' => [
                'has_passport' => (bool) $passport,
                'has_badge'    => (bool) $passport?->has_badge,
                'total_score'  => $passport?->total_score,
                'pdf_url'      => $passport?->pdf_path ? Storage::disk('public')->url($passport->pdf_path) : null,
                'badge_url'    => $passport?->badge_path ? Storage::disk('public')->url($passport->badge_path) : null,
            ],
        ]));
    }

    /**
     * The graded phase-2 steps — the same definition CheckPassportEligibility
     * uses, so the counters here agree with the issued passports.
     *
     * @return \Illuminate\Database\Eloquent\Collection<int, Activity>
     */
    private function phase2Steps(Journey $journey)
    {
        return Activity::where('journey_id', $journey->id)
            ->whereNotNull('station_id')
            ->where('is_active', true)
            ->whereNotNull('grade_upper')
            ->where('grade_upper', '>', 0)
            ->get(['id', 'grade_upper']);
    }
}
