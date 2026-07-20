<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Reports\JourneyReportStats;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Area;
use App\Models\Category;
use App\Models\Department;
use App\Models\PassportRecord;
use App\Models\School;
use App\Models\StudentGrade;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class ReportController extends Controller
{
    use ApiResponse;

    /**
     * Global journey analytics: passport/badge ratios + distributions for the
     * (optionally filtered) student scope, area/manager/teacher comparison rows,
     * and a per-teacher × domain passport/badge cross-tab. Filters: `area_id`,
     * `manager_id`, `teacher_id`, `category_id`.
     */
    public function analytics(Request $request): JsonResponse
    {
        $students = User::where('role', 'student')->where('is_active', true)
            ->with('school:id,department_id')
            ->get(['id', 'name', 'area_id', 'department_id', 'school_id']);

        $stats = app(JourneyReportStats::class)->load($students->pluck('id'));

        // ── Filtered scope for summary + distributions ──────────────────────────
        $scope = $students;
        if ($request->filled('area_id')) {
            $scope = $scope->where('area_id', (int) $request->area_id);
        }
        if ($request->filled('manager_id')) {
            $deptId = User::where('id', $request->manager_id)->value('department_id');
            $scope  = $scope->filter(fn ($s) => ($s->department_id ?: $s->school?->department_id) == $deptId);
        }
        if ($request->filled('teacher_id')) {
            $teacherStudentIds = User::find($request->teacher_id)?->students->pluck('id') ?? collect();
            $scope = $scope->whereIn('id', $teacherStudentIds);
        }
        $scopeIds = $this->applyCategoryFilter($scope->pluck('id'), $request);

        // ── Comparison groupings (mirror JourneyOverviewController) ──────────────
        $byArea = $students->groupBy('area_id');
        $byDept = $students->groupBy(fn ($s) => $s->department_id ?: $s->school?->department_id);

        $areaRows = Area::all(['id', 'name_ar'])
            ->map(fn ($a) => $stats->comparisonRow($a->id, $a->name_ar, ($byArea[$a->id] ?? collect())->pluck('id')))
            ->filter(fn ($r) => $r['students'] > 0)->values();

        $managerRows = User::where('role', 'manager')->orderBy('name')->get(['id', 'name', 'department_id'])
            ->map(fn ($m) => $stats->comparisonRow($m->id, $m->name,
                $m->department_id ? ($byDept[$m->department_id] ?? collect())->pluck('id') : collect()))
            ->values();

        $teacherRows = User::where('role', 'teacher')->where('is_active', true)
            ->with('students:id')->orderByDesc('id')->get(['id', 'name'])
            ->map(fn ($t) => $stats->comparisonRow($t->id, $t->name, $t->students->pluck('id')))
            ->values();

        return $this->successResponse([
            'summary'       => $stats->summary($scopeIds),
            'by_category'   => $stats->byCategory($scopeIds),
            'distributions' => $stats->distributions($scopeIds),
            'comparison'    => ['areas' => $areaRows, 'managers' => $managerRows, 'teachers' => $teacherRows],
            'students'      => $stats->perStudent($scope->whereIn('id', $scopeIds->all())->take(100)->values()),
            'category_cross_tab' => $this->categoryCrossTab(),
            'filters'       => [
                'areas'      => Area::orderBy('name_ar')->get(['id', 'name_ar']),
                'managers'   => User::where('role', 'manager')->orderBy('name')->get(['id', 'name']),
                'teachers'   => User::where('role', 'teacher')->where('is_active', true)->orderBy('name')->get(['id', 'name']),
                'categories' => Category::orderBy('order')->get(['id', 'name_ar', 'color']),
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

    /**
     * Per-teacher × domain passport/badge counts (one grouped query), grouped into
     * `{ unit_id, unit_name, categories: [{ category_id, name_ar, passports, badges }] }`.
     *
     * @return array<int, array<string, mixed>>
     */
    private function categoryCrossTab(): array
    {
        return DB::table('teacher_student as ts')
            ->join('passport_records as p', 'p.student_id', '=', 'ts.student_id')
            ->join('users as t', 't.id', '=', 'ts.teacher_id')
            ->join('categories as c', 'c.id', '=', 'p.category_id')
            ->selectRaw('ts.teacher_id, t.name as teacher_name, c.id as category_id, c.name_ar, COUNT(*) as passports, SUM(p.has_badge) as badges')
            ->groupBy('ts.teacher_id', 't.name', 'c.id', 'c.name_ar')
            ->get()
            ->groupBy('teacher_id')
            ->map(fn ($g) => [
                'unit_id'    => (int) $g->first()->teacher_id,
                'unit_name'  => $g->first()->teacher_name,
                'categories' => $g->map(fn ($r) => [
                    'category_id' => (int) $r->category_id,
                    'name_ar'     => $r->name_ar,
                    'passports'   => (int) $r->passports,
                    'badges'      => (int) $r->badges,
                ])->values()->all(),
            ])
            ->values()
            ->all();
    }

    public function overview(): JsonResponse
    {
        return $this->successResponse([
            'totals' => [
                'areas'       => Area::count(),
                'departments' => Department::count(),
                'schools'     => School::count(),
                'managers'    => User::where('role', 'manager')->count(),
                'teachers'    => User::where('role', 'teacher')->count(),
                'students'    => User::where('role', 'student')->count(),
            ],
            'grade_distribution' => StudentGrade::selectRaw('activity_id, score, count(*) as count')
                ->with('activity:id,title_ar,title_en,station')
                ->groupBy('activity_id', 'score')
                ->get(),
        ]);
    }

    public function byArea(): JsonResponse
    {
        $areas = Area::withCount([
            'departments',
            'schools',
            'users as teachers_count' => fn ($q) => $q->where('role', 'teacher'),
            'users as students_count' => fn ($q) => $q->where('role', 'student'),
        ])->get();

        return $this->successResponse($areas);
    }

    public function byTeacher(): JsonResponse
    {
        $teachers = User::where('role', 'teacher')
            ->withCount('assignedStudents')
            ->with(['area:id,name_ar,name_en', 'school:id,name_ar,name_en'])
            ->get();

        return $this->successResponse($teachers);
    }

    public function export(): JsonResponse
    {
        // Phase 9 implementation: Excel export via PhpSpreadsheet
        abort(501, 'Export not yet implemented.');
    }
}
