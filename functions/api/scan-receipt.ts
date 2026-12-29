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

const PT_MERCHANT_MAP: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /indomarco\s+prismatama|\bindomaret\b/i, name: 'Indomaret' },
  { pattern: /sumber\s+alfaria|\balfamart\b/i, name: 'Alfamart' },
  { pattern: /midi\s+utama|\balfamidi\b/i, name: 'Alfamidi' },
  { pattern: /lion\s+super\s*indo|\bsuper\s*indo\b/i, name: 'Superindo' },
  { pattern: /fajar\s+mitra\s+indah|\bfamily\s*mart\b/i, name: 'FamilyMart' },
  { pattern: /lancar\s+wiguna|\blawson\b/i, name: 'Lawson' },
  { pattern: /trans\s+retail|\btransmart\b/i, name: 'Transmart' },
  { pattern: /\bpertamina\b|\bspbu\b/i, name: 'Pertamina' },
];

const GENERIC_STATUS_MERCHANT_REGEX =
  /^(?:transaksi\s+berhasil|transfer\s+berhasil|pembayaran\s+berhasil|qris\s+berhasil|m-?transfer|m-?bca|mybca|bca\s+mobile|berhasil|sukses|qris|pembayaran\s+qris|bukti\s+transfer|bukti\s+transaksi)$/i;

const SUMMARY_ITEM_EXCLUSION_REGEX =
  /^(?:sub\s*-?\s*total|grand\s*total|total(?:\s*[:=-]|\s*$|\s+(?:belanja|bayar|tagihan|harga|pembayaran|transaksi|diskon|disc\.?|hemat|item|qty|barang|pcs|produk|ppn|pb\s*1|pajak)\b)|harga\s*jual|dpp\b|ppn\b|pb\s*1\b|pajak\b|tax\b|service(?:\s*charge)?\b|servis\b|tunai\b|non[\s-]*tunai\b|cash\b|kembali(?:an)?\b|change\b|diskon\b|disc\.?|discount\b|voucher\b|potongan\b|anda\s*hemat|rounding\b|pembulatan\b|qris\b)/i;

interface NormalizedReceiptItem {
  name: string;
  qty: number;
  unit_price: number;
  subtotal: number;
  price: number;
}

function isValidCalendarYMD(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function parseNumberField(value: unknown, allowNegative = false): number | undefined {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return undefined;
    if (!allowNegative && value < 0) return undefined;
    if (Math.abs(value) > 1_000_000_000) return undefined;
    return Math.round(value);
  }

  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  const isNegative = /^-/.test(trimmed) || /^\(.*\)$/.test(trimmed);
  if (isNegative && !allowNegative) return undefined;

  const raw = trimmed.replace(/[^\d.,]/g, '');
  if (!raw) return undefined;

  const withoutDecimals =
    /[.,]\d{1,2}$/.test(raw) && !/[.,]\d{3}$/.test(raw) ? raw.replace(/[.,]\d{1,2}$/, '') : raw;
  const digits = withoutDecimals.replace(/\D/g, '');
  if (!digits) return undefined;

  const parsed = Number(digits);
  if (!Number.isFinite(parsed) || parsed > 1_000_000_000) return undefined;
  const signed = isNegative ? -Math.round(parsed) : Math.round(parsed);
  return allowNegative || signed >= 0 ? signed : undefined;
}

function normalizeMerchantName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(/\s{2,}/g, ' ').trim();
  if (!cleaned) return undefined;
  if (GENERIC_STATUS_MERCHANT_REGEX.test(cleaned)) return undefined;

  for (const entry of PT_MERCHANT_MAP) {
    if (entry.pattern.test(cleaned)) {
      return entry.name;
    }
  }

  return cleaned.slice(0, 80);
}

function parseTrailingQtyUnitPrice(
  name: string,
  subtotal: number
): { name: string; qty: number; unit_price: number } | null {
  const match = name.match(
    /^(.+?)\s+(\d{1,3})\s*(?:[xX×@]\s*)?(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{2,8})$/i
  );
  if (!match) return null;

  const cleanedName = match[1].trim();
  const parsedQty = Number(match[2]);
  const parsedUnitPrice = parseNumberField(match[3], false);
  const letterCount = (cleanedName.match(/[A-Za-z]/g) ?? []).length;

  if (
    letterCount < 2 ||
    !Number.isFinite(parsedQty) ||
    parsedQty < 1 ||
    parsedQty > 999 ||
    parsedUnitPrice === undefined ||
    parsedUnitPrice < 50
  ) {
    return null;
  }

  if (Math.abs(parsedQty * parsedUnitPrice - subtotal) <= 1) {
    return { name: cleanedName, qty: parsedQty, unit_price: parsedUnitPrice };
  }

  return null;
}

