import { useState, useRef } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, Loader2, CheckCircle2, ArrowRight, BookOpen, Users, Briefcase, Shield } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { laravelPost } from '@/integrations/laravel/client';

type Role = 'student' | 'teacher' | 'manager' | 'admin';
type Step = 'email' | 'verify' | 'done';

const THEMES: Record<Role, {
  accent: string;
  accentLight: string;
  panel: string;
  label: string;
  sublabel: string;
  Icon: React.ElementType;
  patternId: string;
}> = {
  student: {
    accent: '#38a093',
    accentLight: '#2dd4bf',
    panel: 'linear-gradient(145deg, #082f2c 0%, #0f4f47 40%, #38a093 100%)',
    label: 'الطالب',
    sublabel: 'استعادة الوصول إلى بوابة التعلم',
    Icon: BookOpen,
    patternId: 'fp-dots-student',
  },
  teacher: {
    accent: '#4f46e5',
    accentLight: '#818cf8',
    panel: 'linear-gradient(145deg, #1e1b4b 0%, #2e27a0 50%, #4f46e5 100%)',
    label: 'الميسر',
    sublabel: 'استعادة الوصول إلى بوابة الميسر',
    Icon: Users,
    patternId: 'fp-dots-teacher',
  },
  manager: {
    accent: '#d97706',
    accentLight: '#fbbf24',
    panel: 'linear-gradient(145deg, #451a03 0%, #7c2d12 45%, #d97706 100%)',
    label: 'المنسق',
    sublabel: 'استعادة الوصول إلى لوحة المنسق',
    Icon: Briefcase,
    patternId: 'fp-dots-manager',
  },
  admin: {
    accent: '#ef4444',
    accentLight: '#f87171',
    panel: 'linear-gradient(145deg, #0f172a 0%, #1e293b 55%, #334155 100%)',
    label: 'المشرف',
    sublabel: 'استعادة الوصول إلى لوحة التحكم',
    Icon: Shield,
    patternId: 'fp-dots-admin',
  },
};

const VALID_ROLES: Role[] = ['student', 'teacher', 'manager', 'admin'];

function resolveRole(pathname: string, searchRole: string | null): Role {
  const seg = pathname.split('/')[1] as Role;
  if (VALID_ROLES.includes(seg)) return seg;
  if (searchRole && VALID_ROLES.includes(searchRole as Role)) return searchRole as Role;
  return 'admin';
}

function translateError(msg: string): string {
  if (msg.includes('OTP_INVALID') || msg.includes('invalidOtp') || msg.includes('غير صحيح'))
    return 'رمز التحقق غير صحيح';
  if (msg.includes('OTP_EXPIRED') || msg.includes('otpExpired') || msg.includes('منتهي'))
    return 'انتهت صلاحية رمز التحقق، يرجى إرسال رمز جديد';
  if (msg.includes('USER_NOT_FOUND') || msg.includes('userNotFound'))
    return 'لا يوجد حساب مرتبط بهذا البريد الإلكتروني';
  if (msg.includes('Too Many') || msg.includes('throttle'))
    return 'محاولات كثيرة جداً، يرجى الانتظار ثم المحاولة';
  return 'حدث خطأ، يرجى المحاولة مرة أخرى';
}

