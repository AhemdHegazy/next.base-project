# Claude Code Prompt — Admin can change any user's password (teacher / student / manager)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). Backend first, then the admin UI, then tests, then verify.
>
> Standalone. Pairs nicely with P3 (account emails) — it can optionally email the new password using the
> existing `TemporaryPasswordMail`.

---

## Goal

Let an **admin** set a new password for any teacher, student or manager from the admin Users screen —
a «تغيير كلمة المرور» action per user with a confirm field, and an optional "email it to the user".

## What exists (verified)

- `backend/app/Http/Controllers/Api/Admin/UserController.php` (admin `apiResource('users')`,
  middleware `['auth:sanctum','active','role:admin']`).
- `backend/app/Domain/Users/Actions/UpdateUser.php` (updates users) and `CreateUser.php` (hashes via
  `Hash::make`).
- `backend/app/Mail/TemporaryPasswordMail.php` (+ view `emails/admin/temporary-password.blade.php`) —
  ready to reuse to email a password.
- Frontend admin users screen `src/pages/admin/UsersPage.tsx`; the form/password components
  `src/components/form/FormPassword.tsx`, and the `CLAUDE.md` 422/`handleFormError`/`FieldError` pattern.

## Scope decisions (don't re‑ask)

- **New endpoint `POST /admin/users/{user}/password`** (dedicated, not folded into the user `update`, so
  it can't be triggered accidentally by profile edits and is easy to authorize/test).
- **A single‑purpose action `App\Domain\Users\Actions\SetUserPassword`** hashes + saves.
- **Target = teacher / student / manager.** Reject changing an admin's password through this endpoint
  (admins manage their own password via profile) → `422` if `user.role === 'admin'`. (Relax later if needed.)
- **Optional `notify` flag** → when true, email the new password with the existing `TemporaryPasswordMail`
  (best‑effort; never fail the request if mail throws).
- **Validation:** `password` required, `min:8`, `confirmed` (so the client sends `password_confirmation`).
- Arabic + RTL UI; sonner toasts; the exact `CLAUDE.md` form‑error pattern.

## BACKEND

### 1) Action — `backend/app/Domain/Users/Actions/SetUserPassword.php`

```php
<?php

namespace App\Domain\Users\Actions;

use App\Models\User;
use Illuminate\Support\Facades\Hash;

class SetUserPassword
{
    public function execute(User $user, string $password): User
    {
        $user->update(['password' => Hash::make($password)]);

        return $user;
    }
}
```

### 2) Form request — `backend/app/Http/Requests/Admin/SetUserPasswordRequest.php`

```php
<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class SetUserPasswordRequest extends FormRequest
{
    public function authorize(): bool { return true; } // route middleware already enforces role:admin

    public function rules(): array
    {
        return [
            'password' => 'required|string|min:8|confirmed',
            'notify'   => 'sometimes|boolean',
        ];
    }
}
```

### 3) Controller method — `UserController@setPassword`

```php
public function setPassword(SetUserPasswordRequest $request, User $user, SetUserPassword $action): JsonResponse
{
    abort_if($user->role === 'admin', 422, 'لا يمكن تغيير كلمة مرور مشرف من هنا.');

    $password = $request->validated()['password'];
    $action->execute($user, $password);

    if ($request->boolean('notify') && ! empty($user->email)) {
        try {
            \Illuminate\Support\Facades\Mail::to($user->email)
                ->send(new \App\Mail\TemporaryPasswordMail($password, $user->name));
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Password email failed', ['user' => $user->id, 'e' => $e->getMessage()]);
        }
    }

    return response()->json(['success' => true, 'data' => null, 'message' => 'تم تغيير كلمة المرور']);
}
```

Add `use App\Domain\Users\Actions\SetUserPassword;` and `use App\Http\Requests\Admin\SetUserPasswordRequest;`.

### 4) Route — `backend/routes/api.php` (admin group)

Add **above** `Route::apiResource('users', UserController::class);` (static path wins over the resource):

```php
Route::post('users/{user}/password', [UserController::class, 'setPassword']);
```

## FRONTEND (admin Users — `src/pages/admin/UsersPage.tsx`)

Follow `CLAUDE.md` exactly (sonner `toast`, `handleFormError`, `FieldError`, `clearFieldError`,
clear errors on dialog open).

### 1) API — `src/services/adminApiService.ts` (`adminApi.users`)

```ts
setPassword: async (id: number, d: { password: string; password_confirmation: string; notify?: boolean }) =>
  wrap(await laravelPost(`/admin/users/${id}/password`, d)),
```

### 2) Row action + dialog

- Add a `KeyRound` (lucide) row action «تغيير كلمة المرور» (hide/disable it when `row.role === 'admin'`).
- Open a `Dialog` with two `FormPassword` fields (كلمة المرور / تأكيد كلمة المرور) and a `Checkbox`
  «إرسال كلمة المرور بالبريد للمستخدم» (`notify`). State per the standard:
  ```tsx
  const [pwForm, setPwForm] = useState({ password: '', password_confirmation: '', notify: false });
  const [pwFieldErrors, setPwFieldErrors] = useState<Record<string, string>>({});
  const openPw = (u) => { setPwTarget(u); setPwForm({ password: '', password_confirmation: '', notify: false }); setPwFieldErrors({}); };
  ```
- Submit:
  ```tsx
  try {
    await adminApi.users.setPassword(pwTarget.id, pwForm);
    toast.success('تم تغيير كلمة المرور');
    setPwTarget(null);
  } catch (err) {
    console.error(err);
    handleFormError(err, setPwFieldErrors, 'فشل تغيير كلمة المرور');
  }
  ```
  Client‑side, block submit when `password !== password_confirmation` (set
  `pwFieldErrors.password_confirmation = 'كلمتا المرور غير متطابقتين'`) before calling the API. Render
  `<FieldError msg={pwFieldErrors.password} />` under each field per the convention.

## Tests (Pest) — `backend/tests/Feature/Admin/SetUserPasswordTest.php`

`uses(RefreshDatabase::class)`, admin `actingAs(...,'sanctum')`, `Mail::fake()`:

- `POST /api/admin/users/{teacher}/password` with matching `password`/`password_confirmation` → `assertOk`;
  then the teacher can `POST /api/auth/login` with the new password (or assert
  `Hash::check($new, $teacher->fresh()->password)`).
- `password` under 8 chars, or mismatched confirmation → `assertUnprocessable` with a `password` error.
- `notify:true` → `Mail::assertSent(TemporaryPasswordMail::class)` to that user; `notify:false` → none.
- Targeting an **admin** → `422`.
- Non‑admin (teacher) calling it → `assertForbidden`.

## Definition of done

- [ ] `php artisan test` green; `pint` clean; `composer analyze` no new errors.
- [ ] `npm run build` green; ESLint clean on changed files.
- [ ] Manual: as admin, change a student's/teacher's/manager's password → they can log in with it; the
      «إرسال بالبريد» option emails it; mismatched confirmation shows an inline error per `CLAUDE.md`.

## Constraints

1. Dedicated `POST /admin/users/{user}/password`, static route registered before the users resource.
2. `confirmed` validation (`password_confirmation` from the client); `min:8`.
3. Reject admin targets (`422`); route stays behind `role:admin`.
4. Emailing the password is optional + best‑effort (never fails the request).
5. `CLAUDE.md` form‑error pattern exactly (sonner, `handleFormError`, `FieldError`, clear on open).
