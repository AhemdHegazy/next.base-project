<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Leave\StoreLeaveTypeRequest;
use App\Http\Requests\Leave\UpdateLeaveTypeRequest;
use App\Http\Resources\LeaveTypeResource;
use App\Models\LeaveType;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Leave type catalog — every authenticated role reads it (the request
 * form needs the options); only admins mutate (LeaveTypePolicy).
 */
class LeaveTypeController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', LeaveType::class);

        $user = $request->user();

        $query = LeaveType::query()
            ->orderBy('sort_order')
            ->orderBy('name_en');

        // Non-admins only ever see selectable (active) types; admins see
        // the full catalog plus usage counts for the management screen.
        if ($user->isAdmin()) {
            $query->withCount(['leaveRequests', 'balances']);
            if (! $request->boolean('include_inactive', true)) {
                $query->active();
            }
        } else {
            $query->active();
        }

        // Bounded config catalog (a handful of rows) — no pagination,
        // same as project-statuses / non-billable categories.
        return $this->success(data: LeaveTypeResource::collection($query->get()));
    }

    public function store(StoreLeaveTypeRequest $request): JsonResponse
    {
        $type = LeaveType::create($request->validated() + [
            'created_by' => $request->user()->id,
            'updated_by' => $request->user()->id,
        ]);

        return $this->created(data: new LeaveTypeResource($type), message: 'Leave type created.');
    }

    public function show(LeaveType $leaveType): JsonResponse
    {
        $this->authorize('view', $leaveType);

        $leaveType->loadCount(['leaveRequests', 'balances']);

        return $this->success(data: new LeaveTypeResource($leaveType));
    }

    public function update(UpdateLeaveTypeRequest $request, LeaveType $leaveType): JsonResponse
    {
        $leaveType->fill($request->validated());
        $leaveType->updated_by = $request->user()->id;
        $leaveType->save();

        return $this->success(data: new LeaveTypeResource($leaveType), message: 'Leave type updated.');
    }

    public function destroy(Request $request, LeaveType $leaveType): JsonResponse
    {
        $this->authorize('delete', $leaveType);

        // Referenced types must be deactivated, not deleted — history
        // and balances keep pointing at them.
        if ($leaveType->isReferenced()) {
            return $this->error(
                code: 'LEAVE_TYPE_IN_USE',
                message: 'This leave type is referenced by requests or balances. Deactivate it instead of deleting.',
                status: 422,
            );
        }

        $leaveType->delete();

        return $this->success(message: 'Leave type deleted.');
    }
}
