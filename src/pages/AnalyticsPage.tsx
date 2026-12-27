import { useMemo } from 'react';
import { CheckCircle, Lightbulb, Sparkle, UsersThree } from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import {
  computeFinancialHealth,
  computeMonthlySeries,
  formatCompactCurrency,
  formatCurrency,
  formatDateID,
  getAccountBalance,
} from '../utils/format';
import { CashflowChart } from '../components/CashflowChart';
import { CategoryIcon } from '../components/IconResolver';

const WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function AnalyticsPage() {
  const { state } = useFinance();
  const { currency, privacyMode } = state.settings;

  const health = useMemo(() => computeFinancialHealth(state), [state]);
  const monthlySeries = useMemo(() => computeMonthlySeries(state.transactions, 6), [state.transactions]);
  const catMap = useMemo(() => new Map(state.categories.map((c) => [c.id, c])), [state.categories]);
  const accMap = useMemo(() => new Map(state.accounts.map((a) => [a.id, a])), [state.accounts]);

  // Member contribution breakdown across all unified family data
  const memberAnalytics = useMemo(() => {
    const totalIncomeAll = state.transactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const totalExpenseAll = state.transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);

    return state.members.map((member) => {
      let income = 0;
      let expense = 0;
      for (const tx of state.transactions) {
        const txMem = tx.memberId ?? accMap.get(tx.accountId)?.ownerMemberId;
        if (txMem !== member.id) continue;
        if (tx.type === 'income') income += tx.amount;
        if (tx.type === 'expense') expense += tx.amount;
      }
      const assets = state.accounts
        .filter((a) => a.ownerMemberId === member.id)
        .reduce((s, acc) => s + getAccountBalance(acc, state.transactions), 0);

      return {
        member,
        income,
        expense,
        assets,
        incomeShare: totalIncomeAll > 0 ? (income / totalIncomeAll) * 100 : 0,
        expenseShare: totalExpenseAll > 0 ? (expense / totalExpenseAll) * 100 : 0,
      };
    });
  }, [state.members, state.transactions, state.accounts, accMap]);

  // Day-of-week spending habits
  const weekdaySpending = useMemo(() => {
    const totals = Array.from({ length: 7 }, (_, i) => ({ day: WEEKDAYS_ID[i], total: 0, count: 0 }));
    for (const tx of state.transactions) {
      if (tx.type !== 'expense') continue;
      const [y, m, d] = tx.date.split('-').map(Number);
      const dow = new Date(y, m - 1, d).getDay();
      totals[dow].total += tx.amount;
      totals[dow].count += 1;
    }
    return [totals[1], totals[2], totals[3], totals[4], totals[5], totals[6], totals[0]];
  }, [state.transactions]);

  const maxDaySpend = Math.max(1, ...weekdaySpending.map((d) => d.total));

  // Category ranking across all expense data
  const categoryRanking = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const tx of state.transactions) {
      if (tx.type !== 'expense') continue;
      map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + tx.amount);
      total += tx.amount;
    }
    return Array.from(map.entries())
      .map(([catId, amount]) => ({
        catId,
        cat: catMap.get(catId),
        amount,
        pct: total > 0 ? (amount / total) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 7);
  }, [state.transactions, catMap]);

  // Top 5 individual expenses
  const topExpenses = useMemo(
    () =>
      state.transactions
        .filter((t) => t.type === 'expense')
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5),
    [state.transactions]
  );

  // Health ring math
  const radius = 64;
  const circ = 2 * Math.PI * radius;
  const scoreOffset = circ * (1 - health.score / 100);
  const scoreColor =
    health.score >= 82
      ? 'var(--accent-emerald)'
      : health.score >= 65
        ? 'var(--accent-blue)'
        : health.score >= 45
          ? 'var(--accent-amber)'
          : 'var(--accent-rose)';

  const subMetrics = [
    { label: 'Rasio Tabungan', score: health.savingsScore, max: 35 },
    { label: 'Kepatuhan Anggaran', score: health.budgetScore, max: 25 },
    { label: 'Cadangan Likuiditas', score: health.liquidityScore, max: 25 },
    { label: 'Kesehatan Rasio Utang', score: health.debtScore, max: 15 },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      {/* Financial Health Score Card */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Skor Kesehatan Finansial Keluarga</h2>
            <p className="card-description">
              Evaluasi gabungan dari seluruh sumber dana, rasio tabungan, kepatuhan anggaran, dan cadangan darurat.
            </p>
          </div>
          <span
            className={`badge ${
              health.score >= 65 ? 'badge-emerald' : health.score >= 45 ? 'badge-amber' : 'badge-rose'
            }`}
          >
            <Sparkle size={12} weight="fill" aria-hidden="true" />
            {health.grade}
          </span>
        </div>

        <div className="health-layout">
          <svg
            width="168"
            height="168"
            viewBox="0 0 168 168"
            role="img"
            aria-label={`Skor kesehatan finansial ${health.score} dari 100, kategori ${health.grade}`}
          >
            <circle cx="84" cy="84" r={radius} fill="none" stroke="var(--bg-subtle)" strokeWidth="14" />
            <circle
              cx="84"
              cy="84"
              r={radius}
              fill="none"
              stroke={scoreColor}
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={scoreOffset}
              transform="rotate(-90 84 84)"
            />
            <text
              x="84"
              y="82"
              textAnchor="middle"
              fill="var(--text-primary)"
              fontSize="32"
              fontWeight="800"
              fontFamily="var(--font-mono)"
            >
              {health.score}
            </text>
            <text
              x="84"
              y="102"
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="11"
              fontWeight="600"
            >
              DARI 100 POIN
            </text>
          </svg>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div className="grid-2" style={{ gap: 'var(--space-3)' }}>
              {subMetrics.map((m) => (
                <div key={m.label} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{m.label}</span>
                    <strong className="mono-num">
                      {m.score}/{m.max}
                    </strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${(m.score / m.max) * 100}%`,
                        background: m.score / m.max >= 0.7 ? 'var(--accent-emerald)' : 'var(--accent-amber)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                }}
              >
                <Lightbulb size={15} weight="duotone" color="var(--accent-amber)" aria-hidden="true" />
                Ringkasan Wawasan
              </div>
              <ul style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {health.insights.map((tip) => (
                  <li
                    key={tip}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 7,
                      fontSize: '0.8125rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <CheckCircle
                      size={14}
                      weight="fill"
                      color="var(--accent-emerald)"
                      style={{ marginTop: 3, flexShrink: 0 }}
                      aria-hidden="true"
                    />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Family Member Attribution Breakdown */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="kpi-icon-box" style={{ width: 34, height: 34 }}>
              <UsersThree size={18} weight="duotone" aria-hidden="true" />
            </div>
            <div>
              <h2 className="card-title">Kontribusi & Pengeluaran per Anggota Keluarga</h2>
              <p className="card-description">
                Transparansi arus masuk, keluar, dan saldo aset masing-masing sumber dana dalam satu buku keluarga.
              </p>
            </div>
          </div>
        </div>

        <div className="grid-3">
          {memberAnalytics.map(({ member, income, expense, assets, incomeShare, expenseShare }) => (
            <div
              key={member.id}
              style={{
                padding: '16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 'var(--radius-full)',
                    background: member.color,
                    color: '#FFFFFF',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                  aria-hidden="true"
                >
                  {member.name.slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{member.name}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{member.roleLabel}</div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Total Saldo Dompet</div>
                <div className="mono-num" style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: 2 }}>
                  {formatCurrency(assets, currency, privacyMode)}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: 4 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Pemasukan ({incomeShare.toFixed(0)}%)</span>
                    <strong className="mono-num" style={{ color: 'var(--accent-emerald)' }}>
                      +{formatCompactCurrency(income, currency, privacyMode)}
                    </strong>
                  </div>
                  <div className="progress-track" style={{ height: 5 }}>
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.min(100, incomeShare)}%`, background: 'var(--accent-emerald)' }}
                    />
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: 4 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Pengeluaran ({expenseShare.toFixed(0)}%)</span>
                    <strong className="mono-num">-{formatCompactCurrency(expense, currency, privacyMode)}</strong>
                  </div>
                  <div className="progress-track" style={{ height: 5 }}>
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.min(100, expenseShare)}%`, background: member.color }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Cashflow + Weekday Pattern */}
      <div className="grid-overview-main">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Tren Arus Kas 6 Bulan</h2>
              <p className="card-description">Perbandingan agregat pemasukan, pengeluaran, dan surplus keluarga.</p>
            </div>
          </div>
          <CashflowChart data={monthlySeries} currency={currency} privacyMode={privacyMode} />
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Pola Pengeluaran per Hari</h2>
              <p className="card-description">Identifikasi hari dengan intensitas belanja tertinggi.</p>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: 10,
              alignItems: 'end',
              height: 210,
              paddingTop: 12,
            }}
          >
            {weekdaySpending.map((d) => {
              const heightPct = Math.max(8, (d.total / maxDaySpend) * 100);
              const isPeak = d.total === maxDaySpend && d.total > 0;
              return (
                <div
                  key={d.day}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    height: '100%',
                    gap: 8,
                  }}
                  title={`${d.day}: ${formatCurrency(d.total, currency, privacyMode)} (${d.count} transaksi)`}
                >
                  <span
                    className="mono-num"
                    style={{ fontSize: '0.68rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}
                  >
                    {formatCompactCurrency(d.total, currency, privacyMode)}
                  </span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 34,
                      height: `${heightPct}%`,
                      borderRadius: '6px 6px 3px 3px',
                      background: isPeak ? 'var(--action-primary)' : 'var(--border-strong)',
                      transition: 'height 300ms var(--ease-out)',
                    }}
                  />
                  <span
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: isPeak ? 700 : 500,
                      color: isPeak ? 'var(--text-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {d.day}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Category Ranking + Largest Transactions */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Peringkat Kategori Pengeluaran</h2>
              <p className="card-description">Akumulasi total pengeluaran keluarga per kategori.</p>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {categoryRanking.map((row) => (
              <div key={row.catId} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                    <CategoryIcon name={row.cat?.icon ?? 'DotsThreeCircle'} size={16} color={row.cat?.color} />
                    {row.cat?.name ?? 'Lainnya'}
                  </span>
                  <span className="mono-num" style={{ fontWeight: 600 }}>
                    {formatCurrency(row.amount, currency, privacyMode)}{' '}
                    <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                      ({row.pct.toFixed(1)}%)
                    </span>
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${row.pct}%`, background: row.cat?.color ?? 'var(--action-primary)' }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Pengeluaran Terbesar</h2>
              <p className="card-description">5 transaksi pengeluaran dengan nominal tertinggi.</p>
            </div>
          </div>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {topExpenses.map((tx, idx) => {
              const cat = catMap.get(tx.categoryId);
              return (
                <li
                  key={tx.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                  }}
                >
                  <span
                    className="mono-num"
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 6,
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--text-secondary)',
                      flexShrink: 0,
                    }}
                  >
                    {idx + 1}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: '0.86rem',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {tx.description}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {cat?.name ?? 'Umum'} · {formatDateID(tx.date)}
                    </div>
                  </div>
                  <strong className="mono-num" style={{ fontSize: '0.88rem', whiteSpace: 'nowrap' }}>
                    {formatCurrency(tx.amount, currency, privacyMode)}
                  </strong>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
