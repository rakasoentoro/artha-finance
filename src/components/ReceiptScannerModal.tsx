import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  Camera,
  CaretDoubleRight,
  Check,
  CheckCircle,
  Image as ImageIcon,
  Lightning,
  LightningSlash,
  MagnifyingGlassPlus,
  Plus,
  Receipt,
  Sparkle,
  Tag,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { CurrencyInput } from './CurrencyInput';
import { BrandLogo } from './BrandLogo';
import { AccountTypeIcon, CategoryIcon } from './IconResolver';
import { useFinance } from '../context/FinanceContext';
import { compressReceiptImage } from '../utils/image';
import {
  evaluateReceiptCrossCheck,
  parseReceiptText,
  type ReceiptLineItem,
} from '../utils/receiptParser';
import { formatCurrency, getAccountBalance, getTodayYMD } from '../utils/format';
import type { TransactionCelebrationPayload } from './motion/TransactionSuccessOverlay';

export type { ReceiptLineItem };

export interface ReceiptPrefill {
  type?: 'expense' | 'income';
  amount?: number;
  merchant?: string;
  description?: string;
  date?: string;
  categoryId?: string;
  accountId?: string;
  discount?: number;
  items?: ReceiptLineItem[];
  receiptNote?: string;
}

interface ReceiptScannerModalProps {
  open: boolean;
  onClose: () => void;
  onApply?: (prefill: ReceiptPrefill) => void;
  onTransactionSaved?: (payload: Omit<TransactionCelebrationPayload, 'id'>) => void;
}

type ScannerStage = 'camera' | 'scanning' | 'review';
type CameraState = 'idle' | 'loading' | 'ready' | 'error';

interface TorchTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

interface TorchConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
}

const CONFETTI_PIECES = [
  { x: '-118px', y: '-68px', r: '-42deg', c: '#F4BE4F', d: '0ms', s: 1 },
  { x: '-92px', y: '-96px', r: '65deg', c: '#10B981', d: '40ms', s: 0.85 },
  { x: '-64px', y: '-112px', r: '-28deg', c: '#60A5FA', d: '20ms', s: 0.9 },
  { x: '-36px', y: '-104px', r: '52deg', c: '#3B6A78', d: '60ms', s: 1.05 },
  { x: '-12px', y: '-118px', r: '-70deg', c: '#F4BE4F', d: '10ms', s: 0.78 },
  { x: '18px', y: '-112px', r: '48deg', c: '#FB923C', d: '50ms', s: 0.9 },
  { x: '46px', y: '-98px', r: '-58deg', c: '#10B981', d: '25ms', s: 0.85 },
  { x: '78px', y: '-106px', r: '74deg', c: '#60A5FA', d: '70ms', s: 1 },
  { x: '108px', y: '-72px', r: '-35deg', c: '#F4BE4F', d: '30ms', s: 0.95 },
  { x: '126px', y: '-34px', r: '55deg', c: '#FB923C', d: '80ms', s: 0.8 },
  { x: '-124px', y: '-22px', r: '36deg', c: '#3B6A78', d: '55ms', s: 0.8 },
  { x: '-86px', y: '-42px', r: '-60deg', c: '#FB923C', d: '90ms', s: 0.72 },
  { x: '-44px', y: '-56px', r: '42deg', c: '#10B981', d: '15ms', s: 0.68 },
  { x: '0px', y: '-76px', r: '-25deg', c: '#60A5FA', d: '45ms', s: 0.75 },
  { x: '44px', y: '-62px', r: '62deg', c: '#F4BE4F', d: '65ms', s: 0.7 },
  { x: '84px', y: '-44px', r: '-50deg', c: '#3B6A78', d: '35ms', s: 0.78 },
  { x: '-102px', y: '8px', r: '-40deg', c: '#10B981', d: '85ms', s: 0.65 },
  { x: '98px', y: '10px', r: '46deg', c: '#F4BE4F', d: '95ms', s: 0.65 },
  { x: '-26px', y: '-34px', r: '80deg', c: '#F4BE4F', d: '75ms', s: 0.62 },
  { x: '28px', y: '-32px', r: '-78deg', c: '#10B981', d: '5ms', s: 0.62 },
];

const SLIDE_THUMB_SIZE = 52;
const SLIDE_PADDING = 4;
const SLIDE_THRESHOLD = 0.82;

interface SlideToSaveProps {
  disabled?: boolean;
  saved: boolean;
  errorShakeKey: number;
  onAttemptSave: () => boolean;
}

