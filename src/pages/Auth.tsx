/**
 * PR #9: Migrated to Laravel API - Supabase calls removed.
 */
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EgyptianPhoneInput } from '@/components/forms/EgyptianPhoneInput';
import { useAuth } from '@/contexts/AuthContext';
import { ArrowLeft, Mail, Lock, User, Eye, EyeOff, Loader2, Phone, Shield, LogIn } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { z } from 'zod';
import { ValidationError } from '@/utils/ValidationError';

const BRAND = {
  logo: '/assets/brand/logos/logo-full-horizontal.png',
  heroBg: '/assets/brand/backgrounds/skyline.jpg',
} as const;

const NAV_LINKS = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/#about' },
  { label: 'Services', href: '/#services' },
  { label: 'Why Us', href: '/#why' },
  { label: 'Contact', href: '/#contact' },
];

const emailSchema = z.string().email('Please enter a valid email address');
const passwordSchema = z.string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, 'Password must contain uppercase, lowercase, number, and special character');
const otpSchema = z.string().regex(/^[0-9]{6}$/, 'OTP must be exactly 6 digits');

type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';

const AuthPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile, signIn, signUp, resetPassword, resetPasswordWithOtp } = useAuth();
  
  const [mode, setMode] = useState<AuthMode>((searchParams.get('mode') as AuthMode) || 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpExpiresAt, setOtpExpiresAt] = useState<Date | null>(null);
  const [otpCountdown, setOtpCountdown] = useState<number>(0);
  const [errors, setErrors] = useState<{ email?: string; password?: string; confirmPassword?: string; phone?: string; otp?: string; name?: string }>({});
  const [submitted, setSubmitted] = useState(false);


  // OTP countdown timer
  useEffect(() => {
    if (!otpExpiresAt || !otpSent) return;

    const updateCountdown = () => {
      const now = new Date();
      const diff = Math.max(0, Math.floor((otpExpiresAt.getTime() - now.getTime()) / 1000));
      setOtpCountdown(diff);

      if (diff === 0) {
        setOtpExpiresAt(null);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);

    return () => clearInterval(interval);
  }, [otpExpiresAt, otpSent]);

  // Format countdown timer
  const formatCountdown = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Redirect after phone verification (handled in VerifyPhone.tsx)
  // Redirect after login is handled in handleSubmit based on backend response

  const validateForm = () => {
    const newErrors: typeof errors = {};
    
    try {
      emailSchema.parse(email);
    } catch (e) {
      if (e instanceof z.ZodError) {
        newErrors.email = e.errors[0].message;
      }
    }

    if (mode === 'signup') {
      // Validate Egyptian phone number
      if (!phoneNumber.trim()) {
        newErrors.phone = 'Phone number is required';
      } else {
        // Egyptian phone validation: +201XXXXXXXXX or 01XXXXXXXXX
        const egyptianPhoneRegex = /^(?:\+20|0)?1[0125][0-9]{8}$/;
        if (!egyptianPhoneRegex.test(phoneNumber)) {
          newErrors.phone = 'Only Egyptian phone numbers are supported.';
        }
      }
    }

    if (mode === 'reset') {
      // Validate OTP
      try {
        otpSchema.parse(otp);
      } catch (e) {
        if (e instanceof z.ZodError) {
          newErrors.otp = e.errors[0].message;
        }
      }

      // Validate password
      try {
        passwordSchema.parse(password);
      } catch (e) {
        if (e instanceof z.ZodError) {
          newErrors.password = e.errors[0].message;
        }
      }

      // Check password confirmation
      if (password !== confirmPassword) {
        newErrors.confirmPassword = 'Passwords do not match';
      }
    } else if (mode !== 'forgot') {
      // For login/signup, validate password (lenient for login)
      if (mode === 'signup') {
        try {
          passwordSchema.parse(password);
        } catch (e) {
          if (e instanceof z.ZodError) {
            newErrors.password = e.errors[0].message;
          }
        }
      } else {
        // Login: just check minimum length
        if (password.length < 6) {
          newErrors.password = 'Password must be at least 6 characters';
        }
      }

      if (mode === 'signup' && password !== confirmPassword) {
        newErrors.confirmPassword = 'Passwords do not match';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    
    if (!validateForm()) return;
    
    setLoading(true);
    // Clear previous errors
    setErrors({});

    try {
      if (mode === 'login') {
        const { error, profileCompletion } = await signIn(email, password);
        if (error) {
          // Handle validation errors - map to form fields
          if (error instanceof ValidationError) {
            const fieldErrors: typeof errors = {};
            if (error.validationErrors.email) fieldErrors.email = error.validationErrors.email;
            if (error.validationErrors.password) fieldErrors.password = error.validationErrors.password;
            setErrors(fieldErrors);
            // Scroll to first error
            const firstErrorField = document.querySelector('[aria-invalid="true"]') as HTMLElement;
            firstErrorField?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            // Non-validation errors (500, network, etc.) - show toast
            toast({
              title: 'Login failed',
              description: error.message.includes('Invalid') || error.message.includes('credentials')
                ? 'Invalid email or password. Please try again.'
                : error.message,
              variant: 'destructive',
            });
          }
        } else {
          // Login successful
          // signIn already calls reloadSession(), but context state updates are async
          // Let route guards handle redirect after reloadSession completes
          // Route guards check role FIRST before onboarding, so admins/providers won't be redirected to onboarding
          const tutorialCompleted = localStorage.getItem('app_tutorial_completed');
          if (!tutorialCompleted) {
            localStorage.setItem('app_tutorial_pending', 'true');
          }
          
          // Don't do immediate redirect - route guards will handle it correctly
          // This prevents admins/providers from being incorrectly redirected to onboarding
          // Route guards (HomeRouteGuard, AuthRouteGuard) check role FIRST
          // They will redirect after reloadSession() completes and user context is updated
        }
      } else if (mode === 'signup') {
        // PhoneInput already returns E.164 format, use it directly
        // Set flag BEFORE signup to prevent auto-redirect
        sessionStorage.setItem('pending_phone_verification', 'true');
        sessionStorage.setItem('pending_phone_number', phoneNumber);
        
        const { error } = await signUp(email, password, fullName, phoneNumber);
        if (error) {
          // Clear flags on error
          sessionStorage.removeItem('pending_phone_verification');
          sessionStorage.removeItem('pending_phone_number');
          
          // Handle validation errors - map to form fields
          if (error instanceof ValidationError) {
            const fieldErrors: typeof errors = {};
            if (error.validationErrors.name) fieldErrors.name = error.validationErrors.name;
            if (error.validationErrors.email) fieldErrors.email = error.validationErrors.email;
            if (error.validationErrors.password) fieldErrors.password = error.validationErrors.password;
            if (error.validationErrors.password_confirmation) fieldErrors.confirmPassword = error.validationErrors.password_confirmation;
            if (error.validationErrors.phone) fieldErrors.phone = error.validationErrors.phone;
            setErrors(fieldErrors);
            // Scroll to first error
            const firstErrorField = document.querySelector('[aria-invalid="true"]') as HTMLElement;
            firstErrorField?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            // Non-validation errors - show toast
            toast({
              title: error.message.includes('already registered') ? 'Account exists' : 'Sign up failed',
              description: error.message.includes('already registered')
                ? 'This email is already registered. Please log in instead.'
                : error.message,
              variant: 'destructive',
            });
          }
        } else {
          // Save email for verification
          sessionStorage.setItem('pending_verification_email', email);
          
          toast({
            title: 'Account created!',
            description: 'Please check your email for verification code.',
          });
          // Navigate to phone verification (actually email OTP verification)
          navigate('/verify-phone');
        }
      } else if (mode === 'forgot') {
        const { error } = await resetPassword(email);
        if (error) {
          // Handle validation errors - map to form fields
          if (error instanceof ValidationError) {
            const fieldErrors: typeof errors = {};
            if (error.validationErrors.email) fieldErrors.email = error.validationErrors.email;
            setErrors(fieldErrors);
            // Scroll to first error
            const firstErrorField = document.querySelector('[aria-invalid="true"]') as HTMLElement;
            firstErrorField?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            // Non-validation errors - show toast
            toast({
              title: 'Error',
              description: error.message,
              variant: 'destructive',
            });
          }
        } else {
          toast({
            title: 'Check your email',
            description: 'If the email exists, a reset code has been sent.',
          });
          // Switch to reset mode with email prefilled
          setOtpSent(true);
          setOtpExpiresAt(new Date(Date.now() + 10 * 60 * 1000)); // 10 minutes
          setMode('reset');
        }
      } else if (mode === 'reset') {
        const { error } = await resetPasswordWithOtp(email, otp, password, confirmPassword);
        if (error) {
          // Handle validation errors - map to form fields
          if (error instanceof ValidationError) {
            const fieldErrors: typeof errors = {};
            if (error.validationErrors.email) fieldErrors.email = error.validationErrors.email;
            if (error.validationErrors.otp) fieldErrors.otp = error.validationErrors.otp;
            if (error.validationErrors.password) fieldErrors.password = error.validationErrors.password;
            if (error.validationErrors.password_confirmation) fieldErrors.confirmPassword = error.validationErrors.password_confirmation;
            setErrors(fieldErrors);
            // Scroll to first error
            const firstErrorField = document.querySelector('[aria-invalid="true"]') as HTMLElement;
            firstErrorField?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            // Non-validation errors - show toast
            toast({
              title: 'Error',
              description: error.message,
              variant: 'destructive',
            });
          }
        } else {
          toast({
            title: 'Password reset successful!',
            description: 'You can now login with your new password.',
          });
          // Clear OTP state and redirect to login
          setOtp('');
          setOtpSent(false);
          setOtpExpiresAt(null);
          setPassword('');
          setConfirmPassword('');
          setMode('login');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  // Show loading while checking role after login
  if (checkingRole) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* ── Site Header (matches Landing) ── */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center">
            <img
              src={BRAND.logo}
              alt="Rigid Engineering Consultants"
              className="h-9 w-auto"
            />
          </Link>

          <nav className="hidden items-center gap-7 md:flex">
            {NAV_LINKS.map(link => (
              <Link
                key={link.href}
                to={link.href}
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/auth">Employee</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/admin/login">
                <LogIn className="mr-2 h-4 w-4" />
                Sign in
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* ── Hero banner with bg image ── */}
      <section
        className="relative h-48 w-full bg-cover bg-center sm:h-56 md:h-64"
        style={{ backgroundImage: `url(${BRAND.heroBg})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-primary/90 via-primary/70 to-primary/30" />
        <div className="relative mx-auto flex h-full max-w-7xl items-center px-4 sm:px-6 lg:px-8">
          <div className="text-primary-foreground">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {mode === 'login' && 'Welcome back'}
              {mode === 'signup' && 'Create your account'}
              {mode === 'forgot' && 'Reset password'}
              {mode === 'reset' && 'Enter reset code'}
            </h1>
            <p className="mt-2 text-base opacity-90 sm:text-lg">
              {mode === 'login' && 'Sign in to continue your journey'}
              {mode === 'signup' && 'Join thousands discovering new experiences'}
              {mode === 'forgot' && 'We\'ll send you a reset code via email'}
              {mode === 'reset' && 'Enter the 6-digit code we sent to your email'}
            </p>
          </div>
        </div>
      </section>

      {/* ── Form section ── */}
      <main className="flex-1">
        <div className="mx-auto max-w-md px-4 py-10 sm:px-6 lg:px-8">
          {mode !== 'login' && (
            <button
              onClick={() => setMode('login')}
              className="mb-6 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to sign in
            </button>
          )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-sm font-medium mb-2">Full name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Your name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-12 pl-10"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-2">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrors({ ...errors, email: undefined });
                }}
                disabled={mode === 'reset'}
                className={`h-12 pl-10 ${submitted && errors.email ? 'border-destructive' : ''} ${mode === 'reset' ? 'bg-muted cursor-not-allowed' : ''}`}
                aria-invalid={submitted && !!errors.email}
                aria-describedby={submitted && errors.email ? 'email-error' : undefined}
              />
            </div>
            {submitted && errors.email && (
              <p id="email-error" className="text-sm font-medium text-destructive mt-1">{errors.email}</p>
            )}
          </div>

          {mode === 'reset' && (
            <>
              <div>
                <label className="block text-sm font-medium mb-2">Reset Code</label>
                <div className="relative">
                  <Shield className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    type="text"
                    inputMode="numeric"
                    placeholder="123456"
                    value={otp}
                    maxLength={6}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setOtp(value);
                      setErrors({ ...errors, otp: undefined });
                    }}
                    className={`h-12 pl-10 text-center text-2xl tracking-widest font-mono ${errors.otp ? 'border-destructive' : ''}`}
                  />
                </div>
                {submitted && errors.otp && (
                  <p id="otp-error" className="text-sm font-medium text-destructive mt-1">{errors.otp}</p>
                )}
                {otpSent && otpCountdown > 0 && (
                  <p className="text-sm text-muted-foreground mt-1">
                    Code expires in {formatCountdown(otpCountdown)}
                  </p>
                )}
                {otpSent && otpCountdown === 0 && (
                  <p className="text-sm text-destructive mt-1">
                    Code expired. Please request a new one.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrors({ ...errors, password: undefined });
                    }}
                    className={`h-12 pl-10 pr-10 ${errors.password ? 'border-destructive' : ''}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                {submitted && errors.password && (
                  <p id="password-error" className="text-sm font-medium text-destructive mt-1">{errors.password}</p>
                )}
                <p className="text-xs text-muted-foreground mt-1">
                  Must contain uppercase, lowercase, number, and special character
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Confirm Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setErrors({ ...errors, confirmPassword: undefined });
                    }}
                    className={`h-12 pl-10 ${errors.confirmPassword ? 'border-destructive' : ''}`}
                  />
                </div>
                {submitted && errors.confirmPassword && (
                  <p id="confirmPassword-error" className="text-sm font-medium text-destructive mt-1">{errors.confirmPassword}</p>
                )}
              </div>

              {otpCountdown === 0 && otpSent && (
                <button
                  type="button"
                  onClick={async () => {
                    setLoading(true);
                    const { error } = await resetPassword(email);
                    setLoading(false);
                    if (error) {
                      toast({
                        title: 'Error',
                        description: error.message,
                        variant: 'destructive',
                      });
                    } else {
                      toast({
                        title: 'Code sent',
                        description: 'A new code has been sent to your email.',
                      });
                      setOtpExpiresAt(new Date(Date.now() + 10 * 60 * 1000));
                      setOtp('');
                    }
                  }}
                  className="text-sm text-primary font-medium"
                >
                  Resend code
                </button>
              )}
            </>
          )}

          {mode === 'signup' && (
            <EgyptianPhoneInput
              value={phoneNumber}
              onChange={(value) => {
                setPhoneNumber(value);
                setErrors((prev) => ({ ...prev, phone: undefined }));
              }}
              onBlur={() => {
                if (submitted && mode === 'signup') {
                  validateForm();
                }
              }}
              error={submitted ? errors.phone : undefined}
              label="Phone number"
              required
              id="phone"
              className="w-full"
            />
          )}

          {mode !== 'forgot' && (
            <div>
              <label className="block text-sm font-medium mb-2">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrors({ ...errors, password: undefined });
                  }}
                  className={`h-12 pl-10 pr-10 ${errors.password ? 'border-destructive' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-sm text-destructive mt-1">{errors.password}</p>
              )}
            </div>
          )}

          {mode === 'signup' && (
            <div>
              <label className="block text-sm font-medium mb-2">Confirm password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setErrors({ ...errors, confirmPassword: undefined });
                  }}
                  className={`h-12 pl-10 ${errors.confirmPassword ? 'border-destructive' : ''}`}
                />
              </div>
              {errors.confirmPassword && (
                <p className="text-sm text-destructive mt-1">{errors.confirmPassword}</p>
              )}
            </div>
          )}

          {mode === 'login' && (
            <button
              type="button"
              onClick={() => setMode('forgot')}
              className="text-sm text-primary font-medium"
            >
              Forgot password?
            </button>
          )}

          <Button className="w-full" size="lg" type="submit" disabled={loading || (mode === 'reset' && otpCountdown === 0 && otpSent)}>
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {mode === 'login' && 'Sign in'}
            {mode === 'signup' && 'Create account'}
            {mode === 'forgot' && 'Send reset code'}
            {mode === 'reset' && 'Reset password'}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground mt-8">
          {mode === 'login' ? (
            <>
              New here?{' '}
              <button onClick={() => setMode('signup')} className="text-primary font-medium">
                Create an account
              </button>
            </>
          ) : mode === 'signup' ? (
            <>
              Already have an account?{' '}
              <button onClick={() => setMode('login')} className="text-primary font-medium">
                Sign in
              </button>
            </>
          ) : mode === 'forgot' ? (
            <>
              Remember your password?{' '}
              <button onClick={() => setMode('login')} className="text-primary font-medium">
                Sign in
              </button>
            </>
          ) : (
            <>
              Didn't receive code?{' '}
              <button
                onClick={async () => {
                  setLoading(true);
                  const { error } = await resetPassword(email);
                  setLoading(false);
                  if (error) {
                    toast({
                      title: 'Error',
                      description: error.message,
                      variant: 'destructive',
                    });
                  } else {
                    toast({
                      title: 'Code sent',
                      description: 'A new code has been sent to your email.',
                    });
                    setOtpExpiresAt(new Date(Date.now() + 10 * 60 * 1000));
                    setOtp('');
                  }
                }}
                className="text-primary font-medium"
                disabled={loading}
              >
                Resend code
              </button>
              {' or '}
              <button onClick={() => {
                setMode('login');
                setOtp('');
                setOtpSent(false);
                setOtpExpiresAt(null);
              }} className="text-primary font-medium">
                Back to login
              </button>
            </>
          )}
        </p>
        </div>
      </main>

      {/* ── Site Footer (matches Landing) ── */}
      <footer className="border-t border-border/60 bg-card py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-6 sm:flex-row">
            <img
              src={BRAND.logo}
              alt="Rigid Engineering Consultants"
              className="h-8 w-auto"
            />

            <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
              {NAV_LINKS.map(link => (
                <Link
                  key={link.href}
                  to={link.href}
                  className="transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <p className="text-xs text-muted-foreground">
              &copy; {new Date().getFullYear()} Rigid. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default AuthPage;
