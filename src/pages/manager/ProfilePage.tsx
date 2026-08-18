import { useEffect, useState } from 'react';
import { UserCircle, Save, Lock, User } from 'lucide-react';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { managerApi } from '@/services/managerApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';

interface ProfileData {
  id: number; name: string; email: string; phone: string | null; role: string;
  area?: { id: number; name_ar: string; name_en: string } | null;
  department?: { id: number; name_ar: string; name_en: string } | null;
}

export default function ManagerProfilePage() {
  const { reloadSession } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [infoFieldErrors, setInfoFieldErrors] = useState<Record<string, string>>({});
  const clearInfoFieldError = (f: string) => setInfoFieldErrors(p => { const n = {...p}; delete n[f]; return n; });

  const [pwFieldErrors, setPwFieldErrors] = useState<Record<string, string>>({});
  const clearPwFieldError = (f: string) => setPwFieldErrors(p => { const n = {...p}; delete n[f]; return n; });

  useEffect(() => {
    managerApi.profile.get()
      .then((res) => {
        const raw = res.data as { data?: ProfileData } | ProfileData;
        const p = ('data' in raw && raw.data) ? raw.data : raw as ProfileData;
        setProfile(p);
        setName(p.name ?? '');
        setPhone(p.phone ?? '');
      })
      .catch(() => toast.error('فشل تحميل الملف الشخصي'))
      .finally(() => setLoading(false));
  }, []);

  const handleInfoSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoFieldErrors({});
    setSaving(true);
    try {
      await managerApi.profile.update({ name, phone: phone || null });
      await reloadSession();
      toast.success('تم تحديث البيانات');
    } catch (err) {
      handleFormError(err, setInfoFieldErrors, 'فشل حفظ البيانات');
    } finally { setSaving(false); }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) { toast.error('كلمتا المرور غير متطابقتين'); return; }
    setPwFieldErrors({});
    setSaving(true);
    try {
      await managerApi.profile.update({ current_password: currentPassword, password: newPassword, password_confirmation: confirmPassword });
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      toast.success('تم تحديث كلمة المرور');
    } catch (err: unknown) {
      handleFormError(err, setPwFieldErrors, 'فشل تحديث كلمة المرور');
    } finally { setSaving(false); }
  };

  return (
    <ManagerLayout title="الملف الشخصي">
      <div className="mmmax-w-2xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
            <UserCircle className="h-10 w-10 text-primary" />
          </div>
          <div>
            <p className="text-lg font-semibold">{profile?.name ?? '—'}</p>
            <p className="text-sm text-muted-foreground">{profile?.email ?? '—'}</p>
            {profile?.area && <p className="text-xs text-muted-foreground pt-2">{profile.area.name_ar} {profile.department ? `— ${profile.department.name_ar}` : ''}</p>}
          </div>
        </div>

        {loading ? (
          <p className="py-16 text-center text-muted-foreground">جارٍ التحميل…</p>
        ) : (
          <Tabs defaultValue="info">
            <TabsList className="w-full grid grid-cols-2">
              <TabsTrigger value="info" className="gap-2"><User className="h-4 w-4" />البيانات الشخصية</TabsTrigger>
              <TabsTrigger value="password" className="gap-2"><Lock className="h-4 w-4" />كلمة المرور</TabsTrigger>
            </TabsList>

            <TabsContent value="info" className="mt-4">
              <Card><CardContent className="pt-6">
                <form onSubmit={handleInfoSave} className="space-y-5">
                  <div className="space-y-2">
                    <Label>الاسم الكامل</Label>
                    <Input
                      value={name}
                      onChange={(e) => { setName(e.target.value); clearInfoFieldError('name'); }}
                      className={cn(infoFieldErrors.name && 'border-destructive')}
                      required
                    />
                    <FieldError msg={infoFieldErrors.name} />
                  </div>
                  <div className="space-y-2">
                    <Label>البريد الإلكتروني</Label>
                    <Input value={profile?.email ?? ''} disabled className="bg-muted/50 cursor-not-allowed" />
                  </div>
                  <div className="space-y-2">
                    <Label>رقم الجوال</Label>
                    <Input
                      value={phone}
                      onChange={(e) => { setPhone(e.target.value); clearInfoFieldError('phone'); }}
                      className={cn(infoFieldErrors.phone && 'border-destructive')}
                    />
                    <FieldError msg={infoFieldErrors.phone} />
                  </div>
                  {profile?.area && (
                    <div className="space-y-2">
                      <Label>المنطقة (للعرض فقط)</Label>
                      <Input value={`${profile.area.name_ar} / ${profile.area.name_en}`} disabled className="bg-muted/50 cursor-not-allowed" />
                    </div>
                  )}
                  <Button type="submit" disabled={saving} className="gap-2">
                    <Save className="h-4 w-4" />{saving ? 'جارٍ الحفظ…' : 'حفظ التغييرات'}
                  </Button>
                </form>
              </CardContent></Card>
            </TabsContent>

            <TabsContent value="password" className="mt-4">
              <Card><CardContent className="pt-6">
                <form onSubmit={handlePasswordSave} className="space-y-5">
                  <div className="space-y-2">
                    <Label>كلمة المرور الحالية</Label>
                    <Input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => { setCurrentPassword(e.target.value); clearPwFieldError('current_password'); }}
                      className={cn(pwFieldErrors.current_password && 'border-destructive')}
                      required
                    />
                    <FieldError msg={pwFieldErrors.current_password} />
                  </div>
                  <div className="space-y-2">
                    <Label>كلمة المرور الجديدة</Label>
                    <Input
                      type="password"
                      value={newPassword}
                      onChange={(e) => { setNewPassword(e.target.value); clearPwFieldError('password'); }}
                      className={cn(pwFieldErrors.password && 'border-destructive')}
                      minLength={8}
                      required
                    />
                    <FieldError msg={pwFieldErrors.password} />
                  </div>
                  <div className="space-y-2">
                    <Label>تأكيد كلمة المرور</Label>
                    <Input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => { setConfirmPassword(e.target.value); clearPwFieldError('password_confirmation'); }}
                      className={cn(pwFieldErrors.password_confirmation && 'border-destructive')}
                      required
                    />
                    <FieldError msg={pwFieldErrors.password_confirmation} />
                  </div>
                  <Button type="submit" disabled={saving} className="gap-2">
                    <Lock className="h-4 w-4" />{saving ? 'جارٍ التحديث…' : 'تحديث كلمة المرور'}
                  </Button>
                </form>
              </CardContent></Card>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </ManagerLayout>
  );
}
