export interface SendOtpResult {
  success: boolean;
  message?: string;
  devOtp?: string;
  devFallback?: boolean;
  error?: string;
}

export interface VerifyOtpResult {
  success: boolean;
  userId?: string;
  hasProfile?: boolean;
  profile?: any;
  error?: string;
}

export function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    const isCapacitor = !!(window as any).Capacitor?.isNativePlatform?.();
    if (isCapacitor || (window.location.hostname === 'localhost' && window.location.port !== '3000')) {
      return 'http://10.130.0.240:3000';
    }
  }
  return '';
}

export async function sendRealBrevoOtp(
  identifier: string,
  channel: 'email' | 'sms' = 'email'
): Promise<SendOtpResult> {
  const trimmed = identifier.trim().toLowerCase();
  const baseUrl = getApiBaseUrl();

  try {
    const res = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: trimmed, channel }),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data.success) {
      const errMsg =
        data.error ||
        (data.errors
          ? Object.values(data.errors).flat().join(', ')
          : 'Failed to dispatch verification code. Please check your address.');
      return { success: false, error: errMsg };
    }

    return {
      success: true,
      message: data.message,
      devOtp: data.devOtp,
      devFallback: data.devFallback,
    };
  } catch (err: any) {
    console.error('[sendRealBrevoOtp Exception]', err);
    return {
      success: false,
      error: 'Cannot reach authentication server. Make sure your phone is on the same Wi-Fi network.',
    };
  }
}

export async function verifyRealBrevoOtp(
  identifier: string,
  enteredCode: string,
  channel: 'email' | 'sms' = 'email'
): Promise<VerifyOtpResult> {
  const trimmed = identifier.trim().toLowerCase();
  const baseUrl = getApiBaseUrl();

  try {
    const res = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: trimmed,
        otp: enteredCode.trim(),
        channel,
      }),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data.success) {
      return {
        success: false,
        error: data.error || 'Verification code incorrect or expired. Please request a new one.',
      };
    }

    return {
      success: true,
      userId: data.userId,
      hasProfile: Boolean(data.hasProfile),
      profile: data.profile || null,
    };
  } catch (err: any) {
    console.error('[verifyRealBrevoOtp Exception]', err);
    return {
      success: false,
      error: 'Network connection error during verification. Please try again.',
    };
  }
}
