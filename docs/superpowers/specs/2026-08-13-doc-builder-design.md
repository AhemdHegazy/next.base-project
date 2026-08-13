# Doc Builder — مركز التوثيق

## Decision summary

- Admin composes documents from **ordered blocks** (rich text / image / video / callout) stored as JSON, with a live preview.
- Two levels of organisation: **section → docs**. No deeper nesting.
- Each doc carries **audience flags** (`public`, `students`, `teachers`, `managers`); `is_published` is the master switch.
- Readers get one docs centre at `/docs` — sidebar, **backend search**, **per-user search history**, and **tags**.
- The landing page links to `/docs`, where a guest sees only public docs.
- Arabic only, following the `guest_pages` precedent.

## Goals

- Let an admin write a full user guide for each new audience without a developer.
- Give students / ميسّرين / منسّقين a real documentation experience: browse, search, filter by tag, resume from recent searches.
- Let a guest read the general guide before signing in.

## Non-goals

- English fields (`*_en`). Arabic only in v1.
- Doc versioning, revision history, drafts beyond `is_published`.
- Comments, feedback, or ratings on docs.
- PDF export.
- Per-user or per-school doc permissions beyond the four role flags.
- In-doc table-of-contents anchors ("On this page").
- Video **file** upload. Video is a YouTube/Vimeo URL that gets embedded.

## Roles

The product's Arabic terms map to existing role slugs — there are no new roles:

| Arabic | slug |
|---|---|
| طالب | `student` |
| ميسّر | `teacher` |
| منسّق | `manager` |
| مشرف | `admin` |

## Data

Five tables. Every column nullable per the project rule; required-ness is enforced in FormRequests.

### `doc_sections`

| Column | Type | Notes |
|---|---|---|
| `title_ar` | string | |
| `slug` | string, unique | |
| `icon` | string | lucide icon name |
| `order` | integer | |
| `is_published` | boolean | |

Sections have **no audience of their own**. A section renders when it holds at least one doc visible to the reader, which makes contradictory configuration impossible.

### `docs`

| Column | Type | Notes |
|---|---|---|
| `section_id` | FK → `doc_sections`, nullOnDelete | |
| `slug` | string, unique | URL key |
| `title_ar` | string | |
| `summary_ar` | text | shown in search results and cards |
| `blocks_json` | json | the block array |
| `schema_version` | tinyint | `1` |
| `search_text` | text | derived on save; what search matches |
| `order` | integer | within the section |
| `is_published` | boolean | master switch |
| `visible_to_public` | boolean | powers the landing-page entry |
| `visible_to_students` | boolean | |
| `visible_to_teachers` | boolean | |
| `visible_to_managers` | boolean | |

Flag naming follows the shipped precedent in `2026-08-11-workshop-audience-roles-design.md`. A doc shows when `is_published && <viewer's flag>`. Admins see everything, so the admin preview is faithful.

### `doc_tags` + `doc_doc_tag`

`doc_tags`: `name_ar`, `slug` (unique), `color`, `order`.
`doc_doc_tag`: `doc_id`, `doc_tag_id` — plain many-to-many.

Tags are free-form and admin-managed; they are seeded with real activity names so a reader can search for a specific نشاط.

### `doc_search_logs`

`user_id` (nullable — guests are not logged), `query`, `results_count`, `audience`, timestamps.

Backs two features: the reader's own recent-search list, and an admin panel showing what people search for.

## Block schema (`schema_version = 1`)

```jsonc
[
  { "id": "b1", "type": "rich_text", "markdown": "نص مع **عريض** و[رابط](/journey) وقائمة" },
  { "id": "b2", "type": "image",  "url": "/docs-media/student/journey.png",
    "alt": "خريطة الرحلة", "caption": "خريطة الرحلة", "size": "full|wide|narrow" },
  { "id": "b3", "type": "video",  "provider": "youtube|vimeo",
    "url": "https://youtu.be/…", "embed_id": "…", "caption": "شرح مصوّر" },
  { "id": "b4", "type": "callout", "variant": "info|tip|warning", "markdown": "تنبيه" }
]
```

Rich text is **markdown**, not HTML. `@uiw/react-md-editor` (editor) and `react-markdown` (renderer) are already dependencies and already RTL-tuned in `src/pages/admin/WorkshopsPage.tsx`. Because the renderer runs without `rehype-raw`, embedded HTML is inert — no sanitizer needed and no `dangerouslySetInnerHTML` anywhere.

Bold, lists, and links — the three formatting features the product asked for — all come free with markdown.

