# BUILD PROMPT — In‑app `/docs` documentation feature

> **How to use:** paste everything below the line into Claude Code (or your agent of choice) from the
> repo root. It is self‑contained. The content and screenshots it references already exist under
> `docs-kit/`.
>
> **بالعربي:** انسخ كل اللي تحت الخط ده لكلود كود من جذر المشروع. البروميت كامل ومكتفٍ بذاته،
> والمحتوى والصور المطلوبة موجودة فعلاً تحت مجلد `docs-kit/`.

---

## Role

You are building a new, self‑contained **Documentation (`/docs`)** feature inside the **Rigid ERP**
React app. Read `CLAUDE.md` and `specs/README.md` first and follow every convention in them
(versioned code style, no `any`, loading/empty/error states, mobile breakpoints at 375px, shadcn/ui,
Tailwind **semantic** theme tokens like `bg-background` / `text-foreground` / `border-border`, brand accent `#2563eb`). The app already ships a full **light + dark** theme — **the docs must render correctly in both modes** (see Step 7b).

This feature is **content‑driven**: all pages are Markdown files that already exist in
`docs-kit/content/`. Do **not** rewrite the documentation text — build the rendering, navigation,
search, and language system around it.

## Goal (what the user asked for)

1. A general **`/docs`** area: complete documentation of the whole system, divided **by feature**
   (timesheet, projects, tasks, payroll, reports, employees, attendance/leave, settings) and
   **by role**.
2. **Per‑role docs**: every signed‑in user can open their own `/docs` scoped to their role, while
   still being able to browse the general docs.
3. **Search**: a **global** search across all docs, plus a **scoped** search within the current
   section/role.
4. **Bilingual**: Arabic **and** English, **Arabic default with RTL**, a toggle to English (LTR).
5. **Editable**: adding a new feature later = drop in one Markdown file (+ screenshots). No code
   changes needed to add a page.
6. Supported by **screenshots and links** (already referenced in the content).

## Source material (already in the repo)

- `docs-kit/content/**/*.md` — every page. Read `docs-kit/content/_index.md` for the authoring rules,
  front‑matter schema, the `<!-- LANG:AR -->` / `<!-- LANG:EN -->` bilingual split, and image path
  convention.
- `docs-kit/screenshots/**` — images referenced by the pages (labeled placeholders today; real
  captures per `docs-kit/screenshots/MANIFEST.md`).

## Step 0 — Read these first (in order, before writing any code)

Do **not** write or install anything until you've read these, in this exact order:

1. **`CLAUDE.md`** (repo root) — the project conventions you MUST follow (no `any`, loading/empty/error
   states, the feature-flag system, semantic Tailwind tokens, mobile at 375px). Note there are **four**
   roles: `admin`, `manager`, `accountant`, `user` (engineer).
2. **`docs-kit/README.md`** — what this kit is and how it's meant to be used.
3. **`docs-kit/content/_index.md`** — the authoring rules: the front-matter schema, the
   `<!-- LANG:AR -->` / `<!-- LANG:EN -->` split, and the `../../screenshots/…` image convention. Your
   parser must match this **exactly**.
4. Skim **`docs-kit/content/`** (one `.md` per page) and **`docs-kit/screenshots/MANIFEST.md`** so you
   know the real page set and image paths.
5. Study how the app already does things and **match those patterns — don't invent new ones**:
   - `src/App.tsx` — routing + the auth guard you'll wrap `/docs` in.
   - `src/contexts/ThemeContext.tsx` + `tailwind.config.ts` — the light/dark theme you must reuse (Step 7b).
   - one layout, e.g. `src/components/layout/UserLayout.tsx` — the sidebar/nav pattern and how
     `Feature` / `useFeature` gate entries, so you add the “Docs” item the same way for every role.
   - `src/components/common/` — reuse existing shadcn primitives (tables, inputs, dialogs).

Only after reading the above, work through **Steps 1 → 10 (and 7b) in order**, in small reviewable
commits, running `bun run lint` and `bun run build` as you go. If anything here conflicts with
`CLAUDE.md`, **follow `CLAUDE.md`** and note the conflict.

## Step 1 — Move content & assets into the app

