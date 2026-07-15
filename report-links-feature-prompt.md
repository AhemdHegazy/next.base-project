# Claude Code Prompt — "Report Links" feature (admin CRUD + manager view + notify managers)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It is written to match this
> project's exact conventions. Do the backend first, then the frontend, then tests,
> then run the verification checklist.

---

## Goal

Add a **Report Links** feature so an **admin** can create/read/update/delete a list of
report links (each = **title**, **link/URL**, **description**), which then appear for
**manager** users. Also add two admin actions per report link:

1. **Notify managers (in‑app / database notification)** — send a Laravel *database* notification to all active managers.
2. **Email managers** — send a Laravel *mail* notification to all active managers.

Because managers currently have **no working notifications UI** (the shared
`NotificationBell` and the teacher/student `NotificationsPage` are empty stubs), also
build a **manager notifications inbox**: a `/manager/notifications` page, and wire the
existing `NotificationBell` (unread badge) to real data for managers.

## Decisions already made (do not re‑ask)

- **Fields are single‑language**: `title`, `link`, `description` (plus a small `is_active` visibility toggle — see note). Do **not** make them bilingual (`_ar`/`_en`).
- **Notify actions are per report link** (each row has its own "notify" + "email" buttons), announcing *that* report link.
- **Build the manager inbox** (page + wired bell badge).

## ⚠️ Naming — avoid a collision with the existing analytics "Reports"

The words *report/reports* are **already taken** by an unrelated analytics feature:
`App\Http\Controllers\Api\Admin\ReportController` + `Api\Manager\ReportController`,
the routes `admin/reports/{overview,by-area,by-teacher,export}` and
`manager/reports/{overview,export}`, and the pages `src/pages/{admin,manager,teacher}/ReportsPage.tsx`.

**Do not touch, rename, or reuse any of those.** This new feature must use a distinct name:

- Model/table: **`ReportLink`** / **`report_links`**
- Controllers: **`ReportLinkController`** (admin + manager, aliased on import)
- Routes: **`report-links`** (route‑model‑binding parameter is `{report_link}`)
- Pages: **`ReportLinksPage.tsx`**, admin route `/admin/report-links`, manager route `/manager/report-links`
- API service key: **`reportLinks`**

---

## Project conventions you MUST follow

**Read these files first** and mirror them precisely:

- `CLAUDE.md` — front‑end form/error handling rules (sonner toasts, `handleFormError`, `FieldError`, `clearFieldError`, reset errors on dialog open). **All UI is Arabic + RTL.**
- Backend CRUD reference (copy this shape exactly):
  - `backend/app/Http/Controllers/Api/Admin/SkillController.php`
  - `backend/app/Domain/Skills/Actions/{CreateSkill,UpdateSkill,DeleteSkill}.php`
  - `backend/app/Http/Requests/Admin/{StoreSkillRequest,UpdateSkillRequest}.php`
  - `backend/app/Http/Resources/SkillResource.php`
  - `backend/app/Models/Skill.php`
  - `backend/app/Http/Traits/ApiResponse.php`
  - `backend/routes/api.php` (note the `admin` and `manager` route groups + `role:` middleware)
- Front‑end CRUD reference: `src/pages/admin/SkillsPage.tsx`, `src/services/adminApiService.ts`, `src/services/managerApiService.ts`, `src/App.tsx`, `src/components/manager/ManagerLayout.tsx`, `src/components/shared/NotificationBell.tsx`.
- Tests reference: `backend/tests/Feature/Admin/AreaControllerTest.php`, `backend/tests/Feature/Manager/ManagerScopeTest.php`.

Key facts about the stack (verified):

- **Laravel 12 / PHP 8.2**, auth via **Sanctum** (`auth:sanctum`), plus custom `active` and `role:` middleware. Roles are a plain **`role` string column** on `users` (`admin|manager|teacher|student`); check with `->where('role','manager')` and `User::isManager()`. The `User` model already `use`s `Notifiable`.
- **DDD layout**: thin controllers delegate to single‑purpose action classes in `app/Domain/<Area>/Actions`. Controllers `use ApiResponse` and return `{ success, data }`.
- Models use `spatie/laravel-activitylog` (`LogsActivity` + `getActivitylogOptions()`).
- Queues (`jobs` table) + **Horizon** exist. Mail uses standard Laravel mail config (`.env` `MAIL_*`).
- **There is no `notifications` table yet** — you must create it (`php artisan notifications:table`).
- API is served under `/api` (tests hit `/api/admin/...`, `/api/manager/...`). The front‑end service layer calls relative paths like `/admin/skills`.

