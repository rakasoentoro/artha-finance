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
import { CategoryIcon } from '../components/IconResolver';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CurrencyInput } from '../components/CurrencyInput';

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      {/* Summary Strip */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Anggaran Bulan Ini</div>
          <div className="kpi-value">{formatCurrency(totals.limit, currency, privacyMode)}</div>
          <div className="kpi-footer">
            <span>{budgetRows.length} pos aktif</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Realisasi Terpakai</div>
          <div className="kpi-value">{formatCurrency(totals.spent, currency, privacyMode)}</div>
          <div className="kpi-footer">
            <span>
              {totals.limit > 0 ? `${Math.round((totals.spent / totals.limit) * 100)}% dari batas` : '—'}
            </span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Sisa Anggaran</div>
          <div
            className="kpi-value"
            style={{ color: totals.remaining >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}
          >
            {formatCurrency(totals.remaining, currency, privacyMode)}
          </div>
          <div className="kpi-footer">
            <span>Tersisa {remainingDays} hari bulan ini</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Batas Aman Harian</div>
          <div className="kpi-value" style={{ color: 'var(--accent-blue)' }}>
            {formatCurrency(Math.round(totals.dailySafe), currency, privacyMode)}
          </div>
          <div className="kpi-footer">
            <span>Rekomendasi per hari</span>
          </div>
        </div>
      </section>

      {/* Action Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: '1.0625rem', fontWeight: 700 }}>Alokasi Anggaran Per Kategori</h2>
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            Otomatis terhitung dari transaksi pengeluaran pada bulan berjalan.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
          <Plus size={15} weight="bold" aria-hidden="true" />
          Atur Anggaran
        </button>
      </div>

      {/* Budget Cards Grid */}
      {budgetRows.length === 0 ? (
        <div className="card empty-state">
          <p>Belum ada pos anggaran bulanan. Tambahkan batas kategori agar pengeluaran lebih terkontrol.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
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
              <article key={row.id} className="card card-interactive" style={{ padding: 'var(--space-5)' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      className="cat-avatar"
                      style={{
                        background: `${row.category?.color ?? '#64748B'}18`,
                        color: row.category?.color ?? '#64748B',
                      }}
                    >
                      <CategoryIcon name={row.category?.icon ?? 'DotsThreeCircle'} size={19} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '0.9375rem', fontWeight: 700 }}>
                        {row.category?.name ?? 'Kategori'}
                      </h3>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        Batas harian aman:{' '}
                        <strong className="mono-num" style={{ color: 'var(--text-secondary)' }}>
                          {formatCurrency(Math.round(row.dailySafe), currency, privacyMode)}/hr
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      className={`badge ${
                        isOver ? 'badge-rose' : isWarn ? 'badge-amber' : 'badge-emerald'
                      }`}
                    >
                      {isOver ? (
                        <>
                          <Warning size={12} weight="fill" aria-hidden="true" />
                          Melebihi Batas
                        </>
                      ) : isWarn ? (
                        <>
                          <Warning size={12} weight="fill" aria-hidden="true" />
                          Waspada ({pct}%)
                        </>
                      ) : (
                        <>
                          <CheckCircle size={12} weight="fill" aria-hidden="true" />
                          Aman ({pct}%)
                        </>
                      )}
                    </span>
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

                <div style={{ marginTop: 'var(--space-4)' }}>
                  <div className="progress-track" style={{ height: 9 }}>
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.min(100, pct)}%`, background: barColor }}
                    />
                  </div>
                  <div
                    className="mono-num"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginTop: 10,
                      fontSize: '0.82rem',
                    }}
                  >
                    <span>
                      Terpakai <strong>{formatCurrency(row.spent, currency, privacyMode)}</strong>
                    </span>
                    <span style={{ color: row.remaining < 0 ? 'var(--accent-rose)' : 'var(--text-secondary)' }}>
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
        title={editing ? 'Edit Batas Anggaran' : 'Atur Anggaran Bulanan'}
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
                Peringatan Waspada (%)
              </label>
              <span className="field-hint">
                Status berubah menjadi Waspada saat pemakaian mencapai persentase ini.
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
        title="Hapus Anggaran?"
        message="Batas anggaran untuk kategori ini akan dihapus. Data transaksi tetap tersimpan."
        confirmLabel="Hapus"
      />
    </div>
  );
}
