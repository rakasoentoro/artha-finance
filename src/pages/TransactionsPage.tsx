import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowUp,
  ArrowUpRight,
  ArrowsDownUp,
  CalendarBlank,
  DownloadSimple,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Scales,
  Sparkle,
  Trash,
  X,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { Transaction, TransactionType } from '../types/finance';
import {
  downloadFile,
  formatCurrency,
  formatDateID,
  getMonthKey,
  getTodayYMD,
} from '../utils/format';
import { exportTransactionsToSpreadsheetCSV } from '../utils/spreadsheet';
import { BrandLogo } from '../components/BrandLogo';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ArthaMascot, CategoryMascotAvatar } from '../components/mascot/ArthaMascot';
import './TransactionsPage.css';

interface TransactionsPageProps {
  initialCategoryFilter?: string;
  onEditTransaction: (tx: Transaction) => void;
  onViewReceipt?: (tx: Transaction) => void;
  onNewTransaction: () => void;
}

type SortKey = 'date' | 'description' | 'amount';

interface DailyGroup {
  date: string;
  items: Transaction[];
  income: number;
  expense: number;
  transfer: number;
  net: number;
}

const TYPE_OPTIONS: Array<{
  value: 'all' | TransactionType;
  label: string;
  dotColor?: string;
  modifier?: string;
}> = [
  { value: 'all', label: 'Semua' },
  { value: 'expense', label: 'Pengeluaran', dotColor: 'var(--accent-coral)', modifier: 'txp-type-pill--expense' },
  { value: 'income', label: 'Pemasukan', dotColor: 'var(--accent-emerald)', modifier: 'txp-type-pill--income' },
  { value: 'transfer', label: 'Transfer', dotColor: 'var(--accent-blue)', modifier: 'txp-type-pill--transfer' },
];

const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: 'date', label: 'Tanggal' },
  { key: 'amount', label: 'Nominal' },
  { key: 'description', label: 'Nama' },
];

function getYesterdayYMD(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatLongDateID(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) {
    return formatDateID(dateStr, 'medium');
  }
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(date.getTime())) {
    return formatDateID(dateStr, 'medium');
  }
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function getFriendlyGroupTitle(
  dateStr: string,
  todayYMD: string,
  yesterdayYMD: string
): { primary: string; secondary?: string; isToday: boolean } {
  if (dateStr === todayYMD) {
    return { primary: 'Hari Ini', secondary: formatDateID(dateStr, 'medium'), isToday: true };
  }
  if (dateStr === yesterdayYMD) {
    return { primary: 'Kemarin', secondary: formatDateID(dateStr, 'medium'), isToday: false };
  }
  return { primary: formatLongDateID(dateStr), isToday: false };
}

