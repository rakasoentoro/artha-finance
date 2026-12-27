import type {
  Account,
  CurrencyCode,
  FinanceState,
  PeriodFilter,
  RecurrenceFrequency,
  Transaction,
} from '../types/finance';

const CURRENCY_CONFIG: Record<CurrencyCode, { locale: string; currency: string; maxFrac: number }> = {
  IDR: { locale: 'id-ID', currency: 'IDR', maxFrac: 0 },
  USD: { locale: 'en-US', currency: 'USD', maxFrac: 2 },
  SGD: { locale: 'en-SG', currency: 'SGD', maxFrac: 2 },
  EUR: { locale: 'de-DE', currency: 'EUR', maxFrac: 2 },
};

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'IDR',
  privacyMode = false
): string {
  if (privacyMode) {
    const symbol = currency === 'IDR' ? 'Rp' : currency === 'USD' ? '$' : currency === 'SGD' ? 'S$' : '€';
    return `${symbol} •••••••`;
  }
  const cfg = CURRENCY_CONFIG[currency] ?? CURRENCY_CONFIG.IDR;
  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.currency,
    maximumFractionDigits: cfg.maxFrac,
    minimumFractionDigits: 0,
  }).format(amount);
}

export function formatCompactCurrency(
  amount: number,
  currency: CurrencyCode = 'IDR',
  privacyMode = false
): string {
  if (privacyMode) return '••••';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const symbol = currency === 'IDR' ? 'Rp' : currency === 'USD' ? '$' : currency === 'SGD' ? 'S$' : '€';

  if (currency === 'IDR') {
    if (abs >= 1_000_000_000) return `${sign}${symbol}${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
    if (abs >= 1_000_000) return `${sign}${symbol}${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
    if (abs >= 1_000) return `${sign}${symbol}${Math.round(abs / 1_000)} rb`;
    return `${sign}${symbol}${Math.round(abs)}`;
  }

  if (abs >= 1_000_000) return `${sign}${symbol}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${symbol}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${symbol}${Math.round(abs)}`;
}

export function formatDateID(dateStr: string, style: 'short' | 'medium' | 'month' = 'medium'): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length < 3) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  if (style === 'month') {
    return new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit' }).format(date);
  }
  if (style === 'short') {
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(date);
  }
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7); // YYYY-MM
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayYMD(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function getAccountBalance(account: Account, transactions: Transaction[]): number {
  let balance = account.initialBalance;
  for (const tx of transactions) {
    if (tx.type === 'income' && tx.accountId === account.id) {
      balance += tx.amount;
    } else if (tx.type === 'expense' && tx.accountId === account.id) {
      balance -= tx.amount;
    } else if (tx.type === 'transfer') {
      if (tx.accountId === account.id) balance -= tx.amount;
      if (tx.toAccountId === account.id) balance += tx.amount;
    }
  }
  return balance;
}

export function getPeriodRange(period: PeriodFilter): { start: string | null; prevStart: string | null; prevEnd: string | null } {
  const now = new Date();
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  if (period === 'all') {
    return { start: null, prevStart: null, prevEnd: null };
  }
  if (period === 'this_month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0);
    return { start: fmt(start), prevStart: fmt(prevStart), prevEnd: fmt(prevEnd) };
  }
  if (period === '3_months') {
    const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const prevEnd = new Date(now.getFullYear(), now.getMonth() - 2, 0);
    return { start: fmt(start), prevStart: fmt(prevStart), prevEnd: fmt(prevEnd) };
  }
  if (period === '6_months') {
    const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    const prevEnd = new Date(now.getFullYear(), now.getMonth() - 5, 0);
    return { start: fmt(start), prevStart: fmt(prevStart), prevEnd: fmt(prevEnd) };
  }
  // this_year
  const start = new Date(now.getFullYear(), 0, 1);
  const prevStart = new Date(now.getFullYear() - 1, 0, 1);
  const prevEnd = new Date(now.getFullYear() - 1, 11, 31);
  return { start: fmt(start), prevStart: fmt(prevStart), prevEnd: fmt(prevEnd) };
}

export function advanceDueDate(dateStr: string, frequency: RecurrenceFrequency): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (frequency === 'weekly') {
    date.setDate(date.getDate() + 7);
  } else if (frequency === 'monthly') {
    date.setMonth(date.getMonth() + 1);
  } else {
    date.setFullYear(date.getFullYear() + 1);
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function daysUntil(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getRemainingDaysInMonth(): number {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.max(1, lastDay - now.getDate() + 1);
}

export interface MonthlySeriesPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export function computeMonthlySeries(transactions: Transaction[], monthsCount = 6): MonthlySeriesPoint[] {
  const now = new Date();
  const keys: MonthlySeriesPoint[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(d);
    keys.push({ monthKey: key, label, income: 0, expense: 0, net: 0 });
  }
  const map = new Map(keys.map((k) => [k.monthKey, k]));
  for (const tx of transactions) {
    const entry = map.get(getMonthKey(tx.date));
    if (!entry) continue;
    if (tx.type === 'income') entry.income += tx.amount;
    if (tx.type === 'expense') entry.expense += tx.amount;
  }
  for (const item of keys) {
    item.net = item.income - item.expense;
  }
  return keys;
}

export interface HealthScoreResult {
  score: number;
  grade: 'Sangat Sehat' | 'Sehat' | 'Perlu Perhatian' | 'Kritis';
  savingsScore: number;
  budgetScore: number;
  liquidityScore: number;
  debtScore: number;
  insights: string[];
}

export function computeFinancialHealth(state: FinanceState): HealthScoreResult {
  const currentMonth = getCurrentMonthKey();
  const monthTx = state.transactions.filter((t) => getMonthKey(t.date) === currentMonth);

  const monthIncome = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const monthExpense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

  // 1. Savings Rate (35 pts max, target >= 25%)
  const savingsRate = monthIncome > 0 ? Math.max(0, (monthIncome - monthExpense) / monthIncome) : 0;
  const savingsScore = Math.min(35, Math.round((savingsRate / 0.25) * 35));

  // 2. Budget Adherence (25 pts max)
  let budgetScore = 20;
  let overBudgetCount = 0;
  if (state.budgets.length > 0) {
    let withinCount = 0;
    for (const b of state.budgets) {
      const spent = monthTx
        .filter((t) => t.type === 'expense' && t.categoryId === b.categoryId)
        .reduce((s, t) => s + t.amount, 0);
      if (spent <= b.monthlyLimit) withinCount++;
      else overBudgetCount++;
    }
    budgetScore = Math.round((withinCount / state.budgets.length) * 25);
  }

  // 3. Liquid Reserve / Net Assets vs Monthly Expense (25 pts max, target >= 6 months)
  let positiveAssets = 0;
  let liabilities = 0;
  for (const acc of state.accounts) {
    const bal = getAccountBalance(acc, state.transactions);
    if (acc.type === 'credit' || bal < 0) {
      liabilities += Math.abs(Math.min(0, bal));
    } else {
      positiveAssets += bal;
    }
  }
  const avgMonthlyExpense = Math.max(monthExpense, 5_000_000);
  const reserveMonths = positiveAssets / avgMonthlyExpense;
  const liquidityScore = Math.min(25, Math.round((reserveMonths / 6) * 25));

  // 4. Debt Ratio (15 pts max, lower debt/assets is better)
  const debtRatio = positiveAssets > 0 ? liabilities / positiveAssets : liabilities > 0 ? 1 : 0;
  const debtScore = Math.max(0, Math.round((1 - Math.min(1, debtRatio * 2)) * 15));

  const score = Math.min(100, Math.max(0, savingsScore + budgetScore + liquidityScore + debtScore));
  const grade: HealthScoreResult['grade'] =
    score >= 82 ? 'Sangat Sehat' : score >= 65 ? 'Sehat' : score >= 45 ? 'Perlu Perhatian' : 'Kritis';

  const insights: string[] = [];
  if (savingsRate >= 0.25) {
    insights.push(`Rasio tabungan bulan ini ${(savingsRate * 100).toFixed(0)}% — melampaui standar sehat minimal 20–25%.`);
  } else if (monthIncome > 0) {
    insights.push(`Rasio tabungan saat ini ${(savingsRate * 100).toFixed(0)}%. Coba sisihkan minimal 20% pemasukan secara otomatis.`);
  }
  if (overBudgetCount > 0) {
    insights.push(`${overBudgetCount} kategori anggaran melewati batas bulan ini. Evaluasi pos pengeluaran terbesar Anda.`);
  } else if (state.budgets.length > 0) {
    insights.push('Seluruh pos anggaran bulan ini masih berada dalam batas aman.');
  }
  if (reserveMonths >= 6) {
    insights.push(`Aset likuid mencukupi ±${reserveMonths.toFixed(1)} bulan pengeluaran — ketahanan dana darurat kuat.`);
  } else {
    insights.push(`Cadangan aset setara ±${reserveMonths.toFixed(1)} bulan pengeluaran. Target ideal minimal 6 bulan.`);
  }

  return { score, grade, savingsScore, budgetScore, liquidityScore, debtScore, insights };
}

export function exportTransactionsToCSV(state: FinanceState, transactions: Transaction[]): string {
  const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const accMap = new Map(state.accounts.map((a) => [a.id, a.name]));
  const memMap = new Map(state.members.map((m) => [m.id, m.name]));

  const escape = (val: string) => {
    if (/[",\n]/.test(val)) return `"${val.replace(/"/g, '""')}"`;
    return val;
  };

  const headers = [
    'Tanggal',
    'Tipe',
    'Deskripsi',
    'Merchant',
    'Kategori',
    'Anggota / Sumber',
    'Dompet Asal',
    'Dompet Tujuan',
    'Nominal',
    'Catatan',
  ];
  const rows = transactions.map((tx) => [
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

  return [headers, ...rows].map((r) => r.map(escape).join(',')).join('\n');
}

export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function getCurrencyPrefix(currency: CurrencyCode = 'IDR'): string {
  if (currency === 'IDR') return 'Rp. ';
  if (currency === 'USD') return '$ ';
  if (currency === 'SGD') return 'S$ ';
  return '€ ';
}

export function formatCurrencyInput(value: number | string, currency: CurrencyCode = 'IDR', allowNegative = false): string {
  const rawStr = String(value ?? '');
  const isNeg = allowNegative && rawStr.trim().startsWith('-');
  const digits = rawStr.replace(/\D/g, '');
  if (!digits) return isNeg ? `-${getCurrencyPrefix(currency)}` : '';
  const num = Number(digits);
  if (!Number.isFinite(num)) return '';
  const sep = currency === 'USD' || currency === 'SGD' ? ',' : '.';
  const formattedDigits = String(Math.floor(num)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return `${isNeg ? '-' : ''}${getCurrencyPrefix(currency)}${formattedDigits}`;
}

export function parseCurrencyInput(formatted: string, allowNegative = false): number {
  const trimmed = formatted.trim();
  const isNeg = allowNegative && trimmed.startsWith('-');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  if (!Number.isFinite(num)) return 0;
  return isNeg ? -num : num;
}

export function getShortFirstName(fullName?: string | null): string {
  if (!fullName) return 'Keluarga';
  const first = fullName.trim().split(/\s+/)[0] || 'Keluarga';
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

export function formatAccountNumber(num?: string | null): string {
  if (!num) return '';
  const clean = num.replace(/\s+/g, '');
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

export function maskAccountNumber(num?: string | null): string {
  if (!num) return '';
  const clean = num.replace(/\s+/g, '');
  if (clean.length <= 4) return `•••• ${clean}`;
  const tail = clean.slice(-4);
  return `•••• •••• ${tail}`;
}

