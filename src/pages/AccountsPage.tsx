import React, { useMemo, useState } from 'react';
import {
  ArrowsLeftRight,
  PencilSimple,
  Plus,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { Account, AccountType } from '../types/finance';
import { formatCurrency, getAccountBalance, getCurrentMonthKey, getMonthKey } from '../utils/format';
import { ACCOUNT_TYPE_LABELS, AccountTypeIcon } from '../components/IconResolver';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface AccountsPageProps {
  onQuickTransfer: (fromAccountId: string) => void;
}

const SWATCH_COLORS = ['#2563EB', '#059669', '#0284C7', '#0D9488', '#D97706', '#64748B'];

export function AccountsPage({ onQuickTransfer }: AccountsPageProps) {
  const { state, addAccount, updateAccount, deleteAccount } = useFinance();
  const { currency, privacyMode } = state.settings;

  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Account | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [ownerMemberId, setOwnerMemberId] = useState('');
  const [targetBalance, setTargetBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [lastFour, setLastFour] = useState('');
  const [color, setColor] = useState(SWATCH_COLORS[0]);
  const [submitted, setSubmitted] = useState(false);

  const curMonth = getCurrentMonthKey();
  const memberMap = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members]);

  const enriched = useMemo(() => {
    return state.accounts.map((acc) => {
      const balance = getAccountBalance(acc, state.transactions);
      let monthlyIn = 0;
      let monthlyOut = 0;
      for (const tx of state.transactions) {
        if (getMonthKey(tx.date) !== curMonth) continue;
        if (tx.type === 'income' && tx.accountId === acc.id) monthlyIn += tx.amount;
        if (tx.type === 'expense' && tx.accountId === acc.id) monthlyOut += tx.amount;
        if (tx.type === 'transfer') {
          if (tx.accountId === acc.id) monthlyOut += tx.amount;
          if (tx.toAccountId === acc.id) monthlyIn += tx.amount;
        }
      }
      return { ...acc, balance, monthlyIn, monthlyOut, owner: memberMap.get(acc.ownerMemberId) };
    });
  }, [state.accounts, state.transactions, curMonth, memberMap]);

  const visibleAccounts = useMemo(
    () =>
      memberFilter === 'all'
        ? enriched
        : enriched.filter((acc) => acc.ownerMemberId === memberFilter),
    [enriched, memberFilter]
  );

  const { totalAssets, totalLiabilities, allocation } = useMemo(() => {
    let assets = 0;
    let liabilities = 0;
    const groups: Record<string, number> = { bank: 0, investment: 0, ewallet: 0, cash: 0 };
    for (const acc of visibleAccounts) {
      if (acc.balance >= 0) {
        assets += acc.balance;
        if (acc.type in groups) groups[acc.type] += acc.balance;
      } else {
        liabilities += Math.abs(acc.balance);
      }
    }
    return { totalAssets: assets, totalLiabilities: liabilities, allocation: groups };
  }, [visibleAccounts]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setInstitution('');
    setType('bank');
    setOwnerMemberId(
      memberFilter !== 'all' ? memberFilter : (state.settings.activeMemberId || state.members[0]?.id || '')
    );
    setTargetBalance('0');
    setCreditLimit('');
    setLastFour('');
    setColor(SWATCH_COLORS[0]);
    setSubmitted(false);
    setModalOpen(true);
  };

  const openEdit = (acc: Account & { balance: number }) => {
    setEditing(acc);
    setName(acc.name);
    setInstitution(acc.institution);
    setType(acc.type);
    setOwnerMemberId(acc.ownerMemberId);
    setTargetBalance(String(acc.balance));
    setCreditLimit(acc.creditLimit ? String(acc.creditLimit) : '');
    setLastFour(acc.lastFour ?? '');
    setColor(acc.color);
    setSubmitted(false);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const parsedBal = Number(targetBalance);
    if (!name.trim() || !Number.isFinite(parsedBal)) return;

    const parsedLimit = creditLimit ? Number(creditLimit) : undefined;
    const finalOwner = ownerMemberId || state.members[0]?.id || 'mem-shared';

    if (editing) {
      const currentLive = getAccountBalance(editing, state.transactions);
      const delta = parsedBal - currentLive;
      updateAccount(editing.id, {
        name: name.trim(),
        institution: institution.trim() || ACCOUNT_TYPE_LABELS[type],
        type,
        ownerMemberId: finalOwner,
        initialBalance: editing.initialBalance + delta,
        creditLimit: type === 'credit' ? parsedLimit : undefined,
        lastFour: lastFour.trim() || undefined,
        color,
      });
    } else {
      addAccount({
        name: name.trim(),
        institution: institution.trim() || ACCOUNT_TYPE_LABELS[type],
        type,
        ownerMemberId: finalOwner,
        initialBalance: parsedBal,
        creditLimit: type === 'credit' ? parsedLimit : undefined,
        lastFour: lastFour.trim() || undefined,
        color,
        includeInNetWorth: true,
      });
    }
    setModalOpen(false);
  };

  const allocSegments = [
    { key: 'bank', label: 'Rekening Bank', value: allocation.bank, color: '#2563EB' },
    { key: 'investment', label: 'Investasi', value: allocation.investment, color: '#059669' },
    { key: 'ewallet', label: 'E-Wallet', value: allocation.ewallet, color: '#0284C7' },
    { key: 'cash', label: 'Tunai', value: allocation.cash, color: '#64748B' },
  ].filter((s) => s.value > 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      {/* Member Filter Pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div className="segmented" role="group" aria-label="Filter pemilik sumber dana">
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={memberFilter === 'all'}
            onClick={() => setMemberFilter('all')}
          >
            Semua Sumber ({enriched.length})
          </button>
          {state.members.map((m) => (
            <button
              key={m.id}
              type="button"
              className="segmented-btn"
              aria-pressed={memberFilter === m.id}
              onClick={() => setMemberFilter(m.id)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <span className="legend-dot" style={{ background: m.color, borderRadius: 99 }} aria-hidden="true" />
              {m.name}
            </button>
          ))}
        </div>

        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
          <Plus size={15} weight="bold" aria-hidden="true" />
          Tambah Dompet
        </button>
      </div>

      {/* Net Worth Composition Card */}
      <section className="card">
        <div className="card-header" style={{ marginBottom: 'var(--space-4)' }}>
          <div>
            <h2 className="card-title">
              {memberFilter === 'all'
                ? `Komposisi Kekayaan ${state.settings.familyName}`
                : `Dompet & Sumber Dana — ${memberMap.get(memberFilter)?.name ?? ''}`}
            </h2>
            <p className="card-description">
              Seluruh sumber dana anggota tetap dihitung dalam satu pembukuan keluarga terpadu.
            </p>
          </div>
        </div>

        <div className="grid-3" style={{ marginBottom: 'var(--space-5)' }}>
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              Kekayaan Bersih
            </div>
            <div className="mono-num" style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: 4 }}>
              {formatCurrency(totalAssets - totalLiabilities, currency, privacyMode)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              Total Aset Positif
            </div>
            <div
              className="mono-num"
              style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--accent-emerald)', marginTop: 4 }}
            >
              {formatCurrency(totalAssets, currency, privacyMode)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              Kewajiban / Tagihan Kartu
            </div>
            <div
              className="mono-num"
              style={{
                fontSize: '1.3rem',
                fontWeight: 700,
                color: totalLiabilities > 0 ? 'var(--accent-rose)' : 'var(--text-secondary)',
                marginTop: 4,
              }}
            >
              {formatCurrency(totalLiabilities, currency, privacyMode)}
            </div>
          </div>
        </div>

        {totalAssets > 0 && (
          <div>
            <div
              style={{
                display: 'flex',
                height: 10,
                borderRadius: 'var(--radius-full)',
                overflow: 'hidden',
                gap: 2,
                background: 'var(--bg-subtle)',
              }}
              role="img"
              aria-label="Proporsi aset berdasarkan jenis dompet"
            >
              {allocSegments.map((seg) => (
                <div
                  key={seg.key}
                  style={{
                    width: `${(seg.value / totalAssets) * 100}%`,
                    background: seg.color,
                  }}
                  title={`${seg.label}: ${formatCurrency(seg.value, currency, privacyMode)}`}
                />
              ))}
            </div>
            <div className="chart-legend" style={{ marginTop: 12 }}>
              {allocSegments.map((seg) => (
                <span key={seg.key} className="legend-item">
                  <span className="legend-dot" style={{ background: seg.color }} />
                  <span>{seg.label}</span>
                  <strong className="mono-num" style={{ color: 'var(--text-primary)' }}>
                    {((seg.value / totalAssets) * 100).toFixed(0)}%
                  </strong>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Account Cards Grid */}
      <section className="grid-3" aria-label="Daftar Dompet dan Rekening">
        {visibleAccounts.map((acc) => {
          const isCredit = acc.type === 'credit';
          const usedCredit = isCredit ? Math.max(0, -acc.balance) : 0;
          const creditRatio = isCredit && acc.creditLimit ? Math.min(1, usedCredit / acc.creditLimit) : 0;

          return (
            <article key={acc.id} className="account-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div
                  className="cat-avatar"
                  style={{
                    background: `${acc.color}1C`,
                    color: acc.color,
                  }}
                >
                  <AccountTypeIcon type={acc.type} size={20} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.25 }}>
                    {acc.name}
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                    {acc.owner && (
                      <span
                        className="badge badge-neutral"
                        style={{ padding: '1px 8px', fontSize: '0.68rem', fontWeight: 600 }}
                      >
                        <span
                          className="legend-dot"
                          style={{ width: 6, height: 6, borderRadius: 99, background: acc.owner.color }}
                          aria-hidden="true"
                        />
                        {acc.owner.name}
                      </span>
                    )}
                    <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      {ACCOUNT_TYPE_LABELS[acc.type]} {acc.lastFour ? `· ••${acc.lastFour}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  {isCredit && acc.balance < 0 ? 'Tagihan Berjalan' : 'Saldo Saat Ini'}
                </div>
                <div
                  className="mono-num"
                  style={{
                    fontSize: '1.35rem',
                    fontWeight: 700,
                    marginTop: 2,
                    color: acc.balance < 0 ? 'var(--accent-rose)' : 'var(--text-primary)',
                  }}
                >
                  {formatCurrency(acc.balance, currency, privacyMode)}
                </div>
              </div>

              {isCredit && acc.creditLimit ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.74rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span>Penggunaan Limit</span>
                    <span className="mono-num">
                      {(creditRatio * 100).toFixed(0)}% dari {formatCurrency(acc.creditLimit, currency, privacyMode)}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${creditRatio * 100}%`,
                        background: creditRatio > 0.7 ? 'var(--accent-rose)' : 'var(--accent-amber)',
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                    fontSize: '0.75rem',
                  }}
                >
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>Masuk bln ini</div>
                    <div className="mono-num" style={{ fontWeight: 600, color: 'var(--accent-emerald)', marginTop: 2 }}>
                      +{formatCurrency(acc.monthlyIn, currency, privacyMode)}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>Keluar bln ini</div>
                    <div className="mono-num" style={{ fontWeight: 600, marginTop: 2 }}>
                      -{formatCurrency(acc.monthlyOut, currency, privacyMode)}
                    </div>
                  </div>
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  paddingTop: 6,
                  borderTop: '1px solid var(--border-subtle)',
                  marginTop: 'auto',
                }}
              >
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onQuickTransfer(acc.id)}
                >
                  <ArrowsLeftRight size={14} weight="bold" aria-hidden="true" />
                  Transfer
                </button>
                <div style={{ display: 'inline-flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon-sm"
                    onClick={() => openEdit(acc)}
                    aria-label={`Edit dompet ${acc.name}`}
                  >
                    <PencilSimple size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-icon-sm"
                    onClick={() => setConfirmDelete(acc)}
                    aria-label={`Hapus dompet ${acc.name}`}
                  >
                    <Trash size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* Add / Edit Account Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit & Sesuaikan Saldo Dompet' : 'Tambah Dompet / Sumber Dana Baru'}
      >
        <form onSubmit={handleSubmit} noValidate>
          <div className="dialog-body form-grid">
            <div className="form-row-2">
              <div className="field">
                <label htmlFor="acc-name" className="field-label">
                  Nama Dompet
                </label>
                <input
                  id="acc-name"
                  type="text"
                  required
                  className="input"
                  placeholder="Contoh: BCA Ayah / Jago Ibu"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={submitted && !name.trim() ? 'true' : 'false'}
                />
                <div className="error-msg">
                  <WarningCircle size={14} weight="fill" aria-hidden="true" />
                  <span>Nama dompet wajib diisi.</span>
                </div>
              </div>

              <div className="field">
                <label htmlFor="acc-owner" className="field-label">
                  Pemilik Sumber Dana
                </label>
                <select
                  id="acc-owner"
                  className="select"
                  value={ownerMemberId}
                  onChange={(e) => setOwnerMemberId(e.target.value)}
                >
                  {state.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.roleLabel})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="acc-type" className="field-label">
                  Jenis Akun
                </label>
                <select
                  id="acc-type"
                  className="select"
                  value={type}
                  onChange={(e) => setType(e.target.value as AccountType)}
                >
                  <option value="bank">Rekening Bank</option>
                  <option value="ewallet">E-Wallet</option>
                  <option value="investment">Investasi & Tabungan</option>
                  <option value="cash">Dompet Tunai</option>
                  <option value="credit">Kartu Kredit</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="acc-inst" className="field-label">
                  Institusi / Bank
                </label>
                <input
                  id="acc-inst"
                  type="text"
                  className="input"
                  placeholder="Bank Mandiri, Bibit, OVO..."
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="acc-bal" className="field-label">
                  {editing ? 'Saldo Aktual Saat Ini' : 'Saldo Awal'}
                </label>
                <span className="field-hint">
                  Gunakan angka negatif untuk tagihan kartu kredit berjalan.
                </span>
                <input
                  id="acc-bal"
                  type="number"
                  required
                  className="input mono-num"
                  value={targetBalance}
                  onChange={(e) => setTargetBalance(e.target.value)}
                />
              </div>

              {type === 'credit' ? (
                <div className="field">
                  <label htmlFor="acc-limit" className="field-label">
                    Limit Kartu Kredit
                  </label>
                  <span className="field-hint">Untuk memantau rasio penggunaan kredit.</span>
                  <input
                    id="acc-limit"
                    type="number"
                    min="0"
                    className="input mono-num"
                    placeholder="25000000"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                  />
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="acc-last4" className="field-label">
                    4 Digit Akhir / Kode <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional)</span>
                  </label>
                  <input
                    id="acc-last4"
                    type="text"
                    maxLength={6}
                    className="input mono-num"
                    placeholder="4821"
                    value={lastFour}
                    onChange={(e) => setLastFour(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="field">
              <span className="field-label">Warna Identitas</span>
              <div style={{ display: 'flex', gap: 10 }}>
                {SWATCH_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Pilih warna ${c}`}
                    aria-pressed={color === c}
                    onClick={() => setColor(c)}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 'var(--radius-full)',
                      background: c,
                      border: color === c ? '3px solid var(--accent-emerald)' : '2px solid transparent',
                      outlineOffset: 2,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary">
              {editing ? 'Simpan Perubahan' : 'Tambah Dompet'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) deleteAccount(confirmDelete.id);
        }}
        title="Hapus Dompet?"
        message={`Dompet "${confirmDelete?.name ?? ''}" akan dihapus dari daftar akun keluarga.`}
        confirmLabel="Hapus"
      />
    </div>
  );
}
