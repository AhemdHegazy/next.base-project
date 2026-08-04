import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  User, Mail, Lock, Eye, EyeOff, Loader2, GraduationCap,
  School, AlertCircle, ArrowRight, CheckCircle2, MapPin, Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { EgyptianPhoneInput } from '@/components/forms/EgyptianPhoneInput';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { useAuth } from '@/contexts/AuthContext';
import { LaravelApiError } from '@/integrations/laravel/client';
import { setAccessToken } from '@/services/authService';
import { resolveInvite, registerViaInvite, type InviteInfo } from '@/services/inviteApiService';

const ACCENT = '#0d9488';
const ACCENT_LIGHT = '#2dd4bf';

/**
 * The backend refuses an unusable link with one of these three codes and already
 * carries the Arabic wording, so the page never re-authors the message — it just
 * decides whether to show the form or the refusal card.
 */
const BLOCKING_CODES = ['INVITE_NOT_FOUND', 'INVITE_INACTIVE', 'INVITE_FULL'];

const FALLBACK_ERROR = 'تعذّر فتح الرابط. حاول مرة أخرى لاحقاً.';

interface FormState {
  name: string;
  email: string;
  phone: string;
  password: string;
  password_confirmation: string;
}

const emptyForm: FormState = {
  name: '',
  email: '',
  phone: '',
  password: '',
  password_confirmation: '',
};

