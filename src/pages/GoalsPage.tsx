import React, { useMemo, useState } from 'react';
import {
  CalendarBlank,
  CheckCircle,
  PencilSimple,
  PiggyBank,
  Plus,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { SavingsGoal } from '../types/finance';
import { daysUntil, formatCurrency, formatDateID } from '../utils/format';
import { CategoryIcon } from '../components/IconResolver';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CurrencyInput } from '../components/CurrencyInput';

const GOAL_ICONS = ['ShieldCheck', 'AirplaneTilt', 'Desktop', 'Buildings', 'Car', 'PiggyBank', 'Target'];
const GOAL_COLORS = ['#059669', '#0284C7', '#0F172A', '#B45309', '#0D9488'];

export function GoalsPage() {
  const { state, addGoal, updateGoal, deleteGoal, contributeToGoal } = useFinance();
  const { currency, privacyMode } = state.settings;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [contributeGoal, setContributeGoal] = useState<SavingsGoal | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SavingsGoal | null>(null);

  // Create/Edit form state
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState<number | ''>('');
  const [currentAmount, setCurrentAmount] = useState<number | ''>('');
  const [deadline, setDeadline] = useState('');
  const [icon, setIcon] = useState(GOAL_ICONS[0]);
  const [color, setColor] = useState(GOAL_COLORS[0]);
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);

  // Contribute form state
  const [depositAmount, setDepositAmount] = useState<number | ''>('');
  const [depositAccountId, setDepositAccountId] = useState('');
  const [depositToAccountId, setDepositToAccountId] = useState('');
  const [depositSubmitted, setDepositSubmitted] = useState(false);

  const summary = useMemo(() => {
    const totalTarget = state.goals.reduce((s, g) => s + g.targetAmount, 0);
    const totalSaved = state.goals.reduce((s, g) => s + g.currentAmount, 0);
    const completed = state.goals.filter((g) => g.currentAmount >= g.targetAmount).length;
    const pct = totalTarget > 0 ? (totalSaved / totalTarget) * 100 : 0;
    return { totalTarget, totalSaved, completed, pct };
  }, [state.goals]);

  const openCreate = () => {
    const d = new Date();
    d.setMonth(d.getMonth() + 6);
    const defaultDeadline = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    setEditing(null);
    setName('');
    setTargetAmount(15000000);
    setCurrentAmount(0);
    setDeadline(defaultDeadline);
    setIcon(GOAL_ICONS[0]);
    setColor(GOAL_COLORS[0]);
    setNotes('');
    setSubmitted(false);
    setFormOpen(true);
  };

  const openEdit = (g: SavingsGoal) => {
    setEditing(g);
    setName(g.name);
    setTargetAmount(g.targetAmount);
    setCurrentAmount(g.currentAmount);
    setDeadline(g.deadline);
    setIcon(g.icon);
    setColor(g.color);
    setNotes(g.notes ?? '');
    setSubmitted(false);
    setFormOpen(true);
  };

  const openContribute = (g: SavingsGoal) => {
    const defaultSource =
      state.accounts.find((a) => a.type === 'bank' || a.type === 'cash' || a.type === 'ewallet')?.id ??
      state.accounts[0]?.id ??
      '';
    const defaultDest =
      state.accounts.find((a) => a.type === 'investment' && a.id !== defaultSource)?.id ?? '';
    setContributeGoal(g);
    setDepositAmount(1000000);
    setDepositAccountId(defaultSource);
    setDepositToAccountId(defaultDest);
    setDepositSubmitted(false);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const tgt = typeof targetAmount === 'number' ? targetAmount : 0;
    const cur = typeof currentAmount === 'number' ? currentAmount : 0;
    if (!name.trim() || !Number.isFinite(tgt) || tgt <= 0 || !deadline) return;

    const payload = {
      name: name.trim(),
      targetAmount: tgt,
      currentAmount: Math.max(0, cur),
      deadline,
      icon,
      color,
      notes: notes.trim() || undefined,
    };

    if (editing) updateGoal(editing.id, payload);
    else addGoal(payload);
    setFormOpen(false);
  };

  const handleDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    setDepositSubmitted(true);
    const amt = typeof depositAmount === 'number' ? depositAmount : 0;
    if (!contributeGoal || !Number.isFinite(amt) || amt <= 0 || !depositAccountId) return;
    const finalDest =
      depositToAccountId && depositToAccountId !== depositAccountId ? depositToAccountId : undefined;
    contributeToGoal(contributeGoal.id, amt, depositAccountId, finalDest);
    setContributeGoal(null);
  };

  const nameInvalid = submitted && !name.trim();
  const targetInvalid = submitted && (!targetAmount || Number(targetAmount) <= 0);
  const depositAmountInvalid = depositSubmitted && (!depositAmount || Number(depositAmount) <= 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      {/* Summary Header */}
      <section className="grid-3">
        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            Total Dana Terkumpul
          </div>
          <div
            className="mono-num"
            style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--accent-emerald)', marginTop: 4 }}
          >
            {formatCurrency(summary.totalSaved, currency, privacyMode)}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
            dari total target {formatCurrency(summary.totalTarget, currency, privacyMode)}
          </div>
        </div>

        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            Progres Keseluruhan
          </div>
          <div className="mono-num" style={{ fontSize: '1.4rem', fontWeight: 700, marginTop: 4 }}>
            {summary.pct.toFixed(1)}%
          </div>
          <div className="progress-track" style={{ marginTop: 8 }}>
            <div
              className="progress-fill"
              style={{ width: `${Math.min(100, summary.pct)}%`, background: 'var(--accent-emerald)' }}
            />
          </div>
        </div>

        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            Target Aktif & Tercapai
          </div>
          <div className="mono-num" style={{ fontSize: '1.4rem', fontWeight: 700, marginTop: 4 }}>
            {summary.completed} / {state.goals.length}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
            target telah mencapai 100%
          </div>
        </div>
      </section>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: '1.0625rem', fontWeight: 700 }}>Daftar Target Finansial</h2>
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            Pantau kemajuan dana darurat, liburan, hingga investasi jangka panjang.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
          <Plus size={15} weight="bold" aria-hidden="true" />
          Target Baru
        </button>
      </div>

      {/* Goals Grid */}
      {state.goals.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state-icon">
            <PiggyBank size={24} weight="duotone" aria-hidden="true" />
          </div>
          <p>Belum ada target tabungan. Buat target finansial untuk menjaga konsistensi menabung.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
            Buat Target Pertama
          </button>
        </div>
      ) : (
        <div className="grid-2">
          {state.goals.map((goal) => {
            const pct = goal.targetAmount > 0 ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100) : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const daysLeft = daysUntil(goal.deadline);
            const monthsLeft = Math.max(1, Math.ceil(daysLeft / 30));
            const monthlyNeeded = remaining > 0 ? Math.ceil(remaining / monthsLeft) : 0;
            const isDone = remaining <= 0;

            return (
              <article key={goal.id} className="card card-interactive" style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      className="cat-avatar"
                      style={{ background: `${goal.color}1A`, color: goal.color }}
                    >
                      <CategoryIcon name={goal.icon} size={20} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '0.95rem', fontWeight: 700 }}>{goal.name}</h3>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        <CalendarBlank size={13} aria-hidden="true" />
                        <span>Target {formatDateID(goal.deadline)}</span>
                      </div>
                    </div>
                  </div>
                  <span className={`badge ${isDone ? 'badge-emerald' : 'badge-neutral'}`}>
                    {isDone ? (
                      <>
                        <CheckCircle size={12} weight="fill" aria-hidden="true" />
                        Tercapai
                      </>
                    ) : (
                      `${pct.toFixed(0)}%`
                    )}
                  </span>
                </div>

                <div>
                  <div
                    className="mono-num"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}
                  >
                    <strong style={{ fontSize: '1.15rem' }}>
                      {formatCurrency(goal.currentAmount, currency, privacyMode)}
                    </strong>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      / {formatCurrency(goal.targetAmount, currency, privacyMode)}
                    </span>
                  </div>
                  <div className="progress-track" style={{ height: 9 }}>
                    <div
                      className="progress-fill"
                      style={{
                        width: `${pct}%`,
                        background: isDone ? 'var(--accent-emerald)' : goal.color,
                      }}
                    />
                  </div>
                </div>

                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  {isDone ? (
                    <span style={{ color: 'var(--accent-emerald)', fontWeight: 600 }}>
                      Target terpenuhi sepenuhnya!
                    </span>
                  ) : (
                    <>
                      <span>
                        Sisa: <strong className="mono-num">{formatCurrency(remaining, currency, privacyMode)}</strong>
                      </span>
                      <span>
                        Saran nabung:{' '}
                        <strong className="mono-num" style={{ color: 'var(--text-primary)' }}>
                          {formatCurrency(monthlyNeeded, currency, privacyMode)}/bln
                        </strong>
                      </span>
                    </>
                  )}
                </div>

                {goal.notes && (
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{goal.notes}</p>
                )}

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: 8,
                    borderTop: '1px solid var(--border-subtle)',
                    marginTop: 'auto',
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-emerald btn-sm"
                    onClick={() => openContribute(goal)}
                    disabled={isDone}
                  >
                    <Plus size={14} weight="bold" aria-hidden="true" />
                    Setor Dana
                  </button>
                  <div style={{ display: 'inline-flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon-sm"
                      onClick={() => openEdit(goal)}
                      aria-label={`Edit target ${goal.name}`}
                    >
                      <PencilSimple size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-icon-sm"
                      onClick={() => setConfirmDelete(goal)}
                      aria-label={`Hapus target ${goal.name}`}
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

      {/* Create / Edit Goal Modal */}
      <ModalDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Target Tabungan' : 'Buat Target Tabungan Baru'}
      >
        <form onSubmit={handleSaveGoal} noValidate>
          <div className="dialog-body form-grid">
            <div className="field">
              <label htmlFor="goal-name" className="field-label">
                Nama Target
              </label>
              <input
                id="goal-name"
                type="text"
                required
                className="input"
                placeholder="Contoh: Dana Darurat, Liburan, Pendidikan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={nameInvalid ? 'true' : 'false'}
                aria-describedby={nameInvalid ? 'goal-name-err' : undefined}
              />
              <div id="goal-name-err" className="error-msg">
                <WarningCircle size={14} weight="fill" aria-hidden="true" />
                <span>Nama target wajib diisi.</span>
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="goal-target" className="field-label">
                  Nominal Target ({currency})
                </label>
                <CurrencyInput
                  id="goal-target"
                  currency={currency}
                  required
                  value={targetAmount}
                  onChange={setTargetAmount}
                  aria-invalid={targetInvalid ? 'true' : 'false'}
                  aria-describedby={targetInvalid ? 'goal-target-err' : undefined}
                />
                <div id="goal-target-err" className="error-msg">
                  <WarningCircle size={14} weight="fill" aria-hidden="true" />
                  <span>Target harus lebih besar dari 0.</span>
                </div>
              </div>
              <div className="field">
                <label htmlFor="goal-current" className="field-label">
                  Dana Terkumpul Saat Ini
                </label>
                <CurrencyInput
                  id="goal-current"
                  currency={currency}
                  value={currentAmount}
                  onChange={setCurrentAmount}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="goal-deadline" className="field-label">
                  Tanggal Target
                </label>
                <input
                  id="goal-deadline"
                  type="date"
                  required
                  className="input mono-num"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="goal-notes" className="field-label">
                  Catatan <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional)</span>
                </label>
                <input
                  id="goal-notes"
                  type="text"
                  className="input"
                  placeholder="Instrumen penyimpanan, rincian..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <span className="field-label">Ikon & Warna</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                {GOAL_ICONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    aria-label={`Pilih ikon ${ic}`}
                    aria-pressed={icon === ic}
                    onClick={() => setIcon(ic)}
                    className={`btn btn-icon-sm ${icon === ic ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    <CategoryIcon name={ic} size={17} />
                  </button>
                ))}
                <span style={{ width: 1, height: 22, background: 'var(--border-subtle)', marginInline: 4 }} />
                {GOAL_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Pilih warna ${c}`}
                    aria-pressed={color === c}
                    onClick={() => setColor(c)}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 'var(--radius-full)',
                      background: c,
                      border: color === c ? '3px solid var(--accent-emerald)' : '2px solid transparent',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary">
              {editing ? 'Simpan Perubahan' : 'Buat Target'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Contribute Modal */}
      <ModalDialog
        open={Boolean(contributeGoal)}
        onClose={() => setContributeGoal(null)}
        title={`Setor ke ${contributeGoal?.name ?? ''}`}
        size="sm"
      >
        <form onSubmit={handleDeposit} noValidate>
          <div className="dialog-body form-grid">
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {depositToAccountId && depositToAccountId !== depositAccountId
                ? 'Setoran akan tercatat sebagai transfer antar dompet ke rekening tabungan/investasi tujuan sehingga Kekayaan Bersih keluarga tetap utuh.'
                : 'Setoran akan tercatat sebagai alokasi target dan mengurangi saldo tersedia di dompet sumber.'}
            </p>
            <div className="field">
              <label htmlFor="dep-amount" className="field-label">
                Nominal Setoran ({currency})
              </label>
              <CurrencyInput
                id="dep-amount"
                currency={currency}
                required
                value={depositAmount}
                onChange={setDepositAmount}
                aria-invalid={depositAmountInvalid ? 'true' : 'false'}
                aria-describedby={depositAmountInvalid ? 'dep-amount-err' : undefined}
              />
              <div id="dep-amount-err" className="error-msg">
                <WarningCircle size={14} weight="fill" aria-hidden="true" />
                <span>Masukkan nominal setoran lebih dari 0.</span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="dep-acc" className="field-label">
                Ambil dari Dompet Sumber
              </label>
              <select
                id="dep-acc"
                className="select"
                value={depositAccountId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setDepositAccountId(nextId);
                  if (depositToAccountId === nextId) {
                    setDepositToAccountId('');
                  }
                }}
              >
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="dep-to-acc" className="field-label">
                Simpan ke Dompet Tujuan <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional)</span>
              </label>
              <select
                id="dep-to-acc"
                className="select"
                value={depositToAccountId}
                onChange={(e) => setDepositToAccountId(e.target.value)}
              >
                <option value="">Alokasi Langsung (Tanpa Pindah Dompet)</option>
                {state.accounts
                  .filter((a) => a.id !== depositAccountId && a.type !== 'credit')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      Transfer ke {a.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setContributeGoal(null)}>
              Batal
            </button>
            <button type="submit" className="btn btn-emerald">
              Konfirmasi Setoran
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) deleteGoal(confirmDelete.id);
        }}
        title="Hapus Target Tabungan?"
        message={`Target "${confirmDelete?.name ?? ''}" akan dihapus dari daftar target Anda.`}
        confirmLabel="Hapus"
      />
    </div>
  );
}
