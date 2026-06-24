<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\URL;

class ProjectAttachmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'file_name' => $this->file_name,
            'file_type' => $this->file_type->value,
            'mime_type' => $this->mime_type,
            'file_size_bytes' => $this->file_size_bytes,
            'uploaded_by' => $this->whenLoaded('uploadedBy', fn () => [
                'id' => $this->uploadedBy->id,
                'name' => $this->uploadedBy->name,
            ]),
            'download_url' => URL::temporarySignedRoute(
                'project-attachments.download',
                now()->addMinutes(15),
                ['project' => $this->project_id, 'attachment' => $this->id]
            ),
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }
}
