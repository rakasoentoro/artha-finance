import React, { useEffect, useId, useRef } from 'react';
import { X } from '@phosphor-icons/react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: 'default' | 'sm';
  children: React.ReactNode;
}

/**
 * Native <dialog closedby="any"> modal adhering to Modern Web Guidance:
 * - Always opens with showModal() for top-layer focus trap & Esc handling
 * - Uses declarative closedby="any" with bounding-box light-dismiss fallback
 * - Uses CSS overscroll-behavior: contain on dialog and ::backdrop
 */
export function ModalDialog({
  open,
  onClose,
  title,
  size = 'default',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for browsers without closedby support + close sync
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      if (open) onClose();
    };

    const handleBackdropClick = (event: MouseEvent) => {
      if ('closedBy' in HTMLDialogElement.prototype) return;
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('click', handleBackdropClick);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('click', handleBackdropClick);
    };
  }, [open, onClose]);

  const dialogProps = { closedby: 'any' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      className={`artha-dialog ${size === 'sm' ? 'artha-dialog-sm' : ''}`}
      aria-labelledby={titleId}
      {...dialogProps}
    >
      <div className="dialog-header">
        <h2 id={titleId} className="dialog-title">
          {title}
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon-sm"
          onClick={onClose}
          aria-label="Tutup dialog"
        >
          <X size={18} weight="bold" aria-hidden="true" />
        </button>
      </div>
      {open ? children : null}
    </dialog>
  );
}
