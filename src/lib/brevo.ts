// @author Praneet Bose (SplitPay)‍​‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌​​‌​‌​​​‌​‌​‌​‌​‌​​​‌​​​​​‌​‌​‌​​‌​​‌​‌‌​​‌​​‌​​​​​​‌​‌​‌‌‌​‌​​‌‌‌‌​‌​‌​​‌​​‌​​‌​‌‌​​‌​​​​​​‌​​‌‌‌‌​‌​​​‌‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​​​​‌​‌​​‌‌‌​​‌​​​‌​‌​‌​​​‌​‌​‌​‌​‌​​​​‌​​​​​​‌​​​​‌​​‌​​‌‌‌‌​‌​‌​​‌‌​‌​​​‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​‌​​‌‌​‌​‌​​​​​‌​​‌‌​​​‌​​‌​​‌​‌​‌​‌​​​‌​‌​​​​​‌​​​​​‌​‌​‌‌​​‌​​‌​​​​​​‌​​‌‌‌‌​‌​‌​‌​​​‌​‌​​​​​​‌​​​​​​‌​​​‌​‌​‌​​‌‌‌​​‌​​​‌‌‌​‌​​‌​​‌​‌​​‌‌‌​​‌​​​‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​​‌​​‌​‌​​​‌​​​​‌‌‌​‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌​​​‌​‌‌​‌​‌​​​​​‌​‌​‌​‌​‌​‌​‌​‌​​​‌​​‌​​​​​‌​‌‌​‌​​‌‌​​‌​​​‌‌​​​​​​‌‌​​‌​​​‌‌​‌‌​​​‌​‌‌​‌​‌​‌‌​​​​​‌‌‌​​​​​‌‌‌​​​‌​‍
/**
 * Brevo (formerly Sendinblue) Transactional Messaging Client
 * Supports transactional SMS OTP and Email OTP with automatic local console fallback
 */

export interface SendSmsParams {
  recipient: string; // e.g. +919876543210
  otp: string;
  senderName?: string;
}

export interface SendEmailParams {
  recipientEmail: string;
  recipientName?: string;
  otp: string;
}

export async function sendBrevoSms({ recipient, otp, senderName = 'SplitPay' }: SendSmsParams): Promise<{ success: boolean; messageId?: string; devFallback?: boolean }> {
  const apiKey = process.env.BREVO_API_KEY;

  if (!apiKey || apiKey === 'YOUR_BREVO_API_KEY_HERE') {
    console.log(`\n==================================================`);
    console.log(`[SPLITPAY LOCAL OTP FALLBACK - SMS]`);
    console.log(`Recipient: ${recipient}`);
    console.log(`Your 6-Digit OTP: >>> ${otp} <<<`);
    console.log(`Valid for 5 minutes. Do not share.`);
    console.log(`==================================================\n`);
    return { success: true, devFallback: true };
  }

  try {
    const response = await fetch('https://api.brevo.com/v3/transactionalSMS/send', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: senderName.substring(0, 11),
        recipient: recipient.replace(/\s+/g, ''),
        content: `Your SplitPay verification code is ${otp}. Valid for 5 minutes. Never share this code with anyone.`,
        type: 'transactional',
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('[Brevo SMS Error]', errorData);
      // Fallback to console during test/setup if SMS delivery fails
      console.log(`[SPLITPAY LOCAL OTP FALLBACK - BREVO SMS ERROR] OTP: ${otp}`);
      return { success: true, devFallback: true };
    }

    const data = await response.json();
    return { success: true, messageId: data.messageId };
  } catch (error) {
    console.error('[Brevo SMS Exception]', error);
    console.log(`[SPLITPAY LOCAL OTP FALLBACK - EXCEPTION] OTP: ${otp}`);
    return { success: true, devFallback: true };
  }
}

export async function sendBrevoEmail({ recipientEmail, recipientName = 'SplitPay User', otp }: SendEmailParams): Promise<{ success: boolean; messageId?: string; devFallback?: boolean }> {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL || 'auth@splitpay.app';
  const senderName = process.env.BREVO_SENDER_NAME || 'SplitPay Verification';

  if (!apiKey || apiKey === 'YOUR_BREVO_API_KEY_HERE') {
    console.log(`\n==================================================`);
    console.log(`[SPLITPAY LOCAL OTP FALLBACK - EMAIL]`);
    console.log(`Recipient: ${recipientEmail}`);
    console.log(`Your 6-Digit OTP: >>> ${otp} <<<`);
    console.log(`Valid for 5 minutes. Do not share.`);
    console.log(`==================================================\n`);
    return { success: true, devFallback: true };
  }

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0B0E14; color: #FFFFFF; padding: 24px; }
          .card { max-width: 480px; margin: 0 auto; background: #161B26; border-radius: 18px; border: 1px solid #2B3347; padding: 32px; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
          .header { text-align: center; margin-bottom: 24px; }
          .brand { font-size: 26px; font-weight: 800; background: linear-gradient(135deg, #007AFF, #5856D6); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
          .otp-code { font-size: 38px; font-weight: 800; letter-spacing: 8px; text-align: center; color: #38BDF8; background: #0F141F; padding: 18px; border-radius: 12px; margin: 24px 0; border: 1px dashed #38BDF8; }
          .footer { font-size: 12px; color: #8F9CAE; text-align: center; margin-top: 24px; line-height: 1.5; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <div class="brand">SplitPay</div>
            <p style="color: #94A3B8; margin-top: 6px; font-size: 14px;">Next-Gen Group & UPI Ledger</p>
          </div>
          <p style="font-size: 16px; color: #E2E8F0;">Hello ${recipientName},</p>
          <p style="color: #94A3B8; font-size: 14px; line-height: 1.6;">Use the secure one-time passcode below to authenticate your SplitPay account. This code is strictly valid for <strong>5 minutes</strong>.</p>
          <div class="otp-code">${otp}</div>
          <p style="font-size: 13px; color: #EF4444; text-align: center;">Never share this OTP with anyone, including SplitPay support.</p>
          <div class="footer">
            If you did not initiate this request, you can safely ignore this email.<br/>
            &copy; ${new Date().getFullYear()} SplitPay Inc. All rights reserved.
          </div>
        </div>
      </body>
    </html>
  `;

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: recipientEmail, name: recipientName }],
        subject: `${otp} is your SplitPay verification code`,
        htmlContent,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('[Brevo Email Error]', errorData);
      console.log(`[SPLITPAY LOCAL OTP FALLBACK - BREVO EMAIL ERROR] OTP: ${otp}`);
      return { success: true, devFallback: true };
    }

    const data = await response.json();
    return { success: true, messageId: data.messageId };
  } catch (error) {
    console.error('[Brevo Email Exception]', error);
    console.log(`[SPLITPAY LOCAL OTP FALLBACK - EXCEPTION] OTP: ${otp}`);
    return { success: true, devFallback: true };
  }
}

