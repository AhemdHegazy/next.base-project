import { useEffect, useState } from 'react';
import { UserCircle, Save, Lock, User } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { teacherApi } from '@/services/teacherApiService';
import { useAuth } from '@/contexts/AuthContext';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';

interface ProfileData {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  role: string;
  area: { id: number; name_ar: string } | null;
  department: { id: number; name_ar: string } | null;
  school: { id: number; name_ar: string } | null;
}

function toLocalDigits(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.startsWith('966')) return d.slice(3);
  if (d.startsWith('00966')) return d.slice(5);
  if (d.startsWith('0')) return d.slice(1);
  return d;
}
function toE164(local: string) { return local ? `+966${local.replace(/\D/g, '')}` : ''; }
function formatDisplay(local: string) {
  const d = local.replace(/\D/g, '').slice(0, 9);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)} ${d.slice(2)}`;
  return `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
}

export default function TeacherProfilePage() {
  const { reloadSession } = useAuth();
  const [profile, setProfile]         = useState<ProfileData | null>(null);
  const [loading, setLoading]         = useState(true);
  const [saving, setSaving]           = useState(false);
  const [name, setName]               = useState('');
  const [phoneLocal, setPhoneLocal]   = useState('');
  const [address, setAddress]         = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword]         = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [infoFieldErrors, setInfoFieldErrors] = useState<Record<string, string>>({});
  const clearInfoFieldError = (f: string) => setInfoFieldErrors(p => { const n = {...p}; delete n[f]; return n; });

  const [pwFieldErrors, setPwFieldErrors] = useState<Record<string, string>>({});
  const clearPwFieldError = (f: string) => setPwFieldErrors(p => { const n = {...p}; delete n[f]; return n; });

  useEffect(() => {
    teacherApi.profile.get()
      .then((res) => {
        const raw = res.data as { data?: ProfileData } | ProfileData;
        const p   = ('data' in raw && raw.data) ? raw.data : raw as ProfileData;
        setProfile(p);
        setName(p.name ?? '');
        setPhoneLocal(p.phone ? toLocalDigits(p.phone) : '');
        setAddress(p.address ?? '');
      })
      .catch(() => toast.error('تعذّر تحميل الملف الشخصي'))
      .finally(() => setLoading(false));
  }, []);

  const handleInfoSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneLocal && phoneLocal.length < 9) {
      toast.error('رقم الجوال يجب أن يكون 9 أرقام');
      return;
    }
    setInfoFieldErrors({});
    setSaving(true);
    try {
      await teacherApi.profile.update({
        name,
        phone: phoneLocal ? toE164(phoneLocal) : undefined,
        // Sent even when blank so clearing it actually persists — the column is
        // nullable and the API rule accepts null.
        address: address.trim() || null,
      });
      await reloadSession();
      toast.success('تم تحديث بياناتك بنجاح');
    } catch (err) {
      handleFormError(err, setInfoFieldErrors, 'فشل حفظ البيانات');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('كلمتا المرور غير متطابقتين');
      return;
    }
    setPwFieldErrors({});
    setSaving(true);
    try {
      await teacherApi.profile.update({
        current_password:      currentPassword,
        password:              newPassword,
        password_confirmation: confirmPassword,
      });
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      toast.success('تم تغيير كلمة المرور بنجاح');
    } catch (err: unknown) {
      handleFormError(err, setPwFieldErrors, 'فشل تحديث كلمة المرور');
    } finally {
      setSaving(false);
    }
  };

  return (
    <TeacherLayout title="الملف الشخصي">
      <div dir="rtl" className="mmmax-w-2xl mx-auto space-y-6">

        {/* Avatar */}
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
          <p className="py-16 text-center text-muted-foreground">جارٍ التحميل...</p>
        ) : (
          <Tabs defaultValue="info" dir="rtl">
            <TabsList className="w-full grid grid-cols-2">
              <TabsTrigger value="info" className="gap-2">
                <User className="h-4 w-4" />
                البيانات الشخصية
              </TabsTrigger>
              <TabsTrigger value="password" className="gap-2">
                <Lock className="h-4 w-4" />
                كلمة المرور
              </TabsTrigger>
            </TabsList>

            {/* Personal info */}
            <TabsContent value="info" className="mt-4">
              <Card>
                <CardContent className="pt-6">
                  <form onSubmit={handleInfoSave} className="space-y-5">

                    <div className="space-y-2">
                      <Label htmlFor="name">الاسم الكامل</Label>
                      <Input
                        id="name"
                        value={name}
                        onChange={(e) => { setName(e.target.value); clearInfoFieldError('name'); }}
                        className={cn(infoFieldErrors.name && 'border-destructive')}
                        required
                      />
                      <FieldError msg={infoFieldErrors.name} />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="email">البريد الإلكتروني</Label>
                      <Input id="email" value={profile?.email ?? ''} disabled className="bg-muted/50 cursor-not-allowed" />
                      <p className="text-xs text-muted-foreground pt-2">لا يمكن تغيير البريد الإلكتروني</p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone">رقم الجوال</Label>
                      <div className="flex">
                        <span className="inline-flex items-center gap-1.5 px-3 rounded-r-md border border-l-0 border-input bg-muted text-sm text-muted-foreground select-none shrink-0">
                          🇸🇦 +966
                        </span>
                        <Input
                          id="phone"
                          dir="ltr"
                          inputMode="numeric"
                          value={formatDisplay(phoneLocal)}
                          onChange={(e) => { setPhoneLocal(e.target.value.replace(/\D/g, '').slice(0, 9)); clearInfoFieldError('phone'); }}
                          placeholder="5X XXX XXXX"
                          className={cn('rounded-r-none text-left', infoFieldErrors.phone && 'border-destructive')}
                          maxLength={11}
                        />
                      </div>
                      {phoneLocal.length > 0 && phoneLocal.length < 9 && (
                        <p className="text-xs text-destructive">أدخل 9 أرقام بعد رمز الدولة</p>
                      )}
                      <FieldError msg={infoFieldErrors.phone} />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="address">العنوان</Label>
                      <Input
                        id="address"
                        value={address}
                        onChange={(e) => { setAddress(e.target.value); clearInfoFieldError('address'); }}
                        placeholder="عنوان السكن"
                        maxLength={500}
                        className={cn(infoFieldErrors.address && 'border-destructive')}
                      />
                      <FieldError msg={infoFieldErrors.address} />
                    </div>

                    {/* Read-only location info */}
                    {profile?.area && (
                      <div className="space-y-2">
                        <Label>المنطقة</Label>
                        <Input value={profile.area.name_ar} disabled className="bg-muted/50 cursor-not-allowed" />
                      </div>
                    )}
                    {profile?.department && (
                      <div className="space-y-2">
                        <Label>إدارة التعليم</Label>
                        <Input value={profile.department.name_ar} disabled className="bg-muted/50 cursor-not-allowed" />
                      </div>
                    )}
                    {profile?.school && (
                      <div className="space-y-2">
                        <Label>المدرسة</Label>
                        <Input value={profile.school.name_ar} disabled className="bg-muted/50 cursor-not-allowed" />
                      </div>
                    )}

                    <Button type="submit" disabled={saving} className="gap-2 w-full sm:w-auto">
                      <Save className="h-4 w-4" />
                      {saving ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Password */}
            <TabsContent value="password" className="mt-4">
              <Card>
                <CardContent className="pt-6">
                  <form onSubmit={handlePasswordSave} className="space-y-5">
                    <div className="space-y-2">
                      <Label htmlFor="current_password">كلمة المرور الحالية</Label>
                      <Input
                        id="current_password"
                        type="password"
                        value={currentPassword}
                        onChange={(e) => { setCurrentPassword(e.target.value); clearPwFieldError('current_password'); }}
                        placeholder="••••••••"
                        className={cn(pwFieldErrors.current_password && 'border-destructive')}
                        required
                      />
                      <FieldError msg={pwFieldErrors.current_password} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new_password">كلمة المرور الجديدة</Label>
                      <Input
                        id="new_password"
                        type="password"
                        value={newPassword}
                        onChange={(e) => { setNewPassword(e.target.value); clearPwFieldError('password'); }}
                        placeholder="••••••••"
                        className={cn(pwFieldErrors.password && 'border-destructive')}
                        minLength={8}
                        required
                      />
                      <FieldError msg={pwFieldErrors.password} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="confirm_password">تأكيد كلمة المرور</Label>
                      <Input
                        id="confirm_password"
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => { setConfirmPassword(e.target.value); clearPwFieldError('password_confirmation'); }}
                        placeholder="••••••••"
                        className={cn(pwFieldErrors.password_confirmation && 'border-destructive')}
                        required
                      />
                      <FieldError msg={pwFieldErrors.password_confirmation} />
                    </div>
                    <Button type="submit" disabled={saving} className="gap-2 w-full sm:w-auto">
                      <Lock className="h-4 w-4" />
                      {saving ? 'جارٍ التحديث...' : 'تحديث كلمة المرور'}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </TeacherLayout>
  );
}
