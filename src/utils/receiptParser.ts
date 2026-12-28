import { detectBrandKey, getBrandByKey } from '../data/brandCatalog';
import { getTodayYMD } from './format';

export interface ReceiptLineItem {
  name: string;
  qty: number;
  price: number;
}

export interface ParsedReceiptData {
  amount?: number;
  merchant?: string;
  date?: string;
  discount?: number;
  description?: string;
  categoryId?: string;
  items: ReceiptLineItem[];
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
  { pattern: /\bpertamina\b|\bspbu\b/i, name: 'Pertamina' },
];

const HEADER_NOISE_REGEX =
  /^(?:jl\.?|jalan|gg\.?|gang|rt\.?\s*\d|rw\.?\s*\d|telp|tlp|tel\.?|phone|hp\.?|fax|wa\.?|npwp|nib|no\.?\s*(?:nota|struk|bon|trx|trans|order|inv|ref)|nota|struk|receipt|kasir|cashier|operator|meja|table|tgl|tanggal|date|waktu|time|jam|welcome|selamat\s+datang|terima\s+kasih|thank\s+you|copy|reprint|struk\s+pembelian|bukti\s+pembayaran|pos\b|kode\s+toko|cabang|pt\.?\s+[a-z\s.]+tbk)\b/i;

const SUMMARY_START_REGEX =
  /\b(sub\s*-?\s*total|grand\s*total|total\s*bayar|total\s*belanja|total\s*tagihan|total\s*harga|total\s*item|total\s*qty|total\s*nett|net\s*total|jml\s*bayar|jumlah\s*bayar|tunai|cash|kembali|kembalian|change|qris|debit|kredit|credit|gopay|ovo|dana|shopeepay|edc|non\s*tunai|terima\s+kasih|thank\s+you|anda\s+hemat)\b/i;

const NON_ITEM_LINE_REGEX =
  /(diskon|disc\.?|voucher|potongan|promo|hemat|cashback|kupon|ppn|pb1|pajak|tax|service|servis|layanan|biaya|admin|rounding|pembulatan|kantong|kresek|plastik|ongkir|delivery|npwp|telp|tlp|kasir|cashier|jl\.|jalan|tanggal|tgl|waktu|time|no\.?\s*struk|no\.?\s*nota|order\s*id|ref\s*no|invoice|poin|point|member|pelanggan|customer|meja|table|dine\s*in|take\s*away)/i;

