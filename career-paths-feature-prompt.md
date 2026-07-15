# Claude Code Prompt — "Career Paths & Roles per Skill Domain" (CRUD + seeder)

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). It matches this project's exact
> conventions. Do the backend, then the seeder, then the frontend, then tests, then
> run the verification checklist.

---

## Goal

Add an admin‑managed catalog of **future career paths** and **suggested roles** for each of
the four **skill domains** (المجالات). Each item has:

- **name** (single Arabic string)
- **icon** (a lucide icon key chosen via the icon picker)
- **type** — enum **`path`** (مسار مهني مستقبلي) or **`role`** (دور متوقع)
- **category_id** — the skill domain it belongs to (FK → `categories`)

Then add a **seeder** that fills the catalog with the provided data (below), mapped to the
four domains.

## What "category (مجال)" means in THIS codebase — important

`المجالات الأربع للمهارات` are the four rows of the **`categories`** table, seeded by
`database/seeders/AssessmentCategoriesSeeder.php` under the "مهارات المستقبل" assessment
(`assessment_id = 1`):

| category id | name_ar |
|---|---|
| 1 | المهارات الذهنية |
| 2 | المهارات الرقمية |
| 3 | المهارات الشخصية |
| 4 | المهارات الاجتماعية |

So `category_id` is a foreign key to `categories.id`. The seeder below looks each domain up by
`name_ar` (robust across environments), **not** by hard‑coded id.

> Note: `categories` rows belong to an assessment (`categories.assessment_id`, cascade delete).
> That's fine — we only reference existing category ids. Do **not** confuse this with the dead
> legacy `CategorySeeder.php` / `FieldsSeeder.php` (marketplace leftovers using a `slug`/
> `listing_type` schema + `App\Models\Field`); they are not registered in `DatabaseSeeder` and
> must be ignored.

## Naming / scope decisions (don't re‑ask)

- One table holds **both** paths and roles, distinguished by `type` — model **`CareerPath`**, table **`career_paths`**, resource path **`career-paths`**, admin page **`CareerPathsPage.tsx`**, API key **`careerPaths`**, Domain folder **`App\Domain\CareerPaths\Actions`**.
- **`name` is single‑language** (Arabic), matching your request — not `name_ar`/`name_en`.
- **`type` enum values are `path` and `role`** (DB `enum`, validated with `in:path,role`).
- **Scope = admin CRUD + seeder only.** No student/manager view in this pass (a read endpoint can be added later).

---

## Project conventions you MUST follow

**Read these first and mirror them exactly:**

- `CLAUDE.md` — front‑end form/error rules (sonner `toast`, `handleFormError`, `FieldError`, `clearFieldError`, clear errors on dialog open). All UI is **Arabic + RTL**.
- Backend CRUD template: `backend/app/Http/Controllers/Api/Admin/SkillController.php`, `backend/app/Domain/Skills/Actions/*`, `backend/app/Http/Requests/Admin/{StoreSkillRequest,UpdateSkillRequest}.php`, `backend/app/Http/Resources/SkillResource.php`, `backend/app/Models/Skill.php`, `backend/app/Http/Traits/ApiResponse.php`.
- Enum + relationship reference: `backend/database/migrations/2026_06_01_000005_create_questions_table.php` (uses `$table->enum('type', [...])` and `$table->foreignId('category_id')->constrained()->cascadeOnDelete()`), and `backend/app/Http/Requests/Admin/StoreQuestionRequest.php` (validates enums with `in:` and FKs with `exists:`).
- Seeder reference: `backend/database/seeders/AssessmentCategoriesSeeder.php`, `backend/database/seeders/AssessmentSkillsSeeder.php`, `backend/database/seeders/DatabaseSeeder.php`.
- Front‑end template: `src/pages/admin/SkillsPage.tsx` (table + create/edit `Dialog` + delete `AlertDialog` + `ActionMenu` + the **`ICON_MAP` / `IconPicker`**), `src/services/adminApiService.ts`, `src/App.tsx`, `src/components/admin/AdminLayout.tsx`.

