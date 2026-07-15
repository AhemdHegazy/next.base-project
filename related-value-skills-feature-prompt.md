# Claude Code Prompt — "Related Values (القيم المرتبطة)" per skill domain (admin CRUD, embedded in the Career Paths screens)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It matches this project's exact
> conventions. Do the backend first, then the frontend, then tests, then run the
> verification checklist.

---

## Goal

Add an admin‑managed catalog of **related values** (**القيم المرتبطة**) for each of the
four **skill domains** (المجالات / `categories`). This is a **new entity**, but it is
surfaced **inside the existing Career Paths screens** — NOT as a new route/page in the
sidebar. Each item has:

- **title** — a single Arabic string
- **icon** — a lucide icon key chosen via the shared icon picker (nullable)
- **category_id** — the skill domain it belongs to (FK → `categories`, required)
- **type** — a short label (see the **`type` decision** below)
- **skill_id** — an **optional** link to a specific skill (FK → `skills`, nullable)

Surface it in **two places on the current `/admin/career-paths` screens**:

1. **Outer domain card** (`CareerPathsPage.tsx`, the grid at `/admin/career-paths`): add a
   third count badge next to «… مسار» / «… دور», e.g. **«القيم المرتبطة (5)»**.
2. **Inner domain detail** (`CareerPathDetailPage.tsx`, at `/admin/career-paths/:categoryId`):
   add a **third tab «القيم المرتبطة» beside «المسارات» / «الأدوار»**. Selecting it lets the
   admin add/edit/delete related‑value items for that domain, exactly the way they add paths
   and roles — plus the optional skill picker.

## Naming / scope decisions (don't re‑ask)

- **New, separate table + model** — it has a field paths/roles don't (`skill_id`), so it is
  its own entity, not a third `type` on `career_paths`.
  - Model **`RelatedValueSkill`**, table **`related_value_skills`**, resource path
    **`related-value-skills`** (apiResource param `{related_value_skill}`), API service key
    **`relatedValueSkills`**, Domain folder **`App\Domain\RelatedValueSkills\Actions`**.
  - Arabic UI label everywhere: **«القيم المرتبطة»** (singular badge noun: «قيمة مرتبطة»).
- **`title` is single‑language** (Arabic) — matches the request; not `title_ar`/`title_en`.
- **`skill_id` is optional** (`nullable`), FK to `skills.id`, `nullOnDelete` (deleting a skill
  just unlinks it here; it does not delete the related‑value row).
- **Scope = admin CRUD only**, embedded in the two existing Career Paths screens. **No new
  sidebar nav item and no new route** — it lives inside `/admin/career-paths/:categoryId`.
  No student/manager/teacher view in this pass.

### The `type` decision — READ THIS

The request lists `type` as a field to **write**, without a fixed value set (unlike
`career_paths.type`, which is a strict `enum('path','role')`). So this prompt makes **`type`
a required free‑text string** (`string(100)`, validated `required|string|max:100`), rendered
as a plain text `Input` labelled «النوع».

> **If `type` should instead be a fixed dropdown** (say `enum('value','skill')` → قيمة / مهارة,
> or any other closed set), make exactly these four changes and nothing else:
> 1. Migration: `->string('type', 100)` → `->enum('type', ['value','skill'])`.
> 2. `StoreRelatedValueSkillRequest` / `UpdateRelatedValueSkillRequest`: `type` rule
>    `'required|string|max:100'` → `'required|in:value,skill'` (keep `sometimes|` on update).
> 3. Frontend form: swap the «النوع» `<Input>` for a shadcn `<Select>` (copy the «النوع»
>    Select out of `CareerPathDetailPage.tsx`, changing the option values/labels).
> 4. Factory: `'type' => fake()->randomElement(['value','skill'])`.
> Everything else in this prompt is unchanged.

---

## Project conventions you MUST follow

**Read these first and mirror them exactly** — the whole point is that the new entity is
indistinguishable in style from `career_paths`:

