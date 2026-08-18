# Guest Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship one Arabic guest content page (title, description, image) editable from admin with live preview, viewable publicly at `/guest` with fixed site branding.

**Architecture:** Singleton `guest_pages` row (`GuestPage::current()`). Public `GET /api/v1/public/guest-page` and admin `GET`/`PUT` (multipart via POST + `_method=PUT`). Shared React `GuestPageView` powers both `/guest` and the admin live preview so layout cannot drift.

**Tech Stack:** Laravel 11 + Pest, React 18 + TypeScript + Vite + Tailwind + shadcn/ui, `laravelGet` / `laravelUpload`, sonner toasts.

**Spec:** `docs/superpowers/specs/2026-08-12-guest-page-design.md`

---

## Global Constraints

- Toasts: `import { toast } from 'sonner'` only. Forms: `handleFormError` + `FieldError` + `cn(...border-destructive)`.
- New DB columns always `->nullable()`. Never `migrate:fresh` / `--env=testing`. Tests only via `php artisan test` from `backend/` (hits `baseproject_test`).
- Dev migration: `php artisan migrate` (additive only). Verify DB first if unsure: `php artisan tinker --execute="echo config('database.connections.mysql.database');"`
- Branding fixed: logo `/branding/logo.png`, site name `رحلة المعرفة بمهارات المستقبل`, colors teal `#38a093` / navy `#244450`.
- Arabic-only copy and fields. No English fields, no publish flag, no multi-page.
- Multipart updates use `POST` + `_method=PUT` (PHP does not parse multipart on real PUT), matching partners.

---

## File map

| Path | Role |
|------|------|
| `backend/database/migrations/2026_08_12_000001_create_guest_pages_table.php` | Schema |
| `backend/app/Models/GuestPage.php` | Singleton model |
| `backend/app/Domain/GuestPage/Actions/UpdateGuestPage.php` | Persist fields + image |
| `backend/app/Http/Resources/GuestPageResource.php` | API shape |
| `backend/app/Http/Requests/Admin/UpdateGuestPageRequest.php` | Validation |
| `backend/app/Http/Controllers/Api/Public/GuestPageController.php` | Public show |
| `backend/app/Http/Controllers/Api/Admin/GuestPageController.php` | Admin show/update |
| `backend/routes/api.php` | Wire routes |
| `backend/tests/Feature/GuestPageTest.php` | Feature coverage |
| `src/components/guest/GuestPageView.tsx` | Shared presentational layout |
| `src/pages/public/GuestPage.tsx` | Public route page |
| `src/pages/admin/GuestPageEditorPage.tsx` | Admin form + live preview |
| `src/services/adminApiService.ts` | `adminApi.guestPage` |
| `src/App.tsx` | `/guest` + `/admin/guest-page` routes |
| `src/components/admin/AdminLayout.tsx` | Sidebar nav item |

---

### Task 1: Backend data layer + failing feature tests

**Files:**
- Create: migration, `GuestPage` model, `GuestPageResource`, `UpdateGuestPage` action, `GuestPageTest.php`
- Modify: none yet (routes in Task 2)

**Interfaces:**
- Produces: `GuestPage::current(): self`, `GuestPage::IMAGE_DISK = 'public'`, `GuestPage::IMAGE_DIR = 'guest-page'`
- Produces: `GuestPageResource` → `{ title_ar, description_ar, image_url }`
- Produces: `UpdateGuestPage::execute(GuestPage $page, array $data, ?UploadedFile $image = null, bool $removeImage = false): GuestPage`

- [ ] **Step 1: Write the feature test file**

Create `backend/tests/Feature/GuestPageTest.php`:

