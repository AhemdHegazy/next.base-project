# Laravel Backend API

Authentication + Admin Template - Backend API

## Setup

### Prerequisites
- PHP >= 8.2
- Composer
- MySQL 8.0+

### Installation

1. **Install dependencies:**
   ```bash
   composer install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   php artisan key:generate
   ```

3. **Update `.env` with your configuration:**
   ```env
   APP_URL=http://localhost:8000
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=your_database
   DB_USERNAME=your_username
   DB_PASSWORD=your_password
   
   JWT_SECRET=your_jwt_secret
   
   # Mail configuration
   MAIL_MAILER=smtp
   MAIL_HOST=smtp.mailtrap.io
   MAIL_PORT=2525
   MAIL_USERNAME=your_username
   MAIL_PASSWORD=your_password
   MAIL_FROM_ADDRESS=noreply@example.com
   ```

4. **Run migrations:**
   ```bash
   php artisan migrate
   ```

5. **Generate JWT secret:**
   ```bash
   php artisan jwt:secret
   ```

6. **Start the server:**
   ```bash
   php artisan serve
   ```

The API will be available at `http://localhost:8000`

---

## API Structure

### Versioning
All API endpoints are versioned under `/api/v1`

### Response Format

**Success Response:**
```json
{
  "success": true,
  "data": { ... },
  "message": "Optional message"
}
```

**Error Response:**
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Error message",
    "details": { ... }
  }
}
```

### Endpoints

#### Authentication
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login
- `POST /api/v1/auth/logout` - Logout (requires auth)
- `POST /api/v1/auth/refresh` - Refresh token
- `GET /api/v1/auth/me` - Get current user (requires auth)
- `POST /api/v1/auth/verify-otp` - Verify OTP
- `POST /api/v1/auth/forgot-password` - Request password reset
- `POST /api/v1/auth/reset-password` - Reset password

#### Admin (requires admin role)
- `GET /api/v1/admin/users` - List users
- `POST /api/v1/admin/users` - Create user
- `GET /api/v1/admin/users/{id}` - Get user
- `PUT /api/v1/admin/users/{id}` - Update user
- `DELETE /api/v1/admin/users/{id}` - Delete user
- `POST /api/v1/admin/users/{id}/suspend` - Suspend user
- `POST /api/v1/admin/users/{id}/unsuspend` - Unsuspend user
- `POST /api/v1/admin/users/{id}/reset-password` - Reset password
- `GET /api/v1/admin/analytics/overview` - Dashboard statistics

#### Health
- `GET /api/v1/health` - Health check
- `GET /api/v1/ready` - Readiness check (DB + migrations)

---

## Project Structure

```
backend/
├── app/
│   ├── Http/
│   │   ├── Controllers/
│   │   │   ├── Api/V1/
│   │   │   │   ├── AuthController.php
│   │   │   │   ├── OtpVerificationController.php
│   │   │   │   ├── HealthController.php
│   │   │   │   └── Admin/
│   │   │   │       ├── UserController.php
│   │   │   │       └── AnalyticsController.php
│   │   │   └── Controller.php (base controller)
│   │   ├── Requests/        # Form validation
│   │   └── Middleware/       # Custom middleware
│   ├── Models/
│   │   ├── User.php
│   │   ├── PasswordResetOtp.php
│   │   └── AdminAuditLog.php
│   ├── Services/            # Business logic
│   ├── Policies/            # Authorization policies
│   └── Mail/                # Email classes
├── routes/
│   └── api.php              # API routes
├── database/
│   └── migrations/          # Database schema
└── config/
    ├── cors.php             # CORS configuration
    └── jwt.php              # JWT configuration
```

---

## Authentication

### JWT Tokens
- Access tokens are short-lived (default: 60 minutes)
- Refresh tokens are used to obtain new access tokens
- Tokens include user role in claims

### Usage
Include token in Authorization header:
```
Authorization: Bearer {access_token}
```

---

## Validation

All form requests should extend `App\Http\Requests\BaseFormRequest`:

```php
use App\Http\Requests\BaseFormRequest;

class CreateUserRequest extends BaseFormRequest
{
    public function rules(): array
    {
        return [
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users',
            'password' => 'required|string|min:8',
            'role' => 'required|in:user,admin',
        ];
    }
}
```

---

## Authorization

### Role-Based Access Control
- Roles: `user`, `admin`
- Middleware: `auth:api`, `role:admin`
- Policies for fine-grained permissions

### Example
```php
// In controller
$this->authorize('suspend', $user);

// In UserPolicy
public function suspend(User $admin, User $user): bool
{
    return $admin->isAdmin() && $admin->id !== $user->id;
}
```

---

## Error Handling

The application uses a unified error response format. Common error codes:
- `VALIDATION_ERROR` - Validation failed (422)
- `UNAUTHENTICATED` - Not authenticated (401)
- `UNAUTHORIZED` - Not authorized (403)
- `NOT_FOUND` - Resource not found (404)
- `INTERNAL_ERROR` - Server error (500)

---

## Database

### Migrations
- Run: `php artisan migrate`
- Rollback: `php artisan migrate:rollback`
- Fresh: `php artisan migrate:fresh` (⚠️ drops all tables)

### Models
- Use `$fillable` for mass assignment
- Use soft deletes: `SoftDeletes` trait
- UUID primary keys

---

## CORS Configuration

CORS is configured in `config/cors.php` and can be customized via environment variables:
- `CORS_ALLOWED_ORIGINS`: Comma-separated list of allowed origins
- `CORS_SUPPORTS_CREDENTIALS`: Enable/disable credentials support

---

## Testing

```bash
# Run all tests
php artisan test

# Run specific test
php artisan test --filter UserControllerTest

# With coverage
php artisan test --coverage
```

---

## Code Quality

```bash
# Lint
composer run lint

# Static analysis (if configured)
composer run static-analysis

# Format code
composer run format
```

---

## Troubleshooting

### JWT Token Issues
- Verify `JWT_SECRET` is set in `.env`
- Run `php artisan jwt:secret` to generate new secret
- Clear config cache: `php artisan config:clear`

### Database Connection
- Verify `.env` DB_* variables
- Check MySQL is running
- Verify user has permissions

### Email Not Sending
- Check `.env` mail configuration
- Check logs: `storage/logs/laravel.log`
- Verify SMTP credentials

---

## Documentation

See root-level documentation:
- `../ARCHITECTURE.md` - System architecture
- `../CODING_GUIDELINES.md` - Coding standards
- `../DEVELOPER_GUIDELINES.md` - Development workflow
