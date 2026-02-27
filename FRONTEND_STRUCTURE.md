# Frontend Structure

## Overview

The frontend is a clean, minimal React + TypeScript application using Vite as the build tool. It follows a simple, predictable structure with clear separation between Auth, Admin, and Shared components.

---

## Directory Structure

```
src/
├── pages/                    # Page components (routes)
│   ├── admin/               # Admin pages
│   │   ├── Login.tsx       # Admin login page
│   │   ├── Dashboard.tsx   # Admin dashboard (stats)
│   │   ├── Users.tsx       # App users list
│   │   ├── NewUser.tsx     # Create new app user
│   │   ├── AdminUsers.tsx  # Admin users list
│   │   └── NewAdminUser.tsx # Create new admin user
│   ├── Auth.tsx            # Login/Register page
│   ├── ResetPassword.tsx   # Password reset page
│   ├── VerifyPhone.tsx     # Phone verification page
│   └── NotFound.tsx        # 404 page
│
├── components/              # Reusable components
│   ├── admin/              # Admin-specific components
│   │   ├── AdminLayout.tsx      # Admin page layout
│   │   ├── AdminRouteGuard.tsx  # Admin route protection
│   │   └── TableControls.tsx    # Table filters/search
│   ├── form/               # Form components
│   │   ├── FormInput.tsx
│   │   ├── FormPassword.tsx
│   │   ├── FormSelect.tsx
│   │   └── FormError.tsx
│   ├── forms/              # Complex form components
│   │   └── EgyptianPhoneInput.tsx
│   ├── layout/             # Layout components
│   │   └── MobileLayout.tsx
│   ├── ui/                 # UI components (shadcn/ui)
│   │   ├── button.tsx
│   │   ├── input.tsx
│   │   ├── card.tsx
│   │   └── [60+ UI components]
│   ├── AuthRouteGuard.tsx  # Auth route protection
│   ├── NavLink.tsx         # Navigation link component
│   └── SEO.tsx             # SEO/meta tags
│
├── services/                # API client services
│   ├── authService.ts      # Authentication API
│   ├── authSession.ts      # Token management
│   ├── adminGateway.ts     # Admin dashboard API
│   ├── adminUsersGateway.ts # Admin users CRUD API
│   └── analyticsGateway.ts # Analytics API
│
├── contexts/                # React contexts
│   └── AuthContext.tsx     # Authentication state
│
├── hooks/                   # Custom React hooks
│   ├── use-mobile.tsx      # Mobile detection
│   ├── use-toast.ts        # Toast notifications
│   └── useAdminTable.ts    # Admin table state
│
├── integrations/            # External integrations
│   └── laravel/
│       └── client.ts       # Laravel API client
│
├── lib/                     # Utility libraries
│   ├── utils.ts            # General utilities
│   └── dateUtils.ts        # Date formatting
│
├── utils/                   # Helper utilities
│   ├── errorHandler.ts     # Error handling
│   ├── validation.ts       # Validation helpers
│   ├── formatting.ts       # Formatting helpers
│   ├── calendar.ts         # Calendar utilities
│   └── ValidationError.ts  # Validation error class
│
├── config/                  # Configuration
│   └── featureFlags.ts     # Feature flags
│
├── App.tsx                  # Main app component (routes)
├── main.tsx                 # Entry point
├── index.css                # Global styles
└── vite-env.d.ts           # TypeScript definitions
```

---

## Module Organization

### Authentication Module

**Purpose:** User authentication and session management

**Files:**
- `src/pages/Auth.tsx` - Login/Register page
- `src/pages/ResetPassword.tsx` - Password reset flow
- `src/pages/VerifyPhone.tsx` - Phone verification
- `src/services/authService.ts` - Auth API calls
- `src/services/authSession.ts` - Token storage/management
- `src/contexts/AuthContext.tsx` - Auth state management
- `src/components/AuthRouteGuard.tsx` - Route protection

**Usage:**
```typescript
// Using auth context
import { useAuth } from '@/contexts/AuthContext';

function MyComponent() {
  const { user, login, logout, isAuthenticated } = useAuth();
  // ...
}
```

---

### Admin Module

**Purpose:** Admin panel for managing users and viewing statistics

**Files:**
- `src/pages/admin/Login.tsx` - Admin login page
- `src/pages/admin/Dashboard.tsx` - Admin dashboard
- `src/pages/admin/Users.tsx` - App users CRUD
- `src/pages/admin/AdminUsers.tsx` - Admin users CRUD
- `src/pages/admin/NewUser.tsx` - Create user form
- `src/pages/admin/NewAdminUser.tsx` - Create admin form
- `src/services/adminGateway.ts` - Admin API
- `src/services/adminUsersGateway.ts` - Users CRUD API
- `src/services/analyticsGateway.ts` - Analytics API
- `src/components/admin/AdminLayout.tsx` - Admin layout
- `src/components/admin/AdminRouteGuard.tsx` - Admin route protection
- `src/components/admin/TableControls.tsx` - Table utilities

