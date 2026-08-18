# Activity Visual Canvas Admin Report

## 1. Scope

Implemented the React admin editor for per-activity visual layouts. No student runtime canvas was added, and no backend schemas or routes were changed in this phase.

## 2. Admin Entry Point

Admins upload activity artwork from the existing activity edit sheet:

- Page: `/admin/journeys/{journeyId}/stations/{stationId}/steps`
- Alternate phase activity page: `/admin/journeys/{journeyId}/phases/{phaseId}/activities`
- Open an existing activity with the pencil action.
- Tab: `التصميم التفاعلي`
- Upload section: `صورة الخلفية`

The editor receives the selected activity object and saves with `activity.id`. Activity type is used only to constrain legal bindings.

## 3. API Methods Added

Added typed methods in `src/services/adminApiService.ts`:

- `getActivityVisualLayout(activityId)`
- `updateActivityVisualLayout(activityId, payload)`
- `uploadActivityVisualLayoutBackground(activityId, file)`
- `removeActivityVisualLayoutBackground(activityId)`
- `deleteActivityVisualLayout(activityId)`

The methods reuse the existing Laravel client, preserve auth/header behavior, use `FormData` for upload, and expose Laravel validation details through existing error extraction.

## 4. Editor Architecture

New frontend modules:

- `src/types/activityVisualLayout.ts`: visual layout, element, binding, state, and upload response types.
- `src/lib/activity-visual-layout.ts`: percentage coordinate math, default elements/layout, binding allow-list helpers, preview labels, serialization, validation.
- `src/components/admin/activity-visual/ActivityVisualLayoutEditor.tsx`: admin editor UI.

`StepListPage` now wraps the existing activity form in tabs and places the visual editor in the `التصميم التفاعلي` tab for saved activities.

## 5. Coordinate Model

- `x`, `y`, `width`, and `height` are persisted as percentages.
- `left` and `top` are physical coordinates from the artwork's left/top edge.
- RTL is preserved for text and controls, but coordinates are not mirrored.
- Drag and resize convert browser pixels into percentages against the rendered canvas rectangle.

## 6. Supported Elements

The toolbox exposes the backend-supported v1 types:

- `textarea`
- `text_input`
- `select`
- `checkbox`
- `radio_group`
- `assessment_action`
- `attendance_status`
- `static_label`

Elements can be selected, dragged, resized, moved by keyboard arrows, deleted, duplicated, reordered by `z_index`, and locked/unlocked.

## 7. Binding Behavior

Binding choices are controlled by activity type and existing config:

- `reflection`, `reflection_ambassador`, `reflection_space`: `content:text`
- `guided_reading`: real configured prompt/category ids, `reflection` or `questions`
- `attendance`: `attendance_status`
- `assessment`, `assessment_pre`, `assessment_post`: `assessment_action`
- Unsupported types: static labels only unless future approved bindings are added

The editor validates illegal bindings before save and surfaces backend validation keys when the server rejects a payload.

## 8. Preview States

The preview selector includes:

- `not_started`
- `in_progress`
- `submitted`
- `approved`
- `attendance_pending`
- `attendance_registered`
- `assessment_not_started`
- `assessment_in_progress`
- `assessment_completed`

Attendance pending applies CSS grayscale when `pending_effect` is `grayscale`. Assessment action text changes between `ابدأ التقييم`, `استكمال التقييم`, and `عرض النتائج`. Preview does not call attendance, assessment, save, or submit endpoints.

## 9. Upload Behavior

- Accepts WebP, PNG, JPEG/JPG.
- SVG is not accepted.
- Client validates MIME, 6MB max size, and practical image dimensions before upload.
- Backend remains authoritative.
- Replacing/removing images refreshes the layout state and preserves current elements in the editor.
- One colored image is used; grayscale is CSS only.

## 10. Responsive Preview

The editor offers desktop, tablet, and 390px preview widths. The same percentage layout remains the single source of truth. A warning appears when elements become too small in the selected preview width.

## 11. Accessibility

- Toolbox buttons are keyboard reachable.
- Canvas elements are focusable buttons with accessible labels.
- Arrow keys move selected elements.
- Property fields use labels.
- Preview controls have accessible names.
- Focus rings are visible through existing shadcn button/input styles.
- Arabic RTL is preserved inside the editor while coordinates remain physical.

## 12. Tests

Added frontend tests:

- `src/lib/activity-visual-layout.test.ts`: 26 tests for coordinate conversion, clamping, add/duplicate/delete/reorder modeling, keyboard movement math, bindings, preview states, serialization, dirty detection, validation mapping, image/layout deletion modeling, and no RTL mirroring.
- `src/services/adminApiService.activityVisualLayout.test.ts`: 5 tests for routes, PUT payload, upload `FormData`, background removal, and layout deletion.

Results:

- Targeted new tests: 31 passed.
- Full frontend tests: 7 files / 143 tests passed.

## 13. Browser Verification

Local dev server ran at `http://127.0.0.1:8080/`.

Verified with system Edge through Playwright:

- 1366 x 768: unauthenticated access to `/admin/journeys/1/stations/1/steps` redirects to `/admin/login`.
- 390 x 844: unauthenticated access to `/admin/journeys/1/stations/1/steps` redirects to `/admin/login`.

Not completed in this environment:

- Authenticated upload/drag/resize/save/reload verification for real attendance, reflection_space, guided_reading, assessment_pre, and assessment_post activities. This needs a working admin session and backend data.

## 14. Baseline Diff

- `npx tsc -p tsconfig.app.json --noEmit`: still exits 1 with the documented project-wide baseline errors. No new diagnostics referenced the visual layout editor/types/helpers/tests.
- `npm run lint`: still reports 62 problems (27 errors / 35 warnings), matching the documented baseline. New visual layout files had no errors; targeted changed-file lint only reported the pre-existing `StepListPage` fast-refresh warning.
- `npm run build`: passes.
- `npm run test`: passes, now 7 files / 143 tests.

## 15. Files Changed

Frontend:

- `src/components/admin/activity-visual/ActivityVisualLayoutEditor.tsx`
- `src/lib/activity-visual-layout.ts`
- `src/lib/activity-visual-layout.test.ts`
- `src/pages/admin/StepListPage.tsx`
- `src/services/adminApiService.ts`
- `src/services/adminApiService.activityVisualLayout.test.ts`
- `src/types/activityVisualLayout.ts`

Docs:

- `docs/moather-mahary/ACTIVITY-VISUAL-CANVAS-ADMIN-REPORT.md`
- `docs/moather-mahary/ACTIVITY-VISUAL-CANVAS-PLAN.md`
- `docs/moather-mahary/AGENT-HANDOFF.md`

Backend files from the previous backend foundation remain in the working tree unchanged by this admin phase.

## 16. Unresolved Risks

- The backend admin resource does not expose `background_image_original_name`; the UI shows the selected upload filename only when available locally.
- Upload progress is displayed as an in-flight state, not byte-level progress, because the existing fetch-based Laravel client does not expose upload progress callbacks.
- Full authenticated browser verification is still pending.
- `checkbox` is supported by the backend enum, but v1 binding allow-lists currently do not make it valid for the implemented activity contracts.

## 17. Next Task

Implement the generic student runtime canvas that consumes `activity.visual_layout` while preserving existing `ActivityRenderer`, save/submit, attendance, and assessment flows.
