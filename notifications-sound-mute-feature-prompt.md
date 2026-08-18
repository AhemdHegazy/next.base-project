# Claude Code Prompt — Notification sound + 10s polling + unified "mute all sounds" (all roles)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It matches this project's exact conventions
> (Laravel 12 + Sanctum, React + Vite + TS, shadcn/ui, RTL Arabic). Do the backend first, then the
> frontend, then tests, then run the verification checklist.
>
> **UI is driven by the `/frontend-design` skill.** The visible surface here is small — a mute toggle
> in the notification‑bell popover header (and, optionally, on the profile pages) — but still invoke
> `/frontend-design` for its states (muted vs unmuted icon, tooltip, placement, dark‑mode parity, RTL).
> The behavioural contracts below (endpoint, context, polling, sound) are fixed.
>
> **Database safety (from `CLAUDE.md`, repeat in EVERY subagent dispatch):** never run
> `migrate:fresh|refresh|reset|rollback`, `db:wipe`, or bare `db:seed`; never pass `--env=testing`.
> Only `php artisan migrate` (additive) and `php artisan test` (Pest → disposable `baseproject_test`)
> are allowed. **The new `users.sound_muted` column MUST be `->nullable()`** (null = not muted). Verify
> the DB before any schema command:
> `php artisan tinker --execute="echo config('database.connections.mysql.database');"`.

---

## Goal

Give **every role** (student, teacher, manager, admin) an audible new‑notification cue, keep the bell's
unread badge fresh with **10‑second polling**, and let every user **mute all sounds** with a single toggle
whose choice is **saved to their account** (so it follows them across devices/browsers).

Concretely:

- When the user's unread notification count **rises** (any role, any notification type), play a short
  **notification sound** and update the badge — without needing to open the popover.
- The bell polls the cheap unread‑count endpoint **every 10 s** (today it is 60 s), paused when the tab is
  hidden.
- A **mute toggle** lives in the bell popover header. Because you are also adding chat sound, this is a
  **single "mute all sounds"** switch — it silences **both** notification and chat sounds — and it is
  **persisted server‑side** on the user record, loaded on login, and applied on every device.

This builds directly on the existing, already‑role‑agnostic `NotificationBell`. It does **not** add new
notification types or change any notification payload.

---

## Scope decisions (already decided — do NOT re‑ask)

1. **Mute is a per‑account, server‑saved preference** — a new nullable `users.sound_muted` column plus a tiny
   **role‑agnostic** `GET/PUT /me/sound` endpoint (mirrors the existing `tour/status` + `tour/seen` pattern,
   which already live in the shared `['auth:sanctum','active']` group with no role prefix). Not localStorage.
2. **One unified "mute all sounds" toggle** — a single source of truth (`SoundProvider` context) drives BOTH
   the notification sound AND the chat sound. The bell's mute toggle and the chat popover's mute toggle both
   call the same `setMuted`, and both sounds check the same flag before playing.
3. **Polling at 10 s**, paused when `document.visibilityState !== 'visible'`; interval cleared on unmount.
   No websockets/broadcasting.
4. **Sound fires on a *rise* in the server unread count** (compared to the previous poll), so marking things
   read never dings and a fresh login doesn't ding on the initial baseline.
5. **Distinct tones**: a brighter notification "ding" vs the chat "pop", both generated with the Web Audio API
   (no asset shipped; swappable for an mp3). Silent when muted.
6. **All four roles, one shared component.** `NotificationBell` is already wired for every role via `NOTI_API`,
   so touching it once covers student, teacher, manager, and admin.
7. **Additive only** — one nullable column, one shared route pair, new context/lib, and a minimal edit to
   `NotificationBell`. No existing notification response shape changes; `GenericNotification` is untouched.

---

## What already exists (verified — reuse, do NOT rebuild)

**Frontend**

