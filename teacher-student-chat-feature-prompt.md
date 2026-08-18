# Claude Code Prompt — Teacher ⇄ Student direct chat (المحادثات) — WhatsApp‑style, polling, sound + mute

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It matches this project's exact
> conventions (Laravel 12 + Sanctum, React + Vite + TS, shadcn/ui, RTL Arabic).
> Do the backend first, then the frontend, then tests, then run the verification checklist.
>
> **UI is driven by the `/frontend-design` skill.** Before writing any chat UI, invoke the
> `/frontend-design` skill and use it to design and build every visible surface (conversation
> list, thread view, message bubbles, composer, unread badges, header chat button/popover).
> The React contracts below (props, state, endpoints, polling) are fixed; the **visual** layer —
> layout, spacing, colour, motion, empty/loading states — is the skill's job. Aim for
> WhatsApp‑grade polish.
>
> **Database safety (from `CLAUDE.md`, repeat in EVERY subagent dispatch):** never run
> `migrate:fresh|refresh|reset|rollback`, `db:wipe`, or bare `db:seed`; never pass
> `--env=testing`. Only `php artisan migrate` (additive) and `php artisan test`
> (Pest → disposable `baseproject_test`) are allowed. New chat tables are brand‑new, so their
> own columns may be non‑null; but **any column added to an existing table must be
> `->nullable()`**. Verify the DB before any schema command:
> `php artisan tinker --execute="echo config('database.connections.mysql.database');"`.

---

## Goal

A **one‑to‑one, WhatsApp‑style chat** between a teacher and each of their assigned students.

- A **student** chats with exactly one person: their assigned teacher (الميسر).
- A **teacher** chats with each of their assigned students (≤ `User::MAX_STUDENTS`), one thread per student.
- Messages carry **text, emojis, images, files, and voice notes**.
- A **chat button with an unread badge sits at the top** of every screen (next to the bell), exactly like
  WhatsApp's unread pill; per‑conversation unread counts and **read receipts** (✓ sent → ✓✓ read) behave the
  same way.
- The client **polls every 10 seconds** for new messages and for the unread count. When a new incoming
  message arrives, the badge updates and a **received‑message sound** plays.
- Both teacher and student can **mute the sound**.

This is a brand‑new feature. It is unrelated to the existing **group board / community** (`GroupPost` /
`GroupBoardController`) — that is a step‑scoped forum, not a private DM. Build chat separately.

---

## Scope decisions (already decided — do NOT re‑ask)

1. **Two surfaces, both built:** (a) a **dedicated full page** — teacher `/teacher/messages`
   (list + thread, two‑pane on desktop), student `/messages` (single thread with their teacher); and
   (b) a **header popover** (chat button next to the notification bell) for a quick peek + fast reply, with a
   "فتح كل المحادثات" link to the full page. Mirror the existing `NotificationBell` structure for the popover.
2. **Voice notes are included**, recorded in‑browser with the native **`MediaRecorder`** API (no library).
   Stored as an audio attachment with a `duration_seconds`.
3. **Emoji picker uses `emoji-picker-react`** (add the dependency). Lazy‑load it so it stays out of the main
   bundle.
4. **New‑message alerting is chat‑only:** a **dedicated chat unread badge + sound**. Do **NOT** create
   database notifications for chat messages and do **NOT** touch `NotificationBell` / `GenericNotification`.
   The bell stays exactly as it is.
5. **Real‑time = polling at 10s.** No websockets, no broadcasting, no queue. REST + `setInterval`, matching how
   `NotificationBell` already polls (it uses 60s; chat uses 10s).
6. **1:1 only.** No group chat, no teacher‑to‑teacher, no student‑to‑student. Authorization is derived from the
   `teacher_student` pivot: a teacher may only message a student assigned to them; a student may only message
   the teacher they are assigned to.
7. **Read receipts** come from a single `read_at` per message (set when the recipient opens the thread) — this
   drives BOTH the ✓✓ read tick AND unread counts. No separate delivered state (polling makes delivered ≈ sent).
8. **Storage:** attachments go on the **`public` disk** via `->store(..., 'public')`, served by
   `Storage::disk('public')->url($path)` — the same pattern `SupportingResourceController` already uses. Ensure
   `php artisan storage:link` exists (it does; the app already serves `/storage`).
9. **Additive only.** New tables + new routes + new services/pages. Do not change any existing endpoint's
   response shape.

---

## What already exists (verified — reuse, do NOT rebuild)

**Backend (Laravel 12 / PHP 8.2, Sanctum)**

- **Response envelope + pagination** — `App\Http\Traits\ApiResponse`:
  `successResponse($data, ?$message, $status=200)`, `errorResponse($message, ?$code, $details, $status=400)`,
  `paginatedResponse(LengthAwarePaginator $p, $resourceClass=null)` (emits `data.data` + `data.meta`). **Use these;
  do not hand‑roll `response()->json`.**
- **Role route groups** — `backend/routes/api.php`:
  - Teacher: `Route::prefix('teacher')->middleware(['auth:sanctum','active','role:teacher'])->group(...)` (~line 336).
  - Student: `Route::prefix('student')->middleware(['auth:sanctum','active','role:student'])->group(...)` (~line 378).
  - Controllers are imported at the top with role‑aliased `use` statements (e.g.
    `use App\Http\Controllers\Api\Teacher\NotificationController as TeacherNotificationController;`). Follow that
    aliasing convention for the two new `ChatController`s.
