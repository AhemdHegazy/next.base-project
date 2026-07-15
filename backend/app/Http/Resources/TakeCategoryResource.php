<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TakeCategoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'        => $this->id,
            'name_ar'   => $this->name_ar,
            'name_en'   => $this->name_en,
            // Already constrained to this assessment's active questions by the eager
            // load in AttemptController::buildTakePayload; the filter is belt-and-braces.
            'questions' => TakeQuestionResource::collection(
                $this->allQuestions->where('is_active', true)->values()
            ),
        ];
    }
}