- **`src/components/shared/NotificationBell.tsx`** — the single bell used by all roles. Already:
  - picks the API by role: `const NOTI_API = { student: studentApi.notifications, teacher: teacherApi.notifications, manager: managerApi.notifications, admin: adminApi.notifications }`;
  - `load()` fetches the list; badge is a `bg-destructive` pill (`unreadCount > 99 ? '99+' : unreadCount`);
  - **polls `api.unreadCount()` on a `window.setInterval(..., 60_000)`** and re‑fetches the list when the
    server count differs from a `unreadRef` (this is the interval to change to `10_000` and to hang the sound
    trigger on);
  - popover header row shows the title «الإشعارات» and a «تحديد الكل كمقروء» button — the mute toggle goes here.
- **Per‑role notification services** — `studentApi.notifications`, `teacherApi.notifications`,
  `managerApi.notifications`, `adminApi.notifications`, each with `list / unreadCount / markRead / markAllRead`.
  (No change needed; the bell already uses them.)
- **API client** — `@/integrations/laravel/client`: `laravelGet` / `laravelPut` (role‑agnostic calls for
  `/me/sound`), base URL `import.meta.env.VITE_LARAVEL_API_BASE_URL || '/api/v1'`, `LaravelApiError`.
- **`useAuth()`** — `@/contexts/AuthContext` → `user` (`user.id`, `user.role`). Used to know when to load the
  preference.
- **Provider nesting** — `src/App.tsx` renders `BrowserRouter > AuthProvider > UiConfigProvider >
  OnboardingProvider > Routes` (see the closing tags near the bottom). The new `SoundProvider` mounts **inside
  `AuthProvider`**, wrapping `UiConfigProvider`, so it can read `useAuth()` and call the API with a token.
- **`toast` from `sonner`** for the rare save‑failure toast (never `useToast`), per `CLAUDE.md`.

**Backend (Laravel 12 / PHP 8.2, Sanctum)**

- **Role‑agnostic authenticated route group** — `backend/routes/api.php` (~line 120):
  ```php
  Route::middleware(['auth:sanctum', 'active'])->group(function () {
      Route::get('tour/status', [TourController::class, 'status']);
      Route::post('tour/seen', [TourController::class, 'markSeen']);
  });
  ```
  **Add the two `/me/sound` routes to this exact group** — it is the correct, already‑used pattern for a
  preference every role shares.
- **`App\Http\Controllers\Api\TourController`** — the thin, role‑agnostic controller template to mirror for
  `PreferencesController`.
- **`App\Http\Traits\ApiResponse`** — `successResponse($data, ?$message, $status)` / `errorResponse(...)`. Use it.
- **`App\Models\User`** — `$fillable` currently ends with `'is_active'`; `casts()` includes
  `'is_active' => 'boolean'` and `'onboarding_tour_seen_at' => 'datetime'`. Add `sound_muted` to both.
- **Migrations** use date‑prefixed names (e.g. `2026_08_04_000001_...`). Columns added to existing tables are
  `->nullable()` (hard rule in `CLAUDE.md`).

---

## BACKEND

### 1) Migration — add `sound_muted` to `users` (nullable)

`backend/database/migrations/2026_08_05_000003_add_sound_muted_to_users_table.php`

```php
public function up(): void
{
    Schema::table('users', function (Blueprint $table) {
        // Nullable per CLAUDE.md. NULL is treated as "not muted" (cast to false in the app).
        $table->boolean('sound_muted')->nullable()->after('is_active');
    });
}

public function down(): void
{
    Schema::table('users', function (Blueprint $table) {
        $table->dropColumn('sound_muted');
    });
}
```

No backfill: existing rows stay `NULL`, which the `(bool)` cast reads as `false` (unmuted). Do not add a
schema‑level default and do not tighten to `NOT NULL`.

### 2) `App\Models\User`

- Add `'sound_muted'` to `$fillable` (after `'is_active'`).
- Add `'sound_muted' => 'boolean'` to the `casts()` array.

### 3) Controller — `App\Http\Controllers\Api\PreferencesController`

Role‑agnostic; mirror `TourController`'s style.

