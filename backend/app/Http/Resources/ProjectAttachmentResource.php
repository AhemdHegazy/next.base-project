<?php

namespace App\Http\Resources;

use App\Models\User;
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
            'visible_to_users' => $this->when(
                $this->relationLoaded('viewers') && $this->viewerListVisibleTo($request->user()),
                fn () => $this->viewers->map(fn (User $user) => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'role' => $user->role,
                ])->values()->all(),
            ),
            'download_url' => URL::temporarySignedRoute(
                'project-attachments.download',
                now()->addMinutes(15),
                ['project' => $this->project_id, 'attachment' => $this->id]
            ),
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }

    private function viewerListVisibleTo(?User $user): bool
    {
        if ($user === null) {
            return false;
        }

        return $user->isAdmin() || $this->uploaded_by_user_id === $user->id;
    }
}
