# Claude Code Prompt — Account emails (welcome/credentials) + per‑row & bulk "send email"

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). Backend first, then the admin UI, then tests, then verify.
>
> Independent of the notification prompts — this is **email only**. Can run on its own branch.

---

## Goal

Two things:

1. **On account creation** (admin creates a teacher / student / manager), automatically **email the
   new user** a welcome + how to sign in (and their password when we have it in plaintext).
2. **A manual "send email" action** in the admin Users screen: a **mail icon per row** to (re)send the
   welcome email to one user, and a **bulk "إرسال بريد" button** to send it to several selected users
   at once.

## What exists (verified)

- `backend/app/Domain/Users/Actions/CreateUser.php` — hashes `data['password']` and `User::create`s.
- `backend/app/Http/Controllers/Api/Admin/UserController.php` — `store(StoreUserRequest, CreateUser)`.
- `backend/app/Mail/TemporaryPasswordMail.php` (+ view `emails/admin/temporary-password.blade.php`) and
  `resources/views/emails/welcome.blade.php` — existing mailables/views to mirror. **Do not repurpose the
  existing `welcome.blade.php`** (it may be used by registration); make a new view.
- Mail transport is configured (OTP + reset emails already send). `QUEUE_CONNECTION` defaults to `sync`.

## Scope decisions (don't re‑ask)

- **New mailable `App\Mail\WelcomeAccountMail`** + new view `resources/views/emails/account/welcome.blade.php`
  (RTL Arabic). It shows the user's name, role (Arabic), login URL and email; it shows a **password only
  when one is passed in** (the creation path has the admin‑typed plaintext; resend/bulk do not).
- **Creation email is non‑optional but non‑fatal:** if `store` succeeds but mail throws, the user is
  still created (log + swallow). Send with the plaintext password from the request when present; if the
  create payload has **no** password, generate a temporary one, set it, and email that (so the account is
  usable). Detect which by checking `$request->validated()`.
