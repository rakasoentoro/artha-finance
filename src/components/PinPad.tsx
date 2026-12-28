import { useEffect } from 'react';
import { Backspace, Fingerprint, WarningCircle } from '@phosphor-icons/react';

interface PinPadProps {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (pin: string) => void;
  length?: number;
  disabled?: boolean;
  active?: boolean;
  error?: string | null;
  shakeKey?: number;
  showBiometricKey?: boolean;
  onBiometricPress?: () => void;
  label?: string;
}

const KEY_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

/**
 * Accessible 6-digit numeric PIN dot indicator & keypad supporting mouse, touch, and physical keyboard.
 */
export function PinPad({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  active = true,
  error = null,
  shakeKey = 0,
  showBiometricKey = false,
  onBiometricPress,
  label = 'Masukkan PIN 6 digit',
}: PinPadProps) {
  useEffect(() => {
    if (!active || disabled || typeof window === 'undefined') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        if (value.length >= length) return;
        const next = `${value}${e.key}`;
        onChange(next);
        if (next.length === length) {
          onComplete?.(next);
        }
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        if (value.length > 0) {
          onChange(value.slice(0, -1));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, disabled, value, length, onChange, onComplete]);

  const handleDigit = (digit: string) => {
    if (disabled || value.length >= length) return;
    const next = `${value}${digit}`;
    onChange(next);
    if (next.length === length) {
      onComplete?.(next);
    }
  };

  const handleBackspace = () => {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  return (
    <div className="pin-pad-wrapper" role="group" aria-label={label}>
      <div
        key={shakeKey}
        className={`pin-dots-row ${shakeKey > 0 && error ? 'pin-dots-shake' : ''}`}
        aria-hidden="true"
      >
        {Array.from({ length }).map((_, idx) => (
          <span
            key={idx}
            className={`pin-dot ${idx < value.length ? 'filled' : ''} ${error ? 'has-error' : ''}`}
          />
        ))}
      </div>

      <span className="visually-hidden" aria-live="polite">
        {value.length} dari {length} digit PIN terisi
      </span>

      {error && (
        <div role="alert" className="pin-error-alert">
          <WarningCircle size={15} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="pin-keypad-grid">
        {KEY_ROWS.flat().map((digit) => (
          <button
            key={digit}
            type="button"
            className="pin-key-btn"
            disabled={disabled}
            onClick={() => handleDigit(digit)}
            aria-label={`Angka ${digit}`}
          >
            {digit}
          </button>
        ))}

        {showBiometricKey && onBiometricPress ? (
          <button
            type="button"
            className="pin-key-btn pin-key-action"
            disabled={disabled}
            onClick={onBiometricPress}
            aria-label="Gunakan Biometrik"
            title="Gunakan Biometrik"
          >
            <Fingerprint size={24} weight="duotone" aria-hidden="true" />
          </button>
        ) : (
          <span aria-hidden="true" />
        )}

        <button
          type="button"
          className="pin-key-btn"
          disabled={disabled}
          onClick={() => handleDigit('0')}
          aria-label="Angka 0"
        >
          0
        </button>

        <button
          type="button"
          className="pin-key-btn pin-key-action"
          disabled={disabled || value.length === 0}
          onClick={handleBackspace}
          aria-label="Hapus digit terakhir"
          title="Hapus"
        >
          <Backspace size={23} weight="duotone" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
