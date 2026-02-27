
---

## 3) `CI_STYLE_GUIDE.md`

```md
# CI Style Guide (Fast + Strong CI/CD)

## Goals
- Fast feedback (< 10 minutes preferred)
- Deterministic builds
- Separate pipelines for frontend and backend
- Safe deploys with health checks + migrations

---

## 1) CI Principles
1. Fail fast:
   - lint/typecheck first
2. Cache dependencies:
   - npm/bun cache
   - composer cache
3. Run only what changed (optional later):
   - path filters for frontend/backend
4. Keep secrets out of CI logs.

---

## 2) Recommended Workflows (GitHub Actions)

### A) Frontend CI
Triggered on PR + push to main:
- Install (bun or npm ci)
- Lint
- Typecheck
- Unit tests (if present)
- Build

Artifacts:
- dist/ as build artifact (optional)

### B) Backend CI (Laravel)
Triggered on PR + push to main:
- composer install --prefer-dist
- phpstan/larastan (recommended)
- phpunit
- (optional) spin up MySQL service for integration tests
- (optional) run migration tests

### C) Contract Guard (Recommended)
- Validate OpenAPI schema (if you add it)
- Ensure no breaking changes without bumping version

---

## 3) CD (Deployment) Strategy

### Frontend Deploy
- Build and deploy `dist/` to:
  - Vercel/Netlify/Cloudflare Pages OR your own Nginx
- Must set:
  - cache headers
  - immutable assets

### Backend Deploy
Options:
- VPS with Docker + Nginx + PHP-FPM
- Managed (Laravel Forge, etc.)

Deployment steps:
1. Pull new code
2. composer install --no-dev
3. php artisan config:cache && route:cache
4. php artisan migrate --force
5. restart php-fpm / queue workers
6. hit `/health` endpoint

### Zero-downtime (ideal)
- Use release directories + symlink swap
- Run migrations BEFORE swap if backwards-compatible
- Or deploy code first then migrations (depending on migration strategy)

---

## 4) Environment Strategy
- `.env.example` in root and `/backend/.env.example`
- CI uses:
  - `APP_ENV=testing`
  - `DB_CONNECTION=mysql`
  - `DB_HOST=127.0.0.1`
- Secrets managed in GitHub Secrets (never committed)

---

## 5) Quality Gates (Minimum)
- Frontend:
  - lint + typecheck must pass
  - build must pass
- Backend:
  - phpunit must pass
  - static analysis must pass (recommended)

---

## 6) Release Naming
- Use SemVer tags for production:
  - v1.2.3
- Staging uses branch deploy:
  - main -> staging
  - tags -> production

---

## 7) PWA/CD Considerations (Critical)
- When deploying frontend:
  - Service worker caching can cause stale versions
- MUST:
  - use a versioned SW
  - show “Update available” toast when new SW is ready
  - call `skipWaiting()` + `clientsClaim()` carefully
- Ensure API base URL is environment-specific (staging/prod)

---

## 8) Suggested Folder: `.github/workflows/`
- `frontend-ci.yml`
- `backend-ci.yml`
- `deploy-frontend.yml`
- `deploy-backend.yml`
