# Guest page (single public content page)

## Decision summary

- One standalone guest page, unrelated to journey / assessments / workshops.
- Admin edits Arabic title, description, and image with a live preview.
- Guests view the same layout at a public URL (no auth).
- Content stored in its own single-row table (not `site_settings`).
- Branding (logo + site name) is fixed from site identity, not editable on this page.

## Goals

- Public page centered content: site logo + site name at top; `h1` title, `p` description, and content image in the vertical/horizontal center.
- Admin side-by-side form + live preview that mirrors the public page.
- Arabic only (`title_ar`, `description_ar`).

## Non-goals

- Multiple pages / slugs / listing.
- English fields.
- Linking to any existing feature (journey, passport, chat, etc.).
- Editing logo or site name from this screen.

## Data

Table `guest_pages` (single row via `GuestPage::current()` / `firstOrCreate`):

| Column | Type | Notes |
|--------|------|--------|
| `title_ar` | string, nullable | Required for a useful page; enforced in FormRequest when saving non-empty intent — all new columns nullable per project rule |
| `description_ar` | text, nullable | |
| `image_path` | string, nullable | Stored on public disk under e.g. `guest-page/` |

No soft deletes. No publish flag in v1 — saving is enough for public visibility. Empty fields simply omit those elements on the public page (logo + site name still show).

## Branding (fixed)

- Logo: `/branding/logo.png` (light) — same asset as login/admin headers.
- Site name display: `رحلة المعرفة بمهارات المستقبل` (matches SEO / login copy).
- Colors / typography: existing site identity (teal `#38a093`, navy `#244450`, coral accent as used elsewhere). Do not invent a parallel theme.

## Routes & API

### Public (frontend)

- `GET /guest` — guest page (no route guard).

### Public API

- `GET /api/v1/public/guest-page`  
  Envelope: `{ success, data: { title_ar, description_ar, image_url } }`  
  `image_url` is absolute/public storage URL or `null`.

### Admin API (auth + admin role)

- `GET /api/v1/admin/guest-page` — same payload shape for the editor.
- `PUT /api/v1/admin/guest-page` — multipart or JSON:
  - `title_ar` (string, max length)
  - `description_ar` (string)
  - `image` (optional file: jpeg/png/webp, size limit consistent with other uploads)
  - optional `remove_image` boolean to clear image

Idempotency: follow project write-endpoint conventions (`Idempotency-Key` where other admin PUTs do).

## Admin UI

- Path: `/admin/guest-page`
- Nav: one item under admin sidebar (label e.g. `صفحة الضيف`).
- Layout: form (title, description, image upload/replace/remove) + **live preview** panel.
- Preview uses the same presentational component as the public page, fed by local form state (updates before save).
- Form errors: project standard (`handleFormError`, `FieldError`, sonner).
- Success toast on save.

## Public UI

- Full viewport, RTL.
- Header strip: logo + site name (not a dashboard chrome).
- Main: centered column — `h1` → `p` → image (image only if URL present).
- No login CTA required in v1 (page is content-only).
- Loading / empty: still show branding; omit missing title/description/image without error chrome.

## Shared component

- `GuestPageView` (props: `title`, `description`, `imageUrl`, optional `preview` flag for scale/frame in admin).
- Used by `/guest` and admin preview so layout cannot drift.

## Testing

- Feature tests: public GET returns data; admin GET/PUT authz; image upload sets `image_path` and public URL; guest page readable without auth.
- No destructive artisan against dev DB.

## Out of scope follow-ups (explicit)

- Draft / publish toggle.
- SEO fields beyond default site SEO wrapper if already used on public pages.
- Multiple guest pages.
