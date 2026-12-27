import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  CloudCheck,
  Desktop,
  DownloadSimple,
  EyeSlash,
  Moon,
  PencilSimple,
  Plus,
  ShieldCheck,
  Sun,
  Trash,
  UploadSimple,
  UsersThree,
  WarningCircle,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { ColorSchemePreference, CurrencyCode, FamilyMember, FinanceState } from '../types/finance';
import { downloadFile, exportTransactionsToCSV, getTodayYMD } from '../utils/format';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModalDialog } from '../components/ModalDialog';

const MEMBER_COLORS = ['#2563EB', '#0D9488', '#059669', '#D97706', '#E11D48', '#0284C7'];

export function SettingsPage() {
  const {
    state,
    cloudSession,
    syncFromCloud,
    updateSettings,
    addMember,
    updateMember,
    deleteMember,
    addCategory,
    importState,
    resetToDemo,
    clearAllData,
    pushToast,
  } = useFinance();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false
  );

  // Member modal state
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);
  const [memName, setMemName] = useState('');
  const [memRole, setMemRole] = useState('');
  const [memEmail, setMemEmail] = useState('');
  const [memColor, setMemColor] = useState(MEMBER_COLORS[0]);
  const [memSubmitted, setMemSubmitted] = useState(false);
  const [confirmDeleteMember, setConfirmDeleteMember] = useState<FamilyMember | null>(null);

  // New custom category form
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income'>('expense');
  const [catColor, setCatColor] = useState('#059669');
  const [catSubmitted, setCatSubmitted] = useState(false);

  const [confirmMode, setConfirmMode] = useState<'reset' | 'clear' | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const openAddMember = () => {
    setEditingMember(null);
    setMemName('');
    setMemRole('Anggota Keluarga');
    setMemEmail('');
    setMemColor(MEMBER_COLORS[state.members.length % MEMBER_COLORS.length]);
    setMemSubmitted(false);
    setMemberModalOpen(true);
  };

  const openEditMember = (m: FamilyMember) => {
    setEditingMember(m);
    setMemName(m.name);
    setMemRole(m.roleLabel);
    setMemEmail(m.email ?? '');
    setMemColor(m.color);
    setMemSubmitted(false);
    setMemberModalOpen(true);
  };

  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    setMemSubmitted(true);
    if (!memName.trim()) return;
    const payload = {
      name: memName.trim(),
      roleLabel: memRole.trim() || 'Anggota',
      email: memEmail.trim() || undefined,
      color: memColor,
    };
    if (editingMember) {
      updateMember(editingMember.id, payload);
    } else {
      addMember(payload);
    }
    setMemberModalOpen(false);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setCatSubmitted(true);
    if (!catName.trim()) return;
    addCategory({
      name: catName.trim(),
      type: catType,
      icon: catType === 'income' ? 'TrendUp' : 'Sparkle',
      color: catColor,
    });
    setCatName('');
    setCatSubmitted(false);
  };

  const handleExportJSON = () => {
    downloadFile(
      JSON.stringify(state, null, 2),
      `artha-keluarga-backup-${getTodayYMD()}.json`,
      'application/json'
    );
    pushToast({ title: 'Backup JSON berhasil diunduh', variant: 'success' });
  };

  const handleExportCSV = () => {
    const csv = exportTransactionsToCSV(state, state.transactions);
    downloadFile(csv, `artha-keluarga-transaksi-${getTodayYMD()}.csv`, 'text/csv;charset=utf-8;');
    pushToast({ title: 'CSV transaksi berhasil diunduh', variant: 'success' });
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as FinanceState;
        if (
          !parsed ||
          !Array.isArray(parsed.accounts) ||
          !Array.isArray(parsed.transactions) ||
          !Array.isArray(parsed.categories)
        ) {
          throw new Error('Struktur file tidak valid');
        }
        importState(parsed);
      } catch {
        pushToast({
          title: 'Gagal mengimpor backup',
          description: 'Pastikan file adalah backup JSON valid dari Artha.',
          variant: 'error',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const themeOptions: { id: ColorSchemePreference; label: string; icon: React.ReactNode }[] = [
    {
      id: 'system',
      label: `Sistem (${systemPrefersDark ? 'Gelap' : 'Terang'})`,
      icon: <Desktop size={16} weight="duotone" aria-hidden="true" />,
    },
    {
      id: 'light',
      label: 'Terang',
      icon: <Sun size={16} weight="duotone" aria-hidden="true" />,
    },
    {
      id: 'dark',
      label: 'Gelap',
      icon: <Moon size={16} weight="duotone" aria-hidden="true" />,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)', maxWidth: 880 }}>
      {/* Family Members & Cloud Access Section */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="kpi-icon-box" style={{ width: 34, height: 34 }}>
              <UsersThree size={18} weight="duotone" aria-hidden="true" />
            </div>
            <div>
              <h2 className="card-title">Anggota Keluarga & Sumber Dana</h2>
              <p className="card-description">
                Kelola daftar anggota pemilik dompet. Jika email diisi, login OTP keluarga otomatis dikenali.
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAddMember}>
            <Plus size={14} weight="bold" aria-hidden="true" />
            Tambah Anggota
          </button>
        </div>

        {/* Sync Status Banner */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            background: cloudSession.cloudSyncAvailable ? 'var(--accent-emerald-soft)' : 'var(--bg-subtle)',
            marginBottom: 'var(--space-4)',
            fontSize: '0.82rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {cloudSession.cloudSyncAvailable ? (
              <CloudCheck size={19} weight="duotone" color="var(--accent-emerald)" aria-hidden="true" />
            ) : (
              <ShieldCheck size={19} weight="duotone" color="var(--text-secondary)" aria-hidden="true" />
            )}
            <div>
              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                {cloudSession.cloudSyncAvailable
                  ? 'Sinkronisasi Cloud Keluarga Aktif'
                  : 'Mode Penyimpanan Lokal Perangkat'}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                {cloudSession.authenticatedEmail
                  ? `Masuk sebagai ${cloudSession.authenticatedEmail}`
                  : 'Saat dideploy di Cloudflare Pages + D1 & Access, data otomatis tersinkron antar perangkat keluarga.'}
              </div>
            </div>
          </div>
          {cloudSession.cloudSyncAvailable && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void syncFromCloud()}>
              Sinkronkan Sekarang
            </button>
          )}
        </div>

        <ul style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {state.members.map((m) => (
            <li
              key={m.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '11px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-subtle)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <span
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 'var(--radius-full)',
                    background: m.color,
                    color: '#FFFFFF',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                  aria-hidden="true"
                >
                  {m.name.slice(0, 2).toUpperCase()}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                    {m.name}{' '}
                    <span className="badge badge-neutral" style={{ marginInlineStart: 6 }}>
                      {m.roleLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    {m.email ? m.email : m.isSharedPool ? 'Dana bersama seluruh anggota' : 'Email akses belum diisi'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'inline-flex', gap: 4 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-sm"
                  onClick={() => openEditMember(m)}
                  aria-label={`Edit profil ${m.name}`}
                >
                  <PencilSimple size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-icon-sm"
                  onClick={() => setConfirmDeleteMember(m)}
                  aria-label={`Hapus anggota ${m.name}`}
                >
                  <Trash size={15} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Appearance & Preferences */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Preferensi & Tampilan</h2>
            <p className="card-description">
              Sesuaikan nama buku keluarga, tema warna, mata uang utama, dan privasi saldo.
            </p>
          </div>
        </div>

        <div className="form-grid">
          {/* 3-State Color Scheme Control (Modern Web Guidance) */}
          <div className="field">
            <span className="field-label">Tema Warna</span>
            <span className="field-hint">
              Secara default mengikuti pengaturan sistem operasi Anda dan sinkron antar tab.
            </span>
            <div
              className="segmented"
              role="group"
              aria-label="Pilih tema tampilan"
              style={{ width: 'fit-content', flexWrap: 'wrap' }}
            >
              {themeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="segmented-btn"
                  aria-pressed={state.settings.colorScheme === opt.id}
                  onClick={() => updateSettings({ colorScheme: opt.id })}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
                >
                  {opt.icon}
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="set-family-name" className="field-label">
                Nama Buku Keluarga
              </label>
              <input
                id="set-family-name"
                type="text"
                className="input"
                value={state.settings.familyName}
                onChange={(e) => updateSettings({ familyName: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="set-currency" className="field-label">
                Mata Uang Tampilan
              </label>
              <select
                id="set-currency"
                className="select"
                value={state.settings.currency}
                onChange={(e) => updateSettings({ currency: e.target.value as CurrencyCode })}
              >
                <option value="IDR">IDR — Rupiah Indonesia (Rp)</option>
                <option value="USD">USD — US Dollar ($)</option>
                <option value="SGD">SGD — Singapore Dollar (S$)</option>
                <option value="EUR">EUR — Euro (€)</option>
              </select>
            </div>
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-subtle)',
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <EyeSlash size={18} weight="duotone" aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>Mode Privasi Saldo</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Samarkan semua angka nominal saat membuka aplikasi di tempat umum.
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={state.settings.privacyMode}
              onChange={(e) => updateSettings({ privacyMode: e.target.checked })}
              style={{ width: 18, height: 18 }}
            />
          </label>
        </div>
      </section>

      {/* Custom Category Manager */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Kategori Kustom</h2>
            <p className="card-description">
              Tambahkan kategori pemasukan atau pengeluaran baru sesuai kebutuhan keluarga.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddCategory} className="filter-bar" noValidate>
          <div className="field" style={{ flex: '1 1 200px' }}>
            <label htmlFor="new-cat-name" className="visually-hidden">
              Nama kategori baru
            </label>
            <input
              id="new-cat-name"
              type="text"
              required
              className="input"
              placeholder="Nama kategori baru (mis. Sekolah Anak, Orang Tua, Zakat)"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              aria-invalid={catSubmitted && !catName.trim() ? 'true' : 'false'}
            />
            <div className="error-msg">
              <WarningCircle size={13} weight="fill" aria-hidden="true" />
              <span>Masukkan nama kategori.</span>
            </div>
          </div>

          <select
            className="select"
            style={{ width: 'auto' }}
            value={catType}
            onChange={(e) => setCatType(e.target.value as 'expense' | 'income')}
            aria-label="Tipe kategori baru"
          >
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
          </select>

          <input
            type="color"
            value={catColor}
            onChange={(e) => setCatColor(e.target.value)}
            aria-label="Warna kategori"
            style={{
              width: 42,
              height: 42,
              padding: 4,
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-surface)',
              cursor: 'pointer',
            }}
          />

          <button type="submit" className="btn btn-primary">
            <Plus size={15} weight="bold" aria-hidden="true" />
            Tambah
          </button>
        </form>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 'var(--space-4)' }}>
          {state.categories.map((c) => (
            <span key={c.id} className="badge badge-neutral" style={{ padding: '5px 11px' }}>
              <span className="legend-dot" style={{ background: c.color }} aria-hidden="true" />
              {c.name}
            </span>
          ))}
        </div>
      </section>

      {/* Data Backup & Reset */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Backup & Portabilitas Data</h2>
            <p className="card-description">
              Unduh salinan JSON berkala atau ekspor riwayat transaksi ke CSV untuk pembukuan spreadsheet.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
          <button type="button" className="btn btn-secondary" onClick={handleExportJSON}>
            <DownloadSimple size={16} weight="bold" aria-hidden="true" />
            Ekspor Backup (JSON)
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadSimple size={16} weight="bold" aria-hidden="true" />
            Impor Backup (JSON)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="visually-hidden"
            onChange={handleImportJSON}
          />

          <button type="button" className="btn btn-secondary" onClick={handleExportCSV}>
            <DownloadSimple size={16} weight="bold" aria-hidden="true" />
            Ekspor Transaksi (CSV)
          </button>
        </div>

        <div
          style={{
            marginTop: 'var(--space-6)',
            paddingTop: 'var(--space-5)',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 'var(--space-3)',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setConfirmMode('reset')}
          >
            <ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" />
            Pulihkan Data Demo
          </button>

          <button
            type="button"
            className="btn btn-danger-ghost"
            onClick={() => setConfirmMode('clear')}
          >
            <Trash size={16} weight="bold" aria-hidden="true" />
            Mulai dari Nol (Kosongkan)
          </button>
        </div>
      </section>

      {/* Add / Edit Family Member Modal */}
      <ModalDialog
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        title={editingMember ? 'Edit Profil Anggota Keluarga' : 'Tambah Anggota Keluarga'}
        size="sm"
      >
        <form onSubmit={handleSaveMember} noValidate>
          <div className="dialog-body form-grid">
            <div className="field">
              <label htmlFor="mem-name" className="field-label">
                Nama Anggota / Sumber
              </label>
              <input
                id="mem-name"
                type="text"
                required
                className="input"
                placeholder="Contoh: Ayah, Ibu, Raka, Dina"
                value={memName}
                onChange={(e) => setMemName(e.target.value)}
                aria-invalid={memSubmitted && !memName.trim() ? 'true' : 'false'}
              />
              <div className="error-msg">
                <WarningCircle size={14} weight="fill" aria-hidden="true" />
                <span>Nama anggota wajib diisi.</span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="mem-role" className="field-label">
                Peran / Label
              </label>
              <input
                id="mem-role"
                type="text"
                className="input"
                placeholder="Ayah, Ibu, Pasangan, Dana Bersama"
                value={memRole}
                onChange={(e) => setMemRole(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="mem-email" className="field-label">
                Email Akses <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional)</span>
              </label>
              <span className="field-hint">
                Samakan dengan email yang terdaftar di Cloudflare Access untuk identifikasi otomatis.
              </span>
              <input
                id="mem-email"
                type="email"
                className="input"
                placeholder="nama@gmail.com"
                value={memEmail}
                onChange={(e) => setMemEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <span className="field-label">Warna Profil</span>
              <div style={{ display: 'flex', gap: 10 }}>
                {MEMBER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Pilih warna ${c}`}
                    aria-pressed={memColor === c}
                    onClick={() => setMemColor(c)}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 'var(--radius-full)',
                      background: c,
                      border: memColor === c ? '3px solid var(--accent-emerald)' : '2px solid transparent',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setMemberModalOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary">
              {editingMember ? 'Simpan Perubahan' : 'Tambah Anggota'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmDeleteMember)}
        onClose={() => setConfirmDeleteMember(null)}
        onConfirm={() => {
          if (confirmDeleteMember) deleteMember(confirmDeleteMember.id);
        }}
        title="Hapus Anggota Keluarga?"
        message={`Profil "${confirmDeleteMember?.name ?? ''}" akan dihapus dari daftar anggota keluarga.`}
        confirmLabel="Hapus"
      />

      <ConfirmDialog
        open={confirmMode !== null}
        onClose={() => setConfirmMode(null)}
        onConfirm={() => {
          if (confirmMode === 'reset') resetToDemo();
          if (confirmMode === 'clear') clearAllData();
        }}
        title={confirmMode === 'reset' ? 'Pulihkan Data Demo?' : 'Kosongkan Semua Data?'}
        message={
          confirmMode === 'reset'
            ? 'Seluruh catatan saat ini akan diganti dengan data simulasi contoh 6 bulan keluarga.'
            : 'Semua transaksi, anggaran, target, dan jadwal rutin keluarga akan dihapus permanen. Pastikan Anda sudah mengunduh backup JSON terlebih dahulu.'
        }
        confirmLabel={confirmMode === 'reset' ? 'Pulihkan Demo' : 'Kosongkan Data'}
        danger={confirmMode === 'clear'}
      />
    </div>
  );
}
