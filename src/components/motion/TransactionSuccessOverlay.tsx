import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import { ArthaMascot } from '../mascot/ArthaMascot';
import type { CurrencyCode } from '../../types/finance';
import { formatCurrency } from '../../utils/format';
import {
  isCelebrationSoundMuted,
  playCelebrationChime,
  setCelebrationSoundMuted,
} from '../../utils/celebrationSound';

export interface TransactionCelebrationPayload {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  currency?: CurrencyCode;
  merchantOrSource?: string;
  accountName?: string;
  categoryName?: string;
  source?: 'scan' | 'manual';
}

export interface TransactionSuccessOverlayProps {
  payload: TransactionCelebrationPayload | null;
  onDismiss: () => void;
  autoCloseMs?: number;
}

interface IncomingCoinSpec {
  id: number;
  fromX: number;
  fromY: number;
  size: number;
  delay: number;
  rotate: number;
}

interface ConfettiSpec {
  id: number;
  leftPct: number;
  driftX: number;
  delay: number;
  duration: number;
  color: string;
  shape: 'rect' | 'circle' | 'diamond';
  size: number;
  rotate: number;
}

interface StarSpec {
  id: number;
  x: number;
  y: number;
  size: number;
  delay: number;
  color: string;
}

interface FloatingReceiptSpec {
  id: number;
  toX: number;
  toY: number;
  rotate: number;
  delay: number;
  scale: number;
}

interface OutgoingCoinSpec {
  id: number;
  toX: number;
  toY: number;
  delay: number;
  size: number;
}

interface GentleParticleSpec {
  id: number;
  leftPct: number;
  topPct: number;
  driftX: number;
  driftY: number;
  size: number;
  delay: number;
  duration: number;
  color: string;
}

const INCOMING_COINS: IncomingCoinSpec[] = [
  { id: 1, fromX: -148, fromY: -120, size: 28, delay: 0.04, rotate: -140 },
  { id: 2, fromX: -94, fromY: -168, size: 24, delay: 0.1, rotate: 120 },
  { id: 3, fromX: -28, fromY: -188, size: 30, delay: 0.16, rotate: -160 },
  { id: 4, fromX: 34, fromY: -186, size: 25, delay: 0.22, rotate: 150 },
  { id: 5, fromX: 98, fromY: -164, size: 29, delay: 0.28, rotate: -125 },
  { id: 6, fromX: 152, fromY: -116, size: 24, delay: 0.34, rotate: 135 },
  { id: 7, fromX: -122, fromY: -62, size: 22, delay: 0.38, rotate: -110 },
  { id: 8, fromX: 126, fromY: -56, size: 22, delay: 0.42, rotate: 115 },
];

const INCOME_STARS: StarSpec[] = [
  { id: 1, x: -96, y: -48, size: 24, delay: 0.18, color: '#FFF6B8' },
  { id: 2, x: 98, y: -56, size: 28, delay: 0.26, color: '#FFE066' },
  { id: 3, x: -82, y: 42, size: 18, delay: 0.36, color: '#A7F3D0' },
  { id: 4, x: 88, y: 36, size: 20, delay: 0.44, color: '#FEF08A' },
  { id: 5, x: 0, y: -102, size: 22, delay: 0.32, color: '#FFFFFF' },
];

