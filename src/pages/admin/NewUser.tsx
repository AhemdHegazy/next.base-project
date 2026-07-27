import { useState } from 'react';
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
import { EMPLOYEE_DEPARTMENTS } from '@/types/employee';

const EMPLOYMENT_TYPES = [
  { value: 'full_time', label: 'Full time' },
  { value: 'part_time', label: 'Part time' },
  { value: 'contract', label: 'Contract' },
] as const;

/** Today as YYYY-MM-DD, the default hire date. */
const today = new Date().toISOString().slice(0, 10);

export default function AdminNewUser() {
  const navigate = useNavigate();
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
    employment_type: 'full_time' as (typeof EMPLOYMENT_TYPES)[number]['value'],
    hire_date: today,
    basic_salary: '', // EGP, converted to piasters on submit
  });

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
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.email || !formData.password) {
      toast.error('Email and password are required');
      return;
    }
    if (formData.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    if (willCreateEmployee) {
      if (!formData.full_name.trim()) {
        toast.error('Full name is required.');
        return;
      }
      if (!emp.full_name_ar.trim() || !emp.department || !emp.hire_date || !emp.basic_salary) {
        toast.error('Fill in the employee fields (Arabic name, department, hire date, salary).');
        return;
      }
    }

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
                employment_type: emp.employment_type,
                hire_date: emp.hire_date,
                basic_salary: Math.round(parseFloat(emp.basic_salary) * 100), // EGP → piasters
              },
            }
          : {}),
      });

      toast.success(
        willCreateEmployee ? 'User and employee record created.' : 'User created successfully',
      );
      navigate('/admin/users');
    } catch (error) {
      console.error('Error creating user:', error);
      toast.error(apiErrorMessage(error, 'Failed to create user'));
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
              <Label>Email *</Label>
              <Input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="user@example.com"
              />
            </div>
            <div className="space-y-2">
              <Label>Password *</Label>
              <div className="flex gap-2">
                <Input
                  type="text"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Min 6 characters"
                />
                <Button type="button" variant="outline" onClick={generatePassword}>
                  Generate
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">User Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Full Name{willCreateEmployee ? ' *' : ''}</Label>
              <Input
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                placeholder="John Doe"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <EgyptianPhoneInput
                  value={formData.phone}
                  onChange={(value) => setFormData({ ...formData, phone: value })}
                  label="Phone"
                  id="phone"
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
              <Select value={formData.role} onValueChange={(v) => setFormData({ ...formData, role: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User (Engineer)</SelectItem>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="accountant">Accountant</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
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
                <Label>Full name (Arabic) *</Label>
                <Input
                  dir="rtl"
                  value={emp.full_name_ar}
                  onChange={(e) => setEmp({ ...emp, full_name_ar: e.target.value })}
                  placeholder="الاسم بالعربية"
                />
              </div>
              <div className="space-y-2">
                <Label>Department *</Label>
                <Select value={emp.department} onValueChange={(v) => setEmp({ ...emp, department: v })}>
                  <SelectTrigger>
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
              </div>
              <div className="space-y-2">
                <Label>Employment type *</Label>
                <Select
                  value={emp.employment_type}
                  onValueChange={(v) =>
                    setEmp({ ...emp, employment_type: v as typeof emp.employment_type })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EMPLOYMENT_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Hire date *</Label>
                <DatePickerInput
                  value={emp.hire_date ? parseISO(emp.hire_date) : null}
                  onChange={(date) =>
                    setEmp({ ...emp, hire_date: date ? format(date, 'yyyy-MM-dd') : '' })
                  }
                  maxDate={new Date()}
                  placeholder="Pick the hire date"
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Basic salary (EGP / month) *</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={emp.basic_salary}
                  onChange={(e) => setEmp({ ...emp, basic_salary: e.target.value })}
                  placeholder="e.g. 18000"
                />
              </div>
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
