import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { EgyptianPhoneInput } from '@/components/forms/EgyptianPhoneInput';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { createUser } from '@/services/adminGateway';
import { apiErrorMessage } from '@/integrations/laravel/client';
import { extractValidationErrors } from '@/utils/validation';
import { cn } from '@/lib/utils';
import { EMPLOYEE_DEPARTMENTS } from '@/types/employee';
import { useActiveEmployeeTypesOptions } from '@/hooks/useEmployeeTypes';
import type { PayScheme } from '@/types/employeeType';

/** Today as YYYY-MM-DD, the default hire date. */
const today = new Date().toISOString().slice(0, 10);

const PAY_SCHEME_LABELS: Record<PayScheme, string> = {
  full_time: 'Full time (monthly salary)',
  part_time: 'Part time (hourly)',
  freelance: 'Freelance (hourly, no OT)',
};

type FieldKey =
  | 'email'
  | 'password'
  | 'full_name'
  | 'phone'
  | 'role'
  | 'full_name_ar'
  | 'department'
  | 'employee_type_id'
  | 'hire_date'
  | 'basic_salary'
  | 'hourly_rate';

const SERVER_FIELD_MAP: Record<string, FieldKey> = {
  email: 'email',
  password: 'password',
  name: 'full_name',
  phone: 'phone',
  role: 'role',
  'employee.full_name_en': 'full_name',
  'employee.full_name_ar': 'full_name_ar',
  'employee.department': 'department',
  'employee.employee_type_id': 'employee_type_id',
  'employee.hire_date': 'hire_date',
  'employee.basic_salary': 'basic_salary',
  'employee.hourly_rate_piasters': 'hourly_rate',
};

function mapServerField(serverField: string): string {
  if (SERVER_FIELD_MAP[serverField]) return SERVER_FIELD_MAP[serverField];
  if (serverField.startsWith('employee.')) return serverField.slice('employee.'.length);
  return serverField;
}

function FieldMessage({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm font-medium text-destructive">
      {message}
    </p>
  );
}

