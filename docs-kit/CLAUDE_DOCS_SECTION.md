# CLAUDE.md — Documentation section (paste this into CLAUDE.md)

> This is the exact block added to the root `CLAUDE.md` under a new "## Documentation (`/docs`)"
> heading. It's duplicated here so the kit is self‑describing.

---

## Documentation (`/docs`)

The app ships an in‑app, **bilingual (AR default / EN), role‑aware, theme‑aware (light + dark)**
documentation area at `/docs`, built from Markdown. It is the end‑user guide for every module and
role, and reuses the app's `ThemeContext` (semantic Tailwind tokens, no hard‑coded colors).

- **Content lives in `src/docs/content/`** as one Markdown file per page, grouped `general/`,
  `features/`, `roles/`. Each file carries YAML front‑matter (`slug, group, order, icon, title_ar,
  title_en, feature_flag?, roles[]`) and **both languages in one file**, split by `<!-- LANG:AR -->`
  and `<!-- LANG:EN -->`. Screenshots live in `public/docs-assets/screenshots/` and are referenced
  with the `../../screenshots/…` convention (rewritten at load).
- **Navigation & search are generated from front‑matter** — no page registry to maintain.

### When you add or change a feature, update its docs (Definition of Done)

A feature task is not done until:

- ✅ The matching `src/docs/content/features/<feature>.md` page is added or updated (both AR and EN
  blocks), including any new screens.
- ✅ New screenshots are added under `public/docs-assets/screenshots/<role>/…` and listed in the
  screenshot manifest.
- ✅ `roles[]` and `feature_flag` in the page's front‑matter are correct, so the page shows for the
  right roles and hides when the module flag is off.
- ✅ If a whole new module ships, add its `features/` page **and** link it from the relevant
  `roles/*.md` guide(s).

Adding a page requires **only** a new `.md` file (+ images) — the docs nav, per‑role scoping, and
search pick it up automatically. Keep Arabic primary and mirror it in English.