- **Teacher ⇄ student relationship** — `teacher_student` pivot (`student_id` is UNIQUE), model
  `App\Models\TeacherStudent` (`teacher_id`, `student_id`, `assigned_by`, `assigned_at`). On `App\Models\User`:
  - `students()` / `assignedStudents()` — `belongsToMany(User, 'teacher_student', 'teacher_id', 'student_id')`.
  - `teacherAssignment()` — `hasOne(TeacherStudent::class, 'student_id')` → the reliable way to find a student's
    teacher: `TeacherStudent::where('student_id', $id)->first()?->teacher_id` (this exact call is used in
    `GroupBoardController::cohortStudentIds`).
  - `User::MAX_STUDENTS = 50`. Roles via `isTeacher()/isStudent()` and `role` string column.
- **Auth in controllers** — `auth()->user()` / `$request->user()` (Sanctum). Teacher authorization example
  already in `Teacher\StudentController::show`:
  `abort_unless(auth()->user()->students()->where('users.id',$student->id)->exists(), 403);` — reuse this exact
  guard for chat.
- **File uploads** — `Api\Admin\SupportingResourceController` is the worked example:
  `$request->file('field')->store('dir', 'public')`, `Storage::disk('public')->url($path)`,
  `Storage::disk('public')->delete($path)`, size validated in KB (audio `max:51200` = 50 MB, images `max:8192`).
  `config/filesystems.php` → `public` disk at `storage/app/public`, URL `APP_URL/storage`.

**Frontend (React 18 + Vite + TS, shadcn/ui, RTL Arabic)**

- **API client** — `@/integrations/laravel/client`:
  - `laravelGet/laravelPost/laravelPut/laravelPatch/laravelDelete`. **`laravelPost` and `laravelPut` already accept
    a `FormData` body** (they detect it and drop the JSON `Content-Type`) — use `laravelPost(path, formData)` for
    attachment sends.
  - `laravelUpload(path, formData, { onProgress, signal, timeout })` — XHR upload with **progress**, 413 handling,
    10‑min timeout, `LaravelApiError` shape. Use this for voice/large files if you want a progress bar.
  - Base URL `import.meta.env.VITE_LARAVEL_API_BASE_URL || '/api/v1'`; default request timeout 10 s; all errors are
    `LaravelApiError { code, message, status, details }`.
- **Per‑role services** — `@/services/studentApiService` (`studentApi`) and `@/services/teacherApiService`
  (`teacherApi`). Both expose a `wrap<T>(data) => ({ data })` helper and already have a `notifications: { list,
  unreadCount, markRead, markAllRead }` block — **copy that block's shape** for the new `chat` block. `teacherApi`
  also has `toQueryParams(...)`. Existing calls to reuse: `studentApi.teacher()` (`GET /student/teacher`),
  `teacherApi.students.list()` (`GET /teacher/students`, paginated).
- **Auth/user** — `useAuth()` from `@/contexts/AuthContext` → `user.id`, `user.role`, `signOut()`.
- **Polling + badge precedent** — `@/components/shared/NotificationBell.tsx`: a `Popover` with a `Button` icon and a
  `bg-destructive` count pill; `load()` fetches the list; a `setInterval(..., 60_000)` polls `unreadCount()` and
  re‑fetches on change; optimistic mark‑read with revert on error. **The chat button/popover is a sibling of this,
  polling at 10 s and playing a sound on increase.**
- **Layouts** — the chat button mounts in the header cluster of both:
  - `@/components/teacher/TeacherLayout.tsx` — header renders `TourReplayButton`, `ThemeToggle`,
    **`NotificationBell`**, `UserMenu` (put `ChatButton` right before `NotificationBell`). Sidebar nav is
    `topNavItems` + `navSections` (add a "المحادثات" item in the "المتابعة" section, icon `MessageCircle`).
  - `@/components/student/StudentLayout.tsx` — same idea (add `ChatButton` to the header cluster and a
    "المحادثات" nav item). Read this file to match its exact nav shape.
- **Routing + guards** — `src/App.tsx`. Teacher pages are wrapped in `<TeacherRouteGuard>` under `/teacher/*`
  (~lines 236‑250). Student pages have **no `/student` prefix** and are wrapped in `<StudentRouteGuard>`
  (~lines 252‑267: `/dashboard`, `/journey`, `/grades`, `/my-teacher`, `/notifications`, …). Add the two chat
  routes in these blocks.
- **Entry points to link from** — `src/pages/student/TeacherPage.tsx` (`/my-teacher`, "ميسري") and
  `src/pages/teacher/StudentsPage.tsx` / `StudentDetailPage.tsx` (student rows). Add a "مراسلة" button on each.
- **Deps present** — `date-fns` (timestamps), `lucide-react` (icons: `MessageCircle`, `Send`, `Paperclip`,
  `Mic`, `Smile`, `Check`, `CheckCheck`, `Volume2`, `VolumeX`, `Play`, `Pause`, `X`, `Image`, `FileText`). Not
  present: an emoji picker → add `emoji-picker-react`.

**Form conventions (from `CLAUDE.md`) — obey exactly**

`toast` from `sonner` (never `useToast`); `handleFormError(err, setFieldErrors, msg)` + `<FieldError msg=.../>` +
`cn(fieldErrors.x && 'border-destructive')` on any real form field; Arabic + RTL everywhere.

---

## BACKEND