**Usage:**
```typescript
// Using admin services
import { getUsers } from '@/services/adminUsersGateway';
import { getDashboardStats } from '@/services/adminGateway';

// Using admin layout
import { AdminLayout } from '@/components/admin/AdminLayout';

function AdminPage() {
  return (
    <AdminLayout title="Page Title">
      {/* Page content */}
    </AdminLayout>
  );
}
```

---

### Shared Module

**Purpose:** Reusable components, utilities, and UI elements

**Files:**
- `src/components/ui/*` - shadcn/ui components
- `src/components/form/*` - Form components
- `src/components/layout/*` - Layout components
- `src/lib/utils.ts` - General utilities
- `src/utils/*` - Helper utilities
- `src/hooks/*` - Custom hooks

**Usage:**
```typescript
// Using UI components
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

// Using form components
import { FormInput } from '@/components/form/FormInput';

// Using utilities
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/dateUtils';
```

---

## Routing

### Route Structure

```typescript
// src/App.tsx
<Routes>
  {/* Root - redirects to admin dashboard */}
  <Route path="/" element={<AdminRouteGuard><AdminDashboard /></AdminRouteGuard>} />
  
  {/* Auth routes */}
  <Route path="/auth" element={<AuthRouteGuard><Auth /></AuthRouteGuard>} />
  <Route path="/reset-password" element={<ResetPassword />} />
  <Route path="/verify-phone" element={<VerifyPhone />} />
  
  {/* Admin routes */}
  <Route path="/admin/login" element={<AdminLogin />} />
  <Route path="/admin" element={<AdminRouteGuard><AdminDashboard /></AdminRouteGuard>} />
  <Route path="/admin/users" element={<AdminRouteGuard><AdminUsers /></AdminRouteGuard>} />
  <Route path="/admin/users/new" element={<AdminRouteGuard><AdminNewUser /></AdminRouteGuard>} />
  <Route path="/admin/admin-users" element={<AdminRouteGuard><AdminUsersPage /></AdminRouteGuard>} />
  <Route path="/admin/admin-users/new" element={<AdminRouteGuard><NewAdminUser /></AdminRouteGuard>} />
  
  {/* 404 */}
  <Route path="*" element={<NotFound />} />
</Routes>
```

### Route Guards

**AuthRouteGuard:**
- Redirects authenticated users away from auth pages
- Used for login/register pages

**AdminRouteGuard:**
- Requires user to be authenticated
- Requires user to have admin role
- Redirects to login if not authenticated
- Redirects to home if not admin

---

## State Management

### AuthContext

Global authentication state managed via React Context.

**Provides:**
- `user` - Current user object
- `isAuthenticated` - Boolean authentication status
- `login()` - Login function
- `logout()` - Logout function
- `register()` - Register function
- `refreshToken()` - Refresh JWT token

**Usage:**
```typescript
import { useAuth } from '@/contexts/AuthContext';

function MyComponent() {
  const { user, isAuthenticated, logout } = useAuth();
  
  return (
    <div>
      {isAuthenticated ? (
        <>
          <p>Welcome {user?.name}</p>
          <button onClick={logout}>Logout</button>
        </>
      ) : (
        <p>Please login</p>
      )}
    </div>
  );
}
```

---

## API Client

### Laravel Client

Centralized API client with automatic token handling and error management.

**Features:**
- Automatic JWT token injection
- Automatic token refresh on 401
- Consistent error handling
- TypeScript types

**Usage:**
```typescript
import { laravelGet, laravelPost, laravelPut, laravelDelete } from '@/integrations/laravel/client';

// GET request
const users = await laravelGet<User[]>('/admin/users');

// POST request
const newUser = await laravelPost<User>('/admin/users', {
  name: 'John Doe',
  email: 'john@example.com',
  role: 'user'
});

// PUT request
const updatedUser = await laravelPut<User>(`/admin/users/${userId}`, {
  name: 'Jane Doe'
});

// DELETE request
await laravelDelete(`/admin/users/${userId}`);
```

---

## Styling

### Tailwind CSS

All styling is done using Tailwind CSS utility classes.

**Configuration:**
- `tailwind.config.ts` - Tailwind configuration
- `index.css` - Global styles and Tailwind directives
- Theme colors, spacing, and fonts are configured

