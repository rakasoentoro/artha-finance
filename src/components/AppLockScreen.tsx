import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Fingerprint, LockKey, ShieldCheck, SignOut, WarningCircle } from '@phosphor-icons/react';
import { useAppLock } from '../context/AppLockContext';
import { useFinance } from '../context/FinanceContext';
import { PinPad } from './PinPad';
import { UserAvatar } from './UserAvatar';

/**
 * Full-viewport mandatory Auto-Lock overlay rendered as a native modal <dialog>.
 * - Blocks all background interaction and persists across page refreshes.
 * - Shows Biometric unlock with PIN fallback when biometric is enrolled & supported;
 *   otherwise renders the 6-digit PIN keypad directly.
 * - Includes "Logout / Ganti Akun" escape hatch if the user forgets their PIN.
 */
export function AppLockScreen() {
  const { state, cloudSession } = useFinance();
  const {
    isUserLoggedIn,
    hasPin,
    hasBiometric,
    biometricSupported,
    isLocked,
    setupStep,
    unlockWithPin,
    unlockWithBiometric,
    logoutFromLock,
  } = useAppLock();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const canUseBiometric = hasBiometric && biometricSupported;
  const open = isUserLoggedIn && hasPin && isLocked && setupStep === 'idle';

  const [mode, setMode] = useState<'biometric' | 'pin'>(() =>
    canUseBiometric ? 'biometric' : 'pin'
  );
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const activeMember = useMemo(
    () => state.members.find((m) => m.id === state.settings.activeMemberId) ?? state.members[0],
    [state.members, state.settings.activeMemberId]
  );

  const displayName = cloudSession.user?.name ?? activeMember?.name ?? 'Pengguna Artha';
  const displayEmail = cloudSession.user?.email ?? activeMember?.email ?? 'Akun Perangkat Lokal';
  const displayAvatar = cloudSession.user?.avatarUrl ?? activeMember?.avatarUrl;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Prevent Esc / back gesture from dismissing mandatory Lock Screen
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCancel = (e: Event) => {
      e.preventDefault();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
    };
  }, []);

  // Reset UI mode and drafts whenever the lock screen opens
  useEffect(() => {
    if (open) {
      setMode(canUseBiometric ? 'biometric' : 'pin');
      setPin('');
      setError(null);
      setConfirmLogout(false);
    }
  }, [open, canUseBiometric]);

  const handlePinComplete = useCallback(
    async (enteredPin: string) => {
      setError(null);
      setBusy(true);
      try {
        const res = await unlockWithPin(enteredPin);
        if (!res.ok) {
          setError(res.error);
          setShakeKey((k) => k + 1);
          setPin('');
          return;
        }
        setPin('');
      } finally {
        setBusy(false);
      }
    },
    [unlockWithPin]
  );

  const handleBiometricUnlock = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await unlockWithBiometric();
      if (!res.ok) {
        if (!res.cancelled) {
          setError(res.error);
        }
      }
    } finally {
      setBusy(false);
    }
  }, [unlockWithBiometric]);

  const dialogProps = { closedby: 'none' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      className="lock-screen-dialog"
      aria-labelledby={titleId}
      {...dialogProps}
    >
      {open && (
        <div className="lock-screen-card">
          <div className="lock-screen-brand">
            <div className="brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4.5 19.5L10.8 4.5H13.4L19.5 19.5H16.2L14.8 16H9.2L7.8 19.5H4.5ZM10.2 13.4H13.8L12 8.7L10.2 13.4Z"
                  fill="currentColor"
                />
              </svg>
              <span className="brand-mark-dot" />
            </div>
            <span className="lock-screen-brand-name">Artha</span>
            <span className="lock-screen-pill">
              <ShieldCheck size={12} weight="fill" aria-hidden="true" />
              Terkunci Otomatis
            </span>
          </div>

          <div className="lock-screen-identity">
            <UserAvatar
              name={displayName}
              avatarUrl={displayAvatar}
              color={activeMember?.color ?? '#3F6F7D'}
              size={58}
              rounded="squircle"
            />
            <h1 id={titleId} className="lock-screen-title">
              {displayName}
            </h1>
            <p className="lock-screen-subtitle">{displayEmail}</p>
            <p className="lock-screen-reason">
              {mode === 'biometric'
                ? 'Sesi terkunci demi keamanan setelah tidak aktif lebih dari 5 menit. Verifikasi untuk melanjutkan.'
                : 'Masukkan PIN 6 digit Anda untuk membuka kembali aplikasi.'}
            </p>
          </div>

          {mode === 'biometric' && canUseBiometric ? (
            <div className="lock-biometric-panel">
              {error && (
                <div role="alert" className="pin-error-alert">
                  <WarningCircle size={15} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                className="lock-biometric-btn"
                disabled={busy}
                onClick={() => void handleBiometricUnlock()}
                autoFocus
              >
                <span className="lock-biometric-ring" aria-hidden="true">
                  <Fingerprint size={40} weight="duotone" />
                </span>
                <span>{busy ? 'Memverifikasi...' : 'Buka dengan Biometrik'}</span>
                <span className="lock-biometric-hint">Sidik Jari / Face ID / Windows Hello</span>
              </button>

              <button
                type="button"
                className="auth-google-btn"
                style={{ minHeight: 44 }}
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setPin('');
                  setMode('pin');
                }}
              >
                <LockKey size={17} weight="duotone" aria-hidden="true" />
                Gunakan PIN 6 Digit
              </button>
            </div>
          ) : (
            <PinPad
              value={pin}
              onChange={(next) => {
                setPin(next);
                if (error) setError(null);
              }}
              onComplete={(entered) => void handlePinComplete(entered)}
              disabled={busy}
              active={open && mode === 'pin' && !confirmLogout}
              error={error}
              shakeKey={shakeKey}
              showBiometricKey={canUseBiometric}
              onBiometricPress={() => {
                setError(null);
                setPin('');
                setMode('biometric');
              }}
              label="Keypad PIN untuk membuka kunci Artha"
            />
          )}

          <div className="lock-screen-footer">
            {!confirmLogout ? (
              <button
                type="button"
                className="lock-logout-link"
                disabled={busy}
                onClick={() => setConfirmLogout(true)}
              >
                <SignOut size={15} weight="duotone" aria-hidden="true" />
                Logout / Ganti Akun
              </button>
            ) : (
              <div className="lock-logout-confirm" role="region" aria-label="Konfirmasi keluar akun">
                <p>
                  {cloudSession.cloudSyncAvailable
                    ? 'Keluar dari akun ini? Anda dapat masuk kembali menggunakan email atau Google.'
                    : 'Keluar & reset data lokal perangkat ini untuk membuat PIN baru?'}
                </p>
                <div className="lock-logout-confirm-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busy}
                    onClick={() => setConfirmLogout(false)}
                    autoFocus
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      void logoutFromLock().finally(() => setBusy(false));
                    }}
                  >
                    Ya, Logout
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
