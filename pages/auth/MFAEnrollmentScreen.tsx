// ===========================================
// MFA Enrollment Screen - Healthcare App
// ===========================================
// Enroll phone number for two-factor authentication

import React, { useState, useEffect } from 'react';
import { 
  Shield, 
  Smartphone, 
  Loader2, 
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Phone,
  Lock,
  RefreshCw
} from 'lucide-react';
import { 
  initRecaptcha,
  startMFAEnrollment,
  completeMFAEnrollment,
  clearRecaptcha,
  reauthenticateWithGoogle
} from '../../services/firebase';
import { useAuth } from '../../contexts/AuthContext';

interface MFAEnrollmentScreenProps {
  onComplete: () => void;
  onSkip?: () => void;
}

type Step = 'phone' | 'otp' | 'reauth';

const MFAEnrollmentScreen: React.FC<MFAEnrollmentScreenProps> = ({ 
  onComplete,
  onSkip
}) => {
  const { user, setAuthState, setPendingMFAEnrollment, refreshUserProfile } = useAuth();
  
  const [step, setStep] = useState<Step>('phone');
  const [phoneNumber, setPhoneNumber] = useState('+91');
  const [otpCode, setOtpCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [recaptchaReady, setRecaptchaReady] = useState(false);

  // Initialize reCAPTCHA on mount
  useEffect(() => {
    const initReCaptcha = () => {
      try {
        initRecaptcha('recaptcha-container-enrollment');
        setRecaptchaReady(true);
      } catch (err) {
        console.error('Failed to init reCAPTCHA:', err);
      }
    };

    // Small delay to ensure DOM is ready
    const timer = setTimeout(initReCaptcha, 500);

    return () => {
      clearTimeout(timer);
      clearRecaptcha();
    };
  }, []);

  // Countdown timer for resend OTP
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  // Format phone number as user types
  const handlePhoneChange = (value: string) => {
    // Keep only digits and +
    const cleaned = value.replace(/[^\d+]/g, '');
    
    // Ensure it starts with +
    if (!cleaned.startsWith('+')) {
      setPhoneNumber('+' + cleaned);
    } else {
      setPhoneNumber(cleaned);
    }
    
    setError(null);
  };

  // Validate phone number
  const isValidPhone = () => {
    // Basic validation: at least 10 digits after country code
    const digits = phoneNumber.replace(/\D/g, '');
    return digits.length >= 10;
  };

  // Send OTP
  const handleSendOTP = async () => {
    if (!isValidPhone()) {
      setError('Please enter a valid phone number with country code');
      return;
    }

    if (!recaptchaReady) {
      setError('Security check not ready. Please wait...');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await startMFAEnrollment(phoneNumber);
      setStep('otp');
      setCountdown(60);
    } catch (err: any) {
      console.error('Send OTP error:', err);
      
      // Check if re-authentication is needed
      if (err.code === 'auth/requires-recent-login') {
        setStep('reauth');
        setError(null);
      } else {
        // Check if this is a reCAPTCHA already rendered error - just retry
        if (err.message?.includes('already been rendered')) {
          setError('Security check issue. Please try again.');
        } else {
          setError(getErrorMessage(err.code));
        }
        
        // Re-initialize reCAPTCHA on error (clearRecaptcha already clears DOM)
        setTimeout(() => {
          try {
            initRecaptcha('recaptcha-container-enrollment');
            setRecaptchaReady(true);
          } catch (e) {
            console.error('Failed to reinit reCAPTCHA:', e);
          }
        }, 1000);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Handle re-authentication
  const handleReauthenticate = async () => {
    setIsLoading(true);
    setError(null);

    try {
      await reauthenticateWithGoogle();
      setStep('phone');
      
      // Re-init reCAPTCHA after reauth (initRecaptcha already handles clearing)
      setTimeout(() => {
        try {
          initRecaptcha('recaptcha-container-enrollment');
          setRecaptchaReady(true);
        } catch (e) {
          console.error('Failed to reinit reCAPTCHA:', e);
        }
      }, 500);
    } catch (err: any) {
      console.error('Reauth error:', err);
      setError('Re-authentication failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Verify OTP and complete enrollment
  const handleVerifyOTP = async () => {
    if (otpCode.length !== 6) {
      setError('Please enter the 6-digit code');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await completeMFAEnrollment(otpCode, 'Phone');
      
      setSuccess(true);
      setPendingMFAEnrollment(false);
      setAuthState('authenticated');
      
      // Refresh user profile
      await refreshUserProfile();
      
      // Wait a moment then proceed
      setTimeout(() => {
        onComplete();
      }, 1500);
    } catch (err: any) {
      console.error('Verify OTP error:', err);
      setError(getErrorMessage(err.code));
      setOtpCode('');
    } finally {
      setIsLoading(false);
    }
  };

  // Resend OTP
  const handleResendOTP = async () => {
    if (countdown > 0) return;
    
    setIsLoading(true);
    setError(null);

    try {
      // Re-initialize reCAPTCHA
      clearRecaptcha();
      initRecaptcha('recaptcha-container-enrollment');
      
      await startMFAEnrollment(phoneNumber);
      setCountdown(60);
    } catch (err: any) {
      console.error('Resend OTP error:', err);
      setError(getErrorMessage(err.code));
    } finally {
      setIsLoading(false);
    }
  };

  // Get user-friendly error message
  const getErrorMessage = (errorCode: string): string => {
    switch (errorCode) {
      case 'auth/invalid-phone-number':
        return 'Invalid phone number. Please include country code (e.g., +91).';
      case 'auth/invalid-verification-code':
        return 'Invalid code. Please check and try again.';
      case 'auth/code-expired':
        return 'Code expired. Please request a new one.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please try again in a few minutes.';
      case 'auth/quota-exceeded':
        return 'SMS quota exceeded. Please try again later.';
      case 'auth/captcha-check-failed':
        return 'Security check failed. Please refresh and try again.';
      case 'auth/missing-phone-number':
        return 'Please enter your phone number.';
      case 'auth/unverified-email':
        return 'Please verify your email first.';
      default:
        return 'An error occurred. Please try again.';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-teal-50 to-white flex flex-col">
      {/* Hidden reCAPTCHA container */}
      <div id="recaptcha-container-enrollment"></div>

      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="w-20 h-20 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-xl shadow-amber-200">
            <Shield size={40} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">
            Secure Your Account
          </h1>
          <p className="text-slate-500">
            Add two-factor authentication for extra security
          </p>
        </div>

        {/* Progress Indicator */}
        <div className="flex items-center gap-2 mb-8">
          <div className={`w-3 h-3 rounded-full ${step === 'phone' ? 'bg-teal-500' : 'bg-teal-500'}`}></div>
          <div className={`w-12 h-1 rounded ${step === 'otp' ? 'bg-teal-500' : 'bg-slate-200'}`}></div>
          <div className={`w-3 h-3 rounded-full ${step === 'otp' ? 'bg-teal-500' : 'bg-slate-200'}`}></div>
        </div>

        {/* Main Card */}
        <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl shadow-slate-200/50 p-6 border border-slate-100">
          
          {/* User Info */}
          {user && (
            <div className="flex items-center gap-3 mb-6 p-3 bg-slate-50 rounded-xl">
              {user.photoURL ? (
                <img 
                  src={user.photoURL} 
                  alt="Profile" 
                  className="w-10 h-10 rounded-full"
                />
              ) : (
                <div className="w-10 h-10 bg-teal-100 rounded-full flex items-center justify-center">
                  <span className="text-teal-600 font-bold">
                    {user.displayName?.charAt(0) || user.email?.charAt(0)}
                  </span>
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-slate-900 truncate">{user.displayName}</p>
                <p className="text-sm text-slate-500 truncate">{user.email}</p>
              </div>
            </div>
          )}

          {/* Step: Phone Number */}
          {step === 'phone' && (
            <>
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-teal-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Smartphone size={32} className="text-teal-600" />
                </div>
                <h2 className="text-lg font-bold text-slate-900 mb-1">
                  Enter Your Phone Number
                </h2>
                <p className="text-sm text-slate-500">
                  We'll send a verification code via SMS
                </p>
              </div>

              {/* Error Message */}
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl flex items-start gap-2">
                  <AlertCircle className="text-red-500 flex-shrink-0 mt-0.5" size={18} />
                  <p className="text-red-700 text-sm">{error}</p>
                </div>
              )}

              {/* Phone Input */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full pl-12 pr-4 py-4 border-2 border-slate-200 rounded-xl focus:border-teal-500 focus:ring-0 outline-none text-lg font-medium"
                    autoFocus
                  />
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  Include country code (e.g., +91 for India)
                </p>
              </div>

              {/* Send OTP Button */}
              <button
                onClick={handleSendOTP}
                disabled={isLoading || !isValidPhone()}
                className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl py-4 font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    <span>Sending Code...</span>
                  </>
                ) : (
                  <>
                    <span>Send Verification Code</span>
                    <ArrowRight size={20} />
                  </>
                )}
              </button>
            </>
          )}

          {/* Step: OTP Verification */}
          {step === 'otp' && (
            <>
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Lock size={32} className="text-emerald-600" />
                </div>
                <h2 className="text-lg font-bold text-slate-900 mb-1">
                  Enter Verification Code
                </h2>
                <p className="text-sm text-slate-500">
                  Sent to <span className="font-medium text-slate-700">{phoneNumber}</span>
                </p>
              </div>

              {/* Error Message */}
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl flex items-start gap-2">
                  <AlertCircle className="text-red-500 flex-shrink-0 mt-0.5" size={18} />
                  <p className="text-red-700 text-sm">{error}</p>
                </div>
              )}

              {/* Success Message */}
              {success && (
                <div className="mb-4 p-3 bg-emerald-50 border border-emerald-100 rounded-xl flex items-start gap-2">
                  <CheckCircle2 className="text-emerald-500 flex-shrink-0 mt-0.5" size={18} />
                  <p className="text-emerald-700 text-sm">
                    MFA enabled successfully! Redirecting...
                  </p>
                </div>
              )}

              {/* OTP Input */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  6-Digit Code
                </label>
                <input
                  type="text"
                  value={otpCode}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setOtpCode(val);
                    setError(null);
                  }}
                  placeholder="000000"
                  maxLength={6}
                  className="w-full text-center text-3xl font-bold tracking-[0.5em] py-4 border-2 border-slate-200 rounded-xl focus:border-teal-500 focus:ring-0 outline-none"
                  autoFocus
                />
              </div>

              {/* Verify Button */}
              <button
                onClick={handleVerifyOTP}
                disabled={isLoading || otpCode.length !== 6 || success}
                className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl py-4 font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed mb-4"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <Shield size={20} />
                    <span>Enable Two-Factor Auth</span>
                  </>
                )}
              </button>

              {/* Resend & Change Number */}
              <div className="flex items-center justify-between text-sm">
                <button
                  onClick={() => {
                    setStep('phone');
                    setOtpCode('');
                    setError(null);
                  }}
                  className="text-slate-500 hover:text-slate-700"
                >
                  Change number
                </button>
                
                <button
                  onClick={handleResendOTP}
                  disabled={countdown > 0 || isLoading}
                  className="text-teal-600 hover:text-teal-700 disabled:text-slate-400"
                >
                  {countdown > 0 ? `Resend in ${countdown}s` : 'Resend code'}
                </button>
              </div>
            </>
          )}

          {/* Step: Re-authentication Required */}
          {step === 'reauth' && (
            <>
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <RefreshCw size={32} className="text-amber-600" />
                </div>
                <h2 className="text-lg font-bold text-slate-900 mb-1">
                  Session Expired
                </h2>
                <p className="text-sm text-slate-500">
                  For security, please sign in again to enable MFA
                </p>
              </div>

              {/* Error Message */}
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl flex items-start gap-2">
                  <AlertCircle className="text-red-500 flex-shrink-0 mt-0.5" size={18} />
                  <p className="text-red-700 text-sm">{error}</p>
                </div>
              )}

              {/* Info Box */}
              <div className="mb-6 p-4 bg-amber-50 border border-amber-100 rounded-xl">
                <p className="text-sm text-amber-800">
                  <strong>Why is this needed?</strong><br />
                  Firebase requires a recent sign-in to add two-factor authentication. 
                  This extra step helps protect your account from unauthorized changes.
                </p>
              </div>

              {/* Re-authenticate Button */}
              <button
                onClick={handleReauthenticate}
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl py-4 font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw size={20} />
                    <span>Sign In Again with Google</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>

        {/* Why MFA Info */}
        <div className="mt-8 max-w-sm text-center">
          <h3 className="font-semibold text-slate-800 mb-2">Why is this required?</h3>
          <p className="text-sm text-slate-500">
            Healthcare applications require additional security to protect your 
            sensitive medical information. Two-factor authentication ensures only 
            you can access your health records.
          </p>
        </div>
      </div>
    </div>
  );
};

export default MFAEnrollmentScreen;