- `CLAUDE.md` — front‑end form/error rules (sonner `toast`, `handleFormError`, `FieldError`,
  `clearFieldError`, clear errors on dialog open). **All UI is Arabic + RTL.**
- **The Career Paths feature is your primary template — copy its shape 1:1**, adding
  `skill_id` and swapping `name`→`title`:
  - `backend/app/Models/CareerPath.php`
  - `backend/app/Http/Controllers/Api/Admin/CareerPathController.php`
  - `backend/app/Http/Requests/Admin/{StoreCareerPathRequest,UpdateCareerPathRequest}.php`
  - `backend/app/Http/Resources/CareerPathResource.php`
  - `backend/app/Domain/CareerPaths/Actions/{CreateCareerPath,UpdateCareerPath,DeleteCareerPath}.php`
  - `backend/database/factories/CareerPathFactory.php`
  - `backend/database/migrations/2026_07_14_000002_create_career_paths_table.php`
  - `backend/tests/Feature/Admin/CareerPathControllerTest.php`
  - `backend/app/Http/Traits/ApiResponse.php` (use `paginatedResponse` + `successResponse`)
- **Skill FK reference:** `backend/app/Models/Skill.php` (table `skills`; columns include
  `name_ar`, `name_en`, `slug`, `icon`). The admin already exposes a skills list at
  `GET /admin/skills` → `adminApi.skills.list()` (see `SkillController@index`,
  `src/services/adminApiService.ts`) — **reuse it for the skill picker; do not add a new endpoint.**
- **Front‑end templates:**
  - `src/pages/admin/CareerPathsPage.tsx` (the domain grid — you add a badge here)
  - `src/pages/admin/CareerPathDetailPage.tsx` (the per‑domain CRUD — you add a tab here, and
    clone its body for the new panel)
  - `src/components/admin/IconPicker.tsx` (`ICON_MAP` + `IconPicker`, already shared)
  - `src/components/admin/ui/{AdminTableShell,AdminShimmer,AdminPagination}.tsx`,
    `src/components/admin/ViewToggle.tsx`, `src/utils/exportExcel.ts`
  - `src/services/adminApiService.ts` (`PaginatedMeta`, `PaginatedResult`, `Params`,
    `toQueryParams`, `wrap`, `laravelGet/Post/Put/Delete`)

**Stack facts (verified):** Laravel 12 / PHP 8.2, Sanctum + `active` + `role:admin`
middleware, DDD single‑purpose actions, `spatie/laravel-activitylog` on models, Pest tests.
API under `/api`; the admin group is
`Route::prefix('admin')->middleware(['auth:sanctum','active','role:admin'])`.
**Categories are GLOBAL** (one shared set of 4 domains — the `assessment_id` column was
dropped; do not reference it). `categories.id` is the FK target.

---

## BACKEND

### 1) Migration — `backend/database/migrations/2026_07_15_000010_create_related_value_skills_table.php`

