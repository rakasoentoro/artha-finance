import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Clock,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Repeat,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { RecurrenceFrequency, RecurringItem } from '../types/finance';
import { daysUntil, formatCurrency, formatDateID, getTodayYMD } from '../utils/format';
import { CategoryIcon } from '../components/IconResolver';
import { BrandLogo } from '../components/BrandLogo';
import { CurrencyInput } from '../components/CurrencyInput';
import { detectBrandKey } from '../data/brandCatalog';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';

const FREQ_LABELS: Record<RecurrenceFrequency, string> = {
  weekly: 'Mingguan',
  monthly: 'Bulanan',
  yearly: 'Tahunan',
};

export function RecurringPage() {
  const { state, addRecurring, updateRecurring, deleteRecurring, recordRecurringPayment } = useFinance();
  const { currency, privacyMode } = state.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<RecurringItem | null>(null);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [amount, setAmount] = useState<number | ''>('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [nextDueDate, setNextDueDate] = useState(getTodayYMD());
  const [autoNote, setAutoNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const catMap = useMemo(() => new Map(state.categories.map((c) => [c.id, c])), [state.categories]);
  const accMap = useMemo(() => new Map(state.accounts.map((a) => [a.id, a])), [state.accounts]);

  const toMonthly = (amt: number, freq: RecurrenceFrequency) =>
    freq === 'weekly' ? amt * 4.33 : freq === 'yearly' ? amt / 12 : amt;

  const summary = useMemo(() => {
    let monthlyOut = 0;
    let monthlyIn = 0;
    let dueSoonCount = 0;
    for (const r of state.recurring) {
      if (!r.active) continue;
      if (r.type === 'expense') {
        monthlyOut += toMonthly(r.amount, r.frequency);
        if (daysUntil(r.nextDueDate) <= 7) dueSoonCount++;
      } else {
        monthlyIn += toMonthly(r.amount, r.frequency);
      }
    }
    return { monthlyOut, monthlyIn, dueSoonCount };
  }, [state.recurring]);

  const sortedItems = useMemo(
    () =>
      [...state.recurring].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.nextDueDate.localeCompare(b.nextDueDate);
      }),
    [state.recurring]
  );

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setType('expense');
    setAmount('');
    setCategoryId(state.categories.find((c) => c.type === 'expense')?.id ?? '');
    setAccountId(state.accounts[0]?.id ?? '');
    setFrequency('monthly');
    setNextDueDate(getTodayYMD());
    setAutoNote('');
    setSubmitted(false);
    setModalOpen(true);
  };

  const openEdit = (item: RecurringItem) => {
    setEditing(item);
    setTitle(item.title);
    setType(item.type);
    setAmount(item.amount);
    setCategoryId(item.categoryId);
    setAccountId(item.accountId);
    setFrequency(item.frequency);
    setNextDueDate(item.nextDueDate);
    setAutoNote(item.autoNote ?? '');
    setSubmitted(false);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const parsedAmt = Number(amount);
    if (!title.trim() || !Number.isFinite(parsedAmt) || parsedAmt <= 0) return;

    const payload = {
      title: title.trim(),
      type,
      amount: parsedAmt,
      categoryId,
      accountId,
      frequency,
      nextDueDate,
      active: editing ? editing.active : true,
      autoNote: autoNote.trim() || undefined,
    };

    if (editing) updateRecurring(editing.id, payload);
    else addRecurring(payload);
    setModalOpen(false);
  };

  const matchingCategories = state.categories.filter((c) => c.type === type);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      {/* Summary */}
      <section className="grid-3">
        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            Komitmen Tagihan / Bulan
          </div>
          <div className="mono-num" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 4 }}>
            {formatCurrency(Math.round(summary.monthlyOut), currency, privacyMode)}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Estimasi pengeluaran tetap aktif
          </div>
        </div>

        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            Pemasukan Rutin / Bulan
          </div>
          <div
            className="mono-num"
            style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--accent-emerald)', marginTop: 4 }}
          >
            {formatCurrency(Math.round(summary.monthlyIn), currency, privacyMode)}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Gaji & sumber rutin terjadwal
          </div>
        </div>

        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            Jatuh Tempo ≤ 7 Hari
          </div>
          <div
            className="mono-num"
            style={{
              fontSize: '1.35rem',
              fontWeight: 700,
              color: summary.dueSoonCount > 0 ? 'var(--accent-amber)' : 'var(--text-primary)',
              marginTop: 4,
            }}
          >
            {summary.dueSoonCount} Tagihan
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Siap dicatat dengan 1 klik
          </div>
        </div>
      </section>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: '1.0625rem', fontWeight: 700 }}>Jadwal Tagihan & Transaksi Rutin</h2>
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            Kelola sewa, langganan digital, utilitas, dan pemasukan berkala Anda.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
          <Plus size={15} weight="bold" aria-hidden="true" />
          Tambah Jadwal
        </button>
      </div>

      {/* Recurring List */}
      {sortedItems.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state-icon">
            <Repeat size={24} weight="duotone" aria-hidden="true" />
          </div>
          <p>Belum ada jadwal tagihan atau pemasukan rutin.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
            Buat Jadwal Rutin
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {sortedItems.map((item) => {
            const cat = catMap.get(item.categoryId);
            const acc = accMap.get(item.accountId);
            const days = daysUntil(item.nextDueDate);
            const isOverdue = item.active && days < 0;
            const isSoon = item.active && days >= 0 && days <= 5;

            return (
              <article
                key={item.id}
                className="card card-interactive"
                style={{
                  padding: 'var(--space-4) var(--space-5)',
                  opacity: item.active ? 1 : 0.62,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--space-4)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 220, flex: '1 1 260px' }}>
                  <BrandLogo
                    brandKey={item.brandKey}
                    text={item.title}
                    size={40}
                    fallback={
                      <div
                        className="cat-avatar"
                        style={{
                          width: 40,
                          height: 40,
                          background: `${cat?.color ?? '#3F6F7D'}1A`,
                          color: cat?.color ?? 'var(--hero-teal)',
                        }}
                      >
                        <CategoryIcon name={cat?.icon ?? 'Repeat'} size={19} />
                      </div>
                    }
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h3 style={{ fontSize: '0.9375rem', fontWeight: 700 }}>{item.title}</h3>
                      <span className="badge badge-neutral">{FREQ_LABELS[item.frequency]}</span>
                      {!item.active && <span className="badge badge-neutral">Dijeda</span>}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 3 }}>
                      {cat?.name ?? 'Umum'} · {acc?.name ?? ''}
                      {item.lastPaidDate ? ` · Terakhir dicatat ${formatDateID(item.lastPaidDate, 'short')}` : ''}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                  <div style={{ textAlign: 'end' }}>
                    <div
                      className="mono-num"
                      style={{
                        fontSize: '1rem',
                        fontWeight: 700,
                        color: item.type === 'income' ? 'var(--accent-emerald)' : 'var(--text-primary)',
                      }}
                    >
                      {item.type === 'income' ? '+' : '-'}
                      {formatCurrency(item.amount, currency, privacyMode)}
                    </div>
                    <div style={{ marginTop: 3 }}>
                      <span
                        className={`badge ${
                          isOverdue ? 'badge-rose' : isSoon ? 'badge-amber' : 'badge-neutral'
                        }`}
                      >
                        <Clock size={11} weight="bold" aria-hidden="true" />
                        {isOverdue
                          ? `Lewat ${Math.abs(days)} hari`
                          : days === 0
                            ? 'Jatuh tempo hari ini'
                            : `${formatDateID(item.nextDueDate, 'short')} (${days} hr)`}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-gold btn-sm"
                      style={{ borderRadius: 999 }}
                      disabled={!item.active}
                      onClick={() => recordRecurringPayment(item.id)}
                    >
                      <CalendarCheck size={15} weight="bold" aria-hidden="true" />
                      {item.type === 'income' ? 'Terima' : 'Bayar'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-sm"
                      onClick={() => updateRecurring(item.id, { active: !item.active })}
                      aria-label={item.active ? `Jeda ${item.title}` : `Aktifkan ${item.title}`}
                      title={item.active ? 'Jeda jadwal' : 'Aktifkan kembali'}
                    >
                      {item.active ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-sm"
                      onClick={() => openEdit(item)}
                      aria-label={`Edit ${item.title}`}
                    >
                      <PencilSimple size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-icon-sm"
                      onClick={() => setConfirmDelete(item)}
                      aria-label={`Hapus ${item.title}`}
                    >
                      <Trash size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Jadwal Rutin' : 'Tambah Jadwal Rutin Baru'}
      >
        <form onSubmit={handleSubmit} noValidate>
          <div className="dialog-body form-grid">
            <div className="field">
              <span className="field-label">Tipe</span>
              <div className="segmented" style={{ width: '100%' }}>
                <button
                  type="button"
                  className="segmented-btn"
                  style={{ flex: 1 }}
                  aria-pressed={type === 'expense'}
                  onClick={() => {
                    setType('expense');
                    const cat = state.categories.find((c) => c.type === 'expense');
                    if (cat) setCategoryId(cat.id);
                  }}
                >
                  Tagihan / Pengeluaran
                </button>
                <button
                  type="button"
                  className="segmented-btn"
                  style={{ flex: 1 }}
                  aria-pressed={type === 'income'}
                  onClick={() => {
                    setType('income');
                    const cat = state.categories.find((c) => c.type === 'income');
                    if (cat) setCategoryId(cat.id);
                  }}
                >
                  Pemasukan Rutin
                </button>
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="rec-title" className="field-label">
                  Nama Tagihan / Jadwal
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {detectBrandKey(title) && <BrandLogo text={title} size={34} />}
                  <input
                    id="rec-title"
                    type="text"
                    required
                    className="input"
                    placeholder="Netflix, YouTube, Internet, PLN..."
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    aria-invalid={submitted && !title.trim() ? 'true' : 'false'}
                    aria-describedby={submitted && !title.trim() ? 'rec-title-err' : undefined}
                  />
                </div>
                <div id="rec-title-err" className="error-msg">
                  <WarningCircle size={14} weight="fill" aria-hidden="true" />
                  <span>Nama jadwal wajib diisi.</span>
                </div>
              </div>

              <div className="field">
                <label htmlFor="rec-amount" className="field-label">
                  Nominal ({currency})
                </label>
                <CurrencyInput
                  id="rec-amount"
                  currency={currency}
                  required
                  value={amount}
                  onChange={setAmount}
                  aria-invalid={submitted && (typeof amount !== 'number' || amount <= 0) ? 'true' : 'false'}
                  aria-describedby={
                    submitted && (typeof amount !== 'number' || amount <= 0) ? 'rec-amount-err' : undefined
                  }
                />
                <div id="rec-amount-err" className="error-msg">
                  <WarningCircle size={14} weight="fill" aria-hidden="true" />
                  <span>Nominal harus lebih dari 0.</span>
                </div>
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="rec-cat" className="field-label">
                  Kategori
                </label>
                <select
                  id="rec-cat"
                  className="select"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  {matchingCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="rec-acc" className="field-label">
                  Dompet / Rekening
                </label>
                <select
                  id="rec-acc"
                  className="select"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="rec-freq" className="field-label">
                  Frekuensi
                </label>
                <select
                  id="rec-freq"
                  className="select"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                >
                  <option value="weekly">Mingguan</option>
                  <option value="monthly">Bulanan</option>
                  <option value="yearly">Tahunan</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="rec-due" className="field-label">
                  Jatuh Tempo Berikutnya
                </label>
                <input
                  id="rec-due"
                  type="date"
                  required
                  className="input mono-num"
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="rec-note" className="field-label">
                Catatan Otomatis <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional)</span>
              </label>
              <input
                id="rec-note"
                type="text"
                className="input"
                placeholder="Nomor pelanggan, nomor polis, dll."
                value={autoNote}
                onChange={(e) => setAutoNote(e.target.value)}
              />
            </div>
          </div>

          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary">
              {editing ? 'Simpan Perubahan' : 'Tambah Jadwal'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) deleteRecurring(confirmDelete.id);
        }}
        title="Hapus Jadwal Rutin?"
        message={`Jadwal "${confirmDelete?.title ?? ''}" akan dihapus. Transaksi sebelumnya yang sudah dicatat tidak terpengaruh.`}
        confirmLabel="Hapus"
      />
    </div>
  );
}