const SEPARATOR_REGEX = /^[\s\-=_*.:#/~+|]+$/;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

function formatYMDParts(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseIndoAmountToken(token: string, minVal = 500): number | null {
  const cleaned = token.replace(/[^\d.,]/g, '');
  if (!cleaned) return null;

  // Handle decimal ",00" or ".00" at end (e.g. 25.000,00 or 25,000.00)
  const withoutDecimals = cleaned.replace(/[.,]\d{2}$/, '');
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

function extractMerchant(lines: string[], rawText: string, brandLabel?: string): string | undefined {
  for (const entry of PT_MERCHANT_MAP) {
    if (entry.pattern.test(rawText)) {
      return entry.name;
    }
  }

  const topLines = lines.slice(0, 7);
  for (const line of topLines) {
    const cleaned = line.replace(/^[*#=\-_~.:|]+|[*#=\-_~.:|]+$/g, '').trim();
    if (cleaned.length < 3 || cleaned.length > 48) continue;
    if (SEPARATOR_REGEX.test(cleaned)) continue;
    if (HEADER_NOISE_REGEX.test(cleaned)) continue;
    if (SUMMARY_START_REGEX.test(cleaned)) continue;
    // Skip lines that look like a date/time or phone number
    if (/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(cleaned)) continue;
    if (/\b0\d{2,3}[-\s]?\d{5,}\b/.test(cleaned)) continue;
    // Must contain at least 3 letters and not be dominated by digits
    const letterCount = (cleaned.match(/[A-Za-z]/g) ?? []).length;
    const digitCount = (cleaned.match(/\d/g) ?? []).length;
    if (letterCount < 3 || digitCount > letterCount) continue;

    return formatMerchantName(cleaned);
  }

  return brandLabel;
}

function extractAmount(lines: string[]): number | undefined {
  const strongTotalRegex =
    /(grand\s*total|total\s*bayar|total\s*belanja|total\s*tagihan|jml\s*bayar|jumlah\s*bayar|net\s*total|total\s*nett|total\s*harga|harga\s*jual)/i;
  const generalTotalRegex = /\btotal\b/i;
  const paymentRegex =
    /\b(qris|debit|kredit|credit|transfer|gopay|ovo|dana|shopeepay|spay|edc|non\s*tunai|e-?wallet|card)\b/i;
  const ignoreRegex =
    /\b(tunai|cash|kembali|change|kembalian|diskon|disc\.?|voucher|potongan|hemat|promo|cashback|poin|point|ppn|pb1|pajak|tax|subtotal|sub\s*total)\b/i;
  const itemCountRegex = /\btotal\s*(item|qty|barang|pcs)\b/i;

  const candidates: Array<{ score: number; value: number; index: number }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (itemCountRegex.test(line)) continue;
    if (ignoreRegex.test(line) && !strongTotalRegex.test(line)) continue;

    const matches = line.match(
      /(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|(?:rp\.?\s*)\d{4,9}/gi
    );
    if (!matches) continue;

    const isStrongTotal = strongTotalRegex.test(line);
    const isGeneralTotal = generalTotalRegex.test(line) && !/sub\s*-?\s*total/i.test(line);
    const isPayment = paymentRegex.test(line);

    for (const m of matches) {
      const val = parseIndoAmountToken(m, 500);
      if (!val) continue;
      let score = 1;
      if (isStrongTotal) score = 12;
      else if (isGeneralTotal) score = 9;
      else if (isPayment) score = 6;
      else if (/bayar|tagihan|amount/i.test(line)) score = 5;

      // Prefer later occurrences on ties (summary sits near bottom of receipt)
      candidates.push({ score, value: val, index: i });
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
    // Skip percentage-only mentions without monetary value (e.g. "Diskon 10%")
    const matches = line.match(
      /[-(\s]*(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?\)?|[-(\s]*(?:rp\.?\s*)\d{3,8}\)?/gi
    );
    if (!matches || matches.length === 0) continue;

    // Pick the rightmost currency token on the discount line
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

  for (let i = startIndex; i < endIndex && items.length < 30; i++) {
    const line = lines[i].trim();
    if (line.length < 3 || SEPARATOR_REGEX.test(line)) continue;
    if (HEADER_NOISE_REGEX.test(line) || NON_ITEM_LINE_REGEX.test(line)) continue;
    if (/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(line)) continue;

    // Pattern 1: Single line with leading qty — e.g. "2x Ice Americano 44.000" or "2 x Kopi Susu Rp 36.000"
    const leadQtyMatch = line.match(
      /^(\d{1,2})\s*[xX×]\s+([A-Za-z][A-Za-z0-9\s/&().+'%-]{1,65}?)\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{4,8})$/i
    );
    if (leadQtyMatch) {
      const qty = Math.max(1, Math.min(999, Number(leadQtyMatch[1]) || 1));
      const name = cleanItemName(leadQtyMatch[2]);
      const price = parseIndoAmountToken(leadQtyMatch[3], 100);
      if (name.length >= 2 && price) {
        items.push({ name, qty, price });
        continue;
      }
    }

    // Pattern 2: Single line with trailing qty + unit/total price — e.g. "INDOMIE GORENG 2 3.500 7.000" or "Nasi Goreng 1 32.000"
    const qtyPriceMatch = line.match(
      /^([A-Za-z][A-Za-z0-9\s/&().+'%-]{1,60}?)\s+(\d{1,2})(?:\s*[xX×]?\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?))?\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?)$/i
    );
    if (qtyPriceMatch) {
      const name = cleanItemName(qtyPriceMatch[1]);
      const qty = Math.max(1, Math.min(999, Number(qtyPriceMatch[2]) || 1));
      const price = parseIndoAmountToken(qtyPriceMatch[4], 100);
      if (name.length >= 2 && price) {
        items.push({ name, qty, price });
        continue;
      }
    }

    // Pattern 3: Simple single-line item + price — e.g. "ULTRA MILK 1L 19.500"
    const simpleMatch = line.match(
      /^([A-Za-z][A-Za-z0-9\s/&().+'%-]{1,65}?)\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?)$/i
    );
    if (simpleMatch) {
      const name = cleanItemName(simpleMatch[1]);
      const price = parseIndoAmountToken(simpleMatch[2], 100);
      if (name.length >= 2 && price && !/\b(total|subtotal|tunai|cash|kembali)\b/i.test(name)) {
        items.push({ name, qty: 1, price });
        continue;
      }
    }

    // Pattern 4: Two-line thermal receipt (Indomaret / Alfamidi / Alfamart)
    // Line i:   "ULTRA MILK FULL CREAM 1L"
    // Line i+1: "2 x 19.500   39.000"  or  "2   19.500   39.000"
    if (i + 1 < endIndex) {
      const nextLine = lines[i + 1].trim();
      const twoLineMatch = nextLine.match(
        /^(\d{1,3})\s*(?:[xX×@]|pcs)?\s*(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{3,7})\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{3,8})$/i
      );
      const hasLetters = /[A-Za-z]{2,}/.test(line);
      const hasTrailingPrice = /\d{1,3}(?:[.,]\d{3})+$/.test(line);
      if (twoLineMatch && hasLetters && !hasTrailingPrice) {
        const qty = Math.max(1, Math.min(999, Number(twoLineMatch[1]) || 1));
        const name = cleanItemName(line);
        const price = parseIndoAmountToken(twoLineMatch[3], 100);
        if (name.length >= 2 && price) {
          items.push({ name, qty, price });
          i += 1; // Consume line i+1
          continue;
        }
      }
    }
  }

  return items;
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
  const date = extractDate(rawText);
  const items = extractItems(lines);
  const categoryId = inferCategory(effectiveBrandKey, merchant, lower, items);
  const description = merchant ? `Belanja di ${merchant}` : 'Transaksi dari Scan Nota';

  return {
    amount,
    merchant,
    date,
    discount,
    description,
    categoryId,
    items,
    rawText,
  };
}
