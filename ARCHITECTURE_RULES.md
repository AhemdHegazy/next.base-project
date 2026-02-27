# Architecture Rules
**Authentication + Admin Template** - Frontend (Vite + TypeScript) + Backend (Laravel API) + MySQL

## 🚨 Enforcement Notice (Non-Negotiable)

Follow all `.cursorrules` strictly.  
Treat violations as CI failures.

---

## 1) Repository Structure (Monorepo – Mandatory)

```
nxt.base/
├── backend/          # Laravel API
├── src/              # Frontend (Vite + React)
├── docs/             # Documentation
└── public/           # Static assets
```

**Rules:**
- Frontend and backend are separate deployables
- Share API contracts only (no direct DB access from frontend)
- Backend is source of truth for business rules

---

## 2) API Design Rules

### Endpoint Structure
- All endpoints under `/api/v1`
- Use RESTful conventions where applicable
- Response envelope format (see below)

### Response Format

**Success:**
```json
{
  "success": true,
  "data": { ... },
  "message": "Optional message"
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message",
    "details": { ... }
  }
}
```

### Pagination
```json
{
  "success": true,
  "data": [...],
  "meta": {
    "current_page": 1,
    "per_page": 20,
    "total": 100,
    "last_page": 5
  }
}
```

---

## 3) Authentication & Authorization

### Authentication
- JWT-based (tymon/jwt-auth)
- Short-lived access tokens
- Refresh token mechanism
- Rate limiting on auth endpoints

### Authorization
- Role-based: `user`, `admin`
- Middleware: `auth:api`, `role:admin`
- Policies for fine-grained permissions
- Self-action protection (can't suspend self)

### Security Rules
- All passwords hashed (bcrypt)
- OTP-based email verification
- Rate limiting on sensitive endpoints
- Input validation via FormRequest
- SQL injection protection (Eloquent ORM)

---

## 4) Frontend Rules

### API Client
- Single API client module: `src/integrations/laravel/client.ts`
- Token handling:
  - Access token in memory
  - Refresh token in httpOnly cookie (preferred) OR secure storage
- Automatic token refresh on 401

### Routing
- Protected routes use guards: `AdminRouteGuard`, `AuthRouteGuard`
- Public routes: `/auth`, `/reset-password`, `/verify-phone`
- Admin routes: `/admin/*` (requires admin role)

### State Management
- React Context for auth state
- React Query for server state caching
- Local state for UI state

---

## 5) Backend Rules (Laravel)

### Controllers
- Thin controllers (delegate to services)
- Use FormRequest for validation
- Use Policies for authorization
- Return standard response format

### Models
- Use `$fillable` (not `$guarded`)
- Define relationships explicitly
- Use soft deletes for user data
- UUID primary keys

### Database
- Migrations only (no manual schema edits)
- Indexes on foreign keys + common filters
- Soft deletes where user data is involved

### Services
- Business logic in service classes
- Reusable across controllers
- Testable in isolation

---

## 6) Code Quality Rules

### Simplicity
- Prefer straightforward solutions
- Avoid over-engineering
- Keep functions under 50 lines
- Keep classes under 500 lines

### Readability
- Self-documenting code
- Meaningful variable names
- Consistent formatting
- Type hints everywhere (PHP/TypeScript)

### Testing
- Feature tests for API endpoints
- Unit tests for services
- Test authorization and validation

---

## 7) Performance Rules

### Backend
- Eager load relationships (`with()`)
- Paginate all lists (max 100 per page)
- Cache expensive queries (5 min default)
- Use database indexes

### Frontend
- React Query caching (5 min stale time)
- Code splitting for routes
- Lazy load heavy components

---

## 8) Security Rules

### Input Validation
- All inputs validated (FormRequest)
- Never trust user input
- Sanitize where appropriate

### Authorization
- Check permissions early
- Use Policies, not inline checks
- Log sensitive actions (AdminAuditLog)

### Data Protection
- Hash passwords (bcrypt)
- Encrypt sensitive data at rest
- Use HTTPS in production
- Never expose secrets in code

---

## 9) Documentation Rules

### Code Documentation
- Document complex logic
- Use OpenAPI annotations for endpoints
- Keep README files updated

### API Documentation
- Document all endpoints
- Include request/response examples
- Document error codes

---

## 10) Deployment Rules

### Frontend
- Build: `npm run build` or `bun run build`
- Deploy `dist/` to static hosting
- Set environment variables

### Backend
- Run migrations before deploy
- Cache config and routes
- Use queue for emails (recommended)
- Health check endpoint: `/api/v1/health`

---

## 11) Definition of Done

A feature is "done" when:
- [ ] Backend implemented (controller, validation, authorization)
- [ ] Frontend implemented (page, service, route)
- [ ] Error handling added
- [ ] Loading states added
- [ ] Tests written (if applicable)
- [ ] Documentation updated
- [ ] CI passes

---

## Violations

Any violation of these rules should be treated as a CI failure.  
Code reviews must enforce these standards.