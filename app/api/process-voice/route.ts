import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const audioFile = formData.get("audio") as File | null;
    const textInput = formData.get("text") as string | null;

    let transcript = textInput || "";

    // 1. Transcribe audio if provided
    if (audioFile) {
      const transcription = await openai.audio.transcriptions.create({
        file: audioFile,
        model: "whisper-1",
      });
      transcript = transcription.text;
    }

    if (!transcript.trim()) {
      return NextResponse.json(
        { error: "No audio or text provided." },
        { status: 400 }
      );
    }

    // 2. Parse transcript into structured invoice data
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are a financial invoicing assistant. Extract invoice details from the user's spoken transaction.
Return ONLY valid JSON with this exact schema:
{
  "clientName": "string (default 'Valued Customer')",
  "currency": "string (e.g., 'NGN', 'USD', 'GBP', 'EUR' - infer from context, default 'NGN')",
  "currencySymbol": "string (e.g., '₦', '$', '£', '€')",
  "items": [
    {
      "description": "string",
      "quantity": number,
      "unitPrice": number,
      "total": number
    }
  ],
  "amountPaid": number,
  "paymentStatus": "PAID" | "PARTIAL" | "UNPAID",
  "notes": "string (any extra delivery or payment terms mentioned)"
}`,
        },
        {
          role: "user",
          content: transcript,
        },
      ],
    });

    const parsedData = JSON.parse(
      completion.choices[0].message.content || "{}"
    );

    return NextResponse.json({
      transcript,
      invoice: parsedData,
    });
  } catch (error: any) {
    console.error("VoiceBill API Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to process voice note." },
      { status: 500 }
    );
  }
}
