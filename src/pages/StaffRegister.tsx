import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  User, Mail, Lock, MapPin, Eye, EyeOff, Loader2, ChevronDown,
  CheckCircle2, ArrowRight, Users, Briefcase, Clock, Building2, School,
} from 'lucide-react';
import { toast } from 'sonner';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { handleFormError } from '@/lib/handle-form-error';
import { registerStaff } from '@/services/authService';
import { laravelGet } from '@/integrations/laravel/client';
// getAreas/getDepartments/getSchools hit the shared unauthenticated /public/* endpoints;
// they live on studentApi only because the student profile page was their first consumer.
import { studentApi } from '@/services/studentApiService';

type Role = 'teacher' | 'manager';

interface LookupItem {
  id: number;
  name_ar: string;
  name_en?: string | null;
}

/** The /public/* lookups come back untyped through laravelGet, so narrow defensively. */
const asLookups = (data: unknown): LookupItem[] => (Array.isArray(data) ? data as LookupItem[] : []);

const THEMES: Record<Role, {
  accent: string;
  accentLight: string;
  panel: string;
  label: string;
  headline: string;
  sublabel: string;
  Icon: React.ElementType;
  patternId: string;
  perks: string[];
}> = {
  teacher: {
    accent: '#4f46e5',
    accentLight: '#818cf8',
    panel: 'linear-gradient(145deg, #1e1b4b 0%, #2e27a0 50%, #4f46e5 100%)',
    label: 'الميسر',
    headline: 'إنشاء حساب ميسر',
    sublabel: 'انضم كميسر وتابع رحلة طلابك التعليمية بأدوات تقييم متخصصة',
    Icon: Users,
    patternId: 'reg-dots-teacher',
    perks: ['متابعة رحلة الطلاب التعليمية', 'تقارير أداء تفصيلية', 'أدوات تقييم متخصصة'],
  },
  manager: {
    accent: '#d97706',
    accentLight: '#fbbf24',
    panel: 'linear-gradient(145deg, #451a03 0%, #7c2d12 45%, #d97706 100%)',
    label: 'المنسق',
    headline: 'إنشاء حساب منسق',
    sublabel: 'انضم كمنسق وأشرف على الميسرين والمدارس داخل إدارتك التعليمية',
    Icon: Briefcase,
    patternId: 'reg-dots-manager',
    perks: ['متابعة أداء الميسرين', 'تقارير الإدارة التعليمية', 'إشراف على مدارس الإدارة'],
  },
};

function resolveRole(pathname: string): Role {
  return pathname.split('/')[1] === 'manager' ? 'manager' : 'teacher';
}

/**
 * Sign-up asks only for what an account needs to exist. Phone and address are
 * collected later from the profile page — both are optional to the API.
 */
interface FormState {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  area_id: number | null;
  department_id: number | null;
  school_id: number | null;
}

const emptyForm: FormState = {
  name: '',
  email: '',
  password: '',
  password_confirmation: '',
  area_id: null,
  department_id: null,
  school_id: null,
};