Stack facts (verified): **Laravel 12 / PHP 8.2**, Sanctum + `active` + `role:` middleware,
roles are a `role` string column, DDD actions, `spatie/laravel-activitylog` on models, Pest tests.
API served under `/api`; the admin group is `Route::prefix('admin')->middleware(['auth:sanctum','active','role:admin'])`.

---

## BACKEND

### 1) Migration — `backend/database/migrations/2026_07_14_000002_create_career_paths_table.php`

```php
Schema::create('career_paths', function (Blueprint $table) {
    $table->id();
    $table->foreignId('category_id')->constrained()->cascadeOnDelete();
    $table->string('name');
    $table->string('icon', 100)->nullable();          // lucide icon key (nullable)
    $table->enum('type', ['path', 'role']);           // مسار / دور
    $table->unsignedSmallInteger('order')->default(0);
    $table->timestamps();
    $table->index(['category_id', 'type', 'order']);
});
```

### 2) Model — `backend/app/Models/CareerPath.php` (mirror `Skill.php`)

```php
<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Activitylog\Models\Concerns\LogsActivity;

class CareerPath extends Model
{
    use HasFactory, LogsActivity;

    protected $fillable = ['category_id', 'name', 'icon', 'type', 'order'];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logFillable()->logOnlyDirty()->dontLogEmptyChanges();
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }
}
```

### 3) Form Requests (`backend/app/Http/Requests/Admin/`)

`StoreCareerPathRequest.php` (`authorize(): true`):
```php
public function rules(): array
{
    return [
        'category_id' => 'required|exists:categories,id',
        'name'        => 'required|string|max:255',
        'icon'        => 'nullable|string|max:100',
        'type'        => 'required|in:path,role',
        'order'       => 'sometimes|integer|min:0',
    ];
}
```
`UpdateCareerPathRequest.php`:
```php
public function rules(): array
{
    return [
        'category_id' => 'sometimes|required|exists:categories,id',
        'name'        => 'sometimes|required|string|max:255',
        'icon'        => 'nullable|string|max:100',
        'type'        => 'sometimes|required|in:path,role',
        'order'       => 'sometimes|integer|min:0',
    ];
}
```

### 4) Resource — `backend/app/Http/Resources/CareerPathResource.php`

```php
public function toArray(Request $request): array
{
    return [
        'id'          => $this->id,
        'category_id' => $this->category_id,
        'name'        => $this->name,
        'icon'        => $this->icon,
        'type'        => $this->type,
        'order'       => $this->order,
        'category'    => $this->whenLoaded('category', fn () => [
            'id'      => $this->category->id,
            'name_ar' => $this->category->name_ar,
        ]),
        'created_at'  => $this->created_at?->toISOString(),
    ];
}
```

### 5) Actions — `backend/app/Domain/CareerPaths/Actions/` (mirror `Domain/Skills/Actions`)

`CreateCareerPath.php`
```php
public function execute(array $data): CareerPath { return CareerPath::create($data); }
```
`UpdateCareerPath.php`
```php
public function execute(CareerPath $careerPath, array $data): CareerPath
{
    $careerPath->update($data);
    return $careerPath->fresh();
}
```
`DeleteCareerPath.php`
```php
public function execute(CareerPath $careerPath): void { $careerPath->delete(); }
```

### 6) Controller — `backend/app/Http/Controllers/Api/Admin/CareerPathController.php`

Mirror `SkillController`, with index filters (`category_id`, `type`, `search`) and a small
`categories()` helper so the UI can populate the domain selector:

```php
public function index(Request $request): JsonResponse
{
    $query = CareerPath::query()->with('category');

    if ($request->category_id) $query->where('category_id', $request->category_id);
    if ($request->type)        $query->where('type', $request->type);
    if ($request->search)      $query->where('name', 'like', "%{$request->search}%");

    return $this->successResponse(
        CareerPathResource::collection($query->orderBy('order')->orderBy('id')->get())
    );
}

public function store(StoreCareerPathRequest $request, CreateCareerPath $action): JsonResponse
{
    $careerPath = $action->execute($request->validated())->load('category');
    return response()->json(['success' => true, 'data' => new CareerPathResource($careerPath)], 201);
}

public function show(CareerPath $careerPath): JsonResponse { /* load('category') … */ }
public function update(UpdateCareerPathRequest $request, CareerPath $careerPath, UpdateCareerPath $action): JsonResponse { /* … */ }
public function destroy(CareerPath $careerPath, DeleteCareerPath $action): JsonResponse { /* … data: null */ }

/** List the skill‑domain categories for the picker. */
public function categories(): JsonResponse
{
    return $this->successResponse(
        \App\Models\Category::orderBy('order')->get(['id', 'name_ar', 'name_en'])
    );
}
```

### 7) Routes — edit `backend/routes/api.php`

Add the import near the other admin controllers:
```php
use App\Http\Controllers\Api\Admin\CareerPathController;
```

Inside the existing **admin** group. ⚠️ **Register the static `career-paths/categories`
route BEFORE `apiResource`**, otherwise the `{career_path}` wildcard swallows `categories`:
```php
Route::get('career-paths/categories', [CareerPathController::class, 'categories']);
Route::apiResource('career-paths', CareerPathController::class);
```
(The apiResource route‑model‑binding parameter is `{career_path}` → type‑hint `CareerPath $careerPath`.)

### 8) Factory — `backend/database/factories/CareerPathFactory.php` (for tests)

```php
public function definition(): array
{
    return [
        // category_id must be supplied by the caller — there is NO CategoryFactory in this
        // repo (categories require an assessment). See the tests note below.
        'name'  => fake()->jobTitle(),
        'icon'  => null,
        'type'  => fake()->randomElement(['path', 'role']),
        'order' => 0,
    ];
}
```
> `career_paths.category_id` is a required FK and there is **no `CategoryFactory`**. In tests,
> get a real category id by seeding the existing data (`$this->seed(AssessmentSeeder::class);
> $this->seed(AssessmentCategoriesSeeder::class);` → use `Category::first()->id` / id `1`), then
> pass `category_id` explicitly to `CareerPath::factory()->create([...])`.

---

## SEEDER

### `backend/database/seeders/CareerPathSeeder.php`

Idempotent (`updateOrCreate`), maps each domain to its category by `name_ar`. **Use the full
data below verbatim.**

