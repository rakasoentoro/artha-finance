import { detectBrandKey, getBrandByKey } from '../data/brandCatalog';
import { getTodayYMD } from './format';

export interface ReceiptLineItem {
  name: string;
  qty: number;
  unit_price: number;
  subtotal: number;
  /** Alias of subtotal kept for backwards compatibility */
  price: number;
}

export interface ReceiptCrossCheck {
  itemsSum: number;
  expectedTotal: number;
  totalAmount: number | null;
  difference: number;
  isMatched: boolean;
  status: 'matched' | 'mismatch' | 'no_items';
  hasAdjustments: boolean;
}

export interface ParsedReceiptData {
  amount?: number;
  merchant?: string;
  date?: string;
  discount?: number;
  tax?: number;
  serviceCharge?: number;
  rounding?: number;
  description?: string;
  categoryId?: string;
  items: ReceiptLineItem[];
  validation: ReceiptCrossCheck;
  rawText: string;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  januari: '01',
  january: '01',
  feb: '02',
  februari: '02',
  february: '02',
  mar: '03',
  maret: '03',
  march: '03',
  apr: '04',
  april: '04',
  mei: '05',
  may: '05',
  jun: '06',
  juni: '06',
  june: '06',
  jul: '07',
  juli: '07',
  july: '07',
  agu: '08',
  ags: '08',
  agustus: '08',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  okt: '10',
  oct: '10',
  oktober: '10',
  october: '10',
  nov: '11',
  november: '11',
  des: '12',
  dec: '12',
  desember: '12',
  december: '12',
};

const PT_MERCHANT_MAP: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /indomarco\s+prismatama|\bindomaret\b/i, name: 'Indomaret' },
  { pattern: /midi\s+utama|\balfamidi\b/i, name: 'Alfamidi' },
  { pattern: /sumber\s+alfaria|\balfamart\b/i, name: 'Alfamart' },
  { pattern: /lion\s+super\s*indo|\bsuper\s*indo\b/i, name: 'Superindo' },
  { pattern: /fajar\s+mitra\s+indah|\bfamily\s*mart\b/i, name: 'FamilyMart' },
  { pattern: /lancar\s+wiguna|\blawson\b/i, name: 'Lawson' },
  { pattern: /trans\s+retail|\btransmart\b/i, name: 'Transmart' },
  { pattern: /\bpertamina\b|\bspbu\b/i, name: 'Pertamina' },
];

const HEADER_NOISE_REGEX =
  /^(?:jl\.?|jalan|gg\.?|gang|rt\.?\s*\d|rw\.?\s*\d|telp|tlp|tel\.?|phone|hp\.?|fax|wa\.?|npwp|nib|no\.?\s*(?:nota|struk|bon|trx|trans|order|inv|ref|rekening)|nota|struk|receipt|kasir|cashier|operator|meja|table|tgl|tanggal|date|waktu|time|jam|welcome|selamat\s+datang|terima\s+kasih|thank\s+you|copy|reprint|struk\s+pembelian|bukti\s+pembayaran|bukti\s+transaksi|bukti\s+transfer|rincian\s+transaksi|detail\s+transaksi|transaksi\s+berhasil|transfer\s+berhasil|pembayaran\s+berhasil|pembayaran\s+qris|qris\s+berhasil|m-?transfer|m-?bca|mybca|bca\s+mobile|berhasil|sukses|status\b|pos\b|kode\s+toko|cabang|pt\.?\s+[a-z\s.]+tbk)\b/i;

const SUMMARY_START_REGEX =
  /(?:^\s*(?:nominal|jumlah|amount)\b|\b(sub\s*-?\s*total|grand\s*total|total\s*bayar|total\s*belanja|total\s*tagihan|total\s*harga|total\s*pembayaran|total\s*transaksi|total\s*transfer|nominal\s*transfer|jumlah\s*transfer|bayar\s*qris|total\s*item|total\s*qty|total\s*nett|net\s*total|harga\s*jual|dpp|jml\s*bayar|jumlah\s*bayar|tunai|cash|kembali|kembalian|change|qris|purchase|debit|kredit|credit|gopay|ovo|dana|shopeepay|edc|non[\s-]*tunai|terima\s+kasih|thank\s+you|anda\s+hemat)\b)/i;

