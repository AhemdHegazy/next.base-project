import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Eye, EyeOff, Lock, Loader2, AlertCircle, CheckCircle2, BookOpen, Users, Briefcase, Shield } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { laravelPost } from '@/integrations/laravel/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

type Role = 'student' | 'teacher' | 'manager' | 'admin';

const THEMES: Record<Role, {
  accent: string;
  accentLight: string;
  panel: string;
  label: string;
  Icon: React.ElementType;
  patternId: string;
}> = {
  student: {
    accent: '#38a093',
    accentLight: '#2dd4bf',
    panel: 'linear-gradient(145deg, #082f2c 0%, #0f4f47 40%, #38a093 100%)',
    label: 'الطالب',
    Icon: BookOpen,
    patternId: 'rp-dots-student',
  },
  teacher: {
    accent: '#4f46e5',
    accentLight: '#818cf8',
    panel: 'linear-gradient(145deg, #1e1b4b 0%, #2e27a0 50%, #4f46e5 100%)',
    label: 'الميسر',
    Icon: Users,
    patternId: 'rp-dots-teacher',
  },
  manager: {
    accent: '#d97706',
    accentLight: '#fbbf24',
    panel: 'linear-gradient(145deg, #451a03 0%, #7c2d12 45%, #d97706 100%)',
    label: 'المنسق',
    Icon: Briefcase,
    patternId: 'rp-dots-manager',
  },
  admin: {
    accent: '#ef4444',
    accentLight: '#f87171',
    panel: 'linear-gradient(145deg, #0f172a 0%, #1e293b 55%, #334155 100%)',
    label: 'المشرف',
    Icon: Shield,
    patternId: 'rp-dots-admin',
  },
};

const VALID_ROLES: Role[] = ['student', 'teacher', 'manager', 'admin'];

const ROLE_REDIRECT: Record<Role, string> = {
  student: '/dashboard',
  teacher: '/teacher',
  manager: '/manager',
  admin: '/admin',
};

function resolveRole(pathname: string, searchRole: string | null): Role {
  const seg = pathname.split('/')[1] as Role;
  if (VALID_ROLES.includes(seg)) return seg;
  if (searchRole && VALID_ROLES.includes(searchRole as Role)) return searchRole as Role;
  return 'admin';
}

