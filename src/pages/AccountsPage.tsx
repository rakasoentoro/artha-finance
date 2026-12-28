import React, { useMemo, useState } from 'react';
import { Plus, WarningCircle } from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { Account, AccountType } from '../types/finance';
import {
  ACCOUNT_BRAND_PRESETS,
  inferBrandDefaultAccountType,
} from '../data/brandCatalog';
import { formatCurrency, getAccountBalance } from '../utils/format';
import { ACCOUNT_TYPE_LABELS } from '../components/IconResolver';
import { BankCardVisual } from '../components/BankCardVisual';
import { BrandLogo } from '../components/BrandLogo';
import { CurrencyInput } from '../components/CurrencyInput';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface AccountsPageProps {
  onQuickTransfer: (fromAccountId: string) => void;
}

const SWATCH_COLORS = ['#003D79', '#00529C', '#FF5B00', '#00AED6', '#059669', '#3F6F7D'];

export function AccountsPage({ onQuickTransfer }: AccountsPageProps) {
  const { state, addAccount, updateAccount, deleteAccount, pushToast } = useFinance();
  const { currency, privacyMode } = state.settings;

  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Account | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [brandKey, setBrandKey] = useState<string>('bca');
  const [type, setType] = useState<AccountType>('bank');
  const [ownerMemberId, setOwnerMemberId] = useState('');
  const [targetBalance, setTargetBalance] = useState<number | ''>(0);
  const [creditLimit, setCreditLimit] = useState<number | ''>('');
  const [accountNumber, setAccountNumber] = useState('');
  const [hideNumberByDefault, setHideNumberByDefault] = useState(true);
  const [color, setColor] = useState(SWATCH_COLORS[0]);
  const [submitted, setSubmitted] = useState(false);

  const memberMap = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members]);

  const enriched = useMemo(() => {
    return state.accounts.map((acc) => ({
      ...acc,
      balance: getAccountBalance(acc, state.transactions),
      owner: memberMap.get(acc.ownerMemberId),
    }));
  }, [state.accounts, state.transactions, memberMap]);

  const visibleAccounts = useMemo(
    () =>
      memberFilter === 'all'
        ? enriched
        : enriched.filter((acc) => acc.ownerMemberId === memberFilter),
    [enriched, memberFilter]
  );

  const { totalAssets, totalLiabilities } = useMemo(() => {
    let assets = 0;
    let liabilities = 0;
    for (const acc of visibleAccounts) {
      if (acc.balance >= 0) assets += acc.balance;
      else liabilities += Math.abs(acc.balance);
    }
    return { totalAssets: assets, totalLiabilities: liabilities };
  }, [visibleAccounts]);

  const pickBrandPreset = (key: string) => {
    const preset = ACCOUNT_BRAND_PRESETS.find((b) => b.key === key);
    if (!preset) return;
    setBrandKey(preset.key);
    setInstitution(preset.label);
    setColor(preset.bg);
    setType(inferBrandDefaultAccountType(preset.key));
    if (!editing && !name.trim()) {
      const ownerFirst = memberMap.get(ownerMemberId)?.name.split(' ')[0] ?? '';
      setName(ownerFirst ? `${preset.label} ${ownerFirst}` : preset.label);
    }
  };

  const openCreate = () => {
    const defaultOwner =
      memberFilter !== 'all' ? memberFilter : (state.settings.activeMemberId || state.members[0]?.id || '');
    setEditing(null);
    setName('');
    setInstitution('BCA');
    setBrandKey('bca');
    setType('bank');
    setOwnerMemberId(defaultOwner);
    setTargetBalance(0);
    setCreditLimit('');
    setAccountNumber('');
    setHideNumberByDefault(true);
    setColor('#003D79');
    setSubmitted(false);
    setModalOpen(true);
  };

  const openEdit = (acc: Account & { balance: number }) => {
    setEditing(acc);
    setName(acc.name);
    setInstitution(acc.institution);
    setBrandKey(acc.brandKey ?? '');
    setType(acc.type);
    setOwnerMemberId(acc.ownerMemberId);
    setTargetBalance(acc.balance);
    setCreditLimit(acc.creditLimit ?? '');
    setAccountNumber(acc.accountNumber ?? '');
    setHideNumberByDefault(acc.hideNumberByDefault ?? true);
    setColor(acc.color);
    setSubmitted(false);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const parsedBal = typeof targetBalance === 'number' ? targetBalance : 0;
    if (!name.trim() || !Number.isFinite(parsedBal)) return;

    const cleanNum = accountNumber.replace(/\s+/g, '');
    const lastFour = cleanNum ? cleanNum.slice(-4) : undefined;
    const parsedLimit = typeof creditLimit === 'number' && creditLimit > 0 ? creditLimit : undefined;
    const finalOwner = ownerMemberId || state.members[0]?.id || 'mem-shared';

    if (editing) {
      const currentLive = getAccountBalance(editing, state.transactions);
      const delta = parsedBal - currentLive;
      updateAccount(editing.id, {
        name: name.trim(),
        institution: institution.trim() || ACCOUNT_TYPE_LABELS[type],
        brandKey: brandKey || undefined,
        type,
        ownerMemberId: finalOwner,
        initialBalance: editing.initialBalance + delta,
        creditLimit: type === 'credit' ? parsedLimit : undefined,
        accountNumber: cleanNum || undefined,
        lastFour,
        hideNumberByDefault,
        color,
      });
    } else {
      addAccount({
        name: name.trim(),
        institution: institution.trim() || ACCOUNT_TYPE_LABELS[type],
        brandKey: brandKey || undefined,
        type,
        ownerMemberId: finalOwner,
        initialBalance: parsedBal,
        creditLimit: type === 'credit' ? parsedLimit : undefined,
        accountNumber: cleanNum || undefined,
        lastFour,
        hideNumberByDefault,
        color,
        includeInNetWorth: true,
      });
    }
    setModalOpen(false);
  };

  const deleteTxCount = confirmDelete
    ? state.transactions.filter((t) => t.accountId === confirmDelete.id || t.toAccountId === confirmDelete.id).length
    : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      {/* Member Filter Pills & Add Button */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div className="segmented" role="group" aria-label="Filter pemilik rekening">
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={memberFilter === 'all'}
            onClick={() => setMemberFilter('all')}
          >
            Semua ({enriched.length})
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
              {m.name.split(' ')[0]}
            </button>
          ))}
        </div>

        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
          <Plus size={15} weight="bold" aria-hidden="true" />
          Tambah Rekening
        </button>
      </div>

      {/* Summary Banner */}
      <section className="hero-balance-card" style={{ padding: '20px 22px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, position: 'relative', zIndex: 1 }}>
          <span style={{ fontSize: '0.78rem', opacity: 0.85 }}>
            {memberFilter === 'all'
              ? 'Total Saldo Semua Rekening'
              : `Saldo Rekening — ${memberMap.get(memberFilter)?.name ?? ''}`}
          </span>
          <span className="mono-num" style={{ fontSize: '1.65rem', fontWeight: 800 }}>
            {formatCurrency(totalAssets - totalLiabilities, currency, privacyMode)}
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, position: 'relative', zIndex: 1, fontSize: '0.78rem' }}>
          <div>
            <div style={{ opacity: 0.78 }}>Aset</div>
            <strong className="mono-num">{formatCurrency(totalAssets, currency, privacyMode)}</strong>
          </div>
          {totalLiabilities > 0 && (
            <div>
              <div style={{ opacity: 0.78 }}>Tagihan</div>
              <strong className="mono-num" style={{ color: '#FECACA' }}>
                -{formatCurrency(totalLiabilities, currency, privacyMode)}
              </strong>
            </div>
          )}
        </div>
      </section>

      {/* Visual Bank Cards Grid */}
      {visibleAccounts.length === 0 ? (
        <div className="card empty-state">
          <p>Belum ada rekening atau e-wallet tercatat di filter ini.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
            <Plus size={15} weight="bold" />
            Tambah Rekening Pertama
          </button>
        </div>
      ) : (
        <section className="grid-3" aria-label="Daftar Kartu Rekening dan E-Wallet">
          {visibleAccounts.map((acc) => (
            <BankCardVisual
              key={acc.id}
              account={acc}
              balance={acc.balance}
              owner={acc.owner}
              currency={currency}
              privacyMode={privacyMode}
              onTransfer={() => onQuickTransfer(acc.id)}
              onEdit={() => openEdit(acc)}
              onDelete={() => setConfirmDelete(acc)}
              onCopySuccess={(msg) => pushToast({ title: msg, variant: 'success' })}
            />
          ))}
        </section>
      )}

      {/* Add / Edit Account Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Rekening / E-Wallet' : 'Tambah Rekening / E-Wallet'}
      >
        <form onSubmit={handleSubmit} noValidate>
          <div className="dialog-body form-grid">
            {/* Live Preview Card */}
            <BankCardVisual
              account={{
                id: 'preview',
                name: name.trim() || institution || 'Nama Rekening',
                institution: institution.trim() || 'Bank',
                type,
                ownerMemberId: ownerMemberId || state.members[0]?.id || '',
                initialBalance: 0,
                brandKey,
                accountNumber: accountNumber.replace(/\s+/g, '') || undefined,
                hideNumberByDefault,
                color,
                includeInNetWorth: true,
              }}
              balance={typeof targetBalance === 'number' ? targetBalance : 0}
              owner={memberMap.get(ownerMemberId)}
              currency={currency}
              privacyMode={false}
              compact
            />

            {/* Brand Logo Preset Grid (BCA, BRI, SeaBank, Mandiri, GoPay, etc.) */}
            <div className="field">
              <span className="field-label">Pilih Bank / E-Wallet (Logo Asli)</span>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))',
                  gap: 8,
                  maxHeight: 156,
                  overflowY: 'auto',
                  padding: 4,
                  borderRadius: 12,
                  background: 'var(--bg-subtle)',
                }}
              >
                {ACCOUNT_BRAND_PRESETS.map((b) => {
                  const selected = brandKey === b.key;
                  return (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => pickBrandPreset(b.key)}
                      aria-pressed={selected}
                      style={{
                        border: selected ? '2px solid var(--hero-teal)' : '1px solid var(--border-subtle)',
                        borderRadius: 12,
                        background: selected ? 'var(--bg-surface)' : 'transparent',
                        padding: '7px 4px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: '0.66rem',
                        fontWeight: selected ? 700 : 500,
                      }}
                    >
                      <BrandLogo brandKey={b.key} size={28} />
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                        {b.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="acc-name" className="field-label">Nama Rekening</label>
                <input
                  id="acc-name"
                  type="text"
                  required
                  className="input"
                  placeholder="Contoh: BCA Rakaduta"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={submitted && !name.trim() ? 'true' : 'false'}
                  aria-describedby={submitted && !name.trim() ? 'acc-name-err' : undefined}
                />
                <div id="acc-name-err" className="error-msg">
                  <WarningCircle size={14} weight="fill" aria-hidden="true" />
                  <span>Nama rekening wajib diisi.</span>
                </div>
              </div>

              <div className="field">
                <label htmlFor="acc-owner" className="field-label">Pemilik</label>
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
                <label htmlFor="acc-number" className="field-label">
                  Nomor Rekening / No. HP <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional)</span>
                </label>
                <input
                  id="acc-number"
                  type="text"
                  inputMode="numeric"
                  className="input mono-num"
                  placeholder="Contoh: 1234567890"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value.replace(/[^\d\s]/g, '').slice(0, 24))}
                />
              </div>

              <div className="field">
                <label htmlFor="acc-bal" className="field-label">
                  {type === 'credit'
                    ? editing
                      ? 'Saldo Kartu (negatif = tagihan)'
                      : 'Saldo Awal (0 atau negatif)'
                    : editing
                      ? 'Saldo Saat Ini'
                      : 'Saldo Awal'}
                </label>
                <CurrencyInput
                  id="acc-bal"
                  currency={currency}
                  allowNegative
                  value={targetBalance}
                  onChange={setTargetBalance}
                />
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.82rem',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={hideNumberByDefault}
                onChange={(e) => setHideNumberByDefault(e.target.checked)}
                style={{ width: 16, height: 16 }}
              />
              Sembunyikan nomor rekening secara default (bisa dibuka lewat ikon mata)
            </label>

            {type === 'credit' && (
              <div className="field">
                <label htmlFor="acc-limit" className="field-label">Limit Kartu Kredit</label>
                <CurrencyInput
                  id="acc-limit"
                  currency={currency}
                  value={creditLimit}
                  onChange={setCreditLimit}
                />
              </div>
            )}
          </div>

          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary">
              {editing ? 'Simpan Perubahan' : 'Simpan Rekening'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) {
            deleteAccount(confirmDelete.id, { forceDeleteTransactions: true });
          }
        }}
        title="Hapus Rekening?"
        message={
          deleteTxCount > 0
            ? `Rekening "${confirmDelete?.name ?? ''}" memiliki ${deleteTxCount} transaksi. Menghapus rekening akan menghapus transaksi terkait juga.`
            : `Rekening "${confirmDelete?.name ?? ''}" akan dihapus dari daftar keluarga.`
        }
        confirmLabel={deleteTxCount > 0 ? 'Hapus Rekening & Transaksi' : 'Hapus'}
        danger
      />
    </div>
  );
}