---

## BACKEND

### 1) Migrations

**a. Report links table** — create `backend/database/migrations/2026_07_14_000001_create_report_links_table.php`:

```php
Schema::create('report_links', function (Blueprint $table) {
    $table->id();
    $table->string('title');
    $table->string('link', 2048);        // external report/dashboard URL
    $table->text('description')->nullable();
    $table->boolean('is_active')->default(true);
    $table->timestamps();
});
```

> `is_active` is a small addition beyond the three requested fields so admins can hide a
> stale link without deleting it and managers only see live ones. If you want *strictly*
> title/link/description, drop `is_active` here and everywhere it appears below.

**b. Notifications table** — run `php artisan notifications:table` (creates the standard
Laravel `notifications` migration: uuid id, morph `notifiable`, `type`, `data` json,
`read_at`). Then run `php artisan migrate`.

### 2) Model — `backend/app/Models/ReportLink.php`

Mirror `Skill.php`:

```php
<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;

class ReportLink extends Model
{
    use HasFactory, LogsActivity;

    protected $fillable = ['title', 'link', 'description', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }
}
```

### 3) Form Requests (`backend/app/Http/Requests/Admin/`)

`StoreReportLinkRequest.php` (mirror `StoreSkillRequest`, `authorize(): true`):

```php
public function rules(): array
{
    return [
        'title'       => 'required|string|max:255',
        'link'        => 'required|string|url|max:2048',
        'description' => 'nullable|string',
        'is_active'   => 'boolean',
    ];
}
```

`UpdateReportLinkRequest.php`:

```php
public function rules(): array
{
    return [
        'title'       => 'sometimes|required|string|max:255',
        'link'        => 'sometimes|required|string|url|max:2048',
        'description' => 'nullable|string',
        'is_active'   => 'boolean',
    ];
}
```

### 4) API Resource — `backend/app/Http/Resources/ReportLinkResource.php`

```php
public function toArray(Request $request): array
{
    return [
        'id'          => $this->id,
        'title'       => $this->title,
        'link'        => $this->link,
        'description' => $this->description,
        'is_active'   => $this->is_active,
        'created_at'  => $this->created_at?->toISOString(),
    ];
}
```

### 5) Notification — `backend/app/Notifications/ReportLinkNotification.php`

One class, channel chosen per‑action via the constructor. Keep it **synchronous** (no
`ShouldQueue`) so it works out of the box without a running worker (see note at the end).

```php
<?php

namespace App\Notifications;

use App\Models\ReportLink;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ReportLinkNotification extends Notification
{
    use Queueable;

    /** @param array<int,string> $channels */
    public function __construct(
        public ReportLink $reportLink,
        public array $channels = ['database'],
    ) {}

    /** @return array<int,string> */
    public function via(object $notifiable): array
    {
        return $this->channels;
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)
            ->subject('تقرير جديد: ' . $this->reportLink->title)
            ->greeting('مرحباً ' . ($notifiable->name ?? ''))
            ->line('تمت إضافة تقرير جديد:')
            ->line($this->reportLink->title);

        if ($this->reportLink->description) {
            $mail->line($this->reportLink->description);
        }

        return $mail
            ->action('فتح التقرير', $this->reportLink->link)
            ->line('شكراً لك.');
    }

    /** @return array<string,mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'type'           => 'report_link',
            'report_link_id' => $this->reportLink->id,
            'title'          => $this->reportLink->title,
            'description'    => $this->reportLink->description,
            'link'           => $this->reportLink->link,
        ];
    }
}
```

### 6) Actions — `backend/app/Domain/Reports/Actions/`

Small single‑purpose classes (mirror `Domain/Skills/Actions`). Create:

