import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowsLeftRight,
  CalendarCheck,
  CheckCircle,
  PencilSimple,
  PiggyBank,
  Scales,
  TrendDown,
  TrendUp,
  UsersThree,
  Warning,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { NavSection, PeriodFilter, Transaction } from '../types/finance';
import {
  computeMonthlySeries,
  daysUntil,
  formatCompactCurrency,
  formatCurrency,
  formatDateID,
  getAccountBalance,
  getCurrentMonthKey,
  getMonthKey,
  getPeriodRange,
} from '../utils/format';
import { CashflowChart } from '../components/CashflowChart';
import { CategoryDonut } from '../components/CategoryDonut';
import { CategoryIcon } from '../components/IconResolver';

interface OverviewPageProps {
  onNavigate: (section: NavSection, filterCategoryId?: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onNewTransaction: (type?: 'income' | 'expense' | 'transfer') => void;
}

const PERIOD_LABELS: { id: PeriodFilter; label: string }[] = [
  { id: 'this_month', label: 'Bulan Ini' },
  { id: '3_months', label: '3 Bulan' },
  { id: '6_months', label: '6 Bulan' },
  { id: 'this_year', label: 'Tahun Ini' },
];

export function OverviewPage({
  onNavigate,
  onEditTransaction,
  onNewTransaction,
}: OverviewPageProps) {
  const { state, recordRecurringPayment } = useFinance();
  const [period, setPeriod] = useState<PeriodFilter>('this_month');
  const { currency, privacyMode } = state.settings;

  const catMap = useMemo(() => new Map(state.categories.map((c) => [c.id, c])), [state.categories]);
  const accMap = useMemo(() => new Map(state.accounts.map((a) => [a.id, a])), [state.accounts]);
  const memberMap = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members]);

  // Unified family Net Worth & total assets/liabilities
  const { netWorth, totalAssets, totalLiabilities } = useMemo(() => {
    let assets = 0;
    let liabilities = 0;
    for (const acc of state.accounts) {
      if (!acc.includeInNetWorth) continue;
      const bal = getAccountBalance(acc, state.transactions);
      if (bal >= 0) assets += bal;
      else liabilities += Math.abs(bal);
    }
    return { netWorth: assets - liabilities, totalAssets: assets, totalLiabilities: liabilities };
  }, [state.accounts, state.transactions]);

  // Period metrics & previous period delta (unified family ledger)
  const periodStats = useMemo(() => {
    const { start, prevStart, prevEnd } = getPeriodRange(period);
    let income = 0;
    let expense = 0;
    let prevIncome = 0;
    let prevExpense = 0;

    for (const tx of state.transactions) {
      if (!start || tx.date >= start) {
        if (tx.type === 'income') income += tx.amount;
        if (tx.type === 'expense') expense += tx.amount;
      } else if (prevStart && prevEnd && tx.date >= prevStart && tx.date <= prevEnd) {
        if (tx.type === 'income') prevIncome += tx.amount;
        if (tx.type === 'expense') prevExpense += tx.amount;
      }
    }

    const net = income - expense;
    const savingsRate = income > 0 ? ((income - expense) / income) * 100 : 0;
    const incomeDelta = prevIncome > 0 ? ((income - prevIncome) / prevIncome) * 100 : null;
    const expenseDelta = prevExpense > 0 ? ((expense - prevExpense) / prevExpense) * 100 : null;

    return { income, expense, net, savingsRate, incomeDelta, expenseDelta };
  }, [state.transactions, period]);

  // Funding source summary per family member (accounts + period income/expense)
  const memberSummaries = useMemo(() => {
    const { start } = getPeriodRange(period);
    return state.members.map((member) => {
      const ownedAccounts = state.accounts.filter((a) => a.ownerMemberId === member.id);
      const balance = ownedAccounts.reduce(
        (sum, acc) => sum + getAccountBalance(acc, state.transactions),
        0
      );
      let income = 0;
      let expense = 0;
      for (const tx of state.transactions) {
        if (start && tx.date < start) continue;
        const txMemberId = tx.memberId ?? accMap.get(tx.accountId)?.ownerMemberId;
        if (txMemberId !== member.id) continue;
        if (tx.type === 'income') income += tx.amount;
        if (tx.type === 'expense') expense += tx.amount;
      }
      return {
        member,
        walletCount: ownedAccounts.length,
        balance,
        income,
        expense,
      };
    });
  }, [state.members, state.accounts, state.transactions, period, accMap]);

  const monthlySeries = useMemo(
    () => computeMonthlySeries(state.transactions, 6),
    [state.transactions]
  );

  // Expense distribution for selected period
  const { slices, totalExpensePeriod } = useMemo(() => {
    const { start } = getPeriodRange(period);
    const byCat = new Map<string, number>();
    let total = 0;
    for (const tx of state.transactions) {
      if (tx.type !== 'expense') continue;
      if (start && tx.date < start) continue;
      byCat.set(tx.categoryId, (byCat.get(tx.categoryId) ?? 0) + tx.amount);
      total += tx.amount;
    }

    const list = Array.from(byCat.entries())
      .map(([categoryId, amount]) => {
        const cat = catMap.get(categoryId);
        return {
          categoryId,
          name: cat?.name ?? 'Lainnya',
          color: cat?.color ?? '#64748B',
          amount,
          percentage: total > 0 ? (amount / total) * 100 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    return { slices: list, totalExpensePeriod: total };
  }, [state.transactions, period, catMap]);

  // Active month budget snapshot
  const budgetSnapshots = useMemo(() => {
    const curMonth = getCurrentMonthKey();
    const spentByCat = new Map<string, number>();
    for (const tx of state.transactions) {
      if (tx.type === 'expense' && getMonthKey(tx.date) === curMonth) {
        spentByCat.set(tx.categoryId, (spentByCat.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }
    return state.budgets
      .map((b) => {
        const spent = spentByCat.get(b.categoryId) ?? 0;
        const ratio = b.monthlyLimit > 0 ? spent / b.monthlyLimit : 0;
        return {
          ...b,
          category: catMap.get(b.categoryId),
          spent,
          ratio,
        };
      })
      .sort((a, b) => b.ratio - a.ratio)
      .slice(0, 4);
  }, [state.budgets, state.transactions, catMap]);

  // Upcoming active recurring bills
  const upcomingBills = useMemo(
    () =>
      state.recurring
        .filter((r) => r.active && r.type === 'expense')
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
        .slice(0, 4),
    [state.recurring]
  );

  const recentTransactions = state.transactions.slice(0, 6);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      {/* Top control strip: Period filter & Quick actions */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-3)',
        }}
      >
        <div className="segmented" role="group" aria-label="Pilih rentang periode">
          {PERIOD_LABELS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="segmented-btn"
              aria-pressed={period === p.id}
              onClick={() => setPeriod(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNewTransaction('transfer')}
          >
            <ArrowsLeftRight size={15} weight="bold" aria-hidden="true" />
            Transfer Antar Sumber
          </button>
        </div>
      </div>

      {/* 4 Core Unified Family KPI Cards */}
      <section className="kpi-grid" aria-label="Ringkasan Metrik Keuangan Keluarga">
        {/* Net Worth — Featured */}
        <article className="kpi-card kpi-card-featured">
          <div className="kpi-top">
            <span className="kpi-label">Total Kekayaan Keluarga</span>
            <span className="kpi-icon-box">
              <Scales size={18} weight="duotone" aria-hidden="true" />
            </span>
          </div>
          <div className="kpi-value" title={formatCurrency(netWorth, currency, privacyMode)}>
            {formatCurrency(netWorth, currency, privacyMode)}
          </div>
          <div className="kpi-footer" style={{ flexWrap: 'wrap', rowGap: 4 }}>
            <span className="kpi-meta" style={{ whiteSpace: 'nowrap' }}>
              Aset {formatCompactCurrency(totalAssets, currency, privacyMode)}
            </span>
            {totalLiabilities > 0 && (
              <span className="kpi-meta" style={{ whiteSpace: 'nowrap' }}>
                Kewajiban -{formatCompactCurrency(totalLiabilities, currency, privacyMode)}
              </span>
            )}
          </div>
        </article>

        {/* Income */}
        <article className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Pemasukan Gabungan</span>
            <span
              className="kpi-icon-box"
              style={{ background: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)' }}
            >
              <ArrowDownLeft size={18} weight="bold" aria-hidden="true" />
            </span>
          </div>
          <div className="kpi-value" style={{ color: 'var(--accent-emerald)' }}>
            {formatCurrency(periodStats.income, currency, privacyMode)}
          </div>
          <div className="kpi-footer">
            <span>Semua sumber</span>
            {periodStats.incomeDelta !== null && (
              <span
                className={`badge ${periodStats.incomeDelta >= 0 ? 'badge-emerald' : 'badge-rose'}`}
              >
                {periodStats.incomeDelta >= 0 ? (
                  <TrendUp size={12} weight="bold" aria-hidden="true" />
                ) : (
                  <TrendDown size={12} weight="bold" aria-hidden="true" />
                )}
                {periodStats.incomeDelta >= 0 ? '+' : ''}
                {periodStats.incomeDelta.toFixed(0)}%
              </span>
            )}
          </div>
        </article>

        {/* Expense */}
        <article className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Pengeluaran Gabungan</span>
            <span
              className="kpi-icon-box"
              style={{ background: 'var(--accent-rose-soft)', color: 'var(--accent-rose)' }}
            >
              <ArrowUpRight size={18} weight="bold" aria-hidden="true" />
            </span>
          </div>
          <div className="kpi-value">
            {formatCurrency(periodStats.expense, currency, privacyMode)}
          </div>
          <div className="kpi-footer">
            <span>Semua sumber</span>
            {periodStats.expenseDelta !== null && (
              <span
                className={`badge ${periodStats.expenseDelta <= 0 ? 'badge-emerald' : 'badge-amber'}`}
              >
                {periodStats.expenseDelta >= 0 ? '+' : ''}
                {periodStats.expenseDelta.toFixed(0)}% vs lalu
              </span>
            )}
          </div>
        </article>

        {/* Savings Rate */}
        <article className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Rasio Tabungan</span>
            <span
              className="kpi-icon-box"
              style={{ background: 'var(--accent-blue-soft)', color: 'var(--accent-blue)' }}
            >
              <PiggyBank size={18} weight="duotone" aria-hidden="true" />
            </span>
          </div>
          <div className="kpi-value">{periodStats.savingsRate.toFixed(1)}%</div>
          <div className="kpi-footer">
            <span>Surplus bersih</span>
            <span
              className="mono-num"
              style={{
                fontWeight: 600,
                color: periodStats.net >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)',
              }}
            >
              {periodStats.net >= 0 ? '+' : ''}
              {formatCompactCurrency(periodStats.net, currency, privacyMode)}
            </span>
          </div>
        </article>
      </section>

      {/* Family Funding Sources Breakdown (Multi-Member, One Unified Ledger) */}
      <section className="card" style={{ padding: 'var(--space-5)' }} aria-label="Sumber Dana Keluarga">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-3)',
            marginBottom: 'var(--space-4)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              className="kpi-icon-box"
              style={{ width: 32, height: 32, background: 'var(--bg-subtle)' }}
            >
              <UsersThree size={17} weight="duotone" aria-hidden="true" />
            </div>
            <div>
              <h2 className="card-title" style={{ fontSize: '0.9rem' }}>
                Sumber Dana Anggota ({state.settings.familyName})
              </h2>
              <p className="card-description">
                Saldo & kontribusi masing-masing anggota dalam satu pembukuan keluarga terpadu.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onNavigate('accounts')}
          >
            Kelola Dompet
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div className="grid-3">
          {memberSummaries.map(({ member, walletCount, balance, income, expense }) => (
            <div
              key={member.id}
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 'var(--radius-full)',
                      background: member.color,
                      color: '#FFFFFF',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                    aria-hidden="true"
                  >
                    {member.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', lineHeight: 1.2 }}>
                      {member.name}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {member.roleLabel} · {walletCount} dompet
                    </div>
                  </div>
                </div>
              </div>

              <div className="mono-num" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                {formatCurrency(balance, currency, privacyMode)}
              </div>

              <div
                className="mono-num"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: '0.74rem',
                  color: 'var(--text-muted)',
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: 8,
                }}
              >
                <span>
                  Masuk:{' '}
                  <strong style={{ color: 'var(--accent-emerald)' }}>
                    +{formatCompactCurrency(income, currency, privacyMode)}
                  </strong>
                </span>
                <span>
                  Keluar:{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>
                    -{formatCompactCurrency(expense, currency, privacyMode)}
                  </strong>
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Main Analytics Row: Cashflow + Expense Distribution */}
      <div className="grid-overview-main">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Arus Kas Keluarga 6 Bulan Terakhir</h2>
              <p className="card-description">
                Perbandingan total pemasukan, pengeluaran, dan surplus bersih keluarga.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('analytics')}
            >
              Analitik Lengkap
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </button>
          </div>
          <CashflowChart data={monthlySeries} currency={currency} privacyMode={privacyMode} />
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Distribusi Pengeluaran</h2>
              <p className="card-description">
                Klik kategori untuk melihat rincian transaksinya.
              </p>
            </div>
          </div>
          <div className="donut-card-body">
            <CategoryDonut
              slices={slices}
              totalExpense={totalExpensePeriod}
              currency={currency}
              privacyMode={privacyMode}
              onSelectCategory={(catId) => onNavigate('transactions', catId)}
            />
          </div>
        </section>
      </div>

      {/* Bottom Operational Row: Recent Transactions + Budgets & Upcoming Bills */}
      <div className="grid-overview-main">
        {/* Recent Transactions */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Transaksi Terbaru Keluarga</h2>
              <p className="card-description">Aktivitas pencatatan terakhir dari seluruh sumber dana.</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('transactions')}
            >
              Lihat Semua
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="empty-state">
              <p>Belum ada transaksi tercatat. Mulai catat transaksi pertama keluarga Anda.</p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onNewTransaction('expense')}
              >
                Catat Transaksi
              </button>
            </div>
          ) : (
            <ul style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {recentTransactions.map((tx) => {
                const cat = catMap.get(tx.categoryId);
                const acc = accMap.get(tx.accountId);
                const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
                const member = tx.memberId ? memberMap.get(tx.memberId) : undefined;
                const isIncome = tx.type === 'income';
                const isTransfer = tx.type === 'transfer';

                return (
                  <li
                    key={tx.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '10px 8px',
                      borderRadius: 'var(--radius-sm)',
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div
                      className="cat-avatar"
                      style={{
                        background: isTransfer
                          ? 'var(--accent-blue-soft)'
                          : `${cat?.color ?? '#64748B'}18`,
                        color: isTransfer ? 'var(--accent-blue)' : (cat?.color ?? '#64748B'),
                      }}
                    >
                      {isTransfer ? (
                        <ArrowsLeftRight size={18} weight="duotone" aria-hidden="true" />
                      ) : (
                        <CategoryIcon name={cat?.icon ?? 'DotsThreeCircle'} size={18} />
                      )}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: '0.875rem',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {tx.description}
                      </div>
                      <div
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--text-muted)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {member ? `${member.name} · ` : ''}
                        {isTransfer
                          ? `${acc?.name ?? ''} → ${toAcc?.name ?? ''}`
                          : `${cat?.name ?? 'Umum'} · ${acc?.name ?? ''}`}{' '}
                        · {formatDateID(tx.date, 'short')}
                      </div>
                    </div>

                    <div
                      className="mono-num"
                      style={{
                        fontWeight: 600,
                        fontSize: '0.875rem',
                        color: isIncome
                          ? 'var(--accent-emerald)'
                          : isTransfer
                            ? 'var(--accent-blue)'
                            : 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isIncome ? '+' : isTransfer ? '' : '-'}
                      {formatCurrency(tx.amount, currency, privacyMode)}
                    </div>

                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-sm"
                      onClick={() => onEditTransaction(tx)}
                      aria-label={`Edit transaksi ${tx.description}`}
                    >
                      <PencilSimple size={15} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right column: Budgets + Upcoming Bills */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          {/* Budget Health */}
          <section className="card">
            <div className="card-header" style={{ marginBottom: 'var(--space-4)' }}>
              <div>
                <h2 className="card-title">Pantauan Anggaran</h2>
                <p className="card-description">Realisasi pos pengeluaran keluarga bulan ini.</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('budgets')}
              >
                Kelola
              </button>
            </div>

            {budgetSnapshots.length === 0 ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Belum ada batas anggaran yang diatur.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {budgetSnapshots.map((b) => {
                  const pct = Math.round(b.ratio * 100);
                  const isOver = b.ratio >= 1;
                  const isWarn = !isOver && b.ratio >= b.alertThreshold;
                  const barColor = isOver
                    ? 'var(--accent-rose)'
                    : isWarn
                      ? 'var(--accent-amber)'
                      : 'var(--accent-emerald)';

                  return (
                    <div key={b.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          fontSize: '0.8125rem',
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{b.category?.name ?? 'Kategori'}</span>
                        <span
                          className={`badge ${isOver ? 'badge-rose' : isWarn ? 'badge-amber' : 'badge-emerald'}`}
                        >
                          {isOver ? (
                            <Warning size={11} weight="fill" aria-hidden="true" />
                          ) : (
                            <CheckCircle size={11} weight="fill" aria-hidden="true" />
                          )}
                          {pct}%
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{ width: `${Math.min(100, pct)}%`, background: barColor }}
                        />
                      </div>
                      <div
                        className="mono-num"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.73rem',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <span>{formatCurrency(b.spent, currency, privacyMode)}</span>
                        <span>Batas {formatCurrency(b.monthlyLimit, currency, privacyMode)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Upcoming Bills */}
          <section className="card">
            <div className="card-header" style={{ marginBottom: 'var(--space-4)' }}>
              <div>
                <h2 className="card-title">Tagihan Terdekat</h2>
                <p className="card-description">Jadwal pembayaran rutin keluarga mendatang.</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('recurring')}
              >
                Semua
              </button>
            </div>

            {upcomingBills.length === 0 ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Tidak ada tagihan rutin terjadwal.
              </p>
            ) : (
              <ul style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {upcomingBills.map((bill) => {
                  const days = daysUntil(bill.nextDueDate);
                  const dueText =
                    days < 0
                      ? `Lewat ${Math.abs(days)} hari`
                      : days === 0
                        ? 'Hari ini'
                        : `${days} hari lagi`;
                  return (
                    <li
                      key={bill.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-subtle)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: '0.83rem',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {bill.title}
                        </div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 2 }}>
                          <span style={{ color: days <= 3 ? 'var(--accent-amber)' : undefined, fontWeight: days <= 3 ? 600 : 400 }}>
                            {dueText}
                          </span>{' '}
                          · {formatCurrency(bill.amount, currency, privacyMode)}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ flexShrink: 0 }}
                        onClick={() => recordRecurringPayment(bill.id)}
                      >
                        <CalendarCheck size={14} weight="bold" aria-hidden="true" />
                        Bayar
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
