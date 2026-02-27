# Authentication + Admin Template

A reusable template project providing:
- **JWT Authentication** (register, login, password reset, email verification)
- **Admin Panel** (dashboard, user management, admin user management)
- **Modern Stack** (React + TypeScript + Laravel)

---

## Quick Start

### Prerequisites
- Node.js 18+ (or Bun)
- PHP 8.2+
- Composer
- MySQL 8.0+

### Frontend Setup

```bash
# Install dependencies
npm install
# or
bun install

# Start development server
npm run dev
# or
bun dev
```

Frontend runs at `http://localhost:5173`

### Backend Setup

```bash
cd backend

# Install dependencies
composer install

# Configure environment
cp .env.example .env
php artisan key:generate

# Update .env with your database credentials
# DB_CONNECTION=mysql
# DB_HOST=127.0.0.1
# DB_PORT=3306
# DB_DATABASE=your_database
# DB_USERNAME=your_username
# DB_PASSWORD=your_password

# Run migrations
php artisan migrate

# Start server
php artisan serve
```

Backend runs at `http://localhost:8000`

### Environment Variables

**Frontend (.env):**
```
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

**Backend (backend/.env):**
```
APP_URL=http://localhost:8000
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=your_database
DB_USERNAME=your_username
DB_PASSWORD=your_password
JWT_SECRET=your_jwt_secret

