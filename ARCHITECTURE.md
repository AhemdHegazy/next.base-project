# Architecture Documentation

## Overview

This is a **reusable authentication + admin template** built as a monorepo with:
- **Frontend**: Vite + TypeScript + React
- **Backend**: Laravel API
- **Database**: MySQL
- **Authentication**: JWT (tymon/jwt-auth)

---

## Repository Structure

```
nxt.base/
├── backend/              # Laravel API
│   ├── app/
│   │   ├── Http/
│   │   │   ├── Controllers/
│   │   │   │   └── Api/V1/
│   │   │   │       ├── AuthController.php
│   │   │   │       ├── OtpVerificationController.php
│   │   │   │       ├── HealthController.php
│   │   │   │       └── Admin/
│   │   │   │           ├── UserController.php
│   │   │   │           └── AnalyticsController.php
│   │   │   └── Requests/    # Form validation
│   │   ├── Models/
│   │   │   ├── User.php
│   │   │   ├── PasswordResetOtp.php
│   │   │   └── AdminAuditLog.php
│   │   └── Services/        # Business logic
│   ├── routes/
│   │   └── api.php         # API routes
│   └── database/
│       └── migrations/     # Database schema
│
├── src/                   # Frontend (Vite + React)
│   ├── pages/
│   │   ├── Auth.tsx
│   │   ├── ResetPassword.tsx
│   │   ├── VerifyPhone.tsx
│   │   └── admin/
│   │       ├── Login.tsx
│   │       ├── Dashboard.tsx
│   │       ├── Users.tsx
│   │       ├── AdminUsers.tsx
│   │       ├── NewUser.tsx
│   │       └── NewAdminUser.tsx
│   ├── components/
│   │   ├── admin/
│   │   │   ├── AdminLayout.tsx
│   │   │   └── AdminRouteGuard.tsx
│   │   └── ui/             # Shared UI components
│   ├── services/           # API client services
│   │   ├── authService.ts
│   │   ├── adminGateway.ts
│   │   └── adminUsersGateway.ts
│   └── contexts/
│       └── AuthContext.tsx
│
├── docs/                  # Documentation
│   └── ci/                # CI/CD guidelines
│
├── ARCHITECTURE.md        # This file
├── CODING_GUIDELINES.md   # Coding standards
├── DEVELOPER_GUIDELINES.md # Setup instructions
└── BRANCHING_STRATEGY.md  # Git workflow
```

---

## Core Features

### 1. Authentication System

**Backend:**
- User registration with email verification (OTP)
- JWT-based authentication (access + refresh tokens)
- Password reset via OTP
- Role-based access control (user, admin)
- Suspension/unsuspension support

**Frontend:**
- Login/Register pages
- Password reset flow
- Phone/email verification
- Protected routes with guards

**Endpoints:**
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login
- `POST /api/v1/auth/logout` - Logout
- `POST /api/v1/auth/refresh` - Refresh token
- `GET /api/v1/auth/me` - Get current user
- `POST /api/v1/auth/verify-otp` - Verify OTP
- `POST /api/v1/auth/forgot-password` - Request password reset
- `POST /api/v1/auth/reset-password` - Reset password

---

### 2. Admin Panel

**Features:**
- Admin login page
- Admin dashboard with user statistics
- Users CRUD (Create, Read, Update, Delete)
- Admins CRUD (same as users, filtered by role='admin')
- User suspension/unsuspension
- Password reset for users

**Endpoints:**
- `GET /api/v1/admin/users` - List users
- `POST /api/v1/admin/users` - Create user
- `GET /api/v1/admin/users/{id}` - Get user
- `PUT /api/v1/admin/users/{id}` - Update user
- `DELETE /api/v1/admin/users/{id}` - Delete user
- `POST /api/v1/admin/users/{id}/suspend` - Suspend user
- `POST /api/v1/admin/users/{id}/unsuspend` - Unsuspend user
- `POST /api/v1/admin/users/{id}/reset-password` - Reset password
- `GET /api/v1/admin/analytics/overview` - Dashboard stats

---

## Technology Stack

### Frontend
- **Framework**: React 18
- **Build Tool**: Vite
- **Language**: TypeScript
- **UI Library**: shadcn/ui (Radix UI + Tailwind CSS)
- **State Management**: React Context (AuthContext)
- **HTTP Client**: Fetch API (via Laravel client wrapper)
- **Routing**: React Router v6

### Backend
- **Framework**: Laravel 11
- **Language**: PHP 8.2+
- **Database**: MySQL 8.0+
- **Authentication**: tymon/jwt-auth
- **Validation**: Laravel FormRequest
- **Authorization**: Policies/Gates

---

## API Design

### Response Format

