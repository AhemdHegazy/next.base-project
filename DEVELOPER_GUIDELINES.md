# Developer Guidelines (Monorepo)

## 1) Local Setup

### Frontend
- Install deps:
  - bun install (preferred) OR npm ci
- Run:
  - bun dev / npm run dev

### Backend (Laravel in /backend)
- cd backend
- composer install
- cp .env.example .env
- php artisan key:generate
- configure MySQL
- php artisan migrate --seed
- php artisan serve

---

## 2) Environment Variables

### Frontend
- `VITE_API_BASE_URL=http://localhost:8000/api/v1`
- `VITE_APP_VERSION=...` (optional)

### Backend
- `APP_URL`
- `DB_*`
- `JWT_SECRET` / auth config
- CORS allowed origins

Never commit real secrets.

---

## 3) Branching & PR Rules
- Branch naming:
  - feature/...
  - fix/...
  - chore/...
- PR must include:
  - what changed
  - how to test
  - screenshots (UI) if relevant
  - migration notes (backend) if schema changed

---

## 4) API Contract Discipline
- Any endpoint change requires:
  - updating docs/contract
  - updating frontend client types
- Keep endpoints under `/api/v1`
- Avoid breaking changes, otherwise bump version `/api/v2`

---

## 5) Development Best Practices

### Code Organization
- Keep controllers thin (delegate to services)
- Use FormRequest for validation
- Use Policies for authorization
- Extract reusable logic to services

### Error Handling
- Always handle errors gracefully
- Show user-friendly error messages
- Log errors for debugging
- Return consistent error format

---

## 6) JWT Rules
- Access token short-lived
- Refresh handled centrally
- Frontend API client:
  - adds Authorization header
  - handles 401 with single refresh attempt
  - on refresh failure → logout

---

## 7) Backend Coding Rules (Laravel)
- Controllers are thin
- Validation in FormRequest
- Authorization in Policies/Gates
- Use Resources for response formatting
- Use Transactions for multi-write operations
- Always return standard envelope

---

## 8) Database Rules
- Migrations only
- Seeders for test/demo
- Index FK columns
- Use soft deletes for user data where possible

---

## 9) Testing Expectations
Frontend:
- unit tests for critical utilities (auth service, API client)
Backend:
- feature tests for auth endpoints
- feature tests for admin user management
- test authorization and validation

---

## 10) Definition of Done (DoD)
A feature is "done" when:
- [ ] UI implemented
- [ ] API implemented (if needed)
- [ ] Validation added (FormRequest)
- [ ] Authorization added (Policy)
- [ ] Error handling implemented
- [ ] Loading states added
- [ ] Tests written (if applicable)
- [ ] CI passes
- [ ] Documentation updated
