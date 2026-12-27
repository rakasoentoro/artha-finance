import type { FinanceState, Transaction, TransactionType } from '../types/finance';
import { getTodayYMD } from './format';

const SPREADSHEET_HEADERS = [
  'Tanggal',
  'Tipe',
  'Deskripsi',
  'Merchant',
  'Kategori',
  'Anggota',
  'Dompet Asal',
  'Dompet Tujuan',
  'Nominal',
  'Catatan',
] as const;

/** Neutralize spreadsheet formula injection (=, +, -, @, tab, CR at start of cell) */
function sanitizeCellForSpreadsheet(value: string): string {
  const trimmed = value ?? '';
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

function escapeCSV(val: string): string {
  const safe = sanitizeCellForSpreadsheet(val);
  if (/[",\n\r;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function escapeTSV(val: string): string {
  return sanitizeCellForSpreadsheet(val).replace(/[\t\r\n]+/g, ' ');
}

function buildRows(state: FinanceState): string[][] {
  const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const accMap = new Map(state.accounts.map((a) => [a.id, a.name]));
  const memMap = new Map(state.members.map((m) => [m.id, m.name]));

  return state.transactions.map((tx) => [
    tx.date,
    tx.type === 'income' ? 'Pemasukan' : tx.type === 'expense' ? 'Pengeluaran' : 'Transfer',
    tx.description,
    tx.merchant ?? '',
    tx.type === 'transfer' ? 'Transfer' : (catMap.get(tx.categoryId) ?? ''),
    tx.memberId ? (memMap.get(tx.memberId) ?? '') : '',
    accMap.get(tx.accountId) ?? '',
    tx.toAccountId ? (accMap.get(tx.toAccountId) ?? '') : '',
    String(tx.amount),
    tx.notes ?? '',
  ]);
}

/** Export transactions as UTF-8 BOM CSV directly compatible with Excel & Google Sheets */
export function exportTransactionsToSpreadsheetCSV(state: FinanceState): string {
  const rows = buildRows(state);
  const body = [SPREADSHEET_HEADERS as unknown as string[], ...rows]
    .map((r) => r.map(escapeCSV).join(','))
    .join('\r\n');
  return `\uFEFF${body}`;
}

/** Export transactions as TSV so users can paste directly into Google Sheets */
export function exportTransactionsToTSV(state: FinanceState): string {
  const rows = buildRows(state);
  return [SPREADSHEET_HEADERS as unknown as string[], ...rows]
    .map((r) => r.map(escapeTSV).join('\t'))
    .join('\n');
}

/** Export a ready-to-fill CSV template for Google Sheets / Excel */
export function exportSpreadsheetTemplateCSV(): string {
  const today = getTodayYMD();
  const sampleRows = [
    [today, 'Pengeluaran', 'Belanja Bulanan', 'Supermarket', 'Makanan & Minuman', '', 'Bank Utama', '', '250000', 'Contoh pengeluaran'],
    [today, 'Pemasukan', 'Gaji Bulanan', 'Perusahaan', 'Gaji', '', 'Bank Utama', '', '5000000', 'Contoh pemasukan'],
  ];
  const body = [SPREADSHEET_HEADERS as unknown as string[], ...sampleRows]
    .map((r) => r.map(escapeCSV).join(','))
    .join('\r\n');
  return `\uFEFF${body}`;
}

/** Validate that a user-provided spreadsheet URL is strictly an HTTPS Google Sheets URL */
export function isValidGoogleSheetsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'docs.google.com' &&
      parsed.pathname.startsWith('/spreadsheets/')
    );
  } catch {
    return false;
  }
}

function detectDelimiter(headerLine: string): string {
  const tabCount = (headerLine.match(/\t/g) ?? []).length;
  const semiCount = (headerLine.match(/;/g) ?? []).length;
  const commaCount = (headerLine.match(/,/g) ?? []).length;
  if (tabCount >= semiCount && tabCount >= commaCount && tabCount > 0) return '\t';
  if (semiCount > commaCount) return ';';
  return ',';
}

function parseDelimitedText(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const firstLineEnd = text.search(/\r?\n/);
  const firstLine = firstLineEnd === -1 ? text : text.slice(0, firstLineEnd);
  const delimiter = detectDelimiter(firstLine);

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) rows.push(row);
  return rows;
}

function normalizeDate(raw: string): string {
  const clean = raw.replace(/^'/, '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, '0');
    const m = dmy[2].padStart(2, '0');
    const y = dmy[3];
    return `${y}-${m}-${d}`;
  }
  return getTodayYMD();
}

