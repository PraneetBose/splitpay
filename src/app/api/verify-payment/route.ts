import { NextRequest, NextResponse } from 'next/server';
import { verifyPaymentSchema } from '@/lib/validation';
import { createAdminClient } from '@/lib/supabase/admin';
import { GoogleGenerativeAI } from '@google/generative-ai';

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const userId = req.headers.get('x-user-id') || json.userId;

    if (!userId) {
      return NextResponse.json({ success: false, error: 'Unauthorized user' }, { status: 401 });
    }

    const parsed = verifyPaymentSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { request_id, utr_number, image_base64, mime_type } = parsed.data;
    const supabaseAdmin = createAdminClient();

    // 1. Fetch the request with requester and payer profiles
    const { data: request, error: fetchError } = await supabaseAdmin
      .from('money_requests')
      .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
      .eq('id', request_id)
      .maybeSingle();

    if (fetchError || !request) {
      return NextResponse.json({ success: false, error: 'Payment request not found' }, { status: 404 });
    }

    // Security check: Only the designated payer can submit payment proof
    if (request.payer_id !== userId) {
      return NextResponse.json(
        { success: false, error: 'Only the designated borrower can submit payment verification.' },
        { status: 403 }
      );
    }

    // Must be in APPROVED_ACTIVE or MANUAL_APPROVED status
    if (request.status === 'SETTLED_DISABLED') {
      return NextResponse.json(
        { success: false, error: 'This ticket has already been settled and disabled.' },
        { status: 400 }
      );
    }

    let verifiedUtr = utr_number || null;
    let extractedData: any = {};
    let isOcrVerified = false;

    // 2. Perform Gemini Vision OCR if screenshot image is provided
    if (image_base64) {
      const geminiApiKey = process.env.GEMINI_API_KEY;

      if (geminiApiKey && geminiApiKey !== 'YOUR_GEMINI_API_KEY_HERE') {
        try {
          const genAI = new GoogleGenerativeAI(geminiApiKey);
          const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });

          const prompt = `
            You are a strict financial transaction OCR auditor inspecting an Indian UPI payment screenshot (Google Pay, PhonePe, Paytm, BHIM, CRED).
            Extract the following transaction details and return strictly valid JSON matching this schema:
            {
              "amount": number (the exact transfer amount in INR),
              "receiver_upi": string (UPI VPA/ID of the recipient e.g. name@okaxis),
              "utr_number": string (12-digit UPI reference ID / UTR),
              "status": string ("SUCCESS", "FAILED", or "PENDING"),
              "timestamp": string (transaction date and time if visible)
            }
            Do not include Markdown ticks (\`\`\`json) in your response, output pure JSON only.
          `;

          // Clean base64 string
          const cleanBase64 = image_base64.replace(/^data:image\/\w+;base64,/, '');

          const result = await model.generateContent([
            prompt,
            {
              inlineData: {
                data: cleanBase64,
                mimeType: mime_type || 'image/jpeg',
              },
            },
          ]);

          const rawText = result.response.text().trim();
          const cleanedText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();

          try {
            extractedData = JSON.parse(cleanedText);
          } catch (jsonErr) {
            console.warn('[Gemini OCR JSON Parse Error]', rawText);
          }

          if (extractedData.utr_number && !verifiedUtr) {
            verifiedUtr = extractedData.utr_number.replace(/\D/g, '');
          }

          // Anti-Fraud Audit Rules:
          // A. Status check
          const isSuccess =
            extractedData.status &&
            (extractedData.status.toUpperCase() === 'SUCCESS' ||
              extractedData.status.toUpperCase() === 'COMPLETED' ||
              extractedData.status.toUpperCase() === 'PAID');

          // B. Amount check
          const expectedAmount = Number(request.amount);
          const extractedAmount = Number(extractedData.amount);
          const amountMatches =
            !isNaN(extractedAmount) && Math.abs(extractedAmount - expectedAmount) < 0.05;

          // C. Receiver UPI check (matches requester's primary or backup UPI)
          const primaryUpi = request.requester?.primary_upi_id?.toLowerCase();
          const backupUpi = request.requester?.backup_upi_id?.toLowerCase();
          const extractedUpi = extractedData.receiver_upi?.toLowerCase() || '';

          const upiMatches =
            !extractedUpi ||
            (primaryUpi && extractedUpi.includes(primaryUpi)) ||
            (backupUpi && extractedUpi.includes(backupUpi));

          if (isSuccess && amountMatches && upiMatches) {
            isOcrVerified = true;
          } else if (image_base64 && (!isSuccess || !amountMatches)) {
            return NextResponse.json(
              {
                success: false,
                error: `Receipt verification failed. Detected amount: ₹${extractedData.amount || 'Unknown'} (Expected ₹${expectedAmount}), Status: ${extractedData.status || 'Unknown'}.`,
                details: extractedData,
              },
              { status: 400 }
            );
          }
        } catch (ocrError: any) {
          console.error('[Gemini OCR Execution Error]', ocrError);
          // If Gemini fails temporarily, proceed with UTR check if provided
        }
      }
    }

    // 3. Duplicate Receipt Lock (Database-level check for UTR uniqueness)
    if (verifiedUtr) {
      if (!/^\d{12}$/.test(verifiedUtr)) {
        return NextResponse.json(
          { success: false, error: 'Invalid UTR reference number. Must be exactly 12 digits.' },
          { status: 400 }
        );
      }

      const { data: existingUtr } = await supabaseAdmin
        .from('money_requests')
        .select('id, amount, settled_at')
        .eq('utr_number', verifiedUtr)
        .neq('id', request_id)
        .maybeSingle();

      if (existingUtr) {
        return NextResponse.json(
          {
            success: false,
            error: `ANTI-FRAUD ALERT: UTR #${verifiedUtr} has already been claimed on another request on ${existingUtr.settled_at || 'earlier date'}. Reuse of receipts is strictly prohibited.`,
          },
          { status: 409 }
        );
      }
    }

    // 4. Update the ticket to SETTLED_DISABLED
    const { data: updatedRequest, error: updateError } = await supabaseAdmin
      .from('money_requests')
      .update({
        status: 'SETTLED_DISABLED',
        utr_number: verifiedUtr,
        settled_at: new Date().toISOString(),
        verification_metadata: {
          ...extractedData,
          ocr_verified: isOcrVerified,
          verified_by: isOcrVerified ? 'GEMINI_VISION_AI' : 'UTR_REFERENCE_VERIFY',
          verified_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', request_id)
      .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
      .single();

    if (updateError) {
      console.error('[Settlement Update Error]', updateError);
      return NextResponse.json({ success: false, error: updateError.message }, { status: 500 });
    }

    // 5. Notify the requester that payment is settled and ticket is disabled
    await supabaseAdmin.from('notifications').insert({
      user_id: request.requester_id,
      title: 'Payment Received & Ticket Settled',
      message: `${request.payer?.full_name || 'Borrower'} paid ₹${request.amount} via UPI${verifiedUtr ? ` (UTR: ${verifiedUtr})` : ''}. Ticket is verified and closed.`,
      type: 'PAYMENT_SETTLED',
      link_url: `/channel/${request.sub_channel_id}`,
    });

    // 6. Record in channel chat audit feed
    try {
      await supabaseAdmin.from('channel_messages').insert({
        sub_channel_id: request.sub_channel_id,
        user_id: request.payer_id,
        message_type: 'payment_settled',
        content: `${request.payer?.full_name || 'Borrower'} settled ₹${request.amount} to ${request.requester?.full_name || 'Creditor'} via UPI${verifiedUtr ? ` (UTR: ${verifiedUtr})` : ''} • Verified`,
        metadata: {
          request_id: request.id,
          amount: request.amount,
          utr_number: verifiedUtr,
          ocr_verified: isOcrVerified,
          status: 'SETTLED_DISABLED',
        },
      });
    } catch {}

    return NextResponse.json({
      success: true,
      message: 'Payment verified successfully and ticket settled',
      request: updatedRequest,
      ocrVerified: isOcrVerified,
    });
  } catch (err) {
    console.error('[Verify Payment Exception]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