export function TransactionsPage({
  initialCategoryFilter = 'all',
  onEditTransaction,
  onViewReceipt,
  onNewTransaction,
}: TransactionsPageProps) {
  const { state, deleteTransaction, pushToast } = useFinance();
  const { currency, privacyMode } = state.settings;

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [memberFilter, setMemberFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter);
  const [monthFilter, setMonthFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [confirmDelete, setConfirmDelete] = useState<Transaction | null>(null);

  const catMap = useMemo(() => new Map(state.categories.map((c) => [c.id, c])), [state.categories]);
  const accMap = useMemo(() => new Map(state.accounts.map((a) => [a.id, a])), [state.accounts]);
  const memberMap = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members]);

  const todayYMD = useMemo(() => getTodayYMD(), []);
  const yesterdayYMD = useMemo(() => getYesterdayYMD(), []);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    state.transactions.forEach((tx) => set.add(getMonthKey(tx.date)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [state.transactions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = state.transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      const effectiveMemberId = tx.memberId ?? accMap.get(tx.accountId)?.ownerMemberId;
      if (memberFilter !== 'all' && effectiveMemberId !== memberFilter) return false;
      if (accountFilter !== 'all' && tx.accountId !== accountFilter && tx.toAccountId !== accountFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      if (monthFilter !== 'all' && getMonthKey(tx.date) !== monthFilter) return false;
      if (q) {
        const catName = catMap.get(tx.categoryId)?.name.toLowerCase() ?? '';
        const accName = accMap.get(tx.accountId)?.name.toLowerCase() ?? '';
        const toAccName = tx.toAccountId ? (accMap.get(tx.toAccountId)?.name.toLowerCase() ?? '') : '';
        const memName = effectiveMemberId ? (memberMap.get(effectiveMemberId)?.name.toLowerCase() ?? '') : '';
        const hay = `${tx.description} ${tx.merchant ?? ''} ${tx.notes ?? ''} ${catName} ${accName} ${toAccName} ${memName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'date') cmp = a.date.localeCompare(b.date);
      else if (sortKey === 'description') cmp = a.description.localeCompare(b.description);
      else cmp = a.amount - b.amount;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    state.transactions,
    typeFilter,
    memberFilter,
    accountFilter,
    categoryFilter,
    monthFilter,
    query,
    sortKey,
    sortDir,
    catMap,
    accMap,
    memberMap,
  ]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') income += tx.amount;
      if (tx.type === 'expense') expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  const dailyGroups = useMemo<DailyGroup[]>(() => {
    const map = new Map<string, DailyGroup>();
    for (const tx of filtered) {
      let group = map.get(tx.date);
      if (!group) {
        group = { date: tx.date, items: [], income: 0, expense: 0, transfer: 0, net: 0 };
        map.set(tx.date, group);
      }
      group.items.push(tx);
      if (tx.type === 'income') group.income += tx.amount;
      else if (tx.type === 'expense') group.expense += tx.amount;
      else group.transfer += tx.amount;
      group.net = group.income - group.expense;
    }
    return Array.from(map.values());
  }, [filtered]);

  const hasActiveFilters =
    query !== '' ||
    typeFilter !== 'all' ||
    memberFilter !== 'all' ||
    accountFilter !== 'all' ||
    categoryFilter !== 'all' ||
    monthFilter !== 'all';

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'description' ? 'asc' : 'desc');
    }
  };

  const handleExportCSV = () => {
    const csv = exportTransactionsToSpreadsheetCSV(state, filtered);
    downloadFile(csv, `artha-keluarga-transaksi-${getTodayYMD()}.csv`, 'text/csv;charset=utf-8;');
    pushToast({
      title: 'CSV berhasil diunduh',
      description: `${filtered.length} transaksi diekspor.`,
      variant: 'success',
    });
  };

  const resetFilters = () => {
    setQuery('');
    setTypeFilter('all');
    setMemberFilter('all');
    setAccountFilter('all');
    setCategoryFilter('all');
    setMonthFilter('all');
  };

  const renderTransactionRow = (tx: Transaction, showInlineDate = false) => {
    const cat = catMap.get(tx.categoryId);
    const acc = accMap.get(tx.accountId);
    const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
    const effectiveMemberId = tx.memberId ?? acc?.ownerMemberId;
    const member = effectiveMemberId ? memberMap.get(effectiveMemberId) : undefined;
    const isIncome = tx.type === 'income';
    const isTransfer = tx.type === 'transfer';
    const hasOcrNote = Boolean(tx.receiptNote);
    const noteLine = [tx.merchant, tx.notes].filter(Boolean).join(' · ');

    return (
      <div key={tx.id} className="txp-row" role="listitem">
        <button
          type="button"
          className="txp-row-main"
          onClick={() => (onViewReceipt ? onViewReceipt(tx) : onEditTransaction(tx))}
          aria-label={`Lihat detail transaksi ${tx.description}`}
        >
          <span className="txp-avatar-wrap">
            <BrandLogo
              text={`${tx.merchant ?? ''} ${tx.description}`}
              size={42}
              fallback={
                <CategoryMascotAvatar
                  categoryId={tx.categoryId}
                  iconName={cat?.icon}
                  type={tx.type}
                  size={42}
                />
              }
            />
          </span>

          <div className="txp-row-info">
            <div className="txp-row-title-line">
              <span className="txp-row-title">{tx.description}</span>
              {hasOcrNote && (
                <span className="txp-ocr-badge">
                  <Sparkle size={11} weight="fill" aria-hidden="true" />
                  Scan OCR
                </span>
              )}
            </div>

            <div className="txp-row-meta">
              <span
                className={`txp-cat-chip ${
                  isTransfer ? 'txp-cat-chip--transfer' : isIncome ? 'txp-cat-chip--income' : ''
                }`}
              >
                {isTransfer ? 'Transfer' : (cat?.name ?? 'Umum')}
              </span>
              <span className="txp-meta-wallet">
                {isTransfer ? `${acc?.name ?? ''} → ${toAcc?.name ?? ''}` : (acc?.name ?? '-')}
              </span>
              {member && (
                <>
                  <span className="txp-meta-sep" aria-hidden="true">•</span>
                  <span className="txp-meta-member">
                    <span
                      className="txp-member-dot"
                      style={{ background: member.color }}
                      aria-hidden="true"
                    />
                    {member.name}
                  </span>
                </>
              )}
            </div>

            {noteLine && <div className="txp-row-note">{noteLine}</div>}
          </div>
        </button>

        <div className="txp-row-end">
          <div className="txp-amount-block">
            <span
              className={`txp-amount ${
                isIncome ? 'txp-amount--income' : isTransfer ? 'txp-amount--transfer' : ''
              }`}
            >
              {isIncome ? '+' : isTransfer ? '' : '-'}
              {formatCurrency(tx.amount, currency, privacyMode)}
            </span>
            {showInlineDate && (
              <span className="txp-amount-date mono-num">{formatDateID(tx.date, 'short')}</span>
            )}
          </div>

          <div className="txp-row-actions">
            <button
              type="button"
              className="txp-icon-btn"
              onClick={() => onEditTransaction(tx)}
              aria-label={`Edit transaksi ${tx.description}`}
              title="Edit transaksi"
            >
              <PencilSimple size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="txp-icon-btn txp-icon-btn--danger"
              onClick={() => setConfirmDelete(tx)}
              aria-label={`Hapus transaksi ${tx.description}`}
              title="Hapus transaksi"
            >
              <Trash size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="txp-root">
      {/* 1. Warm Summary Strip */}
      <section className="txp-summary-grid" aria-label="Ringkasan transaksi">
        <div className="txp-summary-card txp-summary-card--income">
          <div className="txp-summary-head">
            <span className="txp-summary-label-group">
              <span className="txp-summary-icon txp-summary-icon--income" aria-hidden="true">
                <ArrowDownLeft size={16} weight="bold" />
              </span>
              <span className="txp-summary-label">Uang Masuk</span>
            </span>
          </div>
          <div className="txp-summary-value txp-summary-value--income">
            +{formatCurrency(summary.income, currency, privacyMode)}
          </div>
          <span className="txp-summary-hint">Total dana masuk dari catatan ini</span>
        </div>

        <div className="txp-summary-card txp-summary-card--expense">
          <div className="txp-summary-head">
            <span className="txp-summary-label-group">
              <span className="txp-summary-icon txp-summary-icon--expense" aria-hidden="true">
                <ArrowUpRight size={16} weight="bold" />
              </span>
              <span className="txp-summary-label">Uang Keluar</span>
            </span>
          </div>
          <div className="txp-summary-value txp-summary-value--expense">
            -{formatCurrency(summary.expense, currency, privacyMode)}
          </div>
          <span className="txp-summary-hint">Total belanja &amp; tagihan tercatat</span>
        </div>

        <div
          className={`txp-summary-card txp-summary-card--net ${
            summary.net < 0 ? 'is-negative' : ''
          }`}
        >
          <div className="txp-summary-head">
            <span className="txp-summary-label-group">
              <span
                className={`txp-summary-icon txp-summary-icon--net ${
                  summary.net >= 0 ? 'is-positive' : 'is-negative'
                }`}
                aria-hidden="true"
              >
                <Scales size={16} weight="bold" />
              </span>
              <span className="txp-summary-label">Sisa Bersih</span>
            </span>
            <span className="txp-count-pill mono-num">{filtered.length} catatan</span>
          </div>
          <div
            className={`txp-summary-value ${
              summary.net >= 0 ? 'txp-summary-value--net-pos' : 'txp-summary-value--net-neg'
            }`}
          >
            {summary.net >= 0 ? '+' : ''}
            {formatCurrency(summary.net, currency, privacyMode)}
          </div>
          <span className="txp-summary-hint">
            {summary.net >= 0
              ? 'Arus kas masih aman & surplus'
              : 'Pengeluaran lebih besar dari pemasukan'}
          </span>
        </div>
      </section>

      {/* 2. Clean Filter Pill Panel */}
      <section className="txp-filter-card" aria-label="Filter transaksi">
        <div className="txp-filter-top">
          <div className="txp-search-box">
            <MagnifyingGlass size={17} className="txp-search-icon" aria-hidden="true" />
            <input
              id="tx-search-input"
              type="search"
              className="txp-search-input"
              placeholder="Cari belanja, toko, anggota, atau dompet..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Cari transaksi"
            />
            {query && (
              <button
                type="button"
                className="txp-search-clear"
                onClick={() => setQuery('')}
                aria-label="Hapus kata kunci pencarian"
              >
                <X size={13} weight="bold" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="txp-filter-actions">
            {hasActiveFilters && (
              <button type="button" className="txp-pill-btn txp-pill-btn--ghost" onClick={resetFilters}>
                <X size={14} weight="bold" aria-hidden="true" />
                Reset
              </button>
            )}
            <button
              type="button"
              className="txp-pill-btn"
              onClick={handleExportCSV}
              disabled={filtered.length === 0}
            >
              <DownloadSimple size={15} weight="bold" aria-hidden="true" />
              Ekspor CSV
            </button>
          </div>
        </div>

        {/* Scrollable Quick Type Filter Pills */}
        <div className="txp-type-row" role="group" aria-label="Filter cepat tipe transaksi">
          {TYPE_OPTIONS.map((opt) => {
            const isActive = typeFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`txp-type-pill ${opt.modifier ?? ''}`}
                aria-pressed={isActive}
                onClick={() => setTypeFilter(opt.value)}
              >
                {opt.dotColor && (
                  <span
                    className="txp-type-dot"
                    style={{ background: opt.dotColor }}
                    aria-hidden="true"
                  />
                )}
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Dropdown Pill Filters & Sort Controls */}
        <div className="txp-filter-bottom">
          <div className="txp-select-group">
            <select
              className={`txp-pill-select ${memberFilter !== 'all' ? 'is-active' : ''}`}
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              aria-label="Filter anggota keluarga"
            >
              <option value="all">Semua Anggota</option>
              {state.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.roleLabel})
                </option>
              ))}
            </select>

            <select
              className={`txp-pill-select ${accountFilter !== 'all' ? 'is-active' : ''}`}
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              aria-label="Filter dompet"
            >
              <option value="all">Semua Dompet</option>
              {state.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              className={`txp-pill-select ${categoryFilter !== 'all' ? 'is-active' : ''}`}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter kategori"
            >
              <option value="all">Semua Kategori</option>
              {state.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              className={`txp-pill-select mono-num ${monthFilter !== 'all' ? 'is-active' : ''}`}
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter bulan"
            >
              <option value="all">Semua Bulan</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatDateID(`${m}-01`, 'month')}
                </option>
              ))}
            </select>
          </div>

          <div className="txp-sort-group" role="group" aria-label="Urutkan transaksi">
            <span className="txp-sort-label">Urutkan</span>
            <div className="txp-sort-track">
              {SORT_OPTIONS.map((opt) => {
                const isActive = sortKey === opt.key;
                const dirLabel = sortDir === 'asc' ? 'naik' : 'turun';
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className="txp-sort-pill"
                    aria-pressed={isActive}
                    aria-label={
                      isActive
                        ? `Urutkan berdasarkan ${opt.label}, saat ini ${dirLabel}`
                        : `Urutkan berdasarkan ${opt.label}`
                    }
                    onClick={() => handleSort(opt.key)}
                  >
                    {opt.label}
                    {isActive ? (
                      sortDir === 'asc' ? (
                        <ArrowUp size={12} weight="bold" aria-hidden="true" />
                      ) : (
                        <ArrowDown size={12} weight="bold" aria-hidden="true" />
                      )
                    ) : (
                      <ArrowsDownUp size={12} aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Grouped Transaction List or Empty State */}
      {filtered.length === 0 ? (
        <section className="txp-empty" aria-live="polite">
          <div className="txp-empty-mascot">
            <ArthaMascot mood="chill_expense" size={76} decorative />
          </div>
          <h3 className="txp-empty-title">
            {hasActiveFilters
              ? 'Belum ketemu catatan yang cocok'
              : 'Buku catatanmu masih kosong nih'}
          </h3>
          <p className="txp-empty-desc">
            {hasActiveFilters
              ? 'Coba ganti kata kunci pencarian atau reset filter biar semua catatanmu muncul lagi.'
              : 'Yuk mulai catat pemasukan atau pengeluaran pertama biar keuangan keluarga makin rapi.'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              className="btn btn-secondary txp-empty-btn"
              style={{ borderRadius: 'var(--radius-full)' }}
              onClick={resetFilters}
            >
              Reset Filter
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary txp-empty-btn"
              onClick={onNewTransaction}
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              Catat Transaksi
            </button>
          )}
        </section>
      ) : sortKey === 'date' ? (
        <div className="txp-groups" aria-label="Daftar transaksi dikelompokkan per tanggal">
          {dailyGroups.map((group) => {
            const heading = getFriendlyGroupTitle(group.date, todayYMD, yesterdayYMD);
            return (
              <section key={group.date} className="txp-group-card">
                <header className="txp-group-header">
                  <div className="txp-group-date-block">
                    <span
                      className={`txp-group-date-icon ${heading.isToday ? 'is-today' : ''}`}
                      aria-hidden="true"
                    >
                      <CalendarBlank size={15} weight={heading.isToday ? 'fill' : 'duotone'} />
                    </span>
                    <h3 className="txp-group-title">{heading.primary}</h3>
                    {heading.secondary && (
                      <span className="txp-group-subdate">{heading.secondary}</span>
                    )}
                    <span className="txp-group-count mono-num">
                      {group.items.length} catatan
                    </span>
                  </div>

                  <div className="txp-group-subtotals">
                    {group.income > 0 && (
                      <span className="txp-subtotal-pill txp-subtotal-pill--in">
                        +{formatCurrency(group.income, currency, privacyMode)}
                      </span>
                    )}
                    {group.expense > 0 && (
                      <span className="txp-subtotal-pill txp-subtotal-pill--out">
                        -{formatCurrency(group.expense, currency, privacyMode)}
                      </span>
                    )}
                    {group.income === 0 && group.expense === 0 && group.transfer > 0 && (
                      <span className="txp-subtotal-pill txp-subtotal-pill--net">
                        Transfer {formatCurrency(group.transfer, currency, privacyMode)}
                      </span>
                    )}
                  </div>
                </header>

                <div className="txp-list" role="list">
                  {group.items.map((tx) => renderTransactionRow(tx, false))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <section
          className="txp-group-card"
          aria-label={`Daftar transaksi diurutkan berdasarkan ${
            sortKey === 'amount' ? 'nominal' : 'nama'
          }`}
        >
          <header className="txp-group-header">
            <div className="txp-group-date-block">
              <span className="txp-group-date-icon" aria-hidden="true">
                <ArrowsDownUp size={15} weight="bold" />
              </span>
              <h3 className="txp-group-title">
                {sortKey === 'amount' ? 'Urutan Nominal' : 'Urutan Nama'}
              </h3>
              <span className="txp-group-subdate">
                {sortDir === 'asc'
                  ? sortKey === 'amount'
                    ? 'Terkecil dulu'
                    : 'A – Z'
                  : sortKey === 'amount'
                    ? 'Terbesar dulu'
                    : 'Z – A'}
              </span>
              <span className="txp-group-count mono-num">{filtered.length} catatan</span>
            </div>

            <button
              type="button"
              className="txp-pill-btn txp-pill-btn--ghost"
              style={{ minHeight: 30, padding: '0 12px', fontSize: '0.75rem' }}
              onClick={() => {
                setSortKey('date');
                setSortDir('desc');
              }}
            >
              <CalendarBlank size={13} aria-hidden="true" />
              Kelompokkan per Hari
            </button>
          </header>

          <div className="txp-list" role="list">
            {filtered.map((tx) => renderTransactionRow(tx, true))}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) deleteTransaction(confirmDelete.id);
        }}
        title="Hapus Transaksi?"
        message={`Transaksi "${confirmDelete?.description ?? ''}" sebesar ${
          confirmDelete ? formatCurrency(confirmDelete.amount, currency, privacyMode) : ''
        } akan dihapus dan saldo dompet terkait otomatis disesuaikan.`}
        confirmLabel="Hapus"
      />
    </div>
  );
}
