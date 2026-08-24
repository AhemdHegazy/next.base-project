<?php

namespace App\Http\Resources;

use App\Models\Project;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Minimal project shape for picker dropdowns (task form, etc.).
 *
 * @mixin Project
 */
class ProjectOptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'client_id' => $this->client_id,
            'client' => $this->whenLoaded('client', fn () => $this->client ? [
                'id' => $this->client->id,
                'name_en' => $this->client->name_en,
                'name_ar' => $this->client->name_ar,
            ] : null),
        ];
    }
}