**Success:**
```json
{
  "success": true,
  "data": { ... },
  "message": "Optional success message"
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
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

### Authentication

All protected endpoints require:
```
Authorization: Bearer {access_token}
```

Tokens expire after configured TTL. Use refresh token to obtain new access token.

---

## Database Schema

### Core Tables

**users**
- `id` (UUID, primary key)
- `name`
- `email` (unique)
- `password` (hashed)
- `phone` (E.164 format)
- `role` (enum: 'user', 'admin')
- `suspended_at` (nullable timestamp)
- `otp_code` (hashed, nullable)
- `otp_expires_at` (nullable timestamp)
- `otp_verified_at` (nullable timestamp)
- `email_verified_at` (nullable timestamp)
- `created_at`, `updated_at`, `deleted_at` (soft deletes)

**password_reset_otps**
- `id` (UUID)
- `email`
- `otp` (hashed)
- `expires_at`
- `used_at` (nullable)
- `created_at`

**admin_audit_logs**
- `id` (UUID)
- `admin_id` (foreign key to users)
- `action` (string, e.g., 'user.create')
- `resource_type` (string, e.g., 'User')
- `resource_id` (string, UUID)
- `old_values` (JSON, nullable)
- `new_values` (JSON, nullable)
- `description` (text)
- `created_at`

---

## Security

### Authentication
- JWT tokens with short expiration
- Refresh token mechanism
- Password hashing (bcrypt)
- OTP-based email verification
- Rate limiting on auth endpoints

### Authorization
- Role-based access control (RBAC)
- Middleware: `auth:api`, `role:admin`
- Policies for fine-grained permissions
- Self-action protection (can't suspend self)

### Input Validation
- All inputs validated via FormRequest classes
- SQL injection protection (Eloquent ORM)
- XSS protection (React escapes by default)
- CSRF not needed (API uses JWT)

---

## Performance

### Backend
- Eager loading for relationships (`with()`)
- Query pagination (max 100 per page)
- Caching for dashboard stats (5 minutes)
- Database indexes on foreign keys and search fields

### Frontend
- React Query for caching (5 min stale time)
- Code splitting (Vite handles automatically)
- Lazy loading for routes

---

## Development Workflow

See `DEVELOPER_GUIDELINES.md` for:
- Local setup instructions
- Environment variables
- Running the application
- Testing

See `BRANCHING_STRATEGY.md` for:
- Git workflow
- Branch naming
- PR process
- CI/CD integration

---

## Deployment

### Frontend
- Build: `npm run build` or `bun run build`
- Output: `dist/` directory
- Deploy to: Vercel, Netlify, Cloudflare Pages, or static hosting

### Backend
- Requirements: PHP 8.2+, MySQL 8.0+, Composer
- Steps:
  1. `composer install --no-dev`
  2. `php artisan config:cache`
  3. `php artisan route:cache`
  4. `php artisan migrate --force`
  5. Restart PHP-FPM

See `docs/ci/CI_STYLE_GUIDE.md` for CI/CD details.

---

## Extending the Template

### Adding New Features

1. **Backend:**
   - Create migration: `php artisan make:migration create_xxx_table`
   - Create model: `php artisan make:model Xxx`
   - Create controller: `php artisan make:controller Api/V1/XxxController`
   - Create FormRequest: `php artisan make:request XxxRequest`
   - Add routes to `routes/api.php`
   - Add policies if needed

2. **Frontend:**
   - Create page in `src/pages/`
   - Create service in `src/services/`
   - Add route to `src/App.tsx`
   - Add route guard if needed

### Adding New Roles

1. Update `users.role` enum in migration
2. Add role middleware: `app/Http/Middleware/RoleMiddleware.php`
3. Update User model `hasRole()` methods
4. Add role checks in policies

---

## Best Practices

1. **Always use FormRequest for validation**
2. **Use Policies for authorization** (not inline checks)
3. **Eager load relationships** to avoid N+1 queries
4. **Use transactions** for multi-step operations
5. **Log admin actions** via AdminAuditLog
6. **Rate limit** sensitive endpoints
7. **Cache** expensive queries
8. **Use soft deletes** for user data
9. **Return consistent** API response format
10. **Write tests** for critical paths

---

## Troubleshooting

### Common Issues

**JWT Token Expired:**
- Use refresh token to get new access token
- If refresh fails, user must login again

**Email Not Sending:**
- Check `.env` mail configuration
- Check logs: `storage/logs/laravel.log`
- Verify SMTP credentials or Gmail OAuth setup

**Database Connection:**
- Verify `.env` DB_* variables
- Check MySQL is running
- Verify user has permissions

**CORS Errors:**
- Check `config/cors.php`
- Verify `CORS_ALLOWED_ORIGINS` in `.env`
- Ensure frontend URL is in allowed origins

---

## License

This is a template project. Customize as needed for your use case.
