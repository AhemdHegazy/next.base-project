import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { useAuth } from '@/contexts/AuthContext';
import { ArrowLeft, Loader2, Phone, CheckCircle2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { getOnboardingState } from '@/utils/onboardingState';
import { laravelPost } from '@/integrations/laravel/client';

const VerifyPhonePage = () => {
  const navigate = useNavigate();
  const { user, profile, reloadSession } = useAuth();
  
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const [realOtp, setRealOtp] = useState<string | null>(null);
  
  // Get phone and email from session storage
  const phoneNumber = sessionStorage.getItem('pending_phone_number') || '';
  const userEmail = sessionStorage.getItem('pending_verification_email') || user?.email || '';

  // Get real OTP from session storage (set during registration in local env)
  useEffect(() => {
    const storedOtp = sessionStorage.getItem('pending_otp');
    if (storedOtp) {
      setRealOtp(storedOtp);
    }
  }, []);

  // Redirect if no pending verification
  useEffect(() => {
    const pendingVerification = sessionStorage.getItem('pending_phone_verification');
    if (!pendingVerification) {
      navigate('/auth');
    }
  }, [navigate]);

  // Countdown timer for resend
  useEffect(() => {
    if (countdown > 0 && !canResend) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    } else if (countdown === 0) {
      setCanResend(true);
    }
  }, [countdown, canResend]);

  const handleVerify = async () => {
    if (otp.length !== 6) {
      toast({
        title: 'Invalid code',
        description: 'Please enter the 6-digit verification code.',
        variant: 'destructive',
      });
      return;
    }

    if (!userEmail) {
      toast({
        title: 'Error',
        description: 'Email not found. Please register again.',
        variant: 'destructive',
      });
      navigate('/auth?mode=signup');
      return;
    }

    setLoading(true);

    try {
      // Verify OTP via API
      const response = await laravelPost('/auth/verify-otp', {
        email: userEmail,
        otp: otp,
      });

      // Clear verification flags
      sessionStorage.removeItem('pending_phone_verification');
      sessionStorage.removeItem('pending_phone_number');
      sessionStorage.removeItem('pending_otp');
      sessionStorage.removeItem('pending_verification_email');
      
      // Reload session to get updated onboarding status
      // This ensures we have the latest profile completion state
      await reloadSession();
      
      toast({
        title: 'Email verified!',
        description: 'Your email has been verified successfully.',
      });
      
      // After OTP verification, redirect to first onboarding step
      // Complete Profile Flow: Use onboarding state to determine correct next step
      // Authenticated users should start at Step 1 "What excites you?" (interests)
      // NOT at intro slides
      navigate('/onboarding', { replace: true });
      // The Onboarding component will use getOnboardingState to redirect to the correct step
    } catch (error: any) {
      console.error('OTP verification error:', error);
      toast({
        title: 'Invalid code',
        description: error.message || 'The verification code you entered is incorrect. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    
    try {
      // Demo - in production, this would trigger SMS sending
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      toast({
        title: 'Code sent!',
        description: 'A new verification code has been sent to your phone.',
      });
      
      setCountdown(60);
      setCanResend(false);
    } finally {
      setResending(false);
    }
  };

  const formatPhone = (phone: string) => {
    // Just show last 4 digits
    if (phone.length >= 4) {
      return `****${phone.slice(-4)}`;
    }
    return phone;
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="px-4 py-3">
        <button 
          onClick={() => {
            // Clear flags and go back
            sessionStorage.removeItem('pending_phone_verification');
            sessionStorage.removeItem('pending_phone_number');
            navigate('/auth');
          }} 
          className="p-2 -ml-2 hover:bg-muted rounded-full"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
      </header>

      <div className="px-8 py-6">
        {/* Icon */}
        <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-6">
          <Phone className="h-8 w-8 text-primary" />
        </div>

        <h1 className="text-2xl font-display font-bold mb-2">
          Verify your email
        </h1>
        <p className="text-muted-foreground mb-8">
          We sent a verification code to{' '}
          <span className="font-medium text-foreground">{userEmail || formatPhone(phoneNumber)}</span>
        </p>

        {/* OTP Input */}
        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium mb-4">Enter verification code</label>
            <InputOTP
              maxLength={6}
              value={otp}
              onChange={setOtp}
              className="gap-2 justify-center"
            >
              <InputOTPGroup className="gap-2">
                <InputOTPSlot index={0} className="w-12 h-14 text-lg" />
                <InputOTPSlot index={1} className="w-12 h-14 text-lg" />
                <InputOTPSlot index={2} className="w-12 h-14 text-lg" />
                <InputOTPSlot index={3} className="w-12 h-14 text-lg" />
                <InputOTPSlot index={4} className="w-12 h-14 text-lg" />
                <InputOTPSlot index={5} className="w-12 h-14 text-lg" />
              </InputOTPGroup>
            </InputOTP>
          </div>

          <Button 
            className="w-full" 
            size="lg" 
            onClick={handleVerify}
            disabled={loading || otp.length !== 6}
          >
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Verify email
          </Button>

          {/* Resend */}
          <div className="text-center">
            {canResend ? (
              <button
                onClick={handleResend}
                disabled={resending}
                className="text-sm text-primary font-medium"
              >
                {resending ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Sending...
                  </span>
                ) : (
                  'Resend code'
                )}
              </button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Resend code in <span className="font-medium">{countdown}s</span>
              </p>
            )}
          </div>

          {/* Demo hint - only show in local environment with real OTP */}
          {realOtp && import.meta.env.DEV && (
            <div className="bg-muted/50 rounded-lg p-4 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium">Demo Mode</p>
                <p className="text-sm text-muted-foreground">
                  Use code <span className="font-mono font-medium">{realOtp}</span> to verify your email.
                  <br />
                  <span className="text-xs">Check your email for the verification code.</span>
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VerifyPhonePage;
