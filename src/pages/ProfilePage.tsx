import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  Camera,
  CaretRight,
  CloudCheck,
  Copy,
  DeviceMobile,
  EnvelopeSimple,
  GearSix,
  LinkBreak,
  LinkSimple,
  PencilSimple,
  Plus,
  Receipt,
  ShieldCheck,
  Trash,
  UsersThree,
  Wallet,
  WarningCircle,
} from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';
import type { FamilyMember, NavSection } from '../types/finance';
import { compressImageToDataUrl } from '../utils/image';
import { getSharedMemberIds } from '../utils/sharedKas';
import {
  canPromptInstall,
  isIosDevice,
  isRunningStandalone,
  subscribePwaPrompt,
  triggerPwaInstall,
} from '../utils/pwa';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModalDialog } from '../components/ModalDialog';
import { UserAvatar } from '../components/UserAvatar';

const MEMBER_COLORS = ['#3F6F7D', '#0D9488', '#059669', '#D97706', '#E11D48', '#0284C7'];

interface ProfilePageProps {
  onNavigate: (section: NavSection) => void;
}

export function ProfilePage({ onNavigate }: ProfilePageProps) {
  const {
    state,
    cloudSession,
    syncFromCloud,
    updateUserAvatar,
    addMember,
    updateMember,
    deleteMember,
    pushToast,
  } = useFinance();

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const memberAvatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);

  // PWA install prompt state
  const [pwaInstallable, setPwaInstallable] = useState(() => canPromptInstall());
  const [standalone] = useState(() => isRunningStandalone());
  const [iosDevice] = useState(() => isIosDevice());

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
  const [memAvatar, setMemAvatar] = useState<string | undefined>(undefined);
  const [memSubmitted, setMemSubmitted] = useState(false);
  const [confirmDeleteMember, setConfirmDeleteMember] = useState<FamilyMember | null>(null);

  useEffect(() => {
    return subscribePwaPrompt(() => {
      setPwaInstallable(canPromptInstall());
    });
  }, []);

  const activeMember =
    state.members.find((m) => m.id === state.settings.activeMemberId) ?? state.members[0];

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 256, 0.82);
      await updateUserAvatar(dataUrl);
    } catch {
      pushToast({ title: 'Gagal memproses foto profil', variant: 'error' });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleMemberAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 256, 0.82);
      setMemAvatar(dataUrl);
    } catch {
      pushToast({ title: 'Gagal memproses foto anggota', variant: 'error' });
    }
  };

  const handleInstallPwa = async () => {
    const outcome = await triggerPwaInstall();
    if (outcome === 'accepted') {
      pushToast({
        title: 'Artha dipasang ke perangkat',
        description: 'Buka Artha langsung dari layar utama seperti aplikasi native.',
        variant: 'success',
      });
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
      const res = await fetch('/api/family/regenerate-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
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
      const res = await fetch('/api/family/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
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
    setMemAvatar(undefined);
    setMemSubmitted(false);
    setMemberModalOpen(true);
  };

  const openEditMember = (m: FamilyMember) => {
    setEditingMember(m);
    setMemName(m.name);
    setMemRole(m.roleLabel);
    setMemEmail(m.email ?? '');
    setMemColor(m.color);
    setMemAvatar(m.avatarUrl);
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
      avatarUrl: memAvatar,
    };
    if (editingMember) {
      updateMember(editingMember.id, payload);
    } else {
      addMember(payload);
    }
    setMemberModalOpen(false);
  };

  const displayName = cloudSession.user?.name ?? activeMember?.name ?? 'Profil Saya';
  const displayEmail = cloudSession.user?.email ?? activeMember?.email ?? 'Mode penyimpanan lokal';
  const displayAvatar = cloudSession.user?.avatarUrl ?? activeMember?.avatarUrl;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)', maxWidth: 720 }}>
      {/* Main Profile Identity Card */}
      <section className="card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
            <UserAvatar
              name={displayName}
              avatarUrl={displayAvatar}
              color={activeMember?.color ?? '#3F6F7D'}
              size={68}
              rounded="squircle"
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 className="card-title" style={{ fontSize: '1.15rem' }}>
                  {displayName}
                </h2>
                <span className="badge badge-emerald">
                  {cloudSession.user?.role === 'owner'
                    ? 'Pemilik Buku'
                    : activeMember?.roleLabel ?? 'Pengguna'}
                </span>
              </div>
              <p className="card-description" style={{ marginTop: 3, wordBreak: 'break-all' }}>
                {displayEmail}
              </p>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: 6,
                  fontSize: '0.74rem',
                  color: 'var(--text-muted)',
                }}
              >
                {cloudSession.cloudSyncAvailable ? (
                  <>
                    <CloudCheck size={14} weight="fill" color="var(--accent-emerald)" aria-hidden="true" />
                    <span>Buku aktif: {cloudSession.family?.name ?? state.settings.familyName}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={14} weight="duotone" aria-hidden="true" />
                    <span>Buku lokal: {state.settings.familyName}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="visually-hidden"
              onChange={(e) => void handleAvatarUpload(e)}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={avatarBusy}
              onClick={() => avatarInputRef.current?.click()}
            >
              <Camera size={15} weight="duotone" aria-hidden="true" />
              {avatarBusy ? 'Menyimpan...' : 'Ubah Foto'}
            </button>
            {displayAvatar && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                disabled={avatarBusy}
                onClick={() => void updateUserAvatar(null)}
              >
                Hapus Foto
              </button>
            )}
          </div>
        </div>

        {/* Compact Profile Stats */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 'var(--space-3)',
            marginTop: 'var(--space-5)',
            paddingTop: 'var(--space-4)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 600 }}>
              <Wallet size={14} weight="duotone" aria-hidden="true" />
              <span>Dompet</span>
            </div>
            <div className="mono-num" style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: 2 }}>
              {state.accounts.length}
            </div>
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 600 }}>
              <Receipt size={14} weight="duotone" aria-hidden="true" />
              <span>Transaksi</span>
            </div>
            <div className="mono-num" style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: 2 }}>
              {state.transactions.length}
            </div>
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 600 }}>
              <UsersThree size={14} weight="duotone" aria-hidden="true" />
              <span>Anggota</span>
            </div>
            <div className="mono-num" style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: 2 }}>
              {state.members.length}
            </div>
          </div>
        </div>
      </section>

      {/* Quick shortcut to Pengaturan */}
      <button
        type="button"
        className="card profile-settings-link"
        onClick={() => onNavigate('settings')}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          textAlign: 'start',
          width: '100%',
          padding: '14px 18px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <div
            className="kpi-icon-box"
            style={{ width: 38, height: 38, background: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
          >
            <GearSix size={20} weight="duotone" aria-hidden="true" />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
              Pengaturan Aplikasi
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Auto-Lock wajib, Ubah PIN, Daftar/Kelola Biometrik, tema, backup spreadsheet, dan keluar akun.
            </div>
          </div>
        </div>
        <CaretRight size={18} weight="bold" color="var(--text-muted)" aria-hidden="true" />
      </button>

      {/* Install as Web App (PWA) card when not yet installed */}
      {!standalone && (pwaInstallable || iosDevice) && (
        <section className="card" style={{ padding: '14px 18px' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: '1 1 220px' }}>
              <div
                className="kpi-icon-box"
                style={{ width: 36, height: 36, background: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)' }}
              >
                <DeviceMobile size={19} weight="duotone" aria-hidden="true" />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Pasang Artha sebagai Web App</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  {pwaInstallable
                    ? 'Akses cepat layar penuh langsung dari layar utama HP atau desktop.'
                    : 'Di Safari iOS, ketuk tombol Bagikan lalu pilih "Tambah ke Layar Utama".'}
                </div>
              </div>
            </div>
            {pwaInstallable && (
              <button
                type="button"
                className="btn btn-emerald btn-sm"
                onClick={() => void handleInstallPwa()}
              >
                Pasang Aplikasi
              </button>
            )}
          </div>
        </section>
      )}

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
            {/* Invite Code Box */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-subtle)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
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
                  Bagikan kode ini ke pasangan saat daftar atau di menu Profil mereka.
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
                {cloudSession.user.role === 'owner' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={regenBusy}
                    onClick={() => void handleRegenerateCode()}
                  >
                    <ArrowsClockwise size={14} weight="bold" aria-hidden="true" />
                    {regenBusy ? 'Memperbarui...' : 'Buat Ulang'}
                  </button>
                )}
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
                  Masukkan kode sambung pasangan Anda untuk bergabung ke satu pembukuan bersama.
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
                    maxWidth: 200,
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

      {/* Family Members Section */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="kpi-icon-box" style={{ width: 34, height: 34 }}>
              <UsersThree size={18} weight="duotone" aria-hidden="true" />
            </div>
            <div>
              <h2 className="card-title">Anggota Keluarga</h2>
              <p className="card-description">
                Kelola profil anggota keluarga yang tercatat di pembukuan ini.
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAddMember}>
            <Plus size={14} weight="bold" aria-hidden="true" />
            Tambah
          </button>
        </div>

        <ul style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(() => {
            const sharedMemberIds = getSharedMemberIds(state.members);
            return state.members.map((m) => {
              const ownedCount = state.accounts.filter((a) => a.ownerMemberId === m.id).length;
              const isSoleSharedMember =
                sharedMemberIds.has(m.id) && sharedMemberIds.size <= 1;
              return (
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
                    <UserAvatar name={m.name} avatarUrl={m.avatarUrl} color={m.color} size={36} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        {m.name}{' '}
                        <span className="badge badge-neutral" style={{ marginInlineStart: 6 }}>
                          {m.roleLabel}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        {m.email ? m.email : m.isSharedPool ? 'Dana bersama seluruh anggota' : `${ownedCount} rekening terhubung`}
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
                    {!isSoleSharedMember && (
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-icon-sm"
                        onClick={() => setConfirmDeleteMember(m)}
                        aria-label={`Hapus anggota ${m.name}`}
                      >
                        <Trash size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              );
            });
          })()}
        </ul>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <UserAvatar name={memName || 'A'} avatarUrl={memAvatar} color={memColor} size={52} />
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  ref={memberAvatarInputRef}
                  type="file"
                  accept="image/*"
                  className="visually-hidden"
                  onChange={(e) => void handleMemberAvatarUpload(e)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => memberAvatarInputRef.current?.click()}
                >
                  <Camera size={14} weight="duotone" aria-hidden="true" />
                  Pilih Foto
                </button>
                {memAvatar && (
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={() => setMemAvatar(undefined)}
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor="mem-name" className="field-label">
                Nama Anggota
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
                aria-describedby={memSubmitted && !memName.trim() ? 'mem-name-err' : undefined}
              />
              <div id="mem-name-err" className="error-msg">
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

      {/* Delete Member Modal */}
      <ModalDialog
        open={Boolean(confirmDeleteMember)}
        onClose={() => setConfirmDeleteMember(null)}
        title="Hapus Anggota Keluarga?"
        size="sm"
      >
        {confirmDeleteMember && (() => {
          const ownedCount = state.accounts.filter((a) => a.ownerMemberId === confirmDeleteMember.id).length;
          return (
            <div className="dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                {ownedCount > 0 ? (
                  <>
                    <strong>{confirmDeleteMember.name}</strong> saat ini masih memiliki{' '}
                    <strong>{ownedCount} rekening</strong>. Pilih cara menghapusnya:
                  </>
                ) : (
                  <>
                    Profil <strong>{confirmDeleteMember.name}</strong> akan dihapus dari daftar anggota keluarga.
                  </>
                )}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {ownedCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ width: '100%' }}
                    onClick={() => {
                      deleteMember(confirmDeleteMember.id, {
                        deleteOwnedAccounts: false,
                        reassignToMemberId: cloudSession.user?.memberId ?? state.settings.activeMemberId,
                      });
                      setConfirmDeleteMember(null);
                    }}
                  >
                    Hapus Anggota & Pindahkan Rekening ke Saya
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ width: '100%' }}
                  onClick={() => {
                    deleteMember(confirmDeleteMember.id, {
                      deleteOwnedAccounts: ownedCount > 0,
                    });
                    setConfirmDeleteMember(null);
                  }}
                >
                  {ownedCount > 0 ? 'Hapus Anggota & Rekeningnya' : 'Ya, Hapus Anggota'}
                </button>

                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmDeleteMember(null)}
                >
                  Batal
                </button>
              </div>
            </div>
          );
        })()}
      </ModalDialog>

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
