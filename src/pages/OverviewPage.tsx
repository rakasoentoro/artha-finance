import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowsLeftRight,
  CalendarCheck,
  ChartBar,
  CloudSun,
  Eye,
  EyeSlash,
  Fire,
  MoonStars,
  Plus,
  Scan,
  Sparkle,
  Sun,
  SunHorizon,
  UserCircle,
  Wallet,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { NavSection, NewTransactionModalOptions, Transaction } from '../types/finance';
import {
  computeMonthlySeries,
  daysUntil,
  formatCompactCurrency,
  formatCurrency,
  formatDateID,
  getAccountBalance,
  getCurrentMonthKey,
  getMonthKey,
  getShortFirstName,
  getTodayYMD,
} from '../utils/format';
import {
  getPrimarySharedKasAccount,
  getSharedMemberIds,
  isSharedAccount,
} from '../utils/sharedKas';
import { CashflowChart } from '../components/CashflowChart';
import { CategoryIcon } from '../components/IconResolver';
import { BrandLogo } from '../components/BrandLogo';
import { BankCardVisual } from '../components/BankCardVisual';
import { UserAvatar } from '../components/UserAvatar';
import { SharedKasIllustration } from '../components/EditorialArt';
import { ArthaMascot, CategoryMascotAvatar } from '../components/mascot/ArthaMascot';
import './OverviewPage.css';

