import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle, Image as ImageIcon, Scan, WarningCircle } from '@phosphor-icons/react';
import { ModalDialog } from './ModalDialog';
import { CurrencyInput } from './CurrencyInput';
import { useFinance } from '../context/FinanceContext';
import { compressReceiptImage } from '../utils/image';
import { parseReceiptText } from '../utils/receiptParser';
import { getTodayYMD } from '../utils/format';

export interface ReceiptPrefill {
  type?: 'expense' | 'income';
  amount?: number;
  merchant?: string;
  description?: string;
  date?: string;
  categoryId?: string;
  receiptNote?: string;
}

interface ReceiptScannerModalProps {
  open: boolean;
  onClose: () => void;
  onApply: (prefill: ReceiptPrefill) => void;
}

export function ReceiptScannerModal({ open, onClose, onApply }: ReceiptScannerModalProps) {
  const { state } = useFinance();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraFileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [scanDone, setScanDone] = useState(false);
  const [scanSource, setScanSource] = useState<'gemini' | 'ocr' | null>(null);

  // Editable extracted fields
  const [amount, setAmount] = useState<number | ''>('');
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayYMD());
  const [categoryId, setCategoryId] = useState('cat-shopping');

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const stopCamera = () => {
    stopCameraStream();
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [open]);

  const resetAll = () => {
    stopCamera();
    setPreviewUrl(null);
    setScanning(false);
    setProgress(0);
    setStatusText('');
    setError(null);
    setScanDone(false);
    setScanSource(null);
    setAmount('');
    setMerchant('');
    setDescription('');
    setDate(getTodayYMD());
    setCategoryId('cat-shopping');
  };

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  const processReceiptBlob = async (file: File | Blob) => {
    stopCamera();
    setError(null);
    setScanDone(false);
    setScanning(true);
    setProgress(15);
    setStatusText('Menyiapkan gambar nota...');

    try {
      const { base64, dataUrl, mimeType } = await compressReceiptImage(file, 1280, 0.84);
      setPreviewUrl(dataUrl);
      setProgress(30);
      setStatusText('Membaca isi nota...');

      // Try server Gemini Vision endpoint first if configured
      let handledByServer = false;
      try {
        const res = await fetch('/api/scan-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: base64, mimeType }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            ok: boolean;
            useClientOcr?: boolean;
            data?: {
              amount?: number;
              merchant?: string;
              date?: string;
              description?: string;
              categoryId?: string;
            };
          };
          if (json.ok && json.data) {
            if (json.data.amount) setAmount(json.data.amount);
            if (json.data.merchant) setMerchant(json.data.merchant);
            if (json.data.description) setDescription(json.data.description);
            if (json.data.date) setDate(json.data.date);
            if (json.data.categoryId) setCategoryId(json.data.categoryId);
            setScanSource('gemini');
            handledByServer = true;
          }
        }
      } catch {
        // Fallback to client OCR
      }

      if (!handledByServer) {
        setStatusText('Memindai teks nota di perangkat (OCR)...');
        setProgress(45);
        const Tesseract = await import('tesseract.js');
        const workerResult = await Tesseract.recognize(dataUrl, 'ind+eng', {
          logger: (m: { status?: string; progress?: number }) => {
            if (m.status === 'recognizing text' && typeof m.progress === 'number') {
              const pct = 45 + Math.round(m.progress * 50);
              setProgress(pct);
              setStatusText(`Memindai teks nota... ${Math.round(m.progress * 100)}%`);
            }
          },
        });

        const parsed = parseReceiptText(workerResult.data?.text ?? '');
        if (parsed.amount) setAmount(parsed.amount);
        if (parsed.merchant) setMerchant(parsed.merchant);
        if (parsed.description) setDescription(parsed.description);
        if (parsed.date) setDate(parsed.date);
        if (parsed.categoryId) setCategoryId(parsed.categoryId);
        setScanSource('ocr');
      }

      setProgress(100);
      setStatusText('Selesai! Periksa hasil pembacaan sebelum menyimpan.');
      setScanDone(true);
    } catch {
      setError('Gagal memindai nota. Pastikan gambar jelas & pencahayaan cukup, atau isi nominal secara manual.');
      setScanDone(true);
    } finally {
      setScanning(false);
    }
  };

  const handleOpenLiveCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraFileRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      // Fallback to native camera input on mobile/permission denial
      cameraFileRef.current?.click();
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) void processReceiptBlob(blob);
      },
      'image/jpeg',
      0.86
    );
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processReceiptBlob(file);
    e.target.value = '';
  };

  const handleApply = () => {
    onApply({
      type: 'expense',
      amount: typeof amount === 'number' && amount > 0 ? amount : undefined,
      merchant: merchant.trim() || undefined,
      description: description.trim() || (merchant.trim() ? `Belanja di ${merchant.trim()}` : 'Transaksi Nota'),
      date,
      categoryId,
      receiptNote: `Hasil scan nota (${scanSource === 'gemini' ? 'AI Vision' : 'OCR'})`,
    });
    resetAll();
    onClose();
  };

  const expenseCategories = state.categories.filter((c) => c.type === 'expense');

  return (
    <ModalDialog open={open} onClose={handleClose} title="Scan Nota / Struk Belanja">
      <div className="dialog-body form-grid">
        {/* Source Picker */}
        {!cameraActive && !scanning && !scanDone && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Foto struk langsung dari kamera atau pilih dari galeri. Artha akan membaca nominal, toko, dan tanggal otomatis.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: 88, flexDirection: 'column', gap: 8, borderRadius: 16 }}
                onClick={() => void handleOpenLiveCamera()}
              >
                <Camera size={26} weight="duotone" aria-hidden="true" />
                <span>Buka Kamera</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 88, flexDirection: 'column', gap: 8, borderRadius: 16 }}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImageIcon size={26} weight="duotone" aria-hidden="true" />
                <span>Pilih dari Galeri</span>
              </button>
            </div>
          </div>
        )}

        {/* Hidden Inputs */}
        <input
          ref={cameraFileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="visually-hidden"
          onChange={handleFilePick}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="visually-hidden"
          onChange={handleFilePick}
        />

        {/* Live Camera Viewfinder */}
        {cameraActive && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', background: '#000' }}>
              <video
                ref={videoRef}
                playsInline
                muted
                style={{ width: '100%', maxHeight: 340, objectFit: 'cover', display: 'block' }}
              />
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={handleCaptureFrame}>
                <Scan size={17} weight="bold" aria-hidden="true" />
                Ambil Foto Nota
              </button>
              <button type="button" className="btn btn-secondary" onClick={stopCamera}>
                Batal
              </button>
            </div>
          </div>
        )}

        {/* Scanning Progress */}
        {scanning && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', padding: '12px 0' }}>
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Preview nota yang dipindai"
                style={{ maxHeight: 160, borderRadius: 12, objectFit: 'contain', border: '1px solid var(--border-subtle)' }}
              />
            )}
            <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{statusText}</div>
            <div className="progress-track" style={{ maxWidth: 280 }}>
              <div
                className="progress-fill"
                style={{ width: `${progress}%`, background: 'var(--hero-teal)' }}
              />
            </div>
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
            }}
          >
            <WarningCircle size={16} weight="fill" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Review & Edit Extracted Result */}
        {scanDone && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span className="badge badge-emerald">
                <CheckCircle size={13} weight="fill" aria-hidden="true" />
                {scanSource === 'gemini' ? 'Terbaca dengan AI Vision' : 'Terbaca dengan OCR'}
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetAll}>
                Scan Ulang
              </button>
            </div>

            {previewUrl && (
              <img
                src={previewUrl}
                alt="Foto nota"
                style={{ maxHeight: 120, borderRadius: 10, objectFit: 'contain', background: 'var(--bg-subtle)' }}
              />
            )}

            <div className="field">
              <label htmlFor="scan-amount" className="field-label">Nominal Terbaca</label>
              <CurrencyInput
                id="scan-amount"
                value={amount}
                onChange={setAmount}
                currency={state.settings.currency}
                style={{ fontSize: '1.1rem', fontWeight: 700 }}
              />
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="scan-merchant" className="field-label">Toko / Merchant</label>
                <input
                  id="scan-merchant"
                  type="text"
                  className="input"
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder="Indomaret, Pertamina, dll."
                />
              </div>
              <div className="field">
                <label htmlFor="scan-date" className="field-label">Tanggal</label>
                <input
                  id="scan-date"
                  type="date"
                  className="input mono-num"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="scan-desc" className="field-label">Deskripsi</label>
                <input
                  id="scan-desc"
                  type="text"
                  className="input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="scan-cat" className="field-label">Kategori</label>
                <select
                  id="scan-cat"
                  className="select"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn btn-secondary" onClick={handleClose}>
          Tutup
        </button>
        {scanDone && (
          <button type="button" className="btn btn-primary" onClick={handleApply}>
            Gunakan untuk Catat Transaksi
          </button>
        )}
      </div>
    </ModalDialog>
  );
}