export default function ResetPassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { signIn } = useAuth();

  const role = resolveRole(location.pathname, searchParams.get('role'));
  const theme = THEMES[role];
  const { accent, accentLight, panel, label, Icon, patternId } = theme;

  const token = searchParams.get('token');
  const loginPath = `/${role}/login`;

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('رابط إعادة التعيين غير صالح. يرجى طلب رابط جديد.');
    }
    setValidating(false);
  }, [token]);

  const validateForm = () => {
    const newErrors: typeof errors = {};
    if (!password) newErrors.password = 'كلمة المرور مطلوبة';
    else if (password.length < 8) newErrors.password = 'يجب أن تكون كلمة المرور 8 أحرف على الأقل';
    else if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/.test(password))
      newErrors.password = 'يجب أن تحتوي على حرف كبير وصغير ورقم ورمز خاص';
    if (!confirmPassword) newErrors.confirmPassword = 'يرجى تأكيد كلمة المرور';
    else if (password !== confirmPassword) newErrors.confirmPassword = 'كلمتا المرور غير متطابقتين';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validateForm() || !token) return;
    setLoading(true);
    try {
      const response = await laravelPost<{
        success: boolean;
        access_token: string;
        refresh_token: string;
        user: { id: string; name: string; email: string; role: string };
      }>('/providers/reset-password', { token, password, password_confirmation: confirmPassword });

      if (response.success && response.access_token) {
        const { setAccessToken } = await import('@/services/authService');
        setAccessToken(response.access_token, 3600);
        if (response.refresh_token) localStorage.setItem('refresh_token', response.refresh_token);
        toast.success('تم تعيين كلمة المرور بنجاح!');
        setSuccess(true);
        setTimeout(() => {
          const dest = ROLE_REDIRECT[response.user?.role as Role] || loginPath;
          window.location.href = dest;
        }, 1500);
      } else {
        setError('فشل تعيين كلمة المرور. يرجى المحاولة مرة أخرى.');
      }
    } catch (err: any) {
      if (err.status === 400) setError('الرابط غير صالح أو منتهي الصلاحية. يرجى طلب رابط جديد.');
      else if (err.status === 422) {
        const v = err.details || {};
        setErrors({ password: v.password?.[0], confirmPassword: v.password_confirmation?.[0] });
      } else {
        setError(err.message || 'فشل تعيين كلمة المرور. يرجى المحاولة مرة أخرى.');
      }
    } finally {
      setLoading(false);
    }
  };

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
          <Lock className="h-10 w-10 text-white" />
        </div>
        <div className="space-y-3">
          <p className="text-white/50 text-xs uppercase tracking-widest font-semibold">بوابة {label}</p>
          <h2 className="text-3xl font-bold leading-tight">إعادة تعيين كلمة المرور</h2>
          <p className="text-white/70 text-base leading-relaxed">
            أمان حسابك أولويتنا — اختر كلمة مرور قوية لحماية بياناتك
          </p>
        </div>
      </div>
    </div>
  );

  if (validating) {
    return (
      <div dir="rtl" className="min-h-screen flex">
        <DecorativePanel />
        <div className="w-full lg:w-1/2 flex items-center justify-center bg-gray-50 dark:bg-gray-950">
          <Loader2 className="h-8 w-8 animate-spin" style={{ color: accent }} />
        </div>
      </div>
    );
  }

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
              {/* Invalid token */}
              {!token && (
                <div className="text-center space-y-5 py-4">
                  <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto bg-red-50">
                    <AlertCircle className="h-8 w-8 text-red-500" />
                  </div>
                  <div className="space-y-2">
                    <p className="font-bold text-gray-900 dark:text-white text-lg">رابط غير صالح</p>
                    <p className="text-sm text-gray-500">رابط إعادة التعيين غير صالح أو منتهي الصلاحية.</p>
                  </div>
                  <button
                    onClick={() => navigate(`/${role}/forgot-password`)}
                    className="w-full h-11 rounded-xl text-white font-semibold text-sm flex items-center justify-center"
                    style={{ background: `linear-gradient(135deg, ${accent}, ${accentLight})` }}
                  >
                    طلب رابط جديد
                  </button>
                </div>
              )}

              {/* Success */}
              {success && (
                <div className="text-center space-y-5 py-4">
                  <div
                    className="w-16 h-16 rounded-full flex items-center justify-center mx-auto"
                    style={{ background: `${accent}15` }}
                  >
                    <CheckCircle2 className="h-8 w-8" style={{ color: accent }} />
                  </div>
                  <div className="space-y-2">
                    <p className="font-bold text-gray-900 dark:text-white text-lg">تم التعيين بنجاح!</p>
                    <p className="text-sm text-gray-500">جاري توجيهك إلى لوحة التحكم...</p>
                  </div>
                </div>
              )}

              {/* Form */}
              {token && !success && (
                <>
                  <div className="flex items-center gap-4 mb-8">
                    <div
                      className="w-14 h-14 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: `${accent}18` }}
                    >
                      <Lock className="h-7 w-7" style={{ color: accent }} />
                    </div>
                    <div className="text-right">
                      <h2 className="text-xl font-bold text-gray-900 dark:text-white">تعيين كلمة مرور جديدة</h2>
                      <p className="text-sm text-gray-500">اختر كلمة مرور قوية وآمنة</p>
                    </div>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-5">
                    {error && (
                      <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>{error}</AlertDescription>
                      </Alert>
                    )}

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
                      <p className="text-xs text-gray-400 mt-1.5">8 أحرف على الأقل، تحتوي على أحرف كبيرة وصغيرة وأرقام ورموز</p>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">تأكيد كلمة المرور</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          placeholder="••••••••"
                          value={confirmPassword}
                          onChange={(e) => { setConfirmPassword(e.target.value); setErrors({ ...errors, confirmPassword: undefined }); }}
                          onFocus={(e) => { e.currentTarget.style.borderColor = accent; e.currentTarget.style.boxShadow = `0 0 0 3px ${accent}20`; }}
                          onBlur={(e) => { e.currentTarget.style.borderColor = ''; e.currentTarget.style.boxShadow = ''; }}
                          className="w-full h-12 pl-11 pr-11 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 text-sm outline-none transition-all"
                          style={errors.confirmPassword ? { borderColor: '#ef4444' } : {}}
                        />
                        <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                          {showConfirmPassword ? <EyeOff style={{ width: 18, height: 18 }} /> : <Eye style={{ width: 18, height: 18 }} />}
                        </button>
                      </div>
                      {errors.confirmPassword && <p className="text-xs text-red-500 mt-1.5">{errors.confirmPassword}</p>}
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full h-12 rounded-xl text-white font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 hover:opacity-90 active:scale-[0.99]"
                      style={{
                        background: `linear-gradient(135deg, ${accent} 0%, ${accentLight} 100%)`,
                        boxShadow: loading ? 'none' : `0 4px 20px ${accent}40`,
                      }}
                    >
                      {loading ? <><Loader2 className="h-4 w-4 animate-spin" />جاري التعيين...</> : <><Lock className="h-4 w-4" />تعيين كلمة المرور</>}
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
