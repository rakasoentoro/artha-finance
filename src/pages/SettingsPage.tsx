import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowSquareOut,
  CloudCheck,
  Desktop,
  DownloadSimple,
  EyeSlash,
  FileCsv,
  Fingerprint,
  Key,
  LinkSimple,
  Moon,
  Plus,
  ShieldCheck,
  SignOut,
  Sun,
  Table,
  Trash,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { ColorSchemePreference, CurrencyCode } from '../types/finance';
import { downloadFile, getTodayYMD } from '../utils/format';
import { detectPasskeySupport, registerDevicePasskey } from '../utils/passkey';
import {
  exportSpreadsheetTemplateCSV,
  exportTransactionsToSpreadsheetCSV,
  exportTransactionsToTSV,
  isValidGoogleSheetsUrl,
  parseSpreadsheetTransactions,
} from '../utils/spreadsheet';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModalDialog } from '../components/ModalDialog';

export function SettingsPage() {
  const {
    state,
    cloudSession,
    syncFromCloud,
    logoutCloudSession,
    updateSettings,
    addCategory,
    addTransactionsBulk,
    clearAllData,
    pushToast,
  } = useFinance();

  const spreadsheetInputRef = useRef<HTMLInputElement>(null);

  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false
  );

  // Personal Biometric & 6-digit Login PIN state
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [disablePinModalOpen, setDisablePinModalOpen] = useState(false);
  const [disablePinInput, setDisablePinInput] = useState('');
  const [disablePinError, setDisablePinError] = useState<string | null>(null);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  // New custom category form
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income'>('expense');
  const [catColor, setCatColor] = useState('#059669');
  const [catSubmitted, setCatSubmitted] = useState(false);

  // Linked Google Sheets URL (null means unmodified draft -> derive from settings)
  const [sheetUrlDraft, setSheetUrlDraft] = useState<string | null>(null);
  const [sheetUrlError, setSheetUrlError] = useState<string | null>(null);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const currentSheetUrlValue = sheetUrlDraft ?? state.settings.spreadsheetUrl ?? '';

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    let active = true;
    void detectPasskeySupport().then((res) => {
      if (active) setPasskeySupported(res.supported);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeMember =
    state.members.find((m) => m.id === state.settings.activeMemberId) ?? state.members[0];

  const handleRegisterPasskey = async () => {
    if (!activeMember) return;
    setPasskeyBusy(true);
    try {
      const res = await registerDevicePasskey({
        memberId: activeMember.id,
        memberName: activeMember.name,
        promotion: false,
      });
      if (!res.ok) {
        if (!res.cancelled) {
          pushToast({ title: 'Pendaftaran Passkey gagal', description: res.error, variant: 'error' });
        }
        return;
      }
      await syncFromCloud();
      pushToast({
        title: 'Sidik Jari / Face ID aktif',
        description: `Terhubung ke profil ${activeMember.name}.`,
        variant: 'success',
      });
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleDeletePasskey = async (id: string) => {
    try {
      const res = await fetch('/api/auth/passkey/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error('Gagal menghapus passkey');
      await syncFromCloud();
      pushToast({ title: 'Passkey perangkat dihapus', variant: 'warning' });
    } catch {
      pushToast({ title: 'Gagal menghapus passkey', variant: 'error' });
    }
  };

  const hasPersonalPin = Boolean(cloudSession.user?.hasPin);

  const handleSavePersonalPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);

    if (hasPersonalPin && currentPin.length !== 6) {
      setPinError('Masukkan PIN pribadi saat ini (6 digit).');
      return;
    }
    if (newPin.length !== 6) {
      setPinError('PIN login baru wajib berupa 6 digit angka.');
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinError('Konfirmasi PIN baru tidak cocok.');
      return;
    }
    setPinBusy(true);
    try {
      const endpoint = hasPersonalPin ? '/api/auth/change-pin' : '/api/auth/setup-pin';
      const body = hasPersonalPin ? { currentPin, newPin } : { pin: newPin };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPinError(data.error ?? 'Gagal menyimpan PIN login pribadi.');
        return;
      }
      setPinModalOpen(false);
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      await syncFromCloud();
      pushToast({
        title: hasPersonalPin ? 'PIN login berhasil diubah' : 'PIN login pribadi aktif',
        description: 'Anda kini dapat masuk memakai Biometrik atau PIN 6 digit ini.',
        variant: 'success',
      });
    } catch {
      setPinError('Gagal menghubungi server.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleDisablePersonalPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setDisablePinError(null);
    if (disablePinInput.length !== 6) {
      setDisablePinError('Masukkan PIN pribadi 6 digit saat ini untuk konfirmasi.');
      return;
    }
    setPinBusy(true);
    try {
      const res = await fetch('/api/auth/setup-pin', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPin: disablePinInput }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDisablePinError(data.error ?? 'Gagal menonaktifkan PIN.');
        return;
      }
      setDisablePinModalOpen(false);
      setDisablePinInput('');
      await syncFromCloud();
      pushToast({ title: 'PIN login pribadi dinonaktifkan', variant: 'info' });
    } catch {
      setDisablePinError('Gagal menghubungi server.');
    } finally {
      setPinBusy(false);
    }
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

  // Spreadsheet Backup / Export / Import handlers
  const handleExportSpreadsheet = () => {
    const csv = exportTransactionsToSpreadsheetCSV(state);
    downloadFile(csv, `artha-spreadsheet-${getTodayYMD()}.csv`, 'text/csv;charset=utf-8;');
    pushToast({
      title: 'Spreadsheet (.csv) berhasil diunduh',
      description: 'Buka langsung di Google Sheets atau Microsoft Excel.',
      variant: 'success',
    });
  };

  const handleDownloadTemplate = () => {
    const csv = exportSpreadsheetTemplateCSV();
    downloadFile(csv, 'artha-template-spreadsheet.csv', 'text/csv;charset=utf-8;');
    pushToast({
      title: 'Template spreadsheet diunduh',
      description: 'Isi transaksi di Google Sheets / Excel lalu impor kembali.',
      variant: 'info',
    });
  };

  const handleCopyToGoogleSheets = async () => {
    const tsv = exportTransactionsToTSV(state);
    try {
      await navigator.clipboard.writeText(tsv);
      pushToast({
        title: 'Data disalin untuk Google Sheets',
        description: 'Tempel (Ctrl+V / Paste) pada sel A1 di Google Sheets.',
        variant: 'success',
      });
    } catch {
      pushToast({
        title: 'Gunakan Ekspor Spreadsheet (.csv)',
        description: 'Browser membatasi salin otomatis; silakan impor file .csv ke Google Sheets.',
        variant: 'info',
      });
    }
    const targetUrl =
      state.settings.spreadsheetUrl && isValidGoogleSheetsUrl(state.settings.spreadsheetUrl)
        ? state.settings.spreadsheetUrl
        : 'https://sheets.new';
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  };

  const handleImportSpreadsheet = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      pushToast({
        title: 'File terlalu besar',
        description: 'Maksimal ukuran file spreadsheet adalah 5 MB.',
        variant: 'error',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = String(reader.result ?? '');
        const { transactions, skipped } = parseSpreadsheetTransactions(raw, state);
        if (transactions.length === 0) {
          pushToast({
            title: 'Tidak ada data valid ditemukan',
            description: 'Pastikan format kolom & nominal (> 0) sesuai template spreadsheet Artha.',
            variant: 'error',
          });
          return;
        }
        addTransactionsBulk(transactions);
        pushToast({
          title: `${transactions.length} transaksi diimpor dari spreadsheet`,
          description: skipped > 0 ? `${skipped} baris dilewati.` : 'Saldo dompet telah diperbarui.',
          variant: 'success',
        });
      } catch {
        pushToast({
          title: 'Gagal membaca file spreadsheet',
          description: 'Pastikan file berformat CSV atau TSV yang valid.',
          variant: 'error',
        });
      }
    };
    reader.readAsText(file);
  };

  const handleSaveSheetUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = currentSheetUrlValue.trim();
    if (!isValidGoogleSheetsUrl(trimmed)) {
      setSheetUrlError('Gunakan tautan resmi Google Sheets (https://docs.google.com/spreadsheets/...).');
      return;
    }
    setSheetUrlError(null);
    updateSettings({ spreadsheetUrl: trimmed || undefined });
    setSheetUrlDraft(null);
    pushToast({
      title: trimmed ? 'Tautan Google Sheets disimpan' : 'Tautan Google Sheets dihapus',
      variant: 'success',
    });
  };

  const handleLogout = async () => {
    setConfirmLogoutOpen(false);
    if (cloudSession.cloudSyncAvailable) {
      await logoutCloudSession();
    } else {
      pushToast({
        title: 'Mode penyimpanan lokal aktif',
        description: 'Tidak ada sesi cloud aktif untuk dikeluarkan.',
        variant: 'info',
      });
    }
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

  const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 6);
  const linkedSheetValid =
    Boolean(state.settings.spreadsheetUrl) && isValidGoogleSheetsUrl(state.settings.spreadsheetUrl ?? '');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)', maxWidth: 680 }}>
      {/* Security: Passkeys (Fingerprint / Face ID) & Personal PIN */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="kpi-icon-box" style={{ width: 34, height: 34 }}>
              <Fingerprint size={19} weight="duotone" aria-hidden="true" />
            </div>
            <div>
              <h2 className="card-title">Keamanan Login Pribadi</h2>
              <p className="card-description">
                Masuk cepat menggunakan Sidik Jari / Face ID atau PIN 6 digit pribadi.
              </p>
            </div>
          </div>
        </div>

        {/* Cloud Sync Banner */}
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
                  ? 'Sinkronisasi Cloud Aktif (Sesi 90 Hari)'
                  : 'Mode Penyimpanan Lokal Perangkat'}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                {cloudSession.cloudSyncAvailable
                  ? `Terhubung sebagai ${cloudSession.user?.name ?? activeMember?.name ?? 'Pengguna'} · Data otomatis sinkron.`
                  : 'Fitur Biometrik & PIN Login pribadi aktif otomatis pada URL live.'}
              </div>
            </div>
          </div>
          {cloudSession.cloudSyncAvailable && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void syncFromCloud()}>
              Sinkronkan
            </button>
          )}
        </div>

        {cloudSession.cloudSyncAvailable && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!passkeySupported || passkeyBusy}
                onClick={() => void handleRegisterPasskey()}
              >
                <Fingerprint size={16} weight="duotone" aria-hidden="true" />
                {passkeyBusy ? 'Mendaftarkan...' : 'Aktifkan Sidik Jari / Face ID'}
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setPinError(null);
                  setCurrentPin('');
                  setNewPin('');
                  setConfirmNewPin('');
                  setPinModalOpen(true);
                }}
              >
                <Key size={15} weight="duotone" aria-hidden="true" />
                {hasPersonalPin ? 'Ubah PIN 6 Digit' : 'Aktifkan PIN 6 Digit'}
              </button>

              {hasPersonalPin && (
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  disabled={pinBusy}
                  onClick={() => {
                    setDisablePinError(null);
                    setDisablePinInput('');
                    setDisablePinModalOpen(true);
                  }}
                >
                  Nonaktifkan PIN
                </button>
              )}
            </div>

            {!passkeySupported && (
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Perangkat atau browser saat ini belum mendukung biometrik; login tetap bisa memakai email, Google, atau PIN pribadi.
              </p>
            )}

            {cloudSession.passkeys.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Perangkat Sidik Jari / Face ID Terdaftar ({cloudSession.passkeys.length})
                </div>
                <ul style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {cloudSession.passkeys.map((pk) => (
                    <li
                      key={pk.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-subtle)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{pk.deviceName}</div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                          Profil: {pk.memberName}
                          {pk.lastUsedAt
                            ? ` · Terakhir dipakai ${new Date(pk.lastUsedAt).toLocaleDateString('id-ID')}`
                            : ' · Baru didaftarkan'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-icon-sm"
                        onClick={() => void handleDeletePasskey(pk.id)}
                        aria-label={`Hapus passkey ${pk.deviceName}`}
                      >
                        <Trash size={15} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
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
              placeholder="Nama kategori baru (mis. Sekolah Anak, Zakat)"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              aria-invalid={catSubmitted && !catName.trim() ? 'true' : 'false'}
              aria-describedby={catSubmitted && !catName.trim() ? 'new-cat-err' : undefined}
            />
            <div id="new-cat-err" className="error-msg">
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

      {/* Compact Spreadsheet Backup & Sync Section */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              className="kpi-icon-box"
              style={{ width: 34, height: 34, background: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)' }}
            >
              <Table size={19} weight="duotone" aria-hidden="true" />
            </div>
            <div>
              <h2 className="card-title">Backup & Spreadsheet</h2>
              <p className="card-description">
                Ekspor, impor, atau salin pembukuan langsung ke Google Sheets & Excel.
              </p>
            </div>
          </div>
        </div>

        <div className="spreadsheet-menu-compact">
          <div className="spreadsheet-actions-grid">
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportSpreadsheet}>
              <DownloadSimple size={15} weight="bold" aria-hidden="true" />
              Ekspor (.csv)
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => spreadsheetInputRef.current?.click()}
            >
              <UploadSimple size={15} weight="bold" aria-hidden="true" />
              Impor (.csv)
            </button>
            <input
              ref={spreadsheetInputRef}
              type="file"
              accept=".csv,.tsv,text/csv,text/tab-separated-values"
              className="visually-hidden"
              onChange={handleImportSpreadsheet}
            />

            <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleCopyToGoogleSheets()}>
              <ArrowSquareOut size={15} weight="bold" aria-hidden="true" />
              Google Sheets
            </button>

            <button type="button" className="btn btn-ghost btn-sm" onClick={handleDownloadTemplate}>
              <FileCsv size={15} weight="duotone" aria-hidden="true" />
              Template (.csv)
            </button>
          </div>

          {/* Optional Linked Google Sheets URL */}
          <form onSubmit={handleSaveSheetUrl} className="spreadsheet-link-form" noValidate>
            <label htmlFor="linked-sheet-url" className="field-label" style={{ fontSize: '0.78rem' }}>
              Tautan Google Sheets <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional)</span>
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <input
                id="linked-sheet-url"
                type="url"
                className="input"
                style={{ flex: '1 1 200px', minHeight: 36, fontSize: '0.8rem' }}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                value={currentSheetUrlValue}
                onChange={(e) => {
                  setSheetUrlDraft(e.target.value);
                  if (sheetUrlError) setSheetUrlError(null);
                }}
              />
              <button type="submit" className="btn btn-secondary btn-sm">
                <LinkSimple size={14} weight="bold" aria-hidden="true" />
                Simpan
              </button>
              {linkedSheetValid && (
                <a
                  href={state.settings.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  <ArrowSquareOut size={14} weight="bold" aria-hidden="true" />
                  Buka
                </a>
              )}
            </div>
            {sheetUrlError && (
              <div style={{ fontSize: '0.75rem', color: 'var(--accent-rose)', marginTop: 2 }}>
                {sheetUrlError}
              </div>
            )}
          </form>

          <div
            style={{
              marginTop: 'var(--space-2)',
              paddingTop: 'var(--space-3)',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <button
              type="button"
              className="btn btn-danger-ghost btn-sm"
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash size={15} weight="bold" aria-hidden="true" />
              Mulai dari Nol (Kosongkan Data)
            </button>
          </div>
        </div>
      </section>

      {/* Red Logout Button at the very bottom of Settings */}
      <div style={{ paddingTop: 'var(--space-2)' }}>
        <button
          type="button"
          className="btn btn-danger"
          style={{ width: '100%' }}
          onClick={() => setConfirmLogoutOpen(true)}
        >
          <SignOut size={17} weight="bold" aria-hidden="true" />
          Keluar dari Akun
        </button>
      </div>

      {/* Personal Login PIN Modal */}
      <ModalDialog
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title={hasPersonalPin ? 'Ubah PIN Login Pribadi' : 'Aktifkan PIN Login 6 Digit'}
        size="sm"
      >
        <form onSubmit={(e) => void handleSavePersonalPin(e)} noValidate>
          <div className="dialog-body form-grid">
            {hasPersonalPin && (
              <div className="field">
                <label htmlFor="pin-curr" className="field-label">
                  PIN Saat Ini
                </label>
                <input
                  id="pin-curr"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  className="input mono-num"
                  style={{ letterSpacing: '0.35em', textAlign: 'center', fontWeight: 700 }}
                  placeholder="••••••"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(digitsOnly(e.target.value))}
                />
              </div>
            )}
            <div className="field">
              <label htmlFor="pin-new" className="field-label">
                {hasPersonalPin ? 'PIN Baru (6 Digit)' : 'Buat PIN Login (6 Digit)'}
              </label>
              <input
                id="pin-new"
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                className="input mono-num"
                style={{ letterSpacing: '0.35em', textAlign: 'center', fontWeight: 700 }}
                placeholder="••••••"
                value={newPin}
                onChange={(e) => setNewPin(digitsOnly(e.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="pin-new-confirm" className="field-label">
                Ulangi PIN
              </label>
              <input
                id="pin-new-confirm"
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                className="input mono-num"
                style={{ letterSpacing: '0.35em', textAlign: 'center', fontWeight: 700 }}
                placeholder="••••••"
                value={confirmNewPin}
                onChange={(e) => setConfirmNewPin(digitsOnly(e.target.value))}
              />
            </div>
            {pinError && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-rose-soft)',
                  color: 'var(--accent-rose)',
                  fontSize: '0.8rem',
                }}
              >
                <WarningCircle size={15} weight="fill" aria-hidden="true" />
                <span>{pinError}</span>
              </div>
            )}
          </div>
          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setPinModalOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={pinBusy}>
              {pinBusy ? 'Menyimpan...' : 'Simpan PIN'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Disable Personal PIN Confirmation Modal (AF-04) */}
      <ModalDialog
        open={disablePinModalOpen}
        onClose={() => setDisablePinModalOpen(false)}
        title="Nonaktifkan PIN Login?"
        size="sm"
      >
        <form onSubmit={(e) => void handleDisablePersonalPin(e)} noValidate>
          <div className="dialog-body form-grid">
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Masukkan PIN pribadi 6 digit Anda saat ini untuk mengonfirmasi penonaktifan PIN.
            </p>
            <div className="field">
              <label htmlFor="pin-disable-curr" className="field-label">
                PIN Saat Ini
              </label>
              <input
                id="pin-disable-curr"
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                className="input mono-num"
                style={{ letterSpacing: '0.35em', textAlign: 'center', fontWeight: 700 }}
                placeholder="••••••"
                value={disablePinInput}
                onChange={(e) => setDisablePinInput(digitsOnly(e.target.value))}
              />
            </div>
            {disablePinError && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-rose-soft)',
                  color: 'var(--accent-rose)',
                  fontSize: '0.8rem',
                }}
              >
                <WarningCircle size={15} weight="fill" aria-hidden="true" />
                <span>{disablePinError}</span>
              </div>
            )}
          </div>
          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setDisablePinModalOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-danger" disabled={pinBusy || disablePinInput.length !== 6}>
              {pinBusy ? 'Menonaktifkan...' : 'Nonaktifkan PIN'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={clearAllData}
        title="Kosongkan Semua Data?"
        message="Semua transaksi, anggaran, target, dan jadwal rutin keluarga akan dihapus permanen. Pastikan Anda sudah mengekspor spreadsheet terlebih dahulu."
        confirmLabel="Kosongkan Data"
        danger
      />

      <ConfirmDialog
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={() => void handleLogout()}
        title="Keluar dari Akun?"
        message="Sesi login Anda di perangkat ini akan diakhiri dan aplikasi akan dikunci kembali."
        confirmLabel="Ya, Keluar"
        danger
      />
    </div>
  );
}
