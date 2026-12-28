import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BellRinging,
  CalendarCheck,
  CheckCircle,
  Clock,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { RecurrenceFrequency, RecurringItem } from '../types/finance';
import { daysUntil, formatCurrency, formatDateID, getTodayYMD } from '../utils/format';
import { BrandLogo } from '../components/BrandLogo';
import { CurrencyInput } from '../components/CurrencyInput';
import { detectBrandKey } from '../data/brandCatalog';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ArthaMascot, CategoryMascotAvatar } from '../components/mascot/ArthaMascot';
import './AccountsRecurring.css';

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
  const activeCount = state.recurring.filter((r) => r.active).length;
  const pausedCount = state.recurring.length - activeCount;

  const bannerTitle =
    summary.dueSoonCount > 0
      ? `Ada ${summary.dueSoonCount} tagihan yang segera jatuh tempo`
      : sortedItems.length === 0
        ? 'Yuk rapikan jadwal tagihan rutinmu'
        : 'Semua jadwal rutin aman terkendali';

  const bannerDesc =
    summary.dueSoonCount > 0
      ? 'Artha sudah memantau tanggalnya buat kamu — tinggal catat sekali klik saat sudah dibayar.'
      : sortedItems.length === 0
        ? 'Catat langganan, listrik, sewa, atau gaji bulanan biar nggak pernah kelewat lagi.'
        : 'Nggak ada tagihan mepet dalam 7 hari ke depan. Tenang dan santai dulu.';

  return (
    <div className="ar-page">
      {/* Companion Mascot Banner */}
      <section
        className={`ar-recurring-banner${summary.dueSoonCount > 0 ? ' ar-recurring-banner-due' : ''}`}
        aria-label="Status jadwal rutin"
      >
        <div className="ar-recurring-banner-left">
          <div className="ar-banner-mascot-wrap">
            <ArthaMascot
              mood={summary.dueSoonCount > 0 ? 'scanning' : 'idle'}
              size={64}
              decorative
            />
          </div>
          <div className="ar-banner-copy">
            <div className="ar-section-title-row">
              <span
                className={`badge ${summary.dueSoonCount > 0 ? 'badge-amber' : 'badge-emerald'}`}
              >
                {summary.dueSoonCount > 0 ? (
                  <BellRinging size={12} weight="bold" aria-hidden="true" />
                ) : (
                  <CheckCircle size={12} weight="bold" aria-hidden="true" />
                )}
                {summary.dueSoonCount > 0 ? 'Perlu perhatian' : 'Semua aman'}
              </span>
            </div>
            <h2 className="ar-banner-title">{bannerTitle}</h2>
            <p className="ar-banner-desc">{bannerDesc}</p>
          </div>
        </div>

        <button type="button" className="btn btn-primary ar-cta-pill" onClick={openCreate}>
          <Plus size={16} weight="bold" aria-hidden="true" />
          Tambah Jadwal
        </button>
      </section>

      {/* Warm Summary Cards (--radius-3xl) */}
      <section className="ar-summary-grid" aria-label="Ringkasan transaksi rutin">
        <div className="ar-summary-card">
          <div className="ar-summary-top">
            <span className="ar-summary-label">Tagihan rutin / bulan</span>
            <span className="ar-summary-icon ar-summary-icon-expense" aria-hidden="true">
              <ArrowUpRight size={19} weight="bold" />
            </span>
          </div>
          <div className="ar-summary-value">
            {formatCurrency(Math.round(summary.monthlyOut), currency, privacyMode)}
          </div>
          <div className="ar-summary-foot">
            Estimasi pengeluaran tetap yang masih aktif
          </div>
        </div>

        <div className="ar-summary-card">
          <div className="ar-summary-top">
            <span className="ar-summary-label">Pemasukan rutin</span>
            <span className="ar-summary-icon ar-summary-icon-income" aria-hidden="true">
              <ArrowDownLeft size={19} weight="bold" />
            </span>
          </div>
          <div className="ar-summary-value ar-summary-value-income">
            {formatCurrency(Math.round(summary.monthlyIn), currency, privacyMode)}
          </div>
          <div className="ar-summary-foot">
            Gaji &amp; sumber pemasukan berkala tiap bulan
          </div>
        </div>

        <div className="ar-summary-card">
          <div className="ar-summary-top">
            <span className="ar-summary-label">Segera jatuh tempo</span>
            <span
              className={`ar-summary-icon ${
                summary.dueSoonCount > 0 ? 'ar-summary-icon-due' : 'ar-summary-icon-calm'
              }`}
              aria-hidden="true"
            >
              <Clock size={19} weight="bold" />
            </span>
          </div>
          <div
            className={`ar-summary-value${summary.dueSoonCount > 0 ? ' ar-summary-value-due' : ''}`}
          >
            {summary.dueSoonCount} Tagihan
          </div>
          <div className="ar-summary-foot">
            {summary.dueSoonCount > 0
              ? 'Dalam 7 hari ke depan, siap dicatat 1 klik'
              : 'Belum ada tagihan mepet minggu ini'}
          </div>
        </div>
      </section>

      {/* Section Header */}
      {sortedItems.length > 0 && (
        <div className="ar-section-head">
          <div>
            <div className="ar-section-title-row">
              <h2 className="ar-section-title">Daftar Jadwal Rutin</h2>
              <span className="badge badge-neutral">{activeCount} aktif</span>
              {pausedCount > 0 && (
                <span className="badge badge-neutral">{pausedCount} dijeda</span>
              )}
            </div>
            <p className="ar-section-subtitle">
              Kelola sewa, langganan digital, utilitas, dan pemasukan berkala kamu di sini.
            </p>
          </div>
        </div>
      )}

      {/* Recurring List */}
      {sortedItems.length === 0 ? (
        <div className="ar-empty-state">
          <ArthaMascot mood="idle" size={84} decorative />
          <h2 className="ar-empty-title">Belum ada jadwal rutin nih</h2>
          <p className="ar-empty-desc">
            Tambahkan tagihan bulanan, langganan favorit, atau gaji rutin biar Artha bantu ingatkan sebelum jatuh tempo.
          </p>
          <button type="button" className="btn btn-primary ar-cta-pill" onClick={openCreate}>
            <Plus size={16} weight="bold" aria-hidden="true" />
            Buat Jadwal Pertama
          </button>
        </div>
      ) : (
        <div className="ar-rec-list">
          {sortedItems.map((item) => {
            const cat = catMap.get(item.categoryId);
            const acc = accMap.get(item.accountId);
            const days = daysUntil(item.nextDueDate);
            const isOverdue = item.active && days < 0;
            const isSoon = item.active && days >= 0 && days <= 5;

            const cardStateClass = !item.active
              ? ' ar-rec-card-paused'
              : isOverdue
                ? ' ar-rec-card-overdue'
                : isSoon
                  ? ' ar-rec-card-soon'
                  : '';

            return (
              <article key={item.id} className={`ar-rec-card${cardStateClass}`}>
                <div className="ar-rec-left">
                  <BrandLogo
                    brandKey={item.brandKey}
                    text={item.title}
                    size={46}
                    fallback={
                      <CategoryMascotAvatar
                        categoryId={item.categoryId}
                        iconName={cat?.icon}
                        type={item.type}
                        size={46}
                      />
                    }
                  />
                  <div className="ar-rec-info">
                    <div className="ar-rec-title-row">
                      <h3 className="ar-rec-title">{item.title}</h3>
                      <span className="badge badge-neutral">{FREQ_LABELS[item.frequency]}</span>
                      {!item.active && <span className="badge badge-neutral">Dijeda</span>}
                    </div>
                    <div className="ar-rec-meta">
                      {cat?.name ?? 'Umum'}
                      {acc?.name ? ` · ${acc.name}` : ''}
                      {item.lastPaidDate ? ` · Terakhir dicatat ${formatDateID(item.lastPaidDate, 'short')}` : ''}
                    </div>
                  </div>
                </div>

                <div className="ar-rec-right">
                  <div className="ar-rec-amount-block">
                    <div
                      className={`ar-rec-amount${
                        item.type === 'income' ? ' ar-rec-amount-income' : ''
                      }`}
                    >
                      {item.type === 'income' ? '+' : '-'}
                      {formatCurrency(item.amount, currency, privacyMode)}
                    </div>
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
                          : `${formatDateID(item.nextDueDate, 'short')} (${days} hr lagi)`}
                    </span>
                  </div>

                  <div className="ar-rec-actions">
                    <button
                      type="button"
                      className="btn btn-gold ar-pay-pill"
                      disabled={!item.active}
                      onClick={() => recordRecurringPayment(item.id)}
                    >
                      <CalendarCheck size={16} weight="bold" aria-hidden="true" />
                      {item.type === 'income' ? 'Catat Masuk' : 'Bayar Sekarang'}
                    </button>
                    <button
                      type="button"
                      className="ar-icon-pill"
                      onClick={() => updateRecurring(item.id, { active: !item.active })}
                      aria-label={item.active ? `Jeda ${item.title}` : `Aktifkan ${item.title}`}
                      title={item.active ? 'Jeda jadwal' : 'Aktifkan kembali'}
                    >
                      {item.active ? <Pause size={16} weight="bold" aria-hidden="true" /> : <Play size={16} weight="bold" aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      className="ar-icon-pill"
                      onClick={() => openEdit(item)}
                      aria-label={`Edit ${item.title}`}
                      title="Edit jadwal"
                    >
                      <PencilSimple size={16} weight="bold" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ar-icon-pill ar-icon-pill-danger"
                      onClick={() => setConfirmDelete(item)}
                      aria-label={`Hapus ${item.title}`}
                      title="Hapus jadwal"
                    >
                      <Trash size={16} weight="bold" aria-hidden="true" />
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
