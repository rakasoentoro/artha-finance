import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  Fingerprint,
  LockKey,
  ShieldCheck,
  SignOut,
  WarningCircle,
} from '@phosphor-icons/react';
import { useAppLock } from '../context/AppLockContext';
import { useFinance } from '../context/FinanceContext';
import { isWeakSixDigitPin } from '../utils/appLock';
import { PinPad } from './PinPad';

/**
 * Mandatory two-step onboarding modal shown whenever a logged-in user does not yet have a 6-digit PIN.
 * Enforces strict dependency: PIN 6-digit MUST be saved first before optional biometric enrollment appears.
 * Built with native <dialog> + showModal() + closedby="none" + cancel prevention.
 */
export function MandatoryPinSetupModal() {
  const { cloudSession, pushToast } = useFinance();
  const {
    isUserLoggedIn,
    setupStep,
    biometricSupported,
    setupMandatoryPin,
    registerBiometric,
    completeSetupFlow,
    logoutFromLock,
  } = useAppLock();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [pinSubStep, setPinSubStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);

  const open = isUserLoggedIn && setupStep !== 'idle';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Prevent Esc / platform back gesture from dismissing mandatory setup dialog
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

  // Reset local PIN draft when modal reopens on create_pin
  useEffect(() => {
    if (open && setupStep === 'create_pin') {
      setPinSubStep('enter');
      setFirstPin('');
      setConfirmPin('');
      setError(null);
    }
  }, [open, setupStep]);

  const handleFirstPinComplete = useCallback((pin: string) => {
    if (isWeakSixDigitPin(pin)) {
      setError('PIN terlalu mudah ditebak (hindari angka kembar atau berurutan seperti 123456 / 000000).');
      setShakeKey((k) => k + 1);
      setFirstPin('');
      return;
    }
    setError(null);
    setConfirmPin('');
    setPinSubStep('confirm');
  }, []);

  const handleConfirmPinComplete = useCallback(
    async (pin: string) => {
      if (pin !== firstPin) {
        setError('Konfirmasi PIN tidak cocok. Silakan ulangi kembali.');
        setShakeKey((k) => k + 1);
        setConfirmPin('');
        return;
      }

      setError(null);
      setBusy(true);
      try {
        const res = await setupMandatoryPin(pin);
        if (!res.ok) {
          setError(res.error);
          setShakeKey((k) => k + 1);
          setConfirmPin('');
          return;
        }
        setFirstPin('');
        setConfirmPin('');
        setPinSubStep('enter');
        pushToast({
          title: 'PIN 6 digit berhasil disimpan',
          description: 'Auto-Lock wajib telah aktif. Anda dapat menambahkan biometrik sekarang.',
          variant: 'success',
        });
      } finally {
        setBusy(false);
      }
    },
    [firstPin, pushToast, setupMandatoryPin]
  );

  const handleEnrollBiometric = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await registerBiometric();
      if (!res.ok) {
        if (!res.cancelled) {
          setError(res.error);
        }
        return;
      }
      pushToast({
        title: 'Biometrik aktif!',
        description: 'Anda kini dapat membuka Lock Screen dengan biometrik atau fallback PIN.',
        variant: 'success',
      });
      completeSetupFlow();
    } finally {
      setBusy(false);
    }
  };

  const dialogProps = { closedby: 'none' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      className="artha-dialog lock-setup-dialog"
      aria-labelledby={titleId}
      {...dialogProps}
    >
      {open && setupStep === 'create_pin' && (
        <div className="lock-setup-inner">
          <div className="lock-setup-badge">
            <ShieldCheck size={14} weight="fill" aria-hidden="true" />
            <span>Auto-Lock Wajib</span>
          </div>

          <div className="lock-setup-header">
            <div className="lock-icon-circle" aria-hidden="true">
              <LockKey size={26} weight="duotone" />
            </div>
            <h1 id={titleId} className="lock-setup-title">
              {pinSubStep === 'enter' ? 'Buat PIN Keamanan 6 Digit' : 'Konfirmasi PIN 6 Digit'}
            </h1>
            <p className="lock-setup-desc">
              {pinSubStep === 'enter'
                ? 'PIN wajib dibuat terlebih dahulu untuk melindungi data keuangan Anda saat Auto-Lock aktif (setelah 5 menit tidak aktif).'
                : 'Masukkan kembali 6 digit PIN yang baru saja Anda buat untuk memastikan tidak ada salah ketik.'}
            </p>
          </div>

          {pinSubStep === 'enter' ? (
            <PinPad
              value={firstPin}
              onChange={(next) => {
                setFirstPin(next);
                if (error) setError(null);
              }}
              onComplete={handleFirstPinComplete}
              disabled={busy}
              active={open && setupStep === 'create_pin' && pinSubStep === 'enter'}
              error={error}
              shakeKey={shakeKey}
              label="Buat PIN keamanan 6 digit"
            />
          ) : (
            <>
              <PinPad
                value={confirmPin}
                onChange={(next) => {
                  setConfirmPin(next);
                  if (error) setError(null);
                }}
                onComplete={(pin) => void handleConfirmPinComplete(pin)}
                disabled={busy}
                active={open && setupStep === 'create_pin' && pinSubStep === 'confirm'}
                error={error}
                shakeKey={shakeKey}
                label="Konfirmasi PIN keamanan 6 digit"
              />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ alignSelf: 'center', marginTop: 4 }}
                disabled={busy}
                onClick={() => {
                  setPinSubStep('enter');
                  setFirstPin('');
                  setConfirmPin('');
                  setError(null);
                }}
              >
                <ArrowLeft size={14} weight="bold" aria-hidden="true" />
                Ubah PIN
              </button>
            </>
          )}

          {busy && (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
              Mengamankan PIN dengan enkripsi kriptografi...
            </p>
          )}

          {cloudSession.cloudSyncAvailable && (
            <div className="lock-setup-footer">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => void logoutFromLock()}
              >
                <SignOut size={15} weight="duotone" aria-hidden="true" />
                Keluar / Ganti Akun
              </button>
            </div>
          )}
        </div>
      )}

      {open && setupStep === 'optional_biometric' && (
        <div className="lock-setup-inner">
          <div className="lock-setup-badge lock-setup-badge-success">
            <CheckCircle size={14} weight="fill" aria-hidden="true" />
            <span>PIN 6 Digit Aktif</span>
          </div>

          <div className="lock-setup-header">
            <div className="lock-icon-circle lock-icon-circle-emerald" aria-hidden="true">
              <Fingerprint size={28} weight="duotone" />
            </div>
            <h1 id={titleId} className="lock-setup-title">
              Aktifkan Biometrik? (Opsional)
            </h1>
            <p className="lock-setup-desc">
              PIN keamanan Anda sudah tersimpan. Anda dapat menambahkan Sidik Jari, Face ID, atau
              Windows Hello (WebAuthn) agar membuka Lock Screen lebih cepat. PIN tetap tersedia
              sebagai fallback kapan saja.
            </p>
          </div>

          {!biometricSupported && (
            <div className="lock-info-notice">
              <WarningCircle size={16} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
              <span>
                Perangkat atau konteks browser saat ini belum mendukung WebAuthn biometrik (pastikan
                mengakses via HTTPS atau localhost). Anda tetap dapat menggunakan PIN 6 digit.
              </span>
            </div>
          )}

          {error && (
            <div role="alert" className="pin-error-alert">
              <WarningCircle size={15} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 46 }}
              disabled={!biometricSupported || busy}
              onClick={() => void handleEnrollBiometric()}
              autoFocus={biometricSupported}
            >
              <Fingerprint size={19} weight="duotone" aria-hidden="true" />
              {busy ? 'Menunggu Verifikasi Perangkat...' : 'Daftar Biometrik Sekarang'}
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%', minHeight: 44 }}
              disabled={busy}
              onClick={completeSetupFlow}
              autoFocus={!biometricSupported}
            >
              Lewati, Pakai PIN Saja
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
