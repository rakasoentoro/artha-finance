import React, { useEffect, useState } from 'react';
import { Fingerprint, LockKey, ShieldCheck, WarningCircle } from '@phosphor-icons/react';
import { detectPasskeySupport, loginWithPasskey } from '../utils/passkey';

interface FamilyAuthGateProps {
  pinConfigured: boolean;
  hasPasskeys: boolean;
  onAuthenticated: () => Promise<void>;
}

export function FamilyAuthGate({
  pinConfigured,
  hasPasskeys,
  onAuthenticated,
}: FamilyAuthGateProps) {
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
          maxWidth: 420,
          width: '100%',
          padding: 'var(--space-8) var(--space-6)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-5)',
        }}
      >
        {/* Minimalist Brand Header */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 12 }}>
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
              {pinConfigured ? 'Masuk ke Artha Keluarga' : 'Buat PIN Keluarga'}
            </h1>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.55 }}>
              {pinConfigured
                ? 'Akses cepat khusus keluarga. Sesi masuk diingat otomatis selama 90 hari di perangkat ini.'
                : 'Atur PIN 6 digit rahasia pertama kali untuk mengunci buku keuangan keluarga Anda.'}
            </p>
          </div>
        </div>

        {/* 1-Tap Passkey Button (Returning Users when registered) */}
        {pinConfigured && hasPasskeys && passkeySupported && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 46, fontSize: '0.92rem' }}
              disabled={busy}
              onClick={() => void handlePasskeyLogin()}
            >
              <Fingerprint size={20} weight="duotone" aria-hidden="true" />
              {busy ? 'Memverifikasi...' : 'Masuk dengan Sidik Jari / Face ID'}
            </button>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
              }}
            >
              <span style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
              <span>atau masukkan PIN 6 digit</span>
              <span style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
            </div>
          </div>
        )}

        {/* 6-Digit PIN Form */}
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
            className={pinConfigured && hasPasskeys && passkeySupported ? 'btn btn-secondary' : 'btn btn-primary'}
            style={{ width: '100%', minHeight: 44 }}
            disabled={busy || pin.length < 6 || (!pinConfigured && confirmPin.length < 6)}
          >
            <LockKey size={17} weight="duotone" aria-hidden="true" />
            {busy
              ? 'Memproses...'
              : pinConfigured
                ? 'Masuk dengan PIN'
                : 'Simpan PIN & Buka Artha'}
          </button>
        </form>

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
