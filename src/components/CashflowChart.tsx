import { useId, useState } from 'react';
import type { CurrencyCode } from '../types/finance';
import type { MonthlySeriesPoint } from '../utils/format';
import { formatCompactCurrency, formatCurrency } from '../utils/format';

interface CashflowChartProps {
  data: MonthlySeriesPoint[];
  currency: CurrencyCode;
  privacyMode: boolean;
}

type SeriesMode = 'expense' | 'income' | 'net';

function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function CashflowChart({ data, currency, privacyMode }: CashflowChartProps) {
  const [mode, setMode] = useState<SeriesMode>('expense');
  const [activeIdx, setActiveIdx] = useState<number>(Math.max(0, data.length - 1));
  const gradId = useId();

  const values = data.map((d) =>
    mode === 'income' ? d.income : mode === 'expense' ? d.expense : Math.max(0, d.net)
  );
  const maxVal = Math.max(100000, ...values);
  const niceMax = Math.ceil((maxVal * 1.15) / 500_000) * 500_000 || maxVal * 1.15;

  const width = 620;
  const height = 228;
  const padTop = 38;
  const padRight = 24;
  const padBottom = 34;
  const padLeft = 64;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const stepX = data.length > 1 ? chartW / (data.length - 1) : chartW;
  const yPos = (val: number) => padTop + chartH - (Math.max(0, val) / niceMax) * chartH;

  const pts = data.map((d, i) => {
    const val = mode === 'income' ? d.income : mode === 'expense' ? d.expense : Math.max(0, d.net);
    return {
      x: padLeft + (data.length > 1 ? i * stepX : chartW / 2),
      y: yPos(val),
      val,
      ...d,
    };
  });

  const linePath = buildSmoothPath(pts);
  const areaPath =
    pts.length > 0
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : '';

  const safeIdx = Math.min(Math.max(0, activeIdx), Math.max(0, pts.length - 1));
  const focused = pts[safeIdx];
  const strokeColor =
    mode === 'income' ? 'var(--accent-emerald)' : mode === 'net' ? 'var(--accent-gold)' : 'var(--hero-teal)';

  const gridTicks = [0, 0.33, 0.66, 1];

  return (
    <div className="chart-container">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
        <div className="segmented" role="group" aria-label="Pilih grafik arus kas">
          <button
            type="button"
            className="segmented-btn"
            style={{ minHeight: 28, padding: '4px 10px', fontSize: '0.75rem' }}
            aria-pressed={mode === 'expense'}
            onClick={() => setMode('expense')}
          >
            Pengeluaran
          </button>
          <button
            type="button"
            className="segmented-btn"
            style={{ minHeight: 28, padding: '4px 10px', fontSize: '0.75rem' }}
            aria-pressed={mode === 'income'}
            onClick={() => setMode('income')}
          >
            Pemasukan
          </button>
          <button
            type="button"
            className="segmented-btn"
            style={{ minHeight: 28, padding: '4px 10px', fontSize: '0.75rem' }}
            aria-pressed={mode === 'net'}
            onClick={() => setMode('net')}
          >
            Surplus
          </button>
        </div>

        {focused && (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            <span>{focused.label}: </span>
            <strong className="mono-num" style={{ color: 'var(--text-primary)' }}>
              {formatCurrency(focused.val, currency, privacyMode)}
            </strong>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        role="img"
        aria-label="Grafik kurva arus kas 6 bulan terakhir"
        style={{ display: 'block', overflow: 'visible' }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.34" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {gridTicks.map((ratio) => {
          const v = niceMax * ratio;
          const y = yPos(v);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--border-subtle)"
                strokeWidth="1"
                strokeDasharray={ratio === 0 ? undefined : '4 5'}
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {formatCompactCurrency(v, currency, privacyMode)}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Active crosshair + floating glass tooltip badge (Pin 3) */}
        {focused && (
          <g>
            <line
              x1={focused.x}
              x2={focused.x}
              y1={focused.y}
              y2={padTop + chartH}
              stroke="var(--border-strong)"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            <circle cx={focused.x} cy={focused.y} r="7" fill="var(--bg-surface)" stroke={strokeColor} strokeWidth="2.6" />
            <g transform={`translate(${Math.min(Math.max(focused.x - 54, padLeft - 8), width - 116)}, ${Math.max(2, focused.y - 38)})`}>
              <rect
                x="0"
                y="0"
                width="108"
                height="28"
                rx="10"
                fill="var(--action-primary)"
                opacity="0.94"
              />
              <text
                x="54"
                y="18"
                textAnchor="middle"
                fill="var(--action-primary-text)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {formatCompactCurrency(focused.val, currency, privacyMode)}
              </text>
            </g>
          </g>
        )}

        {/* Interactive hit areas & X-axis labels */}
        {pts.map((p, i) => (
          <g
            key={p.monthKey}
            tabIndex={0}
            role="button"
            className="chart-hit-point"
            aria-label={`${p.label}: ${formatCurrency(p.val, currency, privacyMode)}`}
            aria-pressed={safeIdx === i}
            onMouseEnter={() => setActiveIdx(i)}
            onClick={() => setActiveIdx(i)}
            onFocus={() => setActiveIdx(i)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setActiveIdx(i);
              } else if (e.key === ' ') {
                e.preventDefault();
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setActiveIdx(Math.max(0, i - 1));
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                setActiveIdx(Math.min(pts.length - 1, i + 1));
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ') {
                e.preventDefault();
                setActiveIdx(i);
              }
            }}
          >
            <rect
              x={p.x - stepX / 2}
              y={padTop}
              width={stepX}
              height={chartH + 24}
              fill="transparent"
              rx="6"
            />
            <text
              x={p.x}
              y={height - 10}
              textAnchor="middle"
              fill={safeIdx === i ? 'var(--text-primary)' : 'var(--text-muted)'}
              fontSize="11.5"
              fontWeight={safeIdx === i ? '700' : '500'}
            >
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
