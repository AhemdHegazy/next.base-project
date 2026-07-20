import { useEffect, useState } from 'react';
import { UserCircle, Save, Lock, User } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { useAuth } from '@/contexts/AuthContext';

interface ProfileData { id: number; name: string; email: string; phone: string | null; role: string }

export default function AdminProfilePage() {
  const { reloadSession } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [infoFieldErrors, setInfoFieldErrors] = useState<Record<string, string>>({});
  const [pwFieldErrors, setPwFieldErrors] = useState<Record<string, string>>({});
  const clearInfoFieldError = (f: string) => setInfoFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });
  const clearPwFieldError = (f: string) => setPwFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    adminApi.profile.get()
      .then((res) => {
        const raw = res.data as { data?: ProfileData } | ProfileData;
        const p = ('data' in raw && raw.data) ? raw.data : raw as ProfileData;
        setProfile(p);
        setName(p.name ?? '');
        setEmail(p.email ?? '');
        setPhone(p.phone ?? '');
      })
      .catch(() => toast.error('Failed to load profile'))
      .finally(() => setLoading(false));
  }, []);

  const handleInfoSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.profile.update({ name, email, phone: phone || null });
      await reloadSession();
      toast.success('Profile updated');
    } catch (err) {
      handleFormError(err, setInfoFieldErrors, 'Failed to save profile');
    } finally { setSaving(false); }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match'); return;
    }
    setSaving(true);
    try {
      await adminApi.profile.update({ current_password: currentPassword, password: newPassword, password_confirmation: confirmPassword });
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      toast.success('Password updated successfully');
    } catch (err: unknown) {
      handleFormError(err, setPwFieldErrors, 'Failed to update password');
    } finally { setSaving(false); }
  };

  return (
    <AdminLayout title="الملف الشخصي">
      <div className="mmmax-w-2xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
            <UserCircle className="h-10 w-10 text-primary" />
          </div>
          <div>
            <p className="text-lg font-semibold">{profile?.name ?? '—'}</p>
            <p className="text-sm text-muted-foreground">{profile?.email ?? '—'}</p>
          </div>
        </div>

        {loading ? (
          <p className="py-16 text-center text-muted-foreground">Loading...</p>
        ) : (
          <Tabs defaultValue="info">
            <TabsList className="w-full grid grid-cols-2">
              <TabsTrigger value="info" className="gap-2"><User className="h-4 w-4" />Personal Info</TabsTrigger>
              <TabsTrigger value="password" className="gap-2"><Lock className="h-4 w-4" />Password</TabsTrigger>
            </TabsList>

            <TabsContent value="info" className="mt-4">
              <Card><CardContent className="pt-6">
                <form onSubmit={handleInfoSave} className="space-y-5">
                  <div className="space-y-2">
                    <Label>Full Name</Label>
                    <Input value={name} onChange={(e) => { setName(e.target.value); clearInfoFieldError('name'); }} required />
                    <FieldError msg={infoFieldErrors.name} />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input type="email" value={email} onChange={(e) => { setEmail(e.target.value); clearInfoFieldError('email'); }} required />
                    <FieldError msg={infoFieldErrors.email} />
                  </div>
                  <div className="space-y-2">
                    <Label>Phone</Label>
                    <Input value={phone} onChange={(e) => { setPhone(e.target.value); clearInfoFieldError('phone'); }} />
                    <FieldError msg={infoFieldErrors.phone} />
                  </div>
                  <Button type="submit" disabled={saving} className="gap-2">
                    <Save className="h-4 w-4" />
                    {saving ? 'Saving...' : 'Save Changes'}
                  </Button>
                </form>
              </CardContent></Card>
            </TabsContent>

            <TabsContent value="password" className="mt-4">
              <Card><CardContent className="pt-6">
                <form onSubmit={handlePasswordSave} className="space-y-5">
                  <div className="space-y-2">
                    <Label>Current Password</Label>
                    <Input type="password" value={currentPassword} onChange={(e) => { setCurrentPassword(e.target.value); clearPwFieldError('current_password'); }} required />
                    <FieldError msg={pwFieldErrors.current_password} />
                  </div>
                  <div className="space-y-2">
                    <Label>New Password</Label>
                    <Input type="password" value={newPassword} onChange={(e) => { setNewPassword(e.target.value); clearPwFieldError('password'); }} minLength={8} required />
                    <FieldError msg={pwFieldErrors.password} />
                  </div>
                  <div className="space-y-2">
                    <Label>Confirm Password</Label>
                    <Input type="password" value={confirmPassword} onChange={(e) => { setConfirmPassword(e.target.value); clearPwFieldError('password_confirmation'); }} required />
                    <FieldError msg={pwFieldErrors.password_confirmation} />
                  </div>
                  <Button type="submit" disabled={saving} className="gap-2">
                    <Lock className="h-4 w-4" />
                    {saving ? 'Updating...' : 'Update Password'}
                  </Button>
                </form>
              </CardContent></Card>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </AdminLayout>
  );
}
