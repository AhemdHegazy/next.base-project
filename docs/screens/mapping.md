# PSD layer → committed filename

Traceability from every committed screenshot back to its original Photoshop layer in
`psd/Untitled-1.psd`.

- **PSD layer** — the layer's original name inside the PSD group. Meaningless on its own
  (`Layer 57`), which is why the files were renamed.
- **PSD order** — stacking order inside the group, bottom → top. This is the numeric prefix
  on the raw export. It is *not* the user flow.
- **Export** — the raw file in [`../../psd/psd_layers/`](../../psd/psd_layers/), which is
  never edited or deleted.
- **Committed** — the renamed, flattened file under [`../screenshots/`](../screenshots/).

Cross-check against [`../../psd/psd_layers/_index.csv`](../../psd/psd_layers/_index.csv),
which also carries each layer's bounding box.

No two exports were byte-identical, so nothing was de-duplicated — all 58 screens are
distinct captures.

---

## Facilitator (`Teacher/` → `docs/screenshots/teacher/`)

| PSD layer | PSD order | Export | Committed |
|---|---|---|---|
| `Layer 14` | 05 | `Teacher/05_Layer-14.png` | `01-journey-dashboard.png` |
| `Layer 2` | 01 | `Teacher/01_Layer-2.png` | `02-task-queue-attendance-intro.png` |
| `Layer 3` | 02 | `Teacher/02_Layer-3.png` | `03-attendance-roster-intro-saved.png` |
| `Layer 5` | 03 | `Teacher/03_Layer-5.png` | `04-task-queue-attendance-council.png` |
| `Layer 6` | 04 | `Teacher/04_Layer-6.png` | `05-attendance-roster-council-saved.png` |
| `Layer 23` | 10 | `Teacher/10_Layer-23.png` | `06-attendance-roster-workshop-saved.png` |
| `Layer 15` | 06 | `Teacher/06_Layer-15.png` | `07-submission-review-reflection.png` |
| `Layer 20` | 08 | `Teacher/08_Layer-20.png` | `08-submission-review-guided-reading.png` |
| `Layer 21` | 09 | `Teacher/09_Layer-21.png` | `09-submission-review-guided-reading-decision.png` |
| `Layer 32` | 11 | `Teacher/11_Layer-32.png` | `10-submission-review-skill-plan.png` |
| `Layer 33` | 12 | `Teacher/12_Layer-33__full.png` ⚠️ | `11-submission-review-skill-plan-decision.png` |
| `Layer 36` | 13 | `Teacher/13_Layer-36.png` | `12-submission-review-community.png` |
| `Layer 37` | 14 | `Teacher/14_Layer-37.png` | `13-submission-review-community-decision.png` |
| `Layer 40` | 15 | `Teacher/15_Layer-40.png` | `14-submission-review-knowledge-map.png` |
| `Layer 45` | 16 | `Teacher/16_Layer-45.png` | `15-submission-review-compass.png` |
| `Layer 16` | 07 | `Teacher/07_Layer-16.png` | `16-task-queue-empty.png` |
| `Layer 56` | 17 | `Teacher/17_Layer-56.png` | `17-chat-no-conversation.png` |
| `Layer 58` | 18 | `Teacher/18_Layer-58.png` | `18-chat-conversation.png` |

⚠️ `Layer 33` is the only screen imported from the `__full` variant. Its layer is 1962 px
wide against an 1825 px canvas, so the canvas-size export clipped the sidebar off the right
edge. Every other screen uses the canvas-size export.

---

## Student (`Student/` → `docs/screenshots/student/`)

