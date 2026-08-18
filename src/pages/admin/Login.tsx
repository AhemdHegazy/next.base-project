import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getCurrentUser, logout } from '@/services/authService';
import { Mail, Lock, Eye, EyeOff, Loader2, Shield, Database, Settings2, UserCog, FlaskConical } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { toast } from 'sonner';
import { z } from 'zod';

const ACCENT = '#ef4444';
const PANEL_BG = 'linear-gradient(150deg, #0a0f1a 0%, #1a2236 45%, #1e293b 70%, #2d1f2f 100%)';

const IS_TEST_MODE = import.meta.env.VITE_TEST_MODE === 'true';
const TEST_EMAIL = import.meta.env.VITE_TEST_ADMIN_EMAIL ?? '';
const TEST_PASSWORD = import.meta.env.VITE_TEST_ADMIN_PASSWORD ?? '';

const emailSchema = z.string().email('يرجى إدخال بريد إلكتروني صحيح');
const passwordSchema = z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل');

export default function AdminLogin() {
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
    const checkAdminRole = async () => {
      if (!user) return;
      setCheckingRole(true);
      try {
        const { user: currentUser, error } = await getCurrentUser();
        if (error || !currentUser) throw new Error('Failed to get user data');
        const userRole = (currentUser as any).role as string;
        if (userRole === 'admin') {
          navigate('/admin');
        } else {
          toast.error('ليس لديك صلاحيات الوصول إلى لوحة المشرف');
          await logout();
        }
      } catch (error) {
        console.error('Error checking admin role:', error);
      } finally {
        setCheckingRole(false);
      }
    };
    checkAdminRole();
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
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0a0f1a' }}>
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin mx-auto" style={{ color: ACCENT }} />
          <p className="text-sm text-gray-400">جارٍ التحقق من الصلاحيات...</p>
        </div>
      </div>
    );
  }

  const features = [
    { icon: <UserCog className="h-4 w-4" />, label: 'إدارة كاملة للمستخدمين والصلاحيات' },
    { icon: <Database className="h-4 w-4" />, label: 'إشراف على بيانات المنصة' },
    { icon: <Settings2 className="h-4 w-4" />, label: 'لوحة تحكم شاملة للنظام' },
  ];

  return (
    <div dir="rtl" className="min-h-screen flex">
      {/* ── Decorative Panel (RIGHT in RTL) ── */}
      <div
        className="hidden lg:flex lg:w-[45%] relative flex-col items-center justify-center p-12 text-white overflow-hidden"
        style={{ background: PANEL_BG }}
      >
        {/* Grid pattern */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" xmlns="http://www.w3.org/2000/svg" style={{ opacity: 0.04 }}>
          <defs>
            <pattern id="grid-admin" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="white" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid-admin)" />
        </svg>

        {/* Red glow orb */}
        <div className="absolute top-1/4 left-1/2 w-72 h-72 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(239,68,68,0.12) 0%, transparent 70%)', transform: 'translate(-50%,-50%)' }} />

        {/* Decorative rings */}
        <div className="absolute -bottom-20 -right-20 w-80 h-80 rounded-full border pointer-events-none" style={{ borderColor: 'rgba(239,68,68,0.08)' }} />
        <div className="absolute -top-12 -left-12 w-56 h-56 rounded-full border pointer-events-none" style={{ borderColor: 'rgba(255,255,255,0.04)' }} />

        {/* Tilted accent rectangle */}
        <div className="absolute bottom-32 left-16 w-16 h-16 border pointer-events-none"
          style={{ borderColor: 'rgba(239,68,68,0.2)', borderRadius: '6px', transform: 'rotate(20deg)' }} />

        {/* Content */}
        <div className="relative z-10 text-center space-y-8 max-w-sm w-full">
          <img src="/branding/logo-w.png" alt="Future Skills" className="h-12 object-contain mx-auto opacity-90" />

          {/* Large shield emblem */}
          <div className="relative mx-auto w-28 h-28">
            <div className="absolute inset-0 rounded-3xl"
              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }} />
            <div className="absolute inset-2 rounded-2xl"
              style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.12)' }} />
            <div className="absolute inset-0 flex items-center justify-center">
              <Shield className="h-14 w-14" style={{ color: '#f87171' }} />
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-3xl font-bold leading-tight tracking-tight">منصة رحلة المؤثر</h2>
            <p className="text-base leading-relaxed font-light" style={{ color: 'rgba(255,255,255,0.5)' }}>
              نظام متكامل لإدارة التعلم — أشرف على المناطق والمدارس والميسرين والطلاب
            </p>
          </div>

          <div className="flex flex-col gap-2.5 text-sm">
            {features.map((item, i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl px-4 py-3 text-right"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                <span style={{ color: 'rgba(248,113,113,0.7)' }}>{item.icon}</span>
                <span className="flex-1" style={{ color: 'rgba(255,255,255,0.75)' }}>{item.label}</span>
              </div>
            ))}
          </div>

          {/* Divider line */}
          <div className="flex items-center gap-3 pt-2">
            <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
            <span className="text-xs uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.25)' }}>Restricted Access</span>
            <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
          </div>
        </div>
      </div>

      {/* ── Form Panel (LEFT in RTL) ── */}
      <div className="w-full lg:w-[55%] flex flex-col items-center justify-center min-h-screen bg-gray-50 dark:bg-[#0d1117] p-6 lg:p-12 relative">
        <div className="absolute top-4 left-4">
          <ThemeToggle />
        </div>

        {/* Mobile logo */}
        <div className="lg:hidden text-center mb-8">
          <img src="/branding/logo.png" alt="Future Skills" className="h-12 object-contain dark:hidden mx-auto" />
          <img src="/branding/logo-w.png" alt="Future Skills" className="h-12 object-contain hidden dark:block mx-auto" />
        </div>

        <div className="w-full max-w-[420px]">
          {/* Desktop header */}
          <div className="hidden lg:block text-right mb-8">
            <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: ACCENT }}>لوحة المشرف</p>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white leading-tight">
              رحلة المعرفة بمهارات المستقبل
            </h1>
            <p className="text-gray-400 text-sm mt-1">Influential Skills Journey — Admin Portal</p>
          </div>

          {/* Card */}
          <div className="bg-white dark:bg-[#161b22] rounded-2xl overflow-hidden"
            style={{ boxShadow: '0 0 0 1px rgba(0,0,0,0.06), 0 8px 32px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.04)' }}>

            {/* Top accent stripe */}
            <div className="h-1" style={{ background: `linear-gradient(90deg, #7f1d1d, ${ACCENT}, #fb923c)` }} />

            <div className="p-7">
              {/* Role header */}
              <div className="flex items-center gap-3.5 mb-7">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: `rgba(239,68,68,0.08)`, border: `1px solid rgba(239,68,68,0.15)` }}>
                  <Shield className="h-6 w-6" style={{ color: ACCENT }} />
                </div>
                <div className="text-right">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white">دخول المشرف</h2>
                  <p className="text-xs text-gray-400">أدخل بياناتك للوصول إلى لوحة التحكم</p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {IS_TEST_MODE && (
                  <button type="button"
                    onClick={() => { setEmail(TEST_EMAIL); setPassword(TEST_PASSWORD); setErrors({}); setFormError(''); }}
                    className="w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border transition-colors hover:opacity-80"
                    style={{ background: '#fef9c3', borderColor: '#fde047', color: '#713f12' }}>
                    <span className="flex items-center gap-1.5"><FlaskConical size={13} />وضع القياس — تعبئة بيانات تلقائية</span>
                    <span className="font-mono opacity-70 truncate max-w-[160px]">{TEST_EMAIL}</span>
                  </button>
                )}

                {/* Email field — RTL: icon on right */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5 text-right">
                    البريد الإلكتروني
                  </label>
                  <div className="relative">
                    <Mail className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 17, height: 17 }} />
                    <input
                      type="email"
                      placeholder="admin@example.com"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setErrors({ ...errors, email: undefined }); setFormError(''); }}
                      onFocus={(e) => { e.currentTarget.style.borderColor = ACCENT; e.currentTarget.style.boxShadow = `0 0 0 3px ${ACCENT}18`; }}
                      onBlur={(e) => { e.currentTarget.style.borderColor = ''; e.currentTarget.style.boxShadow = ''; }}
                      className="w-full h-11 pr-10 pl-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#0d1117] text-gray-900 dark:text-white placeholder:text-gray-400 text-sm outline-none transition-all text-right"
                      style={errors.email ? { borderColor: '#ef4444' } : {}}
                    />
                  </div>
                  {errors.email && <p className="text-xs text-red-500 mt-1 text-right">{errors.email}</p>}
                </div>

                {/* Password field — RTL: icon on right, eye on left */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5 text-right">
                    كلمة المرور
                  </label>
                  <div className="relative">
                    <Lock className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" style={{ width: 17, height: 17 }} />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); setErrors({ ...errors, password: undefined }); setFormError(''); }}
                      onFocus={(e) => { e.currentTarget.style.borderColor = ACCENT; e.currentTarget.style.boxShadow = `0 0 0 3px ${ACCENT}18`; }}
                      onBlur={(e) => { e.currentTarget.style.borderColor = ''; e.currentTarget.style.boxShadow = ''; }}
                      className="w-full h-11 pr-10 pl-10 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#0d1117] text-gray-900 dark:text-white placeholder:text-gray-400 text-sm outline-none transition-all text-right"
                      style={errors.password ? { borderColor: '#ef4444' } : {}}
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
                      {showPassword ? <EyeOff style={{ width: 17, height: 17 }} /> : <Eye style={{ width: 17, height: 17 }} />}
                    </button>
                  </div>
                  {errors.password && <p className="text-xs text-red-500 mt-1 text-right">{errors.password}</p>}
                  {formError && (
                    <div className="mt-2 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50">
                      <p className="text-xs text-red-600 dark:text-red-400 text-right">{formError}</p>
                    </div>
                  )}
                </div>

                <button type="submit" disabled={loading}
                  className="w-full h-11 rounded-xl text-white font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 mt-1"
                  style={{
                    background: loading ? `${ACCENT}90` : `linear-gradient(135deg, #7f1d1d 0%, ${ACCENT} 60%, #f97316 100%)`,
                    boxShadow: loading ? 'none' : `0 4px 16px ${ACCENT}35, inset 0 1px 0 rgba(255,255,255,0.1)`,
                  }}>
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {loading ? 'جاري الدخول...' : 'تسجيل الدخول'}
                </button>
              </form>

              <div className="mt-4 text-center">
                <button type="button" onClick={() => navigate('/admin/forgot-password')}
                  className="text-sm font-medium hover:underline transition-opacity hover:opacity-70"
                  style={{ color: ACCENT }}>
                  نسيت كلمة المرور؟
                </button>
              </div>

              <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-800">
                <p className="text-center text-xs text-gray-400">
                  منطقة مقيدة — تُسجَّل محاولات الوصول غير المصرح بها
                </p>
              </div>
            </div>
          </div>

          <p className="text-center text-xs text-gray-400 mt-5">
            © {new Date().getFullYear()} Future Skills. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
