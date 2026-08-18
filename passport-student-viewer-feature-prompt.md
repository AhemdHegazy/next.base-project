# Claude Code Prompt — P3 · Student passport & badge viewer with image downloads

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). **Run after P2**
> (`passport-image-layout-editor-feature-prompt.md`) — it reuses the `PassportRender` component and the
> `field_positions` layout built there.
>
> This gives the **student** a real view of their passport (the two images stacked, with their data
> sitting on the inner image) that they can **download as images and PDF**, plus a **badge** view (the
> badge image with the student's name beneath it) they can **download as a single image**.
>
> Backend first (surface the design + values on the student/public passport endpoints), then the viewer +
> download helpers, then verify. Match `CLAUDE.md`.

---

## Goal

- **جواز المعرفة (passport) viewer:** show the **cover image** and the **inner image** stacked vertically
  («تحت بعض»), with the student's `student_name / domain / school / city / role / future_path` rendered on
  the inner image at the admin‑defined positions. Buttons: **تحميل الصور** (each page → PNG, or one
  combined image) and **تحميل PDF** (the already‑generated `pdf_url`).
- **شارة المؤثر المهاري (badge) viewer:** show the badge image with the **student's name written beneath
  it**, and a **تحميل الشارة** button that downloads the badge **and** the name composited into one image.

Both live where the student already sees achievements. The passport is only shown to students who earned
it (`has_passport`); the badge only when `has_badge`.

## Data that already exists (verified)

- **Student passport endpoint** `GET /student/journey/passport` →
  `Api/Student/PassportController@show` → `studentApi.passport.get()`. Returns
  `{ uuid, total_score, has_badge, issued_at, category:{id,name_ar}, fields:{student_name,school,city,domain,future_path,role}, pdf_url, badge_url, public_url }`.
  Download route already exists: `GET /student/journey/passport/download`.
- **Public passport** `GET /public/passport/{uuid}` → `Api/Public/PassportController@show`; SPA page
  `src/pages/public/PassportPublicPage.tsx` (route `/passport/:uuid`).
- **Design + layout** (from P2): `passport_designs.{cover_image_path, inner_image_path, badge_image_path,
  cover_color, field_positions}` per `(active journey, category)`; accessors `cover_image_url`,
  `inner_image_url`, `badge_image_url`. `PassportDesign` belongs to a `journey` + `category`.
- **Shared renderer** (from P2): `src/components/passport/PassportRender.tsx` (`PassportRender` +
  `PassportRenderPage`), `FieldPosition`, `PASSPORT_FIELD_LABELS`, web fonts amiri/tajawal/cairo.
- Existing student surfaces: `src/pages/student/Dashboard.tsx` (passport card + `PassportBadge`),
  the achievements page `/achievements` (`AchievementsPage.tsx`, per `achievements-page-feature-prompt.md`)
  if built. `src/components/shared/PassportBadge.tsx`.

## Scope decisions (don't re‑ask)

- **Surface the design layout on the passport endpoints.** Add a `design` block + a flat `values` object
  to `Api/Student/PassportController@show` and `Api/Public/PassportController@show` so the client can
  render the exact images + positions without a second call. Resolve the design by the passport's
  `category_id` on the **active journey** (mirror `PassportPdfService`'s lookup).
  ```json
  "design": {
    "cover_image_url": "…", "inner_image_url": "…", "badge_image_url": "…",
    "cover_color": "#5a1a24", "field_positions": [ … ]
  },
  "values": { "student_name":"…","domain":"…","school":"…","city":"…","role":"…","future_path":"…" }
  ```
  `values` = the record's `fields_json` with `domain` resolved to the category `name_ar` (same precedence
  as the blade). When there's no design/inner image, `design.inner_image_url` is null and the client shows
  a graceful text fallback (the existing card).
- **Client‑side downloads with `html2canvas`** (add the dep): screenshot each `PassportRenderPage` node →
  PNG. Badge download composites the badge image + name onto a `<canvas>` (no library) so it works even if
  the badge is a remote URL (load with `crossOrigin='anonymous'`; the public disk is same‑origin/whitelisted).
  PDF download just uses the server `pdf_url` (already the source of truth).
- **A dedicated viewer component** `src/components/passport/StudentPassportViewer.tsx` reused by the student
  achievements/dashboard surface **and** the public page. Build once.
- All Arabic + RTL; sonner; respect `prefers-reduced-motion` for any celebration.

## BACKEND

### 1) `Api/Student/PassportController@show` — add `design` + `values`

After loading `$passport` (with `category`), resolve the design and append the block. Extract a small
private helper so `show()` stays readable:

```php
use App\Models\Journey;
use App\Models\PassportDesign;

private function designBlock(PassportRecord $p): ?array
{
    if (!$p->category_id) return null;
    $journey = Journey::where('is_active', true)->first();
    if (!$journey) return null;
    $design = PassportDesign::where('journey_id', $journey->id)
        ->where('category_id', $p->category_id)->first();
    if (!$design) return null;
    return [
        'cover_image_url' => $design->cover_image_url,
        'inner_image_url' => $design->inner_image_url,
        'badge_image_url' => $design->badge_image_url,
        'cover_color'     => $design->cover_color,
        'field_positions' => $design->field_positions ?? [],
    ];
}

private function values(PassportRecord $p): array
{
    $f = $p->fields_json ?? [];
    return [
        'student_name' => $f['student_name'] ?? $p->student?->name ?? '',
        'domain'       => $p->category?->name_ar ?? ($f['domain'] ?? ''),
        'school'       => $f['school'] ?? '',
        'city'         => $f['city'] ?? '',
        'role'         => $f['role'] ?? 'مؤثر مهاري',
        'future_path'  => $f['future_path'] ?? '',
    ];
}
```
Add `'design' => $this->designBlock($p)` and `'values' => $this->values($p)` to the `passportData()`
array. (The badge image also comes through `design.badge_image_url`; keep the existing top‑level
`badge_url` too for back‑compat with `PassportBadge`.)

### 2) `Api/Public/PassportController@show` — same `design` + `values`

Mirror the two helpers (or lift them into a shared trait/service) and add `design` + `values` to the
public payload so `PassportPublicPage` can render identically. Public view must not leak anything beyond
what's already public (name, category, images, scores).

> No new routes. `download` for the PDF already exists for students; the image downloads are client‑side.

## FRONTEND

### 3) Dependency + download helpers

- Add `html2canvas` (`npm i html2canvas`).
- `src/lib/passport-download.ts`:
  - `downloadNodeAsPng(node: HTMLElement, filename: string)` — `html2canvas(node, { useCORS: true,
    scale: 2, backgroundColor: null })` → `toDataURL('image/png')` → trigger download.
  - `downloadBadgeWithName(badgeUrl: string, name: string, filename: string)` — create a `<canvas>`,
    load the badge `Image` (`crossOrigin='anonymous'`), draw it, then draw `name` centered beneath in an
    Amiri/Tajawal web font (call `document.fonts.ready` first so the font is loaded), export PNG.

### 4) Viewer — `src/components/passport/StudentPassportViewer.tsx`

Props: the passport payload (`{ has_badge, pdf_url, public_url, values, design }`). Layout, RTL:

- **الجواز**: two `PassportRenderPage` nodes **stacked vertically** — cover (image or `cover_color`
  fallback) on top, inner image with the six `values` positioned per `design.field_positions` beneath —
  each wrapped in a `ref`'d container. Actions:
  - **تحميل الصور**: `downloadNodeAsPng` for each page (`passport-cover.png`, `passport-inside.png`), or a
    single combined node → `passport-<name>.png`. (Do both buttons if cheap: «تحميل صورة الغلاف» /
    «تحميل الصفحة الداخلية».)
  - **تحميل PDF**: link/`download` to `pdf_url`.
  - If `design?.inner_image_url` is null, render the existing text card instead of the overlay.
- **الشارة** (only when `has_badge` && `design?.badge_image_url`): the badge image centered, the student's
  name (`values.student_name`) in bold beneath it, and a **تحميل الشارة** button →
  `downloadBadgeWithName(design.badge_image_url, values.student_name, 'badge-<name>.png')`.

### 5) Wire it into the student surfaces

- **Dashboard** (`src/pages/student/Dashboard.tsx`): keep the compact `PassportBadge` card, and when a
  passport exists add a **«عرض جوازي»** action that routes to the achievements/passport view (don't bloat
  the dashboard with the full renderer).
- **Achievements page** (`src/pages/student/AchievementsPage.tsx`, if present): in the «الجواز والشارة»
  section, when `has_passport`, render `<StudentPassportViewer … />` (fetch the full passport via
  `studentApi.passport.get()` for the `design`+`values`, or extend the achievements payload to include
  them). If the achievements page isn't built yet, instead add a student route `/passport` (student guard)
  hosting the viewer, and link it from the dashboard card.
- **Public page** (`src/pages/public/PassportPublicPage.tsx`): render the same `StudentPassportViewer`
  (downloads still work; it's public data).

## Tests

Backend Pest — `backend/tests/Feature/Student/PassportViewerTest.php`:
- A student with a `PassportRecord` (category set) **and** a `PassportDesign` (with `inner_image_path`
  + `field_positions`) → `GET /student/journey/passport` returns a `design` block (the three image urls +
  `field_positions`) and a `values` object with `domain` = the category `name_ar`.
- No design → `design` is `null`, `values` still present.
- Same assertions for `GET /public/passport/{uuid}`.

Frontend: `npm run build` clean; ESLint clean. Manually confirm a placed field lands in the same spot in
the viewer as in the admin sample PDF, and that the PNG/badge downloads produce correct images.

## Definition of done

- [ ] `design` + `values` on both passport endpoints; `php artisan test` green; `pint`/`analyze` clean.
- [ ] Student sees cover + inner images stacked with their real data positioned correctly; can download
      each page as PNG and the PDF.
- [ ] Student sees their badge with their name beneath it and downloads it as one composited image.
- [ ] Public passport page renders the same viewer. `npm run build` green.

## Constraints

1. Reuse the P2 `PassportRender` for the overlay and `field_positions` from the API — don't re‑implement
   positioning or hard‑code field spots.
2. Image downloads are client‑side (`html2canvas` for pages, `<canvas>` compositing for the badge+name);
   PDF download uses the existing server `pdf_url`.
3. Load web fonts (`document.fonts.ready`) before rasterizing so downloaded images use the Arabic font.
4. Passport shown only when earned; badge only when `has_badge`; graceful text fallback when no design.
5. Arabic + RTL; sonner; `prefers-reduced-motion` respected.
