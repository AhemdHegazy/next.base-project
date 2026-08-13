<?php

namespace App\Services\Chat;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Every chat rule lives here so the teacher and student controllers behave
 * identically. `conversationFor()` is the single authorization choke point:
 * a thread can only exist for a live `teacher_student` assignment.
 */
class ChatService
{
    /** Resolve (or create) the single thread for a teacher+student pair, AFTER verifying the assignment. */
    public function conversationFor(User $teacher, User $student): Conversation
    {
        // Assignment is the authorization boundary. teacher_student.student_id is unique.
        $assigned = TeacherStudent::where('teacher_id', $teacher->id)
            ->where('student_id', $student->id)
            ->exists();

        abort_unless($assigned, 403, 'غير مصرح بمراسلة هذا المستخدم');

        return Conversation::firstOrCreate([
            'teacher_id' => $teacher->id,
            'student_id' => $student->id,
        ]);
    }

    /** A student's teacher, or null if unassigned. */
    public function teacherOf(User $student): ?User
    {
        $teacherId = TeacherStudent::where('student_id', $student->id)->value('teacher_id');

        return $teacherId ? User::find($teacherId) : null;
    }

    /**
     * Persist one message. $data comes from SendMessageRequest; $file is the
     * already-validated upload for image/file/voice (null for plain text).
     */
    public function send(Conversation $conversation, User $sender, array $data, ?UploadedFile $file): Message
    {
        return DB::transaction(function () use ($conversation, $sender, $data, $file) {
            $attributes = [
                'conversation_id' => $conversation->id,
                'sender_id' => $sender->id,
                'type' => $data['type'],
                'body' => $data['body'] ?? null,
            ];

            if ($file) {
                $path = $file->store('chat/'.$conversation->id, 'public');
                $attributes['attachment_path'] = $path;
                $attributes['attachment_name'] = $file->getClientOriginalName();
                $attributes['attachment_mime'] = $file->getMimeType();
                $attributes['attachment_size'] = $file->getSize();

                if ($data['type'] === 'voice' && isset($data['duration_seconds'])) {
                    $attributes['duration_seconds'] = (int) $data['duration_seconds'];
                }
            }

            $message = Message::create($attributes);
            $conversation->update(['last_message_at' => $message->created_at]);

            return $message;
        });
    }

    /** Mark every incoming (not-mine) unread message in a thread as read. Returns rows updated. */
    public function markRead(Conversation $conversation, User $reader): int
    {
        return Message::where('conversation_id', $conversation->id)
            ->where('sender_id', '!=', $reader->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);
    }

    /** Unread incoming messages inside one thread, for this viewer. */
    public function unreadInConversation(Conversation $conversation, User $viewer): int
    {
        return Message::where('conversation_id', $conversation->id)
            ->where('sender_id', '!=', $viewer->id)
            ->whereNull('read_at')
            ->count();
    }

    /** Total unread across every thread this user participates in. */
    public function unreadCountFor(User $user): int
    {
        $column = $user->isTeacher() ? 'teacher_id' : 'student_id';
        $conversationIds = Conversation::where($column, $user->id)->pluck('id');

        if ($conversationIds->isEmpty()) {
            return 0;
        }

        return Message::whereIn('conversation_id', $conversationIds)
            ->where('sender_id', '!=', $user->id)
            ->whereNull('read_at')
            ->count();
    }

    /**
     * Page of a thread. Without `$afterId` this returns the newest `$perPage`
     * rows; with it, only rows newer than the client already holds (polling).
     * Either way the result is ascending by id.
     */
    public function messagesPage(Conversation $conversation, ?int $afterId, int $perPage = 40): Collection
    {
        $query = Message::where('conversation_id', $conversation->id);

        if ($afterId) {
            return $query->where('id', '>', $afterId)->orderBy('id')->get();
        }

        return $query->orderByDesc('id')
            ->limit(max(1, min($perPage, 100)))
            ->get()
            ->sortBy('id')
            ->values();
    }

    /** JSON shape for a single message, from the viewer's perspective. */
    public function serializeMessage(Message $m, int $viewerId): array
    {
        return [
            'id' => $m->id,
            'conversation_id' => $m->conversation_id,
            'type' => $m->type,
            'body' => $m->body,
            'attachment' => $m->attachment_path ? [
                'url' => Storage::disk('public')->url($m->attachment_path),
                'name' => $m->attachment_name,
                'mime' => $m->attachment_mime,
                'size' => $m->attachment_size,
            ] : null,
            'duration_seconds' => $m->duration_seconds,
            'is_mine' => $m->sender_id === $viewerId,
            // Read receipt for MY messages; incoming ones are read by definition once shown.
            'read' => $m->read_at !== null,
            'created_at' => $m->created_at?->toISOString(),
        ];
    }

    /** One-line list preview, WhatsApp style. */
    public function preview(Message $m): string
    {
        return match ($m->type) {
            'image' => '📷 صورة',
            'file' => '📎 '.($m->attachment_name ?: 'ملف'),
            'voice' => '🎤 رسالة صوتية',
            default => (string) str($m->body ?? '')->limit(60),
        };
    }
}
