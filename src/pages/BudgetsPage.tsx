import React, { useMemo, useState } from 'react';
import {
  CheckCircle,
  PencilSimple,
  Plus,
  Trash,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { Budget } from '../types/finance';
import {
  formatCurrency,
  getCurrentMonthKey,
  getMonthKey,
  getRemainingDaysInMonth,
} from '../utils/format';
import { ArthaMascot, CategoryMascotAvatar } from '../components/mascot/ArthaMascot';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CurrencyInput } from '../components/CurrencyInput';
import './AnalyticsBudgets.css';

export function BudgetsPage() {
  const { state, upsertBudget, deleteBudget } = useFinance();
  const { currency, privacyMode } = state.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Budget | null>(null);

  const [categoryId, setCategoryId] = useState('');
  const [monthlyLimit, setMonthlyLimit] = useState<number | ''>('');
  const [alertThreshold, setAlertThreshold] = useState('80');
  const [submitted, setSubmitted] = useState(false);

  const expenseCategories = useMemo(
    () => state.categories.filter((c) => c.type === 'expense'),
    [state.categories]
  );
  const catMap = useMemo(() => new Map(state.categories.map((c) => [c.id, c])), [state.categories]);

  const curMonth = getCurrentMonthKey();
  const remainingDays = getRemainingDaysInMonth();

  const budgetRows = useMemo(() => {
    const spentMap = new Map<string, number>();
    for (const tx of state.transactions) {
      if (tx.type === 'expense' && getMonthKey(tx.date) === curMonth) {
        spentMap.set(tx.categoryId, (spentMap.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }

    return state.budgets.map((b) => {
      const spent = spentMap.get(b.categoryId) ?? 0;
      const remaining = b.monthlyLimit - spent;
      const ratio = b.monthlyLimit > 0 ? spent / b.monthlyLimit : 0;
      const dailySafe = Math.max(0, remaining) / remainingDays;
      return {
        ...b,
        category: catMap.get(b.categoryId),
        spent,
        remaining,
        ratio,
        dailySafe,
      };
    });
  }, [state.budgets, state.transactions, curMonth, catMap, remainingDays]);

  const totals = useMemo(() => {
    const limit = budgetRows.reduce((s, r) => s + r.monthlyLimit, 0);
    const spent = budgetRows.reduce((s, r) => s + r.spent, 0);
    const remaining = limit - spent;
    return { limit, spent, remaining, dailySafe: Math.max(0, remaining) / remainingDays };
  }, [budgetRows, remainingDays]);

  const statusCounts = useMemo(() => {
    let over = 0;
    let warn = 0;
    let safe = 0;
    for (const row of budgetRows) {
      if (row.ratio >= 1) over += 1;
      else if (row.ratio >= row.alertThreshold) warn += 1;
      else safe += 1;
    }
    return { over, warn, safe };
  }, [budgetRows]);

  const bannerMood =
    budgetRows.length === 0
      ? 'empty'
      : totals.remaining < 0
        ? 'over'
        : statusCounts.warn > 0 || statusCounts.over > 0
          ? 'caution'
          : 'safe';

  const bannerHeadline =
    budgetRows.length === 0
      ? 'Yuk pasang batas jajan biar makin tenang!'
      : totals.remaining < 0
        ? 'Yuk rem pelan-pelan, beberapa pos sudah mepet.'
        : statusCounts.over > 0
          ? 'Masih ada sisa total, tapi beberapa pos sudah lewat batas.'
          : statusCounts.warn > 0
            ? 'Sebagian besar aman, lirik pos yang mulai mepet ya.'
            : 'Anggaran bulan ini masih aman terkendali!';

  const bannerDesc =
    budgetRows.length === 0
      ? 'Dengan batas per kategori, kamu langsung tahu berapa yang masih aman buat jajan tiap hari.'
      : totals.remaining < 0
        ? `Total pemakaian sudah lewat ${formatCurrency(Math.abs(totals.remaining), currency, privacyMode)} dari rencana awal. Fokuskan belanja ke kebutuhan utama dulu ya.`
        : `Sisa ${formatCurrency(totals.remaining, currency, privacyMode)} untuk ${remainingDays} hari ke depan—rata-rata aman jajan sekitar ${formatCurrency(Math.round(totals.dailySafe), currency, privacyMode)}/hari.`;

  const openCreate = () => {
    const usedIds = new Set(state.budgets.map((b) => b.categoryId));
    const firstUnused = expenseCategories.find((c) => !usedIds.has(c.id)) ?? expenseCategories[0];
    setEditing(null);
    setCategoryId(firstUnused?.id ?? '');
    setMonthlyLimit(1000000);
    setAlertThreshold('80');
    setSubmitted(false);
    setModalOpen(true);
  };

  const openEdit = (b: Budget) => {
    setEditing(b);
    setCategoryId(b.categoryId);
    setMonthlyLimit(b.monthlyLimit);
    setAlertThreshold(String(Math.round(b.alertThreshold * 100)));
    setSubmitted(false);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const parsedLimit = typeof monthlyLimit === 'number' ? monthlyLimit : 0;
    const parsedThreshold = Math.min(100, Math.max(50, Number(alertThreshold) || 80)) / 100;
    if (!categoryId || !Number.isFinite(parsedLimit) || parsedLimit <= 0) return;

    upsertBudget({
      id: editing?.id,
      categoryId,
      monthlyLimit: parsedLimit,
      alertThreshold: parsedThreshold,
    });
    setModalOpen(false);
  };

  return (
    <div className="ab-page">
      {/* Mascot Companion Summary Banner */}
      <section className="ab-budget-banner" data-mood={bannerMood} aria-label="Ringkasan kondisi anggaran">
        <div className="ab-budget-banner-main">
          <ArthaMascot
            mood={totals.remaining >= 0 ? 'happy_income' : 'chill_expense'}
            size={68}
            decorative
          />
          <div className="ab-budget-banner-copy">
            <h2 className="ab-budget-banner-title">{bannerHeadline}</h2>
            <p className="ab-budget-banner-desc">{bannerDesc}</p>
          </div>
        </div>
        <div className="ab-budget-banner-meta">
          <span className="badge badge-neutral">{remainingDays} hari lagi</span>
          {statusCounts.safe > 0 && (
            <span className="badge ab-badge-emerald">{statusCounts.safe} aman banget</span>
          )}
          {statusCounts.warn > 0 && (
            <span className="badge badge-amber">{statusCounts.warn} mulai mepet</span>
          )}
          {statusCounts.over > 0 && (
            <span className="badge badge-rose">{statusCounts.over} lewat batas</span>
          )}
        </div>
      </section>

      {/* Summary Strip */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Anggaran Bulan Ini</div>
          <div className="kpi-value">{formatCurrency(totals.limit, currency, privacyMode)}</div>
          <div className="kpi-footer">
            <span>{budgetRows.length} pos lagi dipantau</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Sudah Terpakai</div>
          <div className="kpi-value">{formatCurrency(totals.spent, currency, privacyMode)}</div>
          <div className="kpi-footer">
            <span>
              {totals.limit > 0 ? `${Math.round((totals.spent / totals.limit) * 100)}% dari jatah` : '—'}
            </span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Sisa Anggaran</div>
          <div
            className={`kpi-value ${totals.remaining >= 0 ? 'ab-text-emerald' : 'ab-text-rose'}`}
          >
            {formatCurrency(totals.remaining, currency, privacyMode)}
          </div>
          <div className="kpi-footer">
            <span>Masih ada {remainingDays} hari bulan ini</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Aman Jajan Harian</div>
          <div className="kpi-value ab-text-blue">
            {formatCurrency(Math.round(totals.dailySafe), currency, privacyMode)}
          </div>
          <div className="kpi-footer">
            <span>Patokan santai per hari</span>
          </div>
        </div>
      </section>

      {/* Action Header */}
      <div className="ab-budget-section-head">
        <div>
          <h2 className="card-title" style={{ fontSize: '1.1rem' }}>
            Jatah Anggaran per Kategori
          </h2>
          <p className="card-description">
            Otomatis terhitung dari catatan pengeluaran kamu di bulan berjalan.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
          <Plus size={15} weight="bold" aria-hidden="true" />
          Atur Anggaran
        </button>
      </div>

      {/* Budget Cards Grid */}
      {budgetRows.length === 0 ? (
        <div className="card ab-budget-empty">
          <ArthaMascot mood="idle" size={92} decorative />
          <h3 className="ab-budget-empty-title">Belum ada pos anggaran nih</h3>
          <p className="ab-budget-empty-desc">
            Yuk buat satu atau dua batas kategori dulu—misalnya makan & jajan atau belanja bulanan—supaya
            uang tetap tenang sampai akhir bulan.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ marginTop: 6 }}
            onClick={openCreate}
          >
            <Plus size={15} weight="bold" aria-hidden="true" />
            Buat Anggaran Pertama
          </button>
        </div>
      ) : (
        <div className="grid-2">
          {budgetRows.map((row) => {
            const pct = Math.round(row.ratio * 100);
            const isOver = row.ratio >= 1;
            const isWarn = !isOver && row.ratio >= row.alertThreshold;
            const barColor = isOver
              ? 'var(--accent-rose)'
              : isWarn
                ? 'var(--accent-amber)'
                : 'var(--accent-emerald)';

            return (
              <article key={row.id} className="card card-interactive ab-budget-card">
                <div className="ab-budget-card-top">
                  <div className="ab-budget-card-identity">
                    <CategoryMascotAvatar
                      categoryId={row.categoryId}
                      iconName={row.category?.icon}
                      type="expense"
                      size={44}
                    />
                    <div style={{ minWidth: 0 }}>
                      <h3 className="ab-budget-card-title">
                        {row.category?.name ?? 'Kategori'}
                      </h3>
                      <p className="ab-budget-daily">
                        {row.remaining > 0 ? (
                          <>
                            Aman jajan sekitar{' '}
                            <strong className="mono-num">
                              {formatCurrency(Math.round(row.dailySafe), currency, privacyMode)}/hari
                            </strong>
                          </>
                        ) : row.remaining === 0 ? (
                          <span>Kuota pas habis bulan ini, tahan dulu ya.</span>
                        ) : (
                          <span className="ab-budget-daily-over">
                            Sudah lewat{' '}
                            <span className="mono-num">
                              {formatCurrency(Math.abs(row.remaining), currency, privacyMode)}
                            </span>{' '}
                            dari batas
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="ab-budget-card-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-sm"
                      onClick={() => openEdit(row)}
                      aria-label={`Edit anggaran ${row.category?.name ?? ''}`}
                    >
                      <PencilSimple size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-icon-sm"
                      onClick={() => setConfirmDelete(row)}
                      aria-label={`Hapus anggaran ${row.category?.name ?? ''}`}
                    >
                      <Trash size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="ab-budget-badge-row">
                    <span
                      className={`badge ${
                        isOver ? 'badge-rose' : isWarn ? 'badge-amber' : 'ab-badge-emerald'
                      }`}
                    >
                      {isOver ? (
                        <>
                          <Warning size={12} weight="fill" aria-hidden="true" />
                          Lewat batas
                        </>
                      ) : isWarn ? (
                        <>
                          <Warning size={12} weight="fill" aria-hidden="true" />
                          Mulai mepet
                        </>
                      ) : (
                        <>
                          <CheckCircle size={12} weight="fill" aria-hidden="true" />
                          Aman banget
                        </>
                      )}
                    </span>
                    <span className="mono-num ab-budget-pct">{pct}% terpakai</span>
                  </div>

                  <div className="ab-progress-track">
                    <div
                      className="ab-progress-fill"
                      style={{ width: `${Math.min(100, pct)}%`, background: barColor }}
                    />
                  </div>

                  <div className="mono-num ab-budget-numbers">
                    <span>
                      Terpakai <strong>{formatCurrency(row.spent, currency, privacyMode)}</strong>
                    </span>
                    <span className={row.remaining < 0 ? 'ab-text-rose' : ''}>
                      {row.remaining >= 0
                        ? `Sisa ${formatCurrency(row.remaining, currency, privacyMode)}`
                        : `Lebih ${formatCurrency(Math.abs(row.remaining), currency, privacyMode)}`}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Upsert Budget Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Ubah Batas Anggaran' : 'Atur Anggaran Bulanan'}
        size="sm"
      >
        <form onSubmit={handleSubmit} noValidate>
          <div className="dialog-body form-grid">
            <div className="field">
              <label htmlFor="bdg-cat" className="field-label">
                Kategori Pengeluaran
              </label>
              <select
                id="bdg-cat"
                className="select"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                disabled={Boolean(editing)}
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="bdg-limit" className="field-label">
                Batas Bulanan ({currency})
              </label>
              <CurrencyInput
                id="bdg-limit"
                currency={currency}
                required
                value={monthlyLimit}
                onChange={setMonthlyLimit}
                aria-invalid={submitted && (!monthlyLimit || Number(monthlyLimit) <= 0) ? 'true' : 'false'}
                aria-describedby={
                  submitted && (!monthlyLimit || Number(monthlyLimit) <= 0) ? 'bdg-limit-err' : undefined
                }
              />
              <div id="bdg-limit-err" className="error-msg">
                <WarningCircle size={14} weight="fill" aria-hidden="true" />
                <span>Masukkan batas nominal yang valid.</span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="bdg-thresh" className="field-label">
                Pengingat Mulai Mepet (%)
              </label>
              <span className="field-hint">
                Status berubah jadi Mulai mepet saat pemakaian mencapai persentase ini.
              </span>
              <input
                id="bdg-thresh"
                type="number"
                min="50"
                max="99"
                className="input mono-num"
                value={alertThreshold}
                onChange={(e) => setAlertThreshold(e.target.value)}
              />
            </div>
          </div>

          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary">
              Simpan Anggaran
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) deleteBudget(confirmDelete.id);
        }}
        title="Hapus Pos Anggaran?"
        message="Batas anggaran untuk kategori ini akan dihapus. Tenang, data transaksi kamu tetap aman tersimpan."
        confirmLabel="Hapus"
      />
    </div>
  );
}