`CreateReportLink.php`
```php
public function execute(array $data): ReportLink { return ReportLink::create($data); }
```
`UpdateReportLink.php`
```php
public function execute(ReportLink $reportLink, array $data): ReportLink
{
    $reportLink->update($data);
    return $reportLink->fresh();
}
```
`DeleteReportLink.php`
```php
public function execute(ReportLink $reportLink): void { $reportLink->delete(); }
```
`NotifyManagersOfReportLink.php` (database channel):
```php
use App\Models\User;
use App\Notifications\ReportLinkNotification;
use Illuminate\Support\Facades\Notification;

public function execute(ReportLink $reportLink): int
{
    $managers = User::where('role', 'manager')->where('is_active', true)->get();
    Notification::send($managers, new ReportLinkNotification($reportLink, ['database']));
    return $managers->count();
}
```
`EmailManagersOfReportLink.php` — identical but `['mail']`.

### 7) Admin controller — `backend/app/Http/Controllers/Api/Admin/ReportLinkController.php`

Mirror `SkillController` for `index/store/show/update/destroy`, injecting the actions and
form requests, and add two custom methods:

```php
public function index(Request $request): JsonResponse
{
    $query = ReportLink::query();
    if ($request->search) {
        $query->where(fn ($q) => $q->where('title', 'like', "%{$request->search}%")
            ->orWhere('description', 'like', "%{$request->search}%"));
    }
    return $this->successResponse(ReportLinkResource::collection($query->latest()->get()));
}

public function store(StoreReportLinkRequest $request, CreateReportLink $action): JsonResponse
{
    $reportLink = $action->execute($request->validated());
    return response()->json(['success' => true, 'data' => new ReportLinkResource($reportLink)], 201);
}

public function show(ReportLink $reportLink): JsonResponse { /* … new ReportLinkResource */ }
public function update(UpdateReportLinkRequest $request, ReportLink $reportLink, UpdateReportLink $action): JsonResponse { /* … */ }
public function destroy(ReportLink $reportLink, DeleteReportLink $action): JsonResponse { /* … data: null */ }

public function notify(ReportLink $reportLink, NotifyManagersOfReportLink $action): JsonResponse
{
    $count = $action->execute($reportLink);
    return $this->successResponse(['notified' => $count], 'تم إرسال الإشعار إلى المنسقين');
}

public function notifyEmail(ReportLink $reportLink, EmailManagersOfReportLink $action): JsonResponse
{
    $count = $action->execute($reportLink);
    return $this->successResponse(['notified' => $count], 'تم إرسال البريد إلى المنسقين');
}
```

### 8) Manager controllers (`backend/app/Http/Controllers/Api/Manager/`)

`ReportLinkController.php` — managers see **active** links only:
```php
public function index(): JsonResponse
{
    return $this->successResponse(
        ReportLinkResource::collection(
            ReportLink::where('is_active', true)->latest()->get()
        )
    );
}
```

`NotificationController.php` — the manager inbox (uses the `Notifiable` relations):
```php
public function index(Request $request): JsonResponse
{
    $user = $request->user();
    $paginator = $user->notifications()->paginate(min((int) ($request->per_page ?? 20), 100));

    $items = collect($paginator->items())->map(fn ($n) => [
        'id'         => $n->id,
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
    return $this->successResponse(['count' => $request->user()->unreadNotifications()->count()]);
}

public function markRead(Request $request, string $id): JsonResponse
{
    $request->user()->notifications()->where('id', $id)->first()?->markAsRead();
    return $this->successResponse(null, 'تم التحديد كمقروء');
}

public function markAllRead(Request $request): JsonResponse
{
    $request->user()->unreadNotifications->markAsRead();
    return $this->successResponse(null, 'تم تحديد الكل كمقروء');
}
```

### 9) Routes — edit `backend/routes/api.php`

Add imports at the top (alias the manager controllers to avoid class‑name clashes, exactly
like the existing `ManagerReportController as …` pattern):

```php
use App\Http\Controllers\Api\Admin\ReportLinkController;
use App\Http\Controllers\Api\Manager\ReportLinkController as ManagerReportLinkController;
use App\Http\Controllers\Api\Manager\NotificationController as ManagerNotificationController;
```

