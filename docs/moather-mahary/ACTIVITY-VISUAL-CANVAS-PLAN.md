# Activity Visual Canvas Plan

## Title and Metadata

- Feature: Per-activity visual canvas for journey activities
- Project: رحلة المؤثر المهاري
- Author: Codex
- Date: 2026-07-20
- Status: Backend foundation, React admin editor, and attendance student runtime canvas implemented; remaining student adapters pending
- Repository audited: `D:\Projects\Devolopment\bis.socitiesskill`
- Backend audited: `D:\Projects\Devolopment\bis.socitiesskill\backend`

## Current Audit

The current implementation has no activity-owned visual canvas. Activity presentation is still driven by `Activity.type`, normalized `config_json`, and each component's own UI.

Existing activity-specific support:

- `activities.config_json` exists and is normalized by `App\Domain\Journey\ActivityConfig`.
- `ActivityResource` returns `{ id, type, title, order, grade, config, locked }` for the unified student renderer.
- `ActivityRenderer` owns migrated activity rendering, lock display, save/submit calls, celebration, submitted banner, and approved grade card.
- `StepViewPage` routes registered types through `ActivityRenderer`; legacy types still render via a switch.
- Admin `StepListPage` can create/edit steps and type-specific `config_json`, but has no image upload, no canvas editor, and no visual layout fields.
- `Activity` has no image, storage, layout, or visual-canvas fields.
- `JourneyStepController` and `JourneyPhaseActivityController` accept ordinary JSON payloads only for activity creation/update.
- Passport design already has a useful adjacent pattern: public-disk image upload, percent-based placement fields, and validation. Its ownership is `journey_id + category_id`, so it is not reusable as the activity owner model.

Important preserved flows:

- Attendance is facilitator-owned. The student cannot save or submit attendance. Approval arrives as the existing submission status.
- Assessments start/continue through the existing assessment attempt flow. `SyncAssessmentStepSubmission` remains the bridge from completed attempt to journey submission.
- Reflection payloads remain `{ text, _type }`.
- Guided reading payloads remain `{ responses: [{ category_id, name_ar, reflection, questions }] }`.
- Existing student endpoints remain `POST /api/v1/student/journey/steps/{step}/save` and `POST /api/v1/student/journey/steps/{step}/submit`.

## Context

The new product requirement is that activity artwork and interactive placement are configured per individual `Activity` record. Two activities with the same type may have different background artwork, field positions, button positions, number of interactive elements, and visual states.

This must not become a type-level layout registry. The primary owner is `activity_id`. Activity type only determines which bindings and element behaviors are legal for that one activity.

This plan is additive. It does not implement code, change existing answer shapes, or replace attendance/assessment business rules.

## Functional Requirements

- FR-1: The system MUST allow each `Activity` record to own its own visual background and layout.
- FR-2: The system MUST NOT bind visual layouts only by activity type.
- FR-3: The system MUST keep existing `content_json` keys unchanged.
- FR-4: The system MUST render a single uploaded colored image as grayscale for attendance before facilitator registration, using CSS `filter`.
- FR-5: The system MUST NOT store student answers inside images.
- FR-6: The system MUST use physical `left` and `top` percentage coordinates measured from the artwork's left/top edges.
- FR-7: The system MUST preserve RTL text behavior without mirroring the artwork or coordinates.
- FR-8: The system MUST preserve `ActivityRenderer`, save/submit endpoints, attendance flow, assessment attempt flow, lock rules, and server-authoritative scoring.
- FR-9: The admin Journey Editor MUST provide a per-activity visual layout editor for upload, preview, positioning, binding, and validation.
- FR-10: Student rendering MUST fall back to the existing component UI when an activity has no visual canvas configured.

## Non-Functional Requirements

- NFR-1: Visual layout reads MUST add no extra student write requests.
- NFR-2: Background images SHOULD load from the existing Laravel public disk and be cacheable by URL.
- NFR-3: Canvas controls MUST be keyboard reachable and screen-reader labeled.
- NFR-4: The layout renderer MUST remain usable at desktop, tablet, and mobile widths.
- NFR-5: Upload validation MUST reject non-images and oversized files before storage.
- NFR-6: Admin preview SHOULD match student rendering closely enough that percentage positions do not drift.

## Architecture

Introduce an activity-owned `visual` block, separate from `config_json`.

`config_json` remains the business configuration contract consumed by `ActivityConfig`. The visual canvas stores presentation only: background, placement, style, and binding metadata. It must not change validation, scoring, lock progression, assessment attempts, attendance approval, or stored answer keys.

Student architecture:

1. `StepController@show` returns `activity.visual` through `ActivityResource`.
2. `ActivityRenderer` continues to resolve the activity type and status.
3. A generic `ActivityVisualCanvas` renders when `activity.visual.enabled === true` and a background exists.
4. Type-specific adapters provide the existing behavior for each positioned element.
5. If the visual block is absent, invalid, or disabled, the current activity component renders exactly as it does today.

Admin architecture:

1. `StepListPage` keeps the basic metadata sheet.
2. Each activity row gets a "Visual layout" action.
3. The visual layout editor opens a dedicated screen or sheet scoped to one activity id.
4. The editor uploads the activity background, shows the artwork stage, and lets admins add, move, resize, bind, and preview elements.
5. The editor saves only the activity-owned visual fields.

## Database Changes

Backend foundation status: complete for the first implementation phase. The implementation uses a dedicated one-to-one table owned by `activity_id`, rather than adding the visual columns directly to `activities`.

Create `activity_visual_layouts`:

| Field | Type | Purpose |
|---|---|---|
| `id` | bigint | Primary key. |
| `activity_id` | foreign id unique | One optional layout per activity; cascades on activity delete. |
| `schema_version` | unsigned tiny integer | Versioned layout schema. V1 is the only supported version. |
| `background_image_path` | string nullable | Public-disk path for the colored background image. |
| `background_image_original_name` | string nullable | Admin-only upload name retained for audit/admin display. |
| `aspect_ratio` | decimal nullable | Uploaded image or admin-authored canvas ratio. |
| `image_fit` | enum `contain`, `cover` | How the background is fit by future renderers. |
| `pending_effect` | enum `none`, `grayscale` | Render-state hint; grayscale remains CSS-only. |
| `overlay_opacity` | unsigned tiny integer | Controlled 0-100 overlay opacity. |
| `elements_json` | json nullable | Versioned element layout. |
| `settings_json` | json nullable | Controlled layout settings. |

Rationale:

- The table is additive, nullable where appropriate, and safe for existing activities.
- `activity_id` is unique, so a layout belongs to exactly one activity record.
- Two activities with the same type can have completely different rows.
- A separate `activity_visual_assets` table is unnecessary for v1 because one colored image is enough. Add it later only if multiple backgrounds per activity become a real requirement.

`Activity` owns a `visualLayout()` relation. `ActivityVisualLayout` owns casts for `elements_json` and `settings_json`. No migration touches student submissions.

## Storage Strategy

- Store images under `public` disk, for example `journey/activity-visuals/{activity_id}/background.{ext}` or hashed filenames in that folder.
- Delete the old background file when replaced or explicitly removed.
- Do not delete files during rollback unless the migration created them; storage cleanup should be handled by application code.
- Use `Storage::disk('public')->url($path)` for student/admin URLs, matching the passport design pattern.
- Store only the clean uploaded color artwork. Attendance grayscale is a render state, not a second file.

## Image Upload Validation

Admin upload validation SHOULD include:

- `image`
- mime/type allow-list: `jpg`, `jpeg`, `png`, `webp`
- max file size: 6 MB initially, aligned with passport inner image limits
- minimum dimensions: 800 x 450 recommended for usable positioning
- maximum dimensions: 6000 x 4000 recommended to avoid oversized admin previews
- reject SVG for v1 unless a separate sanitization policy is approved

Validation responses should use field keys the admin form can map, such as `visual_background`.

## Visual Layout JSON

Implemented v1 shape:

```json
{
  "schema_version": 1,
  "aspect_ratio": 1.7778,
  "image_fit": "contain",
  "pending_effect": "grayscale",
  "overlay_opacity": 0,
  "elements": [
    {
      "id": "el_status_1",
      "type": "attendance_status",
      "x": 42.5,
      "y": 18.0,
      "width": 20.0,
      "height": 8.0,
      "z_index": 10,
      "binding": { "kind": "attendance_status" },
      "text_align": "center",
      "font_size": 16,
      "style": { "color": "#1a1a1a" },
      "accessible_label_ar": "حالة الحضور"
    }
  ],
  "settings": { "coordinate_mode": "physical_percent" }
}
```

Rules:

- `x`, `y`, `width`, and `height` are percentages from `0` to `100`.
- `left: ${x}%` and `top: ${y}%` are always physical coordinates.
- Coordinates are never flipped in RTL.
- Element rectangles must remain inside canvas bounds.
- `id` is stable and generated on creation.
- `z_index` controls stacking only within the canvas.
- `style` is presentation metadata only.
- `binding` determines what existing field, status, or action the element uses.

