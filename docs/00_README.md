# BIS FutureSkill — Platform Documentation

**Project codename:** BIS FutureSkill  
**Arabic product name:** منصة رحلة المؤثر المهاري (Skill Influencer Journey Platform)  
**Target:** KSA education sector — gifted secondary students  
**Tech stack:** Laravel 11 (REST API) + React 18 (SPA) + MySQL 8 + Redis

---

## 1. How to use these docs

Each phase doc is a self-contained engineering brief. Hand them to Claude Code (or any senior full-stack engineer) in order.

| File | Phase | Purpose |
| --- | --- | --- |
| `00_README.md` | — | This file. Index, source notes, glossary. |
| `01_MEETING_ANALYSIS.md` | — | Extracted signals from source materials (PPTX + CSV + meetings). |
| `02_PHASE_0_OVERVIEW_REQUIREMENTS.md` | Phase 0 | Product vision, 4 user roles, full functional & non-functional requirements. |
| `03_PHASE_1__ARCHITECTURE.md` | Phase 1 | Tech stack, repo layout (backend/ + frontend/), environments. |
| `04_PHASE_2_DATABASE_SCHEMA.md` | Phase 2 | ERD, migrations, Eloquent models, seeders. |
| `05_PHASE_3_BACKEND_API.md` | Phase 3 | REST API routes, controllers, policies, middleware. |
| `06_PHASE_4_FRONTEND.md` | Phase 4 | React SPA structure, landing page, RTL Arabic, screens, state. |
| `07_PHASE_5_ADMIN_ANALYTICS_DEPLOYMENT.md` | Phase 5 | Admin panel, reporting, testing, CI/CD, deployment. |
| `08_CLAUDE_CODE_PROMPTS.md` | All | Copy-pasteable Claude Code prompts per phase. |
| `screens/` | — | Visual reference for the shipped UI: 58 annotated screenshots of the facilitator (ميسر) and student (طالب) screens, each with its route, UI elements and the `src/` components that render it. Start at `screens/README.md`. |

Recommended reading order: **00 → 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08**  
Recommended build order: prompts in `08`, executed sequentially.

---

## 2. Source materials

| Source | Status | Used for |
| --- | --- | --- |
| `المعرفة المهارية - نسخة للمنصة.pptx` | Fully parsed | Primary source for program structure, journey stages, activities, durations. |
| `الوصف الفني الانشطة (نماذج التحليل المهاري).csv` | Partially recoverable | Activity grading rubric (8/9/10 scale), activity types, modalities, durations. Arabic text was corrupted; structure intact and back-filled from PPTX. |
| Meeting recordings (3 × MP4, ≈ 3h 21m) | Not yet transcribed | Pending local transcription via `docs/tools/transcribe.py`. |
| `docs/images/journy image.png` | Available | Journey map visual — used in landing page design. |
| `docs/images/1.png` – `6.png` | Available | Supporting business visuals. |

---

## 3. Branding & assets

All branding assets are in `public/branding/`:

| Asset | Path | Usage |
| --- | --- | --- |
| Primary logo | `public/branding/logo.png` | Light backgrounds, header |
| White logo | `public/branding/logo-w.png` | Dark backgrounds, hero sections |
| Favicon | `public/branding/fav.png` | Browser tab |
| Banners | `public/branding/banner*.png` | Hero sections |
| Backgrounds | `public/branding/bg3.jpg`, `bg4.jpg`, `bg5.jpg` | Section backgrounds |
| Skill icons | `public/branding/icons/` | Activity/skill category cards |
| Shapes/SVGs | `public/branding/shapes/` | Decorative elements |

**Typography:**  
Font family: **GE SS Two** (Arabic + Latin)  
Files: `public/fonts/gess-two/GE-SS-Two.otf`, `GE-SS-Two-Light.otf`  
Use GE SS Two for all UI text — headings, body, labels. No other Arabic font.

---

## 4. What the platform is

A bilingual (Arabic-first, RTL-default) learning platform that runs the **Skill Influencer Journey** — a 35-hour blended-learning program for gifted Saudi secondary students, operated by education departments across all regions of Saudi Arabia.

The platform has **4 user roles**:

| Role (EN) | Role (AR) | Primary job |
| --- | --- | --- |
| **Admin** | مدير النظام | Manages all system data: areas, departments, schools, users, assignments, grading config |
| **Manager** | منسق الإدارة التعليمية | Manages departments, schools, teachers, and students within their assigned area |
| **Teacher** | الميسير | Facilitates the journey for up to 100 assigned students; submits/updates grades |
| **Student** | الطالب | Takes the 35-hour Skill Influencer Journey; views own grades and progress |

**Geographic hierarchy:**  
`Area (منطقة) → Department (إدارة تعليمية) → School (مدرسة)`  
Both teachers and students carry `area_id`, `department_id`, `school_id`, and a physical `address`.

**Student-teacher assignment:**  
Students are assigned to teachers by the admin, scoped by area. Each teacher may have at most **100 students**.

---

## 5. Glossary (Arabic → English)

| Arabic | English | Notes |
| --- | --- | --- |
| مدير النظام | Admin | Full system access |
| منسق الإدارة التعليمية | Manager | Area-scoped admin |
| الميسير | Teacher / Facilitator | Runs journey sessions, grades students |
| الطالب | Student | Journey participant |
| المنطقة | Area / Region | Top of geographic hierarchy; seeded with 13 KSA regions |
| الإدارة التعليمية | Department | Education department within an area |
| المدرسة | School | School within a department |
| رحلة المؤثر المهاري | Skill Influencer Journey | The 35-hour program |
| المحطة | Station | One of the 3 journey stages |
| الاكتشاف والحافزية | Discovery & Motivation | Station 1 |
| الفهم والاكتساب | Understanding & Acquisition | Station 2 |
| الانعكاس والتأثير | Reflection & Impact | Station 3 |
| القياس المهاري القبلي | Pre-skill Assessment | Diagnostic at journey start |
| القياس المهاري البعدي | Post-skill Assessment | Summative at journey end |
| الدرجة | Grade / Score | 8 (جيد), 9 (جيد جداً), 10 (ممتاز) |

---

## 6. Key decisions

- **Frontend delivery:** Pure React SPA (`frontend/`) calling Laravel REST API (`backend/`) via axios. No Inertia.js.
- **Default language:** Arabic (RTL). English is a user-toggleable fallback.
- **Font:** GE SS Two only.
- **Saudi regions:** Seeded at migration time with all 13 official administrative regions.
- **Grading:** Activity scores are integers in the range `[min_score, max_score]` (default 8–10). Both bounds are editable by admin.
- **Teacher capacity:** Enforced at application layer AND database layer (max 100 students per teacher).