```php
<?php

namespace Database\Seeders;

use App\Models\CareerPath;
use App\Models\Category;
use Illuminate\Database\Seeder;

class CareerPathSeeder extends Seeder
{
    public function run(): void
    {
        foreach ($this->data() as $categoryNameAr => $groups) {
            $category = Category::where('name_ar', $categoryNameAr)->first();

            if (! $category) {
                $this->command?->warn("CareerPathSeeder: category not found → {$categoryNameAr} (run AssessmentCategoriesSeeder first)");
                continue;
            }

            foreach ($groups as $type => $names) {          // $type = 'path' | 'role'
                foreach (array_values($names) as $i => $name) {
                    CareerPath::updateOrCreate(
                        ['category_id' => $category->id, 'type' => $type, 'name' => $name],
                        ['order' => $i + 1],
                    );
                }
            }
        }

        $this->command?->info('Career paths & roles seeded.');
    }

    /** @return array<string, array{path: string[], role: string[]}> */
    private function data(): array
    {
        return [
            // ── أولاً: المهارات الذهنية ──────────────────────────────────────────
            'المهارات الذهنية' => [
                'path' => [
                    'عالم بيانات', 'باحث استراتيجي', 'مخطط سياسات', 'مستشار ابتكار', 'مصمم حلول',
                    'مستشار تحول', 'مطور نماذج أعمال', 'محلل اقتصادي', 'باحث سلوكي', 'خبير استشراف مستقبل',
                    'مصمم تجارب', 'محلل مخاطر', 'خبير اتخاذ قرار', 'مدير معرفة', 'مهندس عمليات',
                    'مختص تحليل أعمال', 'مخطط حضري ذكي', 'مستشار تعلم وتطوير', 'مطور منتجات معرفية',
                    'مهندس تفكير تصميمي', 'خبير تحليل سلوك المستخدم', 'مطور حلول', 'مهندس ابتكار',
                    'مختص استدامة', 'باحث علوم معرفية',
                ],
                'role' => [
                    'صانع قرار', 'محلل استراتيجي', 'مبتكر حلول', 'مفكر نقدي', 'مستشرف مستقبل',
                    'قائد تطوير', 'مهندس أفكار', 'مصمم نماذج', 'مطور استراتيجيات', 'خبير تحسين',
                ],
            ],

            // ── ثانياً: المهارات الرقمية ────────────────────────────────────────
            'المهارات الرقمية' => [
                'path' => [
                    'مطور تطبيقات', 'مطور ذكاء اصطناعي', 'مهندس برمجيات', 'محلل أمن سيبراني', 'مطور ألعاب',
                    'مصمم تجربة مستخدم', 'مختص واقع افتراضي', 'مختص واقع معزز', 'مهندس شبكات', 'مطور روبوتات',
                    'مختص حوسبة سحابية', 'محلل بيانات رقمية', 'مهندس تعلم آلي', 'مطور منصات تعليمية',
                    'مختص تقنية مالية', 'مهندس إنترنت الأشياء', 'مختص تحول رقمي', 'مدير منتجات رقمية',
                    'مصمم تفاعل رقمي', 'مختص أتمتة', 'مطور حلول ذكية', 'مختص التجارة الإلكترونية',
                    'مهندس نظم ذكية', 'منتج محتوى رقمي', 'مختص تسويق رقمي', 'مطور تقنيات تعليمية',
                    'مصمم وسائط رقمية', 'مختص تحليل رقمي', 'خبير حوكمة بيانات',
                ],
                'role' => [
                    'مبتكر رقمي', 'مهندس تقني', 'صانع حلول ذكية', 'قائد تحول رقمي', 'مطور أنظمة',
                    'محلل تقني', 'مصمم تجارب رقمية', 'مطور منتجات ذكية', 'خبير بيانات', 'رائد أعمال تقني',
                ],
            ],

            // ── ثالثاً: المهارات الشخصية ────────────────────────────────────────
            'المهارات الشخصية' => [
                'path' => [
                    'مدرب تطوير ذات', 'مستشار قيادة', 'مستشار مهني', 'مدرب مهارات حياة', 'مختص تطوير مواهب',
                    'مدير مشاريع', 'رائد أعمال', 'قائد فرق عمل', 'مستشار جودة حياة', 'مستشار إنتاجية',
                    'مختص تعلم ذاتي', 'مدرب أداء', 'ميسر تعلم', 'مستشار تمكين', 'قائد مبادرات',
                    'مختص إدارة تغيير', 'خبير كفاءة شخصية', 'مستشار بناء عادات', 'مدرب مرونة نفسية',
                    'مدير تطوير أفراد', 'قائد مجتمعات', 'مستشار تميز شخصي', 'مدرب دافعية', 'مختص تمكين شبابي',
                    'مدير برامج تطوير', 'قائد رحلات تعلم', 'مستشار إدارة وقت', 'خبير سلوك مهني',
                    'مدير تطوير قيادات', 'مطور بيئات تحفيزية',
                ],
                'role' => [
                    'قائد ذاتي', 'محفز', 'قدوة', 'رائد مبادرات', 'مدير إنجاز',
                    'صانع أثر', 'قائد فرق', 'موجه', 'محفز للتغيير', 'مطور إمكانات',
                ],
            ],

            // ── رابعاً: المهارات الاجتماعية ─────────────────────────────────────
            'المهارات الاجتماعية' => [
                'path' => [
                    'أخصائي علاقات عامة', 'مستشار اتصال مؤسسي', 'مدير شراكات', 'قائد مجتمعات',
                    'مختص دبلوماسية شبابية', 'ميسر حوار', 'مستشار تواصل', 'مختص مسؤولية اجتماعية',
                    'مدير فرق', 'مختص بناء مجتمعات', 'مدرب تواصل', 'مدير مبادرات مجتمعية', 'خبير تفاوض',
                    'مختص ثقافة مؤسسية', 'مستشار تعاون دولي', 'أخصائي تجربة مستفيد', 'مختص تمكين مجتمعي',
                    'مدير فعاليات', 'مستشار مشاركة مجتمعية', 'قائد تطوع', 'مدير شبكات مهنية',
                    'مستشار تأثير اجتماعي', 'مختص إدارة أصحاب المصلحة', 'ميسر ورش', 'مختص ذكاء اجتماعي',
                    'خبير تفاعل مجتمعي', 'مدير علاقات استراتيجية', 'مستشار عمل جماعي', 'مختص حل نزاعات',
                    'قائد تحالفات',
                ],
                'role' => [
                    'قائد مجتمعي', 'صانع علاقات', 'ميسر تعاون', 'مؤثر اجتماعي', 'شريك نجاح',
                    'محرك فرق', 'صانع توافق', 'سفير قيم', 'قائد شراكات', 'محفز مجتمعات',
                    // NOTE: the following 5 appeared at the end of the social‑roles list in the
                    // source. They read like role "types" rather than social roles — kept as
                    // provided; delete/move them via the admin UI if they don't belong here.
                    'معرفي', 'تقني', 'إنساني', 'مجتمعي', 'قيادي',
                ],
            ],
        ];
    }
}
```