### 1) Migrations — `chat_conversations` + `chat_messages`

New tables, so their own FK columns may be non‑null. Namespaced (`chat_`) to avoid any collision.

`backend/database/migrations/2026_08_05_000001_create_chat_conversations_table.php`

```php
Schema::create('chat_conversations', function (Blueprint $table) {
    $table->id();
    $table->foreignId('teacher_id')->constrained('users')->cascadeOnDelete();
    $table->foreignId('student_id')->constrained('users')->cascadeOnDelete();
    $table->timestamp('last_message_at')->nullable();   // for sorting the list + preview
    $table->timestamps();

    $table->unique(['teacher_id', 'student_id']);        // exactly one thread per pair
    $table->index('teacher_id');
    $table->index('student_id');
});
```

`backend/database/migrations/2026_08_05_000002_create_chat_messages_table.php`

```php
Schema::create('chat_messages', function (Blueprint $table) {
    $table->id();
    $table->foreignId('conversation_id')->constrained('chat_conversations')->cascadeOnDelete();
    $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
    $table->enum('type', ['text', 'image', 'file', 'voice'])->default('text');
    $table->text('body')->nullable();                    // null for attachment-only messages
    $table->string('attachment_path')->nullable();
    $table->string('attachment_name')->nullable();
    $table->string('attachment_mime', 100)->nullable();
    $table->unsignedBigInteger('attachment_size')->nullable();
    $table->unsignedInteger('duration_seconds')->nullable(); // voice only
    $table->timestamp('read_at')->nullable();            // set when the RECIPIENT opens the thread
    $table->timestamps();

    $table->index(['conversation_id', 'id']);            // thread paging / after_id polling
    $table->index(['conversation_id', 'read_at']);       // unread counting
});
```

### 2) Models — `App\Models\Conversation`, `App\Models\Message`

```php
// Conversation.php
class Conversation extends Model
{
    protected $table = 'chat_conversations';
    protected $fillable = ['teacher_id', 'student_id', 'last_message_at'];
    protected function casts(): array { return ['last_message_at' => 'datetime']; }

    public function teacher(): BelongsTo { return $this->belongsTo(User::class, 'teacher_id'); }
    public function student(): BelongsTo { return $this->belongsTo(User::class, 'student_id'); }
    public function messages(): HasMany  { return $this->hasMany(Message::class); }

    /** The other participant, from a given viewer's side. */
    public function counterpartFor(int $viewerId): ?User
    {
        return $viewerId === $this->teacher_id ? $this->student : $this->teacher;
    }
}
```

```php
// Message.php
class Message extends Model
{
    protected $table = 'chat_messages';
    protected $fillable = [
        'conversation_id', 'sender_id', 'type', 'body',
        'attachment_path', 'attachment_name', 'attachment_mime', 'attachment_size', 'duration_seconds', 'read_at',
    ];
    protected function casts(): array { return ['read_at' => 'datetime', 'duration_seconds' => 'integer']; }

    public function conversation(): BelongsTo { return $this->belongsTo(Conversation::class); }
    public function sender(): BelongsTo       { return $this->belongsTo(User::class, 'sender_id'); }
}
```

### 3) Service — `App\Services\Chat\ChatService`

All chat business logic + serialization lives here so both role controllers stay thin and identical in behaviour.

```php
<?php

namespace App\Services\Chat;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\TeacherStudent;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class ChatService
{
    /** Resolve (or create) the single thread for a teacher+student pair, AFTER verifying the assignment. */
    public function conversationFor(User $teacher, User $student): Conversation
    {
        // Assignment is the authorization boundary. teacher_student.student_id is unique.
        $assigned = TeacherStudent::where('teacher_id', $teacher->id)
            ->where('student_id', $student->id)->exists();
        abort_unless($assigned, 403, 'غير مصرح بمراسلة هذا المستخدم');

        return Conversation::firstOrCreate(
            ['teacher_id' => $teacher->id, 'student_id' => $student->id],
        );
    }

    /** A student's teacher, or null if unassigned. */
    public function teacherOf(User $student): ?User
    {
        $teacherId = TeacherStudent::where('student_id', $student->id)->value('teacher_id');
        return $teacherId ? User::find($teacherId) : null;
    }

    /**
     * Persist one message. $data: ['type','body'] validated by SendMessageRequest.
     * $file is the already-validated UploadedFile for image/file/voice (null for text).
     */
    public function send(Conversation $conversation, User $sender, array $data, ?UploadedFile $file): Message
    {
        return DB::transaction(function () use ($conversation, $sender, $data, $file) {
            $attributes = [
                'conversation_id' => $conversation->id,
                'sender_id'       => $sender->id,
                'type'            => $data['type'],
                'body'            => $data['body'] ?? null,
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

    /** Mark every incoming (not-mine) unread message in a thread as read. Returns count updated. */
    public function markRead(Conversation $conversation, User $reader): int
    {
        return Message::where('conversation_id', $conversation->id)
            ->where('sender_id', '!=', $reader->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);
    }

    /** Total unread across every thread this user participates in. */
    public function unreadCountFor(User $user): int
    {
        $column = $user->isTeacher() ? 'teacher_id' : 'student_id';
        $conversationIds = Conversation::where($column, $user->id)->pluck('id');

        return Message::whereIn('conversation_id', $conversationIds)
            ->where('sender_id', '!=', $user->id)
            ->whereNull('read_at')
            ->count();
    }

    /** JSON shape for a single message, from the viewer's perspective. */
    public function serializeMessage(Message $m, int $viewerId): array
    {
        return [
            'id'               => $m->id,
            'conversation_id'  => $m->conversation_id,
            'type'             => $m->type,
            'body'             => $m->body,
            'attachment'       => $m->attachment_path ? [
                'url'  => Storage::disk('public')->url($m->attachment_path),
                'name' => $m->attachment_name,
                'mime' => $m->attachment_mime,
                'size' => $m->attachment_size,
            ] : null,
            'duration_seconds' => $m->duration_seconds,
            'is_mine'          => $m->sender_id === $viewerId,
            // Read receipt for MY messages; irrelevant for incoming (already shown once opened).
            'read'             => $m->read_at !== null,
            'created_at'       => $m->created_at?->toISOString(),
        ];
    }
}
```