- Copy `docs-kit/content/**` → `src/docs/content/**` (keep the `general/ features/ roles/` structure).
- Copy `docs-kit/screenshots/**` → `public/docs-assets/screenshots/**`.
- These become the app's live docs source. (You may keep `docs-kit/` as the editing home and add a
  tiny `bun run docs:sync` script that copies both — optional but nice.)

## Step 2 — Dependencies

Add: `react-markdown`, `remark-gfm`, `rehype-raw` (to allow the language‑marker comments to be
stripped safely), and `fuse.js` (search). Parse YAML front‑matter with a **small local helper** (do
not pull `gray-matter` — it needs Node Buffer). A 20‑line parser that reads the `---…---` block and
`JSON`/simple‑YAML‑parses it is enough; or add `js-yaml`.

## Step 3 — Content pipeline (`src/docs/lib/`)

- Load every page at build time with Vite:
  ```ts
  const files = import.meta.glob('../content/**/*.md', { query: '?raw', import: 'default', eager: true });
  ```
- For each file, parse: front‑matter (`slug, group, order, icon, title_ar, title_en, feature_flag,
  roles[]`) + the two language bodies split on `<!-- LANG:AR -->` and `<!-- LANG:EN -->`. Ignore
  `_index.md`.
- Rewrite image sources: replace the `../../screenshots/` prefix with `/docs-assets/screenshots/`.
- Rewrite internal doc links: a link like `../features/timesheets.md` → the in‑app route
  `/docs/features/timesheets`.
- Export a typed `DocsPage[]` model and helpers: `getPage(group, slug)`, `getNav(role, lang)`,
  `searchDocs(query, { role?, group? }, lang)`. **No `any`.**

## Step 4 — Routing (`src/App.tsx`)

Add routes, available to **every authenticated role** (wrap in the existing auth guard, not an
admin‑only guard):

- `/docs` — docs home: shows the current user's **role guide** first, then the general pages, with
  the global search box.
- `/docs/:group/:slug` — a single page (`group` ∈ `general | features | roles`).
- Deep‑link the role page too, e.g. `/docs/roles/engineer`.

Docs is **not** behind a feature flag, but a page whose front‑matter has `feature_flag` must be
**hidden when that module flag is OFF** — reuse `useFeature(key)` / the `<Feature>` component from the
codebase. Cross‑check the flag list in `CLAUDE.md`.

## Step 5 — Layout & navigation

- Build a `DocsLayout` that works **inside each role's existing shell** (UserLayout, ManagerLayout /
  ManagementShell, AccountantLayout, and the admin shell). Add a **“Docs / التوثيق”** entry to each
  role's sidebar (use the `book-open` lucide icon) so every user reaches their scoped docs. Respect
  the existing `Feature`/role‑aware sidebar patterns.
- The docs sidebar (secondary nav) is generated from front‑matter via `getNav(role, lang)`:
  - Group **General** (always shown), **Features** (only pages whose `roles[]` includes the current
    role **and** whose `feature_flag`, if any, is enabled), and **Your role** (the matching `roles/`
    page pinned to the top).
  - Sort within a group by `order`. Titles come from `title_ar` / `title_en` per active language.
- Icons: map the `icon` front‑matter value to the corresponding `lucide-react` icon.

## Step 6 — Rendering

- Render the active‑language body with `react-markdown` + `remark-gfm`. Style headings, tables, lists,
  code, blockquotes, and images with Tailwind + the theme tokens; images get rounded corners, a
  subtle border, and are responsive (mobile‑first, test at 375px).
- Show a page **table of contents** (from `##`/`###` headings) on wide screens; collapse on mobile.
- Every page needs proper **loading / empty / error** states (e.g. unknown slug → a friendly “page not
  found in docs” with a link back to `/docs`).

## Step 7 — Language toggle (Arabic default, RTL)

- Provide a small `DocsLangContext` (or reuse a UI store) holding `lang: 'ar' | 'en'`, **defaulting to
  `ar`**. Persist the choice (localStorage is fine in the real app).
- When `ar`: set `dir="rtl"` on the docs container and use RTL‑aware spacing; when `en`: `dir="ltr"`.
- A visible **AR / EN** toggle in the docs header. Switching language re‑renders the same page in the
  other language and updates nav titles and search.
