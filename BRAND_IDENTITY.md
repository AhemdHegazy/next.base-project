# RIGID Engineering Consultants — Brand Identity

> **Prof. Ahmed Ragab & Co.**
>
> This document is the single source of truth for all visual identity decisions across the project. Reference it whenever applying colors, fonts, imagery, or layout treatments in the React frontend.

---

## Company

| Field         | Value                              |
| ------------- | ---------------------------------- |
| Full Name     | RIGID Engineering Consultants      |
| Tagline       | Prof. Ahmed Ragab & Co.            |
| Former Site   | rigid-consultants.com              |
| Industry      | Structural & Civil Engineering     |

---

## Color Palette

All four brand colors are defined as CSS custom properties in `src/index.css` and as Tailwind tokens in `tailwind.config.ts`.

| Token Name         | HEX       | HSL             | Role                                                                 |
| ------------------ | --------- | --------------- | -------------------------------------------------------------------- |
| `brand-teal`       | `#42637a` | `201 30% 37%`   | **Primary.** Headers, navigation bar, primary buttons, active states |
| `brand-light-teal` | `#c3c7d1` | `220 11% 80%`   | **Accent/Subtle.** Borders, dividers, disabled states, light surfaces |
| `brand-brown`      | `#6a4c3d` | `19 28% 33%`    | **Secondary.** Tagline text, warm accents, hover highlights, icons   |
| `brand-white`      | `#FFFFFF` | `0 0% 100%`     | **Base.** Page backgrounds, text on dark surfaces, logo on dark bg   |

### Usage Guidelines

- **Primary teal (`#42637a`)** is the dominant brand color. Use it for the top navigation, sidebar, primary CTA buttons, active link indicators, and section headings.
- **Light teal (`#c3c7d1`)** should appear at low emphasis — borders, table headers, placeholder text backgrounds, inactive tab indicators, and skeleton loaders.
- **Brown (`#6a4c3d`)** pairs with the primary teal to add warmth. Use it for sub-headings, the company tagline, icon accents, and hover states where a warm contrast is needed.
- **White (`#FFFFFF`)** is the default background. All primary teal and brown text reads against it with sufficient contrast (WCAG AA compliant).

### Do Not

- Do not introduce additional brand colors without updating this document and the Tailwind config.
- Do not use the Elementor/TheGem CSS value `#41647C` — the canonical brand teal is `#42637a`.
- Do not use black (`#000000`) for text; use `foreground` CSS variable instead.

---

## Typography

Fonts are loaded from Google Fonts (see `index.html`). All three families support the Arabic subset (important for bilingual content).

| Role        | Font Family     | Weights Used              | Tailwind Class     |
| ----------- | --------------- | ------------------------- | ------------------ |
| **Primary** | Cairo           | 200, 300, 400, 500, 600, 700, 800, 900 | `font-sans`  |
| **Display** | Montserrat      | 100–900 (all)             | `font-display`     |
| **Body/UI** | Source Sans Pro | 200, 300, 400, 600, 700, 900 | `font-body`   |

### Guidelines

- **Cairo** is the workhorse. Apply it to all body text, form labels, navigation items, and data tables. It covers both Latin and Arabic scripts natively.
- **Montserrat** is for large display headings, hero titles, and promotional banners where a geometric, modern look is needed.
- **Source Sans Pro** is used for secondary UI elements: mobile menus, helper text, tooltips, and meta information.

### Google Fonts URL

```
https://fonts.googleapis.com/css2?family=Cairo:wght@200;300;400;500;600;700;800;900&family=Montserrat:ital,wght@0,100..900;1,100..900&family=Source+Sans+Pro:ital,wght@0,200;0,300;0,400;0,600;0,700;0,900;1,200;1,300;1,400;1,600;1,700;1,900&display=swap
```

---

## Logo Variants

All logo files live at `public/assets/brand/logos/`. Reference them in React as `/assets/brand/logos/<filename>`.

| File                          | Description                                   | Use When                                                  |
| ----------------------------- | --------------------------------------------- | --------------------------------------------------------- |
| `logo-full-light-bg.png`      | Full logo (icon + wordmark), white background | Default. Use in headers, footers, documents on white bg   |
| `logo-full-large.png`         | Full logo at high resolution                  | Marketing materials, large print, hero sections           |
| `logo-full-transparent-bg.png`| Full logo, transparent background (light ver) | Embeds on any light surface without a white box           |
| `logo-full-horizontal.png`    | Compact wide/horizontal variant               | Narrow headers, email signatures, compact navigation bars |
| `logo-full-square.png`        | Square crop, full color                       | Social media profile images, favicon-adjacent uses        |
| `logo-full-dark-bg.png`       | Full logo, all-white version on teal bg       | Dark headers, teal-background sections, dark mode nav     |
| `logo-icon-white-on-teal.png` | Icon mark only, white R on teal square        | App icon, favicon, loading screens, small badge use       |
| `logo-icon-teal-on-white.png` | Icon mark only, teal R on white background    | Inline icons, watermarks, small contextual logos          |

