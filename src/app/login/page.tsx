'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';
import { Smartphone, Mail, ArrowRight, RefreshCw, AlertCircle, Sparkles } from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';
import { sendRealBrevoOtp, verifyRealBrevoOtp } from '@/lib/client-auth';

export default function LoginPage() {
  const router = useRouter();
  const { triggerHaptic } = useTheme();

  const [channel, setChannel] = useState<'sms' | 'email'>('email');
  const [identifier, setIdentifier] = useState('');
  const [step, setStep] = useState<'input' | 'otp'>('input');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);

  // Timer states
  const [countdown, setCountdown] = useState(300); // 5 minutes validity
  const [resendCooldown, setResendCooldown] = useState(45);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Persistent Login Check: If already logged in, redirect straight to dashboard
  useEffect(() => {
    const storedId = localStorage.getItem('splitpay_user_id');
    const storedProfile = localStorage.getItem('splitpay_user_profile');
    if (storedId && storedProfile) {
      router.push('/');
    }
  }, [router]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === 'otp') {
      timer = setInterval(() => {
        setCountdown((c) => (c > 0 ? c - 1 : 0));
        setResendCooldown((r) => (r > 0 ? r - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    const trimmed = identifier.trim().toLowerCase();
    if (!trimmed) {
      setErrorMsg(channel === 'sms' ? 'Please enter a 10-digit mobile number' : 'Please enter your email address');
      return;
    }

    if (channel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setErrorMsg('Please enter a valid email address (e.g. name@example.com)');
      return;
    }

    triggerHaptic(ImpactStyle.Medium);
    setIsLoading(true);

    try {
      const res = await sendRealBrevoOtp(trimmed, channel);

      if (!res.success) {
        throw new Error(res.error || 'Failed to dispatch verification code.');
      }

      setStep('otp');
      setCountdown(300);
      setResendCooldown(45);
      setOtpDigits(['', '', '', '', '', '']);

      if (res.devOtp) {
        setDevCodeHint(res.devOtp);
      } else {
        setDevCodeHint(null);
      }

      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 100);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error delivering verification code. Please check your address.');
      triggerHaptic(ImpactStyle.Heavy);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;

    const newDigits = [...otpDigits];
    newDigits[index] = value.slice(-1);
    setOtpDigits(newDigits);

    if (value && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }

    // Auto-submit when all 6 digits are entered
    const completeOtp = newDigits.join('');
    if (completeOtp.length === 6) {
      handleVerifyOtp(completeOtp);
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length > 0) {
      const newDigits = [...otpDigits];
      for (let i = 0; i < pasted.length; i++) {
        newDigits[i] = pasted[i];
      }
      setOtpDigits(newDigits);
      if (pasted.length === 6) {
        handleVerifyOtp(pasted);
      } else {
        otpInputRefs.current[pasted.length]?.focus();
      }
    }
  };

  const handleVerifyOtp = async (codeToVerify?: string) => {
    const otp = codeToVerify || otpDigits.join('');
    if (otp.length !== 6) {
      setErrorMsg('Please enter all 6 digits from your verification email');
      return;
    }

    triggerHaptic(ImpactStyle.Medium);
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const result = await verifyRealBrevoOtp(identifier.trim(), otp, channel);

      if (!result.success || !result.userId) {
        throw new Error(result.error || 'Verification code incorrect or expired.');
      }

      triggerHaptic(ImpactStyle.Heavy);

      // Persist user auth session
      localStorage.setItem('splitpay_user_id', result.userId);
      localStorage.setItem('splitpay_remember_me', 'true');

      if (result.hasProfile && result.profile) {
        // User has a completed profile -> Go directly to Home
        localStorage.setItem('splitpay_user_profile', JSON.stringify(result.profile));
        router.push('/');
      } else {
        // New user or incomplete profile -> Route directly to Onboarding to finish registering!
        localStorage.removeItem('splitpay_user_profile');
        router.push('/onboarding');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Verification error. Please check your code.');
      triggerHaptic(ImpactStyle.Heavy);
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-background selection:bg-accent/30">
      <div className="w-full max-w-md rounded-3xl bg-surface border border-border shadow-2xl p-6 sm:p-8 space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-1.5">
          <div className="w-14 h-14 rounded-2xl bg-accent text-white flex items-center justify-center mx-auto shadow-glow shadow-accent/20">
            <Sparkles className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-foreground">SplitPay</h1>
          <p className="text-xs text-muted">Next-Gen Cross-Platform Group &amp; UPI Ledger</p>
        </div>

        {/* Error Banners */}
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-danger-muted text-danger border border-danger/30 text-xs font-medium flex items-center gap-2 animate-fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Step 1: Identifier Input (Email or Phone) */}
        {step === 'input' && (
          <form onSubmit={handleSendOtp} className="space-y-5">
            {/* Dual Channel Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-surface-subtle border border-border text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(ImpactStyle.Light);
                  setChannel('email');
                  setErrorMsg(null);
                }}
                className={`py-2.5 rounded-xl flex items-center justify-center gap-2 transition-all ${
                  channel === 'email'
                    ? 'bg-surface shadow text-foreground'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                <Mail className="w-4 h-4 text-accent" />
                Email OTP
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(ImpactStyle.Light);
                  setChannel('sms');
                  setErrorMsg(null);
                }}
                className={`py-2.5 rounded-xl flex items-center justify-center gap-2 transition-all ${
                  channel === 'sms'
                    ? 'bg-surface shadow text-foreground'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                <Smartphone className="w-4 h-4 text-accent" />
                Phone SMS OTP
              </button>
            </div>

            {/* Input Field */}
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">
                {channel === 'email' ? 'Email Address' : 'Mobile Number (+91)'}
              </label>

              {channel === 'email' ? (
                <div className="flex items-center rounded-2xl border border-border bg-surface-subtle focus-within:ring-2 focus-within:ring-accent overflow-hidden">
                  <input
                    type="email"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-4 py-3 text-sm font-semibold bg-transparent border-0 focus:outline-none text-foreground placeholder-muted/60"
                    autoFocus
                  />
                </div>
              ) : (
                <div className="flex items-center rounded-2xl border border-border bg-surface-subtle focus-within:ring-2 focus-within:ring-accent overflow-hidden">
                  <span className="px-3.5 py-3 text-xs font-semibold text-muted bg-surface-elevated border-r border-border">
                    +91
                  </span>
                  <input
                    type="tel"
                    maxLength={10}
                    value={identifier.startsWith('+91') ? identifier.slice(3) : identifier}
                    onChange={(e) => setIdentifier(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 10-digit mobile number"
                    className="w-full px-3.5 py-3 text-sm font-semibold bg-transparent border-0 focus:outline-none text-foreground tracking-wider placeholder-muted/60"
                    autoFocus
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading || !identifier.trim()}
              className="w-full py-3.5 rounded-2xl bg-accent text-white text-xs font-bold shadow-md hover:opacity-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Sending Verification Code...
                </>
              ) : (
                <>
                  Continue <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* Step 2: 6-Digit Code Input */}
        {step === 'otp' && (
          <div className="space-y-5 animate-fade-in">
            <div className="text-center space-y-1">
              <span className="text-xs text-muted">
                Enter the 6-digit verification code sent to
              </span>
              <p className="text-sm font-bold font-mono text-foreground">{identifier}</p>
            </div>

            {/* 6 Individual Code Boxes */}
            <div className="flex justify-between gap-2">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  className="w-12 h-14 text-center text-xl font-bold font-mono rounded-2xl border border-border bg-surface-subtle text-foreground focus:outline-none focus:ring-2 focus:ring-accent transition-all"
                />
              ))}
            </div>

            {/* Expiry & Resend */}
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Expires in: {formatTime(countdown)}</span>
              {resendCooldown > 0 ? (
                <span>Resend in {resendCooldown}s</span>
              ) : (
                <button
                  type="button"
                  onClick={handleSendOtp}
                  className="text-accent font-bold hover:underline"
                >
                  Resend Code
                </button>
              )}
            </div>

            {/* Dev Fallback Quick-Fill */}
            {devCodeHint && (
              <div className="p-3 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-between text-xs animate-fade-in">
                <span className="text-muted font-medium">
                  Test Code: <strong className="text-accent font-mono text-sm tracking-wider">{devCodeHint}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(ImpactStyle.Light);
                    const digits = devCodeHint.split('').slice(0, 6);
                    setOtpDigits(digits);
                    handleVerifyOtp(devCodeHint);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-accent text-white font-bold text-[11px] shadow hover:opacity-90"
                >
                  Quick-Fill &rarr;
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(ImpactStyle.Light);
                  setStep('input');
                  setErrorMsg(null);
                }}
                className="flex-1 py-3 rounded-2xl border border-border bg-surface-subtle text-foreground text-xs font-bold hover:bg-surface-elevated transition-colors"
              >
                Change Address
              </button>

              <button
                type="button"
                onClick={() => handleVerifyOtp()}
                disabled={isLoading || otpDigits.join('').length !== 6}
                className="flex-1 py-3 rounded-2xl bg-accent text-white text-xs font-bold shadow-md hover:opacity-95 disabled:opacity-50 transition-opacity flex items-center justify-center gap-1.5"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Verifying...
                  </>
                ) : (
                  'Verify & Login'
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