# Mail configuration (for OTP emails)
MAIL_MAILER=smtp
MAIL_HOST=smtp.mailtrap.io
MAIL_PORT=2525
MAIL_USERNAME=your_username
MAIL_PASSWORD=your_password
MAIL_FROM_ADDRESS=noreply@example.com
MAIL_FROM_NAME="${APP_NAME}"
```

---

## Features

### Authentication
- ✅ User registration with email verification (OTP)
- ✅ Login with JWT tokens
- ✅ Password reset via OTP
- ✅ Token refresh mechanism
- ✅ Role-based access control (user, admin)

### Admin Panel
- ✅ Admin login
- ✅ Admin dashboard with statistics
- ✅ Users CRUD (Create, Read, Update, Delete)
- ✅ Admins CRUD (same as users, filtered by role)
- ✅ User suspension/unsuspension
- ✅ Password reset for users
- ✅ Admin audit logging

---

## Project Structure

```
nxt.base/
├── backend/              # Laravel API
│   ├── app/
│   │   ├── Http/
│   │   │   ├── Controllers/Api/V1/
│   │   │   │   ├── AuthController.php
│   │   │   │   ├── OtpVerificationController.php
│   │   │   │   ├── HealthController.php
│   │   │   │   └── Admin/
│   │   │   │       ├── UserController.php
│   │   │   │       └── AnalyticsController.php
│   │   │   ├── Middleware/RoleMiddleware.php
│   │   │   └── Requests/      # Form validation
│   │   ├── Models/
│   │   │   ├── User.php
│   │   │   ├── PasswordResetOtp.php
│   │   │   └── AdminAuditLog.php
│   │   ├── Policies/UserPolicy.php
│   │   └── Mail/              # Email templates
│   ├── routes/api.php
│   └── database/migrations/
│
├── src/                   # Frontend (React + TypeScript)
│   ├── pages/
│   │   ├── Auth.tsx
│   │   ├── ResetPassword.tsx
│   │   ├── VerifyPhone.tsx
│   │   ├── NotFound.tsx
│   │   └── admin/
│   │       ├── Login.tsx
│   │       ├── Dashboard.tsx
│   │       ├── Users.tsx
│   │       ├── AdminUsers.tsx
│   │       ├── NewUser.tsx
│   │       └── NewAdminUser.tsx
│   ├── components/
│   │   ├── admin/         # Admin components
│   │   ├── form/          # Form components
│   │   └── ui/            # UI components (shadcn/ui)
│   ├── services/          # API clients
│   │   ├── authService.ts
│   │   ├── adminGateway.ts
│   │   └── adminUsersGateway.ts
│   ├── contexts/
│   │   └── AuthContext.tsx
│   └── hooks/             # Custom React hooks
│
├── docs/                  # Documentation
├── ARCHITECTURE.md        # Architecture documentation
├── FRONTEND_STRUCTURE.md  # Frontend documentation
├── CODING_GUIDELINES.md   # Coding standards
├── DEVELOPER_GUIDELINES.md # Setup instructions
└── BRANCHING_STRATEGY.md  # Git workflow
```

---

## API Endpoints

### Authentication
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login
- `POST /api/v1/auth/logout` - Logout
- `POST /api/v1/auth/refresh` - Refresh token
- `GET /api/v1/auth/me` - Get current user
- `POST /api/v1/auth/verify-otp` - Verify OTP
- `POST /api/v1/auth/forgot-password` - Request password reset
- `POST /api/v1/auth/reset-password` - Reset password

### Admin (requires admin role)
- `GET /api/v1/admin/users` - List users
- `POST /api/v1/admin/users` - Create user
- `GET /api/v1/admin/users/{id}` - Get user
- `PUT /api/v1/admin/users/{id}` - Update user
- `DELETE /api/v1/admin/users/{id}` - Delete user
- `POST /api/v1/admin/users/{id}/suspend` - Suspend user
- `POST /api/v1/admin/users/{id}/unsuspend` - Unsuspend user
- `POST /api/v1/admin/users/{id}/reset-password` - Reset password
- `GET /api/v1/admin/analytics/overview` - Dashboard stats

### Health
- `GET /api/v1/health` - Health check
- `GET /api/v1/ready` - Readiness check (DB + migrations)

---

## Documentation

- **[ARCHITECTURE.md](./ARCHITECTURE.md)** - System architecture and design
- **[FRONTEND_STRUCTURE.md](./FRONTEND_STRUCTURE.md)** - Frontend structure and patterns
- **[CODING_GUIDELINES.md](./CODING_GUIDELINES.md)** - Coding standards and best practices
- **[DEVELOPER_GUIDELINES.md](./DEVELOPER_GUIDELINES.md)** - Setup and development workflow
- **[BRANCHING_STRATEGY.md](./BRANCHING_STRATEGY.md)** - Git workflow and branching
- **[ARCHITECTURE_REFACTORING_REPORT.md](./ARCHITECTURE_REFACTORING_REPORT.md)** - Refactoring audit report
- **[CODE_REVIEW_REPORT.md](./CODE_REVIEW_REPORT.md)** - Code quality and security audit

---

## Technology Stack

### Frontend
- React 18
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui (Radix UI components)
- React Router v6
- React Query (TanStack Query)

### Backend
- Laravel 11
- PHP 8.2+
- MySQL 8.0+
- JWT Authentication (tymon/jwt-auth)

---

## Development

### Running Tests

**Backend:**
```bash
cd backend
php artisan test
```

**Frontend:**
```bash
npm test
# or
bun test
```

### Code Quality

**Backend:**
```bash
cd backend
composer run lint
composer run static-analysis
```

**Frontend:**
```bash
npm run lint
npm run typecheck
```

---

## Deployment

See `docs/ci/CI_STYLE_GUIDE.md` for CI/CD and deployment instructions.

### Frontend
- Build: `npm run build`
- Deploy `dist/` to static hosting (Vercel, Netlify, etc.)

### Backend
- Requirements: PHP 8.2+, MySQL 8.0+
- Steps:
  1. `composer install --no-dev`
  2. `php artisan config:cache`
  3. `php artisan route:cache`
  4. `php artisan migrate --force`
  5. Restart PHP-FPM

---

## Extending the Template

### Adding New Features

1. **Backend:**
   - Create migration: `php artisan make:migration create_xxx_table`
   - Create model: `php artisan make:model Xxx`
   - Create controller: `php artisan make:controller Api/V1/XxxController`
   - Create FormRequest: `php artisan make:request XxxRequest`
   - Add routes to `routes/api.php`

2. **Frontend:**
   - Create page in `src/pages/`
   - Create service in `src/services/`
   - Add route to `src/App.tsx`

See `CODING_GUIDELINES.md` for detailed patterns and examples.

---

## License

This is a template project. Customize as needed for your use case.

---

## Support

For issues or questions:
1. Check documentation in `docs/`
2. Review `ARCHITECTURE.md` and `CODING_GUIDELINES.md`
3. Check Laravel and React documentation


