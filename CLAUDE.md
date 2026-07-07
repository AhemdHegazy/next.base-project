# CLAUDE.md — Project Conventions

## Tech Stack

- **Frontend**: React + TypeScript + Vite, Tailwind CSS, shadcn/ui
- **Backend**: Laravel API (PHP), JWT auth
- **State**: React useState / useCallback (no global store)
- **Data fetching**: direct `laravelGet/Post/Put/Patch` from `@/integrations/laravel/client`
- **Toast**: Sonner (`import { toast } from 'sonner'`)
- **Validation**: Zod (client-side), Laravel 422 (server-side)

---

## Form Error Handling Standard

Every form that makes a POST / PUT / PATCH request **must** follow this pattern exactly.

### 1. Imports

```typescript
import { toast } from 'sonner';                              // always sonner, never useToast
import { handleFormError } from '@/lib/handle-form-error';  // handles 422 + general errors
import { FieldError } from '@/components/ui/field-error';   // inline error display
import { cn } from '@/lib/utils';                           // for conditional classNames
```

### 2. State

```typescript
const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
const clearFieldError = (f: string) =>
  setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });
```

For pages with two separate forms (e.g. profile info + password change), use two separate states:

```typescript
const [infoFieldErrors, setInfoFieldErrors] = useState<Record<string, string>>({});
const [pwFieldErrors, setPwFieldErrors] = useState<Record<string, string>>({});
```

### 3. Reset on dialog/form open

Always clear errors when opening a create or edit dialog:

```typescript
const openCreate = () => { setForm(emptyForm); setFieldErrors({}); setCreating(true); };
const openEdit = (item: Item) => { setForm(...); setFieldErrors({}); setEditing(item); };
```

### 4. Catch block — single call

```typescript
try {
  await apiCall(payload);
  toast.success('تمت العملية بنجاح');
  // close dialog, reload list
} catch (err) {
  console.error(err);
  handleFormError(err, setFieldErrors, 'فشل حفظ البيانات');
}
```

`handleFormError` does both things automatically:
- **422 validation**: calls `setFieldErrors(fieldMap)` + fires `toast.error('يوجد أخطاء في البيانات')`
- **Other errors**: fires `toast.error(message)` only

### 5. Input with error state — Type B (shadcn `<Input>`)

```tsx
<Input
  className={cn(fieldErrors.name_ar && 'border-destructive')}
  value={form.name_ar}
  onChange={(e) => { clearFieldError('name_ar'); setForm({ ...form, name_ar: e.target.value }); }}
/>
<FieldError msg={fieldErrors.name_ar} />
```

### 6. Select / custom controls

For shadcn `<Select>` or other non-input controls (no border class applies):

```tsx
<Select onValueChange={(v) => { clearFieldError('area_id'); ... }}>
  ...
</Select>
<FieldError msg={fieldErrors.area_id} />
```

### 7. Auth/custom `<input>` — Type C (bare HTML inputs with inline styles)

```tsx
<input
  style={fieldErrors.email ? { borderColor: '#ef4444' } : {}}
  onChange={(e) => { clearFieldError('email'); setEmail(e.target.value); }}
/>
{fieldErrors.email && <p className="text-xs text-red-500 mt-1">{fieldErrors.email}</p>}
```

### 8. Success toasts

```typescript
toast.success('تمت إضافة المنطقة');
toast.success('تم تحديث البيانات');
toast.success('تم الحذف');
```

### 9. Non-form error toasts (load failures, action errors)

```typescript
toast.error('فشل تحميل البيانات');
toast.error('فشل تنفيذ العملية');
```

### 10. NEVER use `useToast`

```typescript
// ❌ Wrong
import { useToast } from '@/hooks/use-toast';
const { toast } = useToast();
toast({ title: 'خطأ', description: '...', variant: 'destructive' });

// ✅ Correct
import { toast } from 'sonner';
toast.error('...');
```

---

## API Error Architecture

- `src/integrations/laravel/client.ts` — centralized fetch client
  - All 422 responses throw `LaravelApiError` with `details: Record<string, string[]>`
  - Network errors, timeouts, parse errors all throw `LaravelApiError` with specific codes
- `src/lib/field-errors.ts` — `extractFieldErrors(err)` → `Record<string, string>`
- `src/lib/handle-form-error.ts` — wraps extractFieldErrors + toast into one call

---

## Routing & Role Guards

- `/admin/*` — `AdminRouteGuard` → role `admin`
- `/manager/*` — `ManagerRouteGuard` → role `manager`
- `/teacher/*` — `TeacherRouteGuard` → role `teacher`
- `/student/*` or `/dashboard` — `StudentRouteGuard` → role `student`

---

## Directory Structure (key locations)

```
src/
  components/
    form/           # FormInput, FormPassword, FormSelect (use showError=true default)
    ui/
      field-error.tsx   # <FieldError msg="..." />
      sonner.tsx        # Toaster component (mounted in layout)
  lib/
    field-errors.ts     # extractFieldErrors utility
    handle-form-error.ts # handleFormError utility
  integrations/
    laravel/client.ts   # laravelGet/Post/Put/Patch + LaravelApiError
  services/
    adminApiService.ts  # adminApi object (areas, departments, schools, users, ...)
```

---

## Behavior Summary

| Error type | Inline field error | Toast |
|---|---|---|
| 422 validation (field-level) | Red border + text under input | `toast.error('يوجد أخطاء في البيانات')` |
| Other API error (500, network) | None | `toast.error(message)` |
| Success | None | `toast.success(message)` |
| Field change after error | Clears that field's error | None |
| Dialog re-open | All errors cleared | None |
