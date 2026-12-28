import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowsLeftRight,
  LockSimple,
  Scan,
  WarningCircle,
} from '@phosphor-icons/react';
import { ModalDialog } from './ModalDialog';
import { CurrencyInput } from './CurrencyInput';
import { BrandLogo } from './BrandLogo';
import { useFinance } from '../context/FinanceContext';
import { detectBrandKey } from '../data/brandCatalog';
import type { Transaction, TransactionType } from '../types/finance';
import type { ReceiptPrefill } from './ReceiptScannerModal';
import type { TransactionCelebrationPayload } from './motion/TransactionSuccessOverlay';
import { formatCurrency, getAccountBalance, getTodayYMD } from '../utils/format';
import { getPersonalAccounts, getSharedMemberIds, isSharedAccount } from '../utils/sharedKas';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editing?: Transaction | null;
  defaultType?: TransactionType;
  defaultAccountId?: string;
  defaultToAccountId?: string;
  lockToAccount?: boolean;
  sourceAccountsFilter?: 'all' | 'personal';
  defaultDescription?: string;
  prefill?: ReceiptPrefill | null;
  onOpenScanner?: () => void;
  onTransactionSaved?: (payload: Omit<TransactionCelebrationPayload, 'id'>) => void;
}

const QUICK_AMOUNTS_IDR = [50000, 100000, 250000, 500000, 1000000];