function normalizeReceiptItem(raw: {
  name?: unknown;
  qty?: unknown;
  unit_price?: unknown;
  subtotal?: unknown;
  price?: unknown;
}): NormalizedReceiptItem | null {
  let name = typeof raw?.name === 'string' ? raw.name.replace(/\s{2,}/g, ' ').trim().slice(0, 80) : '';
  if (!name || SUMMARY_ITEM_EXCLUSION_REGEX.test(name)) return null;

  const rawQty = parseNumberField(raw?.qty, false);
  let qty = rawQty !== undefined ? Math.min(999, Math.max(1, rawQty)) : 1;

  let unitPrice = parseNumberField(raw?.unit_price, false) ?? 0;
  let subtotal = parseNumberField(raw?.subtotal, false) ?? parseNumberField(raw?.price, false) ?? 0;

  if (qty === 1 && subtotal > 0) {
    const split = parseTrailingQtyUnitPrice(name, subtotal);
    if (split) {
      name = split.name.slice(0, 80);
      qty = split.qty;
      unitPrice = split.unit_price;
    }
  }

  if (subtotal === 0 && unitPrice > 0) {
    subtotal = Math.min(1_000_000_000, qty * unitPrice);
  }
  if (unitPrice === 0 && subtotal > 0) {
    unitPrice = Math.round(subtotal / qty);
  }

  subtotal = Math.min(1_000_000_000, Math.max(0, subtotal));
  unitPrice = Math.min(1_000_000_000, Math.max(0, unitPrice));

  return {
    name,
    qty,
    unit_price: unitPrice,
    subtotal,
    price: subtotal,
  };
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
      'Baca nota / struk belanja / bukti transfer m-banking atau QRIS Indonesia ini secara sangat teliti dan kembalikan JSON murni saja tanpa markdown.',
      'Mendukung format struk ritel (Indomaret, Alfamart, Alfamidi, Superindo, FamilyMart, Lawson, Transmart), restoran/kafe, dan bukti transfer m-banking/QRIS (BCA, myBCA, m-BCA, blu by BCA, GoPay, OVO, DANA, ShopeePay, Mandiri Livin\', BRImo, BNI wondr, SeaBank, Bank Jago).',
      '',
      'ATURAN EKSTRAKSI FIELD JSON:',
      '1. merchant: string | null',
      '   - Ubah nama PT ritel besar ke brand populer:',
      '     "PT Indomarco Prismatama" -> "Indomaret", "PT Sumber Alfaria Trijaya" -> "Alfamart", "PT Midi Utama Indonesia" -> "Alfamidi", "PT Lion Super Indo" -> "Superindo", "PT Fajar Mitra Indah" -> "FamilyMart", "PT Lancar Wiguna Sejahtera" -> "Lawson", "PT Trans Retail Indonesia" -> "Transmart".',
      '   - Untuk kafe/resto lokal, pertahankan nama singkatnya (contoh: "CW Coffee Hijas").',
      '   - Untuk bukti transfer m-banking / QRIS / e-wallet, WAJIB ambil nama penerima / merchant tujuan (dari label Merchant, Nama Merchant, Penerima, Nama Penerima, Tujuan, Bayar ke, Transfer ke, Ke).',
      '   - DILARANG mengisi merchant dengan teks status generik seperti "Transaksi Berhasil", "Transfer Berhasil", "Pembayaran Berhasil", "m-Transfer", "m-BCA", atau "QRIS". Jika nama penerima benar-benar tidak ada, baru fallback ke layanan (misal "Transfer BCA").',
      '',
      '2. total_amount: number | null',
      '   - WAJIB ambil nominal akhir yang benar-benar dibayar dalam Rupiah bulat positif tanpa titik/koma.',
      '   - Ambil dari label: TOTAL BELANJA, TOTAL BAYAR, GRAND TOTAL, TOTAL TAGIHAN, TOTAL PEMBAYARAN, TOTAL TRANSAKSI, NON TUNAI, QRIS, PURCHASE, atau Nominal Transfer.',
      '   - DILARANG KERAS mengambil nilai dari: HARGA JUAL, DPP, PPN, PB1, PAJAK, TAX, SUBTOTAL (jika masih ada pajak/diskon/total di bawahnya), TUNAI/CASH, KEMBALI/KEMBALIAN/CHANGE, DISKON/POTONGAN/VOUCHER/ANDA HEMAT, nomor referensi/ID transaksi/nomor rekening/approval code, jumlah poin, atau jumlah item (TOTAL ITEM/TOTAL QTY).',
      '   - CONTOH NYATA: Pada struk Indomaret yang memiliki "TOTAL BELANJA: 69,400", "NON TUNAI: 69,400", dan "HARGA JUAL: 62,523" (atau "PPN: DPP= 62,523 PPN= 6,877"), nilai total_amount HARUS 69400, BUKAN 62523.',
      '',
      '3. date: string | null — tanggal transaksi format YYYY-MM-DD (dukung format DD.MM.YY, DD/MM/YYYY, atau DD MMM YYYY).',
      '4. discount: number — total diskon, voucher, promo, potongan harga, atau "anda hemat" (Rupiah bulat >= 0; isi 0 jika tidak ada).',
      '5. tax: number — pajak tambahan yang DITAMBAHKAN di atas harga item (misal PB1 10% restoran). PENTING: Untuk minimarket Indonesia (Indomaret, Alfamart, Alfamidi) di mana harga item sudah termasuk PPN dan baris "PPN: DPP=... PPN=..." hanya informasi pajak, WAJIB isi tax: 0.',
      '6. service_charge: number — biaya layanan restoran atau biaya admin transfer yang ditambahkan di atas subtotal (Rupiah bulat >= 0; isi 0 jika tidak ada).',
      '7. rounding: number — pembulatan pada struk (angka bulat positif atau negatif, misal -200 atau 100; isi 0 jika tidak ada).',
      '8. description: string | null — ringkasan singkat Bahasa Indonesia (maksimal 60 karakter), contoh: "Belanja di Indomaret".',
      '9. categoryHint: string | null — pilih SATU ID paling sesuai: "cat-food" (kopi/kafe/resto/makanan/minuman), "cat-groceries" (minimarket/supermarket/sembako seperti Indomaret/Alfamidi/Alfamart), "cat-housing" (sewa/hunian/perkakas rumah), "cat-utilities" (PLN/PDAM/internet/pulsa), "cat-transport" (SPBU/BBM/tol/parkir/ojol), "cat-health" (apotek/klinik/obat/RS), "cat-lifestyle" (hiburan/bioskop/langganan/gym), "cat-shopping" (belanja umum/e-commerce/fashion), "cat-education" (buku/ATK/kursus), atau "cat-other-out".',
      '10. items: array of { "name": string, "qty": number, "unit_price": number, "subtotal": number }',
      '    - WAJIB baca SEMUA baris item dari paling atas sampai baris paling bawah tepat sebelum garis pemisah TOTAL / HARGA JUAL / SUBTOTAL.',
      '    - WAJIB sertakan kantong plastik / biaya kantong (seperti "IDM KTG PLSTK", "KANTONG PLASTIK", "BIAYA KANTONG", "KRESEK", "TAS BELANJA", "BIAYA KEMASAN") jika muncul di daftar item.',
      '    - Pisahkan kolom name, qty, unit_price, dan subtotal dengan bersih pada format 3-kolom / 4-kolom Indonesia.',
      '    - CONTOH 1: "INDOMI GRNG SPC 80 G   2   3300   6,600" -> { "name": "INDOMI GRNG SPC 80 G", "qty": 2, "unit_price": 3300, "subtotal": 6600 } (BUKAN qty: 1 dengan "2 3300" menempel di name!).',
      '    - CONTOH 2: "IDM KTG PLSTK   1   200   200" -> { "name": "IDM KTG PLSTK", "qty": 1, "unit_price": 200, "subtotal": 200 }.',
      '    - JANGAN masukkan baris ringkasan (HARGA JUAL, SUBTOTAL, TOTAL BELANJA, GRAND TOTAL, DISKON, VOUCHER, HEMAT, PPN, DPP, PB1, SERVICE, TUNAI, NON TUNAI, KEMBALI, PEMBULATAN) ke dalam items.',
      '    - VERIFIKASI HITUNG MANDIRI: pastikan jumlah semua items.subtotal dikurangi discount ditambah tax + service_charge + rounding sama dengan total_amount. Jika selisih, periksa ulang gambar apakah ada baris paling bawah (seperti kantong plastik) yang terlewat atau salah baca angka.',
      '    - Untuk bukti transfer / QRIS tanpa rincian barang, kembalikan items: [].',
      '11. confidence: number (0 sampai 1).',
      '',
      'Format JSON output:',
      '{"merchant":null,"total_amount":null,"date":null,"discount":0,"tax":0,"service_charge":0,"rounding":0,"description":null,"categoryHint":null,"items":[],"confidence":0.9}',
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
            temperature: 0.0,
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
      total_amount?: unknown;
      amount?: unknown;
      merchant?: unknown;
      date?: unknown;
      discount?: unknown;
      tax?: unknown;
      service_charge?: unknown;
      rounding?: unknown;
      description?: unknown;
      categoryHint?: unknown;
      items?: Array<{
        name?: unknown;
        qty?: unknown;
        unit_price?: unknown;
        subtotal?: unknown;
        price?: unknown;
      }>;
      confidence?: unknown;
    };

    const parsedTotal = parseNumberField(parsed.total_amount, false) ?? parseNumberField(parsed.amount, false);
    const validAmount = parsedTotal !== undefined && parsedTotal > 0 ? parsedTotal : undefined;
    const validDiscount = parseNumberField(parsed.discount, false) ?? 0;
    let validTax = parseNumberField(parsed.tax, false) ?? 0;
    const validServiceCharge = parseNumberField(parsed.service_charge, false) ?? 0;
    const validRounding = parseNumberField(parsed.rounding, true) ?? 0;

    const validItems: NormalizedReceiptItem[] = Array.isArray(parsed.items)
      ? parsed.items
          .slice(0, 60)
          .map((item) => normalizeReceiptItem(item))
          .filter((item): item is NormalizedReceiptItem => item !== null)
      : [];

    // Auto-correct items where Gemini accidentally placed unit_price into subtotal when qty > 1
    if (validAmount !== undefined && validItems.length > 0) {
      let runningSum = validItems.reduce((sum, it) => sum + it.subtotal, 0);
      for (const item of validItems) {
        if (item.qty > 1 && item.unit_price > 0 && item.subtotal === item.unit_price) {
          const candidateSubtotal = item.qty * item.unit_price;
          if (candidateSubtotal <= 1_000_000_000) {
            const candidateSum = runningSum - item.subtotal + candidateSubtotal;
            if (Math.abs(candidateSum - validAmount) < Math.abs(runningSum - validAmount)) {
              item.subtotal = candidateSubtotal;
              item.price = candidateSubtotal;
              runningSum = candidateSum;
            }
          }
        }
      }
    }

    const itemsSum = validItems.reduce((sum, it) => sum + it.subtotal, 0);

    // Inclusive tax detection (e.g. Indomaret/Alfamart PPN already included in item prices)
    if (
      validTax > 0 &&
      validAmount !== undefined &&
      Math.abs(itemsSum - validDiscount + validServiceCharge + validRounding - validAmount) <= 5
    ) {
      validTax = 0;
    }

    const expectedTotal = Math.max(
      0,
      itemsSum - validDiscount + validTax + validServiceCharge + validRounding
    );

    let status: 'matched' | 'mismatch' | 'no_items' = 'no_items';
    let difference = 0;
    if (validItems.length > 0 && validAmount !== undefined) {
      if (Math.abs(validAmount - expectedTotal) <= 5 || Math.abs(validAmount - itemsSum) <= 5) {
        status = 'matched';
        difference = 0;
      } else {
        status = 'mismatch';
        difference = validAmount - expectedTotal;
      }
    }

    const merchant = normalizeMerchantName(parsed.merchant);
    const rawConfidence = parseNumberField(parsed.confidence, false);
    const confidence =
      typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
        ? Math.min(1, Math.max(0, parsed.confidence))
        : rawConfidence !== undefined && rawConfidence <= 1
          ? rawConfidence
          : 0.7;

    return jsonResponse({
      ok: true,
      source: 'gemini',
      data: {
        amount: validAmount,
        total_amount: validAmount,
        merchant,
        date:
          typeof parsed.date === 'string' && isValidCalendarYMD(parsed.date)
            ? parsed.date
            : undefined,
        discount: validDiscount || undefined,
        tax: validTax || undefined,
        serviceCharge: validServiceCharge || undefined,
        rounding: validRounding || undefined,
        description:
          typeof parsed.description === 'string' && parsed.description.trim()
            ? parsed.description.trim().slice(0, 140)
            : undefined,
        categoryId:
          typeof parsed.categoryHint === 'string' && ALLOWED_CATEGORY_HINTS.has(parsed.categoryHint)
            ? parsed.categoryHint
            : undefined,
        items: validItems,
        itemsSum,
        validation: {
          itemsSum,
          expectedTotal,
          totalAmount: validAmount ?? null,
          difference,
          isMatched: status === 'matched',
          status,
        },
        confidence,
      },
    });
  } catch (err) {
    console.error('[api/scan-receipt] error:', err);
    return jsonResponse({ ok: false, useClientOcr: true });
  }
};