const INCOME_CONFETTI: ConfettiSpec[] = [
  { id: 1, leftPct: 6, driftX: 28, delay: 0.05, duration: 2.35, color: '#FFE066', shape: 'rect', size: 11, rotate: 340 },
  { id: 2, leftPct: 12, driftX: -22, delay: 0.18, duration: 2.6, color: '#34D399', shape: 'circle', size: 8, rotate: 180 },
  { id: 3, leftPct: 17, driftX: 34, delay: 0.32, duration: 2.45, color: '#FEF3C7', shape: 'diamond', size: 10, rotate: 420 },
  { id: 4, leftPct: 22, driftX: -18, delay: 0.12, duration: 2.8, color: '#F59E0B', shape: 'rect', size: 12, rotate: -310 },
  { id: 5, leftPct: 27, driftX: 24, delay: 0.44, duration: 2.5, color: '#6EE7B7', shape: 'circle', size: 9, rotate: 240 },
  { id: 6, leftPct: 31, driftX: -30, delay: 0.25, duration: 2.3, color: '#FBBF24', shape: 'rect', size: 10, rotate: 380 },
  { id: 7, leftPct: 36, driftX: 16, delay: 0.08, duration: 2.7, color: '#FFFFFF', shape: 'diamond', size: 9, rotate: -290 },
  { id: 8, leftPct: 40, driftX: -26, delay: 0.52, duration: 2.4, color: '#10B981', shape: 'rect', size: 12, rotate: 320 },
  { id: 9, leftPct: 45, driftX: 20, delay: 0.15, duration: 2.65, color: '#FFE066', shape: 'circle', size: 8, rotate: 190 },
  { id: 10, leftPct: 49, driftX: -14, delay: 0.38, duration: 2.35, color: '#A7F3D0', shape: 'rect', size: 11, rotate: -360 },
  { id: 11, leftPct: 54, driftX: 30, delay: 0.04, duration: 2.55, color: '#FBBF24', shape: 'diamond', size: 10, rotate: 410 },
  { id: 12, leftPct: 58, driftX: -24, delay: 0.28, duration: 2.75, color: '#34D399', shape: 'rect', size: 10, rotate: -260 },
  { id: 13, leftPct: 63, driftX: 22, delay: 0.48, duration: 2.4, color: '#FEF9C3', shape: 'circle', size: 9, rotate: 220 },
  { id: 14, leftPct: 68, driftX: -28, delay: 0.16, duration: 2.6, color: '#F59E0B', shape: 'rect', size: 12, rotate: 350 },
  { id: 15, leftPct: 72, driftX: 18, delay: 0.34, duration: 2.45, color: '#6EE7B7', shape: 'diamond', size: 9, rotate: -330 },
  { id: 16, leftPct: 77, driftX: -20, delay: 0.09, duration: 2.7, color: '#FFE066', shape: 'rect', size: 11, rotate: 390 },
  { id: 17, leftPct: 82, driftX: 26, delay: 0.42, duration: 2.5, color: '#FFFFFF', shape: 'circle', size: 7, rotate: 200 },
  { id: 18, leftPct: 87, driftX: -32, delay: 0.2, duration: 2.35, color: '#10B981', shape: 'diamond', size: 10, rotate: -400 },
  { id: 19, leftPct: 92, driftX: 14, delay: 0.36, duration: 2.65, color: '#FBBF24', shape: 'rect', size: 11, rotate: 280 },
  { id: 20, leftPct: 15, driftX: 20, delay: 0.62, duration: 2.35, color: '#FFE066', shape: 'rect', size: 9, rotate: -290 },
  { id: 21, leftPct: 29, driftX: -16, delay: 0.72, duration: 2.4, color: '#34D399', shape: 'diamond', size: 10, rotate: 360 },
  { id: 22, leftPct: 44, driftX: 28, delay: 0.66, duration: 2.5, color: '#FEF08A', shape: 'circle', size: 8, rotate: 210 },
  { id: 23, leftPct: 59, driftX: -22, delay: 0.78, duration: 2.3, color: '#6EE7B7', shape: 'rect', size: 10, rotate: -340 },
  { id: 24, leftPct: 74, driftX: 24, delay: 0.68, duration: 2.45, color: '#F59E0B', shape: 'circle', size: 8, rotate: 240 },
  { id: 25, leftPct: 85, driftX: -18, delay: 0.75, duration: 2.35, color: '#A7F3D0', shape: 'rect', size: 11, rotate: 310 },
  { id: 26, leftPct: 50, driftX: 12, delay: 0.58, duration: 2.55, color: '#FFFFFF', shape: 'diamond', size: 9, rotate: -280 },
];

const FLOATING_RECEIPTS: FloatingReceiptSpec[] = [
  { id: 1, toX: 118, toY: -98, rotate: 24, delay: 0.08, scale: 1 },
  { id: 2, toX: 154, toY: -44, rotate: 38, delay: 0.24, scale: 0.82 },
  { id: 3, toX: -124, toY: -86, rotate: -26, delay: 0.16, scale: 0.88 },
];