| PSD layer | PSD order | Export | Committed |
|---|---|---|---|
| `Layer 26` | 15 | `Student/15_Layer-26.png` | `01-dashboard.png` |
| `Layer 29` | 18 | `Student/18_Layer-29.png` | `02-journey-map.png` |
| `Layer 28` | 17 | `Student/17_Layer-28.png` | `03-journey-path.png` |
| `Layer 27` | 16 | `Student/16_Layer-27.png` | `04-journey-list.png` |
| `Layer 1` | 01 | `Student/01_Layer-1.png` | `05-activity-intro-meeting-locked.png` |
| `Layer 4` | 02 | `Student/02_Layer-4.png` | `06-activity-intro-meeting-approved.png` |
| `Layer 7` | 03 | `Student/03_Layer-7.png` | `07-activity-ambassadors-council-locked.png` |
| `Layer 8` | 04 | `Student/04_Layer-8.png` | `08-activity-ambassadors-council-approved.png` |
| `Layer 9` | 05 | `Student/05_Layer-9.png` | `09-activity-pre-assessment-start.png` |
| `Layer 10` | 06 | `Student/06_Layer-10.png` | `10-assessment-questions.png` |
| `Layer 11` | 07 | `Student/07_Layer-11.png` | `11-assessment-submit-dialog.png` |
| `Layer 12` | 08 | `Student/08_Layer-12.png` | `12-activity-reflection-draft.png` |
| `Layer 13` | 09 | `Student/09_Layer-13.png` | `13-activity-reflection-submitted.png` |
| `Layer 17` | 10 | `Student/10_Layer-17.png` | `14-activity-reflection-approved.png` |
| `Layer 18` | 11 | `Student/11_Layer-18.png` | `15-activity-guided-reading-draft.png` |
| `Layer 19` | 12 | `Student/12_Layer-19.png` | `16-activity-guided-reading-submitted.png` |
| `Layer 22` | 13 | `Student/13_Layer-22.png` | `17-activity-workshops-locked.png` |
| `Layer 24` | 14 | `Student/14_Layer-24.png` | `18-activity-workshops-approved.png` |
| `Layer 25` | 19 | `Student/19_Layer-25.png` | `19-activity-skill-plan-assessment-summary.png` |
| `Layer 30` | 20 | `Student/20_Layer-30.png` | `20-activity-skill-plan-sections.png` |
| `Layer 31` | 21 | `Student/21_Layer-31.png` | `21-activity-skill-plan-action-plan.png` |
| `Layer 34` | 22 | `Student/22_Layer-34.png` | `22-activity-community-step1-expectations.png` |
| `Layer 35` | 23 | `Student/23_Layer-35.png` | `23-activity-community-step2-domains.png` |
| `Layer 38` | 24 | `Student/24_Layer-38.png` | `24-activity-knowledge-map-step1-expectations.png` |
| `Layer 39` | 25 | `Student/25_Layer-39.png` | `25-activity-knowledge-map-step2-map.png` |
| `Layer 41` | 26 | `Student/26_Layer-41.png` | `26-activity-compass-step1-intro.png` |
| `Layer 42` | 27 | `Student/27_Layer-42.png` | `27-activity-compass-step2-orientation.png` |
| `Layer 43` | 28 | `Student/28_Layer-43.png` | `28-activity-compass-step3-future-path.png` |
| `Layer 44` | 29 | `Student/29_Layer-44.png` | `29-activity-compass-submitted.png` |
| `Layer 46` | 30 | `Student/30_Layer-46.png` | `30-activity-post-assessment-start.png` |
| `Layer 47` | 31 | `Student/31_Layer-47.png` | `31-journey-celebration-dialog.png` |
| `Layer 48` | 32 | `Student/32_Layer-48.png` | `32-achievements.png` |
| `Layer 52` | 36 | `Student/36_Layer-52.png` | `33-passport.png` |
| `Layer 51` | 35 | `Student/35_Layer-51.png` | `34-passport-pdf.png` |
| `Layer 49` | 33 | `Student/33_Layer-49.png` | `35-workshops.png` |
| `Layer 53` | 37 | `Student/37_Layer-53.png` | `36-docs.png` |
| `Layer 50` | 34 | `Student/34_Layer-50.png` | `37-notifications.png` |
| `Layer 57` | 40 | `Student/40_Layer-57.png` | `38-chat.png` |
| `Layer 54` | 38 | `Student/38_Layer-54.png` | `39-profile-personal.png` |
| `Layer 55` | 39 | `Student/39_Layer-55.png` | `40-profile-password.png` |

---

## Unused raw exports

These stay in `psd/psd_layers/` but are not committed as documentation:

- `01_Background.png` — the empty canvas.
- All `*__full.png` variants except `Teacher/12_Layer-33__full.png`. They are full-bleed
  re-exports of layers that overflowed the canvas by a few pixels; in every other case the
  canvas-size export shows the whole screen.