### 4) Request — `App\Http\Requests\Chat\SendMessageRequest`

Extend the **plain** `FormRequest` (so 422 renders as `{message, errors}` for `extractFieldErrors`). At least one
of `body` / `attachment` must be present. Keep limits in sync with the frontend.

```php
public function authorize(): bool { return true; } // controller does the assignment check via ChatService

public function rules(): array
{
    return [
        'type'             => ['required', 'in:text,image,file,voice'],
        'body'             => ['nullable', 'string', 'max:5000', 'required_without:attachment'],
        'attachment'       => ['nullable', 'file', 'max:25600', 'required_without:body'], // 25 MB ceiling
        'duration_seconds' => ['nullable', 'integer', 'min:1', 'max:600'],               // voice ≤ 10 min
    ];
}

public function withValidator($validator): void
{
    // Type-specific attachment rules so an "image" can't smuggle an exe, etc.
    $validator->sometimes('attachment', ['image', 'max:8192'],  fn ($i) => $i->type === 'image');
    $validator->sometimes('attachment', ['mimetypes:audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav', 'max:25600'],
                          fn ($i) => $i->type === 'voice');
}

public function messages(): array
{
    return [
        'body.required_without'       => 'اكتب رسالة أو أرفق ملفًا',
        'attachment.required_without' => 'اكتب رسالة أو أرفق ملفًا',
        'attachment.max'              => 'حجم الملف يتجاوز الحد المسموح به',
        'attachment.image'            => 'الملف ليس صورة صالحة',
        'attachment.mimetypes'        => 'صيغة التسجيل الصوتي غير مدعومة',
    ];
}
```

> **Server headroom for uploads:** a 25 MB attachment needs `upload_max_filesize` / `post_max_size` (php.ini) and
> nginx `client_max_body_size` ≥ 25 MB. The client turns a 413 into `FILE_TOO_LARGE` (see `laravelUpload`), so if a
> large file fails, raise those limits — do not shrink the app‑side rule silently.

### 5) Controllers

**Teacher** — `App\Http\Controllers\Api\Teacher\ChatController`

```php
class ChatController extends Controller
{
    use ApiResponse;

    public function __construct(private ChatService $chat) {}

    /** List one row per assigned student, threads first, sorted by last_message_at. */
    public function conversations(Request $request): JsonResponse
    {
        $teacher = $request->user();
        $students = $teacher->students()->get(['users.id', 'users.name']);

        $conversations = Conversation::where('teacher_id', $teacher->id)
            ->get()->keyBy('student_id');

        $rows = $students->map(function ($student) use ($teacher, $conversations) {
            $conv = $conversations->get($student->id);
            $last = $conv ? Message::where('conversation_id', $conv->id)->latest('id')->first() : null;
            $unread = $conv ? Message::where('conversation_id', $conv->id)
                ->where('sender_id', '!=', $teacher->id)->whereNull('read_at')->count() : 0;

            return [
                'student'         => ['id' => $student->id, 'name' => $student->name],
                'last_message'    => $last ? [
                    'preview'    => $this->preview($last),
                    'type'       => $last->type,
                    'is_mine'    => $last->sender_id === $teacher->id,
                    'created_at' => $last->created_at?->toISOString(),
                ] : null,
                'unread_count'    => $unread,
                'last_message_at' => optional($conv?->last_message_at)->toISOString(),
            ];
        })->sortByDesc(fn ($r) => $r['last_message_at'] ?? '')->values();

        return $this->successResponse(['data' => $rows]);
    }

    /** Messages in the thread with one student. `after_id` returns only newer rows (for polling). */
    public function messages(Request $request, User $student): JsonResponse
    {
        $conv = $this->chat->conversationFor($request->user(), $student); // 403 if not assigned
        $q = Message::where('conversation_id', $conv->id)->orderBy('id');
        if ($afterId = (int) $request->query('after_id', 0)) {
            $q->where('id', '>', $afterId);
        } else {
            $q = Message::where('conversation_id', $conv->id)->orderByDesc('id')
                ->limit(min((int) $request->query('per_page', 40), 100));
        }
        $items = $q->get()->sortBy('id')->values()
            ->map(fn ($m) => $this->chat->serializeMessage($m, $request->user()->id));

        return $this->successResponse([
            'conversation' => ['student' => ['id' => $student->id, 'name' => $student->name]],
            'messages'     => $items,
        ]);
    }

    public function send(SendMessageRequest $request, User $student): JsonResponse
    {
        $conv = $this->chat->conversationFor($request->user(), $student);
        $message = $this->chat->send($conv, $request->user(), $request->validated(), $request->file('attachment'));
        return $this->successResponse($this->chat->serializeMessage($message, $request->user()->id), null, 201);
    }

    public function read(Request $request, User $student): JsonResponse
    {
        $conv = $this->chat->conversationFor($request->user(), $student);
        $this->chat->markRead($conv, $request->user());
        return $this->successResponse(['unread_total' => $this->chat->unreadCountFor($request->user())]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return $this->successResponse(['count' => $this->chat->unreadCountFor($request->user())]);
    }

    private function preview(Message $m): string
    {
        return match ($m->type) {
            'image' => '📷 صورة',
            'file'  => '📎 '.($m->attachment_name ?: 'ملف'),
            'voice' => '🎤 رسالة صوتية',
            default => (string) str($m->body)->limit(60),
        };
    }
}
```