Use a timestamp later than the latest existing migration so it runs last.

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('related_value_skills', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained()->cascadeOnDelete();
            $table->foreignId('skill_id')->nullable()->constrained()->nullOnDelete(); // optional link
            $table->string('title');
            $table->string('icon', 100)->nullable();  // lucide icon key
            $table->string('type', 100);              // free-text label (see the type decision)
            $table->unsignedSmallInteger('order')->default(0);
            $table->timestamps();
            $table->index(['category_id', 'order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('related_value_skills');
    }
};
```

### 2) Model — `backend/app/Models/RelatedValueSkill.php` (mirror `CareerPath.php`)

```php
<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;

class RelatedValueSkill extends Model
{
    use HasFactory, LogsActivity;

    protected $fillable = ['category_id', 'skill_id', 'title', 'icon', 'type', 'order'];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function skill(): BelongsTo
    {
        return $this->belongsTo(Skill::class);
    }
}
```

### 3) Category relation — edit `backend/app/Models/Category.php`

Add a `HasMany` next to the existing `careerPaths()` relation (the `HasMany` import is
already present):

```php
public function relatedValueSkills(): HasMany
{
    return $this->hasMany(RelatedValueSkill::class);
}
```

### 4) Form Requests (`backend/app/Http/Requests/Admin/`)

`StoreRelatedValueSkillRequest.php` (`authorize(): true`):
```php
public function rules(): array
{
    return [
        'category_id' => 'required|exists:categories,id',
        'skill_id'    => 'nullable|exists:skills,id',
        'title'       => 'required|string|max:255',
        'icon'        => 'nullable|string|max:100',
        'type'        => 'required|string|max:100',   // enum? see the type decision
        'order'       => 'sometimes|integer|min:0',
    ];
}
```
`UpdateRelatedValueSkillRequest.php`:
```php
public function rules(): array
{
    return [
        'category_id' => 'sometimes|required|exists:categories,id',
        'skill_id'    => 'nullable|exists:skills,id',
        'title'       => 'sometimes|required|string|max:255',
        'icon'        => 'nullable|string|max:100',
        'type'        => 'sometimes|required|string|max:100',
        'order'       => 'sometimes|integer|min:0',
    ];
}
```

### 5) Resource — `backend/app/Http/Resources/RelatedValueSkillResource.php`

```php
<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RelatedValueSkillResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'category_id' => $this->category_id,
            'skill_id'    => $this->skill_id,
            'title'       => $this->title,
            'icon'        => $this->icon,
            'type'        => $this->type,
            'order'       => $this->order,
            'category'    => $this->whenLoaded('category', fn () => [
                'id'      => $this->category->id,
                'name_ar' => $this->category->name_ar,
            ]),
            'skill'       => $this->whenLoaded('skill', fn () => [
                'id'      => $this->skill->id,
                'name_ar' => $this->skill->name_ar,
            ]),
            'created_at'  => $this->created_at?->toISOString(),
        ];
    }
}
```

### 6) Actions — `backend/app/Domain/RelatedValueSkills/Actions/` (mirror `Domain/CareerPaths/Actions`)

`CreateRelatedValueSkill.php`
```php
public function execute(array $data): RelatedValueSkill { return RelatedValueSkill::create($data); }
```
`UpdateRelatedValueSkill.php`
```php
public function execute(RelatedValueSkill $relatedValueSkill, array $data): RelatedValueSkill
{
    $relatedValueSkill->update($data);
    return $relatedValueSkill->fresh();
}
```
`DeleteRelatedValueSkill.php`
```php
public function execute(RelatedValueSkill $relatedValueSkill): void { $relatedValueSkill->delete(); }
```
(Give each the correct `namespace App\Domain\RelatedValueSkills\Actions;` and
`use App\Models\RelatedValueSkill;`, matching the CareerPaths action files.)

### 7) Controller — `backend/app/Http/Controllers/Api/Admin/RelatedValueSkillController.php`

**Mirror `CareerPathController` exactly** — same `paginatedResponse` in `index`, same
`response()->json([... ], 201)` in `store`, same `load()` calls — with two differences:
eager‑load **`with(['category', 'skill'])`**, and filter/search on **`title`**. There is
**no `type` filter** (the tab is a single «القيم المرتبطة» list per domain).

```php
<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\RelatedValueSkills\Actions\CreateRelatedValueSkill;
use App\Domain\RelatedValueSkills\Actions\DeleteRelatedValueSkill;
use App\Domain\RelatedValueSkills\Actions\UpdateRelatedValueSkill;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreRelatedValueSkillRequest;
use App\Http\Requests\Admin\UpdateRelatedValueSkillRequest;
use App\Http\Resources\RelatedValueSkillResource;
use App\Http\Traits\ApiResponse;
use App\Models\RelatedValueSkill;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RelatedValueSkillController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = max(1, min((int) ($request->per_page ?? 25), 100));

        $query = RelatedValueSkill::query()->with(['category', 'skill']);

        if ($request->category_id) {
            $query->where('category_id', $request->category_id);
        }

        if ($request->skill_id) {
            $query->where('skill_id', $request->skill_id);
        }

        if ($request->search) {
            $query->where('title', 'like', "%{$request->search}%");
        }

        return $this->paginatedResponse(
            $query->orderBy('order')->orderBy('id')->paginate($perPage),
            RelatedValueSkillResource::class,
        );
    }

    public function store(StoreRelatedValueSkillRequest $request, CreateRelatedValueSkill $action): JsonResponse
    {
        $item = $action->execute($request->validated())->load(['category', 'skill']);

        return response()->json(['success' => true, 'data' => new RelatedValueSkillResource($item)], 201);
    }

    public function show(RelatedValueSkill $relatedValueSkill): JsonResponse
    {
        $relatedValueSkill->load(['category', 'skill']);

        return response()->json(['success' => true, 'data' => new RelatedValueSkillResource($relatedValueSkill)]);
    }

    public function update(UpdateRelatedValueSkillRequest $request, RelatedValueSkill $relatedValueSkill, UpdateRelatedValueSkill $action): JsonResponse
    {
        $item = $action->execute($relatedValueSkill, $request->validated())->load(['category', 'skill']);

        return response()->json(['success' => true, 'data' => new RelatedValueSkillResource($item)]);
    }

    public function destroy(RelatedValueSkill $relatedValueSkill, DeleteRelatedValueSkill $action): JsonResponse
    {
        $action->execute($relatedValueSkill);

        return response()->json(['success' => true, 'data' => null]);
    }
}
```

### 8) Domain‑card counts — edit `CareerPathController@categories`

The domain grid at `/admin/career-paths` is fed by `CareerPathController@categories`, which
already `withCount`s `paths_count` + `roles_count`. Add one line so each domain also reports
its related‑values count (the `relatedValueSkills` relation from step 3):

```php
$categories = Category::query()
    ->withCount([
        'careerPaths as paths_count' => fn ($q) => $q->where('type', 'path'),
        'careerPaths as roles_count' => fn ($q) => $q->where('type', 'role'),
        'relatedValueSkills as related_values_count',   // ← add this
    ])
    ->orderBy('order')
    ->get(['id', 'name_ar', 'name_en', 'color']);
