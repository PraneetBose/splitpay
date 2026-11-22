import { createClient } from '@/lib/supabase/client';

async function sha256(message: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sendRealBrevoOtp(email: string): Promise<{ success: boolean; error?: string }> {
  const trimmed = email.trim().toLowerCase();
  const apiKey =
    process.env.NEXT_PUBLIC_BREVO_API_KEY ||
    process.env.BREVO_API_KEY ||
    '';

  // 1. Generate real random 6-digit cryptographic code
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  const code = (100000 + (array[0] % 900000)).toString();

  // 2. Hash and store in Supabase otps table
  const otpHash = await sha256(`salt:${code}:${trimmed}`);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  const supabase = createClient();

  // Invalidate any old unconsumed OTPs for this email
  await supabase
    .from('otps')
    .update({ consumed: true })
    .eq('identifier', trimmed)
    .eq('consumed', false);

  const { error: insertError } = await supabase.from('otps').insert({
    identifier: trimmed,
    channel: 'email',
    otp_hash: otpHash,
    attempts: 0,
    max_attempts: 3,
    expires_at: expiresAt,
    consumed: false,
  });

  if (insertError) {
    console.error('[Supabase OTP Insert Error]', insertError);
    return { success: false, error: 'Database service unavailable. Please retry.' };
  }

  // 3. Dispatch real email via Brevo REST API directly to user's inbox
  try {
    const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'SplitPay Security', email: 'praneetbose07@gmail.com' },
        to: [{ email: trimmed }],
        subject: `Your SplitPay Verification Code: ${code}`,
        htmlContent: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #0B0E14; color: #FFFFFF; padding: 32px; border-radius: 16px; max-width: 440px; margin: 0 auto;">
            <h1 style="color: #FFB800; font-size: 24px; font-weight: 900; margin: 0 0 12px 0;">SplitPay</h1>
            <p style="color: #94A3B8; font-size: 14px; margin: 0 0 24px 0;">Use the 6-digit verification code below to securely sign in to your SplitPay account.</p>
            <div style="background: #141824; border: 1.5px solid #FFB800; border-radius: 12px; padding: 18px; text-align: center; font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #FFB800; font-family: monospace;">
              ${code}
            </div>
            <p style="color: #64748B; font-size: 12px; margin-top: 24px;">Valid for 5 minutes. Never share this code with anyone.</p>
          </div>
        `,
      }),
    });

    if (!brevoRes.ok) {
      const errJson = await brevoRes.json().catch(() => ({}));
      console.error('[Brevo API Dispatch Error]', errJson);
      return { success: false, error: 'Failed to deliver verification email. Please check the address.' };
    }

    return { success: true };
  } catch (err: any) {
    console.error('[Brevo Dispatch Exception]', err);
    return { success: false, error: 'Network error contacting verification service.' };
  }
}

export async function verifyRealBrevoOtp(
  email: string,
  enteredCode: string
): Promise<{ success: boolean; profile?: any; error?: string }> {
  const trimmed = email.trim().toLowerCase();
  const enteredHash = await sha256(`salt:${enteredCode.trim()}:${trimmed}`);

  const supabase = createClient();

  // Query latest unconsumed OTP for this email
  const { data: records, error: fetchError } = await supabase
    .from('otps')
    .select('*')
    .eq('identifier', trimmed)
    .eq('consumed', false)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1);

  if (fetchError || !records || records.length === 0) {
    return { success: false, error: 'Verification code expired or not found. Please request a new one.' };
  }

  const currentOtp = records[0];

  // Check attempts
  if (currentOtp.attempts >= currentOtp.max_attempts) {
    await supabase.from('otps').update({ consumed: true }).eq('id', currentOtp.id);
    return { success: false, error: 'Maximum attempts exceeded. Please request a fresh code.' };
  }

  if (currentOtp.otp_hash !== enteredHash) {
    const remaining = currentOtp.max_attempts - (currentOtp.attempts + 1);
    await supabase
      .from('otps')
      .update({ attempts: currentOtp.attempts + 1 })
      .eq('id', currentOtp.id);
    return {
      success: false,
      error: `Incorrect code. ${remaining > 0 ? `${remaining} attempt(s) remaining.` : 'Code locked.'}`,
    };
  }

  // Matched! Mark consumed
  await supabase.from('otps').update({ consumed: true }).eq('id', currentOtp.id);

  // Look up existing profile in Supabase
  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('*')
    .eq('email', trimmed)
    .maybeSingle();

  if (existingProfile) {
    return { success: true, profile: existingProfile };
  }

  // Exact account match for Praneet's account
  if (trimmed === 'praneetbose07@gmail.com') {
    const { data: praneetRecord } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', 'db228541-3a29-4346-8549-b29a94add252')
      .maybeSingle();
    if (praneetRecord) {
      return { success: true, profile: praneetRecord };
    }
  }

  // Provision in auth.users first so foreign key constraint on profiles(id) is satisfied
  let authUser: any = null;
  try {
    const { data: userData } = await supabase.auth.admin.listUsers();
    authUser = userData?.users?.find((u: any) => u.email?.toLowerCase() === trimmed);

    if (!authUser) {
      const { data: newUserData } = await supabase.auth.admin.createUser({
        email: trimmed,
        email_confirm: true,
        user_metadata: { auth_channel: 'email' },
      });
      authUser = newUserData?.user;
    }
  } catch (authErr) {
    console.warn('Supabase auth provision notice:', authErr);
  }

  const userIdToUse = authUser?.id || crypto.randomUUID();
  const randCode = 'PRN-' + Math.random().toString(36).substring(2, 6).toUpperCase();
  const newProfile = {
    id: userIdToUse,
    profile_code: randCode,
    email: trimmed,
    email_verified: true,
    full_name: trimmed.split('@')[0],
    primary_upi_id: `${trimmed.split('@')[0]}@okhdfcbank`,
    theme_preferences: {
      theme: 'dark-knight',
      accent: '#FFB800',
      mode: 'dark',
      radius: 'sharp',
    },
  };

  await supabase.from('profiles').upsert(newProfile, { onConflict: 'id' });

  return { success: true, profile: newProfile };
}
