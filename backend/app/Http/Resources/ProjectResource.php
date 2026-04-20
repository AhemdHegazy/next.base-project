<?php

namespace App\Http\Resources;

use App\Models\Project;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

/**
 * @mixin Project
 *
 * The frontend consumes both the raw FK ids (for form state) and
 * nested summary objects (for display). The controller eager-loads
 * `client`, `service`, and `projectKind` so every response already
 * has the joined data — no N+1.
 */
class ProjectResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,

            'client_id' => $this->client_id,
            'service_id' => $this->service_id,
            'project_kind_id' => $this->project_kind_id,

            'client' => $this->whenLoaded('client', fn () => $this->client ? [
                'id' => $this->client->id,
                'name_en' => $this->client->name_en,
                'name_ar' => $this->client->name_ar,
            ] : null),

            'service' => $this->whenLoaded('service', fn () => $this->service ? [
                'id' => $this->service->id,
                'name_en' => $this->service->name_en,
                'name_ar' => $this->service->name_ar,
            ] : null),

            'project_kind' => $this->whenLoaded('projectKind', fn () => $this->projectKind ? [
                'id' => $this->projectKind->id,
                'code' => $this->projectKind->code,
                'name' => $this->projectKind->name,
            ] : null),

            'country_id' => $this->country_id,
            'country' => $this->whenLoaded('country', fn () => $this->country ? [
                'id' => $this->country->id,
                'name_en' => $this->country->name_en,
                'name_ar' => $this->country->name_ar,
                'code' => $this->country->code,
            ] : null),

            'description' => $this->description,
            'address' => $this->address,
            'contact_person_name' => $this->contact_person_name,
            'contact_person_email' => $this->contact_person_email,
            'contact_person_phone' => $this->contact_person_phone,

            // Keep the raw relative path for back-office debugging and
            // expose a resolved public URL the frontend can drop into
            // an <img src>. Returns null when no image is attached.
            'image_path' => $this->image_path,
            'image_url' => $this->image_path
                ? Storage::disk('public')->url($this->image_path)
                : null,

            'status' => $this->status?->value,

            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