const NON_ITEM_LINE_REGEX =
  /(^(?:rp\.?|idr)\s*[\d.,]+$|\b(?:nominal|jumlah|amount|saldo|balance)\b|diskon|disc\.?|voucher|potongan|promo|hemat|cashback|kupon|ppn|pb\s*1|pajak|tax|service|servis|layanan|biaya\s*(?:admin|layanan|service|servis|pengiriman|kirim|transfer)|admin|rounding|pembulatan|ongkir|delivery|npwp|telp|tlp|kasir|cashier|jl\.|jalan|tanggal|tgl|waktu|time|no\.?\s*struk|no\.?\s*nota|order\s*id|ref\s*no|invoice|poin|point|member|pelanggan|customer|meja|table|dine\s*in|take\s*away)/i;

const SEPARATOR_REGEX = /^[\s\-=_*.:#/~+|]+$/;
const BAG_ITEM_HINT_REGEX = /\b(kantong|plastik|plstk|ktg|kresek|tas)\b/i;
const RECIPIENT_LABEL_REGEX =
  /^(?:nama\s+)?(?:merchant|penerima|tujuan|bayar\s+ke|transfer\s+ke|kepada|ke)\b[:\s-]*(.*)$/i;
const BANK_SHORT_LABEL_REGEX =
  /^(?:bca|bri|bni|bsi|mandiri|cimb|permata|jenius|jago|blu|seabank|gopay|ovo|dana|shopeepay|qris|bank\s+[a-z\s]+)$/i;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

function formatYMDParts(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseIndoAmountToken(token: string, minVal = 50): number | null {
  const cleaned = token.replace(/[^\d.,]/g, '');
  if (!cleaned) return null;

  // Handle decimal ",00" or ".00" at end (e.g. 25.000,00 or 25,000.00)
  const withoutDecimals =
    /[.,]\d{1,2}$/.test(cleaned) && !/[.,]\d{3}$/.test(cleaned)
      ? cleaned.replace(/[.,]\d{1,2}$/, '')
      : cleaned;
  const digits = withoutDecimals.replace(/\D/g, '');
  if (!digits) return null;
  const val = Number(digits);
  if (!Number.isFinite(val) || val < minVal || val > 500_000_000) return null;
  return Math.round(val);
}

function formatMerchantName(raw: string): string {
  const trimmed = raw
    .replace(/^[*#=\-_~.:]+|[*#=\-_~.:]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!trimmed) return '';

  for (const entry of PT_MERCHANT_MAP) {
    if (entry.pattern.test(trimmed)) {
      return entry.name;
    }
  }

  // Convert ALL CAPS lines to cleaner title case while keeping short acronyms (CW, KFC, IDM, etc.)
  const letters = trimmed.replace(/[^A-Za-z]/g, '');
  const isAllCaps = letters.length >= 4 && letters === letters.toUpperCase();
  const formatted = isAllCaps
    ? trimmed
        .split(' ')
        .map((word) => {
          if (word.length <= 2 && /^[A-Z]+$/.test(word)) return word;
          if (/^(PT|CV|TBK|SPBU|IDM|KFC|XXI|CGV)$/i.test(word)) return word.toUpperCase();
          return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        })
        .join(' ')
    : trimmed;

  return formatted.slice(0, 80);
}

function isValidMerchantCandidate(candidate: string): boolean {
  const cleaned = candidate.replace(/^[*#=\-_~.:|]+|[*#=\-_~.:|]+$/g, '').trim();
  if (cleaned.length < 3 || cleaned.length > 48) return false;
  if (SEPARATOR_REGEX.test(cleaned)) return false;
  if (HEADER_NOISE_REGEX.test(cleaned)) return false;
  if (SUMMARY_START_REGEX.test(cleaned)) return false;
  if (/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(cleaned)) return false;
  if (/\b0\d{2,3}[-\s]?\d{5,}\b/.test(cleaned)) return false;
  const letterCount = (cleaned.match(/[A-Za-z]/g) ?? []).length;
  const digitCount = (cleaned.match(/\d/g) ?? []).length;
  return letterCount >= 3 && digitCount <= letterCount;
}

function extractRecipientMerchant(lines: string[]): string | undefined {
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(RECIPIENT_LABEL_REGEX);
    if (!match) continue;

    const inlineValue = (match[1] ?? '').trim();
    if (inlineValue && isValidMerchantCandidate(inlineValue) && !BANK_SHORT_LABEL_REGEX.test(inlineValue)) {
      return formatMerchantName(inlineValue);
    }

    // Look ahead up to 2 lines (skip account numbers or short bank names)
    for (let offset = 1; offset <= 2 && i + offset < lines.length; offset++) {
      const next = lines[i + offset].trim();
      if (!next || /^[\d\s\-*.]+$/.test(next)) continue;
      if (BANK_SHORT_LABEL_REGEX.test(next) && i + offset + 1 < lines.length) continue;
      if (isValidMerchantCandidate(next)) {
        return formatMerchantName(next);
      }
      break;
    }
  }
  return undefined;
}

function extractMerchant(lines: string[], rawText: string, brandLabel?: string): string | undefined {
  // 1. Explicit m-banking / QRIS recipient or merchant field
  const explicitRecipient = extractRecipientMerchant(lines);
  if (explicitRecipient) {
    return explicitRecipient;
  }

  // 2. Known PT / major Indonesian retail brands anywhere in receipt
  for (const entry of PT_MERCHANT_MAP) {
    if (entry.pattern.test(rawText)) {
      return entry.name;
    }
  }

  // 3. Top non-noise header lines
  const topLines = lines.slice(0, 7);
  for (const line of topLines) {
    if (!isValidMerchantCandidate(line)) continue;
    return formatMerchantName(line);
  }

  return brandLabel;
}

function isForbiddenAmountLine(line: string): boolean {
  if (/harga\s*jual/i.test(line)) return true;
  if (/\b(dpp|ppn|pb\s*1|pajak|tax|sub\s*-?\s*total|kembali(?:an)?|change)\b/i.test(line)) return true;
  if (/\bcash\b/i.test(line)) return true;
  if (/\btunai\b/i.test(line) && !/\bnon[\s-]*tunai\b/i.test(line)) return true;
  if (/\b(diskon|disc\.?|discount|voucher|potongan|promo|hemat|cashback|poin|point|stamp)\b/i.test(line)) {
    return true;
  }
  if (/\bno\.?\s*(?:ref|referensi|trx|trans|struk|nota|rekening|kartu|order|inv)\b/i.test(line)) return true;
  if (/\b(ref(?:erensi|erence)?|approval|trace|batch|terminal|merchant\s*id|mid|tid|saldo|balance)\b/i.test(line)) {
    return true;
  }
  if (/\btotal\s*(?:item|qty|barang|pcs|produk|kuantitas|diskon|disc|potongan|hemat|ppn|pajak)\b/i.test(line)) {
    return true;
  }
  return false;
}

function matchAmountTokens(line: string): string[] {
  return (
    line.match(
      /(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|(?:rp\.?\s*)\d{3,9}(?:[.,]\d{2})?/gi
    ) ?? []
  );
}

function extractAmount(lines: string[]): number | undefined {
  const tier1Regex =
    /\b(total\s*belanja|total\s*bayar|grand\s*total|total\s*tagihan|total\s*pembayaran|total\s*transaksi|jml\s*bayar|jumlah\s*bayar|net\s*total|total\s*nett|amount\s*due|total\s*due)\b/i;
  const tier2Regex =
    /\b(non[\s-]*tunai|qris|purchase|nominal\s*transfer|jumlah\s*transfer|nominal\s*transaksi|total\s*transfer|bayar\s*qris)\b/i;
  const tier3Regex = /\btotal\b/i;
  const tier3LabelRegex = /^\s*(?:nominal|jumlah|amount)\b/i;
  const tier4Regex =
    /\b(debit|kredit|credit|gopay|ovo|dana|shopeepay|spay|edc|e-?wallet|card|transfer)\b/i;

  const candidates: Array<{ score: number; value: number; index: number }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isForbiddenAmountLine(line)) continue;

    let score = 0;
    if (tier1Regex.test(line)) score = 20;
    else if (tier2Regex.test(line)) score = 16;
    else if (tier3Regex.test(line) || tier3LabelRegex.test(line)) score = 12;
    else if (tier4Regex.test(line)) score = 8;

    let matches = matchAmountTokens(line);
    let valueLineIndex = i;

    // Handle stacked label + value on the next line (common on m-BCA / myBCA / blu / GoPay)
    if (matches.length === 0 && score >= 8 && i + 1 < lines.length) {
      const nextLine = lines[i + 1];
      if (!isForbiddenAmountLine(nextLine)) {
        const nextMatches = matchAmountTokens(nextLine);
        if (nextMatches.length > 0) {
          matches = nextMatches;
          valueLineIndex = i + 1;
        }
      }
    }

    if (matches.length === 0) continue;

    const effectiveScore = score > 0 ? score : 1;
    // Prefer the rightmost token on labeled summary lines
    const candidateTokens = score > 0 ? [matches[matches.length - 1]] : matches;
    for (const token of candidateTokens) {
      const val = parseIndoAmountToken(token, 100);
      if (!val) continue;
      candidates.push({ score: effectiveScore, value: val, index: valueLineIndex });
    }
  }

  if (candidates.length === 0) return undefined;
  candidates.sort((a, b) => b.score - a.score || b.index - a.index || b.value - a.value);
  return candidates[0].value;
}

function extractDiscount(lines: string[]): number | undefined {
  const discountKeywordRegex = /\b(diskon|discount|disc\.?|voucher|potongan|promo|cashback|kupon|anda\s*hemat)\b/i;
  const explicitTotalDiscountRegex = /\b(total\s*diskon|total\s*disc|total\s*hemat|anda\s*hemat|total\s*potongan|voucher)\b/i;

  let explicitTotal = 0;
  let summedLineDiscounts = 0;

  for (const line of lines) {
    if (!discountKeywordRegex.test(line)) continue;
    const matches = line.match(
      /[-(\s]*(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?\)?|[-(\s]*(?:rp\.?\s*)\d{3,8}\)?/gi
    );
    if (!matches || matches.length === 0) continue;

    const token = matches[matches.length - 1];
    const val = parseIndoAmountToken(token, 100);
    if (!val) continue;

    if (explicitTotalDiscountRegex.test(line)) {
      if (val > explicitTotal) explicitTotal = val;
    } else {
      summedLineDiscounts += val;
    }
  }

  const best = explicitTotal > 0 ? explicitTotal : summedLineDiscounts;
  return best > 0 && best <= 500_000_000 ? best : undefined;
}

function extractTax(lines: string[]): number | undefined {
  const taxRegex = /\b(pb\s*1|pajak\s*resto|restaurant\s*tax|tax|ppn)\b/i;
  const inclusiveTaxRegex = /\b(dpp|termasuk|incl(?:uded|usive)?)\b/i;

  let best = 0;
  for (const line of lines) {
    if (!taxRegex.test(line) || inclusiveTaxRegex.test(line)) continue;
    const matches = matchAmountTokens(line);
    if (matches.length === 0) continue;
    const val = parseIndoAmountToken(matches[matches.length - 1], 50);
    if (val && val > best) {
      best = val;
    }
  }

  return best > 0 ? best : undefined;
}

function extractServiceCharge(lines: string[]): number | undefined {
  const serviceRegex = /\b(service(?:\s*charge)?|servis|biaya\s*layanan|biaya\s*admin)\b/i;

  let best = 0;
  for (const line of lines) {
    if (!serviceRegex.test(line) || BAG_ITEM_HINT_REGEX.test(line)) continue;
    const matches = matchAmountTokens(line);
    if (matches.length === 0) continue;
    const val = parseIndoAmountToken(matches[matches.length - 1], 50);
    if (val && val > best) {
      best = val;
    }
  }

  return best > 0 ? best : undefined;
}

function extractRounding(lines: string[]): number | undefined {
  const roundingRegex = /\b(rounding|pembulatan)\b/i;

  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!roundingRegex.test(line)) continue;

    const match = line.match(
      /([-+(]?\s*(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?\)?)\s*$/i
    );
    if (!match) continue;
    const rawToken = match[1].trim();
    const isNeg = rawToken.startsWith('-') || (rawToken.startsWith('(') && rawToken.endsWith(')'));
    const val = parseIndoAmountToken(rawToken, 1);
    if (!val || val > 10_000) continue;
    return isNeg ? -val : val;
  }

  return undefined;
}

function extractDate(text: string): string {
  // YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})[/-](\d{1,2})[/-](\d{1,2})\b/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return formatYMDParts(year, month, day);
    }
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, or thermal DD.MM.YY / DD/MM/YY (including followed by -HH:MM)
  const dmyRegex = /\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2}|\d{2})(?=$|[\s,-]|:\d{2})/g;
  let dmyMatch: RegExpExecArray | null;
  while ((dmyMatch = dmyRegex.exec(text)) !== null) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    if (isValidCalendarDate(year, month, day)) {
      return formatYMDParts(year, month, day);
    }
  }

  // DD MMM YYYY (Indonesian & English month names)
  const m2 = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})\b/);
  if (m2) {
    const day = Number(m2[1]);
    const monthStr = MONTH_MAP[m2[2].toLowerCase()];
    const year = Number(m2[3]);
    if (monthStr && isValidCalendarDate(year, Number(monthStr), day)) {
      return formatYMDParts(year, Number(monthStr), day);
    }
  }

  return getTodayYMD();
}