```php
<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PreferencesController extends Controller
{
    use ApiResponse;

    /** Current user's "mute all sounds" flag. NULL column → false. */
    public function showSound(Request $request): JsonResponse
    {
        return $this->successResponse(['muted' => (bool) $request->user()->sound_muted]);
    }

    /** Persist the mute flag for the current user (any role). */
    public function updateSound(Request $request): JsonResponse
    {
        $data = $request->validate(['muted' => ['required', 'boolean']]);
        $request->user()->update(['sound_muted' => $data['muted']]);

        return $this->successResponse(['muted' => (bool) $data['muted']], 'تم حفظ إعداد الصوت');
    }
}
```

### 4) Routes — `backend/routes/api.php`

Add the import near the other `Api\` controller imports:

```php
use App\Http\Controllers\Api\PreferencesController;
```

Add inside the **existing** `Route::middleware(['auth:sanctum', 'active'])->group(...)` that already holds the
tour routes (do not create a new group, do not add a role prefix):

```php
Route::get('me/sound', [PreferencesController::class, 'showSound']);
Route::put('me/sound', [PreferencesController::class, 'updateSound']);
```

These resolve to `/api/v1/me/sound` (same `/api/v1` base the SPA client uses).

---

## FRONTEND (React + TS, RTL Arabic) — build the toggle UI with `/frontend-design`

### 1) Shared audio primitives — `src/lib/app-sound.ts`

One shared `AudioContext`, a module‑level `muted` flag (so polling code can call `play*` freely and they
self‑gate), and two distinct tones. **No asset required.**

```ts
let ctx: AudioContext | null = null;
let unlocked = false;
let muted = false;

/** Kept in sync by SoundProvider so play* can early-return without prop-drilling. */
export function setMutedFlag(m: boolean) { muted = m; }
export function isMutedFlag() { return muted; }

/** Call once from the first user gesture; browsers block audio until then. */
export function unlockAudio() {
  if (unlocked) return;
  try {
    ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    unlocked = true;
  } catch { /* ignore */ }
}

function blip(from: number, to: number, duration = 0.26, gain = 0.22) {
  if (muted || !ctx) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(from, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + duration * 0.6);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + duration + 0.02);
  } catch { /* ignore */ }
}

/** Notifications: a brighter, higher "ding". */
export function playNotificationTone() { blip(880, 1240, 0.30, 0.22); }
/** Chat messages: a softer "pop". (Used by the chat feature — see the unified-mute note.) */
export function playChatTone() { blip(620, 840, 0.22, 0.20); }
```

> To ship real audio instead, drop `public/sounds/notification.mp3` and swap the body of `playNotificationTone`
> for `if (!muted) new Audio('/sounds/notification.mp3').play().catch(()=>{})`. The mute gate must stay.

### 2) Sound context — `src/contexts/SoundContext.tsx`

Single source of truth for the unified mute. Loads the server preference after auth, persists changes, unlocks
audio on first gesture, and exposes the play helpers.

```tsx
import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { toast } from 'sonner';
import { laravelGet, laravelPut } from '@/integrations/laravel/client';
import { useAuth } from '@/contexts/AuthContext';
import { unlockAudio, setMutedFlag, playNotificationTone, playChatTone } from '@/lib/app-sound';

interface SoundContextValue {
  muted: boolean;
  loaded: boolean;
  setMuted: (m: boolean) => void;
  toggle: () => void;
  playNotification: () => void;
  playChat: () => void;
}

const SoundContext = createContext<SoundContextValue | undefined>(undefined);