```

> This keeps the grid on a single request (the page already consumes this endpoint). Do not
> add a second counts endpoint.

### 9) Routes — edit `backend/routes/api.php`

Add the import near the other admin controllers:
```php
use App\Http\Controllers\Api\Admin\RelatedValueSkillController;
```
Inside the existing **admin** group, right after the `career-paths` routes:
```php
Route::apiResource('related-value-skills', RelatedValueSkillController::class);
```
(No static sub‑routes needed. The route‑model‑binding parameter is `{related_value_skill}` →
type‑hint `RelatedValueSkill $relatedValueSkill`, as written in the controller.)

### 10) Factory — `backend/database/factories/RelatedValueSkillFactory.php` (for tests)

```php
<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;

class RelatedValueSkillFactory extends Factory
{
    public function definition(): array
    {
        // category_id must be supplied by the caller — categories are global and have no
        // factory; seed AssessmentSeeder + AssessmentCategoriesSeeder and pass a real id.
        // skill_id defaults to null (optional link); pass one explicitly to test the link.
        return [
            'skill_id' => null,
            'title'    => fake()->words(2, true),
            'icon'     => null,
            'type'     => fake()->randomElement(['قيمة', 'مهارة']), // free-text filler
            'order'    => 0,
        ];
    }
}
```

### Commands (from `backend/`)

```bash
php artisan migrate
```

---

## FRONTEND (React + TS + shadcn/ui, Arabic RTL)

Follow `CLAUDE.md` for every form (`import { toast } from 'sonner'`, `handleFormError`,
`FieldError`, `clearFieldError`, clear errors on dialog open).

### 1) `src/services/adminApiService.ts` — add to the `adminApi` object

Add a `relatedValueSkills` block next to `careerPaths` (the `skills` block already exists and
is reused for the picker — do not duplicate it):

```ts
// Related Values (per skill domain) — shown inside the Career Paths screens
relatedValueSkills: {
  list: async (p?: Params) =>
    wrap(await laravelGet<PaginatedResult<Record<string, unknown>>>('/admin/related-value-skills', toQueryParams(p))), // { category_id, search, page, per_page }
  create: async (d: Record<string, unknown>) =>
    wrap(await laravelPost('/admin/related-value-skills', d)),
  update: async (id: number, d: Record<string, unknown>) =>
    wrap(await laravelPut(`/admin/related-value-skills/${id}`, d)),
  remove: async (id: number) =>
    wrap(await laravelDelete(`/admin/related-value-skills/${id}`)),
},
```

### 2) Domain‑card badge — edit `src/pages/admin/CareerPathsPage.tsx`

The grid already renders «… مسار» / «… دور» badges per domain. Add `related_values_count` to
the `DomainRow` interface and a third `Badge` beside the other two (same markup/style):

```tsx
interface DomainRow {
  id: number;
  name_ar: string;
  name_en: string;
  color?: string | null;
  paths_count: number;
  roles_count: number;
  related_values_count: number;   // ← add
}
```
```tsx
{/* beside the existing مسار / دور badges */}
<Badge variant="outline" className="text-xs">
  <span dir="ltr">{item.related_values_count ?? 0}</span>&nbsp;قيمة مرتبطة