function cleanItemName(name: string): string {
  return name
    .replace(/^[-•*]\s*/, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 80);
}

function makeItem(name: string, qty: number, unitPrice: number, subtotal: number): ReceiptLineItem {
  const safeQty = Math.max(1, Math.min(999, Math.round(qty) || 1));
  const safeSubtotal = Math.max(0, Math.round(subtotal));
  const safeUnitPrice =
    unitPrice > 0 ? Math.round(unitPrice) : safeSubtotal > 0 ? Math.round(safeSubtotal / safeQty) : 0;
  return {
    name: cleanItemName(name),
    qty: safeQty,
    unit_price: safeUnitPrice,
    subtotal: safeSubtotal,
    price: safeSubtotal,
  };
}

function normalizeItemFromTrailingQtyPrice(name: string, subtotal: number): ReceiptLineItem {
  const match = name.match(
    /^(.+?)\s+(\d{1,3})\s*(?:[xX×@]\s*)?(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{2,8})$/i
  );
  if (match) {
    const cleanedName = cleanItemName(match[1]);
    const qty = Number(match[2]);
    const unitPrice = parseIndoAmountToken(match[3], 50);
    const letterCount = (cleanedName.match(/[A-Za-z]/g) ?? []).length;
    if (
      letterCount >= 2 &&
      Number.isFinite(qty) &&
      qty >= 1 &&
      qty <= 999 &&
      unitPrice !== null &&
      Math.abs(qty * unitPrice - subtotal) <= 5
    ) {
      return makeItem(cleanedName, qty, unitPrice, subtotal);
    }
  }
  return makeItem(name, 1, subtotal, subtotal);
}

