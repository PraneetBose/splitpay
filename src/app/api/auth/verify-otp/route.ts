import { NextRequest, NextResponse } from 'next/server';
import { verifyOtpSchema, sanitizeIndianPhone, hashOtp } from '@/lib/validation';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = verifyOtpSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { otp, channel } = parsed.data;
    let identifier = parsed.data.identifier.toLowerCase();

    if (channel === 'sms') {
      identifier = sanitizeIndianPhone(identifier);
    }

    const supabaseAdmin = createAdminClient();

    // Query active unconsumed OTP
    const { data: otpRecords, error: fetchError } = await supabaseAdmin
      .from('otps')
      .select('*')
      .eq('identifier', identifier)
      .eq('channel', channel)
      .eq('consumed', false)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1);

    if (fetchError || !otpRecords || otpRecords.length === 0) {
      return NextResponse.json(
        { success: false, error: 'OTP expired or not found. Please request a new one.' },
        { status: 400 }
      );
    }

    const currentOtp = otpRecords[0];

    // Brute-force protection: check attempts
    if (currentOtp.attempts >= currentOtp.max_attempts) {
      await supabaseAdmin
        .from('otps')
        .update({ consumed: true })
        .eq('id', currentOtp.id);

      return NextResponse.json(
        {
          success: false,
          error: 'Maximum verification attempts exceeded. Please request a new OTP.',
        },
        { status: 429 }
      );
    }

    // Verify cryptographic hash
    const expectedHash = hashOtp(otp, identifier);
    if (currentOtp.otp_hash !== expectedHash) {
      const remainingAttempts = currentOtp.max_attempts - (currentOtp.attempts + 1);

      await supabaseAdmin
        .from('otps')
        .update({ attempts: currentOtp.attempts + 1 })
        .eq('id', currentOtp.id);

      return NextResponse.json(
        {
          success: false,
          error: `Incorrect OTP. ${remainingAttempts > 0 ? `${remainingAttempts} attempt(s) remaining.` : 'OTP locked.'}`,
        },
        { status: 400 }
      );
    }

    // OTP matched! Mark as consumed
    await supabaseAdmin
      .from('otps')
      .update({ consumed: true })
      .eq('id', currentOtp.id);

    // Resolve or provision user in Supabase Auth
    let authUser = null;

    if (channel === 'email') {
      const { data: userData } = await supabaseAdmin.auth.admin.listUsers();
      authUser = userData?.users.find((u) => u.email?.toLowerCase() === identifier) || null;

      if (!authUser) {
        const { data: newUserData, error: createError } = await supabaseAdmin.auth.admin.createUser({
          email: identifier,
          email_confirm: true,
          user_metadata: { auth_channel: 'email' },
        });

        if (createError) {
          console.error('[Supabase Create User Error]', createError);
          return NextResponse.json({ success: false, error: createError.message }, { status: 500 });
        }
        authUser = newUserData.user;
      }
    } else {
      // SMS Phone login
      const { data: userData } = await supabaseAdmin.auth.admin.listUsers();
      authUser = userData?.users.find((u) => u.phone === identifier) || null;

      if (!authUser) {
        const { data: newUserData, error: createError } = await supabaseAdmin.auth.admin.createUser({
          phone: identifier,
          phone_confirm: true,
          user_metadata: { auth_channel: 'sms' },
        });

        if (createError) {
          console.error('[Supabase Create User Phone Error]', createError);
          return NextResponse.json({ success: false, error: createError.message }, { status: 500 });
        }
        authUser = newUserData.user;
      }
    }

    if (!authUser) {
      return NextResponse.json(
        { success: false, error: 'Failed to provision authenticated user.' },
        { status: 500 }
      );
    }

    // Check if user has an existing profile in public.profiles
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    // Generate sign-in magic link to produce real Supabase tokens or session
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: authUser.email || `${authUser.id}@splitpay.internal`,
    });

    const hasProfile = Boolean(profile && profile.primary_upi_id);

    return NextResponse.json({
      success: true,
      message: 'Authentication successful',
      userId: authUser.id,
      hasProfile,
      profile: profile || null,
      magicLink: linkData?.properties?.action_link || null,
    });
  } catch (error) {
    console.error('[Verify OTP Handler Error]', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error during verification' },
      { status: 500 }
    );
  }
}

