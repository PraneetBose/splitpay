import { NextRequest, NextResponse } from 'next/server';
import { scanBillSchema } from '@/lib/validation';
import { GoogleGenerativeAI } from '@google/generative-ai';

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = scanBillSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { image_base64, mime_type } = parsed.data;
    const geminiApiKey = process.env.GEMINI_API_KEY;

    if (!geminiApiKey || geminiApiKey === 'YOUR_GEMINI_API_KEY_HERE') {
      // Fallback mock items when testing locally without Gemini API key
      return NextResponse.json({
        success: true,
        isMock: true,
        data: {
          restaurant_name: 'The Great Bistro',
          date: new Date().toISOString().split('T')[0],
          items: [
            { id: '1', name: 'Paneer Butter Masala', price: 340, quantity: 1 },
            { id: '2', name: 'Butter Naan (x4)', price: 240, quantity: 4 },
            { id: '3', name: 'Dal Makhani', price: 280, quantity: 1 },
            { id: '4', name: 'Jeera Rice', price: 190, quantity: 1 },
            { id: '5', name: 'Fresh Lime Soda (x2)', price: 160, quantity: 2 },
          ],
          subtotal: 1210,
          taxes_and_charges: 108.9,
          total: 1318.9,
        },
      });
    }

    const genAI = new GoogleGenerativeAI(geminiApiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });

    const prompt = `
      You are an expert OCR receipt parsing system for Indian restaurant and grocery bills.
      Analyze the provided bill image and extract all itemized lines, prices, quantities, taxes (CGST, SGST, VAT), service charge, and total.
      Return STRICT valid JSON format:
      {
        "restaurant_name": string or null,
        "date": string or null,
        "items": [
          {
            "id": string (unique index "1", "2", ...),
            "name": string (dish or item name),
            "price": number (total price for this line item in INR),
            "quantity": number (default 1)
          }
        ],
        "subtotal": number,
        "taxes_and_charges": number (sum of CGST, SGST, service charge, round-off, tips),
        "total": number (grand final bill total)
      }
      Return pure JSON ONLY without markdown backticks.
    `;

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

    const rawResponse = result.response.text().trim();
    const cleanJson = rawResponse.replace(/```json/g, '').replace(/```/g, '').trim();

    const parsedData = JSON.parse(cleanJson);

    return NextResponse.json({
      success: true,
      isMock: false,
      data: parsedData,
    });
  } catch (err) {
    console.error('[Scan Bill Error]', err);
    return NextResponse.json(
      { success: false, error: 'Failed to parse receipt image via AI' },
      { status: 500 }
    );
  }
}