function TransactionFormBody({
  onClose,
  editing,
  defaultType = 'expense',
  defaultAccountId,
  defaultToAccountId,
  lockToAccount = false,
  sourceAccountsFilter = 'all',
  defaultDescription,
  prefill,
  onOpenScanner,
  onTransactionSaved,
}: Omit<TransactionModalProps, 'open'>) {
  const { state, addTransaction, updateTransaction } = useFinance();

  const sharedMemberIds = getSharedMemberIds(state.members);
  const personalAccounts = getPersonalAccounts(state.accounts, state.members);
  const hasDefaultToAccount = Boolean(
    defaultToAccountId && state.accounts.some((a) => a.id === defaultToAccountId)
  );
  const isKasDepositMode = !editing && lockToAccount && hasDefaultToAccount;
  const isPersonalSourceOnly = !editing && sourceAccountsFilter === 'personal';

  const initialType: TransactionType = editing
    ? editing.type
    : isKasDepositMode
      ? 'transfer'
      : (prefill?.type ?? defaultType);

  const activeMemberAcc = state.accounts.find((a) => a.ownerMemberId === state.settings.activeMemberId);
  const activePersonalAcc = personalAccounts.find(
    (a) => a.ownerMemberId === state.settings.activeMemberId
  );

  const initialAccount = editing
    ? editing.accountId
    : initialType === 'transfer' && isPersonalSourceOnly
      ? (defaultAccountId && personalAccounts.some((a) => a.id === defaultAccountId)
          ? defaultAccountId
          : activePersonalAcc?.id || personalAccounts[0]?.id || '')
      : (defaultAccountId && state.accounts.some((a) => a.id === defaultAccountId)
          ? defaultAccountId
          : activeMemberAcc?.id || state.accounts[0]?.id || '');

  const initialToAccount = editing
    ? (editing.toAccountId ?? state.accounts.find((a) => a.id !== initialAccount)?.id ?? '')
    : hasDefaultToAccount && defaultToAccountId
      ? defaultToAccountId
      : (state.accounts.find((a) => a.id !== initialAccount)?.id ?? '');

  const initialCategory = editing
    ? editing.categoryId
    : (prefill?.categoryId ??
      state.categories.find((c) => (initialType === 'income' ? c.type === 'income' : c.type === 'expense'))?.id ??
      '');

  const [type, setType] = useState<TransactionType>(initialType);
  const [amount, setAmount] = useState<number | ''>(
    editing ? editing.amount : (prefill?.amount ?? '')
  );
  const [date, setDate] = useState(editing ? editing.date : (prefill?.date ?? getTodayYMD()));
  const [description, setDescription] = useState(
    editing ? editing.description : (prefill?.description ?? defaultDescription ?? '')
  );
  const [merchant, setMerchant] = useState(editing?.merchant ?? prefill?.merchant ?? '');
  const [categoryId, setCategoryId] = useState(initialCategory);
  const [accountId, setAccountId] = useState(initialAccount);
  const [toAccountId, setToAccountId] = useState(initialToAccount);
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [submitted, setSubmitted] = useState(false);

  const memberNameMap = new Map(state.members.map((m) => [m.id, m.name]));

  const availableCategories = state.categories.filter((c) =>
    type === 'income' ? c.type === 'income' : c.type === 'expense'
  );

  const isToAccountLocked = isKasDepositMode && type === 'transfer';
  const effectiveToAccountId =
    isToAccountLocked && defaultToAccountId ? defaultToAccountId : toAccountId;
  const transferSourceAccounts =
    isPersonalSourceOnly && type === 'transfer' ? personalAccounts : state.accounts;
  const noPersonalSourceAvailable =
    isPersonalSourceOnly && type === 'transfer' && transferSourceAccounts.length === 0;

  const handleTypeSwitch = (nextType: TransactionType) => {
    if (isKasDepositMode && nextType !== 'transfer') return;
    setType(nextType);
    if (nextType === 'transfer') {
      if (!toAccountId || toAccountId === accountId) {
        setToAccountId(state.accounts.find((a) => a.id !== accountId)?.id ?? '');
      }
      return;
    }
    const matchingCat = state.categories.find((c) => c.type === nextType);
    if (matchingCat) setCategoryId(matchingCat.id);
  };

  const parsedAmount = typeof amount === 'number' ? amount : 0;
  const sourceExists = state.accounts.some((a) => a.id === accountId);
  const destExists = state.accounts.some((a) => a.id === effectiveToAccountId);
  const sameTransferAccounts =
    type === 'transfer' && Boolean(accountId) && accountId === effectiveToAccountId;
  const amountInvalid = submitted && (!Number.isFinite(parsedAmount) || parsedAmount <= 0);
  const descInvalid = submitted && description.trim().length === 0;
  const transferInvalid = submitted && (sameTransferAccounts || !destExists);

  const detectedBrand = detectBrandKey(`${merchant} ${description}`);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || !description.trim()) {
      return;
    }
    if (!accountId || !sourceExists) {
      return;
    }
    if (type === 'transfer' && (!effectiveToAccountId || !destExists || accountId === effectiveToAccountId)) {
      return;
    }

    const pickedAcc = state.accounts.find((a) => a.id === accountId);

    const payload = {
      type,
      amount: parsedAmount,
      date,
      description: description.trim(),
      merchant: type === 'transfer' ? undefined : merchant.trim() || undefined,
      categoryId: type === 'transfer' ? 'cat-saving-alloc' : categoryId,
      accountId,
      toAccountId: type === 'transfer' ? effectiveToAccountId : undefined,
      // Single source of truth: member attribution is derived automatically from the chosen account
      memberId: pickedAcc?.ownerMemberId ?? state.settings.activeMemberId,
      notes: notes.trim() || undefined,
      receiptNote: prefill?.receiptNote,
    };

    if (editing) {
      updateTransaction(editing.id, payload);
      onClose();
    } else {
      addTransaction(payload);
      onClose();
      if (type === 'income' || type === 'expense') {
        const selectedCat = state.categories.find((c) => c.id === categoryId);
        onTransactionSaved?.({
          type,
          amount: parsedAmount,
          currency: state.settings.currency,
          merchantOrSource: merchant.trim() || description.trim() || selectedCat?.name,
          accountName: pickedAcc?.name,
          categoryName: selectedCat?.name,
          source: prefill?.receiptNote ? 'scan' : 'manual',
        });
      }
    }
  };

  const formatAccountOption = (aId: string) => {
    const a = state.accounts.find((x) => x.id === aId);
    if (!a) return '';
    const bal = formatCurrency(
      getAccountBalance(a, state.transactions),
      state.settings.currency,
      state.settings.privacyMode
    );
    if (isSharedAccount(a, sharedMemberIds)) {
      return a.name.toLowerCase().includes('kas bersama')
        ? `${a.name} (${bal})`
        : `${a.name} · Kas Bersama (${bal})`;
    }
    const owner = memberNameMap.get(a.ownerMemberId) ?? 'Keluarga';
    return `${a.name} · ${owner.split(' ')[0]} (${bal})`;
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="dialog-body form-grid">
        {/* Scan Nota shortcut (for new non-transfer transactions) */}
        {!editing && type !== 'transfer' && onOpenScanner && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{
              width: '100%',
              minHeight: 42,
              justifyContent: 'center',
              borderStyle: 'dashed',
              borderColor: 'var(--hero-teal)',
              color: 'var(--text-primary)',
            }}
            onClick={onOpenScanner}
          >
            <Scan size={17} weight="duotone" color="var(--hero-teal)" aria-hidden="true" />
            Scan Nota (Kamera / Galeri)
          </button>
        )}

        {/* Type switcher */}
        <div className="field">
          <span className="field-label">Jenis Transaksi</span>
          <div className="segmented" role="group" aria-label="Pilih jenis transaksi" style={{ width: '100%' }}>
            <button
              type="button"
              className="segmented-btn"
              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
              aria-pressed={type === 'expense'}
              disabled={isKasDepositMode}
              onClick={() => handleTypeSwitch('expense')}
            >
              <ArrowUpRight size={14} weight="bold" aria-hidden="true" />
              Keluar
            </button>
            <button
              type="button"
              className="segmented-btn"
              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
              aria-pressed={type === 'income'}
              disabled={isKasDepositMode}
              onClick={() => handleTypeSwitch('income')}
            >
              <ArrowDownLeft size={14} weight="bold" aria-hidden="true" />
              Masuk
            </button>
            <button
              type="button"
              className="segmented-btn"
              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
              aria-pressed={type === 'transfer'}
              onClick={() => handleTypeSwitch('transfer')}
            >
              <ArrowsLeftRight size={14} weight="bold" aria-hidden="true" />
              Transfer
            </button>
          </div>
        </div>

        {/* Auto-formatted Amount (Item 5: Rp. 120.000) */}
        <div className="field">
          <label htmlFor="tx-amount" className="field-label">
            Nominal ({state.settings.currency})
          </label>
          <CurrencyInput
            id="tx-amount"
            currency={state.settings.currency}
            required
            style={{ fontSize: '1.22rem', fontWeight: 700, minHeight: 48 }}
            value={amount}
            onChange={setAmount}
            aria-invalid={amountInvalid ? 'true' : 'false'}
            aria-describedby={amountInvalid ? 'tx-amount-err' : undefined}
          />
          <div id="tx-amount-err" className="error-msg">
            <WarningCircle size={15} weight="fill" aria-hidden="true" />
            <span>Nominal wajib diisi dan lebih besar dari 0.</span>
          </div>
          {state.settings.currency === 'IDR' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {QUICK_AMOUNTS_IDR.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="btn btn-secondary btn-sm mono-num"
                  style={{ minHeight: 28, padding: '0 10px', fontSize: '0.73rem' }}
                  onClick={() => setAmount(preset)}
                >
                  {formatCurrency(preset, 'IDR')}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Description & Date */}
        <div className="form-row-2">
          <div className="field">
            <label htmlFor="tx-desc" className="field-label">
              Deskripsi
            </label>
            <input
              id="tx-desc"
              type="text"
              required
              className="input"
              placeholder={type === 'transfer' ? 'Setor ke kas bersama' : 'Belanja sayur / Netflix / Gaji'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={descInvalid ? 'true' : 'false'}
              aria-describedby={descInvalid ? 'tx-desc-err' : undefined}
            />
            <div id="tx-desc-err" className="error-msg">
              <WarningCircle size={15} weight="fill" aria-hidden="true" />
              <span>Deskripsi transaksi wajib diisi.</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="tx-date" className="field-label">
              Tanggal
            </label>
            <input
              id="tx-date"
              type="date"
              required
              className="input mono-num"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        {/* Simplified Source Selection (Items 6, 9, 10) */}
        {type === 'transfer' ? (
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="tx-acc-from" className="field-label">
                Dari Rekening
              </label>
              <select
                id="tx-acc-from"
                className="select"
                value={accountId}
                disabled={noPersonalSourceAvailable}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {noPersonalSourceAvailable ? (
                  <option value="">Belum ada rekening pribadi</option>
                ) : (
                  transferSourceAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {formatAccountOption(a.id)}
                    </option>
                  ))
                )}
              </select>
              {noPersonalSourceAvailable ? (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: '0.74rem',
                    color: 'var(--accent-rose)',
                    marginTop: 4,
                  }}
                >
                  <WarningCircle size={13} weight="fill" aria-hidden="true" />
                  <span>Tambahkan rekening pribadi terlebih dahulu di menu Dompet &amp; Rekening.</span>
                </div>
              ) : isPersonalSourceOnly ? (
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  Hanya menampilkan rekening pribadi anggota.
                </div>
              ) : null}
            </div>
            <div className="field">
              <label htmlFor="tx-acc-to" className="field-label">
                Ke Rekening Tujuan
              </label>
              <select
                id="tx-acc-to"
                className="select"
                value={effectiveToAccountId}
                disabled={isToAccountLocked}
                aria-readonly={isToAccountLocked ? 'true' : undefined}
                onChange={(e) => setToAccountId(e.target.value)}
                aria-invalid={transferInvalid ? 'true' : 'false'}
                aria-describedby={transferInvalid ? 'tx-transfer-err' : undefined}
              >
                {isToAccountLocked ? (
                  <option value={effectiveToAccountId}>
                    {formatAccountOption(effectiveToAccountId)}
                  </option>
                ) : (
                  state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {formatAccountOption(a.id)}
                    </option>
                  ))
                )}
              </select>
              {isToAccountLocked && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    color: 'var(--accent-emerald-text)',
                    marginTop: 4,
                  }}
                >
                  <LockSimple size={13} weight="fill" aria-hidden="true" />
                  <span>Terkunci ke Kas Bersama Keluarga</span>
                </div>
              )}
              <div id="tx-transfer-err" className="error-msg">
                <WarningCircle size={15} weight="fill" aria-hidden="true" />
                <span>Rekening tujuan harus berbeda dari asal.</span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="form-row-2">
              <div className="field">
                <label htmlFor="tx-cat" className="field-label">
                  Kategori
                </label>
                <select
                  id="tx-cat"
                  className="select"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  {availableCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="tx-account" className="field-label">
                  Rekening / Dompet
                </label>
                <select
                  id="tx-account"
                  className="select"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {formatAccountOption(a.id)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="tx-merchant" className="field-label">
                Produk / Merchant <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional, logo otomatis)</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {detectedBrand && <BrandLogo brandKey={detectedBrand} size={36} />}
                <input
                  id="tx-merchant"
                  type="text"
                  className="input"
                  placeholder="Netflix, YouTube, GoPay, Indomaret, PLN..."
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                />
              </div>
            </div>
          </>
        )}

        {/* Notes */}
        <div className="field">
          <label htmlFor="tx-notes" className="field-label">
            Catatan <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional)</span>
          </label>
          <input
            id="tx-notes"
            type="text"
            className="input"
            placeholder="Catatan singkat tambahan..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Batal
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={state.accounts.length === 0 || noPersonalSourceAvailable}
        >
          {editing ? 'Simpan Perubahan' : 'Simpan Transaksi'}
        </button>
      </div>
    </form>
  );
}

