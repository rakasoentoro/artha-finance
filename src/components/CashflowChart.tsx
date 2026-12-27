import { useState } from 'react';
import type { CurrencyCode } from '../types/finance';
import type { MonthlySeriesPoint } from '../utils/format';
import { formatCompactCurrency, formatCurrency } from '../utils/format';

interface CashflowChartProps {
  data: MonthlySeriesPoint[];
  currency: CurrencyCode;
  privacyMode: boolean;
}

export function CashflowChart({ data, currency, privacyMode }: CashflowChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.income, d.expense))
  );
  // Round ceiling cleanly
  const niceMax = Math.ceil(maxVal / 1_000_000) * 1_000_000 || maxVal * 1.1;

  const width = 640;
  const height = 248;
  const padTop = 20;
  const padRight = 16;
  const padBottom = 34;
  const padLeft = 64;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const groupW = chartW / Math.max(1, data.length);
  const barW = Math.min(22, groupW * 0.27);
  const barGap = 5;

  const yPos = (val: number) => padTop + chartH - (Math.max(0, val) / niceMax) * chartH;

  // Build smooth net-cashflow trend line across month centers
  const netPoints = data.map((d, i) => {
    const cx = padLeft + groupW * i + groupW / 2;
    const cy = yPos(Math.max(0, d.net));
    return { cx, cy, ...d };
  });

  const linePath = netPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`)
    .join(' ');

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <div className="chart-container">
      {/* Live readout header for crisp scanability and keyboard access */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          marginBottom: '14px',
          padding: '10px 14px',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--bg-subtle)',
          fontSize: '0.8125rem',
        }}
      >
        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
          {activePoint ? `Periode ${activePoint.label}` : 'Ringkasan'}
        </div>
        {activePoint && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
            <span>
              <span style={{ color: 'var(--text-muted)' }}>Masuk: </span>
              <strong className="mono-num" style={{ color: 'var(--accent-emerald)' }}>
                {formatCurrency(activePoint.income, currency, privacyMode)}
              </strong>
            </span>
            <span>
              <span style={{ color: 'var(--text-muted)' }}>Keluar: </span>
              <strong className="mono-num" style={{ color: 'var(--text-primary)' }}>
                {formatCurrency(activePoint.expense, currency, privacyMode)}
              </strong>
            </span>
            <span>
              <span style={{ color: 'var(--text-muted)' }}>Surplus: </span>
              <strong
                className="mono-num"
                style={{
                  color: activePoint.net >= 0 ? 'var(--accent-blue)' : 'var(--accent-rose)',
                }}
              >
                {activePoint.net >= 0 ? '+' : ''}
                {formatCurrency(activePoint.net, currency, privacyMode)}
              </strong>
            </span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        role="img"
        aria-label="Grafik arus kas 6 bulan terakhir menampilkan pemasukan, pengeluaran, dan surplus bersih bulanan"
        style={{ display: 'block', overflow: 'visible' }}
      >
        {/* Horizontal gridlines */}
        {gridTicks.map((ratio) => {
          const val = niceMax * ratio;
          const y = yPos(val);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--border-subtle)"
                strokeWidth="1"
                strokeDasharray={ratio === 0 ? undefined : '3 4'}
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {formatCompactCurrency(val, currency, privacyMode)}
              </text>
            </g>
          );
        })}

        {/* Bar groups */}
        {data.map((d, i) => {
          const cx = padLeft + groupW * i + groupW / 2;
          const incH = (d.income / niceMax) * chartH;
          const expH = (d.expense / niceMax) * chartH;
          const isHovered = hoveredIdx === i;

          return (
            <g
              key={d.monthKey}
              tabIndex={0}
              role="button"
              aria-label={`${d.label}: Pemasukan ${formatCurrency(d.income, currency, privacyMode)}, Pengeluaran ${formatCurrency(d.expense, currency, privacyMode)}`}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(i)}
              onBlur={() => setHoveredIdx(null)}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              {/* Subtle column highlight */}
              <rect
                x={padLeft + groupW * i + 4}
                y={padTop}
                width={groupW - 8}
                height={chartH}
                rx="8"
                fill={isHovered ? 'var(--bg-subtle)' : 'transparent'}
              />

              {/* Income bar */}
              <rect
                x={cx - barW - barGap / 2}
                y={yPos(d.income)}
                width={barW}
                height={Math.max(2, incH)}
                rx="4"
                fill="var(--accent-emerald)"
                opacity={hoveredIdx === null || isHovered ? 0.92 : 0.45}
              />

              {/* Expense bar */}
              <rect
                x={cx + barGap / 2}
                y={yPos(d.expense)}
                width={barW}
                height={Math.max(2, expH)}
                rx="4"
                fill="var(--border-strong)"
                opacity={hoveredIdx === null || isHovered ? 0.95 : 0.45}
              />

              {/* Month label */}
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
                fontSize="12"
                fontWeight={isHovered ? 700 : 500}
              >
                {d.label}
              </text>
            </g>
          );
        })}

        {/* Net Surplus Trend Line */}
        {netPoints.length > 1 && (
          <>
            <path
              d={linePath}
              fill="none"
              stroke="var(--accent-blue)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
            {netPoints.map((p, i) => (
              <circle
                key={p.monthKey}
                cx={p.cx}
                cy={p.cy}
                r={hoveredIdx === i ? 5 : 3.5}
                fill="var(--bg-surface)"
                stroke="var(--accent-blue)"
                strokeWidth="2.2"
                pointerEvents="none"
              />
            ))}
          </>
        )}
      </svg>

      <div className="chart-legend" style={{ marginTop: 10 }}>
        <span className="legend-item">
          <span className="legend-dot" style={{ background: 'var(--accent-emerald)' }} />
          Pemasukan
        </span>
        <span className="legend-item">
          <span className="legend-dot" style={{ background: 'var(--border-strong)' }} />
          Pengeluaran
        </span>
        <span className="legend-item">
          <span className="legend-dot" style={{ background: 'var(--accent-blue)', borderRadius: 99 }} />
          Surplus Bersih
        </span>
      </div>
    </div>
  );
}
