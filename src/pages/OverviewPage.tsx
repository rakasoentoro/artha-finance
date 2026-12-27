import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowsLeftRight,
  CalendarCheck,
  Eye,
  EyeSlash,
  Plus,
  Scan,
  Wallet,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { NavSection, Transaction } from '../types/finance';
import {
  computeMonthlySeries,
  daysUntil,
  formatCompactCurrency,
  formatCurrency,
  formatDateID,
  getAccountBalance,
  getShortFirstName,
} from '../utils/format';
import { CashflowChart } from '../components/CashflowChart';
import { CategoryIcon } from '../components/IconResolver';
import { BrandLogo } from '../components/BrandLogo';
import { BankCardVisual } from '../components/BankCardVisual';
import { UserAvatar } from '../components/UserAvatar';
import { HeroCardIllustration, SharedKasIllustration } from '../components/EditorialArt';

interface OverviewPageProps {
  onNavigate: (section: NavSection, filterCategoryId?: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onViewReceipt: (tx: Transaction) => void;
  onNewTransaction: (type?: 'income' | 'expense' | 'transfer', accountId?: string) => void;
  onOpenScanner: () => void;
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
  const { sharedMembers, personalMembers } = useMemo(() => {
    const shared = state.members.filter((m) => m.isSharedPool);
    const personal = state.members.filter((m) => !m.isSharedPool);
    return { sharedMembers: shared, personalMembers: personal };
  }, [state.members]);

  const sharedMemberIds = useMemo(() => new Set(sharedMembers.map((m) => m.id)), [sharedMembers]);

  const { totalPersonal, totalShared, totalAll } = useMemo(() => {
    let personal = 0;
    let shared = 0;
    for (const acc of state.accounts) {
      if (!acc.includeInNetWorth) continue;
      const bal = getAccountBalance(acc, state.transactions);
      if (sharedMemberIds.has(acc.ownerMemberId)) {
        shared += bal;
      } else {
        personal += bal;
      }
    }
    return { totalPersonal: personal, totalShared: shared, totalAll: personal + shared };
  }, [state.accounts, state.transactions, sharedMemberIds]);

  const sharedAccounts = useMemo(
    () => state.accounts.filter((a) => sharedMemberIds.has(a.ownerMemberId)),
    [state.accounts, sharedMemberIds]
  );

  // Per-member personal balance ONLY (strictly excludes Kas Bersama)
  const personalSummaries = useMemo(() => {
    return personalMembers.map((member) => {
      const owned = state.accounts.filter((a) => a.ownerMemberId === member.id);
      const balance = owned.reduce((sum, acc) => sum + getAccountBalance(acc, state.transactions), 0);
      return { member, walletCount: owned.length, balance };
    });
  }, [personalMembers, state.accounts, state.transactions]);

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
  const firstSharedAccId = sharedAccounts[0]?.id;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      {/* Clean Mobile-Friendly Greeting Row (Item 4 + Pin 3 Avatar) */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <UserAvatar
            name={activeMember?.name ?? firstName}
            avatarUrl={cloudSession.user?.avatarUrl ?? activeMember?.avatarUrl}
            color={activeMember?.color ?? '#3F6F7D'}
            size={46}
            rounded="squircle"
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              Halo, {firstName}
            </div>
            <h2
              style={{
                fontSize: '1.15rem',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                lineHeight: 1.2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {state.settings.familyName}
            </h2>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onNavigate('settings')}
          style={{ borderRadius: 999, flexShrink: 0 }}
        >
          Profil
        </button>
      </div>

      {/* Hero Slate-Teal Total Balance Card (Pin 1) */}
      <section className="hero-balance-card" aria-label="Total Saldo Keluarga">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, position: 'relative', zIndex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, opacity: 0.88 }}>
              Saldo Total Gabungan
            </span>
            <button
              type="button"
              onClick={togglePrivacyMode}
              className="bank-card-icon-btn"
              style={{ width: 26, height: 26 }}
              aria-label={privacyMode ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
            >
              {privacyMode ? <EyeSlash size={13} /> : <Eye size={13} />}
            </button>
          </div>

          <div
            className="mono-num"
            style={{
              fontSize: 'clamp(1.55rem, 4.5vw, 2.15rem)',
              fontWeight: 800,
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
            }}
          >
            {formatCurrency(totalAll, currency, privacyMode)}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
            <span
              style={{
                background: 'rgba(12, 24, 28, 0.28)',
                borderRadius: 999,
                padding: '4px 10px',
                fontSize: '0.73rem',
                fontWeight: 600,
              }}
              className="mono-num"
            >
              Pribadi: {formatCompactCurrency(totalPersonal, currency, privacyMode)}
            </span>
            <span
              style={{
                background: 'rgba(221, 214, 206, 0.24)',
                borderRadius: 999,
                padding: '4px 10px',
                fontSize: '0.73rem',
                fontWeight: 600,
              }}
              className="mono-num"
            >
              Kas Bersama: {formatCompactCurrency(totalShared, currency, privacyMode)}
            </span>
          </div>
        </div>

        <div className="hero-art-hide-sm" style={{ flexShrink: 0, position: 'relative', zIndex: 1 }}>
          <HeroCardIllustration />
        </div>
      </section>

      {/* 4 Circular Quick Actions (Pin 1) */}
      <section className="quick-actions-row" aria-label="Aksi Cepat">
        <button type="button" className="quick-action-btn" onClick={() => onNewTransaction('expense')}>
          <span className="quick-action-circle">
            <Plus size={22} weight="bold" aria-hidden="true" />
          </span>
          <span>Catat</span>
        </button>
        <button type="button" className="quick-action-btn" onClick={onOpenScanner}>
          <span className="quick-action-circle">
            <Scan size={22} weight="duotone" aria-hidden="true" />
          </span>
          <span>Scan Nota</span>
        </button>
        <button type="button" className="quick-action-btn" onClick={() => onNewTransaction('transfer')}>
          <span className="quick-action-circle">
            <ArrowsLeftRight size={21} weight="bold" aria-hidden="true" />
          </span>
          <span>Transfer</span>
        </button>
        <button type="button" className="quick-action-btn" onClick={() => onNavigate('accounts')}>
          <span className="quick-action-circle">
            <Wallet size={21} weight="duotone" aria-hidden="true" />
          </span>
          <span>Rekening</span>
        </button>
      </section>

      {/* Connected Bank & E-Wallet Visual Cards Strip (Items 8, 19, 20) */}
      <section aria-label="Rekening dan Dompet Terhubung">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 className="card-title">Rekening & E-Wallet</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('accounts')}>
            Kelola Semua
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {state.accounts.length === 0 ? (
          <div className="card empty-state" style={{ padding: '24px 16px' }}>
            <p style={{ fontSize: '0.86rem' }}>Belum ada rekening terhubung. Tambahkan BCA, BRI, SeaBank, atau e-wallet Anda.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('accounts')}>
              <Plus size={14} weight="bold" />
              Tambah Rekening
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

      {/* Separate Kas Bersama Pocket Card (Stone) & Personal Member Balances (Item 7 + Pin 1 Screen 2) */}
      <div className="grid-overview-main">
        {/* Kas Bersama Card */}
        <section className="pocket-card-stone" aria-label="Kas Bersama Keluarga">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  opacity: 0.72,
                }}
              >
                Kantong Gabungan
              </span>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 800, marginTop: 2 }}>
                Kas Bersama Keluarga
              </h2>
              <div className="mono-num" style={{ fontSize: '1.55rem', fontWeight: 800, marginTop: 6 }}>
                {formatCurrency(totalShared, currency, privacyMode)}
              </div>
              <p style={{ fontSize: '0.75rem', opacity: 0.72, marginTop: 4, lineHeight: 1.4 }}>
                Terpisah dari saldo pribadi tiap anggota. Hanya berubah saat ada setor, ambil, atau transaksi dari Kas Bersama.
              </p>
            </div>
            <div style={{ flexShrink: 0 }}>
              <SharedKasIllustration />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: '#0C181C', color: '#FFFFFF', borderRadius: 999 }}
              onClick={() => onNewTransaction('transfer')}
            >
              <ArrowsLeftRight size={14} weight="bold" aria-hidden="true" />
              Setor ke Kas
            </button>
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: 'rgba(12, 24, 28, 0.1)', color: '#0C181C', borderRadius: 999 }}
              onClick={() => onNewTransaction('expense', firstSharedAccId)}
            >
              Catat dari Kas
            </button>
          </div>
        </section>

        {/* Personal Member Balances (Excludes Kas Bersama) */}
        <section className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div>
              <h2 className="card-title">Saldo Pribadi Anggota</h2>
              <p className="card-description">Hanya menghitung rekening milik pribadi masing-masing.</p>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {personalSummaries.map(({ member, walletCount, balance }) => (
              <div
                key={member.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: 'var(--bg-subtle)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <UserAvatar name={member.name} avatarUrl={member.avatarUrl} color={member.color} size={36} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {member.name}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {member.roleLabel} · {walletCount} rekening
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

      {/* Main Analytics Row: Spline Cashflow Chart (Pin 3) + Bills Due 2x2 Grid (Pin 3 + Item 20) */}
      <div className="grid-overview-main">
        <section className="card">
          <div className="card-header" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="card-title">Statistik Arus Kas</h2>
              <p className="card-description">Tren {periodMonths} bulan terakhir seluruh keluarga.</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setPeriodMonths((m) => (m === 6 ? 3 : 6))}
            >
              {periodMonths === 6 ? 'Lihat 3 Bln' : 'Lihat 6 Bln'}
            </button>
          </div>
          <CashflowChart data={monthlySeries} currency={currency} privacyMode={privacyMode} />
        </section>

        {/* Bills Due 2x2 Grid (Pin 3) */}
        <section className="card">
          <div className="card-header" style={{ marginBottom: 14 }}>
            <div>
              <h2 className="card-title">Tagihan Jatuh Tempo</h2>
              <p className="card-description">Bayar 1 klik langsung tercatat.</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ borderRadius: 999 }}
              onClick={() => onNavigate('recurring')}
            >
              <Plus size={13} weight="bold" aria-hidden="true" />
              Tagihan
            </button>
          </div>

          {upcomingBills.length === 0 ? (
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Belum ada tagihan rutin. Tambahkan Netflix, YouTube, Internet, atau PLN.
            </p>
          ) : (
            <div className="bills-due-grid">
              {upcomingBills.map((bill) => {
                const cat = catMap.get(bill.categoryId);
                const days = daysUntil(bill.nextDueDate);
                const dueLabel = days < 0 ? `Lewat ${Math.abs(days)}h` : days === 0 ? 'Hari ini' : formatDateID(bill.nextDueDate, 'short');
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
                              borderRadius: 10,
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
                      <span style={{ fontSize: '0.68rem', fontWeight: 600, color: days <= 3 ? 'var(--accent-rose)' : 'var(--text-muted)' }}>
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
                      <div className="mono-num" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2, fontWeight: 600 }}>
                        {formatCurrency(bill.amount, currency, privacyMode)}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-gold btn-sm"
                      style={{ width: '100%', minHeight: 30, borderRadius: 999, fontSize: '0.74rem' }}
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

      {/* Recent Transactions List (Pin 1 + Pin 3 arrows + real BrandLogo) */}
      <section className="card">
        <div className="card-header" style={{ marginBottom: 10 }}>
          <div>
            <h2 className="card-title">Transaksi Terakhir</h2>
            <p className="card-description">Ketuk transaksi mana saja untuk melihat bukti struk.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('transactions')}>
            Lihat Semua
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="empty-state" style={{ padding: '28px 16px' }}>
            <p>Belum ada transaksi tercatat. Gunakan tombol Catat atau Scan Nota di atas.</p>
          </div>
        ) : (
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {recentTransactions.map((tx) => {
              const cat = catMap.get(tx.categoryId);
              const acc = accMap.get(tx.accountId);
              const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
              const isIncome = tx.type === 'income';
              const isTransfer = tx.type === 'transfer';

              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => onViewReceipt(tx)}
                    style={{
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      borderBottom: '1px solid var(--border-subtle)',
                      padding: '11px 6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      textAlign: 'start',
                    }}
                  >
                    <BrandLogo
                      text={`${tx.merchant ?? ''} ${tx.description}`}
                      size={40}
                      fallback={
                        <span
                          className="cat-avatar"
                          style={{
                            width: 40,
                            height: 40,
                            background: isTransfer ? 'var(--accent-blue-soft)' : `${cat?.color ?? '#3F6F7D'}1A`,
                            color: isTransfer ? 'var(--accent-blue)' : (cat?.color ?? 'var(--hero-teal)'),
                          }}
                        >
                          {isTransfer ? (
                            <ArrowsLeftRight size={18} weight="duotone" aria-hidden="true" />
                          ) : (
                            <CategoryIcon name={cat?.icon ?? 'DotsThreeCircle'} size={18} />
                          )}
                        </span>
                      }
                    />

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: '0.88rem',
                          color: 'var(--text-primary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {tx.description}
                      </div>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                          marginTop: 2,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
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
                          ? 'var(--accent-emerald)'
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
