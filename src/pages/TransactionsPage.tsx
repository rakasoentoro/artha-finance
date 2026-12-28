import { useMemo, useState } from 'react';
import {
  ArrowsDownUp,
  ArrowsLeftRight,
  DownloadSimple,
  FunnelSimple,
  MagnifyingGlass,
  PencilSimple,
  Plus,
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
import { CategoryIcon } from '../components/IconResolver';
import { BrandLogo } from '../components/BrandLogo';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface TransactionsPageProps {
  initialCategoryFilter?: string;
  onEditTransaction: (tx: Transaction) => void;
  onViewReceipt?: (tx: Transaction) => void;
  onNewTransaction: () => void;
}

type SortKey = 'date' | 'description' | 'amount';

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
        const memName = effectiveMemberId ? (memberMap.get(effectiveMemberId)?.name.toLowerCase() ?? '') : '';
        const hay = `${tx.description} ${tx.merchant ?? ''} ${tx.notes ?? ''} ${catName} ${accName} ${memName}`.toLowerCase();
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      {/* Summary Strip */}
      <div className="grid-3">
        <div className="card" style={{ padding: 'var(--space-4) var(--space-5)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            Total Pemasukan
          </div>
          <div
            className="mono-num"
            style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--accent-emerald)', marginTop: 4 }}
          >
            +{formatCurrency(summary.income, currency, privacyMode)}
          </div>
        </div>
        <div className="card" style={{ padding: 'var(--space-4) var(--space-5)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            Total Pengeluaran
          </div>
          <div className="mono-num" style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: 4 }}>
            -{formatCurrency(summary.expense, currency, privacyMode)}
          </div>
        </div>
        <div className="card" style={{ padding: 'var(--space-4) var(--space-5)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              Arus Kas Bersih
            </span>
            <span className="badge badge-neutral mono-num">{filtered.length} catatan</span>
          </div>
          <div
            className="mono-num"
            style={{
              fontSize: '1.25rem',
              fontWeight: 700,
              color: summary.net >= 0 ? 'var(--accent-blue)' : 'var(--accent-rose)',
              marginTop: 4,
            }}
          >
            {summary.net >= 0 ? '+' : ''}
            {formatCurrency(summary.net, currency, privacyMode)}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <section className="card" style={{ padding: 'var(--space-4)' }} aria-label="Filter transaksi">
        <div className="filter-bar">
          <div className="search-box">
            <MagnifyingGlass size={16} className="search-box-icon" aria-hidden="true" />
            <input
              id="tx-search-input"
              type="search"
              className="input"
              placeholder="Cari deskripsi, anggota, kategori, dompet..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Cari transaksi"
            />
          </div>

          <select
            className="select"
            style={{ width: 'auto', minWidth: 145 }}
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
            className="select"
            style={{ width: 'auto', minWidth: 135 }}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
            aria-label="Filter tipe transaksi"
          >
            <option value="all">Semua Tipe</option>
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
            <option value="transfer">Transfer</option>
          </select>

          <select
            className="select"
            style={{ width: 'auto', minWidth: 150 }}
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
            className="select"
            style={{ width: 'auto', minWidth: 160 }}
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
            className="select mono-num"
            style={{ width: 'auto', minWidth: 130 }}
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

          {hasActiveFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
              <X size={14} weight="bold" aria-hidden="true" />
              Reset
            </button>
          )}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportCSV}
            disabled={filtered.length === 0}
            style={{ marginInlineStart: 'auto' }}
          >
            <DownloadSimple size={15} weight="bold" aria-hidden="true" />
            Ekspor CSV
          </button>
        </div>
      </section>

      {/* Responsive Container-Query Data Table */}
      {filtered.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state-icon">
            <FunnelSimple size={24} weight="duotone" aria-hidden="true" />
          </div>
          <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)' }}>
            Tidak ada transaksi ditemukan
          </h3>
          <p style={{ fontSize: '0.875rem', maxWidth: 380 }}>
            {hasActiveFilters
              ? 'Coba ubah kata kunci pencarian atau reset filter untuk melihat semua catatan.'
              : 'Belum ada transaksi keluarga. Mulai catat pemasukan atau pengeluaran pertama Anda.'}
          </p>
          {hasActiveFilters ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
              Reset Filter
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={onNewTransaction}>
              <Plus size={15} weight="bold" aria-hidden="true" />
              Catat Transaksi
            </button>
          )}
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="tx-table-caption"
          className="table-wrapper"
        >
          <table className="data-table">
            <caption id="tx-table-caption" className="visually-hidden">
              Daftar buku transaksi keuangan keluarga
            </caption>
            <thead>
              <tr>
                <th aria-sort={sortKey === 'description' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" className="sort-btn" onClick={() => handleSort('description')}>
                    Transaksi
                    <ArrowsDownUp size={13} aria-hidden="true" />
                  </button>
                </th>
                <th>Kategori</th>
                <th>Dompet & Sumber</th>
                <th aria-sort={sortKey === 'date' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" className="sort-btn" onClick={() => handleSort('date')}>
                    Tanggal
                    <ArrowsDownUp size={13} aria-hidden="true" />
                  </button>
                </th>
                <th
                  className="align-end"
                  aria-sort={sortKey === 'amount' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    className="sort-btn"
                    style={{ marginInlineStart: 'auto' }}
                    onClick={() => handleSort('amount')}
                  >
                    Nominal
                    <ArrowsDownUp size={13} aria-hidden="true" />
                  </button>
                </th>
                <th className="align-end">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((tx) => {
                const cat = catMap.get(tx.categoryId);
                const acc = accMap.get(tx.accountId);
                const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
                const effectiveMemberId = tx.memberId ?? acc?.ownerMemberId;
                const member = effectiveMemberId ? memberMap.get(effectiveMemberId) : undefined;
                const isIncome = tx.type === 'income';
                const isTransfer = tx.type === 'transfer';

                return (
                  <tr key={tx.id}>
                    <th scope="row">
                      <button
                        type="button"
                        onClick={() => (onViewReceipt ? onViewReceipt(tx) : onEditTransaction(tx))}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          textAlign: 'start',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          width: '100%',
                        }}
                      >
                        <BrandLogo
                          text={`${tx.merchant ?? ''} ${tx.description}`}
                          size={36}
                          fallback={
                            <div
                              className="cat-avatar"
                              style={{
                                width: 36,
                                height: 36,
                                background: isTransfer
                                  ? 'var(--accent-blue-soft)'
                                  : `${cat?.color ?? '#3F6F7D'}1A`,
                                color: isTransfer ? 'var(--accent-blue)' : (cat?.color ?? 'var(--hero-teal)'),
                              }}
                            >
                              {isTransfer ? (
                                <ArrowsLeftRight size={16} weight="duotone" aria-hidden="true" />
                              ) : (
                                <CategoryIcon name={cat?.icon ?? 'DotsThreeCircle'} size={16} />
                              )}
                            </div>
                          }
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>{tx.description}</div>
                          {(tx.merchant || tx.notes) && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                              {[tx.merchant, tx.notes].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                      </button>
                    </th>
                    <td>
                      <span
                        className={`badge ${
                          isTransfer ? 'badge-blue' : isIncome ? 'badge-emerald' : 'badge-neutral'
                        }`}
                      >
                        {isTransfer ? 'Transfer' : (cat?.name ?? 'Umum')}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>
                      <div>
                        {isTransfer ? `${acc?.name ?? ''} → ${toAcc?.name ?? ''}` : (acc?.name ?? '-')}
                      </div>
                      {member && (
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: '0.72rem',
                            color: 'var(--text-muted)',
                            marginTop: 2,
                          }}
                        >
                          <span
                            className="legend-dot"
                            style={{ width: 6, height: 6, borderRadius: 99, background: member.color }}
                            aria-hidden="true"
                          />
                          {member.name}
                        </div>
                      )}
                    </td>
                    <td className="mono-num" style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                      {formatDateID(tx.date)}
                    </td>
                    <td
                      className="align-end mono-num"
                      style={{
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        color: isIncome
                          ? 'var(--accent-emerald)'
                          : isTransfer
                            ? 'var(--accent-blue)'
                            : 'var(--text-primary)',
                      }}
                    >
                      {isIncome ? '+' : isTransfer ? '' : '-'}
                      {formatCurrency(tx.amount, currency, privacyMode)}
                    </td>
                    <td className="align-end">
                      <div style={{ display: 'inline-flex', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon-sm"
                          onClick={() => onEditTransaction(tx)}
                          aria-label={`Edit transaksi ${tx.description}`}
                        >
                          <PencilSimple size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-icon-sm"
                          onClick={() => setConfirmDelete(tx)}
                          aria-label={`Hapus transaksi ${tx.description}`}
                        >
                          <Trash size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
