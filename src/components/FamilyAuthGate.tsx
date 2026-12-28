import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle,
  Circle,
  Eye,
  EyeSlash,
  Fingerprint,
  LinkSimple,
  List,
  LockKey,
  WarningCircle,
} from '@phosphor-icons/react';
import { detectPasskeySupport, loginWithPasskey } from '../utils/passkey';
import { completeFirebaseGoogleRedirect, signInWithFirebaseGoogle } from '../utils/firebaseAuth';
import { getRememberedUser } from '../context/FinanceContext';
import { WelcomeAuthArt } from './EditorialArt';
import { UserAvatar } from './UserAvatar';

interface FamilyAuthGateProps {
  hasUsers: boolean;
  hasPasskeys: boolean;
  googleClientId: string | null;
  offlineLocked?: boolean;
  onAuthenticated: () => Promise<void>;
}

interface PendingGoogleLink {
  credential?: string;
  firebaseIdToken?: string;
  email?: string;
  canClaimUnverified?: boolean;
}

type AuthMode = 'login' | 'register' | 'pin';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
          prompt: () => void;
        };
      };
    };
  }
}

const SLIDES = [
  {
    title: 'Selamat Datang di Artha',
    desc: 'Satu pembukuan rapi untuk Anda dan pasangan. Pantau rekening, kas bersama, dan tagihan dari mana saja.',
  },
  {
    title: 'Aman & Praktis',
    desc: 'Daftar sekali dengan email atau Google. Selanjutnya cukup 1 sentuhan Sidik Jari / Face ID atau PIN pribadi.',
  },
  {
    title: 'Catat Lebih Cepat',
    desc: 'Foto struk belanja atau upload dari galeri untuk langsung mengisi nominal, toko, dan kategori transaksi.',
  },
];

function GoogleLogoSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

