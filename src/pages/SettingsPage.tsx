import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  Desktop,
  DownloadSimple,
  EyeSlash,
  Moon,
  Plus,
  Sun,
  Trash,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { ColorSchemePreference, CurrencyCode, FinanceState } from '../types/finance';
import { downloadFile, exportTransactionsToCSV, getTodayYMD } from '../utils/format';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function SettingsPage() {
  const {
    state,
    updateSettings,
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
      `artha-backup-${getTodayYMD()}.json`,
      'application/json'
    );
    pushToast({ title: 'Backup JSON berhasil diunduh', variant: 'success' });
  };

  const handleExportCSV = () => {
    const csv = exportTransactionsToCSV(state, state.transactions);
    downloadFile(csv, `artha-transaksi-${getTodayYMD()}.csv`, 'text/csv;charset=utf-8;');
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
      {/* Appearance & Preferences */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Preferensi & Tampilan</h2>
            <p className="card-description">
              Sesuaikan tema warna, mata uang utama, dan privasi tampilan saldo Anda.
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
            <div className="segmented" role="group" aria-label="Pilih tema tampilan" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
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
              <label htmlFor="set-name" className="field-label">
                Nama Panggilan
              </label>
              <input
                id="set-name"
                type="text"
                className="input"
                value={state.settings.userName}
                onChange={(e) => updateSettings({ userName: e.target.value })}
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
              Tambahkan kategori pemasukan atau pengeluaran baru sesuai kebutuhan Anda.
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
              placeholder="Nama kategori baru (mis. Hobi, Orang Tua, Pajak)"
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
              Seluruh data disimpan secara lokal di peramban Anda. Unduh salinan berkala untuk keamanan.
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
            ? 'Seluruh catatan saat ini akan diganti dengan data simulasi contoh 6 bulan.'
            : 'Semua transaksi, anggaran, target, dan jadwal rutin Anda akan dihapus permanen. Pastikan Anda sudah mengunduh backup JSON terlebih dahulu.'
        }
        confirmLabel={confirmMode === 'reset' ? 'Pulihkan Demo' : 'Kosongkan Data'}
        danger={confirmMode === 'clear'}
      />
    </div>
  );
}
