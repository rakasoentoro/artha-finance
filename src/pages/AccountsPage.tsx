import React, { useMemo, useState } from 'react';
import { Plus, Wallet, WarningCircle } from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { Account, AccountType } from '../types/finance';
import {
  ACCOUNT_BRAND_PRESETS,
  inferBrandDefaultAccountType,
} from '../data/brandCatalog';
import { formatCurrency, getAccountBalance } from '../utils/format';
import { getSharedMemberIds, isSharedAccount } from '../utils/sharedKas';
import { ACCOUNT_TYPE_LABELS } from '../components/IconResolver';
import { BankCardVisual } from '../components/BankCardVisual';
import { BrandLogo } from '../components/BrandLogo';
import { CurrencyInput } from '../components/CurrencyInput';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ArthaMascot } from '../components/mascot/ArthaMascot';
import './AccountsRecurring.css';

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
  const sharedMemberIds = useMemo(() => getSharedMemberIds(state.members), [state.members]);
  const sharedAccountsCount = useMemo(
    () => state.accounts.filter((a) => isSharedAccount(a, sharedMemberIds)).length,
    [state.accounts, sharedMemberIds]
  );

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

    const isSharedFlag = sharedMemberIds.has(finalOwner) ? true : undefined;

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
        isShared: isSharedFlag,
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
        isShared: isSharedFlag,
      });
    }
    setModalOpen(false);
  };

  const deleteTxCount = confirmDelete
    ? state.transactions.filter((t) => t.accountId === confirmDelete.id || t.toAccountId === confirmDelete.id).length
    : 0;

  const activeMember = memberFilter !== 'all' ? memberMap.get(memberFilter) : undefined;
  const activeMemberFirst = activeMember?.name.split(' ')[0] ?? '';

  return (
    <div className="ar-page">
      {/* Warm Member Filter Pills & Primary CTA */}
      <div className="ar-toolbar">
        <div className="ar-filter-scroll">
          <div className="ar-segmented" role="group" aria-label="Filter pemilik rekening">
            <button
              type="button"
              className="ar-segmented-btn"
              aria-pressed={memberFilter === 'all'}
              onClick={() => setMemberFilter('all')}
            >
              Semua
              <span className="ar-count-chip">{enriched.length}</span>
            </button>
            {state.members.map((m) => (
              <button
                key={m.id}
                type="button"
                className="ar-segmented-btn"
                aria-pressed={memberFilter === m.id}
                onClick={() => setMemberFilter(m.id)}
              >
                <span
                  className="ar-member-dot"
                  style={{ background: m.color }}
                  aria-hidden="true"
                />
                {m.name.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <button type="button" className="btn btn-primary ar-cta-pill" onClick={openCreate}>
          <Plus size={16} weight="bold" aria-hidden="true" />
          Tambah Dompet
        </button>
      </div>

      {/* Warm Human-Sense Summary Banner */}
      <section className="ar-wallet-hero" aria-label="Ringkasan saldo dompet">
        <div className="ar-wallet-hero-main">
          <div className="ar-wallet-eyebrow-row">
            <span className="ar-hero-eyebrow-pill">
              <Wallet size={14} weight="duotone" aria-hidden="true" />
              {memberFilter === 'all'
                ? 'Total Saldo Semua Dompet'
                : `Dompet ${activeMemberFirst || activeMember?.name || ''}`}
            </span>
            <span className="ar-hero-eyebrow-soft">
              {visibleAccounts.length} dompet aktif
            </span>
          </div>

          <div className="ar-wallet-total">
            {formatCurrency(totalAssets - totalLiabilities, currency, privacyMode)}
          </div>

          <p className="ar-wallet-hint">
            {memberFilter === 'all'
              ? 'Semua rekening bank, e-wallet, dan uang tunai keluarga kumpul rapi di satu tempat.'
              : `Ringkasan saldo dompet yang dipegang ${activeMember?.name ?? 'anggota ini'}.`}
          </p>

          <div className="ar-wallet-pills">
            <div className="ar-stat-pill ar-stat-pill-asset">
              <span className="ar-stat-pill-dot" aria-hidden="true" />
              <span className="ar-stat-pill-label">Aset</span>
              <span className="ar-stat-pill-value">
                {formatCurrency(totalAssets, currency, privacyMode)}
              </span>
            </div>

            {totalLiabilities > 0 ? (
              <div className="ar-stat-pill ar-stat-pill-debt">
                <span className="ar-stat-pill-dot" aria-hidden="true" />
                <span className="ar-stat-pill-label">Tagihan</span>
                <span className="ar-stat-pill-value">
                  -{formatCurrency(totalLiabilities, currency, privacyMode)}
                </span>
              </div>
            ) : (
              <div className="ar-stat-pill">
                <span className="ar-stat-pill-label">Tagihan</span>
                <span className="ar-stat-pill-value">Bebas tagihan</span>
              </div>
            )}
          </div>
        </div>

        <div className="ar-hero-mascot-wrap">
          <ArthaMascot mood="idle" size={76} interactive />
        </div>
      </section>

      {/* Section Header */}
      {visibleAccounts.length > 0 && (
        <div className="ar-section-head">
          <div>
            <div className="ar-section-title-row">
              <h2 className="ar-section-title">Kartu &amp; Dompet Kamu</h2>
              <span className="badge badge-neutral">{visibleAccounts.length} kartu</span>
            </div>
            <p className="ar-section-subtitle">
              Ketuk ikon mata untuk intip nomor rekening, atau langsung transfer antar dompet.
            </p>
          </div>
        </div>
      )}

      {/* Visual Bank Cards Grid */}
      {visibleAccounts.length === 0 ? (
        <div className="ar-empty-state">
          <ArthaMascot mood="idle" size={84} decorative />
          <h2 className="ar-empty-title">Belum ada dompet di filter ini</h2>
          <p className="ar-empty-desc">
            Yuk tambahkan rekening bank, e-wallet, atau kas tunai biar semua saldo terpantau lebih tenang dan rapi.
          </p>
          <button type="button" className="btn btn-primary ar-cta-pill" onClick={openCreate}>
            <Plus size={16} weight="bold" aria-hidden="true" />
            Tambah Dompet Pertama
          </button>
        </div>
      ) : (
        <section className="ar-cards-grid" aria-label="Daftar Kartu Rekening dan E-Wallet">
          {visibleAccounts.map((acc) => {
            const isSoleShared =
              isSharedAccount(acc, sharedMemberIds) && sharedAccountsCount <= 1;
            return (
              <BankCardVisual
                key={acc.id}
                account={acc}
                balance={acc.balance}
                owner={acc.owner}
                currency={currency}
                privacyMode={privacyMode}
                onTransfer={() => onQuickTransfer(acc.id)}
                onEdit={() => openEdit(acc)}
                onDelete={isSoleShared ? undefined : () => setConfirmDelete(acc)}
                onCopySuccess={(msg) => pushToast({ title: msg, variant: 'success' })}
              />
            );
          })}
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
              <div className="ar-brand-tray">
                {ACCOUNT_BRAND_PRESETS.map((b) => {
                  const selected = brandKey === b.key;
                  return (
                    <button
                      key={b.key}
                      type="button"
                      className="ar-brand-tile"
                      onClick={() => pickBrandPreset(b.key)}
                      aria-pressed={selected}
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
                {(() => {
                  const isEditingSoleShared = Boolean(
                    editing &&
                      isSharedAccount(editing, sharedMemberIds) &&
                      sharedAccountsCount <= 1
                  );
                  return (
                    <>
                      <select
                        id="acc-owner"
                        className="select"
                        value={ownerMemberId}
                        disabled={isEditingSoleShared}
                        onChange={(e) => setOwnerMemberId(e.target.value)}
                      >
                        {state.members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.roleLabel})
                          </option>
                        ))}
                      </select>
                      {isEditingSoleShared && (
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 4 }}>
                          Pemilik terkunci agar Kas Bersama Keluarga tetap aktif.
                        </div>
                      )}
                    </>
                  );
                })()}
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
