# Claude Code Prompt — Notification backbone (نظام الإشعارات) for ALL roles

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It matches this project's exact
> conventions. Do the backend first, then the frontend, then tests, then run the
> verification checklist.
>
> **This is the FOUNDATION prompt.** The assignment (P2), activity‑approval (P4) and
> passport/badge (P5) prompts all dispatch the `GenericNotification` and reuse the per‑role
> notification endpoints built here. Run this branch first and merge it before those three.

---

## Goal

The database‑notification plumbing is **half‑built**: the `notifications` table exists
(migration `2026_07_14_211038_create_notifications_table.php`), the `User` model already
`use`s `Notifiable`, and there is a working `ReportLinkNotification` + a **manager‑only**
`NotificationController`. But:

- **Student and teacher inboxes are dead stubs.** `src/pages/student/NotificationsPage.tsx`
  and `src/pages/teacher/NotificationsPage.tsx` render from a local `useState<Notification[]>([])`
  that is never filled — they always show «لا توجد إشعارات».
- **The bell only works for managers.** `src/components/shared/NotificationBell.tsx` hardcodes
  `const isWired = user?.role === 'manager'` and calls `managerApi.notifications.*`.
- **There is no reusable Notification class** — `ReportLinkNotification` is bespoke to one event.

This prompt makes the notification system **role‑agnostic**: every role (student, teacher,
manager, admin) can list, count, open and mark notifications, the bell shows real unread counts
for everyone, and downstream features get a single **`GenericNotification`** to dispatch for any
in‑app event (with an optional email channel).

## Scope decisions (don't re‑ask)

- **Reuse Laravel database notifications** — the `notifications` table + `Notifiable`. Do **not**
  invent a custom `notifications` model/table; use `$user->notify(...)`, `$user->notifications()`,
  `$user->unreadNotifications()` exactly like the manager controller already does.
- **One flexible notification class, `App\Notifications\GenericNotification`**, covers all simple
  in‑app events (assignment, approval, etc.). Rich HTML emails (passport / badge) get their own
  classes in prompt **P5** — this prompt only ships the generic one + a plain‑text `toMail`.
- **Per‑role thin controllers, sharing one trait.** Keep the existing per‑role controller style,
  but extract the body into `App\Http\Controllers\Api\Concerns\HandlesUserNotifications` so student,
  teacher, admin (and, refactored, manager) are 4 four‑line classes. **Do not** change the manager
  controller's public JSON shape.
- **Payload contract stays identical to `ReportLinkNotification` + the manager controller:** the
  stored `data` array uses keys **`type`, `title`, `description`, `link`** (+ any extra keys). The
  list endpoint maps `data['title']→title`, `data['description']→body`, `data['link']→link`. Every
  downstream notification MUST use those key names so all four inboxes render them.
- **No new route file, no websockets.** REST + light polling (the bell already re‑fetches on open).
  Keep the manager URLs as they are and add the same four routes under `student`, `teacher`, `admin`.

## Project conventions you MUST follow

Read and mirror these first:

- `CLAUDE.md` — sonner `toast`, `handleFormError`/`FieldError`, RTL Arabic everywhere.
- `backend/app/Http/Controllers/Api/Manager/NotificationController.php` — **the exact behaviour to
  generalise** (index shape, `unreadCount`, `markRead`, `markAllRead`).
- `backend/app/Notifications/ReportLinkNotification.php` — the notification class template
  (`via()` honours a `$channels` array; `toArray()` writes `type/title/description/link`).
- `backend/routes/api.php` — the manager notification routes (lines ~264–267) are the block to copy
  into the student/teacher/admin groups.
- `src/components/shared/NotificationBell.tsx`, `src/pages/student/NotificationsPage.tsx`,
  `src/pages/teacher/NotificationsPage.tsx`, `src/services/managerApiService.ts`
  (`managerApi.notifications`), `src/services/studentApiService.ts`, `src/services/teacherApiService.ts`,
  `src/services/adminApiService.ts`.

