import { useEffect, useState, useCallback } from 'react';
import { UserCircle, Save, Lock, User, Search, Plus, ChevronsUpDown, Check } from 'lucide-react';
import { StudentLayout } from '@/components/student/StudentLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Popover, PopoverContent, PopoverTrigger,
} from '@/components/ui/popover';
import { toast } from 'sonner';
import { studentApi, type StudentProfilePayload, type LocationItem, type SchoolItem } from '@/services/studentApiService';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';

interface ProfileData {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  area_id: number | null;
  district_id: number | null;
  department_id: number | null;
  school_id: number | null;
  school_name?: string | null;
}

/* ─── phone helpers ─────────────────────────────────────────── */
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

/* ─── SchoolCombobox ────────────────────────────────────────── */
function SchoolCombobox({
  departmentId, areaId, value, initialLabel, onChange,
}: {
  departmentId: number | null;
  areaId: number | null;
  value: number | null;
  /** The saved school's name, shown until the student picks another. */
  initialLabel?: string | null;
  onChange: (id: number, name: string) => void;
}) {
  const [open, setOpen]           = useState(false);
  const [search, setSearch]       = useState('');
  const [schools, setSchools]     = useState<SchoolItem[]>([]);
  const [loading, setLoading]     = useState(false);
  const [adding, setAdding]       = useState(false);
  const [selected, setSelected]   = useState<string>(initialLabel ?? '');

  const load = useCallback(async (term: string) => {
    if (!departmentId) return;
    setLoading(true);
    try {
      const r = await studentApi.getSchools(departmentId, term);
      const raw = r.data as { data?: SchoolItem[] } | SchoolItem[];
      setSchools('data' in raw && raw.data ? raw.data : raw as SchoolItem[]);
    } finally {
      setLoading(false);
    }
  }, [departmentId]);

  useEffect(() => {
    if (open && departmentId) load(search);
  }, [open, departmentId, search, load]);

  // Clear the shown label only when the selection is actually cleared (e.g. the
  // student changes area/department) — NOT on initial hydration, so the saved
  // school stays visible.
  useEffect(() => {
    if (!value) setSelected('');
  }, [value]);

  const handleSelect = (school: SchoolItem) => {
    setSelected(school.name_ar);
    onChange(school.id, school.name_ar);
    setOpen(false);
  };

  const handleAdd = async () => {
    if (!search.trim() || !departmentId || !areaId) return;
    setAdding(true);
    try {
      const r = await studentApi.addSchool({ name_ar: search.trim(), area_id: areaId, department_id: departmentId });
      const raw = r.data as { data?: SchoolItem } | SchoolItem;
      const school = ('data' in raw && raw.data) ? raw.data : raw as SchoolItem;
      handleSelect(school);
      toast.success('تمت إضافة المدرسة بنجاح');
    } catch {
      toast.error('فشل إضافة المدرسة');
    } finally {
      setAdding(false);
    }
  };

  const displayLabel = selected || (value ? '...' : '');

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          disabled={!departmentId}
          className="w-full justify-between font-normal"
        >
          <span className={cn('truncate', !displayLabel && 'text-muted-foreground')}>
            {displayLabel || 'ابحث عن مدرستك...'}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50 mr-2" />
        </Button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-[340px] p-0" dir="rtl">
        {/* Search input */}
        <div className="flex items-center gap-2 px-3 py-2 border-b">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="اسم المدرسة..."
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>

        <div className="max-h-56 overflow-y-auto">
          {loading ? (
            <p className="py-4 text-center text-xs text-muted-foreground pt-2">جارٍ البحث...</p>
          ) : schools.length > 0 ? (
            <ul>
              {schools.map((s) => (
                <li
                  key={s.id}
                  onClick={() => handleSelect(s)}
                  className="flex items-center gap-2 px-3 py-2.5 text-sm cursor-pointer hover:bg-muted/60 transition-colors"
                >
                  <Check className={cn('h-3.5 w-3.5 shrink-0', value === s.id ? 'opacity-100' : 'opacity-0')} />
                  {s.name_ar}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-center text-xs text-muted-foreground pt-2">
              {search ? 'لا توجد نتائج' : 'ابدأ بالكتابة للبحث'}
            </p>
          )}
        </div>

        {/* Add school option */}
        {search.trim() && (
          <div className="border-t px-3 py-2">
            <Button
              size="sm"
              variant="ghost"
              className="w-full gap-2 text-primary hover:text-primary"
              onClick={handleAdd}
              disabled={adding}
            >
              <Plus className="h-4 w-4" />
              {adding ? 'جارٍ الإضافة...' : `إضافة "${search.trim()}"`}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/* ─── Main page ─────────────────────────────────────────────── */
export default function StudentProfilePage() {
  const { reloadSession } = useAuth();
  const [profile, setProfile]     = useState<ProfileData | null>(null);
  const [loading, setLoading]     = useState(true);
  const [saving, setSaving]       = useState(false);

  const [name, setName]           = useState('');
  const [phoneLocal, setPhoneLocal] = useState('');

  const [areas, setAreas]             = useState<LocationItem[]>([]);
  const [districts, setDistricts]     = useState<LocationItem[]>([]);
  const [departments, setDepartments] = useState<LocationItem[]>([]);

  const [areaId, setAreaId]           = useState<number | null>(null);
  const [districtId, setDistrictId]   = useState<number | null>(null);
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [schoolId, setSchoolId]       = useState<number | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword]         = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [infoFieldErrors, setInfoFieldErrors] = useState<Record<string, string>>({});
  const clearInfoFieldError = (f: string) => setInfoFieldErrors(p => { const n = {...p}; delete n[f]; return n; });

  const [pwFieldErrors, setPwFieldErrors] = useState<Record<string, string>>({});
  const clearPwFieldError = (f: string) => setPwFieldErrors(p => { const n = {...p}; delete n[f]; return n; });

  /* load profile + areas on mount */
  useEffect(() => {
    Promise.all([
      studentApi.getProfile(),
      studentApi.getAreas(),
    ]).then(([pr, ar]) => {
      const pd = pr.data as { data?: ProfileData } | ProfileData;
      const p  = ('data' in pd && pd.data) ? pd.data : pd as ProfileData;
      setProfile(p);
      setName(p.name ?? '');
      setPhoneLocal(p.phone ? toLocalDigits(p.phone) : '');
      setAreaId(p.area_id);
      setDistrictId(p.district_id);
      setDepartmentId(p.department_id);
      setSchoolId(p.school_id);

      const ad = ar.data as { data?: LocationItem[] } | LocationItem[];
      setAreas('data' in ad && ad.data ? ad.data : ad as LocationItem[]);
    })
    .catch(() => toast.error('تعذّر تحميل الملف الشخصي'))
    .finally(() => setLoading(false));
  }, []);

  /* load districts + departments for the area. Selections are reset in the area
     onChange (user action), NOT here — so initial hydration keeps the saved
     district/department/school instead of wiping them. */
  useEffect(() => {
    if (!areaId) { setDistricts([]); setDepartments([]); return; }
    Promise.all([
      studentApi.getDistricts(areaId),
      studentApi.getDepartments(areaId),
    ]).then(([dr, dpr]) => {
      const dd = dr.data as { data?: LocationItem[] } | LocationItem[];
      setDistricts('data' in dd && dd.data ? dd.data : dd as LocationItem[]);
      const dpd = dpr.data as { data?: LocationItem[] } | LocationItem[];
      setDepartments('data' in dpd && dpd.data ? dpd.data : dpd as LocationItem[]);
    });
  }, [areaId]);

  const handleInfoSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneLocal && phoneLocal.length < 9) {
      toast.error('رقم الجوال يجب أن يكون 9 أرقام');
      return;
    }
    setInfoFieldErrors({});
    setSaving(true);
    try {
      const payload: StudentProfilePayload = {
        name,
        phone:         phoneLocal ? toE164(phoneLocal) : null,
        area_id:       areaId,
        district_id:   districtId,
        department_id: departmentId,
        school_id:     schoolId,
      };
      await studentApi.updateProfile(payload);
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
      await studentApi.updateProfile({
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

  const selectId = (setter: (v: number | null) => void) => (val: string) =>
    setter(val ? Number(val) : null);

  return (
    <StudentLayout title="الملف الشخصي">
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

            {/* ── Personal info ── */}
            <TabsContent value="info" className="mt-4">
              <Card>
                <CardContent className="pt-6">
                  <form onSubmit={handleInfoSave} className="space-y-5">

                    {/* Name */}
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

                    {/* Email (readonly) */}
                    <div className="space-y-2">
                      <Label htmlFor="email">البريد الإلكتروني</Label>
                      <Input id="email" value={profile?.email ?? ''} disabled className="bg-muted/50 cursor-not-allowed" />
                      <p className="text-xs text-muted-foreground pt-2">لا يمكن تغيير البريد الإلكتروني</p>
                    </div>

                    {/* Saudi phone — optional */}
                    <div className="space-y-2">
                      <Label htmlFor="phone">
                        رقم الجوال <span className="text-muted-foreground font-normal">(اختياري)</span>
                      </Label>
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

                    {/* Area */}
                    <div className="space-y-2">
                      <Label>المنطقة</Label>
                      <Select
                        value={areaId?.toString() ?? ''}
                        onValueChange={(v) => {
                          setAreaId(v ? Number(v) : null);
                          setDistrictId(null); setDepartmentId(null); setSchoolId(null);
                          clearInfoFieldError('area_id');
                        }}
                        dir="rtl"
                      >
                        <SelectTrigger><SelectValue placeholder="اختر المنطقة" /></SelectTrigger>
                        <SelectContent>
                          {areas.map((a) => <SelectItem key={a.id} value={a.id.toString()}>{a.name_ar}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FieldError msg={infoFieldErrors.area_id} />
                    </div>

                    {/* District — cascades from area */}
                    <div className="space-y-2">
                      <Label>الحي / المركز</Label>
                      <Select
                        value={districtId?.toString() ?? ''}
                        onValueChange={(v) => { selectId(setDistrictId)(v); clearInfoFieldError('district_id'); }}
                        disabled={!areaId || districts.length === 0}
                        dir="rtl"
                      >
                        <SelectTrigger><SelectValue placeholder={!areaId ? 'اختر المنطقة أولاً' : 'اختر الحي'} /></SelectTrigger>
                        <SelectContent>
                          {districts.map((d) => <SelectItem key={d.id} value={d.id.toString()}>{d.name_ar}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FieldError msg={infoFieldErrors.district_id} />
                    </div>

                    {/* Department — cascades from area */}
                    <div className="space-y-2">
                      <Label>إدارة التعليم</Label>
                      <Select
                        value={departmentId?.toString() ?? ''}
                        onValueChange={(v) => {
                          setDepartmentId(v ? Number(v) : null);
                          setSchoolId(null);
                          clearInfoFieldError('department_id');
                        }}
                        disabled={!areaId || departments.length === 0}
                        dir="rtl"
                      >
                        <SelectTrigger><SelectValue placeholder={!areaId ? 'اختر المنطقة أولاً' : 'اختر إدارة التعليم'} /></SelectTrigger>
                        <SelectContent>
                          {departments.map((d) => <SelectItem key={d.id} value={d.id.toString()}>{d.name_ar}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FieldError msg={infoFieldErrors.department_id} />
                    </div>

                    {/* School — searchable combobox, cascades from department */}
                    <div className="space-y-2">
                      <Label>المدرسة</Label>
                      <SchoolCombobox
                        departmentId={departmentId}
                        areaId={areaId}
                        value={schoolId}
                        initialLabel={profile?.school_name}
                        onChange={(id) => { setSchoolId(id); clearInfoFieldError('school_id'); }}
                      />
                      {!departmentId && (
                        <p className="text-xs text-muted-foreground pt-2">اختر إدارة التعليم أولاً</p>
                      )}
                      <FieldError msg={infoFieldErrors.school_id} />
                    </div>

                    <Button type="submit" disabled={saving} className="gap-2 w-full sm:w-auto">
                      <Save className="h-4 w-4" />
                      {saving ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </TabsContent>

            {/* ── Password ── */}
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
    </StudentLayout>
  );
}
