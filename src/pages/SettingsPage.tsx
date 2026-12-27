import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  CloudCheck,
  Copy,
  Desktop,
  DownloadSimple,
  EnvelopeSimple,
  EyeSlash,
  Fingerprint,
  Key,
  LinkBreak,
  LinkSimple,
  Moon,
  PencilSimple,
  Plus,
  ShieldCheck,
  SignOut,
  Sun,
  Trash,
  UploadSimple,
  UsersThree,
  WarningCircle,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { ColorSchemePreference, CurrencyCode, FamilyMember, FinanceState } from '../types/finance';
import { downloadFile, exportTransactionsToCSV, getTodayYMD } from '../utils/format';
import { detectPasskeySupport, registerDevicePasskey } from '../utils/passkey';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModalDialog } from '../components/ModalDialog';

const MEMBER_COLORS = ['#2563EB', '#0D9488', '#059669', '#D97706', '#E11D48', '#0284C7'];

export function SettingsPage() {
  const {
    state,
    cloudSession,
    syncFromCloud,
    logoutCloudSession,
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

  // Passkey & PIN security state
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  // Family email linking state
  const [connectCode, setConnectCode] = useState('');
  const [connectError, setConnectError] = useState<string | null>(null);
  const [connectBusy, setConnectBusy] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const [confirmConnectOpen, setConfirmConnectOpen] = useState(false);
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);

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
        promotion: false, // Management flow allows platform & external keys per Modern Web Guidance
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

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    if (currentPin.length !== 6 || newPin.length !== 6) {
      setPinError('PIN lama dan PIN baru wajib berupa 6 digit angka.');
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinError('Konfirmasi PIN baru tidak cocok.');
      return;
    }
    setPinBusy(true);
    try {
      const res = await fetch('/api/auth/change-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPin, newPin }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPinError(data.error ?? 'Gagal mengubah PIN.');
        return;
      }
      setPinModalOpen(false);
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      pushToast({ title: 'PIN Keluarga berhasil diperbarui', variant: 'success' });
    } catch {
      setPinError('Gagal menghubungi server.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleCopyInviteCode = async () => {
    const code = cloudSession.family?.inviteCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      pushToast({
        title: 'Kode sambung disalin',
        description: `Bagikan ${code} ke pasangan Anda agar pembukuan jadi satu.`,
        variant: 'success',
      });
    } catch {
      pushToast({
        title: 'Gagal menyalin otomatis',
        description: `Salin manual kode ini: ${code}`,
        variant: 'info',
      });
    }
  };

  const handleRegenerateCode = async () => {
    setRegenBusy(true);
    try {
      const res = await fetch('/api/family/regenerate-code', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { error?: string; inviteCode?: string };
      if (!res.ok) {
        pushToast({
          title: 'Gagal memperbarui kode',
          description: data.error ?? 'Coba lagi sebentar.',
          variant: 'error',
        });
        return;
      }
      await syncFromCloud();
      pushToast({
        title: 'Kode sambung diperbarui',
        description: `Kode baru: ${data.inviteCode ?? ''}`,
        variant: 'success',
      });
    } catch {
      pushToast({ title: 'Gagal menghubungi server', variant: 'error' });
    } finally {
      setRegenBusy(false);
    }
  };

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setConnectError(null);
    const cleaned = connectCode.trim().toUpperCase();
    if (cleaned.length < 6) {
      setConnectError('Masukkan kode sambung keluarga yang valid (contoh: ARTH-XXXXXX).');
      return;
    }
    if (cloudSession.family?.inviteCode && cleaned === cloudSession.family.inviteCode.toUpperCase()) {
      setConnectError('Kode ini milik pembukuan Anda sendiri.');
      return;
    }
    setConfirmConnectOpen(true);
  };

  const executeConnectFamily = async () => {
    setConfirmConnectOpen(false);
    setConnectBusy(true);
    setConnectError(null);
    try {
      const res = await fetch('/api/family/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode: connectCode.trim().toUpperCase() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        family?: { name?: string };
      };
      if (!res.ok) {
        setConnectError(data.error ?? 'Gagal menyambungkan akun.');
        return;
      }
      setConnectCode('');
      await syncFromCloud();
      pushToast({
        title: 'Akun berhasil tersambung!',
        description: `Sekarang Anda berbagi satu pembukuan dengan ${data.family?.name ?? 'pasangan Anda'}.`,
        variant: 'success',
      });
    } catch {
      setConnectError('Gagal menghubungi server. Periksa koneksi internet Anda.');
    } finally {
      setConnectBusy(false);
    }
  };

  const executeDisconnectFamily = async () => {
    setConfirmDisconnectOpen(false);
    setConnectBusy(true);
    try {
      const res = await fetch('/api/family/disconnect', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        pushToast({
          title: 'Gagal memisahkan pembukuan',
          description: data.error ?? 'Coba lagi sebentar.',
          variant: 'error',
        });
        return;
      }
      await syncFromCloud();
      pushToast({
        title: 'Pembukuan dipisahkan',
        description: 'Akun Anda kini menggunakan buku keuangan terpisah.',
        variant: 'info',
      });
    } catch {
      pushToast({ title: 'Gagal menghubungi server', variant: 'error' });
    } finally {
      setConnectBusy(false);
    }
  };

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

  const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 6);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)', maxWidth: 880 }}>
      {/* Connected Email Account & Shared Bookkeeping */}
      {cloudSession.cloudSyncAvailable && cloudSession.user && cloudSession.family && (
        <section className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                className="kpi-icon-box"
                style={{ width: 34, height: 34, background: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
              >
                <LinkSimple size={19} weight="duotone" aria-hidden="true" />
              </div>
              <div>
                <h2 className="card-title">Akun Email & Pembukuan Bersama</h2>
                <p className="card-description">
                  Sambungkan akun email Anda dan pasangan agar seluruh transaksi, dompet, dan laporan menjadi satu pembukuan.
                </p>
              </div>
            </div>
            <span className="badge badge-emerald">
              <EnvelopeSimple size={12} weight="fill" aria-hidden="true" />
              {cloudSession.user.role === 'owner' ? 'Pemilik Buku' : 'Tersambung'}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {/* Current Logged-in Account + Invite Code Box */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: 'var(--space-3)',
              }}
            >
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                  Akun Anda Saat Ini
                </div>
                <div style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {cloudSession.user.name}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                  {cloudSession.user.email}
                </div>
                <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Buku aktif: <strong style={{ color: 'var(--text-primary)' }}>{cloudSession.family.name}</strong>
                </div>
              </div>

              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                    Kode Sambung Pasangan
                  </div>
                  <div
                    className="mono-num"
                    style={{
                      fontSize: '1.25rem',
                      fontWeight: 800,
                      letterSpacing: '0.1em',
                      color: 'var(--accent-primary)',
                      marginTop: 2,
                    }}
                  >
                    {cloudSession.family.inviteCode}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    Bagikan kode ini ke pasangan saat daftar atau di menu Pengaturan mereka.
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void handleCopyInviteCode()}
                  >
                    <Copy size={14} weight="bold" aria-hidden="true" />
                    Salin Kode
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={regenBusy}
                    onClick={() => void handleRegenerateCode()}
                  >
                    <ArrowsClockwise size={14} weight="bold" aria-hidden="true" />
                    {regenBusy ? 'Memperbarui...' : 'Buat Ulang'}
                  </button>
                </div>
              </div>
            </div>

            {/* List of Connected Email Accounts */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Akun Email yang Berbagi Pembukuan Ini ({cloudSession.family.connectedAccounts.length})
              </div>
              <ul style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {cloudSession.family.connectedAccounts.map((acc) => {
                  const isMe = acc.id === cloudSession.user?.id;
                  return (
                    <li
                      key={acc.id}
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-subtle)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                          {acc.name}{' '}
                          {isMe && (
                            <span style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                              (Anda)
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{acc.email}</div>
                      </div>
                      <span className={acc.role === 'owner' ? 'badge badge-emerald' : 'badge'}>
                        {acc.role === 'owner' ? 'Pemilik' : 'Anggota'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Connect to Partner's Ledger Form */}
            <form
              onSubmit={handleConnectSubmit}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                paddingTop: 'var(--space-3)',
                borderTop: '1px solid var(--border-subtle)',
              }}
              noValidate
            >
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Gabung ke Pembukuan Pasangan
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Sudah punya akun sendiri dan ingin menggabungkan pembukuan dengan pasangan? Masukkan kode sambung mereka di bawah.
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <input
                  id="connect-invite-code"
                  type="text"
                  className="input mono-num"
                  placeholder="ARTH-XXXXXX"
                  aria-label="Kode sambung keluarga pasangan"
                  style={{
                    maxWidth: 220,
                    letterSpacing: '0.08em',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                  }}
                  value={connectCode}
                  onChange={(e) => {
                    setConnectCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12));
                    if (connectError) setConnectError(null);
                  }}
                  disabled={connectBusy}
                />
                <button
                  type="submit"
                  className="btn btn-secondary btn-sm"
                  style={{ minHeight: 38 }}
                  disabled={connectBusy || connectCode.trim().length < 6}
                >
                  <LinkSimple size={15} weight="bold" aria-hidden="true" />
                  {connectBusy ? 'Menyambungkan...' : 'Sambungkan Akun'}
                </button>
                {cloudSession.family.connectedAccounts.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    style={{ marginLeft: 'auto' }}
                    disabled={connectBusy}
                    onClick={() => setConfirmDisconnectOpen(true)}
                  >
                    <LinkBreak size={15} weight="bold" aria-hidden="true" />
                    Pisahkan Buku Saya
                  </button>
                )}
              </div>

              {connectError && (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '9px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--accent-rose-soft)',
                    color: 'var(--accent-rose)',
                    fontSize: '0.8rem',
                    fontWeight: 500,
                  }}
                >
                  <WarningCircle size={16} weight="fill" style={{ flexShrink: 0 }} aria-hidden="true" />
                  <span>{connectError}</span>
                </div>
              )}
            </form>
          </div>
        </section>
      )}

      {/* Security: Passkeys (Fingerprint / Face ID) & Family PIN */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="kpi-icon-box" style={{ width: 34, height: 34 }}>
              <Fingerprint size={19} weight="duotone" aria-hidden="true" />
            </div>
            <div>
              <h2 className="card-title">Keamanan, PIN & Sidik Jari (Passkey)</h2>
              <p className="card-description">
                Masuk 1 sentuhan dengan Sidik Jari / Face ID di HP dan sesi otomatis aktif 90 hari.
              </p>
            </div>
          </div>
          {cloudSession.cloudSyncAvailable && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void logoutCloudSession()}
            >
              <SignOut size={15} weight="bold" aria-hidden="true" />
              Keluar
            </button>
          )}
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
                  ? 'Sinkronisasi Cloud Keluarga Aktif (Sesi 90 Hari)'
                  : 'Mode Penyimpanan Lokal Perangkat'}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                {cloudSession.cloudSyncAvailable
                  ? `Terhubung sebagai ${activeMember?.name ?? 'Keluarga'} · Data otomatis sinkron ke semua HP keluarga.`
                  : 'Fitur PIN Keluarga & Passkey Sidik Jari aktif otomatis pada URL live.'}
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
                {passkeyBusy
                  ? 'Mendaftarkan...'
                  : `Aktifkan Sidik Jari / Face ID (${activeMember?.name ?? 'Saya'})`}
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
                Ubah PIN Keluarga 6 Digit
              </button>
            </div>

            {!passkeySupported && (
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Perangkat atau browser saat ini belum mendukung Passkey biometrik; login tetap bisa memakai PIN 6 digit.
              </p>
            )}

            {/* Registered Passkeys List */}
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

      {/* Family Members Section */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="kpi-icon-box" style={{ width: 34, height: 34 }}>
              <UsersThree size={18} weight="duotone" aria-hidden="true" />
            </div>
            <div>
              <h2 className="card-title">Anggota Keluarga & Sumber Dana</h2>
              <p className="card-description">
                Kelola daftar anggota pemilik dompet dalam satu pembukuan keluarga bersama.
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAddMember}>
            <Plus size={14} weight="bold" aria-hidden="true" />
            Tambah Anggota
          </button>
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
                    {m.email ? m.email : m.isSharedPool ? 'Dana bersama seluruh anggota' : 'Profil sumber dana'}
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

      {/* Change PIN Modal */}
      <ModalDialog
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title="Ubah PIN Keluarga 6 Digit"
        size="sm"
      >
        <form onSubmit={(e) => void handleChangePin(e)} noValidate>
          <div className="dialog-body form-grid">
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
            <div className="field">
              <label htmlFor="pin-new" className="field-label">
                PIN Baru (6 Digit)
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
                Ulangi PIN Baru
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
              {pinBusy ? 'Menyimpan...' : 'Simpan PIN Baru'}
            </button>
          </div>
        </form>
      </ModalDialog>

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
                Email <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opsional)</span>
              </label>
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

      <ConfirmDialog
        open={confirmConnectOpen}
        onClose={() => setConfirmConnectOpen(false)}
        onConfirm={() => void executeConnectFamily()}
        title="Sambungkan ke Pembukuan Pasangan?"
        message={`Akun Anda akan beralih ke pembukuan bersama dengan kode ${connectCode.trim().toUpperCase()}. Setelah tersambung, Anda dan pasangan akan melihat & mencatat pada satu buku yang sama.`}
        confirmLabel="Ya, Sambungkan"
      />

      <ConfirmDialog
        open={confirmDisconnectOpen}
        onClose={() => setConfirmDisconnectOpen(false)}
        onConfirm={() => void executeDisconnectFamily()}
        title="Pisahkan dari Pembukuan Bersama?"
        message="Akun Anda akan keluar dari pembukuan bersama ini dan memulai buku keuangan terpisah. Data pembukuan bersama pasangan Anda tetap aman."
        confirmLabel="Pisahkan Buku"
        danger
      />
    </div>
  );
}