- If a page is missing one language block, fall back to the other and show a subtle “not yet
  translated” note.

## Step 7b — Theming (light + dark mode)

The app already has a complete theme system — **reuse it, do not build a new one**:

- Theme state lives in `@/contexts/ThemeContext` (`useTheme()`), with modes **light / dark / system**
  plus six accent colors, persisted to `localStorage("regd-theme")` and applied as a `.dark` class +
  `data-accent` on `<html>`. Tailwind is configured with `darkMode: ["class"]`, and shadcn/ui
  components read CSS variables from `src/index.css`.
- **Style the docs entirely with semantic tokens / CSS variables** — `bg-background`, `text-foreground`,
  `bg-card`, `text-muted-foreground`, `border-border`, `bg-muted`, `text-primary`, etc. **Never
  hard‑code hex colors** (e.g. no `#0b1220`). With tokens the docs follow light/dark automatically,
  with zero per‑component dark wiring — exactly like the rest of the app.
- Markdown rendering (headings, tables, code blocks, blockquotes, image borders) must use tokens so
  it stays readable in **both** themes. Explicitly check a code block and a table in **light** mode,
  since those are the easiest to get wrong.
- The existing `ThemeSwitcher` (already in each role's header) keeps controlling the theme; the docs'
  own header only adds the **AR / EN** language toggle. Both the language choice and the theme choice
  must persist across reloads.

> Making the **screenshots themselves** switch between light and dark images is handled as a focused
> follow-up in `docs-kit/THEME_IMAGES_PROMPT.md` (screenshots ship in `light/` + `dark/` sets). You can
> apply it right after this build.

## Step 8 — Search

- **Global search** (docs home + docs header): Fuse.js index over **both** language blocks of **all**
  pages the current role may see. Index `title_ar/title_en`, headings, and body text. Show grouped
  results (General / Features / Roles) with the matched snippet; clicking navigates to the page.
- **Scoped search**: the same box, filtered to the current `group` (or the current role's page set)
  when the user is reading within a section — e.g. a toggle “Search this section only / بحث هذا القسم
  فقط”.
- Debounce input; keyboard accessible (↑/↓/Enter). Empty‑query shows nothing (or recent/popular
  pages).

## Step 9 — Quality bar (from `CLAUDE.md`)

- TypeScript, **no `any`**; functional components + hooks.
- Loading / empty / error states everywhere; no infinite spinners.
- Mobile breakpoints mandatory (docs sidebar collapses to a drawer; ToC collapses).
- Arabic renders RTL correctly; English LTR. No hard‑coded strings for the few UI chrome labels
  (search placeholder, AR/EN, “On this page”, “Search this section”) — keep them in a tiny local
  `docsStrings.ts` with `ar`/`en` keys so the docs UI itself is bilingual.
- **Light and dark mode both work.** The docs use semantic theme tokens (no hard‑coded colors) and
  reuse `ThemeContext`. Verify text, tables, code blocks, and image borders in **both** themes.
- No console errors; passes `bun run lint` and `bun run build`.

## Step 10 — Verify

- `bun run build` succeeds; visit `/docs` as **each** role (admin, manager, accountant, engineer) and
  confirm: role guide shows first, only permitted feature pages appear, feature‑flag‑off pages are
  hidden, images load, internal links work, AR⇄EN toggle flips text + direction, global and scoped
  search return results in both languages, **the page renders correctly in both light and dark mode**, and everything works at 375px.
- Add a short section to `CLAUDE.md` (see `docs-kit/CLAUDE_DOCS_SECTION.md` for the exact text to
  paste) so future feature work updates the docs.

## Definition of done

- `/docs` reachable by every role from their sidebar; per‑role scoping works.
- General docs complete, split by feature and by role, screenshot‑supported, with working links.
- Global + scoped search work in Arabic and English.
- Arabic default + RTL, English toggle + LTR.
- Renders correctly in **both light and dark mode** (reuses the app's `ThemeContext`; no hard‑coded colors).
- Adding a new `.md` under `src/docs/content/features/` (with front‑matter + screenshots) makes a new
  page appear **with no other code change** — verify by adding a throwaway test page, confirming it
  shows, then removing it.