function normalizeType(raw: string): TransactionType {
  const lower = raw.replace(/^'/, '').trim().toLowerCase();
  if (lower.includes('masuk') || lower === 'income' || lower === 'in') return 'income';
  if (lower.includes('transfer') || lower === 'pindah') return 'transfer';
  return 'expense';
}

function normalizeAmount(raw: string): number {
  const clean = raw.replace(/^'/, '').trim();
  // Remove currency symbols and thousand separators, keep digits
  const digits = clean.replace(/[^\d.,-]/g, '');
  if (!digits) return 0;
  // If format looks like 1.500.000 or 1,500,000 -> strip separators
  const normalized = digits.replace(/[.,](?=\d{3}(?:\D|$))/g, '').replace(',', '.');
  const num = Math.abs(Number(normalized));
  return Number.isFinite(num) ? Math.round(num) : 0;
}

export interface SpreadsheetImportResult {
  transactions: Omit<Transaction, 'id' | 'createdAt'>[];
  skipped: number;
}

const MAX_IMPORT_ROWS = 5000;

export function parseSpreadsheetTransactions(
  rawText: string,
  state: FinanceState
): SpreadsheetImportResult {
  const rows = parseDelimitedText(rawText);
  if (rows.length < 2) {
    return { transactions: [], skipped: 0 };
  }

  const headerNorm = rows[0].map((h) => h.toLowerCase().trim());
  const findCol = (patterns: string[], fallbackIdx: number) => {
    const idx = headerNorm.findIndex((h) => patterns.some((p) => h.includes(p)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  const colDate = findCol(['tanggal', 'date', 'tgl'], 0);
  const colType = findCol(['tipe', 'type', 'jenis'], 1);
  const colDesc = findCol(['deskripsi', 'description', 'keterangan', 'judul'], 2);
  const colMerchant = findCol(['merchant', 'toko', 'vendor'], 3);
  const colCat = findCol(['kategori', 'category'], 4);
  const colMem = findCol(['anggota', 'member', 'sumber'], 5);
  const colAcc = findCol(['dompet asal', 'rekening', 'dompet', 'account', 'wallet'], 6);
  const colToAcc = findCol(['dompet tujuan', 'tujuan', 'to_account'], 7);
  const colAmount = findCol(['nominal', 'jumlah', 'amount', 'nilai'], 8);
  const colNotes = findCol(['catatan', 'notes', 'note'], 9);

  const defaultAccountId = state.accounts[0]?.id ?? 'acc-main';
  const defaultMemberId = state.settings.activeMemberId || state.members[0]?.id;
  const defaultExpenseCatId =
    state.categories.find((c) => c.type === 'expense')?.id ?? state.categories[0]?.id ?? 'cat-other';
  const defaultIncomeCatId =
    state.categories.find((c) => c.type === 'income')?.id ?? state.categories[0]?.id ?? 'cat-salary';

  const transactions: Omit<Transaction, 'id' | 'createdAt'>[] = [];
  let skipped = 0;

  const limit = Math.min(rows.length, MAX_IMPORT_ROWS + 1);
  for (let i = 1; i < limit; i++) {
    const r = rows[i];
    const amount = normalizeAmount(r[colAmount] ?? '');
    const description = (r[colDesc] ?? '').replace(/^'/, '').trim();

    if (amount <= 0 && !description) {
      skipped++;
      continue;
    }

    const type = normalizeType(r[colType] ?? 'expense');
    const date = normalizeDate(r[colDate] ?? '');
    const merchant = (r[colMerchant] ?? '').replace(/^'/, '').trim() || undefined;
    const notes = (r[colNotes] ?? '').replace(/^'/, '').trim() || undefined;

    const catName = (r[colCat] ?? '').replace(/^'/, '').trim().toLowerCase();
    const matchedCat = state.categories.find((c) => c.name.toLowerCase() === catName);
    const categoryId =
      type === 'transfer'
        ? 'transfer'
        : matchedCat?.id ?? (type === 'income' ? defaultIncomeCatId : defaultExpenseCatId);

    const accName = (r[colAcc] ?? '').replace(/^'/, '').trim().toLowerCase();
    const matchedAcc = state.accounts.find((a) => a.name.toLowerCase() === accName);
    const accountId = matchedAcc?.id ?? defaultAccountId;

    const toAccName = (r[colToAcc] ?? '').replace(/^'/, '').trim().toLowerCase();
    const matchedToAcc = toAccName
      ? state.accounts.find((a) => a.name.toLowerCase() === toAccName)
      : undefined;

    const memName = (r[colMem] ?? '').replace(/^'/, '').trim().toLowerCase();
    const matchedMem = memName
      ? state.members.find((m) => m.name.toLowerCase() === memName)
      : undefined;

    transactions.push({
      type,
      amount: Math.max(1, amount),
      date,
      description: description || 'Transaksi Impor Spreadsheet',
      merchant,
      categoryId,
      accountId,
      toAccountId: type === 'transfer' ? matchedToAcc?.id : undefined,
      memberId: matchedMem?.id ?? defaultMemberId,
      notes,
    });
  }

  return { transactions, skipped };
}