### Register it — `backend/database/seeders/DatabaseSeeder.php`

Add `CareerPathSeeder::class` to the `$this->call([...])` list **after**
`AssessmentCategoriesSeeder::class` (it depends on the categories existing).

### Commands (from `backend/`)

```bash
php artisan migrate
php artisan db:seed --class=CareerPathSeeder
```

---

## FRONTEND (React + TS + shadcn/ui, Arabic RTL)

### 1) `src/services/adminApiService.ts` — add to the `adminApi` object

```ts
// Career Paths & Roles (per skill domain)
careerPaths: {
  list: async (p?: Params) =>
    wrap(await laravelGet('/admin/career-paths', toQueryParams(p))),   // supports { category_id, type, search }
  categories: async () =>
    wrap(await laravelGet('/admin/career-paths/categories')),
  create: async (d: Record<string, unknown>) =>
    wrap(await laravelPost('/admin/career-paths', d)),
  update: async (id: number, d: Record<string, unknown>) =>
    wrap(await laravelPut(`/admin/career-paths/${id}`, d)),
  remove: async (id: number) =>
    wrap(await laravelDelete(`/admin/career-paths/${id}`)),
},
```

### 2) Reuse the icon picker

The `ICON_MAP` + `IconPicker` currently live **inside** `src/pages/admin/SkillsPage.tsx`.
Extract them into a shared module **`src/components/admin/IconPicker.tsx`** (export both
`ICON_MAP` and `IconPicker`), then update `SkillsPage.tsx` to import from it (pure move — keep
SkillsPage working). The new page imports the same picker so icon keys stay consistent with the
rest of the app.

### 3) Admin page — `src/pages/admin/CareerPathsPage.tsx`

`AdminLayout title="المسارات والأدوار"`. **Clone the mechanics of `SkillsPage.tsx`** (table +
create/edit `Dialog` + delete `AlertDialog` + `ActionMenu`), plus:

- Local `interface CareerPath { id:number; category_id:number; name:string; icon?:string; type:'path'|'role'; order:number; }` and `interface Category { id:number; name_ar:string; }`.
- On mount, load categories via `adminApi.careerPaths.categories()`.
- **Filters at the top**: a category `Select` (the 4 domains) and a type toggle/tabs — «المسارات» (`path`) / «الأدوار» (`role`). Re‑query `adminApi.careerPaths.list({ category_id, type, search })` on change.
- Table columns: الأيقونة (render the lucide icon from `ICON_MAP` like SkillsPage) · الاسم · الإجراءات. Group/label by the selected domain + type.
- Create/Edit dialog fields, all following the CLAUDE.md 422/`handleFormError` pattern:
  - **الاسم** — `Input` (name)
  - **الأيقونة** — the shared `IconPicker` (icon)
  - **النوع** — `Select` with `path`→«مسار» / `role`→«دور» (default to the currently selected type tab)
  - **المجال** — `Select` of categories (default to the currently selected category)
