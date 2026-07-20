# Claude Code Prompt — C3 · Student identity: header title, passport/badge thumbnails & animated themes

> Paste this whole document into Claude Code, running from the repo root
> (`D:\Projects\Devolopment\bis.socitiesskill`). **Run after C1** (`celebration-01-state-engine`); pairs
> with C2. Reads `useAchievement()` for status.
>
> This turns the student's **hard‑won status into visible identity**: the role label under their name
> becomes **«جواز المعرفة»** (passport) or **«المؤثر المهاري»** (badge), the top bar shows the passport
> and/or badge image, and the **header + sidebar get a distinct animated theme** — one look for passport
> holders, a richer one for المؤثر المهاري. Two different animated backgrounds, as requested.

---

## Goal

- **Role label swap** (the small line under the name in the top bar, today «طالب»):
  - no passport → «طالب» (unchanged);
  - passport only → **«جواز المعرفة»**;
  - badge → **«المؤثر المهاري»** (badge wins).
- **Top‑bar artifacts:** show the **passport image** when the student holds a passport and the **badge
  image** when they hold the badge — **both** when they hold both.
- **Animated themes** on the **header and sidebar**, distinguishing the student:
  - `celebration_level ≥ 1` (passport) → the **passport theme** (e.g. emerald→gold sheen);
  - `celebration_level ≥ 2` (badge) → the **badge theme** (richer — royal/gold, a livelier animation).
  - Both animations are **subtle, looping, and reduced‑motion‑safe** (freeze to a static gradient under
    `prefers-reduced-motion`).

## Data that already exists (verified)

- `useAchievement()` (C1): `{ hasPassport, hasBadge, celebrationLevel, coverImageUrl, badgeUrl, pdfUrl,
  domain, ... }`. `coverImageUrl` = passport cover, `badgeUrl` = badge image (both added to the passport
  endpoint in C1).
- **Header + sidebar** live in `src/components/student/StudentLayout.tsx`: the `<header>` (LEFT‑in‑RTL
  identity cluster = `TourReplayButton`, `ThemeToggle`, `NotificationBell`, `UserMenu`), and `SidebarNav`
  (the `<aside>` with `bg-card`). The role label «طالب» is rendered by
  `src/components/shared/UserMenu.tsx` (`ROLE_LABELS.student = 'طالب'`, shown as the small subtitle under
  the name). `UserMenu` is shared by all roles — scope the swap to students only.
- Tailwind + CSS vars; global styles in `src/index.css`; `cn` from `@/lib/utils`.

## Scope decisions (don't re‑ask)

