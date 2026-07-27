# PROMPT — Make `/docs` screenshots theme-aware (light + dark)

> **How to use:** paste everything below the line into your coding agent (GLM / Claude Code / etc.)
> from the repo root. This is a follow-up to `BUILD_DOCS_PROMPT.md`, which you already ran — the
> `/docs` feature exists. This change makes each screenshot follow the active theme: **light
> screenshots in light mode, dark screenshots in dark mode.**
>
> **بالعربي:** ده تحسين بعد ما بنيت `/docs`. هدفه إن كل صورة تتبع الثيم — صور فاتحة في الوضع الفاتح،
> وصور داكنة في الوضع الداكن.

---

## Context

- The docs already render Markdown from `src/docs/content/**` and serve screenshots from
  `public/docs-assets/screenshots/…`. Content references images as `../../screenshots/<role>/<file>.png`
  and you currently rewrite that prefix to the served base (e.g. `/docs-assets/screenshots/<role>/<file>.png`).
- The screenshots now ship in **two themed sets** plus a fallback:
  - `docs-kit/screenshots/light/<role>/<file>.png` — light-mode captures
  - `docs-kit/screenshots/dark/<role>/<file>.png` — dark-mode captures
  - `docs-kit/screenshots/<role>/<file>.png` — original set, used only as a **fallback** if a themed
    variant is missing
- The app already has a theme system: `@/contexts/ThemeContext` exposes `useTheme()` with
  `resolvedMode: 'light' | 'dark'` (the effective mode after resolving `system`).

## Step 1 — Copy the themed assets

Copy the whole tree so all three sets are served:

- `docs-kit/screenshots/light/**` → `public/docs-assets/screenshots/light/**`
- `docs-kit/screenshots/dark/**` → `public/docs-assets/screenshots/dark/**`
- `docs-kit/screenshots/<role>/**` (base fallback) → `public/docs-assets/screenshots/<role>/**`

(If you added a `docs:sync` script earlier, update it to copy all three.)

## Step 2 — Pick the variant by theme in the image renderer

In the custom Markdown image component (the `img` renderer you pass to `react-markdown`):

1. Read the theme: `const { resolvedMode } = useTheme();` so the component **re-renders on theme change**.
2. You already resolve a content `src` to a served URL like `/docs-assets/screenshots/<role>/<file>.png`.
   Insert the theme segment right after `screenshots/`:
   ```
   /docs-assets/screenshots/<role>/<file>.png
   →  /docs-assets/screenshots/${resolvedMode}/<role>/<file>.png
   ```
   Only transform URLs under `/docs-assets/screenshots/` — leave any other image untouched. Do it with
   a single, well-typed helper (no `any`).

## Step 3 — Fallback if a variant is missing

Not every screenshot may exist in both themes yet. Handle it gracefully with `onError`:

1. First try the themed URL (`…/screenshots/${resolvedMode}/…`).
2. On error, fall back to the **base** URL (`…/screenshots/…` with no theme segment).
3. If that also fails, show the existing broken-image / placeholder styling you already use.

Track the current candidate in component state so one `onError` steps to the next source without loops.

## Step 4 — Live swap on theme toggle

Because the `src` is derived from `resolvedMode`, toggling the app theme (via the existing
`ThemeSwitcher`) must swap every docs screenshot to the matching variant **without a page reload**.
Verify the component is subscribed to `useTheme()` (not reading the class once on mount).

## Step 5 — Keep the bar

- TypeScript, **no `any`**; reuse existing components/utilities.
- Images stay responsive with the rounded border / styling you already apply.
- No console errors; `bun run lint` and `bun run build` pass.

## Step 6 — Populate real images (run the capture script both ways)

The themed folders currently hold placeholders. On a machine that can reach the app, capture real
images for both themes:

```bash
npm i -D playwright && npx playwright install chromium
THEME=dark  node docs-kit/screenshots/capture.mjs
THEME=light node docs-kit/screenshots/capture.mjs
```

Then re-copy the assets (Step 1) — or point `public/docs-assets/screenshots` at them.

## Verify / Definition of done

- Open a `/docs` page in **light** mode → screenshots are the light captures. Toggle to **dark** →
  the same page's screenshots switch to the dark captures, live, no reload.
- A screenshot that exists in only one theme still shows (falls back to base), no broken image.
- Works in **both** languages (AR/EN) and at 375px.
- `bun run build` passes.
