<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Faqs\Actions\CreateFaq;
use App\Domain\Faqs\Actions\DeleteFaq;
use App\Domain\Faqs\Actions\UpdateFaq;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreFaqRequest;
use App\Http\Requests\Admin\UpdateFaqRequest;
use App\Http\Resources\FaqResource;
use App\Http\Traits\ApiResponse;
use App\Models\Faq;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FaqController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = max(1, min((int) ($request->per_page ?? 25), 100));

        $query = Faq::query();

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('question_ar', 'like', "%{$search}%")
                    ->orWhere('question_en', 'like', "%{$search}%")
                    ->orWhere('answer_ar', 'like', "%{$search}%")
                    ->orWhere('answer_en', 'like', "%{$search}%");
            });
        }

        if ($request->filled('is_active')) {
            $query->where('is_active', filter_var($request->is_active, FILTER_VALIDATE_BOOLEAN));
        }

        // `order` is admin-authored and not unique, so the id tiebreak keeps rows
        // from repeating or vanishing across page boundaries.
        return $this->paginatedResponse(
            $query->orderBy('order')->orderBy('id')->paginate($perPage),
            FaqResource::class,
        );
    }

    public function store(StoreFaqRequest $request, CreateFaq $action): JsonResponse
    {
        $faq = $action->execute($request->validated());

        return response()->json(['success' => true, 'data' => new FaqResource($faq)], 201);
    }

    public function show(Faq $faq): JsonResponse
    {
        return response()->json(['success' => true, 'data' => new FaqResource($faq)]);
    }

    public function update(UpdateFaqRequest $request, Faq $faq, UpdateFaq $action): JsonResponse
    {
        $faq = $action->execute($faq, $request->validated());

        return response()->json(['success' => true, 'data' => new FaqResource($faq)]);
    }

    public function destroy(Faq $faq, DeleteFaq $action): JsonResponse
    {
        $action->execute($faq);

        return response()->json(['success' => true, 'data' => null]);
    }
}