## Supported Element Types

V1 element types:

- `textarea`: editable multi-line answer field.
- `text_input`: editable single-line answer field, only when the type binding allows it.
- `select`: controlled options, only when the type binding allows it.
- `checkbox`: controlled boolean input, only when the type binding allows it.
- `radio_group`: controlled options, only when the type binding allows it.
- `assessment_action`: invokes the existing assessment action flow.
- `attendance_status`: read-only attendance status over artwork.
- `static_label`: admin-authored helper text with no content binding.

Later element types MAY include `select`, `checkbox_group`, or `hotspot_button`, but only when a real activity already has a matching answer contract.

## Field Binding Model

Bindings are allow-listed per activity type. The admin editor must not allow arbitrary JSON paths.

Attendance:

- `attendance_status`: displays "not registered / waiting" before approval and "registered" after facilitator approval.
- The visual state reads existing submission status only.
- No student answer binding exists.

Reflection and reflection space:

- `reflection.text`: binds to the existing `content_json.text` field.
- Multiple visual textarea elements are allowed only through a compatibility composition model:
  - The stored key remains `text`.
  - Each visual textarea has a `section_id`.
  - The client composes/decomposes the single `text` value using stable section markers that remain plain text.
  - If this composition is considered too risky for existing submissions, v1 should restrict reflection/reflection_space to one editable `reflection.text` element per activity until a separate compatibility decision is approved.
- No new top-level `content_json` keys are introduced.

Guided reading:

- `guided_reading.responses[category_id].reflection`
- `guided_reading.responses[category_id].questions`
- The editor must populate category choices from the real guided-reading loader/config context, not from free text.
- The student payload remains the current `responses` array.

Assessment pre/post:

- `assessment.action`: renders the existing assessment action.
- The button state reads `assessment_id`, `current_attempt`, and submission status from the existing payload.
- It must call the existing assessment start/continue/results behavior, not a new assessment endpoint.

Generic labels:

- `label.static`: admin-authored display text.
- `readonly_value.*`: type-approved read-only data only.

## Attendance Grayscale Behavior

Attendance visual state:

- Before facilitator registration: render the uploaded colored image with `filter: grayscale(1)`.
- After facilitator registration/approval: render the same image with no grayscale filter.
- The status text element displays the current attendance state over the image.
- The student still cannot save or submit attendance.
- The teacher still registers attendance through the existing attendance roster/controller.

Do not upload a separate grayscale image. Do not derive attendance from client state. Use submission status from the server.

## Reflection and Guided Reading Text Binding

Reflection:

- The visual textarea edits `text`.
- Autosave and submit still call the existing `ActivityRenderer` `onSave`.
- Server normalization still stamps `_type`.

Reflection space:

- The existing markdown editor can be placed as `markdown_textarea`.
- Pre-assessment score context remains read-only and may be shown as normal component chrome or as approved `readonly_value` elements later.
- Multiple textareas require the composition strategy above; this should be approved before implementation if the product requires distinct sections.

Guided reading:

- The canvas does not invent prompts.
- Every textarea must bind to a real category row and one of the existing fields: `reflection` or `questions`.
- Category names/prompts continue to resolve from the backend loader.
- Submit validation stays the same: each required response field is validated by existing rules.

## Assessment Action State Behavior

For `assessment_pre` and `assessment_post`, the visual button text is:

- Before completion and no in-progress attempt: `ابدأ التقييم`.
- With in-progress attempt: `متابعة التقييم`.
- After completed/submitted/approved: `عرض النتائج`.

The button action:

- Starts via existing `studentApi.attempts.start(assessmentId)` when no attempt exists.
- Continues via `/assessment/{attemptId}/take` for in-progress attempts.
- Shows results through the existing results route/dialog after completion.
- Does not submit journey content directly.
- Does not duplicate `SyncAssessmentStepSubmission`.

The current `AssessmentStep` auto-navigation behavior should be revisited during implementation. The visual-canvas requirement implies an explicit positioned button, so the migration should stop auto-opening the assessment only when that behavior is deliberately approved and tested.

## Frontend Rendering Architecture

Add these frontend concepts later:

- `ActivityVisualCanvas`: generic image stage and percentage-positioned elements.
- `visualCanvasTypes.ts`: shared TypeScript types for visual layout.
- `activityVisualBindings.ts`: per-type binding allow-list and binding adapters.
- `useCanvasBox`: ResizeObserver hook to scale font/control sizing from rendered canvas dimensions.
- `VisualElementRenderer`: maps element type plus binding to UI.

Rendering flow:

1. `ActivityRenderer` resolves status, read-only state, value, and `onSave`.
2. If visual canvas is configured and supported for that activity type, render `ActivityVisualCanvas`.
3. The canvas receives the same component contract: `config`, `value`, `status`, `readOnly`, and `onSave`.
4. The canvas delegates field reads/writes to binding adapters.
5. Existing activity component remains fallback.

This keeps activity behavior in one place and visual placement in another.

## Admin Layout Editor

The admin editor should support:

- Open from each activity row by `activity_id`.
- Upload, replace, preview, and remove one background image.
- Edit image alt text.
- Add supported element types for the selected activity type.
- Drag and resize elements on the artwork.
- Edit exact `x`, `y`, `w`, `h` percentages in numeric inputs.
- Choose bindings from an allow-listed dropdown.
- Preview status variants, especially attendance not-registered/registered and assessment before/after completion.
- Validate missing required bindings before save.
- Copy a layout from another activity as a convenience, but save the copy to the current `activity_id`.

The editor must make the ownership obvious: "This layout belongs to this activity only."

## Percentage Coordinate Model

- Coordinates are physical, not logical.
- `x` means percentage from the artwork's left edge.
- `y` means percentage from the artwork's top edge.
- `w` and `h` mean percentage of the artwork width/height.
- RTL changes text direction inside elements, not element coordinates.
- Admin drag math should use the displayed image rectangle, not the browser viewport.
- Use the same coordinate math in admin preview and student render.

## Responsive Behavior

- The background stage uses the uploaded image aspect ratio.
- The image renders with `object-fit: contain` inside a responsive max-width wrapper.
- Elements scale with the image rectangle, not viewport width.
- Text controls should use percentage boxes plus min/max CSS clamps for font size and padding.
- On very small screens, large textareas may expand below the artwork only if the layout declares a `mobile_fallback` for that element.
- The default mobile behavior remains faithful to coordinates and may allow internal scrolling for large text areas.
- Existing non-canvas component UI remains fallback if the configured layout is unusable.

## Accessibility

- Background image needs meaningful alt text or an empty decorative alt if all meaning exists in fields.
- Every input element needs an accessible label from binding metadata or `a11y_label_ar`.
- Buttons must expose the same action labels as visible text.
- Status text should be announced with `aria-live="polite"` only when it changes.
- Keyboard focus order follows element `z`/creation order unless admin provides an explicit `tab_order`.
- Do not make the canvas the only accessible surface: editable controls must be real form controls.
- Color and grayscale must not be the only status cue; attendance also needs text.

## API Contracts

Student activity response extends `ActivityResource`:

```ts
interface ActivityResource {
  id: number;
  type: string;
  title: string;
  order: number;
  grade: { lower: number | null; upper: number | null };
  config: Record<string, unknown>;
  locked: boolean;
  visual_layout: ActivityVisualLayout | null;
}

interface ActivityVisualLayout {
  schema_version: 1;
  background_image_url: string | null;
  aspect_ratio: number | null;
  image_fit: 'contain' | 'cover';
  pending_effect: 'none' | 'grayscale';
  overlay_opacity: number;
  elements: ActivityVisualElement[];
  settings: Record<string, unknown>;
}
```

Admin update contract options:

- Extend existing step/activity update endpoints to accept multipart only when visual fields are included, or
- Dedicated endpoints implemented:
  - `GET /api/v1/admin/activities/{activity}/visual-layout`
  - `PUT /api/v1/admin/activities/{activity}/visual-layout`
  - `POST /api/v1/admin/activities/{activity}/visual-layout/background`
  - `DELETE /api/v1/admin/activities/{activity}/visual-layout/background`
  - `DELETE /api/v1/admin/activities/{activity}/visual-layout`

Dedicated endpoints are recommended because they keep the existing metadata editor simple and avoid making every step update multipart-aware.

Admin visual save request:

```ts
interface UpdateActivityVisualRequest {
  layout: ActivityVisualLayout;
}
```

Backend validation must reject layouts whose bindings are not legal for the activity type.

## Backward Compatibility

- Existing activities have no `activity_visual_layouts` row and return `visual_layout: null`.
- Existing `config_json` keys remain unchanged.
- Existing `content_json` keys remain unchanged.
- Existing submissions are not migrated.
- Existing attendance and assessment endpoints remain authoritative.
- Existing map anchors remain unrelated. Activity visual canvas is for per-step artwork, not the journey world map.
- `ActivityConfig::normalize()` should not absorb visual layout; keep it business-config only.

## Migration Strategy