export default function ForgotPassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const role = resolveRole(location.pathname, searchParams.get('role'));
  const { accent, accentLight, panel, label, sublabel, Icon, patternId } = THEMES[role];
  // Student login lives at /login; other roles keep /{role}/login.
  const loginPath = role === 'student' ? '/login' : `/${role}/login`;

  const [step, setStep] = useState<Step>('email');
  const [submittedEmail, setSubmittedEmail] = useState('');

  // Step 1
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');

  // Step 2
  const [otp, setOtp] = useState<string[]>(Array(6).fill(''));
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<{ otp?: string; password?: string; confirmPassword?: string }>({});
  const [formError, setFormError] = useState('');

  const [loading, setLoading] = useState(false);

  // ── Step 1: Send OTP ──────────────────────────────────────────────────────
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError('');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError('يرجى إدخال بريد إلكتروني صحيح');
      return;
    }
    setLoading(true);
    try {
      await laravelPost('/auth/forgot-password', { email, role });
      setSubmittedEmail(email);
      setStep('verify');
    } catch (err: any) {
      setEmailError(translateError(err?.message || ''));
    } finally {
      setLoading(false);
    }
  };

  // ── OTP input handlers ────────────────────────────────────────────────────
  const handleOtpChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    setErrors({ ...errors, otp: undefined });
    setFormError('');
    if (digit && index < 5) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otp[index]) {
        const next = [...otp];
        next[index] = '';
        setOtp(next);
      } else if (index > 0) {
        otpRefs.current[index - 1]?.focus();
      }
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const next = Array(6).fill('');
    digits.split('').forEach((d, i) => { next[i] = d; });
    setOtp(next);
    otpRefs.current[Math.min(digits.length, 5)]?.focus();
  };

  // ── Step 2: Verify OTP + reset password ──────────────────────────────────
  const validateVerify = () => {
    const newErrors: typeof errors = {};
    if (otp.join('').length < 6) newErrors.otp = 'يرجى إدخال رمز التحقق كاملاً (6 أرقام)';
    if (!password) newErrors.password = 'كلمة المرور مطلوبة';
    else if (password.length < 8) newErrors.password = 'يجب أن تكون كلمة المرور 8 أحرف على الأقل';
    if (!confirmPassword) newErrors.confirmPassword = 'يرجى تأكيد كلمة المرور';
    else if (password !== confirmPassword) newErrors.confirmPassword = 'كلمتا المرور غير متطابقتين';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!validateVerify()) return;
    setLoading(true);
    try {
      await laravelPost('/auth/reset-password', {
        email: submittedEmail,
        otp: otp.join(''),
        password,
        password_confirmation: confirmPassword,
      });
      setStep('done');
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.includes('OTP_INVALID') || msg.includes('غير صحيح') || msg.includes('invalid'))
        setErrors({ ...errors, otp: 'رمز التحقق غير صحيح' });
      else if (msg.includes('OTP_EXPIRED') || msg.includes('منتهي'))
        setErrors({ ...errors, otp: 'انتهت صلاحية رمز التحقق، يرجى إرسال رمز جديد' });
      else
        setFormError(translateError(msg));
    } finally {
      setLoading(false);
    }
  };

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
          <h2 className="text-3xl font-bold leading-tight">
            {step === 'email' ? 'نسيت كلمة المرور؟' : step === 'verify' ? 'أدخل رمز التحقق' : 'تم بنجاح!'}
          </h2>
          <p className="text-white/70 text-base leading-relaxed">{sublabel}</p>
        </div>
        {step === 'email' && (
          <div
            className="rounded-xl px-5 py-4 text-sm text-white/80 text-right leading-relaxed"
            style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)' }}
          >
            أدخل بريدك الإلكتروني المسجّل وسنرسل لك رمز تحقق مكون من 6 أرقام.
          </div>
        )}
        {step === 'verify' && (
          <div
            className="rounded-xl px-5 py-4 text-sm text-white/80 text-right leading-relaxed"
            style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)' }}
          >
            تحقق من بريدك الإلكتروني وأدخل الرمز المكون من 6 أرقام الصالح لمدة 10 دقائق.
          </div>
        )}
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

        <div className="lg:hidden text-center mb-8">
          <a href="/" className="inline-block">
            <img src="/branding/logo.png" alt="Future Skills" className="h-14 object-contain dark:hidden" />
            <img src="/branding/logo-w.png" alt="Future Skills" className="h-14 object-contain hidden dark:block" />
          </a>
        </div>

        <div className="w-full max-w-md">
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
              {/* ── Step 1: Email ── */}
              {step === 'email' && (
                <>
                  <div className="flex items-center gap-4 mb-8">
                    <div className="w-14 h-14 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${accent}18` }}>
                      <Mail className="h-7 w-7" style={{ color: accent }} />
                    </div>
                    <div className="text-right">
                      <h2 className="text-xl font-bold text-gray-900 dark:text-white">نسيت كلمة المرور؟</h2>
                      <p className="text-sm text-gray-500">أدخل بريدك وسنرسل لك رمز تحقق</p>
                    </div>
                  </div>

                  <form onSubmit={handleSendOtp} className="space-y-5">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">البريد الإلكتروني</label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                        <input
                          type="email"
                          placeholder="example@domain.com"
                          value={email}
                          onChange={(e) => { setEmail(e.target.value); setEmailError(''); }}
                          onFocus={(e) => { e.currentTarget.style.borderColor = accent; e.currentTarget.style.boxShadow = `0 0 0 3px ${accent}20`; }}
                          onBlur={(e) => { e.currentTarget.style.borderColor = ''; e.currentTarget.style.boxShadow = ''; }}
                          className="w-full h-12 pl-11 pr-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 text-sm outline-none transition-all"
                          style={emailError ? { borderColor: '#ef4444' } : {}}
                          autoFocus
                        />
                      </div>
                      {emailError && <p className="text-xs text-red-500 mt-1.5">{emailError}</p>}
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full h-12 rounded-xl text-white font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 hover:opacity-90 active:scale-[0.99]"
                      style={{ background: `linear-gradient(135deg, ${accent} 0%, ${accentLight} 100%)`, boxShadow: loading ? 'none' : `0 4px 20px ${accent}40` }}
                    >
                      {loading ? <><Loader2 className="h-4 w-4 animate-spin" />جاري الإرسال...</> : 'إرسال رمز التحقق'}
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate(loginPath)}
                      className="w-full h-11 rounded-xl text-sm font-medium flex items-center justify-center gap-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
                    >
                      <ArrowRight className="h-4 w-4" />
                      العودة لتسجيل الدخول
                    </button>
                  </form>
                </>
              )}

              {/* ── Step 2: OTP + Passwords ── */}
              {step === 'verify' && (
                <>
                  <div className="flex items-center gap-4 mb-6">
                    <div className="w-14 h-14 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${accent}18` }}>
                      <Lock className="h-7 w-7" style={{ color: accent }} />
                    </div>
                    <div className="text-right">
                      <h2 className="text-xl font-bold text-gray-900 dark:text-white">تعيين كلمة مرور جديدة</h2>
                      <p className="text-sm text-gray-500">أدخل الرمز المُرسل إلى بريدك الإلكتروني</p>
                    </div>
                  </div>

                  {/* Email display */}
                  <div className="rounded-xl px-4 py-3 mb-6 text-sm text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center gap-2">
                    <Mail className="h-4 w-4 shrink-0 text-gray-400" />
                    <span className="font-mono">{submittedEmail}</span>
                  </div>

                  <form onSubmit={handleResetPassword} className="space-y-5">
                    {/* OTP boxes */}
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">رمز التحقق (6 أرقام)</label>
                      <div className="flex gap-2 justify-center" onPaste={handleOtpPaste} dir="ltr">
                        {otp.map((digit, i) => (
                          <input
                            key={i}
                            ref={(el) => { otpRefs.current[i] = el; }}
                            type="text"
                            inputMode="numeric"
                            maxLength={1}
                            value={digit}
                            onChange={(e) => handleOtpChange(i, e.target.value)}
                            onKeyDown={(e) => handleOtpKeyDown(i, e)}
                            onFocus={(e) => { e.currentTarget.style.borderColor = accent; e.currentTarget.style.boxShadow = `0 0 0 3px ${accent}25`; }}
                            onBlur={(e) => { e.currentTarget.style.borderColor = errors.otp ? '#ef4444' : ''; e.currentTarget.style.boxShadow = ''; }}
                            className="w-11 h-14 text-center text-xl font-bold border-2 rounded-xl outline-none transition-all bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white border-gray-200 dark:border-gray-700"
                            style={errors.otp ? { borderColor: '#ef4444' } : {}}
                          />
                        ))}
                      </div>
                      {errors.otp && <p className="text-xs text-red-500 mt-2 text-center">{errors.otp}</p>}
                    </div>

                    {/* New password */}
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">كلمة المرور الجديدة</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => { setPassword(e.target.value); setErrors({ ...errors, password: undefined }); }}
                          onFocus={(e) => { e.currentTarget.style.borderColor = accent; e.currentTarget.style.boxShadow = `0 0 0 3px ${accent}20`; }}
                          onBlur={(e) => { e.currentTarget.style.borderColor = ''; e.currentTarget.style.boxShadow = ''; }}
                          className="w-full h-12 pl-11 pr-11 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 text-sm outline-none transition-all"
                          style={errors.password ? { borderColor: '#ef4444' } : {}}
                        />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                          {showPassword ? <EyeOff style={{ width: 18, height: 18 }} /> : <Eye style={{ width: 18, height: 18 }} />}
                        </button>
                      </div>
                      {errors.password && <p className="text-xs text-red-500 mt-1.5">{errors.password}</p>}
                    </div>

                    {/* Confirm password */}
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">تأكيد كلمة المرور</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                        <input
                          type={showConfirm ? 'text' : 'password'}
                          placeholder="••••••••"
                          value={confirmPassword}
                          onChange={(e) => { setConfirmPassword(e.target.value); setErrors({ ...errors, confirmPassword: undefined }); }}
                          onFocus={(e) => { e.currentTarget.style.borderColor = accent; e.currentTarget.style.boxShadow = `0 0 0 3px ${accent}20`; }}
                          onBlur={(e) => { e.currentTarget.style.borderColor = ''; e.currentTarget.style.boxShadow = ''; }}
                          className="w-full h-12 pl-11 pr-11 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 text-sm outline-none transition-all"
                          style={errors.confirmPassword ? { borderColor: '#ef4444' } : {}}
                        />
                        <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                          {showConfirm ? <EyeOff style={{ width: 18, height: 18 }} /> : <Eye style={{ width: 18, height: 18 }} />}
                        </button>
                      </div>
                      {errors.confirmPassword && <p className="text-xs text-red-500 mt-1.5">{errors.confirmPassword}</p>}
                    </div>

                    {formError && <p className="text-xs text-red-500 text-center">{formError}</p>}

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full h-12 rounded-xl text-white font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 hover:opacity-90 active:scale-[0.99]"
                      style={{ background: `linear-gradient(135deg, ${accent} 0%, ${accentLight} 100%)`, boxShadow: loading ? 'none' : `0 4px 20px ${accent}40` }}
                    >
                      {loading ? <><Loader2 className="h-4 w-4 animate-spin" />جاري التعيين...</> : <><Lock className="h-4 w-4" />تعيين كلمة المرور</>}
                    </button>

                    <button
                      type="button"
                      onClick={() => { setStep('email'); setOtp(Array(6).fill('')); setErrors({}); setFormError(''); }}
                      className="w-full h-11 rounded-xl text-sm font-medium flex items-center justify-center gap-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
                    >
                      <ArrowRight className="h-4 w-4" />
                      إعادة إرسال الرمز
                    </button>
                  </form>
                </>
              )}

              {/* ── Step 3: Done ── */}
              {step === 'done' && (
                <div className="text-center space-y-5 py-4">
                  <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto" style={{ background: `${accent}15` }}>
                    <CheckCircle2 className="h-8 w-8" style={{ color: accent }} />
                  </div>
                  <div className="space-y-2">
                    <p className="font-bold text-gray-900 dark:text-white text-lg">تم تعيين كلمة المرور بنجاح!</p>
                    <p className="text-sm text-gray-500 leading-relaxed">يمكنك الآن تسجيل الدخول باستخدام كلمة المرور الجديدة.</p>
                  </div>
                  <button
                    onClick={() => navigate(loginPath)}
                    className="w-full h-11 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 hover:opacity-90 text-white"
                    style={{ background: `linear-gradient(135deg, ${accent} 0%, ${accentLight} 100%)` }}
                  >
                    <ArrowRight className="h-4 w-4" />
                    تسجيل الدخول
                  </button>
                </div>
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