**Student** — `App\Http\Controllers\Api\Student\ChatController` (single thread, no `{student}` param)

```php
class ChatController extends Controller
{
    use ApiResponse;

    public function __construct(private ChatService $chat) {}

    /** The one thread with the student's teacher (auto-created). 404-safe empty state if unassigned. */
    public function conversation(Request $request): JsonResponse
    {
        $student = $request->user();
        $teacher = $this->chat->teacherOf($student);
        if (! $teacher) {
            return $this->successResponse(['teacher' => null, 'unread_count' => 0]);
        }
        $conv = $this->chat->conversationFor($teacher, $student);
        $unread = Message::where('conversation_id', $conv->id)
            ->where('sender_id', '!=', $student->id)->whereNull('read_at')->count();

        return $this->successResponse([
            'teacher'      => ['id' => $teacher->id, 'name' => $teacher->name],
            'unread_count' => $unread,
        ]);
    }

    public function messages(Request $request): JsonResponse
    {
        $student = $request->user();
        $teacher = $this->chat->teacherOf($student);
        abort_unless($teacher, 404, 'لم يتم تعيين ميسر بعد');
        $conv = $this->chat->conversationFor($teacher, $student);

        $q = Message::where('conversation_id', $conv->id);
        if ($afterId = (int) $request->query('after_id', 0)) {
            $items = $q->where('id', '>', $afterId)->orderBy('id')->get();
        } else {
            $items = $q->orderByDesc('id')->limit(min((int) $request->query('per_page', 40), 100))
                ->get()->sortBy('id')->values();
        }

        return $this->successResponse([
            'conversation' => ['teacher' => ['id' => $teacher->id, 'name' => $teacher->name]],
            'messages'     => $items->map(fn ($m) => $this->chat->serializeMessage($m, $student->id))->values(),
        ]);
    }

    public function send(SendMessageRequest $request): JsonResponse
    {
        $student = $request->user();
        $teacher = $this->chat->teacherOf($student);
        abort_unless($teacher, 404, 'لم يتم تعيين ميسر بعد');
        $conv = $this->chat->conversationFor($teacher, $student);
        $message = $this->chat->send($conv, $student, $request->validated(), $request->file('attachment'));
        return $this->successResponse($this->chat->serializeMessage($message, $student->id), null, 201);
    }

    public function read(Request $request): JsonResponse
    {
        $student = $request->user();
        $teacher = $this->chat->teacherOf($student);
        abort_unless($teacher, 404);
        $conv = $this->chat->conversationFor($teacher, $student);
        $this->chat->markRead($conv, $student);
        return $this->successResponse(['unread_total' => $this->chat->unreadCountFor($student)]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return $this->successResponse(['count' => $this->chat->unreadCountFor($request->user())]);
    }
}
```

> Route‑model binding note: `messages(User $student)` binds any user by id, but `conversationFor()` immediately
> `abort_unless`es on the `teacher_student` assignment, so a teacher can never reach a student who isn't theirs.

### 6) Routes — `backend/routes/api.php`

Add the aliased imports near the other controller `use` lines:

```php
use App\Http\Controllers\Api\Teacher\ChatController as TeacherChatController;
use App\Http\Controllers\Api\Student\ChatController as StudentChatController;
```

Inside the **teacher** group (next to the notifications block):

```php
Route::get('chat/unread-count',                       [TeacherChatController::class, 'unreadCount']);
Route::get('chat/conversations',                      [TeacherChatController::class, 'conversations']);
Route::get('chat/conversations/{student}/messages',   [TeacherChatController::class, 'messages']);
Route::post('chat/conversations/{student}/messages',  [TeacherChatController::class, 'send']);
Route::post('chat/conversations/{student}/read',      [TeacherChatController::class, 'read']);
```

Inside the **student** group (next to the notifications block):

```php
Route::get('chat/unread-count',  [StudentChatController::class, 'unreadCount']);
Route::get('chat/conversation',  [StudentChatController::class, 'conversation']);
Route::get('chat/messages',      [StudentChatController::class, 'messages']);
Route::post('chat/messages',     [StudentChatController::class, 'send']);
Route::post('chat/read',         [StudentChatController::class, 'read']);
```

---

## FRONTEND (React + TS, RTL Arabic) — build the UI with the `/frontend-design` skill

> **Invoke `/frontend-design` now** and keep it in the loop for every component below. The contracts (endpoints,
> props, state, polling, sound, mute) are fixed; the skill owns the look. Target WhatsApp‑grade: crisp bubbles,
> date separators, sticky composer, smooth unread pills, tasteful empty/loading/error states, dark‑mode parity,
> full RTL.