```php
<?php

use App\Models\GuestPage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
});

test('public guest page returns empty singleton payload without auth', function () {
    $this->getJson('/api/v1/public/guest-page')
        ->assertOk()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.title_ar', null)
        ->assertJsonPath('data.description_ar', null)
        ->assertJsonPath('data.image_url', null);
});

test('admin can update guest page text fields', function () {
    $this->actingAs($this->admin, 'sanctum');

    $this->putJson('/api/v1/admin/guest-page', [
        'title_ar'       => 'مرحباً بالضيف',
        'description_ar' => 'وصف قصير للصفحة',
    ])->assertOk()
        ->assertJsonPath('data.title_ar', 'مرحباً بالضيف')
        ->assertJsonPath('data.description_ar', 'وصف قصير للصفحة');

    expect(GuestPage::current()->title_ar)->toBe('مرحباً بالضيف');
});

test('admin can upload and remove guest page image', function () {
    Storage::fake('public');
    $this->actingAs($this->admin, 'sanctum');

    $this->post('/api/v1/admin/guest-page', [
        '_method'        => 'PUT',
        'title_ar'       => 'عنوان',
        'description_ar' => 'وصف',
        'image'          => UploadedFile::fake()->image('hero.png'),
    ])->assertOk();

    $page = GuestPage::current();
    expect($page->image_path)->not->toBeNull();
    Storage::disk('public')->assertExists($page->image_path);

    $url = $this->getJson('/api/v1/public/guest-page')->assertOk()->json('data.image_url');
    expect($url)->not->toBeNull();

    $this->post('/api/v1/admin/guest-page', [
        '_method'      => 'PUT',
        'title_ar'     => 'عنوان',
        'remove_image' => '1',
    ])->assertOk()
        ->assertJsonPath('data.image_url', null);

    Storage::disk('public')->assertMissing($page->image_path);
});

test('guest page admin endpoints require admin role', function () {
    $this->getJson('/api/v1/admin/guest-page')->assertUnauthorized();

    $this->actingAs(User::factory()->teacher()->create(), 'sanctum');
    $this->getJson('/api/v1/admin/guest-page')->assertForbidden();
    $this->putJson('/api/v1/admin/guest-page', ['title_ar' => 'x'])->assertForbidden();
});
```

- [ ] **Step 2: Run tests — expect FAIL (missing route/model)**

```bash
cd backend
php artisan test --filter=GuestPageTest
```

Expected: FAIL (404 / class not found).

- [ ] **Step 3: Migration + model**

`backend/database/migrations/2026_08_12_000001_create_guest_pages_table.php`:

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('guest_pages', function (Blueprint $table) {
            $table->id();
            $table->string('title_ar')->nullable();
            $table->text('description_ar')->nullable();
            $table->string('image_path')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('guest_pages');
    }
};
```

`backend/app/Models/GuestPage.php`:

```php
<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GuestPage extends Model
{
    public const IMAGE_DISK = 'public';

    public const IMAGE_DIR = 'guest-page';

    protected $fillable = [
        'title_ar',
        'description_ar',
        'image_path',
    ];

    public static function current(): self
    {
        return static::firstOrCreate([]);
    }
}
```

- [ ] **Step 4: Resource + Update action**

`backend/app/Http/Resources/GuestPageResource.php`:

```php
<?php

namespace App\Http\Resources;

use App\Models\GuestPage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class GuestPageResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'title_ar'       => $this->title_ar,
            'description_ar' => $this->description_ar,
            'image_url'      => self::imageUrl($this->image_path),
        ];
    }

    public static function imageUrl(?string $path): ?string
    {
        if (blank($path)) {
            return null;
        }

        return Storage::disk(GuestPage::IMAGE_DISK)->url($path);
    }
}
```

`backend/app/Domain/GuestPage/Actions/UpdateGuestPage.php`:

```php
<?php

namespace App\Domain\GuestPage\Actions;