</Badge>
```
> The card is a fixed‑width button; if three badges wrap awkwardly, let them wrap (the badge
> row already uses `flex items-center gap-1.5` — add `flex-wrap`). Label text «قيمة مرتبطة» is
> adjustable; the user's mock showed it as «القيم المرتبطة (N)» — either is fine, keep it
> consistent with the مسار/دور style.

### 3) Third tab — edit `src/pages/admin/CareerPathDetailPage.tsx`

Currently a two‑value `Tabs` drives `type` (`'path' | 'role'`) and the whole page renders the
career‑paths list. Add **«القيم المرتبطة» as a third tab** without disturbing the path/role code
path:

- Introduce a separate tab state so `type` stays a valid `CareerPathType`:
  ```tsx
  type DetailTab = 'path' | 'role' | 'related';
  const [tab, setTab] = useState<DetailTab>('path');
  ```
- Bind the `Tabs` to `tab`, add the third trigger, and keep `type` in sync for path/role:
  ```tsx
  <Tabs
    value={tab}
    onValueChange={(v) => {
      const t = v as DetailTab;
      setTab(t);
      if (t === 'path' || t === 'role') changeType(t); // existing handler: setPage(1)+setType
    }}
  >
    <TabsList>
      <TabsTrigger value="path">المسارات</TabsTrigger>
      <TabsTrigger value="role">الأدوار</TabsTrigger>
      <TabsTrigger value="related">القيم المرتبطة</TabsTrigger>
    </TabsList>
  </Tabs>
  ```
- **When `tab === 'related'`, render the new panel instead of the career‑paths toolbar/table**
  (the export button, the «إضافة {مسار/دور}» button, the career‑paths table/grid, and the
  career‑paths pagination should only show for `path`/`role`). Keep the breadcrumb + «رجوع» +
  search row shared, or give the panel its own search — either is fine; simplest is to let the
  panel own everything below the tabs:
  ```tsx
  {tab === 'related' ? (
    <RelatedValueSkillsPanel
      categoryId={categoryId}
      categories={categories}
      activeCategoryName={activeCategoryName}
    />
  ) : (
    <>
      {/* the existing toolbar (export + add), table/grid, pagination, and the
          career-paths create/edit/delete dialogs — all unchanged */}
    </>
  )}
  ```
  Import it: `import { RelatedValueSkillsPanel } from '@/components/admin/RelatedValueSkillsPanel';`

> Do **not** change the existing path/role fetching, dialogs, export, or pagination — only gate
> them behind `tab !== 'related'` and add the new branch.

### 4) New panel — `src/components/admin/RelatedValueSkillsPanel.tsx`

**Clone the body of `CareerPathDetailPage.tsx`** (table + grid + `ViewToggle` + search +
`AdminPagination` + create/edit `Dialog` + delete `AlertDialog` + `ActionMenu` + `IconPicker`,
and optionally the Excel export), with these deltas:

- Props: `{ categoryId: string; categories: {id:number;name_ar:string}[]; activeCategoryName: string }`.
  The category comes from the route (the parent already resolved it); there are **no type tabs**
  inside the panel.
- Types + form state:
  ```tsx
  interface RelatedValueSkill {
    id: number; category_id: number; skill_id?: number | null;
    title: string; icon?: string; type: string; order: number;
    category?: { id: number; name_ar: string } | null;
    skill?: { id: number; name_ar: string } | null;
  }
  interface SkillOption { id: number; name_ar: string; name_en?: string }
  interface FormState { title: string; icon: string; type: string; category_id: string; skill_id: string }
  ```
- Data source: `adminApi.relatedValueSkills.list({ category_id: categoryId, search, page, per_page })`
  (same paginated envelope handling as the career‑paths page). Reload on the same triggers.
- **Skill options for the optional picker:** on mount call `adminApi.skills.list()` and store
  the array (handle both `res.data` shapes defensively, exactly like the page does for
  `careerPaths.categories()`: `Array.isArray(payload) ? payload : payload?.data ?? []`).
- **Form fields** (all following the CLAUDE.md 422/`handleFormError` pattern):
  - **العنوان** — `Input` (`title`) with `cn(fieldErrors.title && 'border-destructive')`
  - **الأيقونة** — the shared `IconPicker` (`icon`)
  - **النوع** — `Input` (`type`)  ← free text; convert to `<Select>` only if you took the enum
    path in the type decision
  - **المجال** — `Select` of `categories` (default to `categoryId`)
  - **المهارة (اختياري)** — `Select` of skills, **with a clearable "بدون" (none) option** so it
    can be left empty. Use a sentinel value for "none" and map it to `null` in the payload —
    shadcn `<SelectItem>` cannot have `value=""`:
    ```tsx
    <Select
      value={form.skill_id || 'none'}
      onValueChange={(v) => { clearFieldError('skill_id'); setForm({ ...form, skill_id: v === 'none' ? '' : v }); }}
    >
      <SelectTrigger><SelectValue placeholder="بدون" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="none">بدون</SelectItem>
        {skills.map((s) => (
          <SelectItem key={s.id} value={String(s.id)}>{s.name_ar}</SelectItem>
        ))}
      </SelectContent>
    </Select>
    <FieldError msg={fieldErrors.skill_id} />
    ```
- **Payload builder** (send `null`, not `''`/`0`, for empty optional FKs):
  ```tsx
  const buildPayload = () => ({
    title: form.title,
    icon: form.icon || null,
    type: form.type,
    category_id: form.category_id ? Number(form.category_id) : null,
    skill_id: form.skill_id ? Number(form.skill_id) : null,
  });
  ```
- `openCreate` pre‑fills `category_id` from `categoryId`, empty `skill_id`, and clears field
  errors. Success/error toasts in Arabic: `toast.success('تمت الإضافة' | 'تم التحديث' | 'تم الحذف')`,
  `handleFormError(err, setFieldErrors, 'فشل الحفظ')`, `toast.error('فشل الحذف')`.
- **Table columns:** الأيقونة (render `ICON_MAP[item.icon]` like the career‑paths table) ·
  العنوان (`title`) · النوع (`type`, e.g. a `Badge`) · المهارة (`item.skill?.name_ar ?? '—'`) ·
  الإجراءات (`ActionMenu` = تعديل / حذف). The «إضافة قيمة» button opens the create dialog.
- The `localStorage` view key, if you keep the grid/table toggle, should be
  `admin_related_values_view` (don't collide with `admin_career_paths_view`).

> Keeping this as its **own component** means the existing career‑paths path/role logic is
> untouched (lowest regression risk); the panel just reuses the same shadcn building blocks.

### 5) Routes & sidebar — **no changes**

Do **not** add a route to `src/App.tsx` and do **not** add an item to
`assessmentSystemItems` in `src/components/admin/AdminLayout.tsx`. «القيم المرتبطة» is reached
through the existing `/admin/career-paths/:categoryId` screen (the new tab). Leave the
«المسارات والأدوار» nav entry as the single entry point.

---

## Tests (Pest) — `backend/tests/Feature/Admin/RelatedValueSkillControllerTest.php`

Mirror `CareerPathControllerTest.php`. `uses(RefreshDatabase::class)`; `beforeEach` creates an
admin and `actingAs($admin, 'sanctum')`; endpoints under `/api/admin/...`. Because
`related_value_skills.category_id` is a required FK and **there is no `CategoryFactory`**, seed
the global categories first:
`$this->seed(AssessmentSeeder::class); $this->seed(AssessmentCategoriesSeeder::class);` and use
`Category::first()->id` (or id `1`) when creating rows. **There is no `SkillFactory` either** —
create a skill inline when you need one (the model auto‑generates `slug` from `name_en`):
`$skill = \App\Models\Skill::create(['name_ar' => 'مهارة', 'name_en' => 'Skill A']);`

Cover:
- admin can create **without** a skill (`assertCreated` + `assertDatabaseHas('related_value_skills',
  ['title' => …, 'skill_id' => null])`);
- admin can create **with** a valid `skill_id` (assert it persists);
- creating with a non‑existent `category_id`, a non‑existent `skill_id`, or a missing `title`
  → `assertUnprocessable`;
- index filters by `category_id` (seed a mix across two domains, assert counts);
- admin can update (including changing/clearing `skill_id`) and delete;
- non‑admin (teacher) → `assertForbidden`.

Optionally, a small `Feature/Admin/CareerPathCategoriesCountTest.php` (or extend the existing
career‑paths test): after seeding some related values, `GET /api/admin/career-paths/categories`
returns `related_values_count` per domain.

---

## Definition of done / verification checklist

Backend (from `backend/`):
- [ ] `php artisan migrate` runs cleanly (the new `related_value_skills` table is created).
- [ ] `vendor/bin/pint` clean; `composer analyze` introduces no new errors.
- [ ] `php artisan test` — all Pest tests pass (incl. the new ones).

Frontend (from repo root):
- [ ] `npm run build` succeeds (TypeScript clean); ESLint clean on new/edited files.
- [ ] The existing paths/roles tabs still work exactly as before (create/edit/delete/export/
      pagination) — no regression from the tab gating.

Manual smoke test:
- [ ] `/admin/career-paths`: each domain card shows a third «… قيمة مرتبطة» badge with the right count.
- [ ] Open a domain → the third tab «القيم المرتبطة» appears beside «المسارات» / «الأدوار».
- [ ] In that tab: add an item (title + icon + type, no skill) → it appears; add one **with** a
      skill → the skill shows in the table; edit and clear the skill → it saves as «بدون»; delete
      works; validation errors render inline per CLAUDE.md.
- [ ] The badge count on the card updates after adding/deleting.

## Constraints (do not violate)

1. **New, separate entity** — do not add `skill_id` or a third value to `career_paths`/its
   `type` enum; `related_value_skills` is its own table/model/controller.
2. Keep controllers thin; logic lives in `app/Domain/RelatedValueSkills/Actions/*`; use the
   `ApiResponse` trait (`paginatedResponse` in `index`, `response()->json([...], 201)` in `store`).
3. `skill_id` is **nullable** everywhere (migration `nullOnDelete`, validation `nullable|exists:skills,id`,
   payload sends `null` when empty). `category_id` is required (`exists:categories,id`).
4. **No new route and no new sidebar item** — the feature is embedded in the existing
   `/admin/career-paths` grid (badge) and `/admin/career-paths/:categoryId` detail (tab).
5. Do **not** modify the existing career‑paths path/role behavior — only gate it behind the tab
   and add the new branch/panel/badge.
6. All new UI is Arabic + RTL, reusing `AdminLayout`, shadcn components, the shared `IconPicker`,
   `AdminTableShell`/`AdminShimmer`/`AdminPagination`/`ViewToggle`, and sonner toasts.
7. Reuse `GET /admin/skills` (`adminApi.skills.list()`) for the skill picker — do not add a new
   skills endpoint.
