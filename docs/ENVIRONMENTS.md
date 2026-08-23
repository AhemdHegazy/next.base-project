# Environment Configuration

This repository is a monorepo: a React 18 + Vite + TypeScript frontend at the
root and a Laravel 12 API under `backend/`. This document explains how each
one selects development / staging / production configuration.

## Frontend (Vite)

Vite selects env files by **mode**, not by `NODE_ENV`:

| Command                  | Mode         | Env files loaded (later wins)                     |
| ------------------------ | ------------ | ------------------------------------------------- |
| `npm run dev`            | development  | `.env`, `.env.local`, **`.env.development`**, `.env.development.local` |
| `npm run staging`        | staging      | `.env`, `.env.local`, **`.env.staging`**, `.env.staging.local` |
| `npm run build`          | production   | `.env`, `.env.local`, **`.env.production`**       |
| `npm run build:staging`  | staging      | same as staging, emits a production-style build   |
| `npm run build:development` / `build:production` | obvious | |

- `.env.development`, `.env.staging`, `.env.production` are **committed** and
  contain **public** configuration only (API URLs, build-time feature flags).
- `.env` and `.env.local` are **git-ignored** machine-specific overrides.
- Any `VITE_*` value ends up in the browser bundle — never put secrets there.
- Supabase variables that used to live in `.env` are unused (the migration to
  the Laravel API is complete) and were removed.

### Build safety guard

`vite.config.ts` contains an `env-guard` plugin that **fails the build** when
the API URL for the current mode points at the wrong environment, e.g.:

- production mode + `localhost` / `127.0.0.1` / staging API URL
- staging mode + `localhost` / production API URL
- development mode + production API URL

## Backend (Laravel)

Laravel natively uses a single `.env` per deployment — there are intentionally
no `.env.staging` / `.env.production` files in the repo. Set these per
environment on the server (template: `backend/.env.example`):

| Variable              | Development                   | Staging                            | Production                         |
| --------------------- | ----------------------------- | ---------------------------------- | ---------------------------------- |
| `APP_ENV`             | `development`                 | `staging`                          | `production`                       |
| `APP_DEBUG`           | `true`                        | `false`                            | `false`                            |
| `APP_URL`             | `http://localhost:8000`       | `https://rigderpapi.next-version.net` | `https://erpapi.rigid-consultants.com` |
| `CORS_ALLOWED_ORIGINS`| `http://localhost:8080,http://localhost:5173` | `https://rigderp.next-version.net` | `https://erp.rigid-consultants.com` |
| DB / JWT / mail       | local values                  | staging values                     | production values                  |

After changing env values on a server, re-run:

```bash
php artisan config:clear && php artisan config:cache
```

Application code must read configuration via `config(...)` (backed by
`config/*.php`), never call `env()` directly — `env()` returns `null` once the
config is cached.

## URL matrix

| Environment | Frontend                            | API                                        |
| ----------- | ----------------------------------- | ------------------------------------------ |
| development | `http://localhost:8080`             | `http://localhost:8000/api/v1`             |
| staging     | `https://rigderp.next-version.net`  | `https://rigderpapi.next-version.net/api/v1` |
| production  | `https://erp.rigid-consultants.com` | `https://erpapi.rigid-consultants.com/api/v1` |

## Git policy

| File                          | Committed? | Why                                        |
| ----------------------------- | ---------- | ------------------------------------------ |
| `.env.development/.staging/.production` | ✅  | public build config, reviewed in PRs       |
| `.env.example` (root + backend)| ✅        | template, placeholders only                |
| `.env`, `.env.*.local` (root)  | ❌ ignored | machine overrides                          |
| `backend/.env`                 | ❌ ignored | real secrets (DB, JWT, Gmail OAuth tokens) |

If a staging/production URL changes, update it in the matching committed mode
file **and** in `backend/.env` on the server — the env-guard only sees the
frontend files.
