import React, { useEffect, useState } from 'react';
import {
  EnvelopeSimple,
  Eye,
  EyeSlash,
  Fingerprint,
  LinkSimple,
  LockKey,
  ShieldCheck,
  SignIn,
  UserPlus,
  WarningCircle,
} from '@phosphor-icons/react';
import { detectPasskeySupport, loginWithPasskey } from '../utils/passkey';

interface FamilyAuthGateProps {
  pinConfigured: boolean;
  hasUsers: boolean;
  hasPasskeys: boolean;
  onAuthenticated: () => Promise<void>;
}

type AuthMode = 'login' | 'register' | 'pin';

export function FamilyAuthGate({
  pinConfigured,
  hasUsers,
  hasPasskeys,
  onAuthenticated,
}: FamilyAuthGateProps) {
  const [mode, setMode] = useState<AuthMode>(() => {
    if (!hasUsers && !pinConfigured) return 'register';
    return 'login';
  });

  // Email Login / Register state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showInviteInput, setShowInviteInput] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Legacy PIN state
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passkeySupported, setPasskeySupported] = useState(false);

  useEffect(() => {
    let active = true;
    void detectPasskeySupport().then((res) => {
      if (active) setPasskeySupported(res.supported);
    });
    return () => {
      active = false;
    };
  }, []);

  const sanitizeDigits = (val: string) => val.replace(/\D/g, '').slice(0, 6);
  const sanitizeInviteCode = (val: string) =>
    val.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Masukkan alamat email Anda.');
      return;
    }
    if (!password) {
      setError('Masukkan kata sandi Anda.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/login-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Email atau kata sandi tidak cocok.');
        return;
      }
      await onAuthenticated();
    } catch {
      setError('Gagal terhubung ke server. Periksa koneksi internet Anda.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!email.trim()) {
      setError('Masukkan alamat email yang valid.');
      return;
    }
    if (password.length < 8) {
      setError('Kata sandi minimal 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak sama.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          inviteCode: showInviteInput && inviteCode.trim() ? inviteCode.trim() : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Gagal membuat akun baru.');
        return;
      }
      await onAuthenticated();
    } catch {
      setError('Gagal terhubung ke server. Periksa koneksi internet Anda.');
    } finally {
      setBusy(false);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (pin.length !== 6) {
      setError('PIN harus terdiri dari tepat 6 digit angka.');
      return;
    }

    if (!pinConfigured) {
      if (pin !== confirmPin) {
        setError('Konfirmasi PIN tidak sama. Periksa kembali 6 digit PIN Anda.');
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/auth/setup-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setError(data.error ?? 'Gagal menyimpan PIN keluarga.');
          return;
        }
        await onAuthenticated();
      } catch {
        setError('Gagal terhubung ke server. Periksa koneksi internet Anda.');
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/login-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'PIN tidak cocok.');
        setPin('');
        return;
      }
      await onAuthenticated();
    } catch {
      setError('Gagal terhubung ke server. Coba lagi sebentar.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      const result = await loginWithPasskey();
      if (!result.ok) {
        if (!result.cancelled) setError(result.error);
        return;
      }
      await onAuthenticated();
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: 'var(--space-6)',
      }}
    >
      <section
        className="card"
        style={{
          maxWidth: 440,
          width: '100%',
          padding: 'var(--space-8) var(--space-6)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-5)',
        }}
      >
        {/* Brand Header */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 12,
          }}
        >
          <div className="brand-mark" style={{ width: 48, height: 48, borderRadius: 14 }} aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path
                d="M4.5 19.5L10.8 4.5H13.4L19.5 19.5H16.2L14.8 16H9.2L7.8 19.5H4.5ZM10.2 13.4H13.8L12 8.7L10.2 13.4Z"
                fill="currentColor"
              />
            </svg>
            <span className="brand-mark-dot" style={{ top: 8, right: 8, width: 7, height: 7 }} />
          </div>
          <div>
            <h1 id="auth-gate-title" style={{ fontSize: '1.3rem', fontWeight: 800, letterSpacing: '-0.025em' }}>
              {mode === 'register'
                ? 'Buat Akun Artha'
                : mode === 'pin'
                  ? pinConfigured
                    ? 'Masuk dengan PIN Keluarga'
                    : 'Buat PIN Keluarga'
                  : 'Masuk ke Artha'}
            </h1>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.55 }}>
              {mode === 'register'
                ? 'Daftar menggunakan email. Anda bisa menyambungkan akun dengan pasangan agar pembukuan jadi satu.'
                : mode === 'pin'
                  ? 'Gunakan PIN 6 digit keluarga Anda untuk membuka pembukuan bersama.'
                  : 'Gunakan email & kata sandi Anda. Akun suami/istri dapat disambungkan dalam satu pembukuan.'}
            </p>
          </div>
        </div>

        {/* Mode Switcher: Masuk / Daftar Akun */}
        {mode !== 'pin' && (
          <div
            role="tablist"
            aria-label="Pilih metode autentikasi"
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 4,
              padding: 4,
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-subtle)',
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'btn btn-secondary btn-sm' : 'btn btn-ghost btn-sm'}
              style={{
                justifyContent: 'center',
                minHeight: 36,
                background: mode === 'login' ? 'var(--bg-surface)' : 'transparent',
                boxShadow: mode === 'login' ? 'var(--shadow-sm)' : 'none',
                borderColor: mode === 'login' ? 'var(--border-subtle)' : 'transparent',
              }}
              onClick={() => switchMode('login')}
              disabled={busy}
            >
              <SignIn size={15} weight="bold" aria-hidden="true" />
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'btn btn-secondary btn-sm' : 'btn btn-ghost btn-sm'}
              style={{
                justifyContent: 'center',
                minHeight: 36,
                background: mode === 'register' ? 'var(--bg-surface)' : 'transparent',
                boxShadow: mode === 'register' ? 'var(--shadow-sm)' : 'none',
                borderColor: mode === 'register' ? 'var(--border-subtle)' : 'transparent',
              }}
              onClick={() => switchMode('register')}
              disabled={busy}
            >
              <UserPlus size={15} weight="bold" aria-hidden="true" />
              Daftar Akun
            </button>
          </div>
        )}

        {/* 1-Tap Passkey Button (when registered) */}
        {mode === 'login' && hasPasskeys && passkeySupported && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%', minHeight: 44, fontSize: '0.88rem' }}
              disabled={busy}
              onClick={() => void handlePasskeyLogin()}
            >
              <Fingerprint size={19} weight="duotone" aria-hidden="true" />
              {busy ? 'Memverifikasi...' : 'Masuk dengan Sidik Jari / Face ID'}
            </button>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: '0.74rem',
                color: 'var(--text-muted)',
              }}
            >
              <span style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
              <span>atau dengan email</span>
              <span style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
            </div>
          </div>
        )}

        {/* EMAIL LOGIN FORM */}
        {mode === 'login' && (
          <form onSubmit={(e) => void handleEmailLogin(e)} className="form-grid" noValidate>
            <div className="field">
              <label htmlFor="login-email" className="field-label">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoFocus
                required
                className="input"
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                disabled={busy}
              />
            </div>

            <div className="field">
              <label htmlFor="login-password" className="field-label">
                Kata Sandi
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  className="input"
                  style={{ paddingRight: 42 }}
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-sm"
                  style={{
                    position: 'absolute',
                    right: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                  }}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                >
                  {showPassword ? <EyeSlash size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-rose-soft)',
                  color: 'var(--accent-rose)',
                  fontSize: '0.82rem',
                  fontWeight: 500,
                }}
              >
                <WarningCircle size={17} weight="fill" style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 44 }}
              disabled={busy}
            >
              <EnvelopeSimple size={17} weight="duotone" aria-hidden="true" />
              {busy ? 'Memeriksa...' : 'Masuk dengan Email'}
            </button>
          </form>
        )}

        {/* EMAIL REGISTER FORM */}
        {mode === 'register' && (
          <form onSubmit={(e) => void handleEmailRegister(e)} className="form-grid" noValidate>
            <div className="field">
              <label htmlFor="reg-name" className="field-label">
                Nama Lengkap
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                autoFocus
                required
                className="input"
                placeholder="Contoh: Raka / Nadia"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                disabled={busy}
              />
            </div>

            <div className="field">
              <label htmlFor="reg-email" className="field-label">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                className="input"
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                disabled={busy}
              />
            </div>

            <div className="field">
              <label htmlFor="reg-password" className="field-label">
                Kata Sandi (Minimal 8 Karakter)
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  className="input"
                  style={{ paddingRight: 42 }}
                  placeholder="Buat kata sandi aman"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-sm"
                  style={{
                    position: 'absolute',
                    right: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                  }}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                >
                  {showPassword ? <EyeSlash size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor="reg-password-confirm" className="field-label">
                Ulangi Kata Sandi
              </label>
              <input
                id="reg-password-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                className="input"
                placeholder="Ketik ulang kata sandi"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError(null);
                }}
                disabled={busy}
              />
            </div>

            {/* Optional Invite Code for Joining Spouse/Partner Ledger */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ alignSelf: 'flex-start', paddingLeft: 0, color: 'var(--accent-primary)' }}
                onClick={() => setShowInviteInput((v) => !v)}
              >
                <LinkSimple size={15} weight="bold" aria-hidden="true" />
                {showInviteInput
                  ? 'Sembunyikan kode sambung pasangan'
                  : 'Punya kode sambung dari pasangan?'}
              </button>

              {showInviteInput && (
                <div className="field">
                  <label htmlFor="reg-invite-code" className="field-label">
                    Kode Sambung Keluarga (Opsional)
                  </label>
                  <input
                    id="reg-invite-code"
                    type="text"
                    className="input mono-num"
                    placeholder="ARTH-XXXXXX"
                    style={{ letterSpacing: '0.08em', fontWeight: 700, textTransform: 'uppercase' }}
                    value={inviteCode}
                    onChange={(e) => {
                      setInviteCode(sanitizeInviteCode(e.target.value));
                      if (error) setError(null);
                    }}
                    disabled={busy}
                  />
                  <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    Jika diisi, akun Anda langsung tersambung ke satu pembukuan dengan pasangan.
                  </span>
                </div>
              )}
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-rose-soft)',
                  color: 'var(--accent-rose)',
                  fontSize: '0.82rem',
                  fontWeight: 500,
                }}
              >
                <WarningCircle size={17} weight="fill" style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 44 }}
              disabled={busy}
            >
              <UserPlus size={17} weight="duotone" aria-hidden="true" />
              {busy
                ? 'Membuat akun...'
                : showInviteInput && inviteCode.trim()
                  ? 'Daftar & Sambungkan Buku'
                  : 'Buat Akun Baru'}
            </button>
          </form>
        )}

        {/* LEGACY 6-DIGIT PIN FORM */}
        {mode === 'pin' && (
          <form onSubmit={(e) => void handlePinSubmit(e)} className="form-grid" noValidate>
            <div className="field">
              <label htmlFor="family-pin" className="field-label">
                {pinConfigured ? 'PIN Keluarga (6 Digit)' : 'Buat PIN 6 Digit'}
              </label>
              <input
                id="family-pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoFocus
                autoComplete={pinConfigured ? 'current-password' : 'new-password'}
                aria-describedby="auth-gate-title"
                className="input mono-num"
                style={{
                  textAlign: 'center',
                  fontSize: '1.35rem',
                  letterSpacing: '0.45em',
                  fontWeight: 700,
                  minHeight: 48,
                }}
                placeholder="••••••"
                value={pin}
                onChange={(e) => {
                  setPin(sanitizeDigits(e.target.value));
                  if (error) setError(null);
                }}
                disabled={busy}
              />
            </div>

            {!pinConfigured && (
              <div className="field">
                <label htmlFor="family-pin-confirm" className="field-label">
                  Ulangi PIN 6 Digit
                </label>
                <input
                  id="family-pin-confirm"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  autoComplete="new-password"
                  className="input mono-num"
                  style={{
                    textAlign: 'center',
                    fontSize: '1.35rem',
                    letterSpacing: '0.45em',
                    fontWeight: 700,
                    minHeight: 48,
                  }}
                  placeholder="••••••"
                  value={confirmPin}
                  onChange={(e) => {
                    setConfirmPin(sanitizeDigits(e.target.value));
                    if (error) setError(null);
                  }}
                  disabled={busy}
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-rose-soft)',
                  color: 'var(--accent-rose)',
                  fontSize: '0.82rem',
                  fontWeight: 500,
                }}
              >
                <WarningCircle size={17} weight="fill" style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 44 }}
              disabled={busy || pin.length < 6 || (!pinConfigured && confirmPin.length < 6)}
            >
              <LockKey size={17} weight="duotone" aria-hidden="true" />
              {busy ? 'Memproses...' : pinConfigured ? 'Masuk dengan PIN' : 'Simpan PIN & Buka Artha'}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ justifyContent: 'center' }}
              onClick={() => switchMode('login')}
              disabled={busy}
            >
              Kembali ke login email
            </button>
          </form>
        )}

        {/* Legacy PIN switcher link */}
        {mode !== 'pin' && pinConfigured && (
          <div style={{ textAlign: 'center' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}
              onClick={() => switchMode('pin')}
              disabled={busy}
            >
              <LockKey size={14} weight="duotone" aria-hidden="true" />
              Masuk dengan PIN Keluarga 6 digit (lama)
            </button>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            fontSize: '0.74rem',
            color: 'var(--text-muted)',
          }}
        >
          <ShieldCheck size={15} weight="duotone" color="var(--accent-emerald)" aria-hidden="true" />
          <span>Data keuangan terenkripsi & tersinkron khusus keluarga</span>
        </div>
      </section>
    </main>
  );
}
