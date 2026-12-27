import React, { useState } from 'react';
import { ArrowsLeftRight, ArrowDownLeft, ArrowUpRight, WarningCircle } from '@phosphor-icons/react';
import { ModalDialog } from './ModalDialog';
import { useFinance } from '../context/FinanceContext';
import type { Transaction, TransactionType } from '../types/finance';
import { getTodayYMD, formatCurrency } from '../utils/format';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editing?: Transaction | null;
  defaultType?: TransactionType;
  defaultAccountId?: string;
}

const QUICK_AMOUNTS_IDR = [50000, 100000, 250000, 500000, 1000000];

function TransactionFormBody({
  onClose,
  editing,
  defaultType = 'expense',
  defaultAccountId,
}: Omit<TransactionModalProps, 'open'>) {
  const { state, addTransaction, updateTransaction } = useFinance();

  const initialType: TransactionType = editing ? editing.type : defaultType;
  const activeMemberAcc = state.accounts.find((a) => a.ownerMemberId === state.settings.activeMemberId);
  const initialAccount = editing
    ? editing.accountId
    : defaultAccountId || activeMemberAcc?.id || state.accounts[0]?.id || '';
  const initialAccObj = state.accounts.find((a) => a.id === initialAccount);
  const initialMember = editing
    ? (editing.memberId ?? initialAccObj?.ownerMemberId ?? state.settings.activeMemberId)
    : (initialAccObj?.ownerMemberId ?? state.settings.activeMemberId ?? state.members[0]?.id ?? '');
  const initialToAccount = editing
    ? (editing.toAccountId ?? state.accounts.find((a) => a.id !== initialAccount)?.id ?? initialAccount)
    : (state.accounts.find((a) => a.id !== initialAccount)?.id ?? initialAccount);
  const initialCategory = editing
    ? editing.categoryId
    : (state.categories.find((c) =>
        initialType === 'income' ? c.type === 'income' : c.type === 'expense'
      )?.id ?? '');

  const [type, setType] = useState<TransactionType>(initialType);
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [date, setDate] = useState(editing ? editing.date : getTodayYMD());
  const [description, setDescription] = useState(editing ? editing.description : '');
  const [merchant, setMerchant] = useState(editing?.merchant ?? '');
  const [categoryId, setCategoryId] = useState(initialCategory);
  const [accountId, setAccountId] = useState(initialAccount);
  const [toAccountId, setToAccountId] = useState(initialToAccount);
  const [memberId, setMemberId] = useState(initialMember);
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [submitted, setSubmitted] = useState(false);

  const memberNameMap = new Map(state.members.map((m) => [m.id, m.name]));

  const availableCategories = state.categories.filter((c) =>
    type === 'income' ? c.type === 'income' : c.type === 'expense'
  );

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType !== 'transfer') {
      const matchingCat = state.categories.find((c) => c.type === nextType);
      if (matchingCat) setCategoryId(matchingCat.id);
    }
  };

  const handleAccountChange = (nextAccId: string) => {
    setAccountId(nextAccId);
    const acc = state.accounts.find((a) => a.id === nextAccId);
    if (acc?.ownerMemberId) {
      setMemberId(acc.ownerMemberId);
    }
  };

  const parsedAmount = Number(amount);
  const sameTransferAccounts = type === 'transfer' && accountId === toAccountId;
  const amountInvalid = submitted && (!Number.isFinite(parsedAmount) || parsedAmount <= 0);
  const descInvalid = submitted && description.trim().length === 0;
  const transferInvalid = submitted && sameTransferAccounts;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || !description.trim()) {
      return;
    }
    if (type === 'transfer' && (!toAccountId || accountId === toAccountId)) {
      return;
    }

    const payload = {
      type,
      amount: parsedAmount,
      date,
      description: description.trim(),
      merchant: merchant.trim() || undefined,
      categoryId: type === 'transfer' ? 'cat-saving-alloc' : categoryId,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      memberId: memberId || undefined,
      notes: notes.trim() || undefined,
    };

    if (editing) {
      updateTransaction(editing.id, payload);
    } else {
      addTransaction(payload);
    }
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="dialog-body form-grid">
        {/* Type switcher */}
        <div className="field">
          <span className="field-label">Jenis Transaksi</span>
          <div className="segmented" role="group" aria-label="Pilih jenis transaksi" style={{ width: '100%' }}>
            <button
              type="button"
              className="segmented-btn"
              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              aria-pressed={type === 'expense'}
              onClick={() => handleTypeSwitch('expense')}
            >
              <ArrowUpRight size={15} weight="bold" aria-hidden="true" />
              Pengeluaran
            </button>
            <button
              type="button"
              className="segmented-btn"
              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              aria-pressed={type === 'income'}
              onClick={() => handleTypeSwitch('income')}
            >
              <ArrowDownLeft size={15} weight="bold" aria-hidden="true" />
              Pemasukan
            </button>
            <button
              type="button"
              className="segmented-btn"
              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              aria-pressed={type === 'transfer'}
              onClick={() => handleTypeSwitch('transfer')}
            >
              <ArrowsLeftRight size={15} weight="bold" aria-hidden="true" />
              Transfer
            </button>
          </div>
        </div>

        {/* Amount */}
        <div className="field">
          <label htmlFor="tx-amount" className="field-label">
            Nominal ({state.settings.currency})
          </label>
          <span id="tx-amount-hint" className="field-hint">
            Masukkan angka positif tanpa titik atau koma pemisah ribuan.
          </span>
          <input
            id="tx-amount"
            type="number"
            inputMode="numeric"
            min="1"
            step="any"
            required
            className="input mono-num"
            style={{ fontSize: '1.125rem', fontWeight: 600 }}
            placeholder="Contoh: 150000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-describedby={amountInvalid ? 'tx-amount-hint tx-amount-err' : 'tx-amount-hint'}
            aria-invalid={amountInvalid ? 'true' : 'false'}
          />
          <div id="tx-amount-err" className="error-msg">
            <WarningCircle size={15} weight="fill" aria-hidden="true" />
            <span>Nominal wajib diisi dan harus lebih besar dari 0.</span>
          </div>
          {state.settings.currency === 'IDR' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {QUICK_AMOUNTS_IDR.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="btn btn-secondary btn-sm mono-num"
                  style={{ minHeight: 28, padding: '0 10px', fontSize: '0.75rem' }}
                  onClick={() => setAmount(String(preset))}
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
              placeholder={type === 'transfer' ? 'Setor ke kas bersama keluarga' : 'Belanja dapur / Gaji / Tagihan'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-describedby={descInvalid ? 'tx-desc-err' : undefined}
              aria-invalid={descInvalid ? 'true' : 'false'}
            />
            <div id="tx-desc-err" className="error-msg">
              <WarningCircle size={15} weight="fill" aria-hidden="true" />
              <span>Deskripsi transaksi tidak boleh kosong.</span>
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

        {/* Accounts & Category */}
        {type === 'transfer' ? (
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="tx-acc-from" className="field-label">
                Dari Dompet
              </label>
              <select
                id="tx-acc-from"
                className="select"
                value={accountId}
                onChange={(e) => handleAccountChange(e.target.value)}
              >
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({memberNameMap.get(a.ownerMemberId) ?? 'Keluarga'})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="tx-acc-to" className="field-label">
                Ke Dompet Tujuan
              </label>
              <select
                id="tx-acc-to"
                className="select"
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                aria-invalid={transferInvalid ? 'true' : 'false'}
                aria-describedby={transferInvalid ? 'tx-transfer-err' : undefined}
              >
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({memberNameMap.get(a.ownerMemberId) ?? 'Keluarga'})
                  </option>
                ))}
              </select>
              <div id="tx-transfer-err" className="error-msg">
                <WarningCircle size={15} weight="fill" aria-hidden="true" />
                <span>Dompet tujuan harus berbeda dari dompet asal.</span>
              </div>
            </div>
          </div>
        ) : (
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
                Dompet / Sumber Dana
              </label>
              <select
                id="tx-account"
                className="select"
                value={accountId}
                onChange={(e) => handleAccountChange(e.target.value)}
              >
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({memberNameMap.get(a.ownerMemberId) ?? 'Keluarga'})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Member Attribution & Merchant */}
        <div className="form-row-2">
          <div className="field">
            <label htmlFor="tx-member" className="field-label">
              {type === 'income' ? 'Pemasukan Dari Anggota' : 'Anggota / Sumber Dana'}
            </label>
            <select
              id="tx-member"
              className="select"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
            >
              {state.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.roleLabel})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="tx-merchant" className="field-label">
              Merchant / Sumber <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional)</span>
            </label>
            <input
              id="tx-merchant"
              type="text"
              className="input"
              placeholder="Tokopedia, Superindo, dll."
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
            />
          </div>
        </div>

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
        <button type="submit" className="btn btn-primary">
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
}: TransactionModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Transaksi' : 'Catat Transaksi Keluarga'}
    >
      <TransactionFormBody
        key={`${editing?.id ?? 'new'}-${defaultType}-${defaultAccountId ?? ''}`}
        onClose={onClose}
        editing={editing}
        defaultType={defaultType}
        defaultAccountId={defaultAccountId}
      />
    </ModalDialog>
  );
}