function extractItems(lines: string[]): ReceiptLineItem[] {
  const items: ReceiptLineItem[] = [];
  if (lines.length === 0) return items;

  // Locate where the body ends (summary block)
  let endIndex = lines.length;
  for (let i = 1; i < lines.length; i++) {
    if (SUMMARY_START_REGEX.test(lines[i])) {
      endIndex = i;
      break;
    }
  }

  // Start after the first separator line in the header (before body items)
  let startIndex = 0;
  for (let i = 0; i < Math.min(6, endIndex); i++) {
    if (SEPARATOR_REGEX.test(lines[i])) {
      startIndex = i + 1;
      break;
    }
  }
  if (startIndex === 0 && endIndex > 2) {
    startIndex = 1;
  }

  const priceToken = '(?:\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{2})?|\\d{2,8})';

  for (let i = startIndex; i < endIndex && items.length < 60; i++) {
    const line = lines[i].trim();
    if (line.length < 3 || SEPARATOR_REGEX.test(line)) continue;
    if (HEADER_NOISE_REGEX.test(line) || NON_ITEM_LINE_REGEX.test(line)) continue;
    if (/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(line)) continue;

    // Pattern 1: 3-column Indonesian receipt — e.g. "INDOMI GRNG SPC 80 G   2   3300   6,600" or "IDM KTG PLSTK   1   200   200"
    const threeColMatch = line.match(
      new RegExp(
        `^([A-Za-z][A-Za-z0-9\\s/&().+'%-]{1,65}?)\\s+(\\d{1,3})(\\s*[xX×@]?\\s*)(?:rp\\.?\\s*)?(${priceToken})\\s+(?:rp\\.?\\s*)?(${priceToken})$`,
        'i'
      )
    );
    if (threeColMatch) {
      const name = cleanItemName(threeColMatch[1]);
      const qty = Math.max(1, Math.min(999, Number(threeColMatch[2]) || 1));
      const hasExplicitMultiplier = /[xX×@]/.test(threeColMatch[3]);
      const unitPrice = parseIndoAmountToken(threeColMatch[4], 50);
      const subtotal = parseIndoAmountToken(threeColMatch[5], 50);
      if (
        name.length >= 2 &&
        unitPrice !== null &&
        subtotal !== null &&
        (Math.abs(qty * unitPrice - subtotal) <= 5 || (hasExplicitMultiplier && subtotal >= unitPrice))
      ) {
        items.push(makeItem(name, qty, unitPrice, subtotal));
        continue;
      }
    }

    // Pattern 2: Single line with leading qty — e.g. "2x Ice Americano 44.000" or "2 x Kopi Susu Rp 36.000"
    const leadQtyMatch = line.match(
      /^(\d{1,3})\s*[xX×]\s+([A-Za-z][A-Za-z0-9\s/&().+'%-]{1,65}?)\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{2,8})$/i
    );
    if (leadQtyMatch) {
      const qty = Math.max(1, Math.min(999, Number(leadQtyMatch[1]) || 1));
      const name = cleanItemName(leadQtyMatch[2]);
      const subtotal = parseIndoAmountToken(leadQtyMatch[3], 50);
      if (name.length >= 2 && subtotal !== null) {
        items.push(makeItem(name, qty, Math.round(subtotal / qty), subtotal));
        continue;
      }
    }

    // Pattern 3: Single line with trailing 2 columns (qty + subtotal) — e.g. "Nasi Goreng 1 32.000"
    const twoColMatch = line.match(
      /^([A-Za-z][A-Za-z0-9\s/&().+'%-]{1,60}?)\s+(\d{1,2})\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?)$/i
    );
    if (twoColMatch) {
      const name = cleanItemName(twoColMatch[1]);
      const qty = Number(twoColMatch[2]);
      const subtotal = parseIndoAmountToken(twoColMatch[3], 50);
      if (name.length >= 2 && qty >= 1 && qty <= 50 && subtotal !== null && subtotal >= qty * 100) {
        items.push(makeItem(name, qty, Math.round(subtotal / qty), subtotal));
        continue;
      }
    }

    // Pattern 4: Simple single-line item + price — e.g. "ULTRA MILK 1L 19.500", "IDM KTG PLSTK  200", or "Teh Botol Rp 5000"
    const simpleMatch =
      line.match(
        /^([A-Za-z][A-Za-z0-9\s/&().+'%-]{1,65}?)\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?)$/i
      ) ??
      line.match(/^([A-Za-z][A-Za-z0-9\s/&().+'%-]{1,65}?)\s+rp\.?\s*(\d{2,8})$/i) ??
      line.match(/^([A-Za-z][A-Za-z0-9\s/&().+'%-]{1,65}?)\s{2,}(\d{3,8})$/i) ??
      (BAG_ITEM_HINT_REGEX.test(line)
        ? line.match(/^([A-Za-z][A-Za-z0-9\s/&().+'%-]{1,65}?)\s+(\d{3,4})$/i)
        : null);

    if (simpleMatch) {
      const name = cleanItemName(simpleMatch[1]);
      const subtotal = parseIndoAmountToken(simpleMatch[2], 50);
      if (
        name.length >= 2 &&
        subtotal !== null &&
        !/\b(total|subtotal|tunai|cash|kembali|harga\s*jual)\b/i.test(name)
      ) {
        items.push(normalizeItemFromTrailingQtyPrice(name, subtotal));
        continue;
      }
    }

    // Pattern 5: Two-line thermal receipt (Indomaret / Alfamidi / Alfamart)
    // Line i:   "ULTRA MILK FULL CREAM 1L"
    // Line i+1: "2 x 19.500   39.000"  or  "2   3300   6,600"
    if (i + 1 < endIndex) {
      const nextLine = lines[i + 1].trim();
      const twoLineMatch = nextLine.match(
        /^(\d{1,3})\s*(?:[xX×@]|pcs)?\s*(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{2,7})\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{2,8})$/i
      );
      const hasLetters = /[A-Za-z]{2,}/.test(line);
      const hasTrailingPrice = /\d{1,3}(?:[.,]\d{3})+$/.test(line);
      if (twoLineMatch && hasLetters && !hasTrailingPrice) {
        const qty = Math.max(1, Math.min(999, Number(twoLineMatch[1]) || 1));
        const unitPrice = parseIndoAmountToken(twoLineMatch[2], 50) ?? 0;
        const subtotal = parseIndoAmountToken(twoLineMatch[3], 50);
        const name = cleanItemName(line);
        if (name.length >= 2 && subtotal !== null) {
          items.push(makeItem(name, qty, unitPrice, subtotal));
          i += 1; // Consume line i+1
          continue;
        }
      }
    }
  }

  return items;
}

export function evaluateReceiptCrossCheck(params: {
  items: ReceiptLineItem[];
  totalAmount: number | null | undefined;
  discount?: number;
  tax?: number;
  serviceCharge?: number;
  rounding?: number;
}): ReceiptCrossCheck {
  const discount = Number.isFinite(params.discount) ? Math.max(0, Math.round(params.discount ?? 0)) : 0;
  const tax = Number.isFinite(params.tax) ? Math.max(0, Math.round(params.tax ?? 0)) : 0;
  const serviceCharge = Number.isFinite(params.serviceCharge)
    ? Math.max(0, Math.round(params.serviceCharge ?? 0))
    : 0;
  const rounding = Number.isFinite(params.rounding) ? Math.round(params.rounding ?? 0) : 0;
  const hasAdjustments = discount > 0 || tax > 0 || serviceCharge > 0 || rounding !== 0;

  const itemsSum = params.items.reduce((sum, item) => {
    const lineVal = Number.isFinite(item.subtotal) ? item.subtotal : Number.isFinite(item.price) ? item.price : 0;
    return sum + Math.max(0, Math.round(lineVal));
  }, 0);

  const expectedTotal = Math.max(0, itemsSum - discount + tax + serviceCharge + rounding);
  const expectedWithoutTax = Math.max(0, itemsSum - discount + serviceCharge + rounding);
  const normalizedTotal =
    typeof params.totalAmount === 'number' && Number.isFinite(params.totalAmount) && params.totalAmount > 0
      ? Math.round(params.totalAmount)
      : null;

  if (params.items.length === 0 || normalizedTotal === null) {
    return {
      itemsSum,
      expectedTotal,
      totalAmount: normalizedTotal,
      difference: 0,
      isMatched: false,
      status: 'no_items',
      hasAdjustments,
    };
  }

  if (
    Math.abs(normalizedTotal - expectedTotal) <= 5 ||
    (tax > 0 && Math.abs(normalizedTotal - expectedWithoutTax) <= 5) ||
    Math.abs(normalizedTotal - itemsSum) <= 5
  ) {
    return {
      itemsSum,
      expectedTotal,
      totalAmount: normalizedTotal,
      difference: 0,
      isMatched: true,
      status: 'matched',
      hasAdjustments,
    };
  }

  const effectiveExpected =
    tax > 0 && Math.abs(normalizedTotal - expectedWithoutTax) < Math.abs(normalizedTotal - expectedTotal)
      ? expectedWithoutTax
      : expectedTotal;

  return {
    itemsSum,
    expectedTotal: effectiveExpected,
    totalAmount: normalizedTotal,
    difference: normalizedTotal - effectiveExpected,
    isMatched: false,
    status: 'mismatch',
    hasAdjustments,
  };
}

function inferCategory(
  brandKey: string | null,
  merchant: string | undefined,
  rawLower: string,
  items: ReceiptLineItem[]
): string {
  const combined = `${merchant ?? ''} ${rawLower} ${items.map((it) => it.name).join(' ')}`.toLowerCase();

  if (brandKey === 'indomaret' || brandKey === 'alfamart' || brandKey === 'alfamidi' || brandKey === 'superindo') {
    return 'cat-groceries';
  }
  if (brandKey === 'pertamina' || brandKey === 'gojek' || brandKey === 'grab') {
    return 'cat-transport';
  }
  if (
    brandKey === 'pln' ||
    brandKey === 'pdam' ||
    brandKey === 'indihome' ||
    brandKey === 'biznet' ||
    brandKey === 'myrepublic' ||
    brandKey === 'internet' ||
    brandKey === 'telkomsel'
  ) {
    return 'cat-utilities';
  }
  if (brandKey === 'netflix' || brandKey === 'youtube' || brandKey === 'spotify' || brandKey === 'disney') {
    return 'cat-lifestyle';
  }
  if (brandKey === 'mcdonalds' || brandKey === 'starbucks') {
    return 'cat-food';
  }
  if (brandKey === 'tokopedia' || brandKey === 'shopee' || brandKey === 'amazon') {
    return 'cat-shopping';
  }

  // Specific keyword heuristics (merchant + receipt content)
  if (/\b(coffee|kopi|cafe|caffe|roastery|espresso|latte|cappuccino|americano|matcha|boba|bakery|resto|restaurant|warung|rm\b|ayam|nasi|mie|bakmi|bakso|soto|sate|burger|pizza|sushi|ramen|kitchen|eatery|bistro|kuliner)\b/i.test(combined)) {
    return 'cat-food';
  }
  if (/\b(apotek|apotik|kimia\s*farma|k-?24|guardian|watsons|klinik|rumah\s*sakit|rs\b|dokter|obat|vitamin|lab\b)\b/i.test(combined)) {
    return 'cat-health';
  }
  if (/\b(pertamina|shell|bp\b|vivo|spbu|bensin|pertamax|pertalite|solar|tol|parkir|kereta|kai|mrt|lrt|transjakarta|ojol|bandara)\b/i.test(combined)) {
    return 'cat-transport';
  }
  if (/\b(listrik|pln|pdam|air\s*bersih|wifi|wi-?fi|internet|pulsa|paket\s*data|token)\b/i.test(combined)) {
    return 'cat-utilities';
  }
  if (/\b(gramedia|toko\s*buku|buku|atk|fotokopi|kursus|sekolah|kampus)\b/i.test(combined)) {
    return 'cat-education';
  }
  if (/\b(xxi|cgv|cinepolis|bioskop|cinema|karaoke|billiard|gym|fitness|tiket\s*konser)\b/i.test(combined)) {
    return 'cat-lifestyle';
  }
  if (/\b(minimarket|supermarket|swalayan|hypermart|transmart|farmers|familymart|lawson|circle\s*k|sayur|buah|sembako|beras|grocer)\b/i.test(combined)) {
    return 'cat-groceries';
  }

  return 'cat-shopping';
}

export function parseReceiptText(rawText: string): ParsedReceiptData {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const lower = rawText.toLowerCase();
  const rawBrandKey = detectBrandKey(rawText);
  const safeRawBrandKey = rawBrandKey === 'cash' ? null : rawBrandKey;
  const rawBrand = getBrandByKey(safeRawBrandKey);

  const merchant = extractMerchant(lines, rawText, rawBrand?.label);
  const merchantBrandKey = detectBrandKey(merchant);
  const effectiveBrandKey = merchantBrandKey ?? safeRawBrandKey;
  const amount = extractAmount(lines);
  const discount = extractDiscount(lines);
  let tax = extractTax(lines);
  const serviceCharge = extractServiceCharge(lines);
  const rounding = extractRounding(lines);
  const date = extractDate(rawText);
  const items = extractItems(lines);

  const itemsSum = items.reduce((sum, it) => sum + it.subtotal, 0);
  if (
    tax &&
    amount !== undefined &&
    Math.abs(itemsSum - (discount ?? 0) + (serviceCharge ?? 0) + (rounding ?? 0) - amount) <= 5
  ) {
    tax = undefined;
  }

  const validation = evaluateReceiptCrossCheck({
    items,
    totalAmount: amount,
    discount,
    tax,
    serviceCharge,
    rounding,
  });

  const categoryId = inferCategory(effectiveBrandKey, merchant, lower, items);
  const description = merchant ? `Belanja di ${merchant}` : 'Transaksi dari Scan Nota';

  return {
    amount,
    merchant,
    date,
    discount,
    tax,
    serviceCharge,
    rounding,
    description,
    categoryId,
    items,
    validation,
    rawText,
  };
}