use App\Models\GuestPage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class UpdateGuestPage
{
    public function execute(
        GuestPage $page,
        array $data,
        ?UploadedFile $image = null,
        bool $removeImage = false,
    ): GuestPage {
        if ($image) {
            $previous = $page->image_path;
            $data['image_path'] = $image->store(GuestPage::IMAGE_DIR, GuestPage::IMAGE_DISK);
            if (filled($previous)) {
                Storage::disk(GuestPage::IMAGE_DISK)->delete($previous);
            }
        } elseif ($removeImage) {
            $previous = $page->image_path;
            $data['image_path'] = null;
            if (filled($previous)) {
                Storage::disk(GuestPage::IMAGE_DISK)->delete($previous);
            }
        }

        $page->update($data);

        return $page->fresh();
    }
}
```

- [ ] **Step 5: Commit data layer (tests still fail without routes — OK to commit after Task 2 if preferred; otherwise commit model/migration/resource/action only)**

```bash
git add backend/database/migrations/2026_08_12_000001_create_guest_pages_table.php \
  backend/app/Models/GuestPage.php \
  backend/app/Http/Resources/GuestPageResource.php \
  backend/app/Domain/GuestPage/Actions/UpdateGuestPage.php \
  backend/tests/Feature/GuestPageTest.php
git commit -m "feat(guest-page): add model, migration, and feature tests"
```

---

### Task 2: Controllers, FormRequest, routes — make tests pass

**Files:**
- Create: `UpdateGuestPageRequest`, `Api\Public\GuestPageController`, `Api\Admin\GuestPageController`
- Modify: `backend/routes/api.php`

**Interfaces:**
- Consumes: Task 1 model/resource/action
- Produces: `GET /api/v1/public/guest-page`, `GET|PUT /api/v1/admin/guest-page`

- [ ] **Step 1: FormRequest**

`backend/app/Http/Requests/Admin/UpdateGuestPageRequest.php`:

```php
<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateGuestPageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'title_ar'       => 'nullable|string|max:255',
            'description_ar' => 'nullable|string|max:5000',
            'image'          => 'sometimes|file|mimes:png,jpg,jpeg,webp|max:5120',
            'remove_image'   => 'sometimes|boolean',
        ];
    }

    public function attributes(): array
    {
        return [
            'title_ar'       => 'العنوان',
            'description_ar' => 'الوصف',
            'image'          => 'الصورة',
        ];
    }
}
```

- [ ] **Step 2: Controllers**

`backend/app/Http/Controllers/Api/Public/GuestPageController.php`:

```php
<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\GuestPageResource;
use App\Models\GuestPage;
use Illuminate\Http\JsonResponse;

class GuestPageController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => new GuestPageResource(GuestPage::current()),
        ]);
    }
}
```

`backend/app/Http/Controllers/Api/Admin/GuestPageController.php`:

```php
<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\GuestPage\Actions\UpdateGuestPage;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateGuestPageRequest;
use App\Http\Resources\GuestPageResource;
use App\Models\GuestPage;
use Illuminate\Http\JsonResponse;