const OUTGOING_COINS: OutgoingCoinSpec[] = [
  { id: 1, toX: 96, toY: -128, delay: 0.12, size: 22 },
  { id: 2, toX: 142, toY: -78, delay: 0.28, size: 18 },
  { id: 3, toX: -102, toY: -116, delay: 0.2, size: 20 },
];

const EXPENSE_PARTICLES: GentleParticleSpec[] = [
  { id: 1, leftPct: 12, topPct: 74, driftX: 14, driftY: -72, size: 8, delay: 0.1, duration: 2.8, color: 'rgba(255, 221, 189, 0.72)' },
  { id: 2, leftPct: 20, topPct: 62, driftX: -12, driftY: -64, size: 6, delay: 0.35, duration: 3.1, color: 'rgba(244, 162, 134, 0.62)' },
  { id: 3, leftPct: 28, topPct: 80, driftX: 18, driftY: -84, size: 10, delay: 0.2, duration: 3.2, color: 'rgba(255, 244, 228, 0.6)' },
  { id: 4, leftPct: 35, topPct: 32, driftX: -16, driftY: -54, size: 7, delay: 0.45, duration: 2.9, color: 'rgba(153, 214, 219, 0.56)' },
  { id: 5, leftPct: 44, topPct: 78, driftX: 10, driftY: -68, size: 6, delay: 0.15, duration: 3.0, color: 'rgba(255, 221, 189, 0.66)' },
  { id: 6, leftPct: 56, topPct: 26, driftX: 20, driftY: -58, size: 8, delay: 0.28, duration: 3.3, color: 'rgba(255, 244, 228, 0.58)' },
  { id: 7, leftPct: 64, topPct: 72, driftX: -14, driftY: -76, size: 9, delay: 0.42, duration: 2.9, color: 'rgba(153, 214, 219, 0.52)' },
  { id: 8, leftPct: 72, topPct: 54, driftX: 22, driftY: -62, size: 7, delay: 0.18, duration: 3.1, color: 'rgba(244, 162, 134, 0.6)' },
  { id: 9, leftPct: 80, topPct: 76, driftX: -18, driftY: -80, size: 11, delay: 0.3, duration: 3.4, color: 'rgba(255, 221, 189, 0.54)' },
  { id: 10, leftPct: 88, topPct: 38, driftX: -10, driftY: -56, size: 6, delay: 0.5, duration: 2.8, color: 'rgba(255, 244, 228, 0.64)' },
  { id: 11, leftPct: 16, topPct: 34, driftX: 16, driftY: -52, size: 7, delay: 0.22, duration: 3.2, color: 'rgba(153, 214, 219, 0.5)' },
  { id: 12, leftPct: 84, topPct: 62, driftX: 12, driftY: -66, size: 8, delay: 0.38, duration: 3.0, color: 'rgba(244, 162, 134, 0.55)' },
  { id: 13, leftPct: 48, topPct: 86, driftX: -12, driftY: -70, size: 6, delay: 0.6, duration: 2.9, color: 'rgba(255, 244, 228, 0.52)' },
  { id: 14, leftPct: 76, topPct: 24, driftX: 14, driftY: -48, size: 7, delay: 0.48, duration: 3.1, color: 'rgba(255, 221, 189, 0.6)' },
];

function GoldCoinGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="#FFD44D" stroke="#C78207" strokeWidth="2.2" />
      <circle cx="16" cy="16" r="9.5" fill="#FFE88A" stroke="#D9940C" strokeWidth="1.2" strokeDasharray="2.5 2" />
      <path d="M16 10.5V21.5M12.5 13.8H19.5" stroke="#A66400" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function SoftCoinGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="13.5" fill="#FFE2B8" stroke="#D97F5D" strokeWidth="2" />
      <circle cx="16" cy="16" r="8.5" stroke="#F4A784" strokeWidth="1.4" opacity="0.9" />
      <path d="M13 16H19" stroke="#C96A49" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function MiniReceiptGlyph({ scale }: { scale: number }) {
  const width = Math.round(30 * scale);
  const height = Math.round(38 * scale);
  return (
    <svg width={width} height={height} viewBox="0 0 30 38" fill="none" aria-hidden="true">
      <path
        d="M3 5C3 3.34315 4.34315 2 6 2H24C25.6569 2 27 3.34315 27 5V35L23 32.2L19 35L15 32.2L11 35L7 32.2L3 35V5Z"
        fill="#FFFBF5"
        stroke="#E4B8A4"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <rect x="7" y="8" width="10" height="2.4" rx="1.2" fill="#E8846B" />
      <rect x="7" y="14" width="16" height="2" rx="1" fill="#D5C8BE" />
      <rect x="7" y="19" width="13" height="2" rx="1" fill="#D5C8BE" />
      <rect x="7" y="24" width="9" height="2" rx="1" fill="#70A3AE" />
    </svg>
  );
}

function FourPointStar({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 1.5L14.6 9.4L22.5 12L14.6 14.6L12 22.5L9.4 14.6L1.5 12L9.4 9.4L12 1.5Z"
        fill={color}
      />
    </svg>
  );
}

function formatSubtitle(payload: TransactionCelebrationPayload): string {
  const parts: string[] = [];
  const mainLabel = payload.merchantOrSource?.trim();
  const accountLabel = payload.accountName?.trim();
  if (mainLabel) parts.push(mainLabel);
  if (accountLabel && accountLabel !== mainLabel) parts.push(accountLabel);
  if (parts.length === 0) {
    return payload.type === 'income' ? 'Saldo keluarga bertambah' : 'Buku besar diperbarui';
  }
  return parts.join(' · ');
}

