<?php

namespace App\Services;

use App\Models\Task;
use App\Models\TaskAttachment;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class TaskAttachmentService
{
    public function upload(Task $task, UploadedFile $file, User $uploadedBy): TaskAttachment
    {
        $extension = $file->getClientOriginalExtension();
        $uuid      = Str::uuid()->toString();
        $path      = "task-attachments/{$task->id}/{$uuid}.{$extension}";

        $file->storeAs(
            "task-attachments/{$task->id}",
            "{$uuid}.{$extension}",
            'public',
        );

        return TaskAttachment::create([
            'task_id'              => $task->id,
            'file_path'            => $path,
            'file_name'            => $file->getClientOriginalName(),
            'mime_type'            => $file->getMimeType() ?? 'application/octet-stream',
            'file_size_bytes'      => $file->getSize(),
            'uploaded_by_user_id'  => $uploadedBy->id,
        ]);
    }

    public function delete(TaskAttachment $attachment): void
    {
        Storage::disk('public')->delete($attachment->file_path);
        $attachment->forceDelete();
    }
}
