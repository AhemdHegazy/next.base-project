# Claude Code Prompt — Redesign the admin/manager sidebar UI

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (React 18 + TS in `src/`, Tailwind + shadcn/ui). **Read `CLAUDE.md` first** and follow its conventions (brand tokens — primary `#1e3a5f`, accent `#2563eb`; i18n AR+EN+RTL; no `any`; mobile 375px). **Use the `frontend-design` skill** before building — this is a pure UI/UX polish task. If anything contradicts `CLAUDE.md`, stop and ask.

## Goal

Redesign the main sidebar in **`src/components/admin/AdminLayout.tsx`** (the navigation with Dashboard, Users, Employee Management, Projects, Clients, Project Management, Time Tracking, Payroll, Reporting, Invoice Management, Tasks, Admins, Modules) into a polished, modern nav — **without changing behavior, routes, role filtering, or feature-flag gating**. Apply the same treatment to the other layouts' sidebars for consistency (`AccountantLayout`, `UserLayout`) where it makes sense.

## Keep working exactly as-is (do not regress)

- Role-based nav filtering (`admin` vs `manager`), feature-flag visibility, the collapse/expand rail toggle, the mobile drawer, active-route highlighting, the brand logo header, and the sign-out / user footer.
- All existing routes and labels; all strings stay i18n (`t(...)`), AR + EN, RTL correct.

## Design improvements (use `frontend-design`)

1. **Visual hierarchy & grouping.** Turn the flat list into clearly grouped sections with subtle **section headers/labels** (e.g. "Overview", "People", "Projects", "Finance", "Admin"), and group the existing collapsible parents (Employee Management, Project Management, Time Tracking, Invoice Management, Tasks, Reporting) as tidy expandable groups with a smooth chevron + height animation.
2. **Active & hover states.** Refined active item (brand primary fill or a left accent bar + tinted background), clear hover, and an indicator on the active parent when a child route is active. Use theme tokens so light/dark both look right (no hard-coded grays that flash white).
3. **Spacing, sizing, typography.** Consistent item height, icon sizing, padding, and rounded corners; readable label weight; comfortable density. Icons aligned and optically balanced.
4. **Collapsed rail.** When collapsed, show icon-only items with **tooltips** on hover (label + group), keep active state visible, and animate the width transition smoothly.
5. **Scroll & overflow.** Use a styled thin scrollbar (`scrollbar-thin`) for the nav area; pin the brand header on top and the user/sign-out on the bottom; the middle scrolls.
6. **Polish.** Subtle separators between groups, a refined brand header, and a nicer user footer (avatar + name + role chip). Respect `prefers-reduced-motion` for the expand/collapse and width animations. Smooth, not flashy.
7. **Mobile drawer** mirrors the new design and is comfortable at 375px with proper touch targets.

## Definition of done

- Sidebar looks polished and consistent across admin, manager, accountant, and user layouts; light + dark correct; RTL flips correctly; 375px drawer works.
- No behavior change: same items, role filtering, feature flags, collapse toggle, active highlighting, navigation targets — all intact.
- `prefers-reduced-motion` respected; no console errors; no `any`.
- Run `bun run lint` and `bun run build`.

## Deliverable

Redesign the sidebar(s) with the `frontend-design` skill, verify nothing regressed (roles, flags, collapse, mobile, active state, RTL, dark mode), and summarize the components changed and the key design decisions. **Ask before** changing nav structure, routes, or which items appear for which role.
