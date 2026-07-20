<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Domain\Reports\JourneyReportStats;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\PassportRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class ReportController extends Controller
{
    use ApiResponse;

    /**
     * Journey analytics for the facilitator's own students: passport/badge ratios,
     * per-domain breakdown, and progress / points / completed distributions.
     * Optional `category_id` filter narrows the cohort to that domain's passport
     * holders. The unfiltered domain list is returned for a stable filter dropdown.
     */
    public function analytics(Request $request): JsonResponse
    {
        $students = auth()->user()->students()->get(['users.id', 'name']);
        $stats    = app(JourneyReportStats::class)->load($students->pluck('id'));

        $scopeIds      = $this->applyCategoryFilter($students->pluck('id'), $request);
        $scopeStudents = $students->whereIn('id', $scopeIds->all())->values();

        return $this->successResponse([
            'summary'       => $stats->summary($scopeIds),
            'by_category'   => $stats->byCategory($scopeIds),
            'distributions' => $stats->distributions($scopeIds),
            'students'      => $stats->perStudent($scopeStudents),
            'filters'       => ['categories' => $this->categoryOptions($students->pluck('id'))],
        ]);
    }

    /** Narrow a student-id set to a chosen passport category, when the filter is set. */
    private function applyCategoryFilter(Collection $studentIds, Request $request): Collection
    {
        if (! $request->filled('category_id')) {
            return $studentIds;
        }

        return PassportRecord::whereIn('student_id', $studentIds)
            ->where('category_id', (int) $request->category_id)
            ->pluck('student_id');
    }

    /** The domains present in the (unfiltered) scope — options for the category filter. */
    private function categoryOptions(Collection $studentIds): array
    {
        return collect(app(JourneyReportStats::class)->byCategory($studentIds)['categories'])
            ->map(fn ($c) => ['id' => $c['category_id'], 'name_ar' => $c['name_ar'], 'color' => $c['color']])
            ->all();
    }
}