**Stack facts (verified):** Laravel 12 / PHP 8.2, Sanctum + `active` + `role:{role}` middleware,
`App\Http\Traits\ApiResponse` (`successResponse`, `paginatedResponse`), Pest tests. The React app
resolves the current user from `useAuth()` (`user.id`, `user.role`). `laravelGet/Post` live in
`@/integrations/laravel/client`.

---

## BACKEND

### 1) Reusable notification — `backend/app/Notifications/GenericNotification.php`

```php
<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * One in-app (database) notification for any simple event. Optionally also emails
 * a plain-text version. Rich passport/badge emails have their own classes (P5).
 *
 * data contract (must match the manager controller + ReportLinkNotification):
 *   type, title, description, link  (+ any extra keys passed in $extra)
 */
class GenericNotification extends Notification
{
    use Queueable;

    /**
     * @param array<int,string>    $channels e.g. ['database'] or ['database','mail']
     * @param array<string,mixed>  $extra    extra data keys merged into toArray()
     */
    public function __construct(
        public string $type,
        public string $title,
        public string $description = '',
        public ?string $link = null,
        public array $channels = ['database'],
        public array $extra = [],
    ) {}

    /** @return array<int,string> */
    public function via(object $notifiable): array
    {
        // Never try to email a notifiable with no address.
        if (in_array('mail', $this->channels, true) && empty($notifiable->email)) {
            return array_values(array_diff($this->channels, ['mail']));
        }

        return $this->channels;
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)
            ->subject($this->title)
            ->greeting('مرحباً '.($notifiable->name ?? ''))
            ->line($this->description !== '' ? $this->description : $this->title);

        if ($this->link) {
            $mail->action('فتح', $this->link);
        }

        return $mail->line('شكراً لك.');
    }

    /** @return array<string,mixed> */
    public function toArray(object $notifiable): array
    {
        return array_merge([
            'type'        => $this->type,
            'title'       => $this->title,
            'description' => $this->description,
            'link'        => $this->link,
        ], $this->extra);
    }
}
```

> **Queue note:** `GenericNotification` is `Queueable` but is NOT forced onto the queue, so it runs
> synchronously unless the app has a queue worker. That is fine for in‑app rows. If `QUEUE_CONNECTION`
> is `sync` (the default here), mail also sends inline — acceptable. Do not add `implements ShouldQueue`.

### 2) Shared controller trait — `backend/app/Http/Controllers/Api/Concerns/HandlesUserNotifications.php`

Lift the body of the manager controller verbatim into a trait so every role behaves identically:

```php
<?php

namespace App\Http\Controllers\Api\Concerns;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

trait HandlesUserNotifications
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $paginator = $user->notifications()->paginate(min((int) ($request->per_page ?? 20), 100));

        $items = collect($paginator->items())->map(fn ($n) => [
            'id'         => $n->id,
            'type'       => $n->data['type'] ?? null,
            'title'      => $n->data['title'] ?? '',
            'body'       => $n->data['description'] ?? '',
            'link'       => $n->data['link'] ?? null,
            'read'       => $n->read_at !== null,
            'created_at' => $n->created_at?->toISOString(),
        ]);

        return response()->json(['success' => true, 'data' => [
            'data' => $items,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'per_page'     => $paginator->perPage(),
                'total'        => $paginator->total(),
                'last_page'    => $paginator->lastPage(),
                'unread'       => $user->unreadNotifications()->count(),
            ],
        ]]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return response()->json(['success' => true, 'data' => ['count' => $request->user()->unreadNotifications()->count()]]);
    }

    public function markRead(Request $request, string $id): JsonResponse
    {
        $request->user()->notifications()->where('id', $id)->first()?->markAsRead();

        return response()->json(['success' => true, 'data' => null, 'message' => 'تم التحديد كمقروء']);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications->markAsRead();

        return response()->json(['success' => true, 'data' => null, 'message' => 'تم تحديد الكل كمقروء']);
    }
}
```

> The `index` shape is byte‑for‑byte the manager one **plus** a `type` key (safe additive change).

