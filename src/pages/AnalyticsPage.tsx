import { useMemo } from 'react';
import {
  CheckCircle,
  Compass,
  Fire,
  Lightbulb,
  PiggyBank,
  Sparkle,
  UsersThree,
} from '@phosphor-icons/react';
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
import { ArthaMascot, CategoryMascotAvatar } from '../components/mascot/ArthaMascot';
import './AnalyticsBudgets.css';

const WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const FULL_WEEKDAY_ID: Record<string, string> = {
  Min: 'Minggu',
  Sen: 'Senin',
  Sel: 'Selasa',
  Rab: 'Rabu',
  Kam: 'Kamis',
  Jum: 'Jumat',
  Sab: 'Sabtu',
};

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

  // Human-sense narrative insights derived from existing memos
  const savingsNarrative = useMemo(() => {
    const latest = monthlySeries[monthlySeries.length - 1];
    const useLatest = Boolean(latest && (latest.income > 0 || latest.expense > 0));
    const income = useLatest
      ? latest.income
      : monthlySeries.reduce((s, p) => s + p.income, 0);
    const expense = useLatest
      ? latest.expense
      : monthlySeries.reduce((s, p) => s + p.expense, 0);
    const net = income - expense;
    const rate = income > 0 ? (net / income) * 100 : 0;
    const scopeLabel = useLatest ? 'bulan ini' : '6 bulan terakhir';
    return { income, expense, net, rate, scopeLabel };
  }, [monthlySeries]);

  const peakWeekday = useMemo(() => {
    let peak = weekdaySpending[0];
    for (const item of weekdaySpending) {
      if (item.total > (peak?.total ?? 0)) {
        peak = item;
      }
    }
    return peak && peak.total > 0 ? peak : null;
  }, [weekdaySpending]);

  const topCategory = categoryRanking[0] ?? null;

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

  const mascotMood = health.score >= 65 ? 'happy_income' : 'chill_expense';
  const healthHeadline =
    health.score >= 82
      ? 'Mantap banget, dompet keluarga lagi adem!'
      : health.score >= 65
        ? 'Ritme keuangan sudah oke dan cukup stabil.'
        : health.score >= 45
          ? 'Lumayan, tinggal sedikit rapikan beberapa pos.'
          : 'Pelan-pelan ya, kita rapikan bareng satu per satu.';

  const healthNarrative =
    health.score >= 82
      ? 'Tabungan, anggaran, dan dana cadangan sama-sama sehat. Pertahankan kebiasaan baik ini!'
      : health.score >= 65
        ? 'Sebagian besar indikator berada di jalur aman. Intip saran kecil di bawah supaya makin kuat.'
        : health.score >= 45
          ? 'Masih banyak ruang buat bernapas. Fokus dulu pada pos pengeluaran terbesar minggu ini.'
          : 'Tidak perlu panik—mulai dari mencatat rutin dan menahan belanja kecil yang kurang perlu.';

  const subMetrics = [
    { label: 'Porsi Tabungan', score: health.savingsScore, max: 35 },
    { label: 'Disiplin Anggaran', score: health.budgetScore, max: 25 },
    { label: 'Dana Cadangan', score: health.liquidityScore, max: 25 },
    { label: 'Beban Utang', score: health.debtScore, max: 15 },
  ];

  const savingsTone =
    savingsNarrative.income === 0 && savingsNarrative.expense === 0
      ? 'amber'
      : savingsNarrative.net >= 0
        ? 'emerald'
        : 'rose';

  return (
    <div className="ab-page">
      {/* Narrative Insight Strip */}
      <section className="ab-narrative-grid" aria-label="Ringkasan narasi keuangan">
        <article className="ab-narrative-card" data-tone={savingsTone}>
          <div className="ab-narrative-head">
            <span className="ab-narrative-kicker">Beneran hemat</span>
            <span
              className={`ab-narrative-icon ${
                savingsTone === 'emerald'
                  ? 'ab-narrative-icon-emerald'
                  : savingsTone === 'rose'
                    ? 'ab-narrative-icon-rose'
                    : 'ab-narrative-icon-amber'
              }`}
              aria-hidden="true"
            >
              <PiggyBank size={16} weight="duotone" />
            </span>
          </div>
          <div className="ab-narrative-body">
            <div style={{ minWidth: 0 }}>
              <div
                className={`ab-narrative-value mono-num ${
                  savingsTone === 'emerald'
                    ? 'ab-text-emerald'
                    : savingsTone === 'rose'
                      ? 'ab-text-rose'
                      : ''
                }`}
              >
                {savingsNarrative.income === 0 && savingsNarrative.expense === 0
                  ? 'Belum ada data'
                  : `${savingsNarrative.net >= 0 ? '+' : '-'}${formatCompactCurrency(
                      Math.abs(savingsNarrative.net),
                      currency,
                      privacyMode
                    )}`}
              </div>
            </div>
          </div>
          <p className="ab-narrative-sub">
            {savingsNarrative.income > 0 ? (
              savingsNarrative.net >= 0 ? (
                <>
                  Sekitar <strong>{Math.round(savingsNarrative.rate)}%</strong> pemasukan berhasil
                  disimpan {savingsNarrative.scopeLabel}.
                </>
              ) : (
                <>
                  Pengeluaran melebihi pemasukan{' '}
                  <strong>{formatCompactCurrency(Math.abs(savingsNarrative.net), currency, privacyMode)}</strong>{' '}
                  pada {savingsNarrative.scopeLabel}.
                </>
              )
            ) : (
              <>Catat pemasukan dan pengeluaran {savingsNarrative.scopeLabel} untuk melihat surplus.</>
            )}
          </p>
        </article>

        <article className="ab-narrative-card" data-tone="amber">
          <div className="ab-narrative-head">
            <span className="ab-narrative-kicker">Hari terboros</span>
            <span className="ab-narrative-icon ab-narrative-icon-amber" aria-hidden="true">
              <Fire size={16} weight="duotone" />
            </span>
          </div>
          <div className="ab-narrative-body">
            <div className="ab-narrative-value">
              {peakWeekday ? FULL_WEEKDAY_ID[peakWeekday.day] ?? peakWeekday.day : 'Belum terlihat'}
            </div>
          </div>
          <p className="ab-narrative-sub">
            {peakWeekday ? (
              <>
                Total belanja{' '}
                <strong className="mono-num">
                  {formatCompactCurrency(peakWeekday.total, currency, privacyMode)}
                </strong>{' '}
                dari <strong>{peakWeekday.count} transaksi</strong> sepanjang catatan.
              </>
            ) : (
              <>Belum ada pola belanja harian yang terkumpul. Yuk mulai catat transaksi.</>
            )}
          </p>
        </article>

        <article className="ab-narrative-card" data-tone="coral">
          <div className="ab-narrative-head">
            <span className="ab-narrative-kicker">Ke mana uangnya pergi</span>
            <span className="ab-narrative-icon ab-narrative-icon-coral" aria-hidden="true">
              <Compass size={16} weight="duotone" />
            </span>
          </div>
          <div className="ab-narrative-body">
            {topCategory && (
              <CategoryMascotAvatar
                categoryId={topCategory.catId}
                iconName={topCategory.cat?.icon}
                type="expense"
                size={40}
              />
            )}
            <div className="ab-narrative-value">
              {topCategory ? topCategory.cat?.name ?? 'Lainnya' : 'Belum tercatat'}
            </div>
          </div>
          <p className="ab-narrative-sub">
            {topCategory ? (
              <>
                Menyerap <strong>{topCategory.pct.toFixed(1)}%</strong> pengeluaran (
                <strong className="mono-num">
                  {formatCompactCurrency(topCategory.amount, currency, privacyMode)}
                </strong>
                ).
              </>
            ) : (
              <>Pos terbesar akan otomatis muncul begitu ada transaksi pengeluaran.</>
            )}
          </p>
        </article>
      </section>

      {/* Financial Health Score Card */}
      <section className="card ab-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Seberapa Sehat Dompet Keluarga?</h2>
            <p className="card-description">
              Rangkuman gabungan dari kebiasaan menabung, kepatuhan anggaran, dana cadangan, dan beban utang.
            </p>
          </div>
          <span
            className={`badge ${
              health.score >= 65 ? 'ab-badge-emerald' : health.score >= 45 ? 'badge-amber' : 'badge-rose'
            }`}
          >
            <Sparkle size={12} weight="fill" aria-hidden="true" />
            {health.grade}
          </span>
        </div>

        <div className="ab-health-banner" data-mood={health.score >= 65 ? 'happy' : 'chill'}>
          <div className="ab-health-banner-mascot">
            <ArthaMascot
              mood={mascotMood}
              size={76}
              interactive
              label={
                health.score >= 65
                  ? 'Maskot Artha tersenyum senang melihat keuangan sehat'
                  : 'Maskot Artha menemani dengan santai untuk merapikan keuangan'
              }
            />
          </div>
          <div className="ab-health-banner-copy">
            <h3 className="ab-health-banner-title">{healthHeadline}</h3>
            <p className="ab-health-banner-desc">{healthNarrative}</p>
          </div>
        </div>

        <div className="ab-health-grid">
          <div className="ab-health-ring-wrap">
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
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div className="ab-submetric-grid">
              {subMetrics.map((m) => (
                <div key={m.label} className="ab-submetric-item">
                  <div className="ab-submetric-top">
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{m.label}</span>
                    <strong className="mono-num">
                      {m.score}/{m.max}
                    </strong>
                  </div>
                  <div className="ab-progress-track">
                    <div
                      className="ab-progress-fill"
                      style={{
                        width: `${(m.score / m.max) * 100}%`,
                        background:
                          m.score / m.max >= 0.7 ? 'var(--accent-emerald)' : 'var(--accent-amber)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="ab-insight-box">
              <div className="ab-insight-title">
                <Lightbulb size={16} weight="duotone" color="var(--accent-amber)" aria-hidden="true" />
                Catatan Kecil buat Kamu
              </div>
              <ul className="ab-insight-list">
                {health.insights.map((tip) => (
                  <li key={tip} className="ab-insight-item">
                    <CheckCircle
                      size={15}
                      weight="fill"
                      color="var(--accent-emerald)"
                      style={{ marginTop: 2, flexShrink: 0 }}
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
      <section className="card ab-card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="kpi-icon-box" style={{ width: 38, height: 38, borderRadius: 'var(--radius-md)' }}>
              <UsersThree size={19} weight="duotone" aria-hidden="true" />
            </div>
            <div>
              <h2 className="card-title">Arus Uang per Anggota Keluarga</h2>
              <p className="card-description">
                Biar makin transparan: lihat peran pemasukan, pengeluaran, dan saldo dompet tiap anggota.
              </p>
            </div>
          </div>
        </div>

        <div className="grid-3">
          {memberAnalytics.map(({ member, income, expense, assets, incomeShare, expenseShare }) => (
            <div key={member.id} className="ab-member-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span
                  className="ab-member-avatar"
                  style={{ background: member.color }}
                  aria-hidden="true"
                >
                  {member.name.slice(0, 2).toUpperCase()}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.95rem' }}>
                    {member.name}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{member.roleLabel}</div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  Saldo dompet dipegang
                </div>
                <div className="mono-num" style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 2 }}>
                  {formatCurrency(assets, currency, privacyMode)}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 6 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Uang masuk ({incomeShare.toFixed(0)}%)</span>
                    <strong className="mono-num ab-text-emerald">
                      +{formatCompactCurrency(income, currency, privacyMode)}
                    </strong>
                  </div>
                  <div className="ab-progress-track">
                    <div
                      className="ab-progress-fill"
                      style={{ width: `${Math.min(100, incomeShare)}%`, background: 'var(--accent-emerald)' }}
                    />
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 6 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Uang keluar ({expenseShare.toFixed(0)}%)</span>
                    <strong className="mono-num">
                      -{formatCompactCurrency(expense, currency, privacyMode)}
                    </strong>
                  </div>
                  <div className="ab-progress-track">
                    <div
                      className="ab-progress-fill"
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
        <section className="card ab-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Perjalanan Arus Kas 6 Bulan</h2>
              <p className="card-description">
                Naik-turun uang masuk, keluar, dan sisa tabungan keluarga dari bulan ke bulan.
              </p>
            </div>
          </div>
          <CashflowChart data={monthlySeries} currency={currency} privacyMode={privacyMode} />
        </section>

        <section className="card ab-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Ritme Belanja per Hari</h2>
              <p className="card-description">
                Intip hari mana yang paling sering bikin saldo berkurang lebih cepat.
              </p>
            </div>
          </div>

          <div className="ab-weekday-chart">
            {weekdaySpending.map((d) => {
              const heightPct = d.total > 0 ? Math.max(10, (d.total / maxDaySpend) * 100) : 6;
              const isPeak = d.total === maxDaySpend && d.total > 0;
              return (
                <div
                  key={d.day}
                  className="ab-weekday-col"
                  title={`${FULL_WEEKDAY_ID[d.day] ?? d.day}: ${formatCurrency(d.total, currency, privacyMode)} (${d.count} transaksi)`}
                >
                  <span className="mono-num ab-weekday-amount">
                    {formatCompactCurrency(d.total, currency, privacyMode)}
                  </span>
                  <div className="ab-weekday-bar-track">
                    <div
                      className="ab-weekday-bar"
                      style={{
                        height: `${heightPct}%`,
                        background: isPeak ? 'var(--accent-gold)' : 'var(--border-strong)',
                      }}
                    />
                  </div>
                  <span
                    className="ab-weekday-label"
                    style={{
                      fontWeight: isPeak ? 800 : 600,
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
        <section className="card ab-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Pos Pengeluaran Terbesar</h2>
              <p className="card-description">
                Daftar kategori yang paling banyak menyerap uang keluarga sejauh ini.
              </p>
            </div>
          </div>
          {categoryRanking.length === 0 ? (
            <div className="ab-inline-empty">
              Belum ada pengeluaran tercatat. Pos terbesar akan tampil otomatis di sini.
            </div>
          ) : (
            <div className="ab-rank-list">
              {categoryRanking.map((row) => (
                <div key={row.catId} className="ab-rank-item">
                  <CategoryMascotAvatar
                    categoryId={row.catId}
                    iconName={row.cat?.icon}
                    type="expense"
                    size={40}
                  />
                  <div className="ab-rank-content">
                    <div className="ab-rank-top">
                      <span className="ab-rank-name">{row.cat?.name ?? 'Lainnya'}</span>
                      <span className="mono-num ab-rank-amount">
                        {formatCurrency(row.amount, currency, privacyMode)}{' '}
                        <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                          ({row.pct.toFixed(1)}%)
                        </span>
                      </span>
                    </div>
                    <div className="ab-progress-track">
                      <div
                        className="ab-progress-fill"
                        style={{
                          width: `${row.pct}%`,
                          background: row.cat?.color ?? 'var(--action-primary)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card ab-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">5 Belanja Paling Besar</h2>
              <p className="card-description">
                Catatan transaksi dengan nominal paling menonjol buat bahan evaluasi bareng.
              </p>
            </div>
          </div>
          {topExpenses.length === 0 ? (
            <div className="ab-inline-empty">
              Belum ada transaksi pengeluaran besar yang tercatat.
            </div>
          ) : (
            <ul className="ab-expense-list">
              {topExpenses.map((tx, idx) => {
                const cat = catMap.get(tx.categoryId);
                return (
                  <li key={tx.id} className="ab-expense-item">
                    <span className="mono-num ab-expense-rank">{idx + 1}</span>
                    <CategoryMascotAvatar
                      categoryId={tx.categoryId}
                      iconName={cat?.icon}
                      type="expense"
                      size={38}
                    />
                    <div className="ab-expense-meta">
                      <div className="ab-expense-title">{tx.description}</div>
                      <div className="ab-expense-sub">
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
          )}
        </section>
      </div>
    </div>
  );
}