`App\Domain\Docs\DocBlocksValidator` validates server-side, modelled on the existing `App\Domain\Journey\ActivityVisualLayoutValidator`: `MAX_BLOCKS = 100`, `MAX_JSON_BYTES = 262144`, unknown block types and unknown keys rejected. Video provider/ID detection reuses the regex approach already proven in `App\Models\SupportingResource::getYoutubeEmbedIdAttribute()`, plus one Vimeo pattern.

`App\Domain\Docs\DocSearchText` derives `search_text` on every save: title + summary + markdown stripped of syntax + captions + alt text. Search is a plain `LIKE` over `title_ar` and `search_text`, matching the ~25 existing search blocks in this codebase. No Scout, no FULLTEXT — neither exists here.

## Routes & API

Global prefix `api/v1`. Literal-segment routes are declared **before** any `apiResource` so they are not shadowed.

### Public (unguarded)

```
GET /public/docs                    sections + docs where is_published && visible_to_public
GET /public/docs/search?q=&tags[]=
GET /public/docs/{slug}
```

### Authenticated, any role — `['auth:sanctum','active']`

```
GET    /docs                        audience resolved from the caller's role
GET    /docs/search?q=&tags[]=      logs the query
GET    /docs/search-history         last 8 distinct queries for this user
DELETE /docs/search-history
GET    /docs/{slug}
```

### Admin — `['auth:sanctum','active','role:admin']`

```
GET  admin/docs-search-stats
POST admin/doc-sections/reorder
POST admin/docs/reorder
POST admin/docs/{doc}/images        block image upload → { url }
apiResource admin/doc-sections
apiResource admin/docs
apiResource admin/doc-tags
```

Audience resolution lives in `App\Domain\Docs\DocAudience::forUser(?User $user): string`, feeding the scope `Doc::visibleTo($audience)`.

Envelopes come from `App\Http\Traits\ApiResponse`. FormRequests extend `Illuminate\Foundation\Http\FormRequest` directly — **not** `BaseFormRequest`, whose custom 422 body would break `extractFieldErrors` on the client.

Block images upload to `Storage::disk('public')` under `docs/blocks/`, returned as a URL. Seeded screenshots instead live in the git-tracked frontend `public/docs-media/` directory, alongside `/branding/` — blocks just store a URL string, so both sources work.

## Admin UI

- `/admin/docs` — sections, docs, and tags management. Row drag-reorder using the hand-rolled HTML5 `draggable` handler from `src/pages/admin/WorkshopsPage.tsx` (this repo has no drag library and should not gain one for this).
- `/admin/docs/:id` — the block builder. Block list with drag reorder, add / duplicate / delete, a per-type editor, and `DocBlocksRenderer` in a live preview pane. Two-column layout copied from `src/pages/admin/GuestPageEditorPage.tsx`.
- Forms follow the project standard: `handleFormError` + `FieldError` + `cn(fieldErrors.x && 'border-destructive')` + sonner, cleared on change and on dialog open.

## Reader UI

One route, `/docs`, **unguarded**. The page resolves the session with `getCurrentUser()` and renders `DocsBrowser` inside the matching role layout — `StudentLayout` / `TeacherLayout` / `ManagerLayout` / `AdminLayout` — or a public shell for guests. One URL works from the landing page, from every sidebar, and when shared.

`DocsBrowser` holds the whole experience: sections/docs sidebar, search bar with history dropdown, tag filter chips, content pane.

## Shared components

- `DocBlocksRenderer` — renders a blocks array. Used by the public page, the in-app page, and the admin preview, so the three cannot drift (the same trick as `GuestPageView`'s `preview` prop).
- `DocsBrowser` — takes `audience` and an API prefix, so it serves both the public and authenticated endpoints.
- `DocSearchBar` — debounced, with server-backed history when signed in and `localStorage` for guests.

## Content

Authored via `DocsContentSeeder` (idempotent, `updateOrCreate` keyed on `slug`), with real screenshots captured from the running app by `scripts/capture_docs_screenshots.py`. A full guide ships for each audience: عام، الطالب، الميسّر، المنسّق.

The student guide opens with **registration through the ميسّر invite link**, captured step by step — the one flow no signed-in screenshot can show.

## Testing

- `backend/tests/Feature/Admin/DocBuilderTest.php` — admin CRUD, block validation, reorder, image upload, 401/403 for non-admins.
- `backend/tests/Feature/DocsViewerTest.php` — audience filtering per role, public visibility, search, search history save/clear.
- `src/services/docsApiService.test.ts` — vitest for the viewer service.

No destructive artisan against the dev DB. Pest hits the disposable `baseproject_test`.