### 3) Per‑role controllers (mirror the manager one)

Create three tiny controllers; each just pulls in the trait:

- `backend/app/Http/Controllers/Api/Student/NotificationController.php`
- `backend/app/Http/Controllers/Api/Teacher/NotificationController.php`
- `backend/app/Http/Controllers/Api/Admin/NotificationController.php`

```php
<?php

namespace App\Http\Controllers\Api\Student; // ← Teacher / Admin for the other two

use App\Http\Controllers\Api\Concerns\HandlesUserNotifications;
use App\Http\Controllers\Controller;

class NotificationController extends Controller
{
    use HandlesUserNotifications;
}
```

**Also refactor** `Api/Manager/NotificationController.php` to `use HandlesUserNotifications` and delete
its now‑duplicated method bodies — but keep the class so its routes still resolve. (Its response gains
the additive `type` key; nothing else changes.)

### 4) Routes — `backend/routes/api.php`

Add the four routes to the **student**, **teacher** and **admin** groups (copy the manager block that
already sits in the manager group). Add the imports near the other controller imports:

```php
use App\Http\Controllers\Api\Student\NotificationController as StudentNotificationController;
use App\Http\Controllers\Api\Teacher\NotificationController as TeacherNotificationController;
use App\Http\Controllers\Api\Admin\NotificationController as AdminNotificationController;
```

Inside each role group (student `Route::prefix('student')...`, teacher, admin) add:

```php
Route::get('notifications',                 [XNotificationController::class, 'index']);
Route::get('notifications/unread-count',    [XNotificationController::class, 'unreadCount']);
Route::post('notifications/read-all',       [XNotificationController::class, 'markAllRead']);
Route::post('notifications/{id}/read',      [XNotificationController::class, 'markRead']);
```

(Replace `X`/prefix per role. The admin group starts at `Route::prefix('admin')...`.)

---

## FRONTEND (React + TS, Arabic RTL)

### 1) Add a `notifications` block to each role's API service

`managerApi.notifications` already exists (`src/services/managerApiService.ts`) — **copy it verbatim**
into `studentApi` (`src/services/studentApiService.ts`), `teacherApi` (`src/services/teacherApiService.ts`)
and `adminApi` (`src/services/adminApiService.ts`), changing only the URL prefix. Student example:

```ts
notifications: {
  list: async (p?: Record<string, unknown>) =>
    wrap(await laravelGet('/student/notifications', p as Record<string, string | number | boolean> | undefined)),
  unreadCount: async () => wrap(await laravelGet('/student/notifications/unread-count')),
  markRead: async (id: string) => wrap(await laravelPost(`/student/notifications/${id}/read`)),
  markAllRead: async () => wrap(await laravelPost('/student/notifications/read-all')),
},
```

