<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Spatie\Activitylog\Models\Activity;

class LogController extends Controller
{
    use ApiResponse;

    /**
     * The timezone the admin picks dates in — the log table renders `created_at`
     * through the browser, and this platform's admins are in Saudi Arabia.
     *
     * It is deliberately not `config('app.timezone')`: that is the *storage*
     * timezone (UTC in this deployment), and conflating the two is what broke
     * the filter. See `applyDateRange()`.
     */
    private const DISPLAY_TIMEZONE = 'Asia/Riyadh';

    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'date_from' => 'nullable|date',
            'date_to'   => 'nullable|date',
        ]);

        $perPage = min((int) ($request->per_page ?? 25), 100);

        $query = Activity::with('causer', 'subject')
            ->latest();

        if ($request->event) {
            $query->where('event', $request->event);
        }

        if ($request->subject_type) {
            $query->where('subject_type', 'like', "%{$request->subject_type}%");
        }

        if ($request->causer_id) {
            $query->where('causer_id', $request->causer_id)
                  ->where('causer_type', \App\Models\User::class);
        }

        $this->applyDateRange($query, $request->date_from, $request->date_to);

        $logs = $query->paginate($perPage);

        $items = $logs->map(function (Activity $log) {
            $subjectClass = $log->subject_type
                ? class_basename($log->subject_type)
                : null;

            return [
                'id'           => $log->id,
                'event'        => $log->event,
                'description'  => $log->description,
                'subject_type' => $subjectClass,
                'subject_id'   => $log->subject_id,
                'subject'      => $log->subject ? [
                    'id'      => $log->subject->id,
                    'display' => $log->subject->name ?? $log->subject->name_ar ?? $log->subject_id,
                ] : null,
                'causer'       => $log->causer ? [
                    'id'   => $log->causer->id,
                    'name' => $log->causer->name,
                    'role' => $log->causer->role,
                ] : null,
                'properties'   => $log->properties,
                'created_at'   => $log->created_at,
            ];
        });

        return response()->json([
            'success' => true,
            'data'    => [
                'data' => $items,
                'meta' => [
                    'current_page' => $logs->currentPage(),
                    'per_page'     => $logs->perPage(),
                    'total'        => $logs->total(),
                    'last_page'    => $logs->lastPage(),
                ],
            ],
        ]);
    }

    /**
     * Constrains the query to the picked days, inclusive of both ends.
     *
     * `whereDate()` was wrong here. It compares the DATE() of the stored column,
     * which is in the app timezone (UTC), against a day the admin picked in
     * Riyadh time (UTC+3) — the same clock the table renders. An entry logged at
     * 01:00 Riyadh is stored as the *previous* UTC day, so filtering "from D to
     * D" silently dropped rows the table displays as D.
     *
     * Resolving each bound to a real instant in the display timezone and then
     * converting to the storage timezone keeps the two consistent. When
     * APP_TIMEZONE is Asia/Riyadh the conversion is a no-op, so this is correct
     * either way rather than trading one timezone assumption for another.
     *
     * @param  \Illuminate\Database\Eloquent\Builder<Activity>  $query
     */
    private function applyDateRange($query, ?string $from, ?string $to): void
    {
        $storage = config('app.timezone');

        if ($from) {
            $query->where('created_at', '>=', Carbon::parse($from, self::DISPLAY_TIMEZONE)
                ->startOfDay()
                ->setTimezone($storage));
        }

        if ($to) {
            $query->where('created_at', '<=', Carbon::parse($to, self::DISPLAY_TIMEZONE)
                ->endOfDay()
                ->setTimezone($storage));
        }
    }

    public function bulkDestroy(Request $request): JsonResponse
    {
        $data = $request->validate([
            'ids'   => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
        ]);

        $deleted = Activity::whereIn('id', $data['ids'])->delete();

        return $this->successResponse(['deleted' => $deleted], 'تم حذف السجلات المحددة');
    }
}
