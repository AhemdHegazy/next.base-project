# PROMPT — Screens Documentation from PSD Exports

> Paste this whole file into Claude Code from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`).

---

## Context

I exported every layer of a Photoshop mockup file into individual PNG screenshots.
Each layer is a **complete screen** of the platform UI (not a UI fragment) — so every
PNG is one full screen, RTL Arabic, at canvas size **1825×1311**.

The two roles covered are the **facilitator account** (`teacher` role, labelled **ميسر** in
the UI) and the **student account** (`student` role, labelled **طالب**). These are logged-in
in-app screens only — no landing/marketing pages.

**Source folder (already on disk, do not regenerate):**

```
docs/../psd/psd_layers/
├── 01_Background.png          ← empty canvas, ignore
├── Student/                   ← 41 screens  (01_Layer-1.png … 40_Layer-57.png)
├── Teacher/                   ← 18 screens  (01_Layer-2.png … 18_Layer-58.png)
└── _index.csv                 ← original PSD layer name, order, bbox per file
```

Notes on the export:

- Numeric prefix (`01_`, `02_`, …) = **stacking order inside the PSD group**, bottom → top.
  This is *probably* close to the real user flow but **is not guaranteed** — verify visually.
- Files ending in `__full.png` are duplicates of a layer that overflowed the canvas by a few
  pixels. **Ignore them** unless the canvas-size version is visibly clipped.
- PNGs have an alpha channel. Some have transparent edges. Flatten onto white before
  publishing so they render correctly in every markdown viewer.

---

## Goal

Turn these raw exports into a proper, permanent section of `/docs`:
renamed, committed screenshots + written documentation for every screen.

---

## Task

### Step 1 — Inventory and identify every screen

1. Read `psd/psd_layers/_index.csv` to get the file list and PSD order.
2. **Open and actually look at every PNG** in `Student/` and `Teacher/` (use the Read tool
   on the image files — do not guess from filenames, they are meaningless: `Layer 57` etc.).
3. For each screen record:
   - the **route** it corresponds to (cross-check against the real code in `src/` —
     the React Router config and page components are the source of truth)
   - the **screen title** as it appears in the Arabic UI (e.g. `المحادثات`, `الرحلة`, `التقارير`)
   - which **sidebar item** is active
   - the **state** shown — empty state, filled, modal open, loading, error, hover, etc.
     Several PNGs will be the *same* screen in *different states*; treat state as part of
     the identity, not as a duplicate to delete.
   - any **flow position** — is this step 2 of a 4-step wizard?

Produce this inventory first as a working table and **show it to me before renaming
anything**. I want to confirm the mapping before files move.

### Step 2 — Rename

Rename to stable, semantic, kebab-case English filenames that encode role, screen and state:

```
<nn>-<screen>[-<state>].png

teacher/
  01-login.png
  02-dashboard.png
  03-journey-overview.png
  04-journey-step-detail.png
  05-chat-conversations-empty.png
  06-chat-conversations-active.png
  ...
student/
  01-dashboard.png
  02-journey-map.png
  ...
```

Rules:

- `<nn>` is a **two-digit sequence in real user-flow order**, not PSD order. Renumber freely.
- Lowercase, ASCII only, hyphens — no spaces, no Arabic in filenames (they break some
  markdown/static-site toolchains). Arabic belongs in the doc text, not the path.
- If two files turn out to be pixel-identical, keep one and note the dedupe.
- Keep a mapping of `old PSD layer name → new filename` — I need it to trace back to the PSD.

### Step 3 — Place the files in the repo

- Destination: `docs/screenshots/teacher/` and `docs/screenshots/student/`
  (create the folders; `docs/images/` already exists and is used for business visuals —
  keep these separate).
- Flatten alpha onto a white background on the way in.
- If any file is over ~800 KB, losslessly optimise it (e.g. `oxipng`/`optipng`) — the repo
  should not gain 35 MB. Report the before/after total.
- `git add` the new folders. **Do not commit** — leave it staged, I will review.
- Do NOT delete `psd/psd_layers/` — that stays as the raw source of truth.

### Step 4 — Write the documentation

Create:

- `docs/screens/README.md` — index of all screens, grouped by role, each row linking to its
  section and showing a thumbnail reference. Include a short "how these were produced"
  note (exported from `psd/Untitled-1.psd`, one PNG per layer).
- `docs/screens/teacher.md` — one `##` section per facilitator (ميسر) screen.
- `docs/screens/student.md` — one `##` section per student (طالب) screen.

Each screen section must contain, in this order:

1. `## <nn> — <English screen name> (<Arabic UI title>)`
2. The embedded screenshot: `![...](../screenshots/teacher/02-dashboard.png)`
3. **Route** — the actual path from the router, e.g. `/teacher/journey`
4. **Who sees it** — role and any permission/state gate
5. **Purpose** — 1–2 sentences, what the user accomplishes here
6. **UI elements** — a table of the significant elements visible in the screenshot:
   element (Arabic label as shown) | type | behaviour / where it leads
7. **States** — link to the other screenshots of the same screen (empty / loading / error /
   modal) and say what triggers each
8. **Entry & exit** — which screens lead here, which screens this leads to
9. **Implementation** — the component file(s) in `src/` that render this, and the API
   endpoint(s) it calls. If the screen does not exist in code yet, say so explicitly:
   `> ⚠️ Not implemented — design only.` Never invent a file path.

Write the prose in **English**, but keep every user-facing string in **Arabic exactly as it
appears in the screenshot** — do not translate UI labels.

### Step 5 — Wire it into the existing docs

- Add a `docs/screens/` row to the table in `docs/00_README.md` §1.
- Add a "Screens" cross-reference link in `docs/journey/06-student-experience.md` and
  `docs/journey/07-teacher-experience.md` pointing at the matching sections, so the
  ASCII-art mockups in those files now sit next to the real visuals.

### Step 6 — Verify (do not skip)

1. Every image path referenced in markdown resolves to a file that exists — script it, don't eyeball it.
2. Every file in `docs/screenshots/` is referenced by at least one doc — no orphans.
3. Every route mentioned exists in the router config, or is explicitly flagged as not implemented.
4. Every `src/` file path mentioned exists on disk.
5. Report: screens documented, screens flagged design-only, files renamed, total MB added.

---

## Ground rules

- **Look at the images.** Every claim in the docs must come from the screenshot or from the
  code — never from the filename and never from assumption.
- If you cannot confidently identify a screen, mark it `## ?? — Unidentified` with your best
  guess and a note on what you'd need to resolve it. Do not silently invent a name.
- Ask me before deleting or overwriting anything already in `docs/`.
- Work in order and show me the Step 1 inventory before moving files.