export function FamilyAuthGate({
  hasUsers,
  hasPasskeys,
  googleClientId,
  offlineLocked = false,
  onAuthenticated,
}: FamilyAuthGateProps) {
  const remembered = useMemo(() => getRememberedUser(), []);
  const [slide, setSlide] = useState(0);
  const [mode, setMode] = useState<AuthMode>(() => (!hasUsers ? 'register' : 'login'));

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => remembered?.email ?? '');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showInviteInput, setShowInviteInput] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Personal 6-digit PIN login (for registered users)
  const [pinEmail, setPinEmail] = useState(() => remembered?.email ?? '');
  const [pin, setPin] = useState('');

  // Anti-takeover Google linking state when an email+password account already exists
  const [pendingGoogleLink, setPendingGoogleLink] = useState<PendingGoogleLink | null>(null);
  const [linkPassword, setLinkPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleHint, setGoogleHint] = useState<string | null>(null);
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);

  const googleBtnRef = useRef<HTMLDivElement>(null);

  const submitGoogleToken = React.useCallback(
    async (
      tokens: { credential?: string; firebaseIdToken?: string },
      extra?: { linkPassword?: string; claimUnverifiedEmail?: boolean }
    ) => {
      setBusy(true);
      setError(null);
      try {
        const r = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...tokens,
            inviteCode: showInviteInput && inviteCode.trim() ? inviteCode.trim() : undefined,
            linkPassword: extra?.linkPassword,
            claimUnverifiedEmail: extra?.claimUnverifiedEmail,
          }),
        });
        const data = (await r.json().catch(() => ({}))) as {
          error?: string;
          requiresPasswordLink?: boolean;
          canClaimUnverified?: boolean;
          email?: string;
        };
        if (!r.ok) {
          if (data.requiresPasswordLink) {
            setPendingGoogleLink({
              ...tokens,
              email: data.email,
              canClaimUnverified: Boolean(data.canClaimUnverified),
            });
          }
          setError(data.error ?? 'Gagal masuk dengan Google.');
          return;
        }
        setPendingGoogleLink(null);
        setLinkPassword('');
        await onAuthenticated();
      } catch {
        setError('Gagal terhubung ke server saat masuk dengan Google.');
      } finally {
        setBusy(false);
      }
    },
    [inviteCode, onAuthenticated, showInviteInput]
  );

  useEffect(() => {
    let active = true;
    void detectPasskeySupport().then((res) => {
      if (active) setPasskeySupported(res.supported);
    });
    return () => {
      active = false;
    };
  }, []);

  // Load Google Identity Services when GOOGLE_CLIENT_ID is configured
  useEffect(() => {
    if (!googleClientId || mode === 'pin') return;

    let cancelled = false;
    const initGsi = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;
      try {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (resp) => {
            if (!resp.credential) return;
            void submitGoogleToken({ credential: resp.credential });
          },
        });
        googleBtnRef.current.replaceChildren();
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text: mode === 'register' ? 'signup_with' : 'signin_with',
          width: 340,
          locale: 'id',
        });
        setGoogleReady(true);
      } catch {
        setGoogleReady(false);
      }
    };

    if (window.google?.accounts?.id) {
      initGsi();
      return () => {
        cancelled = true;
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGsi;
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [googleClientId, mode, submitGoogleToken]);

  const pwChecks = useMemo(
    () => [
      { id: 'len', label: 'Min. 8 karakter', met: password.length >= 8 },
      { id: 'upper', label: 'Huruf besar (A–Z)', met: /[A-Z]/.test(password) },
      { id: 'lower', label: 'Huruf kecil (a–z)', met: /[a-z]/.test(password) },
      { id: 'num', label: 'Angka (0–9)', met: /[0-9]/.test(password) },
      { id: 'sym', label: 'Simbol (!@#$%*)', met: /[^A-Za-z0-9]/.test(password) },
    ],
    [password]
  );

  const pwMetCount = pwChecks.filter((c) => c.met).length;
  const allPwMet = pwMetCount === pwChecks.length;
  const strengthSegments = Math.min(4, Math.floor((pwMetCount / pwChecks.length) * 4));
  const strengthColor =
    pwMetCount <= 2 ? '#DC2626' : pwMetCount <= 3 ? '#D97706' : pwMetCount === 4 ? '#0284C7' : '#059669';

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setGoogleHint(null);
    setPendingGoogleLink(null);
  };

  // Complete pending Firebase Google redirect sign-in if mobile browser used redirect fallback
  useEffect(() => {
    let active = true;
    void completeFirebaseGoogleRedirect().then(async (idToken) => {
      if (!active || !idToken) return;
      await submitGoogleToken({ firebaseIdToken: idToken });
    });
    return () => {
      active = false;
    };
  }, [submitGoogleToken]);

  const handleGoogleFallbackClick = async () => {
    setError(null);
    setGoogleHint(null);
    setBusy(true);
    try {
      const fbRes = await signInWithFirebaseGoogle();
      if (!fbRes.ok) {
        if (!fbRes.cancelled) {
          if (fbRes.redirected) {
            setGoogleHint(fbRes.error);
          } else {
            setError(fbRes.error);
          }
        }
        setBusy(false);
        return;
      }
      await submitGoogleToken({ firebaseIdToken: fbRes.idToken });
    } catch {
      setError('Gagal terhubung ke server saat masuk dengan Google.');
      setBusy(false);
    }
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
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError('Masukkan alamat email yang valid (contoh: nama@gmail.com).');
      return;
    }
    if (!allPwMet) {
      setError('Kata sandi belum memenuhi semua syarat keamanan (huruf besar, huruf kecil, angka, dan karakter khusus).');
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

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!pinEmail.trim()) {
      setError('Masukkan email akun yang sudah terdaftar.');
      return;
    }
    if (pin.length !== 6) {
      setError('PIN login wajib berupa 6 digit angka.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: pinEmail.trim(), pin }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'PIN login tidak cocok.');
        setPin('');
        return;
      }
      await onAuthenticated();
    } catch {
      setError('Gagal terhubung ke server.');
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

  const activeSlide = SLIDES[slide];

  return (
    <main className="auth-editorial-shell">
      <section className="auth-editorial-card" aria-labelledby="auth-gate-title">
        {/* Slate-Teal Hero Band matching Main Dashboard Hero */}
        <div className="auth-hero-band">
          <div className="auth-editorial-topbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <List size={20} weight="bold" color="#DDD6CE" aria-hidden="true" />
              <span style={{ fontWeight: 800, fontSize: '0.96rem', letterSpacing: '-0.02em', color: '#FFFFFF' }}>
                Artha
              </span>
            </div>
            {remembered ? (
              <UserAvatar name={remembered.name} avatarUrl={remembered.avatarUrl} size={32} color="#0C181C" />
            ) : (
              <span
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 999,
                  background: '#DDD6CE',
                  color: '#0C181C',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                }}
                aria-hidden="true"
              >
                A
              </span>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: 8,
              position: 'relative',
              zIndex: 1,
            }}
          >
            {mode === 'login' || mode === 'pin' ? (
              <WelcomeAuthArt slide={slide} />
            ) : (
              <div style={{ marginBlock: '-6px' }}>
                <WelcomeAuthArt slide={1} />
              </div>
            )}

            <div>
              <h1
                id="auth-gate-title"
                style={{ fontSize: '1.36rem', fontWeight: 800, letterSpacing: '-0.025em', color: '#FFFFFF' }}
              >
                {mode === 'register'
                  ? 'Buat Akun Baru'
                  : mode === 'pin'
                    ? 'Masuk dengan PIN'
                    : activeSlide.title}
              </h1>
              <p
                style={{
                  fontSize: '0.81rem',
                  color: 'rgba(242, 245, 246, 0.86)',
                  marginTop: 4,
                  lineHeight: 1.5,
                  maxWidth: 320,
                  marginInline: 'auto',
                }}
              >
                {mode === 'register'
                  ? 'Gunakan email atau akun Google Anda untuk mulai mengelola pembukuan keluarga bersama.'
                  : mode === 'pin'
                    ? 'Masukkan email terdaftar & PIN pribadi 6 digit yang sudah Anda aktifkan.'
                    : activeSlide.desc}
              </p>
            </div>

            {mode === 'login' && (
              <div className="auth-dots" role="tablist" aria-label="Sorotan fitur">
                {SLIDES.map((s, idx) => (
                  <button
                    key={s.title}
                    type="button"
                    role="tab"
                    aria-selected={slide === idx}
                    aria-label={`Slide ${idx + 1}: ${s.title}`}
                    className={`auth-dot ${slide === idx ? 'active' : ''}`}
                    onClick={() => setSlide(idx)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="auth-body-inner">
          {offlineLocked && (
            <div role="alert" className="auth-error-alert" style={{ flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <WarningCircle size={16} weight="fill" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span>
                  Perangkat sedang offline setelah sesi berakhir. Sambungkan kembali ke internet untuk memverifikasi identitas Anda.
                </span>
              </div>
              <button
                type="button"
                className="auth-google-btn"
                style={{ minHeight: 36, fontSize: '0.78rem' }}
                onClick={() => void onAuthenticated()}
              >
                Coba Hubungkan Ulang
              </button>
            </div>
          )}

          {pendingGoogleLink && (
            <div className="pw-rules-box" style={{ gap: 10 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#F2F5F6' }}>
                Konfirmasi Penautan Akun Google
              </div>
              <p style={{ fontSize: '0.75rem', color: '#C7D7DC', lineHeight: 1.45 }}>
                Masukkan kata sandi akun <strong>{pendingGoogleLink.email ?? 'Anda'}</strong> untuk menautkan Google ke pembukuan yang sudah ada.
              </p>
              <input
                type="password"
                className="input"
                placeholder="Kata sandi akun saat ini"
                value={linkPassword}
                onChange={(e) => setLinkPassword(e.target.value)}
                disabled={busy}
                aria-label="Kata sandi untuk konfirmasi tautan Google"
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <button
                  type="button"
                  className="auth-pill-cta"
                  style={{ minHeight: 42, fontSize: '0.84rem' }}
                  disabled={busy || !linkPassword}
                  onClick={() =>
                    void submitGoogleToken(
                      {
                        credential: pendingGoogleLink.credential,
                        firebaseIdToken: pendingGoogleLink.firebaseIdToken,
                      },
                      { linkPassword }
                    )
                  }
                >
                  <span>Tautkan & Masuk</span>
                  <span className="auth-pill-cta-arrow" aria-hidden="true">
                    <ArrowRight size={15} weight="bold" />
                  </span>
                </button>
                {pendingGoogleLink.canClaimUnverified && (
                  <button
                    type="button"
                    className="auth-google-btn"
                    style={{ minHeight: 36, fontSize: '0.75rem' }}
                    disabled={busy}
                    onClick={() =>
                      void submitGoogleToken(
                        {
                          credential: pendingGoogleLink.credential,
                          firebaseIdToken: pendingGoogleLink.firebaseIdToken,
                        },
                        { claimUnverifiedEmail: true }
                      )
                    }
                  >
                    Saya belum pernah mendaftar — Klaim email Google saya
                  </button>
                )}
              </div>
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' && (
            <form onSubmit={(e) => void handleEmailLogin(e)} className="form-grid" style={{ gap: 12 }} noValidate>
              <div className="field">
                <label htmlFor="login-email" className="field-label">
                  Email
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  spellCheck={false}
                  required
                  className="input"
                  placeholder="nama@gmail.com"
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
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    className="input"
                    style={{ paddingRight: 44 }}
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
                    style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', color: '#9BB0B7' }}
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showPassword ? <EyeSlash size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {error && (
                <div role="alert" className="auth-error-alert">
                  <WarningCircle size={16} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" className="auth-pill-cta" disabled={busy}>
                <span>{busy ? 'Memeriksa...' : 'Sign in'}</span>
                <span className="auth-pill-cta-arrow" aria-hidden="true">
                  <ArrowRight size={17} weight="bold" />
                </span>
              </button>

              {/* Quick Login Shortcuts for Registered Users (Biometric + Personal PIN) */}
              {(hasPasskeys && passkeySupported) || remembered ? (
                <div style={{ display: 'grid', gridTemplateColumns: hasPasskeys && passkeySupported ? '1fr 1fr' : '1fr', gap: 8 }}>
                  {hasPasskeys && passkeySupported && (
                    <button
                      type="button"
                      className="auth-google-btn"
                      style={{ minHeight: 40, fontSize: '0.78rem', padding: '0 10px' }}
                      onClick={() => void handlePasskeyLogin()}
                      disabled={busy}
                    >
                      <Fingerprint size={17} weight="duotone" aria-hidden="true" />
                      Biometrik
                    </button>
                  )}
                  <button
                    type="button"
                    className="auth-google-btn"
                    style={{ minHeight: 40, fontSize: '0.78rem', padding: '0 10px' }}
                    onClick={() => switchMode('pin')}
                    disabled={busy}
                  >
                    <LockKey size={16} weight="duotone" aria-hidden="true" />
                    Login PIN
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="auth-google-btn"
                  style={{ minHeight: 40, fontSize: '0.78rem' }}
                  onClick={() => switchMode('pin')}
                  disabled={busy}
                >
                  <LockKey size={16} weight="duotone" aria-hidden="true" />
                  Sudah punya akun? Masuk dengan PIN 6 digit
                </button>
              )}
            </form>
          )}

          {/* REGISTER FORM (with Strong Password Rules Above Input per MWG) */}
          {mode === 'register' && (
            <form onSubmit={(e) => void handleEmailRegister(e)} className="form-grid" style={{ gap: 12 }} noValidate>
              <div className="field">
                <label htmlFor="reg-name" className="field-label">
                  Nama Lengkap
                </label>
                <input
                  id="reg-name"
                  name="full-name"
                  type="text"
                  autoComplete="name"
                  enterKeyHint="next"
                  required
                  className="input"
                  placeholder="Contoh: Rakaduta / Nadia"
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
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  className="input"
                  placeholder="nama@gmail.com"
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
                  Kata Sandi Aman
                </label>
                {/* Password requirements shown ABOVE the input so mobile keyboards don't cover them */}
                <div id="password-rules" className="pw-rules-box" aria-live="polite">
                  <div className="pw-strength-bar" aria-hidden="true">
                    {[0, 1, 2, 3].map((idx) => (
                      <span
                        key={idx}
                        className="pw-strength-seg"
                        style={{ background: idx < strengthSegments ? strengthColor : undefined }}
                      />
                    ))}
                  </div>
                  <ul className="pw-rules-grid">
                    {pwChecks.map((rule) => (
                      <li key={rule.id} className={`pw-rule-item ${rule.met ? 'met' : ''}`}>
                        {rule.met ? (
                          <CheckCircle size={13} weight="fill" aria-hidden="true" />
                        ) : (
                          <Circle size={12} aria-hidden="true" />
                        )}
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div style={{ position: 'relative' }}>
                  <input
                    id="reg-password"
                    name="new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    enterKeyHint="done"
                    minLength={8}
                    pattern="(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]).{8,}"
                    aria-describedby="password-rules"
                    required
                    className="input"
                    style={{ paddingRight: 44 }}
                    placeholder="Contoh: Artha#2026"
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
                    style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', color: '#9BB0B7' }}
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showPassword ? <EyeSlash size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {/* Optional Partner Invite Code */}
              <div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ paddingLeft: 0, color: '#DDD6CE', fontSize: '0.78rem' }}
                  onClick={() => setShowInviteInput((v) => !v)}
                >
                  <LinkSimple size={14} weight="bold" aria-hidden="true" />
                  {showInviteInput ? 'Sembunyikan kode pasangan' : 'Punya kode sambung pasangan?'}
                </button>
                {showInviteInput && (
                  <input
                    id="reg-invite-code"
                    type="text"
                    className="input mono-num"
                    placeholder="ARTH-XXXXXX"
                    style={{ marginTop: 6, letterSpacing: '0.08em', fontWeight: 700, textTransform: 'uppercase' }}
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12))}
                    disabled={busy}
                  />
                )}
              </div>

              {error && (
                <div role="alert" className="auth-error-alert">
                  <WarningCircle size={16} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" className="auth-pill-cta" disabled={busy}>
                <span>{busy ? 'Membuat akun...' : 'Sign up'}</span>
                <span className="auth-pill-cta-arrow" aria-hidden="true">
                  <ArrowRight size={17} weight="bold" />
                </span>
              </button>
            </form>
          )}

          {/* PERSONAL 6-DIGIT PIN LOGIN (For Registered Users Only) */}
          {mode === 'pin' && (
            <form onSubmit={(e) => void handlePinLogin(e)} className="form-grid" style={{ gap: 12 }} noValidate>
              <div className="field">
                <label htmlFor="pin-email" className="field-label">
                  Email Akun Terdaftar
                </label>
                <input
                  id="pin-email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  spellCheck={false}
                  required
                  className="input"
                  placeholder="nama@gmail.com"
                  value={pinEmail}
                  onChange={(e) => {
                    setPinEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                />
              </div>

              <div className="field">
                <label htmlFor="personal-pin" className="field-label">
                  PIN Pribadi (6 Digit)
                </label>
                <input
                  id="personal-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  autoFocus
                  className="input mono-num"
                  style={{ textAlign: 'center', fontSize: '1.35rem', letterSpacing: '0.45em', fontWeight: 700, minHeight: 48 }}
                  placeholder="••••••"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (error) setError(null);
                  }}
                  disabled={busy}
                />
              </div>

              {error && (
                <div role="alert" className="auth-error-alert">
                  <WarningCircle size={16} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" className="auth-pill-cta" disabled={busy || pin.length < 6}>
                <span>{busy ? 'Memverifikasi...' : 'Masuk dengan PIN'}</span>
                <span className="auth-pill-cta-arrow" aria-hidden="true">
                  <ArrowRight size={17} weight="bold" />
                </span>
              </button>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: '#9BB0B7', justifyContent: 'center' }}
                onClick={() => switchMode('login')}
              >
                Kembali ke login email / Google
              </button>
            </form>
          )}

          {/* Google Sign-In / Sign-Up Divider & Button (Item 16) */}
          {mode !== 'pin' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.73rem', color: '#7C959E' }}>
                <span style={{ flex: 1, height: 1, background: '#263E47' }} />
                <span>atau</span>
                <span style={{ flex: 1, height: 1, background: '#263E47' }} />
              </div>

              {googleClientId ? (
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <div ref={googleBtnRef} />
                  {!googleReady && (
                    <button type="button" className="auth-google-btn" onClick={handleGoogleFallbackClick} disabled={busy}>
                      <GoogleLogoSvg />
                      <span>{mode === 'register' ? 'Sign up with Google' : 'Sign in with Google'}</span>
                    </button>
                  )}
                </div>
              ) : (
                <button type="button" className="auth-google-btn" onClick={handleGoogleFallbackClick} disabled={busy}>
                  <GoogleLogoSvg />
                  <span>{mode === 'register' ? 'Sign up with Google' : 'Sign in with Google'}</span>
                </button>
              )}

              {googleHint && (
                <div role="status" className="auth-info-hint">
                  {googleHint}
                </div>
              )}
            </div>
          )}

          {/* Footer Switch Link */}
          <p style={{ textAlign: 'center', fontSize: '0.82rem', color: '#9BB0B7', marginTop: 2 }}>
            {mode === 'register' ? (
              <>
                Sudah punya akun?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  style={{ background: 'none', border: 'none', padding: 0, fontWeight: 800, color: '#DDD6CE', textDecoration: 'underline' }}
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                Belum punya akun?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  style={{ background: 'none', border: 'none', padding: 0, fontWeight: 800, color: '#DDD6CE', textDecoration: 'underline' }}
                >
                  Sign up
                </button>
              </>
            )}
          </p>
        </div>
      </section>
    </main>
  );
}
