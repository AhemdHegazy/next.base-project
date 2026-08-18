# Workshop podcast audio — design

**Date:** 2026-08-04
**Branch:** `feature/activity-visual-layout-admin`

## Problem

A workshop (`SupportingResource`) of type `podcast` can only carry an external URL. Admins
have no way to upload an audio file, and students get a bare `<audio controls>` element for
the file case that is unreachable in practice.

Three gaps in today's code:

1. `needsFile` in the admin dialog covers only `pdf` and `study`, so no podcast can ever get
   a file.
2. Validation forces `url` for every podcast (`required_if:type,video_youtube,podcast,link`),
   so even a hand-crafted file-only podcast is rejected.
3. The student page drops *any* external podcast URL into an `<iframe>`. That renders blank
   for a raw `.mp3` link and for every host sending `X-Frame-Options: DENY`.

## Requirements

- Admin chooses per podcast: external link **or** uploaded audio file.
- An uploaded file is sent **before** the form is submitted, with a **real** progress bar, and
  Save stays disabled until the upload finishes.
- Students get a proper audio player.

## Data model — no migration

`is_podcast_external` is already derived as `type === 'podcast' && url && !file_path`. If a
podcast stores **exactly one** of `url` / `file_path`, that flag remains correct with no
schema change. Duration is not persisted — the player reads it from the media element.

Two new derived attributes keep source detection in one testable place, following the
existing `youtube_embed_id` precedent:

| `podcast_kind` | condition | student renders |
|---|---|---|
| `file` | `file_path` set | our player, `src = file_url` |
| `audio_url` | url path ends `.mp3/.m4a/.aac/.wav/.ogg/.oga/.webm` | our player, `src = url` |
| `embed` | Spotify / SoundCloud / Apple Podcasts / YouTube host | iframe on `podcast_embed_url` |
| `link` | anything else | "فتح الرابط" button |

`podcast_embed_url` is the normalized embeddable src:

- `open.spotify.com/{episode,show,track}/{id}` → `open.spotify.com/embed/{type}/{id}`
- `soundcloud.com/...` → `w.soundcloud.com/player/?url={encoded}`
- `podcasts.apple.com/...` → `embed.podcasts.apple.com/...`
- YouTube → reuses `youtube_embed_id`

Both attributes are `null` for non-podcast types.

## Backend

### Upload-first endpoint

`POST /admin/supporting-resources/upload-audio`, inside the existing admin route group so the
role guard already applies.

- `mimetypes:audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/ogg,audio/webm`
- `max:51200` (50 MB)
- stores to `public/supporting-resources/audio/tmp/`
- returns `{ path, url, name, size }`

### Save logic

`validatePayload` gains `podcast_source` (`link|file`, required when `type=podcast`):

- **`link`** — `url` required; `file_path` cleared and the previously referenced audio file
  deleted from disk.
- **`file`** — `audio_path` required, pinned by regex to
  `^supporting-resources/audio/tmp/[A-Za-z0-9._-]+$` **and** checked with `exists()` before
  use, so a crafted payload cannot reference an arbitrary path. The file is then *moved*
  tmp → `supporting-resources/audio/`; `url` is cleared; any previous audio file is deleted.
- On edit with no new upload the client omits `audio_path` and `file_path` is untouched.

The `url` rule drops `podcast` from its `required_if` list and gains the conditional above.

### Orphan cleanup

`php artisan workshops:prune-audio-tmp --hours=24`, scheduled daily. The target directory is a
hard-coded constant pointing at the tmp folder only — the command cannot reach a file that a
resource references.

## Serving audio to students

Straight from the public `file_url`, **not** proxied through the API the way `PdfViewer` is.
`Storage::response()` does not honour Range requests, so proxying 50 MB through Laravel would
break seeking and force a full download before playback starts. Media elements do not require
CORS for playback.

Trade-off, accepted: the audio URL is reachable by anyone holding it, without auth — the same
exposure the workshop gallery images already have.

## Frontend

### Real progress

`fetch` cannot report upload progress, so a new `laravelUpload()` is exported from
`src/integrations/laravel/client.ts` — XHR-based, reusing that module's `getBaseUrl`,
`buildUrl` and `LaravelApiError` so `handleFormError` keeps working unchanged.

Signature: `laravelUpload<T>(path, formData, { onProgress, signal, timeout })`. A 413 maps to
an Arabic "الملف أكبر من الحد المسموح" rather than a raw parse failure.

### Components

- `src/components/ui/audio-upload.tsx` — same visual language as `FileDropzone`, wired to the
  real request; closing the dialog mid-upload aborts the XHR. Deliberately a new component:
  `FileDropzone` is used by other pages and is not changed here.
- `src/components/ui/audio-player.tsx` — play/pause, seek bar with elapsed/total, ±15s skip,
  speed (1× / 1.25× / 1.5× / 2×), volume, Arabic `aria-label`s, RTL-correct.

### Admin dialog

Source toggle (رابط خارجي / ملف صوتي) rendered only for `type === 'podcast'`; `url` and audio
fields shown per the selected source; Save is `disabled={saving || uploading}`.

## Tests

Pest feature tests using `Storage::fake('public')`:

- upload-audio accepts an mp3, rejects an oversize file, rejects a non-audio file
- non-admin cannot call upload-audio
- podcast with `source=file` moves tmp → permanent and clears `url`
- podcast with `source=link` clears `file_path` and deletes the old file from disk
- switching an existing podcast between sources deletes the now-unreferenced file
- `audio_path` outside the tmp directory is rejected
- `podcast_kind` / `podcast_embed_url` detection per host and extension

The backend suite is pre-broken on this branch (212 failures on untouched code), so only the
new test file is run; a green full-suite result is not available to report.

## Ops

50 MB uploads require, and are not assumed to already have:

- `upload_max_filesize` ≥ 50M and `post_max_size` ≥ 50M in `php.ini`
- `client_max_body_size 50M` in nginx

Under PHP defaults (2M/8M) the upload fails before Laravel sees the request.

## Out of scope

`FileDropzone` and `ImageDropzone` still animate a simulated progress bar for PDF / study /
image workshops — the file is actually sent later, with the form. Left alone deliberately;
tracked as a separate task.