export function TransactionModal({
  open,
  onClose,
  editing,
  defaultType = 'expense',
  defaultAccountId,
  defaultToAccountId,
  lockToAccount = false,
  sourceAccountsFilter = 'all',
  defaultDescription,
  prefill,
  onOpenScanner,
  onTransactionSaved,
}: TransactionModalProps) {
  const modalTitle = editing
    ? 'Edit Transaksi'
    : lockToAccount && defaultToAccountId
      ? 'Setor ke Kas Bersama'
      : 'Catat Transaksi';

  return (
    <ModalDialog open={open} onClose={onClose} title={modalTitle}>
      <TransactionFormBody
        key={`${editing?.id ?? 'new'}-${defaultType}-${defaultAccountId ?? ''}-${defaultToAccountId ?? ''}-${lockToAccount ? '1' : '0'}-${sourceAccountsFilter}-${defaultDescription ?? ''}-${prefill?.amount ?? ''}-${prefill?.merchant ?? ''}`}
        onClose={onClose}
        editing={editing}
        defaultType={defaultType}
        defaultAccountId={defaultAccountId}
        defaultToAccountId={defaultToAccountId}
        lockToAccount={lockToAccount}
        sourceAccountsFilter={sourceAccountsFilter}
        defaultDescription={defaultDescription}
        prefill={prefill}
        onOpenScanner={onOpenScanner}
        onTransactionSaved={onTransactionSaved}
      />
    </ModalDialog>
  );
}