- `openCreate` pre‑fills `category_id` + `type` from the active filters and clears field errors. Success/)error toasts in Arabic (`toast.success('تمت الإضافة')`, etc.). Delete via `AlertDialog`.

### 4) Route — `src/App.tsx`

```tsx
import AdminCareerPathsPage from "./pages/admin/CareerPathsPage";
// … in Admin Routes:
<Route path="/admin/career-paths" element={<AdminRouteGuard><AdminCareerPathsPage /></AdminRouteGuard>} />
```

### 5) Sidebar nav — `src/components/admin/AdminLayout.tsx`

Add to the existing **`assessmentSystemItems`** array (where «المهارات», «المستويات», etc. live),
using the same `{ icon, label, path }` shape (icon is a component *reference*):
`{ icon: Route, label: 'المسارات والأدوار', path: '/admin/career-paths' }` — import a suitable
icon (e.g. `Route`, `Compass`, or `Briefcase`) from `lucide-react` at the top.

---

## Tests (Pest) — `backend/tests/Feature/Admin/CareerPathControllerTest.php`

Follow existing style: `uses(RefreshDatabase::class)`; `beforeEach` creates an admin and
`actingAs($admin, 'sanctum')`; endpoints under `/api/admin/...`. Because `career_paths.category_id`
is a required FK (and there's no `CategoryFactory`), seed the categories first in `beforeEach`:
`$this->seed(AssessmentSeeder::class); $this->seed(AssessmentCategoriesSeeder::class);` and use
`Category::first()->id` (or id `1`) when creating career paths.

Cover:
- admin can create a career path (`assertCreated` + `assertDatabaseHas('career_paths', ['name' => …, 'type' => 'path'])`);
- creating with an invalid `type` (e.g. `foo`) or missing `name` or non‑existent `category_id` → `assertUnprocessable`;
- index filters by `category_id` and by `type` (seed a mix, assert counts);
- admin can update and delete;
- non‑admin (teacher) → `assertForbidden`;
- `GET /api/admin/career-paths/categories` returns the categories.

Optionally add `backend/tests/Feature/CareerPathSeederTest.php`: run
`AssessmentSeeder` + `AssessmentCategoriesSeeder` + `CareerPathSeeder`, then assert e.g.
`career_paths` has the expected counts per domain/type (e.g. 25 paths + 10 roles for «المهارات الذهنية»)
and that re‑running the seeder doesn't duplicate rows (idempotency).

---

## Definition of done / verification checklist

Backend (from `backend/`):
- [ ] `php artisan migrate` then `php artisan db:seed --class=CareerPathSeeder` run cleanly.
- [ ] `vendor/bin/pint` clean; `composer analyze` introduces no new errors.
- [ ] `php artisan test` — all Pest tests pass (incl. the new ones).

Frontend (from repo root):
- [ ] `npm run build` succeeds (TypeScript clean); ESLint clean on new/edited files.
- [ ] `SkillsPage` still works after the `IconPicker` extraction.

Manual smoke test:
- [ ] `/admin/career-paths`: pick a domain + «المسارات»/«الأدوار»; add/edit/delete an item; pick an icon; validation errors render inline per CLAUDE.md.
- [ ] After seeding, each of the 4 domains shows its paths and roles.

## Constraints (do not violate)

1. Keep controllers thin; put logic in `app/Domain/CareerPaths/Actions/*`; use the `ApiResponse` trait.
2. `type` is a DB `enum(['path','role'])` validated with `in:path,role`; `category_id` validated with `exists:categories,id`.
3. Register the `career-paths/categories` route **before** `apiResource('career-paths', …)`.
4. The seeder resolves categories by `name_ar` and must be **idempotent** (safe to re‑run) and registered after `AssessmentCategoriesSeeder`.
5. Do not touch/rename the existing assessment `Category` flow or the dead legacy `CategorySeeder`/`FieldsSeeder`.
6. All new UI is Arabic + RTL, reusing `AdminLayout`, shadcn components, the shared `IconPicker`, and sonner toasts.