class GuestPageController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => new GuestPageResource(GuestPage::current()),
        ]);
    }

    public function update(UpdateGuestPageRequest $request, UpdateGuestPage $action): JsonResponse
    {
        $validated = $request->validated();
        $removeImage = $request->boolean('remove_image');

        $fields = collect($validated)->only(['title_ar', 'description_ar'])->all();

        $page = $action->execute(
            GuestPage::current(),
            $fields,
            $request->file('image'),
            $removeImage,
        );

        return response()->json([
            'success' => true,
            'data'    => new GuestPageResource($page),
        ]);
    }
}
```

- [ ] **Step 3: Routes in `backend/routes/api.php`**

Near other public routes (with LandingController imports):

```php
use App\Http\Controllers\Api\Public\GuestPageController as PublicGuestPageController;
use App\Http\Controllers\Api\Admin\GuestPageController as AdminGuestPageController;
```

Public group:

```php
Route::get('/public/guest-page', [PublicGuestPageController::class, 'show']);
```

Inside `Route::prefix('admin')->middleware(['auth:sanctum', 'active', 'role:admin'])`:

```php
Route::get('guest-page', [AdminGuestPageController::class, 'show']);
Route::put('guest-page', [AdminGuestPageController::class, 'update']);
```

(Laravel’s method spoofing makes `POST … + _method=PUT` hit the `put` route.)

- [ ] **Step 4: Run migration on test DB via Pest, then run tests**

```bash
cd backend
php artisan test --filter=GuestPageTest
```

Expected: all 4 tests PASS. (`RefreshDatabase` runs the new migration on `baseproject_test` only.)

Optionally apply to dev (after verifying DB name):

```bash
php artisan tinker --execute="echo config('database.connections.mysql.database');"
php artisan migrate
```

- [ ] **Step 5: Commit**

```bash
git add backend/app/Http/Requests/Admin/UpdateGuestPageRequest.php \
  backend/app/Http/Controllers/Api/Public/GuestPageController.php \
  backend/app/Http/Controllers/Api/Admin/GuestPageController.php \
  backend/routes/api.php \
  backend/database/migrations/2026_08_12_000001_create_guest_pages_table.php \
  backend/app/Models/GuestPage.php \
  backend/app/Http/Resources/GuestPageResource.php \
  backend/app/Domain/GuestPage/Actions/UpdateGuestPage.php \
  backend/tests/Feature/GuestPageTest.php
git commit -m "feat(guest-page): public and admin guest-page API"
```

---

### Task 3: Shared `GuestPageView` + public `/guest` page

**Files:**
- Create: `src/components/guest/GuestPageView.tsx`, `src/pages/public/GuestPage.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Produces: `GuestPageViewProps { title: string | null; description: string | null; imageUrl: string | null; preview?: boolean }`
- Consumes: `GET /api/v1/public/guest-page` via `laravelGet`

- [ ] **Step 1: Shared view component**

`src/components/guest/GuestPageView.tsx`:

```tsx
import { cn } from '@/lib/utils';

export const GUEST_SITE_NAME = 'رحلة المعرفة بمهارات المستقبل';
export const GUEST_LOGO_SRC = '/branding/logo.png';

export interface GuestPageViewProps {
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  /** When true, fills a framed preview panel instead of the full viewport. */
  preview?: boolean;
  className?: string;
}

export function GuestPageView({
  title,
  description,
  imageUrl,
  preview = false,
  className,
}: GuestPageViewProps) {
  return (
    <div
      dir="rtl"
      className={cn(
        'flex flex-col bg-gradient-to-b from-[#f7faf9] to-white text-[#244450]',
        preview ? 'h-full min-h-[420px] rounded-xl border overflow-hidden' : 'min-h-screen',
        className,
      )}
    >
      <header className="flex items-center justify-center gap-3 px-6 py-5 border-b border-[#38a093]/20">
        <img src={GUEST_LOGO_SRC} alt={GUEST_SITE_NAME} className="h-12 object-contain" />
        <span className="text-lg font-bold tracking-tight">{GUEST_SITE_NAME}</span>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-10 text-center max-w-2xl mx-auto w-full">
        {title ? (
          <h1 className="text-3xl sm:text-4xl font-bold leading-relaxed text-[#244450]">{title}</h1>
        ) : null}
        {description ? (
          <p className="text-base sm:text-lg leading-relaxed text-[#244450]/80 whitespace-pre-wrap">{description}</p>
        ) : null}
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={title ?? ''}
            className="mt-2 max-h-[min(50vh,420px)] w-full max-w-lg object-contain rounded-lg"
          />
        ) : null}
      </main>
    </div>
  );
}
```

- [ ] **Step 2: Public page**