- **Resend / bulk = welcome WITHOUT a password** (we never store plaintext). The email tells them to use
  «نسيت كلمة المرور» if needed. (Setting a brand‑new password belongs to the admin‑password feature, P9 —
  cross‑reference it, don't duplicate it here.)
- **Login URL** comes from `config('app.frontend_url')` → add a `frontend_url` key to `config/app.php`
  reading `env('FRONTEND_URL', env('APP_URL'))`. Point the button at `${frontend_url}/login`.
- Endpoints live in the existing **admin** group; bulk takes `user_ids: int[]` and **chunks + queues**.

## BACKEND

### 1) Config — `backend/config/app.php`

Add (near the other keys) so mails can link back to the SPA:

```php
'frontend_url' => env('FRONTEND_URL', env('APP_URL', 'http://localhost')),
```

### 2) Mailable — `backend/app/Mail/WelcomeAccountMail.php`

```php
<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class WelcomeAccountMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public User $user,
        public ?string $plainPassword = null,
    ) {}

    public function build()
    {
        $roleLabel = [
            'student' => 'طالب', 'teacher' => 'ميسر',
            'manager' => 'مدير', 'admin' => 'مشرف',
        ][$this->user->role] ?? 'مستخدم';

        return $this->subject('مرحباً بك في منصة رحلة المؤثر المهاري')
            ->view('emails.account.welcome', [
                'name'         => $this->user->name,
                'email'        => $this->user->email,
                'roleLabel'    => $roleLabel,
                'plainPassword'=> $this->plainPassword,
                'loginUrl'     => rtrim(config('app.frontend_url'), '/').'/login',
            ]);
    }
}
```

### 3) View — `resources/views/emails/account/welcome.blade.php`

Mirror the structure/inline‑CSS of `resources/views/emails/admin/temporary-password.blade.php` (RTL,
`dir="rtl"`, Arabic). Include: greeting «مرحباً {{ $name }}», one line «تم إنشاء حساب {{ $roleLabel }} لك على
منصة رحلة المؤثر المهاري.», the email as username, a password block **only** `@if($plainPassword)`, a
prominent «تسجيل الدخول» button linking to `$loginUrl`, and (when no password) a note «لتعيين كلمة المرور
استخدم رابط "نسيت كلمة المرور" في صفحة الدخول.»

### 4) A small action — `backend/app/Domain/Users/Actions/SendWelcomeEmail.php`

Keeps controllers thin and centralises the try/catch:

```php
<?php

namespace App\Domain\Users\Actions;

use App\Mail\WelcomeAccountMail;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class SendWelcomeEmail
{
    public function execute(User $user, ?string $plainPassword = null): bool
    {
        if (empty($user->email)) return false;

        try {
            Mail::to($user->email)->send(new WelcomeAccountMail($user, $plainPassword));
            return true;
        } catch (\Throwable $e) {
            Log::warning('Welcome email failed', ['user' => $user->id, 'e' => $e->getMessage()]);
            return false;
        }
    }
}
```

### 5) Send on creation — `UserController@store`

```php
public function store(StoreUserRequest $request, CreateUser $action, SendWelcomeEmail $welcome): JsonResponse
{
    $data  = $request->validated();
    $plain = $data['password'] ?? \Illuminate\Support\Str::password(10);
    $data['password'] = $plain;                 // CreateUser hashes it

    $user = $action->execute($data);
    $user->load(['area', 'department', 'school']);

    $welcome->execute($user, $plain);           // email the just-set credentials

    return response()->json(['success' => true, 'data' => new UserResource($user)], 201);
}
```

Add `use App\Domain\Users\Actions\SendWelcomeEmail;` (and `use Illuminate\Support\Str;` if not present).
If `StoreUserRequest` currently marks `password` `required`, this still works; if it's optional the
`Str::password(10)` fallback keeps the account usable.

### 6) Resend + bulk endpoints — `UserController`

```php
public function sendEmail(User $user, SendWelcomeEmail $welcome): JsonResponse
{
    $ok = $welcome->execute($user);   // no password on resend
    return response()->json(['success' => $ok, 'data' => null, 'message' => $ok ? 'تم إرسال البريد' : 'تعذر إرسال البريد']);
}

public function sendEmailsBulk(Request $request, SendWelcomeEmail $welcome): JsonResponse
{
    $ids = $request->validate(['user_ids' => 'required|array|min:1', 'user_ids.*' => 'integer|exists:users,id'])['user_ids'];

    $sent = 0;
    User::whereIn('id', $ids)->whereNotNull('email')->chunkById(100, function ($users) use ($welcome, &$sent) {
        foreach ($users as $u) { if ($welcome->execute($u)) $sent++; }
    });

    return response()->json(['success' => true, 'data' => ['sent' => $sent], 'message' => "تم إرسال $sent بريد"]);
}
```

> With `QUEUE_CONNECTION=sync` these send inline; a large bulk send is slow but correct. Note in
> `AUTOMATION_LOG` that a queue worker (`php artisan queue:work`) makes bulk async if desired
> (switch `Mail::to()->send` → `->queue` in the action when a worker exists).

### 7) Routes — `backend/routes/api.php` (admin group)

Add **above** `Route::apiResource('users', UserController::class);` so the static path wins:

```php
Route::post('users/send-emails-bulk',   [UserController::class, 'sendEmailsBulk']);
Route::post('users/{user}/send-email',  [UserController::class, 'sendEmail']);
```

## FRONTEND (admin Users screen — `src/pages/admin/UsersPage.tsx`)

Follow `CLAUDE.md` (sonner toasts). Add to `adminApi.users` in `src/services/adminApiService.ts`:

```ts
sendEmail: async (id: number) => wrap(await laravelPost(`/admin/users/${id}/send-email`)),
sendEmailsBulk: async (userIds: number[]) => wrap(await laravelPost('/admin/users/send-emails-bulk', { user_ids: userIds })),
```

1. **Per‑row mail icon:** in the row actions (next to edit/activate), add a `Mail` lucide icon button
   «إرسال بريد ترحيبي». On click → `await adminApi.users.sendEmail(row.id)` then
   `toast.success('تم إرسال البريد')` / `toast.error('تعذر إرسال البريد')`. Disable it when `!row.email`.
2. **Bulk select + action bar:** add a leading checkbox column (a header "select all visible" + per‑row
   `Checkbox`), tracking `const [selected, setSelected] = useState<Set<number>>(new Set())`. When
   `selected.size > 0`, show a toolbar button «إرسال بريد للمحددين ({n})» →
   `await adminApi.users.sendEmailsBulk([...selected])`, then toast the returned `sent` count and clear
   the selection. Reuse the shadcn `Checkbox` (`@/components/ui/checkbox`, already in the repo).
   - If `UsersPage` uses the shared `useAdminTable`/`TableControls`, keep selection local to the page
     (a `Set` of ids) and reset it whenever the page/filter changes.

## Tests (Pest) — `backend/tests/Feature/Admin/AccountEmailTest.php`

`uses(RefreshDatabase::class)`, `Mail::fake()`, admin `actingAs(...,'sanctum')`:

- `POST /api/admin/users` creating a teacher → `assertCreated`; `Mail::assertSent(WelcomeAccountMail::class)`
  addressed to the new user, and (when a password was posted) the mailable's `plainPassword` is set.
- `POST /api/admin/users/{user}/send-email` → `assertOk`; `Mail::assertSent(WelcomeAccountMail::class, 1)`
  with `plainPassword === null`.
- `POST /api/admin/users/send-emails-bulk` with two ids → `assertOk`, `data.sent === 2`,
  `Mail::assertSent(WelcomeAccountMail::class, 2)`.
- A user with a null email is skipped by bulk (no throw).
- Non‑admin (teacher) hitting any of these → `assertForbidden`.

## Definition of done

- [ ] `php artisan test` green; `pint` clean; `composer analyze` no new errors.
- [ ] `npm run build` succeeds; ESLint clean on changed files.
- [ ] Manual: create a user with a real email → they receive a welcome email with a working «تسجيل الدخول»
      link (check `storage/logs` or Mailtrap/log driver). The row mail icon resends; selecting several rows
      and clicking «إرسال بريد للمحددين» reports the sent count.

## Constraints

1. Account creation must succeed even if the email fails (log + continue).
2. Never email a stored plaintext password on resend/bulk (we don't have one) — welcome only.
3. New mailable + new `emails/account/welcome.blade.php`; don't repurpose the existing `welcome.blade.php`.
4. Static bulk route registered before the `{user}` resource route.
5. All email + UI copy Arabic + RTL; sonner toasts per `CLAUDE.md`.
