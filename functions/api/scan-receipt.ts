import {
  DEFAULT_FAMILY_ID,
  checkRateLimitByKey,
  enforceSameOriginMutation,
  ensureAuthTables,
  jsonResponse,
  recordFailedAttemptByKey,
  verifySession,
  type PagesContext,
} from '../lib/auth';

const MAX_RECEIPT_B64_CHARS = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const BASE64_PATTERN = /^[A-Za-z0-9+/=\r\n]+$/;
const ALLOWED_CATEGORY_HINTS = new Set([
  'cat-food',
  'cat-groceries',
  'cat-utilities',
  'cat-transport',
  'cat-health',
  'cat-lifestyle',
  'cat-shopping',
  'cat-education',
  'cat-other-out',
]);

function isValidCalendarYMD(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const csrfErr = enforceSameOriginMutation(context.request);
  if (csrfErr) return csrfErr;

  const db = context.env?.DB;
  if (!db) return jsonResponse({ error: 'Database belum terhubung.' }, 503);

  const sessionRes = await verifySession(context.request, db, context.env);
  if (!sessionRes.valid) {
    return jsonResponse({ error: 'Silakan masuk terlebih dahulu.' }, 401);
  }

  const apiKey = context.env?.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse({ ok: false, useClientOcr: true });
  }

  try {
    await ensureAuthTables(db);
    const rateKey = `ocr:${sessionRes.session.familyId ?? sessionRes.session.userId ?? DEFAULT_FAMILY_ID}`;
    const limit = await checkRateLimitByKey(rateKey, db);
    if (!limit.allowed) {
      // Gracefully fall back to on-device OCR when server AI quota limit is reached
      return jsonResponse({ ok: false, useClientOcr: true });
    }

    const body = (await context.request.json()) as {
      imageBase64?: string;
      mimeType?: string;
    };

    const imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const requestedMime = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const mimeType = ALLOWED_IMAGE_MIME_TYPES.has(requestedMime) ? requestedMime : 'image/jpeg';

    if (
      !imageBase64 ||
      imageBase64.length > MAX_RECEIPT_B64_CHARS ||
      !BASE64_PATTERN.test(imageBase64)
    ) {
      return jsonResponse({ error: 'Gambar nota tidak valid atau terlalu besar.' }, 400);
    }

    await recordFailedAttemptByKey(rateKey, db, {
      maxAttempts: 25,
      lockoutMs: 15 * 60 * 1000,
      windowMs: 15 * 60 * 1000,
    });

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

    const validAmount =
      typeof parsed.amount === 'number' &&
      Number.isFinite(parsed.amount) &&
      parsed.amount > 0 &&
      parsed.amount <= 1_000_000_000
        ? Math.round(parsed.amount)
        : undefined;

    return jsonResponse({
      ok: true,
      source: 'gemini',
      data: {
        amount: validAmount,
        merchant:
          typeof parsed.merchant === 'string' && parsed.merchant.trim()
            ? parsed.merchant.trim().slice(0, 80)
            : undefined,
        date:
          typeof parsed.date === 'string' && isValidCalendarYMD(parsed.date)
            ? parsed.date
            : undefined,
        description:
          typeof parsed.description === 'string' && parsed.description.trim()
            ? parsed.description.trim().slice(0, 140)
            : undefined,
        categoryId:
          typeof parsed.categoryHint === 'string' && ALLOWED_CATEGORY_HINTS.has(parsed.categoryHint)
            ? parsed.categoryHint
            : undefined,
        confidence:
          typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
            ? Math.min(1, Math.max(0, parsed.confidence))
            : 0.7,
      },
    });
  } catch (err) {
    console.error('[api/scan-receipt] error:', err);
    return jsonResponse({ ok: false, useClientOcr: true });
  }
};
