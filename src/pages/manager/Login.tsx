import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getCurrentUser, logout } from '@/services/authService';
import { Mail, Lock, Eye, EyeOff, Loader2, Briefcase, BarChart2, Building2, Users2, FlaskConical } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { toast } from 'sonner';
import { z } from 'zod';

const ACCENT = '#d97706';
const ACCENT_LIGHT = '#fbbf24';

const IS_TEST_MODE = import.meta.env.VITE_TEST_MODE === 'true';
const TEST_EMAIL = import.meta.env.VITE_TEST_MANAGER_EMAIL ?? '';
const TEST_PASSWORD = import.meta.env.VITE_TEST_MANAGER_PASSWORD ?? '';

const emailSchema = z.string().email('يرجى إدخال بريد إلكتروني صحيح');
const passwordSchema = z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل');

export default function ManagerLogin() {
  const navigate = useNavigate();
  const { user, signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const checkManagerRole = async () => {
      if (!user) return;
      setCheckingRole(true);
      try {
        const { user: currentUser, error } = await getCurrentUser();
        if (error || !currentUser) throw new Error('Failed to get user data');
        const userRole = (currentUser as any).role as string;
        if (userRole === 'manager') {
          navigate('/manager');
        } else {
          toast.error('ليس لديك صلاحيات الوصول كمنسق');
          await logout();
        }
      } catch (error) {
        console.error('Error checking manager role:', error);
      } finally {
        setCheckingRole(false);
      }
    };
    checkManagerRole();
  }, [user, navigate]);

  const validateForm = () => {
    const newErrors: typeof errors = {};
    try { emailSchema.parse(email); } catch (e) { if (e instanceof z.ZodError) newErrors.email = e.errors[0].message; }
    try { passwordSchema.parse(password); } catch (e) { if (e instanceof z.ZodError) newErrors.password = e.errors[0].message; }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setLoading(true);
    try {
      const { error } = await signIn(email, password);
      if (error) {
        const msg = error.message;
        // The API owns this copy and already answers in Arabic — show it verbatim.
        // The matches below stay as a fallback for a backend that still replies
        // with a raw `auth.*` key, and for client-side network/throttle errors.
        if (/[\u0600-\u06FF]/.test(msg))
          setFormError(msg);
        else if (msg.includes('invalidCredentials') || msg.includes('Invalid login credentials') || msg.includes('invalid_credentials'))
          setFormError('البريد الإلكتروني أو كلمة المرور غير صحيحة');
        else if (msg.includes('inactive') || msg.includes('accountInactive'))
          setFormError('الحساب غير نشط، يرجى التواصل مع الإدارة التعليمية');
        else if (msg.includes('Too Many') || msg.includes('throttle'))
          setFormError('محاولات كثيرة جداً، يرجى الانتظار دقيقة ثم المحاولة');
        else
          setFormError('حدث خطأ، يرجى المحاولة مرة أخرى');
      }
    } finally {
      setLoading(false);
    }
  };

  if (checkingRole) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#fffbeb' }}>
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin mx-auto" style={{ color: ACCENT }} />
          <p className="text-sm text-gray-500">جارٍ التحقق من الصلاحيات...</p>
        </div>
      </div>
    );
  }

  const features = [
    { icon: <Building2 className="h-4 w-4" />, label: 'إشراف على المدارس والميسرين' },
    { icon: <BarChart2 className="h-4 w-4" />, label: 'لوحة تقارير وإحصائيات شاملة' },
    { icon: <Users2 className="h-4 w-4" />, label: 'إدارة المناطق التعليمية' },
  ];

  return (
    <div dir="rtl" className="min-h-screen flex">
      {/* ── Decorative Panel ── */}
      <div
        className="hidden lg:flex lg:w-1/2 relative flex-col items-center justify-center p-12 text-white overflow-hidden"
        style={{ background: 'linear-gradient(145deg, #451a03 0%, #7c2d12 45%, #d97706 100%)' }}
      >
        <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg" style={{ opacity: 0.07 }}>
          <defs>
            <pattern id="dots-manager" x="0" y="0" width="32" height="32" patternUnits="userSpaceOnUse">
              <circle cx="16" cy="16" r="2" fill="white" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dots-manager)" />
        </svg>

        {/* Hexagon-inspired decorations */}
        <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full border border-white/10 pointer-events-none" />
        <div className="absolute top-1/4 -left-16 w-56 h-56 rounded-full bg-amber-300/10 blur-3xl pointer-events-none" />
        <div
          className="absolute bottom-20 left-20 w-28 h-28 border border-white/10 pointer-events-none"
          style={{ transform: 'rotate(45deg)', borderRadius: '6px' }}
        />
        <div className="absolute -bottom-20 -right-8 w-72 h-72 rounded-full bg-white/5 blur-2xl pointer-events-none" />

        <div className="relative z-10 text-center space-y-8 max-w-sm">
          <img src="/branding/logo-w.png" alt="Future Skills" className="h-14 object-contain mx-auto" />

          <div
            className="inline-flex items-center justify-center w-20 h-20 rounded-2xl mx-auto"
            style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}
          >
            <Briefcase className="h-10 w-10 text-white" />
          </div>

          <div className="space-y-3">
            <h2 className="text-3xl font-bold leading-tight">لوحة تحكم المنسق</h2>
            <p className="text-white/70 text-base leading-relaxed">
              أدِر إدارتك وتابع أداء المدارس والميسرين والطلاب بكل سهولة
            </p>
          </div>

          <div className="flex flex-col gap-3 text-sm">
            {features.map((item, i) => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-xl px-4 py-3 text-right"
                style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)' }}
              >
                <span className="text-white/60">{item.icon}</span>
                <span className="text-white/90 flex-1">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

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
              رحلة المعرفة بمهارات المستقبل <span style={{ color: ACCENT }}>المنسق</span>
            </h1>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-800">
            <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${ACCENT}, ${ACCENT_LIGHT})` }} />

            <div className="p-8">
              <div className="flex items-center gap-4 mb-8">
                <div
                  className="w-14 h-14 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: `${ACCENT}18` }}
                >
                  <Briefcase className="h-7 w-7" style={{ color: ACCENT }} />
                </div>
                <div className="text-right">
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white">دخول المنسق</h2>
                  <p className="text-sm text-gray-500">أدخل بياناتك للوصول إلى لوحة المنسق</p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                {IS_TEST_MODE && (
                  <button
                    type="button"
                    onClick={() => { setEmail(TEST_EMAIL); setPassword(TEST_PASSWORD); setErrors({}); }}
                    className="w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border transition-colors hover:opacity-80"
                    style={{ background: '#fef9c3', borderColor: '#fde047', color: '#713f12' }}
                  >
                    <span className="flex items-center gap-1.5">
                      <FlaskConical size={13} />
                      وضع القياس — تعبئة بيانات تلقائية
                    </span>
                    <span className="font-mono opacity-70 truncate max-w-[180px]">{TEST_EMAIL}</span>
                  </button>
                )}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">البريد الإلكتروني</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                    <input
                      type="email"
                      placeholder="manager@example.com"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setErrors({ ...errors, email: undefined }); setFormError(''); }}
                      onFocus={(e) => { e.currentTarget.style.borderColor = ACCENT; e.currentTarget.style.boxShadow = `0 0 0 3px ${ACCENT}20`; }}
                      onBlur={(e) => { e.currentTarget.style.borderColor = ''; e.currentTarget.style.boxShadow = ''; }}
                      className="w-full h-12 pl-11 pr-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 text-sm outline-none transition-all"
                      style={errors.email ? { borderColor: '#ef4444' } : {}}
                    />
                  </div>
                  {errors.email && <p className="text-xs text-red-500 mt-1.5">{errors.email}</p>}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">كلمة المرور</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); setErrors({ ...errors, password: undefined }); setFormError(''); }}
                      onFocus={(e) => { e.currentTarget.style.borderColor = ACCENT; e.currentTarget.style.boxShadow = `0 0 0 3px ${ACCENT}20`; }}
                      onBlur={(e) => { e.currentTarget.style.borderColor = ''; e.currentTarget.style.boxShadow = ''; }}
                      className="w-full h-12 pl-11 pr-11 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 text-sm outline-none transition-all"
                      style={errors.password ? { borderColor: '#ef4444' } : {}}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                    >
                      {showPassword ? <EyeOff style={{ width: 18, height: 18 }} /> : <Eye style={{ width: 18, height: 18 }} />}
                    </button>
                  </div>
                  {errors.password && <p className="text-xs text-red-500 mt-1.5">{errors.password}</p>}
                  {formError && <p className="text-xs text-red-500 mt-1.5">{formError}</p>}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl text-white font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 hover:opacity-90 active:scale-[0.99]"
                  style={{
                    background: `linear-gradient(135deg, ${ACCENT} 0%, ${ACCENT_LIGHT} 100%)`,
                    boxShadow: loading ? 'none' : `0 4px 20px ${ACCENT}40`,
                  }}
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {loading ? 'جاري الدخول...' : 'تسجيل الدخول'}
                </button>
              </form>

              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => navigate('/manager/forgot-password')}
                  className="text-sm font-medium hover:underline hover:opacity-80"
                  style={{ color: ACCENT }}
                >
                  نسيت كلمة المرور؟
                </button>
              </div>

              <div className="mt-5 pt-5 border-t border-gray-100 dark:border-gray-800 space-y-3">
                <p className="text-center text-sm text-gray-500">
                  ليس لديك حساب؟{' '}
                  <button
                    type="button"
                    onClick={() => navigate('/manager/register')}
                    className="font-semibold hover:underline hover:opacity-80"
                    style={{ color: ACCENT }}
                  >
                    إنشاء حساب منسق
                  </button>
                </p>
                <p className="text-center text-xs text-gray-400">
                  منطقة مقيدة — تُسجَّل محاولات الوصول غير المصرح بها.
                </p>
              </div>
            </div>
          </div>

          <p className="text-center text-xs text-gray-400 mt-6">
            © {new Date().getFullYear()} Future Skills. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
