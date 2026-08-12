<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\GuestPage\Actions\UpdateGuestPage;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateGuestPageRequest;
use App\Http\Resources\GuestPageResource;
use App\Models\GuestPage;
use Illuminate\Http\JsonResponse;

class GuestPageController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => new GuestPageResource(GuestPage::current()),
        ]);
    }

    public function update(UpdateGuestPageRequest $request, UpdateGuestPage $action): JsonResponse
    {
        $validated = $request->validated();
        $removeImage = $request->boolean('remove_image');

        $fields = collect($validated)->only(['title_ar', 'description_ar'])->all();

        $page = $action->execute(
            GuestPage::current(),
            $fields,
            $request->file('image'),
            $removeImage,
        );

        return response()->json([
            'success' => true,
            'data'    => new GuestPageResource($page),
        ]);
    }
}