### Logo Anatomy

The RIGID logo consists of three elements:

1. **Icon mark** — A teal square with a white cutout forming the letter "R" with a diagonal architectural element (represents a set square / technical drawing instrument).
2. **Wordmark "RIGID"** — Bold uppercase letterforms in `#42637a`.
3. **Descriptor lines** — "ENGINEERING CONSULTANTS" in `#6a4c3d` brown, and "PROF. AHMED RAGAB & CO." in `#c3c7d1` light teal, separated by a horizontal rule.

---

## Brand Imagery

All images live under `public/assets/brand/`. Reference in React as `/assets/brand/<folder>/<filename>`.

### Backgrounds & Textures

| File                       | Description                                      | Use When                                       |
| -------------------------- | ------------------------------------------------ | ---------------------------------------------- |
| `backgrounds/teal-chevrons.jpg`         | Teal banner with repeating chevron/arrow motif | Hero sections, page banners, section dividers  |
| `backgrounds/light-chevrons.png`        | Light grey chevron/arrow decorative element    | Section accents, about-us backgrounds          |
| `backgrounds/dark-geometric.jpg`        | Dark grey with subtle diagonal stripe pattern  | Dark sections, footer backgrounds, overlays    |
| `backgrounds/light-construction-bg.jpg` | Very faint crane/structural wireframe on white | Subtle section backgrounds, card textures      |
| `backgrounds/skyline.jpg`               | Looking-up city buildings with teal tint       | Hero backgrounds (with dark overlay for text)  |

### Project Showcase

| File                              | Description                             | Use When                              |
| --------------------------------- | --------------------------------------- | ------------------------------------- |
| `projects/commercial-admin-building.jpg` | MOT commercial/admin building render | Project portfolio card                |
| `projects/steps-business-park.jpg`       | STEPS Business Park aerial render    | Project portfolio card                |
| `projects/bim-engineering.png`           | Engineer at screen with BIM model    | Services page, about-us, technology   |
| `projects/architectural-render.png`      | Large-scale architectural render     | Hero sections, project showcases      |

### Vector Source

| File                          | Description                                    |
| ----------------------------- | ---------------------------------------------- |
| `coasters/coasters-rtp.pdf`   | Original Illustrator-generated PDF with the R icon / coaster artwork. Use as source for re-exporting SVG or high-res PNG variants. |

---

## Tailwind CSS Tokens Quick Reference

```typescript
// tailwind.config.ts — brand tokens
colors: {
  brand: {
    teal: "#42637a",        // bg-brand-teal, text-brand-teal, border-brand-teal
    "light-teal": "#c3c7d1", // bg-brand-light-teal, text-brand-light-teal
    brown: "#6a4c3d",       // bg-brand-brown, text-brand-brown
  }
}
fontFamily: {
  sans: ["Cairo", "system-ui", "sans-serif"],      // font-sans (default body)
  display: ["Montserrat", "Cairo", ...],           // font-display (headings)
  body: ["Source Sans Pro", "Cairo", ...],         // font-body (secondary UI)
}
```

### CSS Custom Properties

```css
/* Available in src/index.css — use these in components */
--primary          /* #42637a teal in HSL */
--accent           /* #6a4c3d brown in HSL */
--brand-teal: #42637a;
--brand-light-teal: #c3c7d1;
--brand-brown: #6a4c3d;
```

---

## React Usage Examples

```tsx
// Logo in header
<img src="/assets/brand/logos/logo-full-light-bg.png" alt="RIGID Engineering Consultants" />

// Dark mode / dark header
<img src="/assets/brand/logos/logo-full-dark-bg.png" alt="RIGID Engineering Consultants" />

// Icon-only (small nav / favicon fallback)
<img src="/assets/brand/logos/logo-icon-teal-on-white.png" alt="RIGID" />

// Hero background
<div style={{ backgroundImage: "url('/assets/brand/backgrounds/teal-chevrons.jpg')" }} />

// Tailwind brand color classes
<nav className="bg-brand-teal text-white" />
<span className="text-brand-brown font-display">Prof. Ahmed Ragab & Co.</span>
<div className="border border-brand-light-teal" />
```

---

## Accessibility

| Combination                          | Contrast Ratio | WCAG Level |
| ------------------------------------ | -------------- | ---------- |
| White text on `#42637a` teal         | ~5.2:1         | AA ✓       |
| `#42637a` teal text on white         | ~5.2:1         | AA ✓       |
| White text on `#6a4c3d` brown        | ~4.8:1         | AA ✓       |
| `#6a4c3d` brown on white             | ~4.8:1         | AA ✓       |
| `#42637a` teal on `#c3c7d1` light teal | ~2.8:1       | Decorative only — do not use for text |

---

*Last updated: April 2026. Maintained by the frontend team.*
