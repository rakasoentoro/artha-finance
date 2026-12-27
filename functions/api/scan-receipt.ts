import { jsonResponse, verifySession, type PagesContext } from '../lib/auth';

const MAX_RECEIPT_B64_CHARS = 5 * 1024 * 1024;

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Silakan masuk terlebih dahulu.' }, 401);
  }

  const apiKey = context.env?.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse({ ok: false, useClientOcr: true });
  }

  try {
    const body = (await context.request.json()) as {
      imageBase64?: string;
      mimeType?: string;
    };

    const imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType =
      typeof body?.mimeType === 'string' && body.mimeType.startsWith('image/')
        ? body.mimeType
        : 'image/jpeg';

    if (!imageBase64 || imageBase64.length > MAX_RECEIPT_B64_CHARS) {
      return jsonResponse({ error: 'Gambar nota tidak valid atau terlalu besar.' }, 400);
    }

    const prompt = [
      'Baca nota / struk belanja Indonesia ini dan kembalikan JSON murni saja tanpa markdown.',
      'Field yang dibutuhkan:',
      '- amount: number (total akhir yang dibayar dalam Rupiah, angka bulat positif tanpa titik/koma, atau null jika tidak terbaca)',
      '- merchant: string | null (nama toko/merchant/brand seperti Indomaret, Alfamart, Pertamina, Kopi Kenangan, PLN, dll.)',
      '- date: string | null (format YYYY-MM-DD jika terlihat pada nota)',
      '- description: string | null (ringkasan singkat belanjaan, contoh: "Belanja Harian Indomaret")',
      '- categoryHint: string | null (salah satu: cat-food, cat-groceries, cat-utilities, cat-transport, cat-health, cat-lifestyle, cat-shopping, cat-education, cat-other-out)',
      '- confidence: number (0 sampai 1)',
    ].join('\n');

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: imageBase64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      return jsonResponse({ ok: false, useClientOcr: true });
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleaned) as {
      amount?: number | null;
      merchant?: string | null;
      date?: string | null;
      description?: string | null;
      categoryHint?: string | null;
      confidence?: number;
    };

    return jsonResponse({
      ok: true,
      source: 'gemini',
      data: {
        amount: typeof parsed.amount === 'number' && parsed.amount > 0 ? Math.round(parsed.amount) : undefined,
        merchant: typeof parsed.merchant === 'string' && parsed.merchant.trim() ? parsed.merchant.trim() : undefined,
        date: typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : undefined,
        description:
          typeof parsed.description === 'string' && parsed.description.trim()
            ? parsed.description.trim()
            : undefined,
        categoryId:
          typeof parsed.categoryHint === 'string' && parsed.categoryHint.startsWith('cat-')
            ? parsed.categoryHint
            : undefined,
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.7,
      },
    });
  } catch {
    return jsonResponse({ ok: false, useClientOcr: true });
  }
};
