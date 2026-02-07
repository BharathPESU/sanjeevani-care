// ===========================================
// OTP Verification Screen - Healthcare App
// ===========================================
// Verify MFA code for returning users

import React, { useState, useEffect } from 'react';
import { 
  Shield, 
  Loader2, 
  AlertCircle,
  CheckCircle2,
  Lock,
  ArrowLeft,
  RefreshCw
} from 'lucide-react';
import { 
  initRecaptcha,
  sendMFAVerificationCode,
  completeMFAVerification,
  clearRecaptcha,
  logout
} from '../../services/firebase';
import { useAuth } from '../../contexts/AuthContext';

interface OTPVerificationScreenProps {
  mfaHints: any[];
  onComplete: () => void;
  onCancel: () => void;
}

const OTPVerificationScreen: React.FC<OTPVerificationScreenProps> = ({ 
  mfaHints,
  onComplete,
  onCancel
}) => {
  const { setAuthState, setPendingMFAVerification, refreshUserProfile } = useAuth();
  
  const [otpCode, setOtpCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const [isSendingOTP, setIsSendingOTP] = useState(false);

  // Initialize reCAPTCHA
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        initRecaptcha('recaptcha-container-verify');
      } catch (err) {
        console.error('Failed to init reCAPTCHA:', err);
      }
    }, 500);

    return () => {
      clearTimeout(timer);
      clearRecaptcha();
    };
  }, []);

  // Countdown timer
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  // Verify OTP
  const handleVerifyOTP = async () => {
    if (otpCode.length !== 6) {
      setError('Please enter the 6-digit code');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await completeMFAVerification(otpCode);
      
      setSuccess(true);
      setPendingMFAVerification(false);
      setAuthState('authenticated');
      
      // Refresh user profile
      await refreshUserProfile();
      
      // Wait then proceed
      setTimeout(() => {
        onComplete();
      }, 1000);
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

    setIsSendingOTP(true);
    setError(null);

    try {
      // Re-init reCAPTCHA
      clearRecaptcha();
      initRecaptcha('recaptcha-container-verify');
      
      await sendMFAVerificationCode(0);
      setCountdown(60);
    } catch (err: any) {
      console.error('Resend OTP error:', err);
      setError(getErrorMessage(err.code));
    } finally {
      setIsSendingOTP(false);
    }
  };

  // Cancel and go back to login
  const handleCancel = async () => {
    await logout();
    setPendingMFAVerification(false);
    setAuthState('unauthenticated');
    clearRecaptcha();
    onCancel();
  };

  // Get user-friendly error message
  const getErrorMessage = (errorCode: string): string => {
    switch (errorCode) {
      case 'auth/invalid-verification-code':
        return 'Invalid code. Please check and try again.';
      case 'auth/code-expired':
        return 'Code expired. Please request a new one.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please try again in a few minutes.';
      case 'auth/session-expired':
        return 'Session expired. Please sign in again.';
      default:
        return 'An error occurred. Please try again.';
    }
  };

  // Get masked phone number from hints
  const maskedPhone = mfaHints[0]?.phoneNumber || 'your phone';

  return (
    <div className="min-h-screen bg-gradient-to-b from-teal-50 to-white flex flex-col">
      {/* Hidden reCAPTCHA container */}
      <div id="recaptcha-container-verify"></div>

      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="w-20 h-20 bg-gradient-to-br from-teal-500 to-teal-600 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-xl shadow-teal-200">
            <Shield size={40} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">
            Verify Your Identity
          </h1>
          <p className="text-slate-500">
            Enter the code sent to {maskedPhone}
          </p>
        </div>

        {/* Main Card */}
        <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl shadow-slate-200/50 p-6 border border-slate-100">
          
          <div className="text-center mb-6">
            <div className="w-16 h-16 bg-teal-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Lock size={32} className="text-teal-600" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 mb-1">
              Two-Factor Authentication
            </h2>
            <p className="text-sm text-slate-500">
              A verification code was sent to your phone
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
                Verified successfully! Welcome back...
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
              disabled={success}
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
                <CheckCircle2 size={20} />
                <span>Verify & Continue</span>
              </>
            )}
          </button>

          {/* Resend Code */}
          <div className="text-center mb-4">
            <button
              onClick={handleResendOTP}
              disabled={countdown > 0 || isSendingOTP}
              className="inline-flex items-center gap-2 text-teal-600 hover:text-teal-700 disabled:text-slate-400 text-sm font-medium"
            >
              {isSendingOTP ? (
                <>
                  <Loader2 className="animate-spin" size={16} />
                  <span>Sending...</span>
                </>
              ) : countdown > 0 ? (
                <>
                  <RefreshCw size={16} />
                  <span>Resend code in {countdown}s</span>
                </>
              ) : (
                <>
                  <RefreshCw size={16} />
                  <span>Resend code</span>
                </>
              )}
            </button>
          </div>

          {/* Cancel Button */}
          <button
            onClick={handleCancel}
            className="w-full flex items-center justify-center gap-2 text-slate-500 hover:text-slate-700 py-3 font-medium transition-colors"
          >
            <ArrowLeft size={18} />
            <span>Back to login</span>
          </button>
        </div>

        {/* Security Note */}
        <div className="mt-8 max-w-sm text-center">
          <p className="text-sm text-slate-500">
            <Shield size={14} className="inline-block mr-1" />
            This additional step helps protect your sensitive health information
          </p>
        </div>
      </div>
    </div>
  );
};

export default OTPVerificationScreen;
