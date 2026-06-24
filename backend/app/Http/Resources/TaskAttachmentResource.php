<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskAttachmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                   => $this->id,
            'task_id'              => $this->task_id,
            'file_name'            => $this->file_name,
            'mime_type'            => $this->mime_type,
            'file_size_bytes'      => $this->file_size_bytes,
            'url'                  => $this->url,
            'uploaded_by_user_id'  => $this->uploaded_by_user_id,
            'uploaded_by'          => $this->whenLoaded('uploadedBy', fn () => [
                'id'   => $this->uploadedBy->id,
                'name' => $this->uploadedBy->name,
            ]),
            'created_at'           => $this->created_at?->toIso8601String(),
        ];
    }
}