export function TransactionSuccessOverlay({
  payload,
  onDismiss,
  autoCloseMs = 3600,
}: TransactionSuccessOverlayProps) {
  const shouldReduceMotion = useReducedMotion();
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isCelebrationSoundMuted());

  useEffect(() => {
    if (!payload) return;

    playCelebrationChime(payload.type);

    const timer = window.setTimeout(() => {
      onDismiss();
    }, autoCloseMs);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onDismiss();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [payload, autoCloseMs, onDismiss]);

  const handleToggleSound = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const nextMuted = !soundMuted;
    setSoundMuted(nextMuted);
    setCelebrationSoundMuted(nextMuted);
  };

  const isIncome = payload?.type === 'income';
  const badgeLabel = payload
    ? payload.type === 'income'
      ? (payload.categoryName ?? 'Saldo Bertambah')
      : payload.source === 'scan'
        ? 'Scan Nota'
        : (payload.categoryName ?? 'Pengeluaran')
    : '';
  const amountPrefix = isIncome ? '+' : '-';
  const formattedAmount = payload
    ? `${amountPrefix}${formatCurrency(payload.amount, payload.currency ?? 'IDR', false)}`
    : '';

  return (
    <AnimatePresence>
      {payload && (
        <motion.div
          key={payload.id}
          className={`tx-celebration-overlay ${isIncome ? 'is-income' : 'is-expense'}`}
          role="dialog"
          aria-modal="true"
          aria-live="polite"
          aria-label={isIncome ? 'Pemasukan Masuk' : 'Pengeluaran Tercatat'}
          onClick={onDismiss}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.16 : 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Auto-close subtle progress indicator */}
          {!shouldReduceMotion && (
            <div className="tx-celebration-progress-track" aria-hidden="true">
              <motion.div
                className="tx-celebration-progress-fill"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: autoCloseMs / 1000, ease: 'linear' }}
              />
            </div>
          )}

          {/* Top bar with optional Web Audio mute toggle */}
          <div className="tx-celebration-topbar">
            <span className="tx-celebration-spacer" aria-hidden="true" />
            <button
              type="button"
              className="tx-celebration-sound-btn"
              onClick={handleToggleSound}
              aria-label={soundMuted ? 'Aktifkan suara notifikasi' : 'Bisukan suara notifikasi'}
              aria-pressed={soundMuted}
            >
              {soundMuted ? (
                <SpeakerSlash size={20} weight="bold" aria-hidden="true" />
              ) : (
                <SpeakerHigh size={20} weight="bold" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Ambient decorative layer: Income rays + confetti OR Expense gentle particles */}
          {!shouldReduceMotion && isIncome && (
            <>
              <motion.div
                className="tx-celebration-sunburst"
                aria-hidden="true"
                initial={{ scale: 0.72, opacity: 0, rotate: -12 }}
                animate={{ scale: 1.12, opacity: 0.42, rotate: 28 }}
                transition={{ duration: 3.6, ease: 'easeOut' }}
              >
                <svg viewBox="0 0 400 400" className="tx-celebration-sunburst-svg">
                  <g fill="rgba(255, 245, 190, 0.52)">
                    {Array.from({ length: 12 }).map((_, idx) => (
                      <polygon
                        key={idx}
                        points="200,200 184,0 216,0"
                        transform={`rotate(${idx * 30} 200 200)`}
                      />
                    ))}
                  </g>
                </svg>
              </motion.div>

              <div className="tx-celebration-confetti-layer" aria-hidden="true">
                {INCOME_CONFETTI.map((piece) => (
                  <motion.span
                    key={piece.id}
                    className={`tx-confetti-piece is-${piece.shape}`}
                    style={{
                      left: `${piece.leftPct}%`,
                      width: piece.shape === 'rect' ? piece.size * 0.62 : piece.size,
                      height: piece.size,
                      backgroundColor: piece.color,
                    }}
                    initial={{ y: -32, x: 0, opacity: 0, rotate: 0, scale: 0.85 }}
                    animate={{
                      y: '108vh',
                      x: [0, piece.driftX, -piece.driftX * 0.45, piece.driftX * 0.7],
                      opacity: [0, 1, 1, 0.85, 0],
                      rotate: piece.rotate,
                      scale: [0.85, 1, 0.96, 0.9],
                    }}
                    transition={{
                      duration: piece.duration,
                      delay: piece.delay,
                      ease: 'easeIn',
                    }}
                  />
                ))}
              </div>
            </>
          )}

          {!shouldReduceMotion && !isIncome && (
            <div className="tx-celebration-confetti-layer" aria-hidden="true">
              {EXPENSE_PARTICLES.map((dot) => (
                <motion.span
                  key={dot.id}
                  className="tx-gentle-particle"
                  style={{
                    left: `${dot.leftPct}%`,
                    top: `${dot.topPct}%`,
                    width: dot.size,
                    height: dot.size,
                    backgroundColor: dot.color,
                  }}
                  initial={{ x: 0, y: 0, opacity: 0, scale: 0.6 }}
                  animate={{
                    x: dot.driftX,
                    y: dot.driftY,
                    opacity: [0, 0.85, 0.6, 0],
                    scale: [0.6, 1, 0.75],
                  }}
                  transition={{
                    duration: dot.duration,
                    delay: dot.delay,
                    ease: 'easeOut',
                  }}
                />
              ))}
            </div>
          )}

          {/* Center celebration stage */}
          <div className="tx-celebration-center">
            <div className="tx-celebration-stage">
              {/* Pulsing halo behind mascot */}
              <motion.div
                className={`tx-celebration-halo ${isIncome ? 'is-income' : 'is-expense'}`}
                aria-hidden="true"
                initial={shouldReduceMotion ? { opacity: 0.45 } : { scale: 0.72, opacity: 0 }}
                animate={
                  shouldReduceMotion
                    ? { opacity: 0.45 }
                    : isIncome
                      ? { scale: [0.78, 1.18, 1.02, 1.1], opacity: [0, 0.9, 0.62, 0.75] }
                      : { scale: [0.88, 1.06, 1], opacity: [0, 0.56, 0.42] }
                }
                transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              />

              {/* Income: coins & light beams flying IN to Artha mascot */}
              {!shouldReduceMotion && isIncome && (
                <>
                  <div className="tx-celebration-fx-layer" aria-hidden="true">
                    {INCOMING_COINS.map((coin) => (
                      <motion.div
                        key={coin.id}
                        className="tx-flying-coin"
                        initial={{
                          x: coin.fromX,
                          y: coin.fromY,
                          scale: 1.05,
                          opacity: 0,
                          rotate: coin.rotate,
                        }}
                        animate={{
                          x: [coin.fromX, coin.fromX * 0.45, 0],
                          y: [coin.fromY, coin.fromY * 0.68, -26],
                          scale: [1.02, 0.92, 0.34],
                          opacity: [0, 1, 1, 0],
                          rotate: 0,
                        }}
                        transition={{
                          duration: 0.68,
                          delay: coin.delay,
                          ease: [0.34, 0.08, 0.64, 1],
                        }}
                      >
                        <GoldCoinGlyph size={coin.size} />
                      </motion.div>
                    ))}
                  </div>

                  <div className="tx-celebration-fx-layer" aria-hidden="true">
                    {INCOME_STARS.map((star) => (
                      <motion.div
                        key={star.id}
                        className="tx-sparkle-star"
                        initial={{ x: star.x, y: star.y, scale: 0, opacity: 0, rotate: -20 }}
                        animate={{
                          scale: [0, 1.2, 0.72, 1.08, 0.4],
                          opacity: [0, 1, 0.85, 1, 0],
                          rotate: [0, 18, -8, 22],
                        }}
                        transition={{
                          duration: 1.65,
                          delay: star.delay,
                          repeat: 1,
                          repeatDelay: 0.2,
                          ease: 'easeInOut',
                        }}
                      >
                        <FourPointStar size={star.size} color={star.color} />
                      </motion.div>
                    ))}
                  </div>
                </>
              )}

              {/* Expense: breeze arcs + receipts/coins drifting OUT + crisp checkmark stamp */}
              {!shouldReduceMotion && !isIncome && (
                <>
                  <svg
                    className="tx-breeze-arcs"
                    viewBox="0 0 280 200"
                    fill="none"
                    aria-hidden="true"
                  >
                    <motion.path
                      d="M150 96 C 188 76, 214 58, 252 38"
                      stroke="rgba(255, 243, 224, 0.75)"
                      strokeWidth="3"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: [0, 0.9, 0] }}
                      transition={{ duration: 0.9, delay: 0.08, ease: 'easeOut' }}
                    />
                    <motion.path
                      d="M156 116 C 194 102, 226 92, 266 78"
                      stroke="rgba(255, 209, 173, 0.65)"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: [0, 0.8, 0] }}
                      transition={{ duration: 0.95, delay: 0.18, ease: 'easeOut' }}
                    />
                    <motion.path
                      d="M126 88 C 94 70, 62 56, 28 38"
                      stroke="rgba(166, 224, 228, 0.62)"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: [0, 0.78, 0] }}
                      transition={{ duration: 0.95, delay: 0.14, ease: 'easeOut' }}
                    />
                  </svg>

                  <div className="tx-celebration-fx-layer" aria-hidden="true">
                    {FLOATING_RECEIPTS.map((receipt) => (
                      <motion.div
                        key={receipt.id}
                        className="tx-floating-receipt"
                        initial={{ x: 0, y: -10, scale: 0.48, opacity: 0, rotate: 0 }}
                        animate={{
                          x: [0, receipt.toX * 0.55, receipt.toX],
                          y: [-10, receipt.toY * 0.62, receipt.toY],
                          scale: [0.48, 1.02, 0.82],
                          opacity: [0, 0.96, 0],
                          rotate: receipt.rotate,
                        }}
                        transition={{
                          duration: 1.5,
                          delay: receipt.delay,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      >
                        <MiniReceiptGlyph scale={receipt.scale} />
                      </motion.div>
                    ))}

                    {OUTGOING_COINS.map((coin) => (
                      <motion.div
                        key={coin.id}
                        className="tx-flying-coin"
                        initial={{ x: 0, y: -22, scale: 0.4, opacity: 0 }}
                        animate={{
                          x: [0, coin.toX * 0.6, coin.toX],
                          y: [-22, coin.toY * 0.7, coin.toY],
                          scale: [0.4, 1, 0.72],
                          opacity: [0, 0.92, 0],
                          rotate: 120,
                        }}
                        transition={{
                          duration: 1.35,
                          delay: coin.delay,
                          ease: 'easeOut',
                        }}
                      >
                        <SoftCoinGlyph size={coin.size} />
                      </motion.div>
                    ))}
                  </div>
                </>
              )}

              {/* Artha Mascot — squash & stretch spring bounce for Income, calm gentle float for Expense */}
              <motion.div
                className="tx-celebration-mascot"
                initial={
                  shouldReduceMotion
                    ? { opacity: 0, scale: 0.96 }
                    : isIncome
                      ? { y: 34, scaleX: 0.86, scaleY: 1.14, opacity: 0 }
                      : { y: 18, scale: 0.9, opacity: 0 }
                }
                animate={
                  shouldReduceMotion
                    ? { opacity: 1, scale: 1 }
                    : isIncome
                      ? {
                          y: [34, -24, 6, -10, 0],
                          scaleX: [0.86, 1.15, 0.92, 1.05, 1],
                          scaleY: [1.14, 0.85, 1.1, 0.96, 1],
                          opacity: 1,
                        }
                      : {
                          y: [18, -5, 0],
                          scale: [0.9, 1.02, 1],
                          opacity: 1,
                        }
                }
                transition={
                  shouldReduceMotion
                    ? { duration: 0.2 }
                    : isIncome
                      ? { duration: 0.78, times: [0, 0.34, 0.6, 0.82, 1], ease: [0.22, 1, 0.36, 1] }
                      : { type: 'spring', stiffness: 260, damping: 22 }
                }
              >
                <ArthaMascot
                  mood={isIncome ? 'happy_income' : 'chill_expense'}
                  size={isIncome ? 148 : 144}
                  decorative
                />
              </motion.div>

              {/* Expense: neat animated checkmark stamp */}
              {!isIncome && (
                <motion.div
                  className="tx-stamp-badge"
                  aria-hidden="true"
                  initial={
                    shouldReduceMotion
                      ? { opacity: 0, rotate: -7 }
                      : { scale: 1.72, opacity: 0, rotate: -18 }
                  }
                  animate={
                    shouldReduceMotion
                      ? { opacity: 1, rotate: -7 }
                      : { scale: [1.72, 0.92, 1], opacity: 1, rotate: [-18, -5, -7] }
                  }
                  transition={
                    shouldReduceMotion
                      ? { duration: 0.2 }
                      : { duration: 0.48, delay: 0.24, ease: [0.22, 1, 0.36, 1] }
                  }
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <motion.path
                      d="M5 12.5L10 17.5L19 7.5"
                      stroke="#FFFBF5"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={shouldReduceMotion ? { pathLength: 1 } : { pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.35, delay: 0.36, ease: 'easeOut' }}
                    />
                  </svg>
                  <span>TERCATAT</span>
                </motion.div>
              )}
            </div>

            {/* Content text stack */}
            <motion.div
              className="tx-celebration-copy"
              initial={shouldReduceMotion ? { opacity: 0 } : { y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.38, delay: shouldReduceMotion ? 0 : 0.14, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="tx-celebration-pill">{badgeLabel}</span>
              <h2 className="tx-celebration-title">
                {isIncome ? 'Pemasukan Masuk!' : 'Pengeluaran Tercatat!'}
              </h2>
              <p className="tx-celebration-amount">{formattedAmount}</p>
              <p className="tx-celebration-subtitle">{formatSubtitle(payload)}</p>
            </motion.div>
          </div>

          {/* Bottom dismiss hint */}
          <motion.p
            className="tx-celebration-hint"
            initial={{ opacity: 0 }}
            animate={shouldReduceMotion ? { opacity: 0.9 } : { opacity: [0, 0.92, 0.62, 0.92] }}
            transition={
              shouldReduceMotion
                ? { duration: 0.2 }
                : { duration: 2.2, delay: 0.35, repeat: Infinity, ease: 'easeInOut' }
            }
          >
            Ketuk di mana saja untuk kembali
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