interface OverviewPageProps {
  onNavigate: (section: NavSection, filterCategoryId?: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onViewReceipt: (tx: Transaction) => void;
  onNewTransaction: (
    type?: 'income' | 'expense' | 'transfer',
    accountId?: string,
    options?: NewTransactionModalOptions
  ) => void;
  onOpenScanner: () => void;
}

const DATE_YMD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function shiftYMD(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const shifted = new Date(y, m - 1, d + deltaDays);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}-${String(
    shifted.getDate()
  ).padStart(2, '0')}`;
}

function getTimeGreeting(hour: number): {
  label: string;
  subtitle: string;
  period: 'morning' | 'noon' | 'afternoon' | 'evening';
} {
  if (hour >= 4 && hour < 11) {
    return {
      label: 'Selamat pagi',
      subtitle: 'Awali hari dengan langkah keuangan yang tenang',
      period: 'morning',
    };
  }
  if (hour >= 11 && hour < 15) {
    return {
      label: 'Selamat siang',
      subtitle: 'Yuk intip sebentar arus kas hari ini',
      period: 'noon',
    };
  }
  if (hour >= 15 && hour < 18) {
    return {
      label: 'Selamat sore',
      subtitle: 'Semoga hari ini produktif dan tetap hemat ya',
      period: 'afternoon',
    };
  }
  return {
    label: 'Selamat malam',
    subtitle: 'Waktunya merapikan catatan kecil sebelum istirahat',
    period: 'evening',
  };
}

function formatMonthHeading(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return 'Bulan Ini';
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(
    new Date(y, m - 1, 1)
  );
}

function renderGreetingIcon(period: 'morning' | 'noon' | 'afternoon' | 'evening') {
  switch (period) {
    case 'morning':
      return <SunHorizon size={14} weight="duotone" color="var(--accent-amber)" aria-hidden="true" />;
    case 'noon':
      return <Sun size={14} weight="duotone" color="var(--accent-amber)" aria-hidden="true" />;
    case 'afternoon':
      return <CloudSun size={14} weight="duotone" color="var(--accent-coral)" aria-hidden="true" />;
    case 'evening':
      return <MoonStars size={14} weight="duotone" color="var(--accent-blue)" aria-hidden="true" />;
  }
}

export function OverviewPage({
  onNavigate,
  onViewReceipt,
  onNewTransaction,
  onOpenScanner,
}: OverviewPageProps) {
  const { state, cloudSession, recordRecurringPayment, togglePrivacyMode, pushToast } = useFinance();
  const { currency, privacyMode } = state.settings;
  const [periodMonths, setPeriodMonths] = useState<6 | 3>(6);

  const catMap = useMemo(() => new Map(state.categories.map((c) => [c.id, c])), [state.categories]);
  const accMap = useMemo(() => new Map(state.accounts.map((a) => [a.id, a])), [state.accounts]);
  const memberMap = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members]);

  const activeMember = useMemo(
    () => state.members.find((m) => m.id === state.settings.activeMemberId) ?? state.members[0],
    [state.members, state.settings.activeMemberId]
  );

  // Separate Personal Member Balances vs Shared Pool ("Kas Bersama") — Item 7
  const sharedMemberIds = useMemo(() => getSharedMemberIds(state.members), [state.members]);

  const personalMembers = useMemo(
    () => state.members.filter((m) => !sharedMemberIds.has(m.id)),
    [state.members, sharedMemberIds]
  );

  const { totalPersonal, totalShared, totalAll } = useMemo(() => {
    let personal = 0;
    let shared = 0;
    for (const acc of state.accounts) {
      if (!acc.includeInNetWorth) continue;
      const bal = getAccountBalance(acc, state.transactions);
      if (isSharedAccount(acc, sharedMemberIds)) {
        shared += bal;
      } else {
        personal += bal;
      }
    }
    return { totalPersonal: personal, totalShared: shared, totalAll: personal + shared };
  }, [state.accounts, state.transactions, sharedMemberIds]);

  const primarySharedAccount = useMemo(
    () => getPrimarySharedKasAccount(state.accounts, state.members),
    [state.accounts, state.members]
  );

  // Per-member personal balance ONLY (strictly excludes Kas Bersama)
  const personalSummaries = useMemo(() => {
    return personalMembers.map((member) => {
      const owned = state.accounts.filter(
        (a) => !isSharedAccount(a, sharedMemberIds) && a.ownerMemberId === member.id
      );
      const balance = owned.reduce((sum, acc) => sum + getAccountBalance(acc, state.transactions), 0);
      return { member, walletCount: owned.length, balance };
    });
  }, [personalMembers, state.accounts, state.transactions, sharedMemberIds]);

  // Client-side daily logging streak from state.transactions
  const { streak, hasTodayTx } = useMemo(() => {
    const dateSet = new Set<string>();
    for (const tx of state.transactions) {
      const ymd = (tx.date ?? '').slice(0, 10);
      if (DATE_YMD_PATTERN.test(ymd)) {
        dateSet.add(ymd);
      }
    }
    const today = getTodayYMD();
    const loggedToday = dateSet.has(today);
    let cursor = loggedToday ? today : shiftYMD(today, -1);
    if (!dateSet.has(cursor)) {
      return { streak: 0, hasTodayTx: false };
    }
    let count = 0;
    const maxSteps = dateSet.size + 1;
    while (count < maxSteps && dateSet.has(cursor)) {
      count += 1;
      cursor = shiftYMD(cursor, -1);
    }
    return { streak: count, hasTodayTx: loggedToday };
  }, [state.transactions]);

  // Current month summary (income vs expense)
  const currentMonthKey = getCurrentMonthKey();
  const currentMonthHeading = useMemo(() => formatMonthHeading(currentMonthKey), [currentMonthKey]);

  const monthlySummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let txCount = 0;

    for (const tx of state.transactions) {
      if (getMonthKey(tx.date) !== currentMonthKey) continue;
      txCount += 1;
      if (tx.type === 'income') income += tx.amount;
      if (tx.type === 'expense') expense += tx.amount;
    }

    const net = income - expense;
    const rawRatio = income > 0 ? Math.round((expense / income) * 100) : expense > 0 ? 100 : 0;
    const barPercent = Math.min(100, Math.max(0, rawRatio));

    let statusLabel = 'Mulai Bulan Ini';
    let statusTone: 'emerald' | 'amber' | 'rose' | 'neutral' = 'neutral';
    let barColor = 'var(--accent-emerald)';
    let helperText = 'Catat pemasukan atau pengeluaran pertama bulan ini supaya ringkasan langsung terisi.';

    if (txCount > 0 || income > 0 || expense > 0) {
      if (income === 0 && expense > 0) {
        statusLabel = 'Catat Pemasukan';
        statusTone = 'amber';
        barColor = 'var(--accent-coral)';
        helperText = 'Pengeluaran bulan ini sudah tercatat. Tambahkan pemasukan agar rasio hemat terlihat jelas.';
      } else if (rawRatio <= 70) {
        statusLabel = 'Hemat & Surplus';
        statusTone = 'emerald';
        barColor = 'var(--accent-emerald)';
        helperText = `Bagus sekali! Pengeluaran baru ${rawRatio}% dari uang masuk bulan ini.`;
      } else if (rawRatio <= 95) {
        statusLabel = 'Terjaga Aman';
        statusTone = 'amber';
        barColor = 'var(--accent-gold)';
        helperText = `Pengeluaran sudah ${rawRatio}% dari pemasukan. Masih aman, tetap pantau ya.`;
      } else if (rawRatio <= 100) {
        statusLabel = 'Hampir Seimbang';
        statusTone = 'amber';
        barColor = 'var(--accent-coral)';
        helperText = `Pengeluaran menyentuh ${rawRatio}% pemasukan. Sisihkan ruang napas untuk tabungan.`;
      } else {
        statusLabel = 'Perlu Direm';
        statusTone = 'rose';
        barColor = 'var(--accent-rose)';
        helperText = `Pengeluaran melewati pemasukan (${rawRatio}%). Yuk evaluasi pos terbesar di Analitik.`;
      }
    }

    return {
      income,
      expense,
      net,
      txCount,
      rawRatio,
      barPercent,
      statusLabel,
      statusTone,
      barColor,
      helperText,
    };
  }, [state.transactions, currentMonthKey]);

  const monthlySeries = useMemo(
    () => computeMonthlySeries(state.transactions, periodMonths),
    [state.transactions, periodMonths]
  );

  const upcomingBills = useMemo(
    () =>
      state.recurring
        .filter((r) => r.active && r.type === 'expense')
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
        .slice(0, 4),
    [state.recurring]
  );

  const recentTransactions = state.transactions.slice(0, 6);
  const firstName = getShortFirstName(cloudSession.user?.name ?? activeMember?.name);
  const [greeting] = useState(() => getTimeGreeting(new Date().getHours()));

  return (
    <div className="ov-root">
      {/* 1. Warm Time-Based Greeting Header */}
      <header className="ov-greeting">
        <div className="ov-greeting-main">
          <UserAvatar
            name={activeMember?.name ?? firstName}
            avatarUrl={cloudSession.user?.avatarUrl ?? activeMember?.avatarUrl}
            color={activeMember?.color ?? '#3F6F7D'}
            size={48}
            rounded="squircle"
          />
          <div className="ov-greeting-copy">
            <div className="ov-greeting-kicker">
              {renderGreetingIcon(greeting.period)}
              <span>{state.settings.familyName}</span>
            </div>
            <h2 className="ov-greeting-title">
              {greeting.label}, {firstName}
            </h2>
            <p className="ov-greeting-sub">{greeting.subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          className="ov-profile-pill"
          onClick={() => onNavigate('profile')}
        >
          <UserCircle size={17} weight="duotone" aria-hidden="true" />
          <span>Profil</span>
        </button>
      </header>

      {/* 2. Hero Total Balance Card + Interactive ArthaMascot */}
      <section className="ov-hero-card" aria-label="Total Saldo Keluarga">
        <div className="ov-hero-content">
          <div className="ov-hero-label-row">
            <span className="ov-hero-label">Saldo Total Gabungan</span>
            <button
              type="button"
              onClick={togglePrivacyMode}
              className="ov-hero-eye-btn"
              aria-label={privacyMode ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
              title={privacyMode ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
            >
              {privacyMode ? <EyeSlash size={14} weight="bold" /> : <Eye size={14} weight="bold" />}
            </button>
          </div>

          <div className="ov-hero-amount">
            {formatCurrency(totalAll, currency, privacyMode)}
          </div>

          <div className="ov-hero-pills">
            <span className="ov-hero-pill ov-hero-pill--personal">
              Pribadi: {formatCompactCurrency(totalPersonal, currency, privacyMode)}
            </span>
            <span className="ov-hero-pill ov-hero-pill--shared">
              Kas Bersama: {formatCompactCurrency(totalShared, currency, privacyMode)}
            </span>
          </div>
        </div>

        <div className="ov-hero-mascot-wrap">
          <ArthaMascot
            mood={totalAll >= 0 ? 'happy_income' : 'idle'}
            size={92}
            label={totalAll >= 0 ? 'Maskot Artha tersenyum senang' : 'Maskot Artha menemani keuanganmu'}
            interactive
          />
        </div>
      </section>

      {/* 3. Expressive Tactile Quick Actions */}
      <section className="ov-quick-grid" aria-label="Aksi Cepat">
        <button type="button" className="ov-quick-btn" onClick={() => onNewTransaction('expense')}>
          <span className="ov-quick-badge ov-quick-badge--record">
            <Plus size={22} weight="bold" aria-hidden="true" />
            <span className="ov-quick-dot" aria-hidden="true" />
          </span>
          <span>Catat</span>
        </button>

        <button
          type="button"
          className="ov-quick-btn ov-quick-btn--scan"
          onClick={onOpenScanner}
        >
          <span className="ov-quick-badge ov-quick-badge--scan">
            <Scan size={22} weight="duotone" aria-hidden="true" />
            <span className="ov-quick-dot" aria-hidden="true" />
          </span>
          <span>Scan Nota</span>
        </button>

        <button type="button" className="ov-quick-btn" onClick={() => onNewTransaction('transfer')}>
          <span className="ov-quick-badge ov-quick-badge--transfer">
            <ArrowsLeftRight size={21} weight="bold" aria-hidden="true" />
            <span className="ov-quick-dot" aria-hidden="true" />
          </span>
          <span>Transfer</span>
        </button>

        <button type="button" className="ov-quick-btn" onClick={() => onNavigate('accounts')}>
          <span className="ov-quick-badge ov-quick-badge--wallet">
            <Wallet size={21} weight="duotone" aria-hidden="true" />
            <span className="ov-quick-dot" aria-hidden="true" />
          </span>
          <span>Dompet</span>
        </button>
      </section>

      {/* 4. Warm Daily Logging Streak Banner */}
      <section className="ov-streak-banner" aria-label="Streak Catatan Harian">
        <div className="ov-streak-avatar">
          <ArthaMascot mood="idle" size={44} decorative />
        </div>

        <div className="ov-streak-copy">
          <div className="ov-streak-top">
            {streak > 0 ? (
              <span className="ov-streak-pill">
                <Fire size={12} weight="fill" aria-hidden="true" />
                {streak} hari beruntun
              </span>
            ) : (
              <span className="ov-streak-pill ov-streak-pill--muted">
                <Sparkle size={12} weight="fill" aria-hidden="true" />
                Kebiasaan baik
              </span>
            )}
          </div>
          <div className="ov-streak-title">
            {streak > 0
              ? hasTodayTx
                ? `Mantap! ${streak} hari berturut-turut rajin mencatat`
                : `Streak ${streak} hari masih aktif — yuk catat hari ini!`
              : 'Yuk mulai catat hari ini biar keuangan makin rapi!'}
          </div>
          <p className="ov-streak-desc">
            {streak > 0
              ? hasTodayTx
                ? `Langkah kecil ini bikin keuangan ${state.settings.familyName} makin tenang dan terarah.`
                : 'Satu catatan transaksi hari ini sudah cukup untuk menjaga ritme baikmu.'
              : 'Bisa catat manual dalam detik, atau foto struk lewat fitur Scan Nota.'}
          </p>
        </div>

        <button
          type="button"
          className="btn btn-gold btn-sm ov-streak-cta"
          onClick={() => (streak > 0 && hasTodayTx ? onNavigate('transactions') : onNewTransaction('expense'))}
        >
          {streak > 0 && hasTodayTx ? 'Lihat Catatan' : 'Catat Sekarang'}
        </button>
      </section>

      {/* 5. Current Month Spending Summary Card */}
      <section className="card ov-monthly-card" aria-label="Ringkasan Pengeluaran Bulan Ini">
        <div className="ov-monthly-header">
          <div>
            <h2 className="card-title">Ringkasan {currentMonthHeading}</h2>
            <p className="card-description">
              Pantau keseimbangan uang masuk dan keluar bulan ini ({monthlySummary.txCount} transaksi).
            </p>
          </div>
          <div className="ov-monthly-header-right">
            <span className={`ov-status-pill ov-status-pill--${monthlySummary.statusTone}`}>
              <Sparkle size={12} weight="fill" aria-hidden="true" />
              {monthlySummary.statusLabel}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ borderRadius: 'var(--radius-full)' }}
              onClick={() => onNavigate('analytics')}
            >
              <ChartBar size={14} weight="duotone" aria-hidden="true" />
              Analitik
            </button>
          </div>
        </div>

        <div className="ov-monthly-metrics">
          <div className="ov-metric-tile ov-metric-tile--income">
            <span className="ov-metric-label">
              <ArrowDownLeft size={14} weight="bold" aria-hidden="true" />
              Uang Masuk
            </span>
            <div className="ov-metric-value">
              {formatCurrency(monthlySummary.income, currency, privacyMode)}
            </div>
          </div>

          <div className="ov-metric-tile ov-metric-tile--expense">
            <span className="ov-metric-label">
              <ArrowUpRight size={14} weight="bold" aria-hidden="true" />
              Uang Keluar
            </span>
            <div className="ov-metric-value">
              {formatCurrency(monthlySummary.expense, currency, privacyMode)}
            </div>
          </div>
        </div>

        <div className="ov-monthly-progress-block">
          <div className="ov-monthly-progress-meta">
            <span className="ov-monthly-net-label">Selisih Bersih Bulan Ini</span>
            <span
              className="ov-monthly-net-value"
              style={{
                color:
                  monthlySummary.net > 0
                    ? 'var(--accent-emerald-text)'
                    : monthlySummary.net < 0
                      ? 'var(--accent-rose)'
                      : 'var(--text-primary)',
              }}
            >
              {monthlySummary.net > 0 ? '+ ' : ''}
              {formatCurrency(monthlySummary.net, currency, privacyMode)}
            </span>
          </div>

          <div
            className="ov-progress-track"
            role="progressbar"
            aria-valuenow={monthlySummary.barPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Rasio uang keluar terhadap uang masuk bulan ini"
          >
            <div
              className="ov-progress-fill"
              style={{
                width: `${monthlySummary.barPercent}%`,
                background: monthlySummary.barColor,
              }}
            />
          </div>

          <p className="ov-monthly-ratio-note">{monthlySummary.helperText}</p>
        </div>
      </section>

      {/* Connected Bank & E-Wallet Visual Cards Strip */}
      <section aria-label="Dompet dan Rekening Terhubung">
        <div className="ov-section-head">
          <div>
            <h2 className="card-title">Dompet & Rekening</h2>
            <p className="card-description">Semua kartu bank & e-wallet keluarga dalam satu tempat.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('accounts')}>
            Kelola Semua
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {state.accounts.length === 0 ? (
          <div className="card ov-empty-box">
            <ArthaMascot mood="idle" size={64} decorative />
            <div className="ov-empty-title">Belum ada dompet terhubung nih</div>
            <p className="ov-empty-desc">
              Tambahkan rekening bank seperti BCA, BRI, SeaBank, atau e-wallet favoritmu biar saldo terpantau otomatis.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('accounts')}>
              <Plus size={14} weight="bold" aria-hidden="true" />
              Tambah Dompet
            </button>
          </div>
        ) : (
          <div className="bank-cards-strip">
            {state.accounts.map((acc) => (
              <BankCardVisual
                key={acc.id}
                account={acc}
                balance={getAccountBalance(acc, state.transactions)}
                owner={memberMap.get(acc.ownerMemberId)}
                currency={currency}
                privacyMode={privacyMode}
                compact
                onCopySuccess={(msg) => pushToast({ title: msg, variant: 'success' })}
              />
            ))}
          </div>
        )}
      </section>

      {/* Separate Kas Bersama Pocket Card (Stone) & Personal Member Balances */}
      <div className="grid-overview-main">
        {/* Kas Bersama Card */}
        <section className="pocket-card-stone ov-kas-card" aria-label="Kas Bersama Keluarga">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <span className="ov-kas-eyebrow">Kantong Bareng</span>
              <h2 style={{ fontSize: '1.12rem', fontWeight: 800, marginTop: 2 }}>
                Kas Bersama Keluarga
              </h2>
              <div className="mono-num" style={{ fontSize: '1.58rem', fontWeight: 800, marginTop: 6 }}>
                {formatCurrency(totalShared, currency, privacyMode)}
              </div>
              <p style={{ fontSize: '0.77rem', opacity: 0.76, marginTop: 5, lineHeight: 1.45 }}>
                Terpisah rapi dari saldo pribadi tiap anggota. Hanya berubah saat ada setor, ambil, atau belanja dari Kas Bersama.
              </p>
            </div>
            <div style={{ flexShrink: 0 }}>
              <SharedKasIllustration />
            </div>
          </div>

          <div className="ov-kas-actions">
            <button
              type="button"
              className="btn btn-sm ov-kas-btn-primary"
              onClick={() =>
                onNewTransaction('transfer', undefined, {
                  toAccountId: primarySharedAccount?.id,
                  lockToAccount: true,
                  sourceAccountsFilter: 'personal',
                  defaultDescription: 'Setor ke Kas Bersama',
                })
              }
            >
              <ArrowsLeftRight size={14} weight="bold" aria-hidden="true" />
              Setor ke Kas
            </button>
            <button
              type="button"
              className="btn btn-sm ov-kas-btn-soft"
              onClick={() => onNewTransaction('expense', primarySharedAccount?.id)}
            >
              Belanja dari Kas
            </button>
          </div>
        </section>

        {/* Personal Member Balances (Excludes Kas Bersama) */}
        <section className="card" style={{ padding: 'var(--space-5)' }}>
          <div className="ov-section-head" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="card-title">Saldo Pribadi Anggota</h2>
              <p className="card-description">Khusus rekening pribadi masing-masing, terpisah dari Kas Bersama.</p>
            </div>
          </div>
          <div className="ov-member-list">
            {personalSummaries.map(({ member, walletCount, balance }) => (
              <div key={member.id} className="ov-member-row">
                <div className="ov-member-info">
                  <UserAvatar name={member.name} avatarUrl={member.avatarUrl} color={member.color} size={38} />
                  <div style={{ minWidth: 0 }}>
                    <div className="ov-member-name">{member.name}</div>
                    <div className="ov-member-meta">
                      {member.roleLabel} · {walletCount} dompet
                    </div>
                  </div>
                </div>
                <div className="mono-num" style={{ fontWeight: 700, fontSize: '0.94rem', whiteSpace: 'nowrap' }}>
                  {formatCurrency(balance, currency, privacyMode)}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Main Analytics Row: Spline Cashflow Chart + Bills Due 2x2 Grid */}
      <div className="grid-overview-main">
        <section className="card">
          <div className="card-header" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="card-title">Statistik Arus Kas</h2>
              <p className="card-description">Ritme pemasukan & pengeluaran {periodMonths} bulan terakhir.</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ borderRadius: 'var(--radius-full)' }}
              onClick={() => setPeriodMonths((m) => (m === 6 ? 3 : 6))}
            >
              {periodMonths === 6 ? 'Lihat 3 Bln' : 'Lihat 6 Bln'}
            </button>
          </div>
          <CashflowChart data={monthlySeries} currency={currency} privacyMode={privacyMode} />
        </section>

        {/* Bills Due 2x2 Grid */}
        <section className="card">
          <div className="card-header" style={{ marginBottom: 14 }}>
            <div>
              <h2 className="card-title">Tagihan Jatuh Tempo</h2>
              <p className="card-description">Sekali ketuk, langsung tercatat rapi.</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ borderRadius: 'var(--radius-full)' }}
              onClick={() => onNavigate('recurring')}
            >
              <Plus size={13} weight="bold" aria-hidden="true" />
              Tagihan
            </button>
          </div>

          {upcomingBills.length === 0 ? (
            <div className="ov-empty-box" style={{ padding: '22px 14px' }}>
              <div className="ov-empty-title">Semua tagihan santai</div>
              <p className="ov-empty-desc">
                Belum ada tagihan rutin. Tambahkan langganan seperti Netflix, WiFi, atau listrik PLN agar tidak terlewat.
              </p>
            </div>
          ) : (
            <div className="bills-due-grid">
              {upcomingBills.map((bill) => {
                const cat = catMap.get(bill.categoryId);
                const days = daysUntil(bill.nextDueDate);
                const dueLabel =
                  days < 0
                    ? `Lewat ${Math.abs(days)}h`
                    : days === 0
                      ? 'Hari ini'
                      : formatDateID(bill.nextDueDate, 'short');
                return (
                  <article key={bill.id} className="bill-due-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <BrandLogo
                        brandKey={bill.brandKey}
                        text={bill.title}
                        size={36}
                        fallback={
                          <span
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: 12,
                              background: `${cat?.color ?? '#3F6F7D'}22`,
                              color: cat?.color ?? 'var(--hero-teal)',
                              display: 'grid',
                              placeItems: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <CategoryIcon name={cat?.icon ?? 'Receipt'} size={18} />
                          </span>
                        }
                      />
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          color: days <= 3 ? 'var(--accent-rose)' : 'var(--text-muted)',
                        }}
                      >
                        {dueLabel}
                      </span>
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: '0.84rem',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {bill.title}
                      </div>
                      <div
                        className="mono-num"
                        style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2, fontWeight: 600 }}
                      >
                        {formatCurrency(bill.amount, currency, privacyMode)}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-gold btn-sm"
                      style={{ width: '100%', minHeight: 32, borderRadius: 'var(--radius-full)', fontSize: '0.75rem' }}
                      onClick={() => recordRecurringPayment(bill.id)}
                    >
                      <CalendarCheck size={13} weight="bold" aria-hidden="true" />
                      Bayar
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* 6. Recent Transactions List with CategoryMascotAvatar & OCR Badge */}
      <section className="card">
        <div className="card-header" style={{ marginBottom: 10 }}>
          <div>
            <h2 className="card-title">Transaksi Terakhir</h2>
            <p className="card-description">Ketuk catatan mana saja untuk melihat detail & bukti struk.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('transactions')}>
            Lihat Semua
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="ov-empty-box">
            <ArthaMascot mood="idle" size={76} decorative />
            <div className="ov-empty-title">Belum ada catatan transaksi</div>
            <p className="ov-empty-desc">
              Yuk mulai dari pengeluaran kecil hari ini atau coba scan struk belanja biar Artha bantu isikan otomatis!
            </p>
            <div className="ov-empty-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onNewTransaction('expense')}>
                <Plus size={14} weight="bold" aria-hidden="true" />
                Catat Pertama
              </button>
              <button
                type="button"
                className="btn btn-gold btn-sm"
                onClick={onOpenScanner}
              >
                <Scan size={14} weight="bold" aria-hidden="true" />
                Scan Nota
              </button>
            </div>
          </div>
        ) : (
          <ul className="ov-tx-list">
            {recentTransactions.map((tx) => {
              const cat = catMap.get(tx.categoryId);
              const acc = accMap.get(tx.accountId);
              const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
              const isIncome = tx.type === 'income';
              const isTransfer = tx.type === 'transfer';
              const hasOcrNote = Boolean(tx.receiptNote);

              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    className="ov-tx-row"
                    onClick={() => onViewReceipt(tx)}
                  >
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

                    <div className="ov-tx-body">
                      <div className="ov-tx-title-row">
                        <span className="ov-tx-title">{tx.description}</span>
                        {hasOcrNote && (
                          <span className="ov-ocr-pill" title="Dicatat dari hasil scan struk OCR">
                            <Scan size={10} weight="bold" aria-hidden="true" />
                            Scan OCR
                          </span>
                        )}
                      </div>
                      <div className="ov-tx-meta">
                        {isIncome ? (
                          <ArrowDownLeft size={12} weight="bold" color="var(--accent-emerald)" aria-hidden="true" />
                        ) : isTransfer ? (
                          <ArrowsLeftRight size={12} weight="bold" color="var(--accent-blue)" aria-hidden="true" />
                        ) : (
                          <ArrowUpRight size={12} weight="bold" color="var(--accent-rose)" aria-hidden="true" />
                        )}
                        <span>
                          {isTransfer
                            ? `${acc?.name ?? ''} → ${toAcc?.name ?? ''}`
                            : `${acc?.name ?? ''} · ${formatDateID(tx.date, 'short')}`}
                        </span>
                      </div>
                    </div>

                    <span
                      className="tx-amount-chip"
                      style={{
                        color: isIncome
                          ? 'var(--accent-emerald-text)'
                          : isTransfer
                            ? 'var(--accent-blue)'
                            : 'var(--text-primary)',
                      }}
                    >
                      {isIncome ? '+ ' : isTransfer ? '' : '- '}
                      {formatCurrency(tx.amount, currency, privacyMode)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