Inside the existing **admin** group (`Route::prefix('admin')->middleware([...'role:admin'])`):
```php
Route::apiResource('report-links', ReportLinkController::class);
Route::post('report-links/{report_link}/notify',       [ReportLinkController::class, 'notify']);
Route::post('report-links/{report_link}/notify-email',  [ReportLinkController::class, 'notifyEmail']);
```

Inside the existing **manager** group (`Route::prefix('manager')->middleware([...'role:manager'])`):
```php
Route::get('report-links', [ManagerReportLinkController::class, 'index']);

Route::get('notifications',               [ManagerNotificationController::class, 'index']);
Route::get('notifications/unread-count',  [ManagerNotificationController::class, 'unreadCount']);
Route::post('notifications/read-all',     [ManagerNotificationController::class, 'markAllRead']);
Route::post('notifications/{id}/read',    [ManagerNotificationController::class, 'markRead']);
```

### 10) Factory (for tests) — `backend/database/factories/ReportLinkFactory.php`

```php
public function definition(): array
{
    return [
        'title'       => fake()->sentence(3),
        'link'        => fake()->url(),
        'description' => fake()->optional()->sentence(),
        'is_active'   => true,
    ];
}

public function inactive(): static
{
    return $this->state(fn () => ['is_active' => false]);
}
```
The model already `use`s `HasFactory`; just ensure the factory resolves as `Database\Factories\ReportLinkFactory` (default Laravel convention).

---

## FRONTEND (React + TS + shadcn/ui, Arabic RTL)

Follow `CLAUDE.md` for every form: `import { toast } from 'sonner'`, `handleFormError`,
`FieldError`, `clearFieldError`, clear errors on dialog open. Manager role label in Arabic is
**«المنسق / المنسقين»** (matches `AdminReportsPage`).

### 1) `src/services/adminApiService.ts` — add to the `adminApi` object

```ts
// Report Links
reportLinks: {
  list: async (p?: Params) =>
    wrap(await laravelGet('/admin/report-links', toQueryParams(p))),
  create: async (d: Record<string, unknown>) =>
    wrap(await laravelPost('/admin/report-links', d)),
  update: async (id: number, d: Record<string, unknown>) =>
    wrap(await laravelPut(`/admin/report-links/${id}`, d)),
  remove: async (id: number) =>
    wrap(await laravelDelete(`/admin/report-links/${id}`)),
  notify: async (id: number) =>
    wrap(await laravelPost(`/admin/report-links/${id}/notify`)),
  notifyEmail: async (id: number) =>
    wrap(await laravelPost(`/admin/report-links/${id}/notify-email`)),
},
```

### 2) `src/services/managerApiService.ts` — add to the `managerApi` object

```ts
reportLinks: {
  list: async () => wrap(await laravelGet('/manager/report-links')),
},
notifications: {
  list: async (p?: Params) =>
    wrap(await laravelGet('/manager/notifications', toQueryParams(p))),
  unreadCount: async () => wrap(await laravelGet('/manager/notifications/unread-count')),
  markRead: async (id: string) => wrap(await laravelPost(`/manager/notifications/${id}/read`)),
  markAllRead: async () => wrap(await laravelPost('/manager/notifications/read-all')),
},
```

### 3) Admin page — `src/pages/admin/ReportLinksPage.tsx`

**Clone the structure of `src/pages/admin/SkillsPage.tsx`** (table + create/edit `Dialog` +
delete `AlertDialog` + `ActionMenu` dropdown + `AdminLayout title="روابط التقارير"`), but:

- Local `interface ReportLink { id:number; title:string; link:string; description?:string; is_active:boolean; }`.
- Form fields: **العنوان** (title, `Input`), **الرابط** (link, `Input dir="ltr"`, url), **الوصف** (description, `Textarea`), and a `Switch`/checkbox **مُفعّل** (is_active, default true). Use the exact 422/`handleFormError` pattern from CLAUDE.md.
- Table columns: العنوان · الرابط (render as a truncated `<a href target="_blank" dir="ltr">`) · الحالة (Badge مُفعّل/معطّل) · الإجراءات.
- **ActionMenu** items: `تعديل` (edit), `إرسال إشعار` (notify → `adminApi.reportLinks.notify(id)`), `إرسال بريد إلكتروني` (email → `adminApi.reportLinks.notifyEmail(id)`), separator, `حذف` (delete). For notify/email, show an `AlertDialog` confirm first, then on success `toast.success('تم إرسال الإشعار إلى المنسقين')` / `'تم إرسال البريد إلى المنسقين'`, on error `toast.error(...)`. Disable the buttons while the request is in flight.