export default function AdminNewUser() {
  const navigate = useNavigate();
  const { data: employeeTypesData } = useActiveEmployeeTypesOptions();
  const employeeTypes = employeeTypesData?.data ?? [];
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    full_name: '',
    phone: '',
    university: '',
    role: 'user',
  });

  const [emp, setEmp] = useState({
    full_name_ar: '',
    department: EMPLOYEE_DEPARTMENTS[0] as string,
    employee_type_id: '',
    hire_date: today,
    basic_salary: '',
    hourly_rate: '',
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});

  const selectedType = useMemo(
    () => employeeTypes.find(t => t.id === emp.employee_type_id),
    [employeeTypes, emp.employee_type_id],
  );
  const payScheme = selectedType?.pay_scheme ?? 'full_time';

  useEffect(() => {
    if (emp.employee_type_id || employeeTypes.length === 0) return;
    const defaultType = employeeTypes.find(t => t.code === 'full_time') ?? employeeTypes[0];
    if (defaultType) {
      setEmp(prev => ({ ...prev, employee_type_id: defaultType.id }));
    }
  }, [employeeTypes, emp.employee_type_id]);

  function clearFieldError(key: FieldKey) {
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }

  // Every user is also an employee — EXCEPT accountants, who are finance
  // logins with no employee record. So the employee section is required for
  // every role but accountant (where it's hidden entirely).
  const willCreateEmployee = formData.role !== 'accountant';

  const generatePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let password = '';
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData({ ...formData, password });
    clearFieldError('password');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Partial<Record<FieldKey, string>> = {};

    if (!formData.email) {
      nextErrors.email = 'Email is required.';
    }
    if (!formData.password) {
      nextErrors.password = 'Password is required.';
    } else if (formData.password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    if (willCreateEmployee) {
      if (!formData.full_name.trim()) {
        nextErrors.full_name = 'Full name is required.';
      }
      if (!emp.full_name_ar.trim()) {
        nextErrors.full_name_ar = 'Arabic name is required.';
      }
      if (!emp.department) {
        nextErrors.department = 'Department is required.';
      }
      if (!emp.hire_date) {
        nextErrors.hire_date = 'Hire date is required.';
      }
      if (!emp.employee_type_id) {
        nextErrors.employee_type_id = 'Employment type is required.';
      }
      if (payScheme === 'full_time') {
        if (!emp.basic_salary) {
          nextErrors.basic_salary = 'Salary is required.';
        }
      } else if (!emp.hourly_rate) {
        nextErrors.hourly_rate = 'Hourly rate is required.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      toast.error('Please fix the highlighted fields.');
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      await createUser({
        email: formData.email,
        password: formData.password,
        name: formData.full_name,
        phone: formData.phone,
        university: formData.university,
        role: formData.role as 'user' | 'manager' | 'admin' | 'accountant',
        ...(willCreateEmployee
          ? {
              employee: {
                full_name_en: formData.full_name.trim(),
                full_name_ar: emp.full_name_ar.trim(),
                department: emp.department,
                employee_type_id: emp.employee_type_id,
                hire_date: emp.hire_date,
                ...(payScheme === 'full_time'
                  ? { basic_salary: Math.round(parseFloat(emp.basic_salary) * 100) }
                  : { hourly_rate_piasters: Math.round(parseFloat(emp.hourly_rate) * 100) }),
              },
            }
          : {}),
      });

      toast.success(
        willCreateEmployee ? 'User and employee record created.' : 'User created successfully',
      );
      navigate('/admin/users');
    } catch (error) {
      const server = extractValidationErrors(error);
      if (Object.keys(server).length > 0) {
        const mapped: Partial<Record<FieldKey, string>> = {};
        for (const [field, message] of Object.entries(server)) {
          mapped[mapServerField(field) as FieldKey] = message;
        }
        setFieldErrors(mapped);
        toast.error('Please fix the highlighted fields.');
        const firstKey = Object.keys(mapped)[0];
        if (firstKey) {
          document.getElementById(`new-user-${firstKey}`)?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
        }
      } else {
        toast.error(apiErrorMessage(error, 'Failed to create user'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminLayout title="New User">
      <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl">
        <div className="flex items-center gap-4">
          <Button type="button" variant="ghost" size="icon" onClick={() => navigate('/admin/users')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h2 className="text-xl font-semibold">Create New User</h2>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Account Credentials</CardTitle>
            <CardDescription>Login credentials for the new user</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-user-email">Email *</Label>
              <Input
                id="new-user-email"
                type="email"
                value={formData.email}
                onChange={(e) => {
                  clearFieldError('email');
                  setFormData({ ...formData, email: e.target.value });
                }}
                placeholder="user@example.com"
                aria-invalid={!!fieldErrors.email}
                aria-describedby={fieldErrors.email ? 'new-user-email-error' : undefined}
                className={cn(fieldErrors.email && 'border-destructive focus-visible:ring-destructive')}
              />
              <FieldMessage id="new-user-email-error" message={fieldErrors.email} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-user-password">Password *</Label>
              <div className="flex gap-2">
                <Input
                  id="new-user-password"
                  type="text"
                  value={formData.password}
                  onChange={(e) => {
                    clearFieldError('password');
                    setFormData({ ...formData, password: e.target.value });
                  }}
                  placeholder="Min 6 characters"
                  aria-invalid={!!fieldErrors.password}
                  aria-describedby={fieldErrors.password ? 'new-user-password-error' : undefined}
                  className={cn(fieldErrors.password && 'border-destructive focus-visible:ring-destructive')}
                />
                <Button type="button" variant="outline" onClick={generatePassword}>
                  Generate
                </Button>
              </div>
              <FieldMessage id="new-user-password-error" message={fieldErrors.password} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">User Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-user-full_name">Full Name{willCreateEmployee ? ' *' : ''}</Label>
              <Input
                id="new-user-full_name"
                value={formData.full_name}
                onChange={(e) => {
                  clearFieldError('full_name');
                  setFormData({ ...formData, full_name: e.target.value });
                }}
                placeholder="John Doe"
                aria-invalid={!!fieldErrors.full_name}
                className={cn(fieldErrors.full_name && 'border-destructive focus-visible:ring-destructive')}
              />
              <FieldMessage message={fieldErrors.full_name} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <EgyptianPhoneInput
                  value={formData.phone}
                  onChange={(value) => {
                    clearFieldError('phone');
                    setFormData({ ...formData, phone: value });
                  }}
                  label="Phone"
                  id="new-user-phone"
                  error={fieldErrors.phone}
                />
              </div>
              <div className="space-y-2">
                <Label>University</Label>
                <Input
                  value={formData.university}
                  onChange={(e) => setFormData({ ...formData, university: e.target.value })}
                  placeholder="Cairo University"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">System Role</CardTitle>
            <CardDescription>Assign a role to grant specific permissions</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select
                value={formData.role}
                onValueChange={(v) => {
                  clearFieldError('role');
                  setFormData({ ...formData, role: v });
                }}
              >
                <SelectTrigger
                  id="new-user-role"
                  className={cn(fieldErrors.role && 'border-destructive focus:ring-destructive')}
                  aria-invalid={!!fieldErrors.role}
                >
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User (Engineer)</SelectItem>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="accountant">Accountant</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
              <FieldMessage message={fieldErrors.role} />
              <p className="text-xs text-muted-foreground mt-2">
                <strong>User:</strong> Engineer — logs own time, requests own leave, sees own profile and assigned projects<br/>
                <strong>Manager:</strong> Project lead — manages projects assigned to them and the team logging time on those projects<br/>
                <strong>Accountant:</strong> Finance — sees money + hours on assigned projects, records payments, manages files<br/>
                <strong>Admin:</strong> Full access to every module and every record
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Employee record — required for every role except accountant
            (accountants are finance logins with no employee record). */}
        {willCreateEmployee ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Employee record</CardTitle>
              <CardDescription>
                This person is added to the employee directory. HR can fill in position, manager,
                and ID details later on the employee page.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="new-user-full_name_ar">Full name (Arabic) *</Label>
                <Input
                  id="new-user-full_name_ar"
                  dir="rtl"
                  value={emp.full_name_ar}
                  onChange={(e) => {
                    clearFieldError('full_name_ar');
                    setEmp({ ...emp, full_name_ar: e.target.value });
                  }}
                  placeholder="الاسم بالعربية"
                  aria-invalid={!!fieldErrors.full_name_ar}
                  className={cn(fieldErrors.full_name_ar && 'border-destructive focus-visible:ring-destructive')}
                />
                <FieldMessage message={fieldErrors.full_name_ar} />
              </div>
              <div className="space-y-2">
                <Label>Department *</Label>
                <Select
                  value={emp.department}
                  onValueChange={(v) => {
                    clearFieldError('department');
                    setEmp({ ...emp, department: v });
                  }}
                >
                  <SelectTrigger
                    id="new-user-department"
                    className={cn(fieldErrors.department && 'border-destructive focus:ring-destructive')}
                    aria-invalid={!!fieldErrors.department}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EMPLOYEE_DEPARTMENTS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldMessage message={fieldErrors.department} />
              </div>
              <div className="space-y-2">
                <Label>Employment type *</Label>
                <Select
                  value={emp.employee_type_id}
                  onValueChange={(v) => {
                    clearFieldError('employee_type_id');
                    setEmp({ ...emp, employee_type_id: v });
                  }}
                >
                  <SelectTrigger
                    id="new-user-employee_type_id"
                    className={cn(fieldErrors.employee_type_id && 'border-destructive focus:ring-destructive')}
                    aria-invalid={!!fieldErrors.employee_type_id}
                  >
                    <SelectValue placeholder="Select employment type" />
                  </SelectTrigger>
                  <SelectContent>
                    {employeeTypes.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name} ({PAY_SCHEME_LABELS[t.pay_scheme]})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldMessage message={fieldErrors.employee_type_id} />
              </div>
              <div className="space-y-2">
                <Label>Hire date *</Label>
                <DatePickerInput
                  value={emp.hire_date ? parseISO(emp.hire_date) : null}
                  onChange={(date) => {
                    clearFieldError('hire_date');
                    setEmp({ ...emp, hire_date: date ? format(date, 'yyyy-MM-dd') : '' });
                  }}
                  maxDate={new Date()}
                  placeholder="Pick the hire date"
                  className={cn(fieldErrors.hire_date && 'border-destructive')}
                />
                <FieldMessage id="new-user-hire_date" message={fieldErrors.hire_date} />
              </div>
              {payScheme === 'full_time' ? (
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="new-user-basic_salary">Basic salary (EGP / month) *</Label>
                  <Input
                    id="new-user-basic_salary"
                    type="number"
                    min={0}
                    step="0.01"
                    value={emp.basic_salary}
                    onChange={(e) => {
                      clearFieldError('basic_salary');
                      setEmp({ ...emp, basic_salary: e.target.value });
                    }}
                    placeholder="e.g. 18000"
                    aria-invalid={!!fieldErrors.basic_salary}
                    className={cn(fieldErrors.basic_salary && 'border-destructive focus-visible:ring-destructive')}
                  />
                  <FieldMessage message={fieldErrors.basic_salary} />
                </div>
              ) : (
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="new-user-hourly_rate">Hourly rate (EGP) *</Label>
                  <Input
                    id="new-user-hourly_rate"
                    type="number"
                    min={0}
                    step="0.01"
                    value={emp.hourly_rate}
                    onChange={(e) => {
                      clearFieldError('hourly_rate');
                      setEmp({ ...emp, hourly_rate: e.target.value });
                    }}
                    placeholder="e.g. 150"
                    aria-invalid={!!fieldErrors.hourly_rate}
                    className={cn(fieldErrors.hourly_rate && 'border-destructive focus-visible:ring-destructive')}
                  />
                  <FieldMessage message={fieldErrors.hourly_rate} />
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <p className="text-sm text-muted-foreground">
            Accountants are finance logins and aren't added to the employee directory.
          </p>
        )}

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate('/admin/users')}>Cancel</Button>
          <Button type="submit" disabled={loading}>
            <Save className="h-4 w-4 mr-2" />
            {loading ? 'Creating...' : willCreateEmployee ? 'Create User + Employee' : 'Create User'}
          </Button>
        </div>
      </form>
    </AdminLayout>
  );
}
