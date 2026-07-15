<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\CareerPaths\Actions\CreateCareerPath;
use App\Domain\CareerPaths\Actions\DeleteCareerPath;
use App\Domain\CareerPaths\Actions\UpdateCareerPath;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreCareerPathRequest;
use App\Http\Requests\Admin\UpdateCareerPathRequest;
use App\Http\Resources\CareerPathResource;
use App\Http\Traits\ApiResponse;
use App\Models\CareerPath;
use App\Models\Category;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CareerPathController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        // max(1, …) is the floor the house idiom omits. Without it per_page=-5 stays
        // negative: Eloquent treats it as truthy (so no default kicks in) and the query
        // builder silently drops a negative limit, compiling `offset 0` with NO LIMIT —
        // a 500 on MySQL, and a full unpaginated table dump on drivers that allow it.
        $perPage = max(1, min((int) ($request->per_page ?? 25), 100));

        $query = CareerPath::query()->with('category');

        if ($request->category_id) {
            $query->where('category_id', $request->category_id);
        }

        if ($request->type) {
            $query->where('type', $request->type);
        }

        if ($request->search) {
            $query->where('name', 'like', "%{$request->search}%");
        }

        // The id tiebreak is load-bearing: `order` is only sequential within a
        // (domain, type) bucket and is not unique across the table, so without it
        // rows could repeat or vanish across page boundaries.
        return $this->paginatedResponse(
            $query->orderBy('order')->orderBy('id')->paginate($perPage),
            CareerPathResource::class,
        );
    }

    public function store(StoreCareerPathRequest $request, CreateCareerPath $action): JsonResponse
    {
        $careerPath = $action->execute($request->validated())->load('category');

        return response()->json(['success' => true, 'data' => new CareerPathResource($careerPath)], 201);
    }

    public function show(CareerPath $careerPath): JsonResponse
    {
        $careerPath->load('category');

        return response()->json(['success' => true, 'data' => new CareerPathResource($careerPath)]);
    }

    public function update(UpdateCareerPathRequest $request, CareerPath $careerPath, UpdateCareerPath $action): JsonResponse
    {
        $careerPath = $action->execute($careerPath, $request->validated())->load('category');

        return response()->json(['success' => true, 'data' => new CareerPathResource($careerPath)]);
    }

    public function destroy(CareerPath $careerPath, DeleteCareerPath $action): JsonResponse
    {
        $action->execute($careerPath);

        return response()->json(['success' => true, 'data' => null]);
    }

    /** The global skill domains, with how many paths, roles, and related values each holds. */
    public function categories(): JsonResponse
    {
        $categories = Category::query()
            ->withCount([
                'careerPaths as paths_count' => fn ($q) => $q->where('type', 'path'),
                'careerPaths as roles_count' => fn ($q) => $q->where('type', 'role'),
                'relatedValueSkills as related_values_count',
            ])
            ->orderBy('order')
            ->get(['id', 'name_ar', 'name_en', 'color']);

        return $this->successResponse($categories);
    }
}