**Usage:**
```tsx
<div className="flex items-center justify-between p-4 bg-white rounded-lg shadow-md">
  <h1 className="text-2xl font-bold text-gray-900">Title</h1>
  <Button className="px-4 py-2">Click me</Button>
</div>
```

### shadcn/ui

Pre-built, accessible UI components from shadcn/ui.

**Components available:**
- Button, Input, Card, Table, Dialog, Sheet, Toast, etc.
- All components are customizable via className
- All components support dark mode (if enabled)

---

## Best Practices

### Component Structure

```tsx
// Good component structure
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { getUsers } from '@/services/adminUsersGateway';

export default function MyPage() {
  const [data, setData] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  
  useEffect(() => {
    // Fetch data
  }, []);
  
  return (
    <div className="container mx-auto p-6">
      <Card>
        {/* Component content */}
      </Card>
    </div>
  );
}
```

### Naming Conventions

- **Pages:** PascalCase, descriptive names (e.g., `AdminDashboard.tsx`)
- **Components:** PascalCase (e.g., `FormInput.tsx`)
- **Services:** camelCase, descriptive names (e.g., `adminUsersGateway.ts`)
- **Hooks:** camelCase, prefixed with `use` (e.g., `useAdminTable.ts`)
- **Utilities:** camelCase (e.g., `errorHandler.ts`)

### File Organization

- Keep files small and focused (< 300 lines)
- Group related files in directories
- Use index files for barrel exports
- Co-locate related components

### TypeScript

- Use explicit types for all function parameters
- Use interfaces for complex object types
- Use type inference for simple variables
- Export types from service files

---

## Adding New Features

### Adding a New Page

1. Create page component in `src/pages/`
2. Add route to `src/App.tsx`
3. Create service in `src/services/` (if needed)
4. Add route guard (if protected)

**Example:**
```tsx
// src/pages/admin/NewFeature.tsx
import { AdminLayout } from '@/components/admin/AdminLayout';

export default function NewFeature() {
  return (
    <AdminLayout title="New Feature">
      {/* Page content */}
    </AdminLayout>
  );
}

// src/App.tsx
<Route 
  path="/admin/new-feature" 
  element={<AdminRouteGuard><NewFeature /></AdminRouteGuard>} 
/>
```

### Adding a New Service

1. Create file in `src/services/`
2. Define TypeScript interfaces
3. Implement API calls using Laravel client

**Example:**
```typescript
// src/services/newFeatureGateway.ts
import { laravelGet, laravelPost } from '@/integrations/laravel/client';

export interface NewFeature {
  id: string;
  name: string;
}

export async function getFeatures(): Promise<NewFeature[]> {
  return laravelGet<NewFeature[]>('/admin/features');
}

export async function createFeature(data: Omit<NewFeature, 'id'>): Promise<NewFeature> {
  return laravelPost<NewFeature>('/admin/features', data);
}
```

---

## Performance Optimization

### React Query

Configured with optimal caching strategy:
- 5-minute stale time
- 10-minute garbage collection
- No refetch on window focus
- No refetch on mount (if data exists)
- Retry once on failure

### Code Splitting

Vite automatically handles code splitting for:
- Route-based splitting
- Dynamic imports
- Vendor chunk separation

### Best Practices

1. Use `React.lazy()` for large components
2. Memoize expensive calculations with `useMemo()`
3. Memoize callbacks with `useCallback()`
4. Avoid unnecessary re-renders with `React.memo()`
5. Use pagination for large lists

---

## Testing

### Component Testing

```typescript
// MyComponent.test.tsx
import { render, screen } from '@testing-library/react';
import MyComponent from './MyComponent';

test('renders component', () => {
  render(<MyComponent />);
  expect(screen.getByText('Hello')).toBeInTheDocument();
});
```

### Service Testing

```typescript
// myService.test.ts
import { getUsers } from './adminUsersGateway';

test('fetches users', async () => {
  const users = await getUsers();
  expect(users).toBeInstanceOf(Array);
});
```

---

## Troubleshooting

### Common Issues

**TypeScript Errors:**
- Run `npm run typecheck` to see all errors
- Check import paths (use `@/` alias)
- Verify type definitions in `vite-env.d.ts`

**API Errors:**
- Check Network tab in DevTools
- Verify API base URL in `.env`
- Check token expiration
- Verify CORS configuration

**Styling Issues:**
- Check Tailwind configuration
- Verify classes are not purged
- Check for conflicting styles

---

## Resources

- [React Documentation](https://react.dev/)
- [TypeScript Documentation](https://www.typescriptlang.org/)
- [Vite Documentation](https://vitejs.dev/)
- [Tailwind CSS Documentation](https://tailwindcss.com/)
- [shadcn/ui Documentation](https://ui.shadcn.com/)
- [React Router Documentation](https://reactrouter.com/)