export default function StaffRegister() {
  const navigate = useNavigate();
  const location = useLocation();

  const role = resolveRole(location.pathname);
  const { accent, accentLight, panel, label, headline, sublabel, Icon, patternId, perks } = THEMES[role];
  const loginPath = `/${role}/login`;
  const isTeacher = role === 'teacher';

  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [pendingApproval, setPendingApproval] = useState(true);
  const [autoApprove, setAutoApprove] = useState(false);

  const [areas, setAreas] = useState<LookupItem[]>([]);
  const [departments, setDepartments] = useState<LookupItem[]>([]);
  const [schools, setSchools] = useState<LookupItem[]>([]);
  const [loadingDepartments, setLoadingDepartments] = useState(false);
  const [loadingSchools, setLoadingSchools] = useState(false);

  const clearFieldError = (f: string) =>
    setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  // ── Cascading lookups: area → department → school ─────────────────────────
  useEffect(() => {
    studentApi.getAreas()
      .then(res => setAreas(asLookups(res.data)))
      .catch(() => toast.error('فشل تحميل المناطق'));
  }, []);

  useEffect(() => {
    laravelGet<{ registration?: { teacher_auto_approve?: boolean; manager_auto_approve?: boolean } }>(
      '/public/site-config',
    )
      .then(res => {
        const reg = res.registration;
        setAutoApprove(isTeacher ? !!reg?.teacher_auto_approve : !!reg?.manager_auto_approve);
      })
      .catch(() => { /* keep default: manual approval */ });
  }, [isTeacher]);

  useEffect(() => {
    if (!form.area_id) { setDepartments([]); return; }
    setLoadingDepartments(true);
    studentApi.getDepartments(form.area_id)
      .then(res => setDepartments(asLookups(res.data)))
      .catch(() => toast.error('فشل تحميل الإدارات التعليمية'))
      .finally(() => setLoadingDepartments(false));
  }, [form.area_id]);

  useEffect(() => {
    if (!isTeacher || !form.department_id) { setSchools([]); return; }
    setLoadingSchools(true);
    studentApi.getSchools(form.department_id)
      .then(res => setSchools(asLookups(res.data)))
      .catch(() => toast.error('فشل تحميل المدارس'))
      .finally(() => setLoadingSchools(false));
  }, [isTeacher, form.department_id]);

  // Selecting a new area invalidates the department below it, which invalidates the
  // school below that — the backend rejects mismatched combinations outright.
  const selectArea = (areaId: number | null) => {
    clearFieldError('area_id');
    setForm(f => ({ ...f, area_id: areaId, department_id: null, school_id: null }));
  };

  const selectDepartment = (departmentId: number | null) => {
    clearFieldError('department_id');
    setForm(f => ({ ...f, department_id: departmentId, school_id: null }));
  };

  const validate = useCallback((): boolean => {
    const errs: Record<string, string> = {};

    if (!form.name.trim()) errs.name = 'الاسم مطلوب';
    if (!form.email.trim()) errs.email = 'البريد الإلكتروني مطلوب';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'يرجى إدخال بريد إلكتروني صحيح';

    if (!form.password) errs.password = 'كلمة المرور مطلوبة';
    else if (form.password.length < 8) errs.password = 'يجب أن تكون كلمة المرور 8 أحرف على الأقل';

    if (!form.password_confirmation) errs.password_confirmation = 'يرجى تأكيد كلمة المرور';
    else if (form.password !== form.password_confirmation) errs.password_confirmation = 'كلمتا المرور غير متطابقتين';

    if (!form.area_id) errs.area_id = 'المنطقة مطلوبة';
    if (!form.department_id) errs.department_id = 'الإدارة التعليمية مطلوبة';

    if (isTeacher && !form.school_id) errs.school_id = 'المدرسة مطلوبة';

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }, [form, isTeacher]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      toast.error('يوجد أخطاء في البيانات');
      return;
    }

    setSaving(true);
    try {
      const result = await registerStaff({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        password_confirmation: form.password_confirmation,
        role,
        area_id: form.area_id!,
        department_id: form.department_id!,
        ...(isTeacher ? { school_id: form.school_id! } : {}),
      });
      setPendingApproval(result.pending_approval);
      setDone(true);
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إنشاء الحساب');
    } finally {
      setSaving(false);
    }
  };

  // ── Field primitives (bare inputs, matching the other auth screens) ───────
  const inputClass = (hasIcon: boolean, hasToggle = false) =>
    `w-full h-12 ${hasIcon ? 'pl-11' : 'pl-4'} ${hasToggle ? 'pr-11' : 'pr-4'} rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 text-sm outline-none transition-all`;

  const focusOn = (e: React.FocusEvent<HTMLElement>) => {
    e.currentTarget.style.borderColor = accent;
    e.currentTarget.style.boxShadow = `0 0 0 3px ${accent}20`;
  };
  const focusOff = (e: React.FocusEvent<HTMLElement>) => {
    e.currentTarget.style.borderColor = '';
    e.currentTarget.style.boxShadow = '';
  };

  const Label = ({ children, required = true }: { children: React.ReactNode; required?: boolean }) => (
    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
      {children}
      {!required && <span className="text-gray-400 font-normal text-xs mr-1">(اختياري)</span>}
    </label>
  );

  const Err = ({ name }: { name: string }) =>
    fieldErrors[name] ? <p className="text-xs text-red-500 mt-1.5">{fieldErrors[name]}</p> : null;

  /**
   * A lookup dropdown styled to match the text inputs above it: same pill, same
   * leading icon position, and a custom chevron in place of the browser's arrow
   * (which ignores the surrounding styling and differs per platform).
   *
   * Stays a native <select> rather than a shadcn <Select> — the OS picker handles
   * long lists better on mobile, and this screen is built from bare inputs with
   * inline focus styling, so a shadcn control would read as a different system.
   */
  const LookupSelect = ({
    icon: FieldIcon, name, value, onChange, items, placeholder, disabled = false,
  }: {
    icon: React.ElementType;
    name: string;
    value: number | null;
    onChange: (id: number | null) => void;
    items: LookupItem[];
    placeholder: string;
    disabled?: boolean;
  }) => (
    <div className="relative">
      <FieldIcon
        className={`absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${disabled ? 'text-gray-300 dark:text-gray-600' : 'text-gray-400'}`}
        style={{ width: 18, height: 18 }}
      />
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        onFocus={focusOn}
        onBlur={focusOff}
        disabled={disabled}
        // appearance-none drops the native arrow so the chevron below is the only one.
        className={`${inputClass(true, true)} appearance-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${value ? '' : 'text-gray-400'}`}
        style={fieldErrors[name] ? { borderColor: '#ef4444' } : {}}
      >
        <option value="">{placeholder}</option>
        {items.map((item) => (
          <option key={item.id} value={item.id} className="text-gray-900 dark:text-white">
            {item.name_ar}
          </option>
        ))}
      </select>
      <ChevronDown
        className={`absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${disabled ? 'text-gray-300 dark:text-gray-600' : 'text-gray-400'}`}
        style={{ width: 18, height: 18 }}
      />
    </div>
  );

  // ── Decorative panel ──────────────────────────────────────────────────────
  const DecorativePanel = () => (
    <div
      className="hidden lg:flex lg:w-1/2 relative flex-col items-center justify-center p-12 text-white overflow-hidden"
      style={{ background: panel }}
    >
      <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg" style={{ opacity: 0.07 }}>
        <defs>
          <pattern id={patternId} x="0" y="0" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.5" fill="white" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
      <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full border border-white/10 pointer-events-none" />
      <div className="absolute -bottom-28 -left-12 w-96 h-96 rounded-full bg-white/5 blur-2xl pointer-events-none" />

      <div className="relative z-10 text-center space-y-8 max-w-sm">
        <img src="/branding/logo-w.png" alt="Future Skills" className="h-14 object-contain mx-auto" />
        <div
          className="inline-flex items-center justify-center w-20 h-20 rounded-2xl mx-auto"
          style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}
        >
          <Icon className="h-10 w-10 text-white" />
        </div>
        <div className="space-y-3">
          <p className="text-white/50 text-xs uppercase tracking-widest font-semibold">بوابة {label}</p>
          <h2 className="text-3xl font-bold leading-tight">{headline}</h2>
          <p className="text-white/70 text-base leading-relaxed">{sublabel}</p>
        </div>
        <div className="flex flex-col gap-3 text-sm">
          {perks.map((perk, i) => (
            <div
              key={i}
              className="flex items-center gap-3 rounded-xl px-4 py-3 text-right"
              style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)' }}
            >
              <CheckCircle2 className="h-4 w-4 text-white/60 shrink-0" />
              <span className="text-white/90 flex-1">{perk}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div dir="rtl" className="min-h-screen flex">
      <DecorativePanel />

      {/* ── Form Panel ── */}
      <div className="w-full lg:w-1/2 flex flex-col items-center justify-center min-h-screen bg-gray-50 dark:bg-gray-950 p-6 lg:p-12 relative">
        <div className="absolute top-4 left-4">
          <ThemeToggle />
        </div>

        <div className="lg:hidden text-center mb-8 mt-8">
          <a href="/" className="inline-block">
            <img src="/branding/logo.png" alt="Future Skills" className="h-14 object-contain dark:hidden" />
            <img src="/branding/logo-w.png" alt="Future Skills" className="h-14 object-contain hidden dark:block" />
          </a>
        </div>

        <div className="w-full max-w-md py-8">
          <div className="hidden lg:block text-center mb-8">
            <div className="flex items-center justify-center gap-2 mb-3">
              <div className="h-px w-8 bg-gray-300 dark:bg-gray-700" />
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Influential Skills Journey</span>
              <div className="h-px w-8 bg-gray-300 dark:bg-gray-700" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
              رحلة المعرفة بمهارات المستقبل <span style={{ color: accent }}>{label}</span>
            </h1>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-800">
            <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${accent}, ${accentLight})` }} />

            <div className="p-8">
              {done ? (
                pendingApproval ? (
                /* ── Pending-approval confirmation ── */
                <div className="text-center space-y-5 py-4">
                  <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto" style={{ background: `${accent}15` }}>
                    <Clock className="h-8 w-8" style={{ color: accent }} />
                  </div>
                  <div className="space-y-2">
                    <p className="font-bold text-gray-900 dark:text-white text-lg">تم إنشاء حسابك بنجاح!</p>
                    <p className="text-sm text-gray-500 leading-relaxed">
                      حسابك قيد المراجعة الآن. سيتم تفعيله من قِبل الإدارة، وبعدها يمكنك تسجيل الدخول
                      باستخدام بريدك الإلكتروني وكلمة المرور التي اخترتها.
                    </p>
                  </div>
                  <div
                    className="rounded-xl px-4 py-3 text-xs text-gray-600 dark:text-gray-400 text-right leading-relaxed"
                    style={{ background: `${accent}0d`, border: `1px solid ${accent}25` }}
                  >
                    لن تتمكن من تسجيل الدخول قبل تفعيل الحساب. إذا تأخر التفعيل، يرجى التواصل مع الإدارة التعليمية.
                  </div>
                  <button
                    onClick={() => navigate(loginPath)}
                    className="w-full h-11 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 hover:opacity-90 text-white"
                    style={{ background: `linear-gradient(135deg, ${accent} 0%, ${accentLight} 100%)` }}
                  >
                    <ArrowRight className="h-4 w-4" />
                    الذهاب لتسجيل الدخول
                  </button>
                </div>
                ) : (
                /* ── Auto-approved confirmation ── */
                <div className="text-center space-y-5 py-4">
                  <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto" style={{ background: `${accent}15` }}>
                    <CheckCircle2 className="h-8 w-8" style={{ color: accent }} />
                  </div>
                  <div className="space-y-2">
                    <p className="font-bold text-gray-900 dark:text-white text-lg">تم إنشاء حسابك بنجاح!</p>
                    <p className="text-sm text-gray-500 leading-relaxed">
                      حسابك جاهز الآن. يمكنك تسجيل الدخول مباشرة باستخدام بريدك الإلكتروني
                      وكلمة المرور التي اخترتها.
                    </p>
                  </div>
                  <button
                    onClick={() => navigate(loginPath)}
                    className="w-full h-11 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 hover:opacity-90 text-white"
                    style={{ background: `linear-gradient(135deg, ${accent} 0%, ${accentLight} 100%)` }}
                  >
                    <ArrowRight className="h-4 w-4" />
                    تسجيل الدخول الآن
                  </button>
                </div>
                )
              ) : (
                <>
                  <div className="flex items-center gap-4 mb-8">
                    <div className="w-14 h-14 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${accent}18` }}>
                      <Icon className="h-7 w-7" style={{ color: accent }} />
                    </div>
                    <div className="text-right">
                      <h2 className="text-xl font-bold text-gray-900 dark:text-white">{headline}</h2>
                      <p className="text-sm text-gray-500">أدخل بياناتك لإنشاء حساب جديد</p>
                    </div>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                    {/* Name */}
                    <div>
                      <Label>الاسم</Label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                        <input
                          type="text"
                          placeholder="الاسم الكامل"
                          value={form.name}
                          onChange={(e) => { clearFieldError('name'); setForm({ ...form, name: e.target.value }); }}
                          onFocus={focusOn}
                          onBlur={focusOff}
                          className={inputClass(true)}
                          style={fieldErrors.name ? { borderColor: '#ef4444' } : {}}
                        />
                      </div>
                      <Err name="name" />
                    </div>

                    {/* Email */}
                    <div>
                      <Label>البريد الإلكتروني</Label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                        <input
                          type="email"
                          dir="ltr"
                          placeholder="example@domain.com"
                          value={form.email}
                          onChange={(e) => { clearFieldError('email'); setForm({ ...form, email: e.target.value }); }}
                          onFocus={focusOn}
                          onBlur={focusOff}
                          className={`${inputClass(true)} text-left`}
                          style={fieldErrors.email ? { borderColor: '#ef4444' } : {}}
                        />
                      </div>
                      <Err name="email" />
                    </div>

                    {/* Area */}
                    <div>
                      <Label>المنطقة</Label>
                      <LookupSelect
                        icon={MapPin}
                        name="area_id"
                        value={form.area_id}
                        onChange={selectArea}
                        items={areas}
                        placeholder="اختر المنطقة"
                      />
                      <Err name="area_id" />
                    </div>

                    {/* Department */}
                    <div>
                      <Label>الإدارة التعليمية</Label>
                      <LookupSelect
                        icon={Building2}
                        name="department_id"
                        value={form.department_id}
                        onChange={selectDepartment}
                        items={departments}
                        disabled={!form.area_id || loadingDepartments}
                        placeholder={
                          !form.area_id ? 'اختر المنطقة أولاً'
                            : loadingDepartments ? 'جارٍ التحميل...'
                            : 'اختر الإدارة التعليمية'
                        }
                      />
                      <Err name="department_id" />
                    </div>

                    {/* School — teachers only; managers are not tied to one school */}
                    {isTeacher && (
                      <div>
                        <Label>المدرسة</Label>
                        <LookupSelect
                          icon={School}
                          name="school_id"
                          value={form.school_id}
                          onChange={(id) => { clearFieldError('school_id'); setForm({ ...form, school_id: id }); }}
                          items={schools}
                          disabled={!form.department_id || loadingSchools}
                          placeholder={
                            !form.department_id ? 'اختر الإدارة التعليمية أولاً'
                              : loadingSchools ? 'جارٍ التحميل...'
                              : 'اختر المدرسة'
                          }
                        />
                        <Err name="school_id" />
                        {form.department_id && !loadingSchools && schools.length === 0 && (
                          <p className="text-xs text-gray-500 mt-1.5">
                            لا توجد مدارس مسجّلة في هذه الإدارة التعليمية بعد.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Password */}
                    <div>
                      <Label>كلمة المرور</Label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="8 أحرف على الأقل"
                          value={form.password}
                          onChange={(e) => { clearFieldError('password'); setForm({ ...form, password: e.target.value }); }}
                          onFocus={focusOn}
                          onBlur={focusOff}
                          className={inputClass(true, true)}
                          style={fieldErrors.password ? { borderColor: '#ef4444' } : {}}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                        >
                          {showPassword ? <EyeOff style={{ width: 18, height: 18 }} /> : <Eye style={{ width: 18, height: 18 }} />}
                        </button>
                      </div>
                      <Err name="password" />
                    </div>

                    {/* Confirm password */}
                    <div>
                      <Label>تأكيد كلمة المرور</Label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                        <input
                          type={showConfirm ? 'text' : 'password'}
                          placeholder="••••••••"
                          value={form.password_confirmation}
                          onChange={(e) => { clearFieldError('password_confirmation'); setForm({ ...form, password_confirmation: e.target.value }); }}
                          onFocus={focusOn}
                          onBlur={focusOff}
                          className={inputClass(true, true)}
                          style={fieldErrors.password_confirmation ? { borderColor: '#ef4444' } : {}}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirm(!showConfirm)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                        >
                          {showConfirm ? <EyeOff style={{ width: 18, height: 18 }} /> : <Eye style={{ width: 18, height: 18 }} />}
                        </button>
                      </div>
                      <Err name="password_confirmation" />
                    </div>

                    <div
                      className="rounded-xl px-4 py-3 text-xs text-gray-600 dark:text-gray-400 text-right leading-relaxed flex items-start gap-2"
                      style={{ background: `${accent}0d`, border: `1px solid ${accent}25` }}
                    >
                      {autoApprove ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" style={{ color: accent }} />
                          <span>سيتم تفعيل حسابك تلقائياً بعد الإنشاء ويمكنك تسجيل الدخول مباشرة.</span>
                        </>
                      ) : (
                        <>
                          <Clock className="h-4 w-4 shrink-0 mt-0.5" style={{ color: accent }} />
                          <span>سيتم مراجعة حسابك من قِبل الإدارة قبل تفعيله. ستتمكن من تسجيل الدخول بعد الموافقة.</span>
                        </>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full h-12 rounded-xl text-white font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 hover:opacity-90 active:scale-[0.99]"
                      style={{
                        background: `linear-gradient(135deg, ${accent} 0%, ${accentLight} 100%)`,
                        boxShadow: saving ? 'none' : `0 4px 20px ${accent}40`,
                      }}
                    >
                      {saving ? <><Loader2 className="h-4 w-4 animate-spin" />جاري إنشاء الحساب...</> : 'إنشاء الحساب'}
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate(loginPath)}
                      className="w-full h-11 rounded-xl text-sm font-medium flex items-center justify-center gap-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
                    >
                      <ArrowRight className="h-4 w-4" />
                      لديك حساب بالفعل؟ تسجيل الدخول
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>

          <p className="text-center text-xs text-gray-400 mt-6">
            © {new Date().getFullYear()} Future Skills. جميع الحقوق محفوظة.
          </p>
        </div>
      </div>
    </div>
  );
}
