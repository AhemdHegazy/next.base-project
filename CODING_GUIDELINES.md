# Coding Guidelines

## Overview

This document outlines coding standards, naming conventions, and best practices for the authentication + admin template project.

---

## General Principles

1. **Simplicity over complexity** - Prefer straightforward solutions
2. **Consistency** - Follow existing patterns
3. **Readability** - Code should be self-documenting
4. **Security first** - Never trust user input
5. **Performance aware** - Avoid N+1 queries, cache when appropriate

---

## Backend (Laravel) Guidelines

### File Organization

```
app/
├── Http/
│   ├── Controllers/
│   │   └── Api/V1/          # API controllers
│   ├── Requests/             # Form validation
│   └── Middleware/           # Custom middleware
├── Models/                   # Eloquent models
├── Services/                 # Business logic
├── Policies/                 # Authorization policies
└── Mail/                     # Email classes
```

### Naming Conventions

**Controllers:**
- `UserController.php` - Resource controller
- `AuthController.php` - Feature controller
- Methods: `index()`, `store()`, `show()`, `update()`, `destroy()`

**Models:**
- Singular, PascalCase: `User.php`, `PasswordResetOtp.php`
- Table name: plural, snake_case: `users`, `password_reset_otps`

**FormRequests:**
- `CreateUserRequest.php`, `UpdateUserRequest.php`
- `LoginRequest.php`, `RegisterRequest.php`

**Services:**
- `UserService.php`, `AuthService.php`
- Methods: `createUser()`, `suspendUser()`

**Policies:**
- `UserPolicy.php`
- Methods: `view()`, `create()`, `update()`, `delete()`, `suspend()`

### Code Structure

**Controller Example:**
```php
class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        // 1. Build query
        $query = User::query();
        
        // 2. Apply filters
        if ($request->has('role')) {
            $query->where('role', $request->role);
        }
        
        // 3. Paginate
        $users = $query->paginate(20);
        
        // 4. Return response
        return $this->successResponse($users);
    }
}
```

**FormRequest Example:**
```php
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

### Best Practices

1. **Thin Controllers** - Move business logic to Services
2. **Use FormRequests** - Never validate in controllers
3. **Use Policies** - Check authorization in policies, not controllers
4. **Eager Load** - Always use `with()` for relationships
5. **Transactions** - Use DB transactions for multi-step operations
6. **Error Handling** - Use try-catch only when necessary
7. **Return Early** - Use early returns to reduce nesting
8. **Type Hints** - Always type hint method parameters and returns

### Database

**Migrations:**
- Use descriptive names: `2024_01_01_000000_create_users_table.php`
- Always include `timestamps()` or `timestampsTz()`
- Use soft deletes: `$table->softDeletes()`
- Add indexes: `$table->index('email')`

**Models:**
- Use `$fillable` (not `$guarded`)
- Define relationships explicitly
- Use accessors/mutators sparingly
- Use casts for dates, JSON, etc.

### Security

1. **Never trust input** - Always validate
2. **Hash passwords** - Use `Hash::make()`
3. **Use prepared statements** - Eloquent handles this
4. **Rate limit** - Use `throttle` middleware
5. **Log sensitive actions** - Use AdminAuditLog
6. **Check authorization** - Use `$this->authorize()`

---

## Frontend (React + TypeScript) Guidelines

### File Organization

```
src/
├── pages/                   # Page components
├── components/              # Reusable components
│   ├── admin/              # Admin-specific components
│   └── ui/                 # Shared UI components
├── services/               # API client services
├── contexts/               # React contexts
├── hooks/                  # Custom hooks
├── utils/                  # Utility functions
└── types/                  # TypeScript types
```

### Naming Conventions

**Components:**
- PascalCase: `UserList.tsx`, `AdminDashboard.tsx`
- Files match component name

**Services:**
- camelCase: `authService.ts`, `adminGateway.ts`
- Functions: `getUsers()`, `createUser()`

**Types/Interfaces:**
- PascalCase: `User`, `DashboardStats`
- Prefix interfaces: `IUser` (optional, not required)

**Hooks:**
- camelCase, prefix with `use`: `useAuth()`, `useUsers()`

### Component Structure

```typescript
// UserList.tsx
import { useState, useEffect } from 'react';
import { getUsers } from '@/services/adminGateway';

interface UserListProps {
  role?: 'user' | 'admin';
}

export default function UserList({ role }: UserListProps) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUsers();
  }, [role]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const response = await getUsers({ role });
      setUsers(response.data);
    } catch (error) {
      console.error('Failed to load users:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      {users.map(user => (
        <div key={user.id}>{user.name}</div>
      ))}
    </div>
  );
}
```

### Best Practices

1. **Type Everything** - Use TypeScript types/interfaces
2. **Extract Logic** - Move API calls to services
3. **Use Hooks** - Prefer hooks over class components
4. **Error Handling** - Always handle errors
5. **Loading States** - Show loading indicators
6. **Memoization** - Use `useMemo`/`useCallback` sparingly
7. **Component Size** - Keep components under 200 lines
8. **Props Drilling** - Use Context for shared state

### API Client

**Service Pattern:**
```typescript
// adminGateway.ts
export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
}