- **Do the label swap in a student‑aware way** without breaking the shared `UserMenu`: either pass an
  optional `titleOverride` prop into `UserMenu` from `StudentLayout` (computed from `useAchievement`), or
  read `useAchievement` inside `UserMenu` **only when `user.role === 'student'`** (guarded so admin/manager/
  teacher are untouched and don't need the provider). Prefer the prop — it keeps `UserMenu` provider‑agnostic.
- **Themes are CSS classes** toggled on the header and sidebar roots by level, defined as animated gradients
  in `src/index.css` with `@keyframes`. No inline canvas. `prefers-reduced-motion` freezes them.
- **Top‑bar artifacts are small (h‑8) rounded thumbnails** with tooltips («جواز المعرفة» / «بادج المؤثر
  المهاري»), placed in the header identity cluster before the `UserMenu`; clicking one routes to
  `/achievements` (C4) — until C4 exists, route to `/dashboard`.
- Nothing here fires confetti (that's C2). This is pure chrome; it reads status only.
- Arabic + RTL; reduced‑motion‑safe; `CLAUDE.md`.

## FRONTEND

### 1) Theme styles — `src/index.css`

Add two animated theme classes + keyframes (tune the palette to the brand; keep them tasteful, not loud):

```css
@keyframes passport-sheen { 0%,100% { background-position: 0% 50% } 50% { background-position: 100% 50% } }
@keyframes badge-shimmer  { 0% { background-position: 0% 50% } 100% { background-position: 200% 50% } }

/* Passport holder — calm emerald→gold sheen */
.identity-passport {
  background-image: linear-gradient(110deg,
    hsl(var(--card)) 0%, rgba(16,185,129,0.10) 45%, rgba(245,158,11,0.10) 55%, hsl(var(--card)) 100%);
  background-size: 200% 100%;
  animation: passport-sheen 8s ease-in-out infinite;
}
/* المؤثر المهاري — richer, livelier */
.identity-badge {
  background-image: linear-gradient(110deg,
    hsl(var(--card)) 0%, rgba(139,92,246,0.14) 35%, rgba(245,158,11,0.18) 50%, rgba(139,92,246,0.14) 65%, hsl(var(--card)) 100%);
  background-size: 220% 100%;
  animation: badge-shimmer 5s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .identity-passport, .identity-badge { animation: none; }
}
```
(Header uses a translucent variant so it still reads over `bg-background/95`; the sidebar uses the full
`bg-card`‑based gradient. Add `-header` variants if the header needs a lighter wash.)

### 2) A tiny helper — `src/lib/identity-theme.ts`

```ts
export function identityThemeClass(level: number): string {
  if (level >= 2) return 'identity-badge';
  if (level >= 1) return 'identity-passport';
  return '';
}
export function studentRoleLabel(level: number): string {
  if (level >= 2) return 'المؤثر المهاري';
  if (level >= 1) return 'جواز المعرفة';
  return 'طالب';
}
```
> Drive the label off `hasPassport`/`hasBadge` if you'd rather not couple it to the celebration level —
> but level is fine and already ≥1 once a passport is celebrated. Use `hasBadge`/`hasPassport` for the label
> and `celebrationLevel` (or the same flags) for the theme; keep it consistent. Simplest: label from flags,
> theme from flags too, so the identity shows **immediately** on issue, before the celebration is
> acknowledged.

**Decision:** base **both** the label and the theme on `hasPassport`/`hasBadge` (immediate on issue), not
on the acknowledged level — so a student sees their status even before dismissing the celebration. Keep the
helper but feed it a derived level: `hasBadge ? 2 : hasPassport ? 1 : 0`.

### 3) Header + sidebar theming — `StudentLayout.tsx`

- Compute `const level = hasBadge ? 2 : hasPassport ? 1 : 0;` from `useAchievement()`.
- Apply `identityThemeClass(level)` to the `<header>` element and to the `SidebarNav` root (`<div … bg-card>`)
  — merge via `cn(...)` so the base classes stay. The active nav item's `bg-primary` still reads on top.
- Add the **artifact thumbnails** into the header identity cluster (before `<UserMenu>`):
  ```tsx
  {hasPassport && coverImageUrl && (
    <Tooltip><TooltipTrigger asChild>
      <button onClick={() => navigate('/achievements')} className="h-8 w-8 rounded-md overflow-hidden border shadow-sm">
        <img src={coverImageUrl} alt="جواز المعرفة" className="h-full w-full object-cover" />
      </button>
    </TooltipTrigger><TooltipContent>جواز المعرفة</TooltipContent></Tooltip>
  )}
  {hasBadge && badgeUrl && ( /* same, badgeUrl, alt/tooltip «بادج المؤثر المهاري» */ )}
  ```
  Wrap the cluster in a `TooltipProvider` if one isn't already in scope. If `coverImageUrl` is null (design
  has no cover image yet), fall back to a lucide `BadgeCheck` chip so the passport still shows.

### 4) Role label — `UserMenu.tsx`

- Add an optional prop `titleOverride?: string`. When set, render it instead of `ROLE_LABELS[role]` for the
  subtitle line (both the trigger and the dropdown header if you show the role there).
- In `StudentLayout`, pass `titleOverride={studentRoleLabel(level)}` to the student `UserMenu`. Admin/
  manager/teacher layouts pass nothing → unchanged «مشرف/منسق/ميسر».

## Tests

Frontend: `npm run build` clean; ESLint clean. Manual:
- No passport → «طالب», no thumbnails, no theme.
- Passport only → «جواز المعرفة», passport cover thumbnail, `identity-passport` sheen on header + sidebar.
- Badge → «المؤثر المهاري», both thumbnails, `identity-badge` shimmer.
- `prefers-reduced-motion` → gradients static, no animation.
- Admin/manager/teacher top bars unchanged.

## Definition of done

- [ ] Student role label reflects passport/badge; top bar shows passport and/or badge thumbnails.
- [ ] Header + sidebar carry a distinct animated theme per status (2 different animations), reduced‑motion‑safe.
- [ ] `UserMenu` stays shared/untouched for other roles. `npm run build` green.

## Constraints

1. Read status from `useAchievement()`; no new fetches.
2. Label/theme derive from `hasPassport`/`hasBadge` (show immediately on issue), badge wins.
3. Two distinct, subtle, looping themes; freeze under `prefers-reduced-motion`.
4. Don't regress the shared `UserMenu` for admin/manager/teacher.
5. Arabic + RTL; `CLAUDE.md`.
