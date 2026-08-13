<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Http\Controllers\Controller;
use App\Http\Requests\Chat\SendMessageRequest;
use App\Http\Traits\ApiResponse;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\Chat\ChatService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ChatController extends Controller
{
    use ApiResponse;

    public function __construct(private ChatService $chat) {}

    /**
     * One row per assigned student — including students with no thread yet, so
     * the teacher can start a conversation from the list. Threads sort first.
     */
    public function conversations(Request $request): JsonResponse
    {
        $teacher = $request->user();
        $students = $teacher->students()->get(['users.id', 'users.name']);

        $conversations = Conversation::where('teacher_id', $teacher->id)->get()->keyBy('student_id');
        $conversationIds = $conversations->pluck('id');

        // Batched so the list stays 4 queries regardless of how many students are assigned.
        $lastMessages = collect();
        $unreadCounts = collect();

        if ($conversationIds->isNotEmpty()) {
            $latestIds = Message::whereIn('conversation_id', $conversationIds)
                ->selectRaw('MAX(id) as id')
                ->groupBy('conversation_id')
                ->pluck('id');

            $lastMessages = Message::whereIn('id', $latestIds)->get()->keyBy('conversation_id');

            $unreadCounts = Message::whereIn('conversation_id', $conversationIds)
                ->where('sender_id', '!=', $teacher->id)
                ->whereNull('read_at')
                ->selectRaw('conversation_id, COUNT(*) as aggregate')
                ->groupBy('conversation_id')
                ->pluck('aggregate', 'conversation_id');
        }

        $rows = $students->map(function (User $student) use ($teacher, $conversations, $lastMessages, $unreadCounts) {
            $conversation = $conversations->get($student->id);
            $last = $conversation ? $lastMessages->get($conversation->id) : null;

            return [
                'student' => ['id' => $student->id, 'name' => $student->name],
                'last_message' => $last ? [
                    'preview' => $this->chat->preview($last),
                    'type' => $last->type,
                    'is_mine' => $last->sender_id === $teacher->id,
                    'created_at' => $last->created_at?->toISOString(),
                ] : null,
                'unread_count' => $conversation ? (int) ($unreadCounts[$conversation->id] ?? 0) : 0,
                'last_message_at' => $conversation?->last_message_at?->toISOString(),
            ];
        })
            // Active threads newest-first; never-messaged students fall to the bottom, alphabetical.
            ->sort(function (array $a, array $b) {
                $byRecency = ($b['last_message_at'] ?? '') <=> ($a['last_message_at'] ?? '');

                return $byRecency !== 0 ? $byRecency : ($a['student']['name'] <=> $b['student']['name']);
            })
            ->values();

        return $this->successResponse(['data' => $rows]);
    }

    /** Messages in the thread with one student. `after_id` returns only newer rows (polling). */
    public function messages(Request $request, User $student): JsonResponse
    {
        $teacher = $request->user();
        $conversation = $this->chat->conversationFor($teacher, $student); // 403 unless assigned

        $items = $this->chat->messagesPage(
            $conversation,
            (int) $request->query('after_id', 0) ?: null,
            (int) $request->query('per_page', 40),
        );

        return $this->successResponse([
            'conversation' => ['student' => ['id' => $student->id, 'name' => $student->name]],
            'messages' => $items->map(fn (Message $m) => $this->chat->serializeMessage($m, $teacher->id))->values(),
        ]);
    }

    public function send(SendMessageRequest $request, User $student): JsonResponse
    {
        $teacher = $request->user();
        $conversation = $this->chat->conversationFor($teacher, $student);

        $message = $this->chat->send($conversation, $teacher, $request->validated(), $request->file('attachment'));

        return $this->successResponse($this->chat->serializeMessage($message, $teacher->id), null, 201);
    }

    public function read(Request $request, User $student): JsonResponse
    {
        $teacher = $request->user();
        $conversation = $this->chat->conversationFor($teacher, $student);
        $this->chat->markRead($conversation, $teacher);

        return $this->successResponse(['unread_total' => $this->chat->unreadCountFor($teacher)]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return $this->successResponse(['count' => $this->chat->unreadCountFor($request->user())]);
    }
}