### 0) Dependency

```
npm i emoji-picker-react
```

### 1) Add a `chat` block to each role service

**`src/services/studentApiService.ts`** — add to `studentApi`:

```ts
chat: {
  conversation: async () => wrap(await laravelGet('/student/chat/conversation')),
  messages: async (p?: { after_id?: number; per_page?: number }) =>
    wrap(await laravelGet('/student/chat/messages', p as Record<string, string | number | boolean> | undefined)),
  send: async (formData: FormData) => wrap(await laravelPost('/student/chat/messages', formData)),
  markRead: async () => wrap(await laravelPost('/student/chat/read')),
  unreadCount: async () => wrap(await laravelGet('/student/chat/unread-count')),
},
```

**`src/services/teacherApiService.ts`** — add to `teacherApi` (uses its `toQueryParams`):

```ts
chat: {
  conversations: async () => wrap(await laravelGet('/teacher/chat/conversations')),
  messages: async (studentId: number, p?: { after_id?: number; per_page?: number }) =>
    wrap(await laravelGet(`/teacher/chat/conversations/${studentId}/messages`, toQueryParams(p))),
  send: async (studentId: number, formData: FormData) =>
    wrap(await laravelPost(`/teacher/chat/conversations/${studentId}/messages`, formData)),
  markRead: async (studentId: number) =>
    wrap(await laravelPost(`/teacher/chat/conversations/${studentId}/read`)),
  unreadCount: async () => wrap(await laravelGet('/teacher/chat/unread-count')),
},
```

### 2) Shared types — `src/types/chat.ts`

```ts
export type ChatMessageType = 'text' | 'image' | 'file' | 'voice';

export interface ChatAttachment { url: string; name: string | null; mime: string | null; size: number | null; }

export interface ChatMessage {
  id: number;
  conversation_id: number;
  type: ChatMessageType;
  body: string | null;
  attachment: ChatAttachment | null;
  duration_seconds: number | null;
  is_mine: boolean;
  read: boolean;            // read receipt for my own messages
  created_at: string;
}

export interface ChatContact { id: number; name: string; }

export interface ChatConversationRow {
  student: ChatContact;                         // teacher side
  last_message: { preview: string; type: ChatMessageType; is_mine: boolean; created_at: string } | null;
  unread_count: number;
  last_message_at: string | null;
}
```

### 3) Sound + mute — `src/lib/chat-sound.ts`

Self‑contained; **no asset required** (WebAudio "pop"). Browsers block audio until a user gesture, so unlock on the
first interaction. Mute is persisted in `localStorage` (this is the real app, not a Claude artifact — `localStorage`
is fine and is what a mute preference should use).

```ts
const MUTE_KEY = 'chat:sound-muted';

export const isChatMuted = () => localStorage.getItem(MUTE_KEY) === '1';
export const setChatMuted = (muted: boolean) => {
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  window.dispatchEvent(new Event('chat-mute-changed')); // let mounted toggles resync
};

let ctx: AudioContext | null = null;
let unlocked = false;

/** Call once from a user gesture (pointerdown/keydown) so polling can later play sound. */
export function unlockChatAudio() {
  if (unlocked) return;
  try {
    ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    unlocked = true;
  } catch { /* ignore */ }
}

/** Short WhatsApp-ish "pop". Swap for `new Audio('/sounds/incoming.mp3').play()` if you ship an asset. */
export function playIncomingSound() {
  if (isChatMuted() || !ctx) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(660, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    g.gain.setValueAtTime(0.001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 0.26);
  } catch { /* ignore */ }
}
```

Wire `unlockChatAudio()` once at app mount, e.g. a one‑time `pointerdown`/`keydown` listener in `App.tsx` (or in the
`ChatButton`). Provide a `useChatMuted()` hook returning `[muted, toggle]` that reads `isChatMuted()` and listens for
the `chat-mute-changed` + `storage` events.

### 4) Unread hook — `src/hooks/useChatUnread.ts`

Single source of the "ding". Polls the cheap count endpoint every **10 s**, plays the sound when the count **rises**,
and exposes the number for the badge. Role‑aware.

```ts
export function useChatUnread() {
  const { user } = useAuth();
  const api = user?.role === 'teacher' ? teacherApi.chat
            : user?.role === 'student' ? studentApi.chat : undefined;
  const [count, setCount] = useState(0);
  const prev = useRef(0);

  const refresh = useCallback(async () => {
    if (!api) return;
    try {
      const res = await api.unreadCount();
      const n = (res.data as unknown as { count: number })?.count ?? 0;
      if (n > prev.current) playIncomingSound();  // only on increase; muted-check is inside
      prev.current = n;
      setCount(n);
    } catch (e) { console.error(e); }
  }, [api]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (!api) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 10_000);
    return () => window.clearInterval(id);
  }, [api, refresh]);

  return { count, refresh };
}
```

### 5) Header chat button + popover — `src/components/chat/ChatButton.tsx`

Sibling of `NotificationBell`. Mount in **both** layouts' header clusters, right before `<NotificationBell />`.

- Icon `MessageCircle` in a ghost round `Button`; a `bg-destructive` count pill (reuse the bell's badge markup;
  `count > 99 ? '99+' : count`) driven by `useChatUnread()`.
- Opens a `Popover` (align end, `dir="rtl"`, same sizing as the bell) with a header that includes a **mute toggle**
  (`Volume2` / `VolumeX` via `useChatMuted()`).
