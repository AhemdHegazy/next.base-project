<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Requests\Chat\SendMessageRequest;
use App\Http\Traits\ApiResponse;
use App\Models\Message;
use App\Services\Chat\ChatService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * A student has exactly one counterpart — their assigned teacher — so every
 * endpoint here is implicitly scoped to that single thread. No {student} param
 * exists, which makes reaching another pair's thread impossible by construction.
 */
class ChatController extends Controller
{
    use ApiResponse;

    public function __construct(private ChatService $chat) {}

    /** Thread header + unread count. Returns a null teacher (not a 404) so the UI can show a calm empty state. */
    public function conversation(Request $request): JsonResponse
    {
        $student = $request->user();
        $teacher = $this->chat->teacherOf($student);

        if (! $teacher) {
            return $this->successResponse(['teacher' => null, 'unread_count' => 0]);
        }

        $conversation = $this->chat->conversationFor($teacher, $student);

        return $this->successResponse([
            'teacher' => ['id' => $teacher->id, 'name' => $teacher->name],
            'unread_count' => $this->chat->unreadInConversation($conversation, $student),
        ]);
    }

    public function messages(Request $request): JsonResponse
    {
        $student = $request->user();
        $teacher = $this->chat->teacherOf($student);
        abort_unless($teacher !== null, 404, 'لم يتم تعيين ميسر بعد');

        $conversation = $this->chat->conversationFor($teacher, $student);

        $items = $this->chat->messagesPage(
            $conversation,
            (int) $request->query('after_id', 0) ?: null,
            (int) $request->query('per_page', 40),
        );

        return $this->successResponse([
            'conversation' => ['teacher' => ['id' => $teacher->id, 'name' => $teacher->name]],
            'messages' => $items->map(fn (Message $m) => $this->chat->serializeMessage($m, $student->id))->values(),
        ]);
    }

    public function send(SendMessageRequest $request): JsonResponse
    {
        $student = $request->user();
        $teacher = $this->chat->teacherOf($student);
        abort_unless($teacher !== null, 404, 'لم يتم تعيين ميسر بعد');

        $conversation = $this->chat->conversationFor($teacher, $student);
        $message = $this->chat->send($conversation, $student, $request->validated(), $request->file('attachment'));

        return $this->successResponse($this->chat->serializeMessage($message, $student->id), null, 201);
    }

    public function read(Request $request): JsonResponse
    {
        $student = $request->user();
        $teacher = $this->chat->teacherOf($student);
        abort_unless($teacher !== null, 404, 'لم يتم تعيين ميسر بعد');

        $conversation = $this->chat->conversationFor($teacher, $student);
        $this->chat->markRead($conversation, $student);

        return $this->successResponse(['unread_total' => $this->chat->unreadCountFor($student)]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return $this->successResponse(['count' => $this->chat->unreadCountFor($request->user())]);
    }
}
