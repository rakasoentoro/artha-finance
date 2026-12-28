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
  'cat-housing',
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
      'Baca nota / struk belanja Indonesia ini secara teliti dan kembalikan JSON murni saja tanpa markdown.',
      'Struktur field JSON yang wajib dikembalikan:',
      '- merchant: string | null — nama toko/brand/kafe yang akurat (contoh: "Indomaret", "Alfamidi", "CW Coffee Hijas", "Alfamart", "Pertamina", "Kopi Kenangan"). Jika header berupa nama PT ritel besar, ubah ke nama brand populer ("PT Indomarco Prismatama" -> "Indomaret", "PT Midi Utama Indonesia" -> "Alfamidi", "PT Sumber Alfaria Trijaya" -> "Alfamart", "PT Lion Super Indo" -> "Superindo"). Untuk kafe/resto lokal, pertahankan nama cabang singkat seperti "CW Coffee Hijas".',
      '- amount: number | null — TOTAL AKHIR yang benar-benar dibayar dalam Rupiah setelah diskon, voucher, pajak/PB1/PPN, dan service (angka bulat positif tanpa titik/koma). JANGAN ambil nominal TUNAI/CASH atau KEMBALIAN.',
      '- date: string | null — tanggal transaksi format YYYY-MM-DD (dukung format Indonesia seperti DD.MM.YY, DD/MM/YYYY, atau DD MMM YYYY).',
      '- discount: number | null — total nilai diskon, voucher, promo, potongan harga, atau "anda hemat" dalam Rupiah bulat positif (isi null atau 0 jika tidak ada).',
      '- description: string | null — ringkasan singkat Bahasa Indonesia (maksimal 60 karakter), contoh: "Belanja di Indomaret" atau "Kopi di CW Coffee Hijas".',
      '- categoryHint: string | null — pilih SATU ID paling sesuai: "cat-food" (kopi/kafe/resto/makanan/minuman), "cat-groceries" (minimarket/supermarket/sembako seperti Indomaret/Alfamidi/Alfamart), "cat-housing" (sewa/hunian/perkakas rumah), "cat-utilities" (PLN/PDAM/internet/pulsa), "cat-transport" (SPBU/BBM/tol/parkir/ojol), "cat-health" (apotek/klinik/obat/RS), "cat-lifestyle" (hiburan/bioskop/langganan/gym), "cat-shopping" (belanja umum/e-commerce/fashion), "cat-education" (buku/ATK/kursus), atau "cat-other-out".',
      '- items: array of { "name": string, "qty": number, "price": number } — daftar rincian barang/menu yang dibeli. "price" adalah subtotal baris item tersebut dalam Rupiah bulat (bukan harga satuan jika qty > 1; isi 0 jika tidak jelas) dan "qty" default 1. JANGAN masukkan baris SUBTOTAL, TOTAL, DISKON, VOUCHER, HEMAT, PPN, PB1, SERVICE, TUNAI, atau KEMBALIAN ke dalam items.',
      '- confidence: number (0 sampai 1).',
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
      discount?: number | null;
      description?: string | null;
      categoryHint?: string | null;
      items?: Array<{
        name?: unknown;
        qty?: unknown;
        price?: unknown;
      }>;
      confidence?: number;
    };

    const validAmount =
      typeof parsed.amount === 'number' &&
      Number.isFinite(parsed.amount) &&
      parsed.amount > 0 &&
      parsed.amount <= 1_000_000_000
        ? Math.round(parsed.amount)
        : undefined;

    const validDiscount =
      typeof parsed.discount === 'number' &&
      Number.isFinite(parsed.discount) &&
      parsed.discount > 0 &&
      parsed.discount <= 1_000_000_000
        ? Math.round(parsed.discount)
        : undefined;

    const validItems = Array.isArray(parsed.items)
      ? parsed.items
          .slice(0, 40)
          .map((item) => {
            const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 80) : '';
            const rawQty = typeof item?.qty === 'number' && Number.isFinite(item.qty) ? Math.round(item.qty) : 1;
            const qty = Math.min(999, Math.max(1, rawQty));
            const rawPrice =
              typeof item?.price === 'number' && Number.isFinite(item.price) ? Math.round(item.price) : 0;
            const price = Math.min(1_000_000_000, Math.max(0, rawPrice));
            return { name, qty, price };
          })
          .filter((item) => item.name.length > 0)
      : [];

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
        discount: validDiscount,
        description:
          typeof parsed.description === 'string' && parsed.description.trim()
            ? parsed.description.trim().slice(0, 140)
            : undefined,
        categoryId:
          typeof parsed.categoryHint === 'string' && ALLOWED_CATEGORY_HINTS.has(parsed.categoryHint)
            ? parsed.categoryHint
            : undefined,
        items: validItems,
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
