<?php

namespace App\Http\Controllers\Api\Manager;

use App\Domain\Reports\JourneyReportStats;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\PassportRecord;
use App\Models\School;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class ReportController extends Controller
{
    use ApiResponse;

    /**
     * Journey analytics for the manager's department: the same passport/badge and
     * distribution charts as the teacher report, plus a per-teacher comparison.
     * Filters: `teacher_id` (narrows summary/distributions to that teacher's
     * students) and `category_id` (narrows to that domain's passport holders).
     */
    public function analytics(Request $request): JsonResponse
    {
        $manager = request()->user();
        $deptId  = $manager?->department_id;

        if (! $deptId) {
            return $this->successResponse($this->emptyAnalytics());
        }

        // Department students (direct department_id, or via their school).
        $deptStudentIds = User::where('role', 'student')->where('is_active', true)
            ->where(fn ($q) => $q->where('department_id', $deptId)
                ->orWhere(fn ($q2) => $q2->whereNull('department_id')
                    ->whereHas('school', fn ($q3) => $q3->where('department_id', $deptId))))
            ->pluck('id');

        // Department teachers + their students (drive the comparison rows + filter).
        $teachers = User::where('role', 'teacher')->where('is_active', true)
            ->whereHas('school', fn ($q) => $q->where('department_id', $deptId))
            ->with('students:id')
            ->orderBy('name')
            ->get(['id', 'name']);

        // Scope for summary/distributions: optionally one teacher's students, then a domain.
        $scopeIds = $request->filled('teacher_id')
            ? ($teachers->firstWhere('id', (int) $request->teacher_id)?->students->pluck('id') ?? collect())
            : $deptStudentIds;
        $scopeIds = $this->applyCategoryFilter($scopeIds, $request);

        // Load a superset of every id we count (scope + all teachers' students).
        $allIds = $deptStudentIds
            ->merge($teachers->flatMap(fn ($t) => $t->students->pluck('id')))
            ->merge($scopeIds)
            ->unique()->values();
        $stats = app(JourneyReportStats::class)->load($allIds);

        return $this->successResponse([
            'summary'       => $stats->summary($scopeIds),
            'by_category'   => $stats->byCategory($scopeIds),
            'distributions' => $stats->distributions($scopeIds),
            'comparison'    => $teachers
                ->map(fn ($t) => $stats->comparisonRow($t->id, $t->name, $t->students->pluck('id')))
                ->values(),
            'students'      => $stats->perStudent(User::whereIn('id', $scopeIds)->get(['id', 'name'])),
            'filters'       => [
                'teachers'   => $teachers->map(fn ($t) => ['id' => $t->id, 'name' => $t->name])->values(),
                'categories' => $this->categoryOptions($deptStudentIds),
            ],
        ]);
    }

    private function applyCategoryFilter(Collection $studentIds, Request $request): Collection
    {
        if (! $request->filled('category_id')) {
            return $studentIds;
        }

        return PassportRecord::whereIn('student_id', $studentIds)
            ->where('category_id', (int) $request->category_id)
            ->pluck('student_id');
    }

    private function categoryOptions(Collection $studentIds): array
    {
        return collect(app(JourneyReportStats::class)->byCategory($studentIds)['categories'])
            ->map(fn ($c) => ['id' => $c['category_id'], 'name_ar' => $c['name_ar'], 'color' => $c['color']])
            ->all();
    }

    private function emptyAnalytics(): array
    {
        return [
            'summary'       => ['total_students' => 0, 'passports' => 0, 'badges' => 0, 'completed' => 0,
                                'no_passport' => 0, 'passport_pct' => 0, 'badge_pct' => 0, 'badge_of_passport_pct' => 0],
            'by_category'   => ['totals' => ['passports_total' => 0, 'badges_total' => 0], 'categories' => []],
            'distributions' => ['progress' => [], 'points' => [], 'completed' => []],
            'comparison'    => [],
            'students'      => [],
            'filters'       => ['teachers' => [], 'categories' => []],
        ];
    }

    public function overview(): JsonResponse
    {
        /** @var \App\Models\User|null $manager */
        $manager = request()->user();
        $deptId  = $manager?->department_id;

        if (!$deptId) {
            return $this->successResponse(['departments' => 0, 'schools' => 0, 'teachers' => 0, 'students' => 0]);
        }

        $schoolIds = School::where('department_id', $deptId)->pluck('id');

        return $this->successResponse([
            'departments' => 1,
            'schools'     => $schoolIds->count(),
            'teachers'    => User::where('role', 'teacher')->whereIn('school_id', $schoolIds)->count(),
            'students'    => User::where('role', 'student')->whereIn('school_id', $schoolIds)->count(),
        ]);
    }

    public function export(): JsonResponse
    {
        abort(501, 'Export not yet implemented.');
    }
}