export async function getUsers(params?: {
  role?: string;
  page?: number;
}): Promise<PaginatedResponse<User>> {
  return await laravelGet<PaginatedResponse<User>>('/admin/users', params);
}
```

**Error Handling:**
```typescript
try {
  const users = await getUsers();
  setUsers(users.data);
} catch (error) {
  toast.error('Failed to load users');
  console.error(error);
}
```

---

## Code Quality Standards

### Complexity

- **Functions**: Max 50 lines, single responsibility
- **Classes**: Max 500 lines
- **Cyclomatic Complexity**: Max 10 per function

### Comments

- **When to comment:**
  - Complex business logic
  - Non-obvious decisions
  - Public API documentation
- **When NOT to comment:**
  - Self-explanatory code
  - Obvious implementations

### Testing

**Backend:**
- Feature tests for API endpoints
- Unit tests for services
- Test authorization and validation

**Frontend:**
- Unit tests for utilities
- Component tests for critical UI
- Integration tests for flows

---

## Git Conventions

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

<body>

<footer>
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation
- `style`: Formatting
- `refactor`: Code restructuring
- `test`: Tests
- `chore`: Maintenance

**Examples:**
```
feat(auth): add password reset flow
fix(admin): resolve user suspension bug
docs: update API documentation
refactor(services): extract user creation logic
```

### Branch Naming

- `feature/user-profile`
- `fix/login-error`
- `chore/update-dependencies`

---

## Performance Guidelines

### Backend

1. **Eager Loading:**
   ```php
   // BAD
   $users = User::all();
   foreach ($users as $user) {
       $user->bookings; // N+1 query
   }
   
   // GOOD
   $users = User::with('bookings')->get();
   ```

2. **Pagination:**
   ```php
   $users = User::paginate(20); // Always paginate
   ```

3. **Caching:**
   ```php
   $stats = Cache::remember('dashboard.stats', 300, function () {
       return User::count();
   });
   ```

### Frontend

1. **React Query:**
   ```typescript
   const { data, isLoading } = useQuery({
     queryKey: ['users'],
     queryFn: () => getUsers(),
     staleTime: 5 * 60 * 1000, // 5 minutes
   });
   ```

2. **Code Splitting:**
   ```typescript
   const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
   ```

---

## Security Guidelines

### Backend

1. **Input Validation:**
   - Always use FormRequest
   - Validate all user inputs
   - Sanitize where appropriate

2. **Authorization:**
   - Use Policies, not inline checks
   - Check permissions early
   - Log sensitive actions

3. **SQL Injection:**
   - Use Eloquent (parameterized)
   - Never use raw queries with user input

4. **XSS:**
   - React escapes by default
   - Never use `dangerouslySetInnerHTML`

### Frontend

1. **API Keys:**
   - Never commit secrets
   - Use environment variables
   - Don't expose in client code

2. **Tokens:**
   - Store in memory (not localStorage)
   - Refresh before expiration
   - Clear on logout

---

## Documentation

### Code Comments

```php
/**
 * Suspend a user account.
 * 
 * Prevents user from logging in and using the platform.
 * Logs action in admin audit trail.
 * 
 * @param User $user
 * @param string|null $reason
 * @return JsonResponse
 */
public function suspend(User $user, ?string $reason = null): JsonResponse
```

### API Documentation

Use OpenAPI annotations:
```php
/**
 * @OA\Post(
 *   path="/api/v1/admin/users/{id}/suspend",
 *   summary="Suspend a user",
 *   ...
 * )
 */
```

---

## Checklist for New Features

- [ ] Backend controller created
- [ ] FormRequest validation added
- [ ] Policy authorization added
- [ ] Routes added to `api.php`
- [ ] Frontend service created
- [ ] Frontend page/component created
- [ ] Route added to `App.tsx`
- [ ] Error handling implemented
- [ ] Loading states added
- [ ] Tests written (if applicable)
- [ ] Documentation updated

---

## Common Patterns

### Paginated List

**Backend:**
```php
public function index(Request $request): JsonResponse
{
    $query = User::query();
    // ... filters ...
    $users = $query->paginate(20);
    return $this->successResponse($users);
}
```

**Frontend:**
```typescript
const [page, setPage] = useState(1);
const { data, isLoading } = useQuery({
  queryKey: ['users', page],
  queryFn: () => getUsers({ page }),
});
```

### Create with Validation

**Backend:**
```php
public function store(CreateUserRequest $request): JsonResponse
{
    $user = User::create($request->validated());
    return $this->successResponse($user, 'User created', 201);
}
```

**Frontend:**
```typescript
const handleSubmit = async (data: CreateUserData) => {
  try {
    await createUser(data);
    toast.success('User created');
    navigate('/admin/users');
  } catch (error) {
    toast.error('Failed to create user');
  }
};
```

---

## Resources

- [Laravel Documentation](https://laravel.com/docs)
- [React Documentation](https://react.dev)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [Conventional Commits](https://www.conventionalcommits.org/)
