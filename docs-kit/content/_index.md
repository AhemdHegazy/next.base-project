# Docs content — index & authoring rules

This folder holds every documentation **page** for the in-app `/docs` feature. It is the
single source the docs UI renders from. Editing a page here (or adding a new one) is all it
takes to update the live documentation — that is the whole point of this structure.

## File layout

```
content/
├── _index.md              ← you are here (authoring rules; not rendered as a page)
├── general/               ← system-wide pages, shown to every role
│   ├── overview.md
│   ├── getting-started.md
│   └── roles-and-access.md
├── features/              ← one page per feature (the “divided by feature” axis)
│   ├── timesheets.md
│   ├── projects.md
│   ├── tasks.md
│   ├── payroll.md
│   ├── reports.md
│   ├── employees.md
│   ├── attendance-leave.md
│   └── admin-settings.md
└── roles/                 ← one landing page per role (the “divided by role” axis)
    ├── admin.md
    ├── manager.md
    ├── accountant.md
    └── engineer.md
```

## Two axes, one set of pages

- **By role** — each role has a `/docs` landing page under `roles/` that summarises their day‑to‑day
  workflow and links to the feature pages they actually use.
- **By feature** — each feature page under `features/` explains one module end‑to‑end and notes what
  every role can do with it.

The `roles:` field in a page's front‑matter controls which role docs a page shows up under, so a
single feature page can appear in several role menus without being duplicated.

## Front‑matter (every page starts with this)

```yaml
---
slug: timesheets              # unique; also the URL segment (/docs/features/timesheets)
group: features               # general | features | roles
order: 1                      # sort order within the group
icon: clock                   # lucide-react icon name (matches the app's icon set)
title_ar: "التايم شيت (تتبع الوقت)"
title_en: "Timesheets (Time Tracking)"
feature_flag: time_tracking   # optional — hide page if this module flag is OFF
roles: [admin, manager, accountant, user]   # which role menus list this page
---
```

## Bilingual convention (Arabic primary, English secondary)

Each page contains **both languages in one file**, split by two HTML‑comment markers. The docs
renderer shows the block that matches the active language (default **Arabic / RTL**, toggle to English).

```md
<!-- LANG:AR -->
... Arabic content (rendered RTL) ...

<!-- LANG:EN -->
... English content (rendered LTR) ...
```

Keeping both languages side by side in one file means a new feature = **one file to add, one place to
translate**. If a translation is missing, the renderer falls back to the other language block.

## Images / screenshots

Reference screenshots with a path relative to this content root:

```md
![Admin dashboard](../../screenshots/admin/dashboard.png)
```

At build time the `../../screenshots/` prefix is rewritten to wherever the app serves the images
(see `BUILD_DOCS_PROMPT.md`). Every referenced file exists in `../screenshots/` (placeholders today —
swap in real captures per `screenshots/MANIFEST.md`).

## Search

Both language blocks of every page are indexed, so the in‑docs search box matches Arabic or English
queries. See the search section of `BUILD_DOCS_PROMPT.md`.
