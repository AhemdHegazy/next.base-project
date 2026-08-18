import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getCurrentUser } from '@/services/authService';
import { Mail, Lock, Eye, EyeOff, Loader2, Sparkles } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { toast } from 'sonner';
import { z } from 'zod';

const ACCENT = '#38a093';
const ACCENT_LIGHT = '#2dd4bf';

const emailSchema = z.string().email('يرجى إدخال بريد إلكتروني صحيح');
const passwordSchema = z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل');

const ROLE_REDIRECT: Record<string, string> = {
  admin: '/admin',
  manager: '/manager',
  teacher: '/teacher',
  student: '/dashboard',
};

export default function Login() {
  const navigate = useNavigate();
  const { user, signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  useEffect(() => {
    const redirect = async () => {
      if (!user) return;
      setCheckingRole(true);
      try {
        const { user: currentUser, error } = await getCurrentUser();
        if (error || !currentUser) return;
        const role = (currentUser as any).role as string;
        const path = ROLE_REDIRECT[role];
        if (path) navigate(path);
        else navigate('/');
      } catch (err) {
        console.error('Role redirect error:', err);
      } finally {
        setCheckingRole(false);
      }
    };
    redirect();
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
        toast.error(
          error.message.includes('Invalid login credentials')
            ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
            : error.message
        );
      }
    } finally {
      setLoading(false);
    }
  };

  if (checkingRole) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin mx-auto" style={{ color: ACCENT }} />
          <p className="text-sm text-gray-500">جارٍ التحقق...</p>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen flex">
      {/* ── Decorative Panel ── */}
      <div
        className="hidden lg:flex lg:w-1/2 relative flex-col items-center justify-center p-12 text-white overflow-hidden"
        style={{ background: `linear-gradient(145deg, #082f2c 0%, #0f4f47 40%, ${ACCENT} 100%)` }}
      >
        <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg" style={{ opacity: 0.07 }}>
          <defs>
            <pattern id="dots-login" x="0" y="0" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.5" fill="white" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dots-login)" />
        </svg>
        <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full border border-white/10 pointer-events-none" />
        <div className="absolute -bottom-28 -left-12 w-96 h-96 rounded-full bg-white/5 blur-2xl pointer-events-none" />
        <div
          className="absolute bottom-12 right-12 w-32 h-32 rounded-2xl border border-white/10 pointer-events-none"
          style={{ transform: 'rotate(15deg)' }}
        />

        <div className="relative z-10 text-center space-y-8 max-w-sm">
          <img src="/branding/logo-w.png" alt="Future Skills" className="h-14 object-contain mx-auto" />

          <div
            className="inline-flex items-center justify-center w-20 h-20 rounded-2xl mx-auto"
            style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}
          >
            <Sparkles className="h-10 w-10 text-white" />
          </div>

          <div className="space-y-3">
            <h2 className="text-3xl font-bold leading-tight">رحلة المعرفة بمهارات المستقبل</h2>
            <p className="text-white/70 text-base leading-relaxed">
              Influential Skills Journey — نظام متكامل لإدارة التعلم وتطوير مهارات المستقبل
            </p>
          </div>

          <div className="flex flex-col gap-3 text-sm">
            {[
              'طلاب • ميسرون • منسقون • مشرفون',
              '35 ساعة تدريب مكثّف في 4 مجالات',
              'قياس مهاري شامل قبلي وبعدي',
            ].map((label, i) => (
              <div
                key={i}
                className="flex items-center justify-center rounded-xl px-4 py-2.5"
                style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)' }}
              >
                <span className="text-white/85">{label}</span>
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
              رحلة <span style={{ color: ACCENT }}>المعرفة بمهارات المستقبل</span>
            </h1>
            <p className="text-gray-500 text-sm mt-1">سيتم توجيهك تلقائياً حسب دورك في المنصة</p>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-800">
            <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${ACCENT}, ${ACCENT_LIGHT})` }} />

            <div className="p-8">
              <div className="flex items-center gap-4 mb-8">
                <div
                  className="w-14 h-14 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: `${ACCENT}18` }}
                >
                  <Sparkles className="h-7 w-7" style={{ color: ACCENT }} />
                </div>
                <div className="text-right">
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white">تسجيل الدخول</h2>
                  <p className="text-sm text-gray-500">أدخل بياناتك للوصول إلى المنصة</p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">البريد الإلكتروني</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 18, height: 18 }} />
                    <input
                      type="email"
                      placeholder="example@futureskills.sa"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setErrors({ ...errors, email: undefined }); }}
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
                      onChange={(e) => { setPassword(e.target.value); setErrors({ ...errors, password: undefined }); }}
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

              <div className="mt-5 pt-5 border-t border-gray-100 dark:border-gray-800">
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
