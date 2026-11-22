import { NextRequest, NextResponse } from 'next/server';
import { sendOtpSchema, sanitizeIndianPhone, hashOtp, generateCryptoOtp } from '@/lib/validation';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendBrevoSms, sendBrevoEmail } from '@/lib/brevo';

// Rate limiting in-memory store (for sliding window per identifier)
const rateLimitMap = new Map<string, number>();

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = sendOtpSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { channel } = parsed.data;
    let identifier = parsed.data.identifier.toLowerCase();

    if (channel === 'sms') {
      identifier = sanitizeIndianPhone(identifier);
    }

    // Rate-limiting guard: 1 OTP request per 45 seconds per identifier
    const now = Date.now();
    const lastRequestTime = rateLimitMap.get(identifier);
    if (lastRequestTime && now - lastRequestTime < 45 * 1000) {
      const waitSeconds = Math.ceil((45 * 1000 - (now - lastRequestTime)) / 1000);
      return NextResponse.json(
        {
          success: false,
          error: `Please wait ${waitSeconds} seconds before requesting a new OTP.`,
        },
        { status: 429 }
      );
    }
    rateLimitMap.set(identifier, now);

    // Cryptographic 6-digit OTP generation
    const otp = generateCryptoOtp();
    const otpHash = hashOtp(otp, identifier);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString(); // 5 minutes validity

    // Print to developer console for immediate testing (bypasses Indian telecom DLT filter)
    console.log(`\n==================================================`);
    console.log(`[SPLITPAY AUTH] 🔑 Verification OTP for ${identifier}: >>> ${otp} <<<`);
    console.log(`==================================================\n`);

    const supabaseAdmin = createAdminClient();

    // Invalidate existing active OTPs for this identifier
    await supabaseAdmin
      .from('otps')
      .update({ consumed: true })
      .eq('identifier', identifier)
      .eq('consumed', false);

    // Record the cryptographic hash in the database
    const { error: insertError } = await supabaseAdmin.from('otps').insert({
      identifier,
      channel,
      otp_hash: otpHash,
      attempts: 0,
      max_attempts: 3,
      expires_at: expiresAt,
      consumed: false,
    });

    if (insertError) {
      console.error('[Database OTP Insert Error]', insertError);
      return NextResponse.json(
        { success: false, error: 'Database service unavailable. Please retry.' },
        { status: 500 }
      );
    }

    // Send through Brevo API (or local console fallback if key is not configured)
    let sendResult;
    if (channel === 'sms') {
      sendResult = await sendBrevoSms({ recipient: identifier, otp });
    } else {
      sendResult = await sendBrevoEmail({ recipientEmail: identifier, otp });
    }

    return NextResponse.json({
      success: true,
      message: `6-digit OTP dispatched via ${channel.toUpperCase()}`,
      identifier,
      channel,
      expiresInSeconds: 300,
      devOtp: otp, // Enables 1-click Quick-Fill for instant development testing
      devFallback: sendResult.devFallback ?? false,
    });
  } catch (error) {
    console.error('[Send OTP Handler Error]', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error while dispatching OTP' },
      { status: 500 }
    );
  }
}

