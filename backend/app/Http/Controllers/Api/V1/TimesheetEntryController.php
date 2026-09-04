<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Timesheet\BulkSaveEntriesRequest;
use App\Http\Resources\TimesheetResource;
use App\Models\Timesheet;
use App\Services\TimesheetService;
use App\Exceptions\LockedTimesheetDateException;
use DomainException;
use Illuminate\Http\JsonResponse;
use InvalidArgumentException;

/**
 * Timesheet entries — only the bulk endpoint is exposed because the
 * grid always saves the whole row set in one call. Per-row CRUD is
 * deliberately omitted; it would just give us a footgun for partial
 * saves and N+1 grid syncs.
 */
class TimesheetEntryController extends Controller
{
    public function __construct(
        private readonly TimesheetService $timesheets,
    ) {
    }

    /**
     * POST /api/v1/timesheets/{timesheet}/entries/bulk
     *
     * Body:
     *   {
     *     "rows": [
     *       { "project_id": "uuid", "work_date": "2026-04-12", "hours": 7.5, "overtime_hours": 0 },
     *       { "non_billable_category": "vacation", "work_date": "2026-04-13", "hours": 8 }
     *     ]
     *   }
     *
     * The service runs the wipe-and-replace transaction and recomputes
     * the parent timesheet's totals.
     */
    public function bulkSave(BulkSaveEntriesRequest $request, Timesheet $timesheet): JsonResponse
    {
        try {
            $timesheet = $this->timesheets->bulkSaveEntries(
                $timesheet,
                $request->validated('rows', []),
                $request->user(),
            );
        } catch (LockedTimesheetDateException $e) {
            // Ordering matters — this extends DomainException and PHP takes
            // the first matching catch. A distinct code so the grid can
            // refetch rather than show a validation error: a second tab
            // submitting the week out from under an open editor is a normal
            // race, not bad input.
            return $this->error(code: 'TIMESHEET_DATE_LOCKED', message: $e->getMessage(), status: 422);
        } catch (DomainException $e) {
            return $this->error(code: 'TIMESHEET_LOCKED', message: $e->getMessage(), status: 422);
        } catch (InvalidArgumentException $e) {
            return $this->error(code: 'INVALID_ENTRY', message: $e->getMessage(), status: 422);
        }

        $timesheet->load([
            'employee',
            'entries.project.client',
            'entries.project.service',
            'entries.project.projectKind',
            'entries.taskAllocations.task.status',
            'entries.taskAllocations.task.project',
        ]);
        $this->timesheets->attachClassifiedHours($timesheet);

        return $this->success(
            data: new TimesheetResource($timesheet),
            message: 'Timesheet saved.',
        );
    }
}