- Body: **teacher** → the conversation list (recent first, unread pills, last‑message preview, click → navigate
  `/teacher/messages?student={id}`). **student** → a compact recent‑messages peek of their single thread (or the
  "no teacher" empty state), click → `/messages`.
- Footer: a "فتح كل المحادثات" button → the full page. Close popover on navigate. Let `/frontend-design` style it.

### 6) Composer — `src/components/chat/MessageComposer.tsx`

One controlled composer used by both threads. Props: `onSend(formData: FormData) => Promise<void>`, `disabled?`.

- **Textarea** (auto‑grow, RTL, placeholder «اكتب رسالة…»). **Enter** sends, **Shift+Enter** = newline.
- **Emoji** button (`Smile`) → `Popover` with a lazily imported `emoji-picker-react`
  (`const EmojiPicker = lazy(() => import('emoji-picker-react'))`), insert emoji at the caret.
- **Attach** button (`Paperclip`) → hidden `<input type="file">`. Offer image (`accept="image/*"`) and any file;
  set `type` to `image` when the mime starts with `image/`, else `file`. Show a removable preview chip
  (thumbnail for images) before sending.
- **Voice** button (`Mic`) → `MediaRecorder` (see §7). While recording show a timer + cancel/stop; on stop attach the
  blob as `type=voice` with `duration_seconds`.
- **Send** button (`Send`), disabled when empty and not recording.
- Build `FormData`: always append `type`; append `body` when present; append `attachment` (File/Blob) + for voice
  `duration_seconds`. Call `onSend(formData)`. On `LaravelApiError` → `toast.error(err.message)`; keep the draft so
  nothing is lost. (For big files you may swap `onSend` to use `laravelUpload` for a progress bar — optional.)

### 7) Voice recording — `src/hooks/useVoiceRecorder.ts`

Native `MediaRecorder`, no dependency. Pick a supported mime (`audio/webm;codecs=opus`, fall back to `audio/mp4`
for Safari via `MediaRecorder.isTypeSupported`). Expose `start()`, `stop() => Promise<{ blob: Blob; seconds: number;
mime: string }>`, `cancel()`, `recording`, `seconds`. Request the mic with
`navigator.mediaDevices.getUserMedia({ audio: true })`; on `NotAllowedError` → `toast.error('تعذّر الوصول إلى
الميكروفون')`. Always stop tracks in cleanup.

### 8) Message bubble — `src/components/chat/MessageBubble.tsx`

Props: `message: ChatMessage`. WhatsApp semantics in RTL (mine and theirs on opposite sides — let `/frontend-design`
pick exact alignment/colours; mine uses the primary tint):

- `text` → body with `whitespace-pre-wrap`, `break-words`, and URL auto‑linking.
- `image` → rounded thumbnail (max height ~240px) opening a lightbox/`Dialog` on click.
- `file` → `FileText` icon + `attachment.name` + human size, click downloads (`<a href={url} download>`).
- `voice` → a compact player: `Play`/`Pause` toggling a hidden `<audio src={attachment.url}>`, a progress bar, and
  the `duration_seconds` label (format `m:ss`).
- Footer of **my** bubbles: `created_at` (`date-fns` `HH:mm`) + a read tick — `Check` when `read===false`,
  `CheckCheck` (coloured) when `read===true`. Incoming bubbles show just the time.
- Group by day with a date separator («اليوم» / «أمس» / date).

### 9) Thread view — `src/components/chat/ChatThread.tsx`

Reusable thread engine used by both pages and (optionally) the popover. Props:
`load(afterId?: number) => Promise<ChatMessage[]>`, `send(formData) => Promise<ChatMessage>`,
`markRead() => Promise<void>`, `title: string`, `subtitle?: string`.

- Initial `load()` (no `after_id`) → set messages, scroll to bottom, then `markRead()`.
- **Poll every 10 s** with `after_id = lastMessageId`; append any new rows. If new rows include incoming ones and the
  window is focused, `markRead()` (which clears their unread) and keep the scroll pinned to bottom when the user is
  already near the bottom. Pause when `document.visibilityState !== 'visible'`. Clear the interval on unmount.
- Optimistic send: append a temporary bubble, POST, replace with the server row (revert + toast on error).
- Loading skeleton, empty state («ابدأ المحادثة»), and error/retry — all via `/frontend-design`.

### 10) Pages

- **Teacher** `src/pages/teacher/MessagesPage.tsx` (route `/teacher/messages`, inside `TeacherLayout`):
  two‑pane on desktop — left: conversation list (`teacherApi.chat.conversations`, search box over assigned students,
  unread pills, last‑message preview, relative time); right: `ChatThread` for the selected student
  (`teacherApi.chat.messages/send/markRead`). Read the initial selection from `?student=` (deep link from the bell,
  Students page, and student detail). On mobile, show list → tap → thread with a back button. Refresh the list after
  send and on the 10 s tick.
- **Student** `src/pages/student/MessagesPage.tsx` (route `/messages`, inside `StudentLayout`):
  header shows the teacher's name (`studentApi.chat.conversation`), body is a single `ChatThread`
  (`studentApi.chat.messages/send/markRead`). If `teacher === null` → calm empty state «لم يتم تعيين ميسر بعد».

### 11) Routing — `src/App.tsx`