### 4) Manager report‑links page — `src/pages/manager/ReportLinksPage.tsx`

`ManagerLayout title="روابط التقارير"`. On mount call `managerApi.reportLinks.list()`, render a
responsive grid of cards: title, description, and a primary button/anchor
**«فتح التقرير»** → `<a href={link} target="_blank" rel="noopener noreferrer">`. Empty state
«لا توجد تقارير». Loading skeletons like other manager pages. RTL.

### 5) Manager notifications page — `src/pages/manager/NotificationsPage.tsx`

Reuse the **visual** layout of `src/pages/teacher/NotificationsPage.tsx`, but wire it to real
data inside `ManagerLayout title="الإشعارات"`:

- On mount: `managerApi.notifications.list()`, map `data.data` → `{ id, title, body, link, read, created_at }`.
- Click a row → `managerApi.notifications.markRead(id)` then mark it read locally; if it has a `link`, also open it in a new tab.
- «تحديد الكل كمقروء» → `managerApi.notifications.markAllRead()` then set all read locally.
- Show relative time (reuse the `timeAgo` helper already in that file).

### 6) Wire the shared bell for managers — `src/components/shared/NotificationBell.tsx`

It is currently a stub (empty local state). Make it fetch **for managers** (leave other roles
as the current empty behavior so nothing regresses):

- On mount, if `user?.role === 'manager'`, call `managerApi.notifications.list({ per_page: 10 })`, populate the list and the unread badge from the response; also poll/refetch on popover open. Keep the existing markup and the `unreadCount` badge.
- «تحديد الكل كمقروء» → call `managerApi.notifications.markAllRead()` then update local state.
- «عرض جميع الإشعارات» already navigates to `/${role}/notifications` → `/manager/notifications` (the page from step 5).

> Keep the change minimal and role‑guarded; do **not** break the admin/teacher/student usage of this shared component.

### 7) Routes — `src/App.tsx`

Add imports and routes (guarded exactly like the neighbors):

```tsx
import AdminReportLinksPage from "./pages/admin/ReportLinksPage";
import ManagerReportLinksPage from "./pages/manager/ReportLinksPage";
import ManagerNotificationsPage from "./pages/manager/NotificationsPage";

// … in Admin Routes:
<Route path="/admin/report-links" element={<AdminRouteGuard><AdminReportLinksPage /></AdminRouteGuard>} />
// … in Manager Routes:
<Route path="/manager/report-links"  element={<ManagerRouteGuard><ManagerReportLinksPage /></ManagerRouteGuard>} />
<Route path="/manager/notifications" element={<ManagerRouteGuard><ManagerNotificationsPage /></ManagerRouteGuard>} />
```

### 8) Sidebar nav

- **`src/components/manager/ManagerLayout.tsx`** — add to the `navSections` array a report‑links item (reuse a `lucide-react` icon such as `FileText` / `LinkIcon`), e.g. under «المتابعة والتقارير»: `{ icon: FileText, label: 'روابط التقارير', path: '/manager/report-links' }`. (Managers reach the inbox via the header bell + `/manager/notifications`; add a nav item for it too if you like.)
- **`src/components/admin/AdminLayout.tsx`** — add an item to the existing **`bottomNavItems`** array (which holds the analytics «التقارير» + «السجلات» entries), using the same `{ icon, label, path }` shape (icon is a component *reference*, not JSX): `{ icon: FileText, label: 'روابط التقارير', path: '/admin/report-links' }`. Import the icon (e.g. `FileText` or `Link2`) from `lucide-react` at the top.

---

## Commands to run (from `backend/`)

```bash
php artisan notifications:table      # only if a notifications migration doesn't already exist
php artisan migrate
```

For email to actually send in local/dev, ensure `.env` has a mailer configured
(`MAIL_MAILER=log` is fine for testing — mails land in `storage/logs/laravel.log`).

