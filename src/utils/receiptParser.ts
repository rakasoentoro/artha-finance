import { detectBrandKey, getBrandByKey } from '../data/brandCatalog';
import { getTodayYMD } from './format';

export interface ParsedReceiptData {
  amount?: number;
  merchant?: string;
  date?: string;
  description?: string;
  categoryId?: string;
  rawText: string;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  januari: '01',
  feb: '02',
  februari: '02',
  mar: '03',
  maret: '03',
  apr: '04',
  april: '04',
  mei: '05',
  may: '05',
  jun: '06',
  juni: '06',
  jul: '07',
  juli: '07',
  agu: '08',
  ags: '08',
  agustus: '08',
  aug: '08',
  sep: '09',
  sept: '09',
  september: '09',
  okt: '10',
  oct: '10',
  oktober: '10',
  nov: '11',
  november: '11',
  des: '12',
  dec: '12',
  desember: '12',
};

function parseIndoAmountToken(token: string): number | null {
  const cleaned = token.replace(/[^\d.,]/g, '');
  if (!cleaned) return null;

  // Handle decimal ",00" or ".00" at end
  const withoutDecimals = cleaned.replace(/[.,]\d{2}$/, '');
  const digits = withoutDecimals.replace(/\D/g, '');
  if (!digits) return null;
  const val = Number(digits);
  if (!Number.isFinite(val) || val < 500 || val > 500_000_000) return null;
  return val;
}

function extractAmount(lines: string[]): number | undefined {
  const totalRegex = /(grand\s*total|total\s*bayar|total\s*belanja|total\s*tagihan|jml\s*bayar|amount|subtotal|total)/i;
  const ignoreRegex = /(tunai|cash|kembali|change|kembalian|diskon|discount|hemat|poin|point)/i;

  const candidates: Array<{ score: number; value: number }> = [];

  for (const line of lines) {
    if (ignoreRegex.test(line) && !/total/i.test(line)) continue;
    const isTotalLine = totalRegex.test(line);
    const matches = line.match(/(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|(?:rp\.?\s*)\d{4,9}/gi);
    if (!matches) continue;

    for (const m of matches) {
      const val = parseIndoAmountToken(m);
      if (!val) continue;
      let score = 1;
      if (/grand\s*total|total\s*bayar|total\s*tagihan/i.test(line)) score = 10;
      else if (/total/i.test(line)) score = 7;
      else if (/qris|debit|kredit|transfer|bayar/i.test(line)) score = 4;
      else if (isTotalLine) score = 6;
      candidates.push({ score, value: val });
    }
  }

  if (candidates.length === 0) return undefined;
  candidates.sort((a, b) => b.score - a.score || b.value - a.value);
  return candidates[0].value;
}

function extractDate(text: string): string | undefined {
  // DD/MM/YYYY or DD-MM-YYYY
  const m1 = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2}|\d{2})\b/);
  if (m1) {
    const day = Number(m1[1]);
    const month = Number(m1[2]);
    let year = Number(m1[3]);
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // DD MMM YYYY
  const m2 = text.match(/\b(\d{1,2})\s+([A-Za-z]+)\s+(20\d{2})\b/);
  if (m2) {
    const day = Number(m2[1]);
    const monthStr = MONTH_MAP[m2[2].toLowerCase()];
    const year = Number(m2[3]);
    if (monthStr && day >= 1 && day <= 31) {
      return `${year}-${monthStr}-${String(day).padStart(2, '0')}`;
    }
  }

  return getTodayYMD();
}

function inferCategory(brandKey: string | null, rawLower: string): string {
  if (brandKey === 'indomaret' || brandKey === 'alfamart' || brandKey === 'superindo') {
    return 'cat-groceries';
  }
  if (brandKey === 'pertamina' || brandKey === 'gojek' || brandKey === 'grab') {
    return 'cat-transport';
  }
  if (brandKey === 'pln' || brandKey === 'pdam' || brandKey === 'indihome' || brandKey === 'biznet' || brandKey === 'internet') {
    return 'cat-utilities';
  }
  if (brandKey === 'netflix' || brandKey === 'youtube' || brandKey === 'spotify') {
    return 'cat-lifestyle';
  }
  if (brandKey === 'mcdonalds' || brandKey === 'starbucks') {
    return 'cat-food';
  }
  if (brandKey === 'tokopedia' || brandKey === 'shopee') {
    return 'cat-shopping';
  }
  if (/apotek|kimia farma|guardian|klinik|obat|dokter|rs\b/i.test(rawLower)) return 'cat-health';
  if (/kopi|cafe|resto|makan|warung|bakery|nasi|bakmi|ayam/i.test(rawLower)) return 'cat-food';
  if (/bensin|spbu|tol|parkir|kereta|mrt|ojol/i.test(rawLower)) return 'cat-transport';
  if (/listrik|pln|air|wifi|internet|pulsa|token/i.test(rawLower)) return 'cat-utilities';
  if (/sayur|buah|sembako|beras|market|mart|swalayan/i.test(rawLower)) return 'cat-groceries';
  return 'cat-shopping';
}

export function parseReceiptText(rawText: string): ParsedReceiptData {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const lower = rawText.toLowerCase();
  const brandKey = detectBrandKey(rawText);
  const brand = getBrandByKey(brandKey);

  const merchant =
    brand?.label ??
    lines.find((l) => l.length >= 3 && l.length <= 36 && /[A-Za-z]{3,}/.test(l) && !/^(jl\.|jalan|telp|npwp|nota|struk|kasir)/i.test(l));

  const amount = extractAmount(lines);
  const date = extractDate(rawText);
  const categoryId = inferCategory(brandKey, lower);
  const description = merchant ? `Belanja di ${merchant}` : 'Transaksi dari Scan Nota';

  return {
    amount,
    merchant,
    date,
    description,
    categoryId,
    rawText,
  };
}