export function SoundProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [muted, setMutedState] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Load the account preference once we have an authenticated user.
  useEffect(() => {
    if (!user) { setLoaded(false); setMutedState(false); setMutedFlag(false); return; }
    let cancelled = false;
    laravelGet<{ muted: boolean }>('/me/sound')
      .then((d) => { if (!cancelled) { setMutedState(!!d.muted); setMutedFlag(!!d.muted); } })
      .catch(() => { /* default: unmuted */ })
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [user?.id]);

  // Unlock the shared AudioContext on the first interaction so polling can play sound afterwards.
  useEffect(() => {
    const onGesture = () => {
      unlockAudio();
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
    window.addEventListener('pointerdown', onGesture);
    window.addEventListener('keydown', onGesture);
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, []);

  const setMuted = useCallback((next: boolean) => {
    setMutedState(next);
    setMutedFlag(next);                       // gate play* immediately
    laravelPut('/me/sound', { muted: next }).catch((e) => {
      console.error(e);
      setMutedState(!next); setMutedFlag(!next); // revert on failure
      toast.error('تعذّر حفظ إعداد الصوت');
    });
  }, []);

  const toggle = useCallback(() => setMuted(!muted), [muted, setMuted]);

  return (
    <SoundContext.Provider value={{
      muted, loaded, setMuted, toggle,
      playNotification: playNotificationTone,
      playChat: playChatTone,
    }}>
      {children}
    </SoundContext.Provider>
  );
}

export function useSound() {
  const ctx = useContext(SoundContext);
  if (!ctx) throw new Error('useSound must be used within SoundProvider');
  return ctx;
}
```

### 3) Mount the provider — `src/App.tsx`

Wrap the existing `<UiConfigProvider>` with `<SoundProvider>`, immediately inside `<AuthProvider>`:

```tsx
<AuthProvider>
  <SoundProvider>
    <UiConfigProvider>
      <OnboardingProvider>
        {/* …existing Routes… */}
      </OnboardingProvider>
    </UiConfigProvider>
  </SoundProvider>
</AuthProvider>
```

Add `import { SoundProvider } from '@/contexts/SoundContext';` with the other context imports.

### 4) Edit the bell — `src/components/shared/NotificationBell.tsx`

Minimal, surgical changes (keep everything else — markup, `load`, optimistic mark‑read — identical):

1. Import the context: `import { useSound } from '@/contexts/SoundContext';` and inside the component:
   `const { muted, toggle, playNotification } = useSound();`
2. **Change the poll to 10 s and ding on a rise.** Replace the existing `unreadCount` polling effect body so it
   keeps its own record of the last *server* count (not the list‑derived one) and plays on an increase:
   ```ts
   const lastServerCount = useRef<number | null>(null);
   useEffect(() => {
     if (!api) return;
     const tick = async () => {
       if (document.visibilityState !== 'visible') return;   // pause when hidden
       try {
         const res = await api.unreadCount();
         const next = (res.data as unknown as { count: number })?.count ?? 0;
         const prev = lastServerCount.current;
         lastServerCount.current = next;
         if (prev !== null && next > prev) playNotification();  // rise only; never on baseline/mark-read
         if (next !== unreadRef.current) load();                // keep the existing list-refresh behaviour
       } catch (err) { console.error(err); }
     };
     const id = window.setInterval(tick, 10_000);              // was 60_000
     return () => window.clearInterval(id);
   }, [api, load, playNotification]);
   ```
   (`playNotification` self‑gates on `muted`, so no extra check is needed here.)
3. **Add the mute toggle to the popover header**, next to «تحديد الكل كمقروء». A ghost icon `Button` using
   `Volume2` (unmuted) / `VolumeX` (muted) from `lucide-react`, `onClick={toggle}`, `aria-label` and `title`
   «كتم كل الأصوات» / «تشغيل الأصوات». Let `/frontend-design` finalize placement + styling; keep it inside the
   existing header row so it reads as part of the bell.

> Because `NotificationBell` is the shared component for all four roles, these edits deliver the sound + 10 s
> polling + mute to student, teacher, manager, and admin at once.

### 5) Unified mute — how the chat feature plugs in (single source of truth)

This context is the **one** mute for the whole app. The chat feature (the separate chat prompt) must **not** keep
its own mute:

- Delete/replace the standalone `src/lib/chat-sound.ts` mute (`isChatMuted` / `setChatMuted` / `useChatMuted`).
- The chat's incoming‑message ding becomes `useSound().playChat()` (or import `playChatTone` — it self‑gates on
  the same flag).
- The chat popover's mute button calls `useSound().toggle()`.

So there is exactly one server‑saved flag; muting from the bell also mutes chat, and vice‑versa. If you have not
built chat yet, wire its sound/mute to `useSound()` when you do (instead of the localStorage approach shown in
the chat prompt).

### 6) Optional — expose the toggle on the profile pages too

Each role has a `ProfilePage` (`src/pages/{student,teacher,manager,admin}/ProfilePage.tsx`). Optionally add a
small «كتم كل الأصوات» switch there bound to `useSound()`, so users find it in settings as well as the bell. Not
required for done; do it if `/frontend-design` suggests a settings home for it.

---

## Tests

**Backend (Pest) — `php artisan test` (disposable `baseproject_test`).**
`backend/tests/Feature/SoundPreferenceTest.php` (`uses(RefreshDatabase::class)`):

- Authenticated user → `GET /api/me/sound` → **200**, `data.muted === false` when the column is `NULL`.
- `PUT /api/me/sound` `{ muted: true }` → **200**, `data.muted === true`; the `users.sound_muted` column is `1`;
  a follow‑up `GET` returns `true`.
- `PUT` with a non‑boolean `muted` → **422**.
- Unauthenticated `GET /api/me/sound` → **401**.
- **Role‑agnostic:** repeat the get/set happy path with a student, teacher, manager, and admin token — all succeed
  (there is no `role:` middleware on these routes).

**Frontend**

- `npm run build` clean; ESLint clean on changed files.
- Manual smoke below.

---

## Definition of done / verification checklist

Backend (from `backend/`):
- [ ] `php artisan migrate` adds the nullable `users.sound_muted` column (no destructive commands).
- [ ] `php artisan test` green (incl. `SoundPreferenceTest`). `vendor/bin/pint` clean; `composer analyze` no new
      errors.
- [ ] `GET/PUT /me/sound` live in the shared `['auth:sanctum','active']` group (no role prefix); every role can
      read and write its own flag.

Frontend (repo root):
- [ ] `npm run build` succeeds; ESLint clean on changed files.
- [ ] `SoundProvider` is mounted inside `AuthProvider`; `NotificationBell` polls at 10 s and shows the mute toggle.
- [ ] `/frontend-design` skill was used for the toggle UI.

Manual smoke (repeat as each role — student, teacher, manager, admin):
- [ ] With sound on, trigger a notification for the user (e.g. tinker:
      `User::find(id)->notify(new \App\Notifications\GenericNotification('test','مرحبا','رسالة'))`). Within ~10 s the
      badge increments **and the sound plays** — without opening the popover.
- [ ] Marking all read does **not** play a sound; a fresh login does **not** ding on the first poll.
- [ ] Toggle mute in the bell → the next notification is silent; the badge still updates. Reload the page (or log in
      on another browser) → the mute state is **remembered** (server‑saved).
- [ ] Un‑mute → sound returns. If chat is built, the same toggle silences/enables chat sounds too (one flag).

---

## Constraints (do not violate)

1. **Additive only** — one **nullable** `users.sound_muted` column, one shared route pair, new context/lib, and a
   minimal `NotificationBell` edit. No existing notification payloads or endpoints change; `GenericNotification`
   and the notifications services are untouched.
2. **Server‑saved, role‑agnostic preference** — `GET/PUT /me/sound` in the shared `['auth:sanctum','active']`
   group (the tour‑routes group); loaded via `SoundProvider` after auth; persisted on change.
3. **One unified mute** — `SoundProvider`/`useSound()` is the single source of truth for BOTH notification and chat
   sound. Do not reintroduce a separate chat mute or a localStorage mute.
4. **Sound on a rise only** — compare against the previous *server* unread count; never ding on baseline or on
   mark‑read. All sounds silent when muted.
5. **Polling at 10 s**, paused when the tab is hidden, interval cleared on unmount. No websockets.
6. **Follow `CLAUDE.md`** — new column `->nullable()`; `sonner` toasts (never `useToast`); Arabic + RTL; data via
   `@/integrations/laravel/client`; `ApiResponse` envelope on the backend.
7. **UI via `/frontend-design`** — the skill owns the mute toggle's visual states; the contracts above are fixed.
```