```tsx
import TeacherMessagesPage from "./pages/teacher/MessagesPage";
import StudentMessagesPage from "./pages/student/MessagesPage";
// …
// Teacher block (with the other /teacher/* guarded routes):
<Route path="/teacher/messages" element={<TeacherRouteGuard><TeacherMessagesPage /></TeacherRouteGuard>} />
// Student block (no /student prefix, with the other guarded routes):
<Route path="/messages" element={<StudentRouteGuard><StudentMessagesPage /></StudentRouteGuard>} />
```

### 12) Layout wiring + entry points

- `TeacherLayout.tsx` / `StudentLayout.tsx`: add `<ChatButton />` immediately before `<NotificationBell />` in the
  header cluster, and add a nav item `{ icon: MessageCircle, label: 'المحادثات', path: '/teacher/messages' }`
  (teacher, "المتابعة" section) / `{ icon: MessageCircle, label: 'المحادثات', path: '/messages' }` (student).
- `src/pages/student/TeacherPage.tsx` (`/my-teacher`): add a primary button «مراسلة الميسر» → `navigate('/messages')`.
- `src/pages/teacher/StudentsPage.tsx` + `StudentDetailPage.tsx`: add a «مراسلة» button on each student row/header →
  `navigate('/teacher/messages?student=' + id)`.

---

## Tests

**Backend (Pest) — `php artisan test` (hits the disposable `baseproject_test`).**

`backend/tests/Feature/ChatTest.php` (`uses(RefreshDatabase::class)`):

- A teacher and an assigned student (seed a `teacher_student` row).
- Teacher `POST /teacher/chat/conversations/{student}/messages` with `type=text, body=…` → **201**, a
  `chat_conversations` row exists for the pair, a `chat_messages` row with `read_at=null`.
- Student `GET /student/chat/messages` → sees that message with `is_mine=false, read=false`; then
  `POST /student/chat/read` → the message's `read_at` is set; `GET /teacher/chat/conversations/{student}/messages`
  now shows the teacher's message `read=true`.
- `GET /*/chat/unread-count` reflects sends and reads (student sees 1 before read, 0 after).
- **Authorization:** a teacher messaging a **non‑assigned** student → **403**; a second student `GET`ing the first
  student's thread only ever sees their own teacher's thread (cannot reach another pair).
- **Attachment:** `POST` with `UploadedFile::fake()->image('a.jpg')` and `type=image` → 201, `attachment_path` set,
  serialized `attachment.url` non‑null. `Storage::fake('public')` and assert the file was stored.
- **Validation:** empty `body` + no `attachment` → **422** (`required_without`).

**Frontend**

- `npm run build` clean; ESLint clean on changed files.
- Manual smoke below.

---

## Definition of done / verification checklist

Backend (from `backend/`):
- [ ] `php artisan migrate` applies the two additive `chat_*` tables (no destructive commands used).
- [ ] `php artisan test` green (incl. `ChatTest`). `vendor/bin/pint` clean; `composer analyze` no new errors.
- [ ] Every chat endpoint returns the standard `ApiResponse` envelope; assignment is enforced via `teacher_student`.
- [ ] `NotificationBell` / `GenericNotification` untouched (no DB notifications created for chat).

Frontend (repo root):
- [ ] `npm run build` succeeds; ESLint clean on changed files. `emoji-picker-react` added.
- [ ] `/frontend-design` skill was used for the chat UI.

Manual smoke:
- [ ] As a teacher, open `/teacher/messages`, pick a student, send text + an image + a file + a 🙂 emoji + a voice
      note; each renders in the correct bubble.
- [ ] As that student (second browser/profile), within ~10 s the chat badge increments, the **sound plays**, and the
      message appears; opening the thread clears the badge and flips the teacher's ticks to ✓✓.
- [ ] Mute from the chat popover → no sound on the next incoming message; unmute restores it; the setting survives a
      reload.
- [ ] The header chat button + badge and the "المحادثات" nav item appear for both roles; «مراسلة» buttons on the
      student's «ميسري» page and the teacher's students list/detail deep‑link into the right thread.
- [ ] A teacher cannot open a thread with a student who isn't assigned to them (403); a student with no teacher sees
      the calm empty state.

---

## Constraints (do not violate)

1. **Additive only** — new `chat_*` tables, new routes, new services/pages; no destructive DB commands; any column
   added to an **existing** table is `->nullable()`; don't change existing response shapes.
2. **1:1 authorization via `teacher_student`** — a teacher only messages assigned students; a student only messages
   their assigned teacher. `ChatService::conversationFor()` is the single choke point (`abort_unless` 403).
3. **Chat‑only alerting** — dedicated badge + sound; **do not** create database notifications for messages or modify
   `NotificationBell` / `GenericNotification`.
4. **Polling at 10 s**, paused when the tab is hidden; every `setInterval` cleared on unmount. No websockets.
5. **Follow `CLAUDE.md`** — `sonner` toasts (never `useToast`), `handleFormError` + `<FieldError>` + `cn` border
   pattern on real form fields, Arabic + RTL throughout, data via `@/integrations/laravel/client`.
6. **Use `ApiResponse`** (`successResponse` / `errorResponse` / `paginatedResponse`) — never hand‑rolled JSON.
7. **Storage on the `public` disk** via `->store(..., 'public')` + `Storage::disk('public')->url()`, mirroring
   `SupportingResourceController`.
8. **UI via `/frontend-design`** — the skill owns the visual layer; the contracts above are fixed.
```
