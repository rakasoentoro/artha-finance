import { CheckCircle, Info, Warning, X } from '@phosphor-icons/react';
import { useFinance } from '../context/FinanceContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useFinance();

  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className="toast-item" role="status">
          {toast.variant === 'success' && <CheckCircle size={18} weight="fill" color="#10B981" aria-hidden="true" />}
          {toast.variant === 'info' && <Info size={18} weight="fill" color="#60A5FA" aria-hidden="true" />}
          {(toast.variant === 'warning' || toast.variant === 'error') && (
            <Warning size={18} weight="fill" color={toast.variant === 'error' ? '#F87171' : '#F59E0B'} aria-hidden="true" />
          )}
          <div style={{ minWidth: 0 }}>
            <div className="toast-title">{toast.title}</div>
            {toast.description && <div className="toast-desc">{toast.description}</div>}
          </div>
          {toast.undoAction && (
            <button
              type="button"
              className="toast-undo"
              onClick={() => {
                toast.undoAction?.();
                dismissToast(toast.id);
              }}
            >
              Urungkan
            </button>
          )}
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Tutup notifikasi"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'inherit',
              opacity: 0.72,
              padding: 4,
              display: 'inline-flex',
              marginInlineStart: toast.undoAction ? 0 : 'auto',
            }}
          >
            <X size={14} weight="bold" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
