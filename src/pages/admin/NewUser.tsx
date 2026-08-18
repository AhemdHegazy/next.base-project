import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { EgyptianPhoneInput } from '@/components/forms/EgyptianPhoneInput';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { createUser } from '@/services/adminGateway';

export default function AdminNewUser() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    full_name: '',
    phone: '',
    university: '',
    role: 'user',
  });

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

    setLoading(true);
    try {
      await createUser({
        email: formData.email,
        password: formData.password,
        full_name: formData.full_name,
        phone: formData.phone,
        university: formData.university,
        role: formData.role,
      });

      toast.success('User created successfully');
      navigate('/admin/users');
    } catch (error: unknown) {
      console.error('Error creating user:', error);
      handleFormError(error, setFieldErrors, 'Failed to create user');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminLayout title="New User">
      <form onSubmit={handleSubmit} className="space-y-6 mmmax-w-2xl">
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
                onChange={(e) => { setFormData({ ...formData, email: e.target.value }); clearFieldError('email'); }}
                placeholder="user@example.com"
              />
              <FieldError msg={fieldErrors.email} />
            </div>
            <div className="space-y-2">
              <Label>Password *</Label>
              <div className="flex gap-2">
                <Input
                  type="text"
                  value={formData.password}
                  onChange={(e) => { setFormData({ ...formData, password: e.target.value }); clearFieldError('password'); }}
                  placeholder="Min 6 characters"
                />
                <Button type="button" variant="outline" onClick={generatePassword}>
                  Generate
                </Button>
              </div>
              <FieldError msg={fieldErrors.password} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">User Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Full Name</Label>
              <Input
                value={formData.full_name}
                onChange={(e) => { setFormData({ ...formData, full_name: e.target.value }); clearFieldError('full_name'); }}
                placeholder="John Doe"
              />
              <FieldError msg={fieldErrors.full_name} />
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
              <Select 
                value={formData.role} 
                onValueChange={(v) => setFormData({ ...formData, role: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User (Regular)</SelectItem>
                  <SelectItem value="assistant">Assistant</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground pt-2mt-2">
                <strong>User:</strong> Regular app user with basic access<br/>
                <strong>Assistant:</strong> Can help manage content but with limited permissions<br/>
                <strong>Admin:</strong> Full access to admin dashboard and all features
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate('/admin/users')}>Cancel</Button>
          <Button type="submit" disabled={loading}>
            <Save className="h-4 w-4 mr-2" />
            {loading ? 'Creating...' : 'Create User'}
          </Button>
        </div>
      </form>
    </AdminLayout>
  );
}