function SlideToSaveControl({
  disabled = false,
  saved,
  errorShakeKey,
  onAttemptSave,
}: SlideToSaveProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const maxTravelRef = useRef(200);
  const offsetRef = useRef(0);
  const [maxTravel, setMaxTravel] = useState(200);
  const [offsetPx, setOffsetPx] = useState(0);
  const [dragging, setDragging] = useState(false);

  const measureMaxTravel = useCallback(() => {
    const width = trackRef.current?.clientWidth ?? 320;
    const next = Math.max(80, width - SLIDE_THUMB_SIZE - SLIDE_PADDING * 2);
    maxTravelRef.current = next;
    setMaxTravel((prev) => (prev === next ? prev : next));
    return next;
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    const applyMeasurement = () => {
      const width = el?.clientWidth ?? 320;
      const next = Math.max(80, width - SLIDE_THUMB_SIZE - SLIDE_PADDING * 2);
      maxTravelRef.current = next;
      setMaxTravel((prev) => (prev === next ? prev : next));
      if (offsetRef.current > next) {
        offsetRef.current = next;
        setOffsetPx(next);
      }
    };

    if (typeof ResizeObserver !== 'undefined' && el) {
      const observer = new ResizeObserver(applyMeasurement);
      observer.observe(el);
      return () => observer.disconnect();
    }

    const rafId = window.requestAnimationFrame(applyMeasurement);
    window.addEventListener('resize', applyMeasurement);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', applyMeasurement);
    };
  }, []);

  useEffect(() => {
    offsetRef.current = saved ? maxTravelRef.current : 0;
  }, [saved]);

  const effectiveOffset = saved ? maxTravel : offsetPx;
  const progress = saved ? 1 : Math.min(1, Math.max(0, effectiveOffset / Math.max(1, maxTravel)));
  const readyToRelease = progress >= SLIDE_THRESHOLD;

  const finishSlide = useCallback(() => {
    const travel = measureMaxTravel();
    const accepted = onAttemptSave();
    if (accepted) {
      offsetRef.current = travel;
      setOffsetPx(travel);
    } else {
      offsetRef.current = 0;
      setOffsetPx(0);
    }
  }, [measureMaxTravel, onAttemptSave]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || saved) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    measureMaxTravel();
    draggingRef.current = true;
    startXRef.current = e.clientX - offsetRef.current;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported/synthetic pointer capture
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || disabled || saved) return;
    const raw = e.clientX - startXRef.current;
    const clamped = Math.min(maxTravelRef.current, Math.max(0, raw));
    offsetRef.current = clamped;
    setOffsetPx(clamped);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors on cancelled touch pointers
    }
    const ratio = offsetRef.current / Math.max(1, maxTravelRef.current);
    if (ratio >= SLIDE_THRESHOLD) {
      finishSlide();
    } else {
      offsetRef.current = 0;
      setOffsetPx(0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || saved) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'End') {
      e.preventDefault();
      finishSlide();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const maxT = measureMaxTravel();
      const next = Math.min(maxT, offsetRef.current + maxT * 0.25);
      offsetRef.current = next;
      setOffsetPx(next);
      if (next / maxT >= SLIDE_THRESHOLD) finishSlide();
    } else if (e.key === 'ArrowLeft' || e.key === 'Home') {
      e.preventDefault();
      offsetRef.current = 0;
      setOffsetPx(0);
    }
  };

  const fillWidth = saved
    ? '100%'
    : `${Math.min(100, ((effectiveOffset + SLIDE_THUMB_SIZE + SLIDE_PADDING) / Math.max(1, maxTravel + SLIDE_THUMB_SIZE + SLIDE_PADDING * 2)) * 100)}%`;

  const labelText = saved
    ? 'Tersimpan!'
    : readyToRelease
      ? 'Lepaskan untuk simpan'
      : 'Geser untuk simpan';

  return (
    <div
      key={errorShakeKey}
      ref={trackRef}
      className={`slide-save-track${saved ? ' is-saved' : ''}${readyToRelease ? ' is-ready' : ''}${errorShakeKey > 0 ? ' is-shake' : ''}`}
      data-disabled={disabled ? 'true' : undefined}
    >
      <div
        className="slide-save-fill"
        style={{
          width: fillWidth,
          transition: dragging ? 'none' : 'width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        aria-hidden="true"
      />
      <span
        className={`slide-save-label${saved ? ' is-saved-label' : ''}`}
        style={{ opacity: saved ? 1 : Math.max(0.22, 1 - progress * 0.65) }}
        aria-hidden="true"
      >
        {labelText}
      </span>
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Geser untuk simpan transaksi"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        aria-valuetext={labelText}
        aria-disabled={disabled || saved}
        className={`slide-save-thumb${dragging ? ' is-dragging' : ''}${saved ? ' is-saved-thumb' : ''}`}
        style={{
          transform: `translate3d(${effectiveOffset}px, 0, 0)`,
          transition: dragging ? 'none' : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
      >
        {saved ? (
          <Check size={24} weight="bold" aria-hidden="true" />
        ) : (
          <CaretDoubleRight size={22} weight="bold" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

export function ReceiptScannerModal({ open, onClose, onTransactionSaved }: ReceiptScannerModalProps) {
  const { state, addTransaction } = useFinance();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const scanTokenRef = useRef(0);
  const saveTimerRef = useRef<number | null>(null);
  const confettiTimerRef = useRef<number | null>(null);
  const categoryRailRef = useRef<HTMLDivElement>(null);

  const defaultAccountId = useMemo(() => {
    const activeMemberAcc = state.accounts.find((a) => a.ownerMemberId === state.settings.activeMemberId);
    return activeMemberAcc?.id ?? state.accounts[0]?.id ?? '';
  }, [state.accounts, state.settings.activeMemberId]);

  const expenseCategories = useMemo(
    () => state.categories.filter((c) => c.type === 'expense'),
    [state.categories]
  );

  const [stage, setStage] = useState<ScannerStage>('camera');
  const [cameraState, setCameraState] = useState<CameraState>('idle');
  const [cameraRetryKey, setCameraRetryKey] = useState(0);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanLabel, setScanLabel] = useState('Memindai struk...');
  const [scanProgress, setScanProgress] = useState<number | null>(null);
  const [scanSource, setScanSource] = useState<'gemini' | 'ocr' | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  // Confetti state (triggered once per completed scan)
  const [confettiKey, setConfettiKey] = useState(0);
  const [showConfetti, setShowConfetti] = useState(false);

  // Lightbox zoom state
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);

  // Editable review fields
  const [amount, setAmount] = useState<number | ''>('');
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayYMD());
  const [discount, setDiscount] = useState<number>(0);
  const [tax, setTax] = useState<number>(0);
  const [serviceCharge, setServiceCharge] = useState<number>(0);
  const [rounding, setRounding] = useState<number>(0);
  const [categoryId, setCategoryId] = useState('cat-shopping');
  const [suggestedCategoryId, setSuggestedCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState(defaultAccountId);
  const [items, setItems] = useState<ReceiptLineItem[]>([]);

  // Inline add item form
  const [addingItem, setAddingItem] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemQty, setNewItemQty] = useState('1');
  const [newItemPrice, setNewItemPrice] = useState<number | ''>('');

  // Slide-to-save state
  const [saved, setSaved] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const [prevOpen, setPrevOpen] = useState(open);

  const releaseStreamTracks = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          if (track.kind === 'video') {
            void track.applyConstraints({ advanced: [{ torch: false } as TorchConstraintSet] }).catch(() => {});
          }
        } catch {
          // Ignore unsupported torch constraint
        }
        track.stop();
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCameraStream = useCallback(() => {
    releaseStreamTracks();
    setTorchSupported(false);
    setTorchOn(false);
  }, [releaseStreamTracks]);

  const clearTimers = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (confettiTimerRef.current !== null) {
      window.clearTimeout(confettiTimerRef.current);
      confettiTimerRef.current = null;
    }
  }, []);

  // Reset state cleanly on open/close transitions without cascading effect renders
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setStage('camera');
      setCameraState('loading');
      setTorchSupported(false);
      setTorchOn(false);
      setPreviewUrl(null);
      setAmount('');
      setMerchant('');
      setDescription('');
      setDate(getTodayYMD());
      setDiscount(0);
      setTax(0);
      setServiceCharge(0);
      setRounding(0);
      setCategoryId(expenseCategories.find((c) => c.id === 'cat-shopping')?.id ?? expenseCategories[0]?.id ?? 'cat-shopping');
      setSuggestedCategoryId(null);
      setAccountId(defaultAccountId);
      setItems([]);
      setScanSource(null);
      setScanError(null);
      setScanProgress(null);
      setScanLabel('Memindai struk...');
      setAddingItem(false);
      setNewItemName('');
      setNewItemQty('1');
      setNewItemPrice('');
      setSaved(false);
      setValidationError(null);
      setPhotoZoomOpen(false);
      setShowConfetti(false);
    } else {
      setTorchSupported(false);
      setTorchOn(false);
      setPhotoZoomOpen(false);
      setShowConfetti(false);
    }
  }

  // Side-effect cleanup whenever scanner closes
  useEffect(() => {
    if (!open) {
      scanTokenRef.current += 1;
      clearTimers();
      releaseStreamTracks();
    }
  }, [open, clearTimers, releaseStreamTracks]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      scanTokenRef.current += 1;
      clearTimers();
      releaseStreamTracks();
    };
  }, [clearTimers, releaseStreamTracks]);

  // Native <dialog> open/close control (top layer + focus trap)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Intercept Esc / back gesture to close zoom lightbox first or exit scanner cleanly
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleCancel = (e: Event) => {
      e.preventDefault();
      if (photoZoomOpen) {
        setPhotoZoomOpen(false);
        return;
      }
      scanTokenRef.current += 1;
      stopCameraStream();
      onClose();
    };
    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [onClose, photoZoomOpen, stopCameraStream]);

  // Start rear camera whenever open && stage === 'camera'
  useEffect(() => {
    if (!open || stage !== 'camera') {
      releaseStreamTracks();
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) setCameraState('error');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          try {
            const caps = videoTrack.getCapabilities() as TorchTrackCapabilities;
            setTorchSupported(Boolean(caps.torch));
          } catch {
            setTorchSupported(false);
          }
        } else {
          setTorchSupported(false);
        }

        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          try {
            await videoEl.play();
          } catch {
            // Autoplay fallback handled by muted + playsInline
          }
        }

        if (!cancelled) {
          setCameraState('ready');
        }
      } catch {
        if (!cancelled) {
          setCameraState('error');
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      releaseStreamTracks();
    };
  }, [open, stage, cameraRetryKey, releaseStreamTracks]);

  // Scroll the AI-selected category chip into view when entering review
  useEffect(() => {
    if (stage !== 'review') return;
    const timer = window.setTimeout(() => {
      const rail = categoryRailRef.current;
      const activeChip = rail?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      activeChip?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [stage, categoryId]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as TorchConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
    }
  };

  const triggerConfettiBurst = useCallback(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    setConfettiKey((k) => k + 1);
    setShowConfetti(true);
    if (confettiTimerRef.current !== null) {
      window.clearTimeout(confettiTimerRef.current);
    }
    confettiTimerRef.current = window.setTimeout(() => {
      setShowConfetti(false);
      confettiTimerRef.current = null;
    }, 1500);
  }, []);

  const processReceiptBlob = useCallback(
    async (file: File | Blob) => {
      const token = ++scanTokenRef.current;
      stopCameraStream();
      setStage('scanning');
      setScanLabel('Memindai struk...');
      setScanProgress(null);
      setScanError(null);
      setSaved(false);
      setValidationError(null);
      setPhotoZoomOpen(false);
      setAddingItem(false);

      // Show immediate preview if possible before compression finishes
      const immediateUrl = URL.createObjectURL(file);
      setPreviewUrl(immediateUrl);

      try {
        const { base64, dataUrl, mimeType } = await compressReceiptImage(file, 2000, 0.88);
        if (scanTokenRef.current !== token) {
          URL.revokeObjectURL(immediateUrl);
          return;
        }
        setPreviewUrl(dataUrl);
        URL.revokeObjectURL(immediateUrl);

        let handledByServer = false;
        try {
          const res = await fetch('/api/scan-receipt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imageBase64: base64, mimeType }),
          });
          if (scanTokenRef.current !== token) return;

          if (res.ok) {
            const json = (await res.json()) as {
              ok: boolean;
              useClientOcr?: boolean;
              data?: {
                amount?: number;
                total_amount?: number;
                merchant?: string;
                date?: string;
                discount?: number;
                tax?: number;
                serviceCharge?: number;
                rounding?: number;
                description?: string;
                categoryId?: string;
                items?: Array<{
                  name?: unknown;
                  qty?: unknown;
                  unit_price?: unknown;
                  subtotal?: unknown;
                  price?: unknown;
                }>;
              };
            };

            if (json.ok && json.data) {
              const d = json.data;
              const rawTotal = typeof d.total_amount === 'number' ? d.total_amount : d.amount;
              setAmount(typeof rawTotal === 'number' && rawTotal > 0 ? Math.round(rawTotal) : '');
              setMerchant(d.merchant ?? '');
              setDescription(d.description ?? (d.merchant ? `Belanja di ${d.merchant}` : ''));
              setDate(d.date ?? getTodayYMD());
              setDiscount(typeof d.discount === 'number' && d.discount > 0 ? Math.round(d.discount) : 0);
              setTax(typeof d.tax === 'number' && Number.isFinite(d.tax) && d.tax > 0 ? Math.round(d.tax) : 0);
              setServiceCharge(
                typeof d.serviceCharge === 'number' && Number.isFinite(d.serviceCharge) && d.serviceCharge > 0
                  ? Math.round(d.serviceCharge)
                  : 0
              );
              setRounding(
                typeof d.rounding === 'number' && Number.isFinite(d.rounding) ? Math.round(d.rounding) : 0
              );

              const normalizedItems: ReceiptLineItem[] = Array.isArray(d.items)
                ? d.items
                    .map((it) => {
                      const name = typeof it?.name === 'string' ? it.name.trim().slice(0, 80) : '';
                      const qty =
                        typeof it?.qty === 'number' && Number.isFinite(it.qty)
                          ? Math.min(999, Math.max(1, Math.round(it.qty)))
                          : 1;
                      const rawSub =
                        typeof it?.subtotal === 'number' && Number.isFinite(it.subtotal)
                          ? it.subtotal
                          : typeof it?.price === 'number' && Number.isFinite(it.price)
                            ? it.price
                            : 0;
                      const subtotal = Math.max(0, Math.round(rawSub));
                      const rawUnit =
                        typeof it?.unit_price === 'number' && Number.isFinite(it.unit_price)
                          ? it.unit_price
                          : subtotal > 0
                            ? subtotal / qty
                            : 0;
                      const unitPrice = Math.max(0, Math.round(rawUnit));
                      return { name, qty, unit_price: unitPrice, subtotal, price: subtotal };
                    })
                    .filter((it) => it.name.length > 0)
                : [];

              setItems(normalizedItems);
              if (d.categoryId && expenseCategories.some((c) => c.id === d.categoryId)) {
                setCategoryId(d.categoryId);
                setSuggestedCategoryId(d.categoryId);
              }
              setScanSource('gemini');
              handledByServer = true;
            }
          }
        } catch {
          // Graceful fallback to on-device Tesseract OCR
        }

        if (scanTokenRef.current !== token) return;

        if (!handledByServer) {
          setScanLabel('Memindai struk...');
          setScanProgress(10);
          const Tesseract = await import('tesseract.js');
          if (scanTokenRef.current !== token) return;

          const workerResult = await Tesseract.recognize(dataUrl, 'ind+eng', {
            logger: (m: { status?: string; progress?: number }) => {
              if (scanTokenRef.current !== token) return;
              if (m.status === 'recognizing text' && typeof m.progress === 'number') {
                setScanProgress(Math.min(99, Math.max(10, Math.round(m.progress * 100))));
              }
            },
          });

          if (scanTokenRef.current !== token) return;

          const parsed = parseReceiptText(workerResult.data?.text ?? '');
          setAmount(typeof parsed.amount === 'number' && parsed.amount > 0 ? parsed.amount : '');
          setMerchant(parsed.merchant ?? '');
          setDescription(parsed.description ?? (parsed.merchant ? `Belanja di ${parsed.merchant}` : ''));
          setDate(parsed.date ?? getTodayYMD());
          setDiscount(typeof parsed.discount === 'number' && parsed.discount > 0 ? parsed.discount : 0);
          setTax(typeof parsed.tax === 'number' && parsed.tax > 0 ? parsed.tax : 0);
          setServiceCharge(
            typeof parsed.serviceCharge === 'number' && parsed.serviceCharge > 0 ? parsed.serviceCharge : 0
          );
          setRounding(typeof parsed.rounding === 'number' ? parsed.rounding : 0);
          setItems(parsed.items);
          if (parsed.categoryId && expenseCategories.some((c) => c.id === parsed.categoryId)) {
            setCategoryId(parsed.categoryId);
            setSuggestedCategoryId(parsed.categoryId);
          }
          setScanSource('ocr');
        }

        if (scanTokenRef.current !== token) return;
        setScanProgress(100);
        setStage('review');
        triggerConfettiBurst();
      } catch {
        URL.revokeObjectURL(immediateUrl);
        if (scanTokenRef.current !== token) return;
        setScanError(
          'Sebagian teks struk sulit terbaca. Pastikan foto cukup terang atau lengkapi nominal secara manual.'
        );
        setScanSource('ocr');
        setStage('review');
      }
    },
    [expenseCategories, stopCameraStream, triggerConfettiBurst]
  );

  const handleShutterClick = () => {
    const video = videoRef.current;
    if (cameraState === 'ready' && video && video.videoWidth > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        nativeCameraInputRef.current?.click();
        return;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            void processReceiptBlob(blob);
          } else {
            nativeCameraInputRef.current?.click();
          }
        },
        'image/jpeg',
        0.92
      );
      return;
    }

    nativeCameraInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processReceiptBlob(file);
    }
    e.target.value = '';
  };

  const handleRetake = () => {
    scanTokenRef.current += 1;
    clearTimers();
    setPhotoZoomOpen(false);
    setShowConfetti(false);
    setSaved(false);
    setValidationError(null);
    setScanError(null);
    setScanProgress(null);
    setTax(0);
    setServiceCharge(0);
    setRounding(0);
    setCameraState('loading');
    setStage('camera');
    setPreviewUrl(null);
  };

  const handleClose = () => {
    scanTokenRef.current += 1;
    clearTimers();
    stopCameraStream();
    onClose();
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newItemName.trim().slice(0, 80);
    const parsedQty = Math.min(999, Math.max(1, Math.round(Number(newItemQty) || 1)));
    const parsedPrice = typeof newItemPrice === 'number' && newItemPrice >= 0 ? Math.round(newItemPrice) : 0;
    if (!cleanName) return;
    setItems((prev) => [
      ...prev,
      {
        name: cleanName,
        qty: parsedQty,
        unit_price: Math.round(parsedPrice / parsedQty),
        subtotal: parsedPrice,
        price: parsedPrice,
      },
    ]);
    setNewItemName('');
    setNewItemQty('1');
    setNewItemPrice('');
    setAddingItem(false);
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const crossCheck = useMemo(
    () =>
      evaluateReceiptCrossCheck({
        items,
        totalAmount: typeof amount === 'number' ? amount : null,
        discount,
        tax,
        serviceCharge,
        rounding,
      }),
    [items, amount, discount, tax, serviceCharge, rounding]
  );

  const showMatchTotalHint = crossCheck.status === 'mismatch' && crossCheck.expectedTotal > 0;

  const handleSlideSaveAttempt = useCallback((): boolean => {
    const parsedAmount = typeof amount === 'number' ? Math.round(amount) : 0;
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setValidationError('Masukkan total belanja lebih dari 0 sebelum menyimpan.');
      setShakeKey((k) => k + 1);
      return false;
    }

    const pickedAccount = state.accounts.find((a) => a.id === accountId) ?? state.accounts[0];
    if (!pickedAccount) {
      setValidationError('Pilih dompet sumber dana terlebih dahulu.');
      setShakeKey((k) => k + 1);
      return false;
    }

    setValidationError(null);
    setSaved(true);

    try {
      navigator.vibrate?.(18);
    } catch {
      // Vibration API optional
    }

    const cleanMerchant = merchant.trim();
    const txDesc =
      description.trim() || (cleanMerchant ? `Belanja di ${cleanMerchant}` : 'Transaksi Scan Struk');

    const noteParts: string[] = [];
    if (items.length > 0) {
      const previewItems = items
        .slice(0, 6)
        .map((it) => `${it.qty > 1 ? `${it.qty}x ` : ''}${it.name}`)
        .join(', ');
      const suffix = items.length > 6 ? ` (+${items.length - 6} lainnya)` : '';
      noteParts.push(`Item: ${previewItems}${suffix}`);
    }
    if (discount > 0) {
      noteParts.push(`Diskon: -${formatCurrency(discount, state.settings.currency, false)}`);
    }

    saveTimerRef.current = window.setTimeout(() => {
      const resolvedCategoryId = categoryId || expenseCategories[0]?.id || 'cat-shopping';
      const pickedCategory = expenseCategories.find((c) => c.id === resolvedCategoryId);
      addTransaction({
        type: 'expense',
        amount: parsedAmount,
        date: date || getTodayYMD(),
        description: txDesc,
        merchant: cleanMerchant || undefined,
        categoryId: resolvedCategoryId,
        accountId: pickedAccount.id,
        memberId: pickedAccount.ownerMemberId ?? state.settings.activeMemberId,
        notes: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
        receiptNote: `Hasil scan nota (${scanSource === 'gemini' ? 'AI Vision' : 'OCR'})`,
      });
      saveTimerRef.current = null;
      onClose();
      onTransactionSaved?.({
        type: 'expense',
        amount: parsedAmount,
        currency: state.settings.currency,
        merchantOrSource: cleanMerchant || txDesc,
        accountName: pickedAccount.name,
        categoryName: pickedCategory?.name,
        source: 'scan',
      });
    }, 420);

    return true;
  }, [
    amount,
    accountId,
    state.accounts,
    state.settings.currency,
    state.settings.activeMemberId,
    merchant,
    description,
    items,
    discount,
    date,
    categoryId,
    expenseCategories,
    scanSource,
    addTransaction,
    onClose,
    onTransactionSaved,
  ]);

  const merchantHintText = `${merchant} ${description}`;

  return (
    <dialog
      ref={dialogRef}
      className={`scanner-dialog${stage === 'review' ? ' is-review' : ''}`}
      aria-labelledby={titleId}
    >
      {/* Hidden file inputs */}
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="visually-hidden"
        onChange={handleFileChange}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="visually-hidden"
        onChange={handleFileChange}
      />

      {/* STAGE 1 & 2: FULL-SCREEN CAMERA / SCANNING */}
      {open && (stage === 'camera' || stage === 'scanning') && (
        <div className="scanner-camera-shell">
          {/* Live camera video layer */}
          {stage === 'camera' && (
            <video
              ref={videoRef}
              className={`scanner-video${cameraState === 'ready' ? ' is-ready' : ''}`}
              playsInline
              muted
              autoPlay
            />
          )}

          {/* Blurred dark background for scanning stage */}
          {stage === 'scanning' && previewUrl && (
            <img
              src={previewUrl}
              alt=""
              className="scanner-bg-blur"
              aria-hidden="true"
            />
          )}

          <div className="scanner-scrim" aria-hidden="true" />

          {/* Top Transparent Bar */}
          <header className="scanner-topbar">
            <button
              type="button"
              className="scanner-glass-btn"
              onClick={stage === 'scanning' ? handleRetake : handleClose}
              aria-label={stage === 'scanning' ? 'Batalkan pemindaian' : 'Kembali'}
            >
              <ArrowLeft size={20} weight="bold" aria-hidden="true" />
            </button>

            <h1 id={titleId} className="scanner-topbar-title">
              AI Scan Struk
            </h1>

            {stage === 'camera' && torchSupported ? (
              <button
                type="button"
                className={`scanner-glass-btn${torchOn ? ' is-active' : ''}`}
                onClick={() => void handleToggleTorch()}
                aria-label={torchOn ? 'Matikan flash' : 'Nyalakan flash'}
                aria-pressed={torchOn}
              >
                {torchOn ? (
                  <Lightning size={20} weight="fill" aria-hidden="true" />
                ) : (
                  <LightningSlash size={20} weight="bold" aria-hidden="true" />
                )}
              </button>
            ) : (
              <div className="scanner-topbar-spacer" aria-hidden="true" />
            )}
          </header>

          {/* Center Viewfinder Frame */}
          <main className="scanner-stage-center">
            <div className={`scanner-frame${stage === 'scanning' ? ' is-scanning' : ''}`}>
              {/* 4 Crisp White Corner Brackets */}
              <span className="scanner-corner scanner-corner-tl" aria-hidden="true" />
              <span className="scanner-corner scanner-corner-tr" aria-hidden="true" />
              <span className="scanner-corner scanner-corner-bl" aria-hidden="true" />
              <span className="scanner-corner scanner-corner-br" aria-hidden="true" />

              {stage === 'camera' && cameraState === 'loading' && (
                <div className="scanner-frame-fallback">
                  <Camera size={32} weight="duotone" aria-hidden="true" />
                  <span>Membuka kamera belakang...</span>
                </div>
              )}

              {stage === 'camera' && cameraState === 'error' && (
                <div className="scanner-frame-fallback">
                  <Camera size={36} weight="duotone" aria-hidden="true" />
                  <strong>Kamera belum tersedia</strong>
                  <p>
                    Izinkan akses kamera atau ketuk tombol kuning untuk mengambil foto / pilih dari Galeri.
                  </p>
                  <button
                    type="button"
                    className="scanner-retry-btn"
                    onClick={() => {
                      setCameraState('loading');
                      setCameraRetryKey((k) => k + 1);
                    }}
                  >
                    Coba Buka Kamera
                  </button>
                </div>
              )}

              {stage === 'scanning' && previewUrl && (
                <div className="scanner-photo-wrap">
                  <img
                    src={previewUrl}
                    alt="Struk yang sedang dipindai"
                    className="scanner-captured-img"
                  />
                  <div className="scanner-laser-line" aria-hidden="true" />
                </div>
              )}
            </div>

            {stage === 'camera' ? (
              <p className="scanner-hint-pill">Arahkan struk di dalam bingkai</p>
            ) : (
              <p className="scanner-status-pill" role="status" aria-live="polite">
                <Sparkle size={16} weight="fill" className="scanner-status-icon" aria-hidden="true" />
                <span>
                  {scanLabel}
                  {scanProgress !== null && scanProgress > 0 && scanProgress < 100
                    ? ` ${scanProgress}%`
                    : ''}
                </span>
              </p>
            )}
          </main>

          {/* Bottom Controls */}
          <footer className="scanner-bottombar">
            {stage === 'camera' ? (
              <>
                <div aria-hidden="true" />
                <button
                  type="button"
                  className="scanner-shutter-btn"
                  onClick={handleShutterClick}
                  aria-label="Ambil foto struk"
                >
                  <span className="scanner-shutter-inner" />
                </button>
                <div className="scanner-gallery-slot">
                  <button
                    type="button"
                    className="scanner-gallery-btn"
                    onClick={() => galleryInputRef.current?.click()}
                    aria-label="Pilih foto struk dari galeri"
                  >
                    <ImageIcon size={22} weight="duotone" aria-hidden="true" />
                    <span>Galeri</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="scanner-scanning-footer">
                <button type="button" className="scanner-cancel-btn" onClick={handleRetake}>
                  Batalkan &amp; Foto Ulang
                </button>
              </div>
            )}
          </footer>
        </div>
      )}

      {/* STAGE 3: TINJAU STRUK */}
      {open && stage === 'review' && (
        <div className="review-shell">
          {/* Thin Confetti Burst */}
          {showConfetti && (
            <div key={confettiKey} className="review-confetti-layer" aria-hidden="true">
              {CONFETTI_PIECES.map((p, idx) => (
                <span
                  key={idx}
                  className="review-confetti-piece"
                  style={
                    {
                      '--cx': p.x,
                      '--cy': p.y,
                      '--cr': p.r,
                      '--cc': p.c,
                      '--cd': p.d,
                      '--cs': p.s,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {/* Header */}
          <header className="review-topbar">
            <button
              type="button"
              className="btn btn-ghost btn-icon-sm"
              onClick={handleRetake}
              aria-label="Foto ulang struk"
            >
              <ArrowLeft size={20} weight="bold" aria-hidden="true" />
            </button>

            <div className="review-topbar-center">
              <h1 id={titleId} className="review-topbar-title">
                Tinjau Struk
              </h1>
              <span className="review-source-pill">
                <Sparkle size={12} weight="fill" aria-hidden="true" />
                {scanSource === 'gemini' ? 'AI Vision' : 'OCR'}
              </span>
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-icon-sm"
              onClick={handleClose}
              aria-label="Tutup pemindai"
            >
              <X size={20} weight="bold" aria-hidden="true" />
            </button>
          </header>

          {/* Scrollable Review Content */}
          <main className="review-scroll">
            <div className="review-container">
              {scanError && (
                <div className="review-alert" role="alert">
                  <WarningCircle size={18} weight="fill" aria-hidden="true" />
                  <span>{scanError}</span>
                </div>
              )}

              {/* Hero Amount + Receipt Thumbnail */}
              <section className="review-card review-hero-card">
                <div className="review-hero-main">
                  <label htmlFor="review-amount" className="review-eyebrow">
                    Total Belanja
                  </label>
                  <CurrencyInput
                    id="review-amount"
                    value={amount}
                    onChange={(val) => {
                      setAmount(val);
                      if (validationError) setValidationError(null);
                    }}
                    currency={state.settings.currency}
                    className="review-amount-input mono-num"
                    placeholder="Rp 0"
                  />
                  {(discount > 0 || crossCheck.status !== 'no_items') && (
                    <div className="review-hero-badges">
                      {crossCheck.status === 'matched' && (
                        <span className="review-crosscheck-badge is-matched">
                          <CheckCircle size={13} weight="fill" aria-hidden="true" />
                          <span>Cocok dengan rincian di struk</span>
                        </span>
                      )}
                      {crossCheck.status === 'mismatch' && (
                        <span className="review-crosscheck-badge is-mismatch">
                          <WarningCircle size={13} weight="fill" aria-hidden="true" />
                          <span>
                            Selisih{' '}
                            {formatCurrency(Math.abs(crossCheck.difference), state.settings.currency, false)}
                          </span>
                        </span>
                      )}
                      {discount > 0 && (
                        <div className="review-discount-chip">
                          <Tag size={13} weight="fill" aria-hidden="true" />
                          <span>
                            Hemat / Diskon {formatCurrency(discount, state.settings.currency, false)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {previewUrl && (
                  <div className="review-thumb-col">
                    <button
                      type="button"
                      className="review-thumb-btn"
                      onClick={() => setPhotoZoomOpen(true)}
                      aria-label="Perbesar foto struk"
                    >
                      <img src={previewUrl} alt="Thumbnail foto struk" />
                      <span className="review-thumb-zoom" aria-hidden="true">
                        <MagnifyingGlassPlus size={14} weight="bold" />
                      </span>
                    </button>
                    <button
                      type="button"
                      className="review-retake-chip"
                      onClick={handleRetake}
                    >
                      <ArrowCounterClockwise size={12} weight="bold" aria-hidden="true" />
                      <span>Foto Ulang</span>
                    </button>
                  </div>
                )}
              </section>

              {/* Merchant & Date */}
              <section className="review-card review-fields-card">
                <div className="field">
                  <label htmlFor="review-merchant" className="field-label">
                    Nama Toko / Merchant
                  </label>
                  <div className="review-merchant-wrap">
                    <BrandLogo
                      text={merchantHintText}
                      size={32}
                      fallback={
                        <span className="review-merchant-fallback" aria-hidden="true">
                          <Receipt size={16} weight="duotone" />
                        </span>
                      }
                    />
                    <input
                      id="review-merchant"
                      type="text"
                      className="input review-merchant-input"
                      value={merchant}
                      onChange={(e) => setMerchant(e.target.value)}
                      placeholder="Indomaret, Alfamidi, CW Coffee Hijas..."
                    />
                  </div>
                </div>

                <div className="review-row-split">
                  <div className="field">
                    <label htmlFor="review-date" className="field-label">
                      Tanggal
                    </label>
                    <input
                      id="review-date"
                      type="date"
                      className="input mono-num"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="review-desc" className="field-label">
                      Catatan Ringkas
                    </label>
                    <input
                      id="review-desc"
                      type="text"
                      className="input"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Otomatis dari nama toko"
                    />
                  </div>
                </div>
              </section>

              {/* Horizontal Category Chips */}
              <section className="review-section">
                <div className="review-section-head">
                  <h2 className="review-section-title">Kategori</h2>
                  {suggestedCategoryId && (
                    <span className="review-ai-hint">
                      <Sparkle size={11} weight="fill" aria-hidden="true" />
                      Disarankan AI
                    </span>
                  )}
                </div>
                <div
                  ref={categoryRailRef}
                  className="review-chip-rail"
                  role="group"
                  aria-label="Pilih kategori pengeluaran"
                >
                  {expenseCategories.map((cat) => {
                    const active = categoryId === cat.id;
                    const isSuggested = suggestedCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className={`review-cat-chip${active ? ' is-selected' : ''}`}
                        aria-pressed={active}
                        onClick={() => setCategoryId(cat.id)}
                      >
                        <span
                          className="review-cat-dot"
                          style={{ background: `${cat.color}22`, color: cat.color }}
                        >
                          <CategoryIcon name={cat.icon} size={15} />
                        </span>
                        <span>{cat.name}</span>
                        {isSuggested && <span className="review-chip-ai">AI</span>}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Horizontal Wallet Chips */}
              <section className="review-section">
                <div className="review-section-head">
                  <h2 className="review-section-title">Dompet</h2>
                </div>
                <div className="review-chip-rail" role="group" aria-label="Pilih dompet sumber dana">
                  {state.accounts.map((acc) => {
                    const active = accountId === acc.id;
                    const bal = getAccountBalance(acc, state.transactions);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        className={`review-wallet-chip${active ? ' is-selected' : ''}`}
                        aria-pressed={active}
                        onClick={() => setAccountId(acc.id)}
                      >
                        <BrandLogo
                          brandKey={acc.brandKey}
                          text={acc.name}
                          size={28}
                          fallback={
                            <span
                              className="review-wallet-fallback"
                              style={{ background: `${acc.color}22`, color: acc.color }}
                            >
                              <AccountTypeIcon type={acc.type} size={15} />
                            </span>
                          }
                        />
                        <div className="review-wallet-meta">
                          <strong>{acc.name}</strong>
                          <span className="mono-num">
                            {formatCurrency(bal, state.settings.currency, state.settings.privacyMode)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Itemized Receipt Breakdown */}
              <section className="review-card review-items-card">
                <div className="review-items-head">
                  <div className="review-items-title-wrap">
                    <h2 className="review-section-title">Rincian Item</h2>
                    <span className="review-count-badge">{items.length}</span>
                  </div>
                  <div className="review-items-actions">
                    {showMatchTotalHint && (
                      <button
                        type="button"
                        className="review-match-btn"
                        onClick={() => setAmount(crossCheck.expectedTotal)}
                      >
                        Cocokkan {formatCurrency(crossCheck.expectedTotal, state.settings.currency, false)}
                      </button>
                    )}
                    <button
                      type="button"
                      className="review-add-item-btn"
                      onClick={() => setAddingItem((v) => !v)}
                    >
                      <Plus size={13} weight="bold" aria-hidden="true" />
                      <span>Tambah</span>
                    </button>
                  </div>
                </div>

                {crossCheck.status === 'mismatch' && (
                  <div className="review-crosscheck-callout" role="status">
                    <WarningCircle size={16} weight="fill" aria-hidden="true" />
                    <span>
                      {crossCheck.difference > 0
                        ? `Total Belanja lebih besar ${formatCurrency(crossCheck.difference, state.settings.currency, false)} dari total rincian (${formatCurrency(crossCheck.expectedTotal, state.settings.currency, false)}). Kemungkinan ada item atau biaya yang belum terbaca di struk.`
                        : `Total rincian (${formatCurrency(crossCheck.expectedTotal, state.settings.currency, false)}) lebih besar ${formatCurrency(Math.abs(crossCheck.difference), state.settings.currency, false)} dari Total Belanja. Periksa kembali diskon atau harga item.`}
                    </span>
                  </div>
                )}

                {addingItem && (
                  <form className="review-add-item-form" onSubmit={handleAddItem}>
                    <input
                      type="text"
                      className="input"
                      placeholder="Nama item (mis. Kopi Susu)"
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      required
                    />
                    <div className="review-add-item-row">
                      <input
                        type="number"
                        min={1}
                        max={999}
                        className="input mono-num"
                        placeholder="Qty"
                        aria-label="Jumlah item"
                        value={newItemQty}
                        onChange={(e) => setNewItemQty(e.target.value)}
                      />
                      <CurrencyInput
                        value={newItemPrice}
                        onChange={setNewItemPrice}
                        currency={state.settings.currency}
                        placeholder="Harga subtotal"
                        aria-label="Subtotal harga item"
                      />
                      <button type="submit" className="btn btn-primary btn-sm">
                        Ok
                      </button>
                    </div>
                  </form>
                )}

                {items.length === 0 &&
                discount <= 0 &&
                tax <= 0 &&
                serviceCharge <= 0 &&
                rounding === 0 &&
                !addingItem ? (
                  <p className="review-empty-items">
                    Rincian item belum terdeteksi otomatis. Kamu tetap bisa langsung menyimpan atau menambah item secara manual.
                  </p>
                ) : (
                  <>
                    <ul className="review-items-list">
                      {items.map((item, idx) => (
                        <li key={`${item.name}-${idx}`} className="review-item-row">
                          <div className="review-item-info">
                            <span className="review-item-qty mono-num">{item.qty}×</span>
                            <div className="review-item-text">
                              <span className="review-item-name">{item.name}</span>
                              {item.qty > 1 && item.unit_price > 0 && (
                                <span className="review-item-unit mono-num">
                                  @ {formatCurrency(item.unit_price, state.settings.currency, false)}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="review-item-right">
                            <span className="review-item-price mono-num">
                              {item.subtotal > 0
                                ? formatCurrency(item.subtotal, state.settings.currency, false)
                                : '—'}
                            </span>
                            <button
                              type="button"
                              className="review-item-del"
                              onClick={() => handleRemoveItem(idx)}
                              aria-label={`Hapus item ${item.name}`}
                            >
                              <Trash size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      ))}

                      {discount > 0 && (
                        <li className="review-item-row is-discount">
                          <div className="review-item-info">
                            <Tag size={14} weight="fill" aria-hidden="true" />
                            <span className="review-item-name">Diskon / Voucher</span>
                          </div>
                          <div className="review-item-right">
                            <span className="review-item-price mono-num">
                              -{formatCurrency(discount, state.settings.currency, false)}
                            </span>
                            <button
                              type="button"
                              className="review-item-del"
                              onClick={() => setDiscount(0)}
                              aria-label="Hapus potongan diskon"
                            >
                              <X size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      )}

                      {serviceCharge > 0 && (
                        <li className="review-item-row is-adjustment">
                          <div className="review-item-info">
                            <Receipt size={14} aria-hidden="true" />
                            <span className="review-item-name">Biaya Layanan</span>
                          </div>
                          <div className="review-item-right">
                            <span className="review-item-price mono-num">
                              +{formatCurrency(serviceCharge, state.settings.currency, false)}
                            </span>
                            <button
                              type="button"
                              className="review-item-del"
                              onClick={() => setServiceCharge(0)}
                              aria-label="Hapus biaya layanan"
                            >
                              <X size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      )}

                      {tax > 0 && (
                        <li className="review-item-row is-adjustment">
                          <div className="review-item-info">
                            <Receipt size={14} aria-hidden="true" />
                            <span className="review-item-name">Pajak / PPN / PB1</span>
                          </div>
                          <div className="review-item-right">
                            <span className="review-item-price mono-num">
                              +{formatCurrency(tax, state.settings.currency, false)}
                            </span>
                            <button
                              type="button"
                              className="review-item-del"
                              onClick={() => setTax(0)}
                              aria-label="Hapus pajak"
                            >
                              <X size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      )}

                      {rounding !== 0 && (
                        <li className="review-item-row is-adjustment">
                          <div className="review-item-info">
                            <Receipt size={14} aria-hidden="true" />
                            <span className="review-item-name">Pembulatan</span>
                          </div>
                          <div className="review-item-right">
                            <span className="review-item-price mono-num">
                              {rounding > 0 ? '+' : '-'}
                              {formatCurrency(Math.abs(rounding), state.settings.currency, false)}
                            </span>
                            <button
                              type="button"
                              className="review-item-del"
                              onClick={() => setRounding(0)}
                              aria-label="Hapus pembulatan"
                            >
                              <X size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      )}
                    </ul>

                    {items.length > 0 && (
                      <div className="review-items-summary">
                        <div className="review-summary-row">
                          <span>Subtotal Item</span>
                          <strong className="mono-num">
                            {formatCurrency(crossCheck.itemsSum, state.settings.currency, false)}
                          </strong>
                        </div>
                        {crossCheck.hasAdjustments && (
                          <div className="review-summary-row is-total">
                            <span>Total Rincian</span>
                            <strong className="mono-num">
                              {formatCurrency(crossCheck.expectedTotal, state.settings.currency, false)}
                            </strong>
                          </div>
                        )}
                        {crossCheck.status === 'matched' && (
                          <div className="review-summary-status is-matched">
                            <CheckCircle size={13} weight="fill" aria-hidden="true" />
                            <span>Cocok dengan rincian di struk</span>
                          </div>
                        )}
                        {crossCheck.status === 'mismatch' && (
                          <div className="review-summary-status is-mismatch">
                            <WarningCircle size={13} weight="fill" aria-hidden="true" />
                            <span>
                              Selisih{' '}
                              {formatCurrency(Math.abs(crossCheck.difference), state.settings.currency, false)} dari Total Belanja
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>
          </main>

          {/* Sticky Bottom Slide-to-Save Bar */}
          <footer className="review-footer">
            <div className="review-footer-inner">
              {validationError && (
                <div className="review-validation-msg" role="alert">
                  <WarningCircle size={15} weight="fill" aria-hidden="true" />
                  <span>{validationError}</span>
                </div>
              )}
              <SlideToSaveControl
                saved={saved}
                errorShakeKey={shakeKey}
                onAttemptSave={handleSlideSaveAttempt}
              />
            </div>
          </footer>

          {/* Full-screen Zoom Lightbox */}
          {photoZoomOpen && previewUrl && (
            <div className="review-lightbox" onClick={() => setPhotoZoomOpen(false)}>
              <div className="review-lightbox-bar" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="scanner-glass-btn"
                  onClick={() => setPhotoZoomOpen(false)}
                  aria-label="Tutup pratinjau foto"
                >
                  <X size={20} weight="bold" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="scanner-retake-pill"
                  onClick={handleRetake}
                >
                  <ArrowCounterClockwise size={15} weight="bold" aria-hidden="true" />
                  <span>Foto Ulang</span>
                </button>
              </div>
              <img
                src={previewUrl}
                alt="Foto struk ukuran penuh"
                className="review-lightbox-img"
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