1. Add the additive `activity_visual_layouts` table. Complete.
2. Add model fillable/casts/accessors and `Activity::visualLayout()`. Complete.
3. Add backend schema validator and binding allow-lists. Complete.
4. Add read serialization to `ActivityResource`. Complete.
5. Add admin visual endpoints. Complete.
6. Add admin UI behind a feature path/action. Complete: existing activity edit sheet tab `التصميم التفاعلي`.
7. Add student renderer fallback and then per-type adapters.

No seed migration is required for existing activities. Admins can configure visuals manually per activity.

If legacy slide-derived layouts exist outside the database, import them only as per-activity rows after approval. Do not create type-level defaults that silently apply to every activity of a type.

## Test Plan

Backend tests:

- ActivityResource returns `visual: null` for existing activities.
- ActivityResource returns background URL and layout for a configured activity.
- Two activities with the same type return different visual layouts.
- Layout validation rejects illegal element types and illegal bindings for the activity type.
- Layout validation enforces `x/y/w/h` percentage ranges.
- Upload validation rejects non-images and oversized files.
- Replacing/removing background deletes the old public-disk file.
- Attendance student save/submit remains rejected.
- Assessment completion still syncs through `SyncAssessmentStepSubmission`.
- Guided reading save/submit payload remains the existing `responses` contract.
- Reflection save/submit payload remains the existing `text` contract.

Frontend tests:

- Percentage style conversion uses physical `left` and `top`.
- RTL does not mirror element coordinates.
- Attendance applies grayscale before approval and removes it after approval.
- Attendance status text renders independently of grayscale.
- Reflection textarea writes to `text`.
- Guided reading element writes to the correct `category_id` and field.
- Assessment action label switches between start, continue, and results states.
- Missing/invalid visual layout falls back to the existing component.

Browser verification:

- Desktop 1366 x 768.
- Tablet 768 x 1024.
- Mobile 390 x 844.
- At least one configured activity each for attendance, reflection_space, guided_reading, assessment_pre, and assessment_post.
- Verify no overlap, usable focus order, legible controls, and no artwork mirroring under RTL.

## Acceptance Criteria

- AC-1: Given two activities with type `reflection_space`, when each has a different visual layout, then each student step renders its own background and element positions.
- AC-2: Given an attendance activity with a colored image, when attendance is not approved, then the image is grayscale and the status text says attendance is pending.
- AC-3: Given the same attendance activity after facilitator approval, then the same image renders in color and the status text says attendance is registered.
- AC-4: Given a guided reading visual textarea bound to category 3 reflection, when the student saves, then the request still contains `responses[].category_id = 3` and `responses[].reflection`.
- AC-5: Given an assessment visual button before completion, when the student activates it, then the existing assessment attempt flow starts or continues.
- AC-6: Given an activity without visual configuration, when the student opens it, then the existing component UI renders.
- AC-7: Given RTL page direction, when a canvas renders, then coordinates remain measured from the physical left/top of the artwork.

## Out of Scope

- No code implementation in this planning task.
- No change to existing `content_json` keys.
- No type-level layout registry.
- No separate grayscale image upload.
- No storage of answers inside image files.
- No duplicate attendance flow.
- No duplicate assessment flow.
- No journey world-map anchor migration.
- No changes to scoring, locking, or facilitator approval rules.

## Ordered Tasks

1. Approve this plan and resolve the reflection-space multiple-textarea compatibility decision.
2. Add additive activity-owned visual persistence. Complete: `activity_visual_layouts`.
3. Add backend layout schema validation and activity-type binding allow-lists. Complete.
4. Add storage handling for one activity background image. Complete.
5. Expose optional `activity.visual_layout` from `ActivityResource`. Complete.
6. Add dedicated admin visual endpoints. Complete.
7. Add shared frontend visual canvas types and coordinate helpers. Complete for admin.
8. Build `ActivityVisualCanvas` with fallback behavior. Started: attendance runtime canvas complete.
9. Build the admin visual layout editor. Complete.
10. Add attendance visual adapter with CSS grayscale and status text. Complete.
11. Add reflection/reflection_space visual adapter preserving `text`.
12. Add guided_reading visual adapter after guided reading is migrated or with an explicit legacy bridge.
13. Add assessment_pre/assessment_post visual adapter using the existing attempt flow.
14. Add backend and frontend tests. Backend and admin-helper/API tests complete; student runtime tests pending.
15. Run browser verification across desktop, tablet, and mobile. Admin unauthenticated guard verified at 1366 x 768 and 390 x 844; authenticated editor/student scenario pending real session/data.
16. Update handoff docs with baselines, known gaps, and the next implementation task.
