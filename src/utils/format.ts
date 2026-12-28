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
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(date.getTime())) return dateStr;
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

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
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
  return roundMoney(balance);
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
  const parts = dateStr.split('-').map(Number);
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return getTodayYMD();
  const [y, m, d] = parts;
  if (frequency === 'weekly') {
    const date = new Date(y, m - 1, d);
    if (Number.isNaN(date.getTime())) return getTodayYMD();
    date.setDate(date.getDate() + 7);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  const targetMonthZero = frequency === 'monthly' ? m : m - 1;
  const targetYear = frequency === 'monthly' ? y : y + 1;
  const firstOfTarget = new Date(targetYear, targetMonthZero, 1);
  if (Number.isNaN(firstOfTarget.getTime())) return getTodayYMD();
  const maxDayInTarget = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate();
  const clampedDay = Math.max(1, Math.min(d, maxDayInTarget));
  return `${firstOfTarget.getFullYear()}-${String(firstOfTarget.getMonth() + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function daysUntil(dateStr: string): number {
  const parts = dateStr.split('-').map(Number);
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return 0;
  const [y, m, d] = parts;
  const target = new Date(y, m - 1, d);
  if (Number.isNaN(target.getTime())) return 0;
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
    if (tx.type === 'income') entry.income = roundMoney(entry.income + tx.amount);
    if (tx.type === 'expense') entry.expense = roundMoney(entry.expense + tx.amount);
  }
  for (const item of keys) {
    item.net = roundMoney(item.income - item.expense);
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
  const isGoalAllocation = (t: Transaction) =>
    t.categoryId === 'cat-saving-alloc' || Boolean(t.goalId);

  const monthIncome = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const monthConsumptionExpense = monthTx
    .filter((t) => t.type === 'expense' && !isGoalAllocation(t))
    .reduce((s, t) => s + t.amount, 0);

  // 1. Savings Rate (35 pts max, target >= 25%; goal allocations count as savings, not consumption)
  const savingsRate =
    monthIncome > 0 ? Math.max(0, (monthIncome - monthConsumptionExpense) / monthIncome) : 0;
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
    if (!acc.includeInNetWorth) continue;
    const bal = getAccountBalance(acc, state.transactions);
    if (bal < 0) {
      liabilities += Math.abs(bal);
    } else {
      positiveAssets += bal;
    }
  }
  const minExpenseFloor = state.settings.currency === 'IDR' ? 5_000_000 : 350;
  const avgMonthlyExpense = Math.max(monthConsumptionExpense, minExpenseFloor);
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
    insights.push(`Aset bersih mencukupi ±${reserveMonths.toFixed(1)} bulan pengeluaran — ketahanan dana darurat kuat.`);
  } else {
    insights.push(`Cadangan aset setara ±${reserveMonths.toFixed(1)} bulan pengeluaran. Target ideal minimal 6 bulan.`);
  }

  return { score, grade, savingsScore, budgetScore, liquidityScore, debtScore, insights };
}

export function exportTransactionsToCSV(state: FinanceState, transactions: Transaction[]): string {
  const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const accMap = new Map(state.accounts.map((a) => [a.id, a.name]));
  const memMap = new Map(state.members.map((m) => [m.id, m.name]));

  const escape = (rawVal: string) => {
    const cleaned = String(rawVal ?? '').replace(/[\r\n]+/g, ' ');
    const safe = /^\s*[=+\-@|]/.test(cleaned) || /^[\t]/.test(cleaned) ? `'${cleaned}` : cleaned;
    if (/[",\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
    return safe;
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

export function currencyAllowsDecimals(currency: CurrencyCode = 'IDR'): boolean {
  return (CURRENCY_CONFIG[currency]?.maxFrac ?? 0) > 0;
}

export function getCurrencySeparators(currency: CurrencyCode = 'IDR'): {
  thousands: ',' | '.';
  decimal: '.' | ',';
} {
  if (currency === 'USD' || currency === 'SGD') {
    return { thousands: ',', decimal: '.' };
  }
  return { thousands: '.', decimal: ',' };
}

export function formatCurrencyInput(
  value: number | string,
  currency: CurrencyCode = 'IDR',
  allowNegative = false
): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    const isNeg = allowNegative && value < 0;
    const abs = Math.abs(value);
    const { thousands, decimal } = getCurrencySeparators(currency);
    if (!currencyAllowsDecimals(currency)) {
      const formattedInt = String(Math.round(abs)).replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
      return `${isNeg ? '-' : ''}${getCurrencyPrefix(currency)}${formattedInt}`;
    }
    const rounded = roundMoney(abs);
    const [intPart, fracPart] = rounded.toFixed(2).split('.');
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
    const cleanFrac = fracPart.replace(/0+$/, '');
    return `${isNeg ? '-' : ''}${getCurrencyPrefix(currency)}${formattedInt}${cleanFrac ? `${decimal}${cleanFrac}` : ''}`;
  }

  const rawStr = String(value ?? '');
  const trimmed = rawStr.trim();
  if (!trimmed) return '';
  const isNeg = allowNegative && trimmed.startsWith('-');
  const { thousands, decimal } = getCurrencySeparators(currency);

  if (!currencyAllowsDecimals(currency)) {
    const digits = trimmed.replace(/\D/g, '');
    if (!digits) return isNeg ? `-${getCurrencyPrefix(currency)}` : '';
    const num = Number(digits);
    if (!Number.isFinite(num)) return '';
    const formattedDigits = String(Math.floor(num)).replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
    return `${isNeg ? '-' : ''}${getCurrencyPrefix(currency)}${formattedDigits}`;
  }

  // Strip currency prefix first so 'Rp.' dots don't collide with decimal separators
  const withoutPrefix = trimmed.replace(/^-?\s*(?:Rp\.?|S\$|\$|€)\s*/i, '');
  const sepEscaped = decimal === '.' ? '\\.' : ',';
  const thouEscaped = thousands === ',' ? ',' : '\\.';
  const cleaned = withoutPrefix.replace(new RegExp(thouEscaped, 'g'), '');
  const parts = cleaned.split(new RegExp(sepEscaped));
  const intRaw = (parts[0] ?? '').replace(/\D/g, '');
  const hasDecimal = parts.length > 1;
  const fracRaw = parts.slice(1).join('').replace(/\D/g, '').slice(0, 2);

  if (!intRaw && !fracRaw && !hasDecimal) {
    return isNeg ? `-${getCurrencyPrefix(currency)}` : '';
  }
  const intNum = intRaw ? Number(intRaw) : 0;
  if (!Number.isFinite(intNum)) return '';
  const formattedInt = String(Math.floor(intNum)).replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  return `${isNeg ? '-' : ''}${getCurrencyPrefix(currency)}${formattedInt}${hasDecimal ? `${decimal}${fracRaw}` : ''}`;
}

export function parseCurrencyInput(
  formatted: string,
  allowNegative = false,
  currency: CurrencyCode = 'IDR'
): number {
  const trimmed = formatted.trim();
  if (!trimmed) return 0;
  const isNeg = allowNegative && trimmed.startsWith('-');

  if (!currencyAllowsDecimals(currency)) {
    const digits = trimmed.replace(/\D/g, '');
    if (!digits) return 0;
    const num = Number(digits);
    if (!Number.isFinite(num)) return 0;
    return isNeg ? -num : num;
  }

  const { thousands, decimal } = getCurrencySeparators(currency);
  const withoutPrefix = trimmed.replace(/^-?\s*(?:Rp\.?|S\$|\$|€)\s*/i, '');
  const sepEscaped = decimal === '.' ? '\\.' : ',';
  const thouEscaped = thousands === ',' ? ',' : '\\.';
  const cleaned = withoutPrefix.replace(new RegExp(thouEscaped, 'g'), '');
  const parts = cleaned.split(new RegExp(sepEscaped));
  const intDigits = (parts[0] ?? '').replace(/\D/g, '') || '0';
  const fracDigits = parts.slice(1).join('').replace(/\D/g, '').slice(0, 2);
  const num = Number(fracDigits ? `${intDigits}.${fracDigits}` : intDigits);
  if (!Number.isFinite(num)) return 0;
  return roundMoney(isNeg ? -num : num);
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