export default function JoinPage() {
  const navigate = useNavigate();
  const { code = '' } = useParams<{ code: string }>();
  const { reloadSession } = useAuth();

  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  const [resolving, setResolving] = useState(true);

  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);

  const clearFieldError = (f: string) =>
    setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  useEffect(() => {
    setResolving(true);
    resolveInvite(code)
      .then((data) => { setInvite(data); setBlockedMessage(null); })
      .catch((err) => {
        console.error(err);
        setBlockedMessage(err instanceof LaravelApiError ? err.message : FALLBACK_ERROR);
      })
      .finally(() => setResolving(false));
  }, [code]);

  const validate = useCallback((): boolean => {
    const errs: Record<string, string> = {};

    if (!form.name.trim()) errs.name = 'الاسم مطلوب';

    if (!form.email.trim()) errs.email = 'البريد الإلكتروني مطلوب';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'يرجى إدخال بريد إلكتروني صحيح';

    if (!form.password) errs.password = 'كلمة المرور مطلوبة';
    else if (form.password.length < 8) errs.password = 'يجب أن تكون كلمة المرور 8 أحرف على الأقل';

    if (!form.password_confirmation) errs.password_confirmation = 'يرجى تأكيد كلمة المرور';
    else if (form.password !== form.password_confirmation) errs.password_confirmation = 'كلمتا المرور غير متطابقتين';

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }, [form]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      toast.error('يوجد أخطاء في البيانات');
      return;
    }

    setSaving(true);
    try {
      const res = await registerViaInvite(code, {
        name: form.name.trim(),
        email: form.email.trim(),
        ...(form.phone ? { phone: form.phone } : {}),
        password: form.password,
        password_confirmation: form.password_confirmation,
      });

      // The account comes back active with a token, so hydrate the session the same
      // way signUp() does rather than sending the student to log in all over again.
      setAccessToken(res.access_token, res.expires_in);
      await reloadSession();

      toast.success('تم إنشاء حسابك بنجاح');
      navigate('/dashboard');
    } catch (err) {
      console.error(err);

      // The teacher can fill up or be deactivated while the student is typing. That is
      // not a field error — the link itself is now unusable, so swap to the refusal card.
      if (err instanceof LaravelApiError && BLOCKING_CODES.includes(err.code)) {
        setBlockedMessage(err.message);
        return;
      }

      handleFormError(err, setFieldErrors, 'فشل إنشاء الحساب');
    } finally {
      setSaving(false);
    }
  };

  // ── Field primitives (bare inputs, matching the other auth screens) ─────────
  const inputClass = (hasToggle = false) =>
    `w-full h-12 pl-11 ${hasToggle ? 'pr-11' : 'pr-4'} rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 text-sm outline-none transition-all`;

  const focusOn = (e: React.FocusEvent<HTMLElement>) => {
    e.currentTarget.style.borderColor = ACCENT;
    e.currentTarget.style.boxShadow = `0 0 0 3px ${ACCENT}20`;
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

  // ── Decorative panel ───────────────────────────────────────────────────────
  const DecorativePanel = () => (
    <div
      className="hidden lg:flex lg:w-1/2 relative flex-col items-center justify-center p-12 text-white overflow-hidden"
      style={{ background: 'linear-gradient(145deg, #042f2e 0%, #115e59 50%, #0d9488 100%)' }}
    >
      <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg" style={{ opacity: 0.07 }}>
        <defs>
          <pattern id="join-dots" x="0" y="0" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.5" fill="white" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#join-dots)" />
      </svg>
      <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full border border-white/10 pointer-events-none" />
      <div className="absolute -bottom-28 -left-12 w-96 h-96 rounded-full bg-white/5 blur-2xl pointer-events-none" />

      <div className="relative z-10 text-center space-y-8 max-w-sm">
        <img src="/branding/logo-w.png" alt="Future Skills" className="h-14 object-contain mx-auto" />
        <div
          className="inline-flex items-center justify-center w-20 h-20 rounded-2xl mx-auto"
          style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}
        >
          <GraduationCap className="h-10 w-10 text-white" />
        </div>
        <div className="space-y-3">
          <p className="text-white/50 text-xs uppercase tracking-widest font-semibold">بوابة الطالب</p>
          <h2 className="text-3xl font-bold leading-tight">انضم إلى رحلتك التعليمية</h2>
          <p className="text-white/70 text-base leading-relaxed">
            سجّل عبر رابط الميسر لتنضم إلى مجموعته مباشرة وتبدأ رحلة المعرفة بمهارات المستقبل
          </p>
        </div>
        <div className="flex flex-col gap-3 text-sm">
          {['انضمام فوري إلى مجموعة الميسر', 'متابعة تقدّمك خطوة بخطوة', 'جواز مهارات المستقبل'].map((perk, i) => (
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

  const CardShell = ({ children }: { children: React.ReactNode }) => (
    <div dir="rtl" className="min-h-screen flex">
      <DecorativePanel />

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
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-800">
            <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${ACCENT}, ${ACCENT_LIGHT})` }} />
            <div className="p-8">{children}</div>
          </div>

          <p className="text-center text-xs text-gray-400 mt-6">
            © {new Date().getFullYear()} Future Skills. جميع الحقوق محفوظة.
          </p>
        </div>
      </div>
    </div>
  );

  // ── Resolving ──────────────────────────────────────────────────────────────
  if (resolving) {
    return (
      <CardShell>
        <div className="py-12 flex flex-col items-center gap-3 text-gray-500">
          <Loader2 className="h-8 w-8 animate-spin" style={{ color: ACCENT }} />
          <p className="text-sm">جارٍ التحقق من الرابط...</p>
        </div>
      </CardShell>
    );
  }

  // ── Unusable link — message comes from the API, never re-authored here ──────
  if (blockedMessage) {
    return (
      <CardShell>
        <div className="text-center space-y-5 py-4">
          <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto bg-red-50 dark:bg-red-900/20">
            <AlertCircle className="h-8 w-8 text-red-500" />
          </div>
          <div className="space-y-2">
            <p className="font-bold text-gray-900 dark:text-white text-lg">تعذّر استخدام الرابط</p>
            <p className="text-sm text-gray-500 leading-relaxed">{blockedMessage}</p>
          </div>
          <button
            onClick={() => navigate('/')}
            className="w-full h-11 rounded-xl font-semibold text-sm text-white flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
            style={{ background: `linear-gradient(135deg, ${ACCENT} 0%, ${ACCENT_LIGHT} 100%)` }}
          >
            <ArrowRight className="h-4 w-4" />
            العودة للرئيسية
          </button>
        </div>
      </CardShell>
    );
  }

  // ── Registration form ──────────────────────────────────────────────────────
  return (
    <CardShell>
      <div className="flex items-center gap-4 mb-6">
        <div className="w-14 h-14 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${ACCENT}18` }}>
          <GraduationCap className="h-7 w-7" style={{ color: ACCENT }} />
        </div>
        <div className="text-right">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">إنشاء حساب طالب</h2>
          <p className="text-sm text-gray-500">أدخل بياناتك للانضمام إلى الرحلة</p>
        </div>
      </div>

      {/* Inherited from the teacher who owns the link — never chosen by the student. */}
      {invite && (
        <div
          className="rounded-xl px-4 py-3 mb-6 text-right space-y-1.5"
          style={{ background: `${ACCENT}0d`, border: `1px solid ${ACCENT}25` }}
        >
          <p className="text-xs text-gray-500">سجّل لدى الميسر</p>
          <p className="font-bold text-gray-900 dark:text-white text-sm">{invite.teacher.name}</p>

          {invite.school && (
            <p className="text-xs text-gray-500 flex items-center gap-1.5">
              <School className="h-3.5 w-3.5 shrink-0" />
              {invite.school}
            </p>
          )}
          {invite.area && (
            <p className="text-xs text-gray-500 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {invite.area}
            </p>
          )}
          <p className="text-xs text-gray-500 flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 shrink-0" />
            مقاعد متبقية: <span dir="ltr">{invite.seats_left}</span>
          </p>
        </div>
      )}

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
              className={inputClass()}
              style={fieldErrors.name ? { borderColor: '#ef4444' } : {}}
            />
          </div>
          <FieldError msg={fieldErrors.name} />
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
              className={`${inputClass()} text-left`}
              style={fieldErrors.email ? { borderColor: '#ef4444' } : {}}
            />
          </div>
          <FieldError msg={fieldErrors.email} />
        </div>

        {/* Phone — optional, normalised to E.164 by the component itself */}
        <div>
          <EgyptianPhoneInput
            label="رقم الهاتف"
            value={form.phone}
            onChange={(v) => { clearFieldError('phone'); setForm({ ...form, phone: v }); }}
            error={fieldErrors.phone}
            placeholder="01XXXXXXXXX"
          />
        </div>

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
              className={inputClass(true)}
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
          <FieldError msg={fieldErrors.password} />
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
              className={inputClass(true)}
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
          <FieldError msg={fieldErrors.password_confirmation} />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full h-12 rounded-xl text-white font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 hover:opacity-90 active:scale-[0.99]"
          style={{
            background: `linear-gradient(135deg, ${ACCENT} 0%, ${ACCENT_LIGHT} 100%)`,
            boxShadow: saving ? 'none' : `0 4px 20px ${ACCENT}40`,
          }}
        >
          {saving ? <><Loader2 className="h-4 w-4 animate-spin" />جاري إنشاء الحساب...</> : 'إنشاء الحساب والانضمام'}
        </button>

        <button
          type="button"
          onClick={() => navigate('/login')}
          className="w-full h-11 rounded-xl text-sm font-medium flex items-center justify-center gap-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
        >
          <ArrowRight className="h-4 w-4" />
          لديك حساب بالفعل؟ تسجيل الدخول
        </button>
      </form>
    </CardShell>
  );
}
