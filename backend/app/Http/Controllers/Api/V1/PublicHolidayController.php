<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Leave\StorePublicHolidayRequest;
use App\Http\Requests\Leave\UpdatePublicHolidayRequest;
use App\Http\Resources\PublicHolidayResource;
use App\Models\PublicHoliday;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Public-holiday calendar — read for everyone (duration preview +
 * calendars), admin-only mutation (PublicHolidayPolicy).
 */
class PublicHolidayController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', PublicHoliday::class);

        $request->validate([
            'year' => ['sometimes', 'integer', 'min:2000', 'max:2100'],
        ]);

        $query = PublicHoliday::query()
            ->when($request->filled('year'), fn ($q) => $q->forYear((int) $request->input('year')))
            ->orderBy('date');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), PublicHolidayResource::class);
    }

    public function store(StorePublicHolidayRequest $request): JsonResponse
    {
        $holiday = PublicHoliday::create($request->validated() + [
            'created_by' => $request->user()->id,
        ]);

        return $this->created(data: new PublicHolidayResource($holiday), message: 'Holiday added.');
    }

    public function update(UpdatePublicHolidayRequest $request, PublicHoliday $publicHoliday): JsonResponse
    {
        $publicHoliday->fill($request->validated())->save();

        return $this->success(data: new PublicHolidayResource($publicHoliday), message: 'Holiday updated.');
    }

    public function destroy(PublicHoliday $publicHoliday): JsonResponse
    {
        $this->authorize('delete', $publicHoliday);

        $publicHoliday->delete();

        return $this->success(message: 'Holiday removed.');
    }
}