(Match each file's existing `wrap`/`laravelGet` imports and param‑serialisation helper. `studentApi`
uses a plain `wrap`; if a query helper isn't present, pass `{ per_page: 20 }` inline like the code above.)

### 2) Generalise the bell — `src/components/shared/NotificationBell.tsx`

Replace the manager‑only wiring with a **role → api** selector so the bell is live for everyone:

```ts
import { studentApi } from '@/services/studentApiService';
import { teacherApi } from '@/services/teacherApiService';
import { managerApi } from '@/services/managerApiService';
import { adminApi } from '@/services/adminApiService';

const NOTI_API = {
  student: studentApi.notifications,
  teacher: teacherApi.notifications,
  manager: managerApi.notifications,
  admin: adminApi.notifications,
} as const;

const api = user?.role ? NOTI_API[user.role as keyof typeof NOTI_API] : undefined;
const isWired = !!api;   // ← was: user?.role === 'manager'
```

Then swap the three `managerApi.notifications.*` calls for `api!.*` (guarded by `isWired`). Keep the
existing `notificationsPath` logic (student → `/notifications`, else `/${role}/notifications`), the
popover markup, `timeAgo`, and the optimistic `markRead`/`markAllRead` exactly as they are. **Optional
polish:** poll `api.unreadCount()` every 60s to keep the badge fresh without opening the popover
(clear the interval on unmount; skip when `!isWired`).

### 3) Wire the student inbox — `src/pages/student/NotificationsPage.tsx`

It currently seeds `useState<Notification[]>([])` and never loads. Add a real fetch (mirror the bell's
`load`), a loading state, and make row‑click + «تحديد الكل كمقروء» call the API:

```ts
import { useEffect, useCallback } from 'react';
import { studentApi } from '@/services/studentApiService';

interface ApiNotification { id: string; title: string; body: string; link: string | null; read: boolean; created_at: string | null; }

const load = useCallback(async () => {
  try {
    const res = await studentApi.notifications.list({ per_page: 50 });
    const payload = res.data as unknown as { data: { data: ApiNotification[] } };
    setNotifications((payload?.data?.data ?? []).map((n) => ({
      id: n.id, title: n.title, body: n.body, read: n.read,
      createdAt: n.created_at ? new Date(n.created_at) : new Date(),
    })));
  } catch (err) { console.error(err); }
}, []);
useEffect(() => { load(); }, [load]);
```

- `markRead(id)` → optimistic update **then** `await studentApi.notifications.markRead(id)`
  (revert on error, like the bell). `markAllRead()` → optimistic + `await ...markAllRead()`.
- If a notification has a `link`, open it on click (`window.open(link, '_blank', 'noopener')`).
- Keep the existing empty‑state and RTL markup.

### 4) Wire the teacher inbox — `src/pages/teacher/NotificationsPage.tsx`

Identical to §3 but with `teacherApi.notifications`. (The two pages are near‑duplicates; keep them
separate to match the current structure, or extract a shared `useNotificationsInbox(api)` hook if you
prefer — either is acceptable, don't over‑engineer.)

---

## Tests (Pest) — `backend/tests/Feature/NotificationsInboxTest.php`

`uses(RefreshDatabase::class)`. For a student (and repeat the key assertion for a teacher):

- create a user, `$user->notify(new GenericNotification('test','عنوان','نص','https://x'))`;
- `actingAs($user,'sanctum')->getJson('/api/student/notifications')` → `assertOk`, asserts the
  payload `data.data[0]` has `title=عنوان`, `body=نص`, `read=false`, and `meta.unread=1`;
- `GET /api/student/notifications/unread-count` → `count=1`;
- `POST /api/student/notifications/{id}/read` → then unread‑count `0`;
- `POST /api/student/notifications/read-all` marks all read;
- a student CANNOT read another user's notifications (only their own are ever returned).
- Assert `GenericNotification` with `channels:['database','mail']` and a null‑email notifiable does
  **not** attempt mail (`via()` drops `mail`).

---

## Definition of done / verification checklist

Backend (from `backend/`):
- [ ] `php artisan test` green (incl. the new inbox test).
- [ ] `vendor/bin/pint` clean; `composer analyze` no new errors.
- [ ] Manager notification JSON is unchanged except the additive `type` key.

Frontend (repo root):
- [ ] `npm run build` succeeds; ESLint clean on changed files.

Manual smoke:
- [ ] As a student/teacher, seed a notification (tinker: `User::find(id)->notify(new \App\Notifications\GenericNotification('test','مرحبا','جسم الرسالة'))`) → the bell badge shows **1**, the popover lists it, «عرض جميع الإشعارات» opens the inbox page which shows the same row, clicking it (or «تحديد الكل كمقروء») clears the unread state and it persists after refresh.
- [ ] Manager bell still works exactly as before.

## Constraints (do not violate)

1. Reuse Laravel database notifications; do **not** add a custom notifications table/model.
2. Keep the stored `data` keys **`type/title/description/link`** — every downstream feature depends on them.
3. Don't change the manager controller's response shape beyond the additive `type` key.
4. `GenericNotification` must not force the queue (`sync` default must keep working).
5. All UI Arabic + RTL; reuse the existing bell markup, sonner toasts, and `useAuth()`.