---

## Tests (Pest) — add under `backend/tests/Feature/`

Follow the existing style: `uses(RefreshDatabase::class)`, `User::factory()->admin()/->manager()/->teacher()`,
`$this->actingAs($user, 'sanctum')`, endpoints under `/api/...`. Use `Notification::fake()`.

**`Feature/Admin/ReportLinkControllerTest.php`**
- admin can list / create (asserts `assertCreated` + `assertDatabaseHas('report_links', …)`) / show / update / delete;
- creating without `title` or with an invalid `link` → `assertUnprocessable`;
- non‑admin (teacher) → `assertForbidden`.

**`Feature/Admin/ReportLinkNotifyTest.php`**
```php
Notification::fake();
$reportLink = ReportLink::factory()->create();
$managers = User::factory()->manager()->count(2)->create();
User::factory()->manager()->inactive()->create();     // must NOT be notified
User::factory()->teacher()->create();                 // must NOT be notified
$this->actingAs(User::factory()->admin()->create(), 'sanctum');

$this->postJson("/api/admin/report-links/{$reportLink->id}/notify")->assertOk();
Notification::assertSentTo($managers, ReportLinkNotification::class,
    fn ($n, $channels) => in_array('database', $channels));

$this->postJson("/api/admin/report-links/{$reportLink->id}/notify-email")->assertOk();
Notification::assertSentTo($managers, ReportLinkNotification::class,
    fn ($n, $channels) => in_array('mail', $channels));
```
Also assert the inactive manager and the teacher were **not** notified (`assertNotSentTo`).

**`Feature/Manager/ReportLinkVisibilityTest.php`**
- manager `GET /api/manager/report-links` returns only `is_active` links.

**`Feature/Manager/NotificationInboxTest.php`**
- after a real notify, the manager `GET /api/manager/notifications` lists it with `read=false`;
- `GET /api/manager/notifications/unread-count` → `{ count: 1 }`;
- `POST /api/manager/notifications/{id}/read` flips it to read;
- `POST /api/manager/notifications/read-all` zeroes the unread count;
- a manager cannot see another manager's notifications.

---

## Definition of done / verification checklist

Backend (from `backend/`):
- [ ] `vendor/bin/pint` — formatted, no diffs (or `composer lint:fix`).
- [ ] `composer analyze` (PHPStan/Larastan) — no **new** errors introduced.
- [ ] `php artisan test` — all Pest tests pass (including the new ones).

Frontend (from repo root):
- [ ] `npm run build` succeeds (TypeScript clean).
- [ ] ESLint clean on the new/edited files.

Manual smoke test:
- [ ] Admin `/admin/report-links`: create, edit, delete a link; validation errors render inline per CLAUDE.md.
- [ ] Manager `/manager/report-links`: the active link appears; «فتح التقرير» opens the URL.
- [ ] Admin clicks **إرسال إشعار** → manager sees it in the header bell (unread badge) and at `/manager/notifications`; mark‑as‑read and mark‑all‑read work.
- [ ] Admin clicks **إرسال بريد إلكتروني** → mail is generated for active managers (check `storage/logs/laravel.log` with the `log` mailer).
- [ ] The pre‑existing analytics **Reports** pages/routes still work and were not modified.

## Constraints (do not violate)

1. **Do not** modify, rename, or break the existing analytics `ReportController`, `reports/*` routes, or `ReportsPage.tsx` files. This is a **separate** `ReportLink` feature.
2. Keep controllers thin; put logic in `app/Domain/Reports/Actions/*`. Use the `ApiResponse` trait.
3. Only notify **active managers** (`role = 'manager'`, `is_active = true`).
4. All new UI is Arabic + RTL and matches the existing look (AdminLayout/ManagerLayout, shadcn components, sonner toasts).
5. New routes go **inside** the existing `admin`/`manager` middleware groups (they already enforce `auth:sanctum` + `active` + `role:`).

### Optional (mention, don't do unless asked)

- To offload email under load, add `implements ShouldQueue` to `ReportLinkNotification` and run a queue worker / Horizon (already installed). Left off by default so notifications work without a running worker.