`src/pages/public/GuestPage.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { SEO } from '@/components/SEO';
import { GuestPageView, GUEST_SITE_NAME } from '@/components/guest/GuestPageView';
import { laravelGet } from '@/integrations/laravel/client';

interface GuestPageData {
  title_ar: string | null;
  description_ar: string | null;
  image_url: string | null;
}

export default function GuestPage() {
  const [data, setData] = useState<GuestPageData | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await laravelGet<{ data: GuestPageData }>('/public/guest-page');
        if (!cancelled) setData(res.data);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setData({ title_ar: null, description_ar: null, image_url: null });
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <>
      <SEO title={data?.title_ar ?? GUEST_SITE_NAME} description={data?.description_ar ?? undefined} />
      <GuestPageView
        title={data?.title_ar ?? null}
        description={data?.description_ar ?? null}
        imageUrl={data?.image_url ?? null}
      />
    </>
  );
}
```

Note: confirm `laravelGet` return shape in `src/integrations/laravel/client.ts` — if it already unwraps `{ success, data }`, adjust to `const res = await laravelGet<GuestPageData>(...)` and `setData(res)` / `setData(res.data)` to match existing call sites (e.g. LandingPage).

- [ ] **Step 3: Route in `App.tsx`**

Import and add next to other public routes:

```tsx
import GuestPage from './pages/public/GuestPage';
// ...
<Route path="/guest" element={<GuestPage />} />
```

- [ ] **Step 4: Smoke-check in browser** — open `/guest`; branding visible even when empty.

- [ ] **Step 5: Commit**

```bash
git add src/components/guest/GuestPageView.tsx src/pages/public/GuestPage.tsx src/App.tsx
git commit -m "feat(guest-page): public /guest page with shared view"
```

---

### Task 4: Admin editor with live preview

**Files:**
- Create: `src/pages/admin/GuestPageEditorPage.tsx`
- Modify: `src/services/adminApiService.ts`, `src/App.tsx`, `src/components/admin/AdminLayout.tsx`

**Interfaces:**
- Produces: `adminApi.guestPage.get()`, `adminApi.guestPage.update(formData: FormData)`
- Preview feeds `GuestPageView` from local form state (including `URL.createObjectURL` for unsaved file)

- [ ] **Step 1: API helpers in `adminApiService.ts`**

Near partners helpers:

```ts
guestPage: {
  get: async () =>
    wrap(await laravelGet<{ title_ar: string | null; description_ar: string | null; image_url: string | null }>('/admin/guest-page')),
  update: async (formData: FormData) => {
    formData.append('_method', 'PUT');
    return wrap(await laravelUpload<{ title_ar: string | null; description_ar: string | null; image_url: string | null }>('/admin/guest-page', formData));
  },
},
```

Match the existing `wrap` / return typing used by `partners` (if `wrap` returns `data` only, callers use that).

- [ ] **Step 2: Admin page**

`src/pages/admin/GuestPageEditorPage.tsx` — essential structure:

```tsx
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Save, Trash2 } from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { GuestPageView } from '@/components/guest/GuestPageView';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { adminApi } from '@/services/adminApiService';

export default function GuestPageEditorPage() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [savedImageUrl, setSavedImageUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (f: string) =>
    setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const localPreviewUrl = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );

  useEffect(() => {
    return () => { if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl); };
  }, [localPreviewUrl]);

  const previewImageUrl = removeImage
    ? null
    : (localPreviewUrl ?? savedImageUrl);

  useEffect(() => {
    (async () => {
      try {
        const data = await adminApi.guestPage.get();
        setTitle(data.title_ar ?? '');
        setDescription(data.description_ar ?? '');
        setSavedImageUrl(data.image_url);
      } catch (err) {
        console.error(err);
        toast.error('فشل تحميل صفحة الضيف');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const onSave = async () => {
    setSaving(true);
    setFieldErrors({});
    try {
      const fd = new FormData();
      fd.append('title_ar', title);
      fd.append('description_ar', description);
      if (file) fd.append('image', file);
      if (removeImage) fd.append('remove_image', '1');
      const data = await adminApi.guestPage.update(fd);
      setTitle(data.title_ar ?? '');
      setDescription(data.description_ar ?? '');
      setSavedImageUrl(data.image_url);
      setFile(null);
      setRemoveImage(false);
      toast.success('تم حفظ صفحة الضيف');
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل حفظ صفحة الضيف');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">صفحة الضيف</h1>
            <p className="text-muted-foreground text-sm mt-1">
              عنوان ووصف وصورة — تظهر للعامة على /guest
            </p>
          </div>
          <Button onClick={onSave} disabled={saving || loading}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span className="mr-2">حفظ</span>
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-[#38a093]" /></div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            <div className="space-y-4 rounded-xl border bg-card p-5">
              <div className="space-y-2">
                <Label>العنوان</Label>
                <Input
                  className={cn(fieldErrors.title_ar && 'border-destructive')}
                  value={title}
                  onChange={e => { clearFieldError('title_ar'); setTitle(e.target.value); }}
                />
                <FieldError msg={fieldErrors.title_ar} />
              </div>
              <div className="space-y-2">
                <Label>الوصف</Label>
                <Textarea
                  rows={5}
                  className={cn(fieldErrors.description_ar && 'border-destructive')}
                  value={description}
                  onChange={e => { clearFieldError('description_ar'); setDescription(e.target.value); }}
                />
                <FieldError msg={fieldErrors.description_ar} />
              </div>
              <div className="space-y-2">
                <Label>الصورة</Label>
                <Input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className={cn(fieldErrors.image && 'border-destructive')}
                  onChange={e => {
                    clearFieldError('image');
                    const f = e.target.files?.[0] ?? null;
                    setFile(f);
                    if (f) setRemoveImage(false);
                  }}
                />
                <FieldError msg={fieldErrors.image} />
                {(savedImageUrl || file) && !removeImage && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => { setFile(null); setRemoveImage(true); }}
                  >
                    <Trash2 className="h-4 w-4 ml-1" />
                    إزالة الصورة
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>معاينة مباشرة</Label>
              <GuestPageView
                preview
                title={title || null}
                description={description || null}
                imageUrl={previewImageUrl}
              />
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
```

Adjust `adminApi.guestPage.get()` unwrap if `wrap` already returns inner `data`.

- [ ] **Step 3: Wire route + nav**

`App.tsx`:

```tsx
import AdminGuestPageEditorPage from './pages/admin/GuestPageEditorPage';
// ...
<Route path="/admin/guest-page" element={<AdminRouteGuard><AdminGuestPageEditorPage /></AdminRouteGuard>} />
```

`AdminLayout.tsx` — add to `systemSettingsItems` (near إعدادات الموقع), import `FileImage` (or `LayoutTemplate`) from `lucide-react`:

```ts
{ icon: FileImage, label: 'صفحة الضيف', path: '/admin/guest-page' },
```

- [ ] **Step 4: Manual check**

1. Login as admin → `/admin/guest-page`
2. Type title/description — preview updates live
3. Choose image — preview shows object URL
4. Save — toast success; `/guest` shows same content
5. Remove image + save — public page omits image

- [ ] **Step 5: Commit**

```bash
git add src/pages/admin/GuestPageEditorPage.tsx \
  src/services/adminApiService.ts \
  src/App.tsx \
  src/components/admin/AdminLayout.tsx
git commit -m "feat(guest-page): admin editor with live preview"
```

---

## Spec coverage checklist

| Spec item | Task |
|-----------|------|
| Singleton `guest_pages` table | 1 |
| Public GET API | 2 |
| Admin GET/PUT + image upload/remove | 2 |
| Centered h1 / p / image + logo + site name | 3 |
| Shared `GuestPageView` | 3 |
| Public `/guest` | 3 |
| Admin form + live preview `/admin/guest-page` | 4 |
| Admin nav | 4 |
| Feature tests | 1–2 |
| Arabic only / no feature coupling | all |

## Self-review notes

- No publish flag, no English fields, no multi-page (YAGNI).
- Multipart uses POST + `_method=PUT` consistently with partners.
- `laravelGet` unwrap shape must be verified against `client.ts` / LandingPage when implementing Task 3–4 (one-line adjust).
